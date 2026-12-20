"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductDetail } from "@/data/repositories/products";
import { api, ApiError, NETWORK_ERROR } from "@/lib/api/client";

// The Finder's AI conversation. The first question starts it (POST /api/v1/finder/analyses); each follow-up continues
// it (POST /api/v1/finder/analyses/<id>/follow-ups). Every turn is polled until it finishes and returns a direct
// reply plus a complete, updated answer, so the products, videos and natural care tabs always show the latest one.
// Only used when the API is on. Nothing is stored in the browser; the conversation lives with the signed-in account.

export type AiAnalysis = {
  id: string;
  threadId: string;
  isFollowUp: boolean;
  photosAvailable: boolean;
  status: "pending" | "running" | "complete" | "failed";
  error: string;
  query: string;
  provider: string;
  photosAnalyzed: number;
  result: {
    reply: string;
    analysis: string;
    possibleExplanations: { name: string; likelihood: "possible" | "likely"; reason: string }[];
    urgentCare: { needed: boolean; reason: string };
    ingredientsToLookFor: string[];
    ingredientsToAvoid: string[];
    productTypes: string[];
    routineSteps: { step: number; name: string; description: string; period: "AM" | "PM" | "both" }[];
    naturalCareIdeas: { title: string; description: string; caution: string }[];
    naturalCareSource?: "ai" | "guide"; // "guide": the AI gave none, so these come from GlowNomi's general care guide
    safetyNote: string;
  } | null;
  catalogMatches: { productId: string; reasons: string[]; cautions: string[]; detail: ProductDetail }[];
  retailerOffers: {
    source: string;
    title: string;
    url: string;
    imageUrl: string;
    priceUsd: number | null;
    rating: number | null; // a real star rating out of 5, when the store reports one
    ratingText: string; // a store's own signal, e.g. "96% positive reviews" or seller feedback
  }[];
  videos: { title: string; url: string; thumbnailUrl: string; channel: string }[];
};

export type AiRequest = {
  query: string;
  concerns: readonly string[];
  skinTypes: readonly string[];
  extraConcerns: readonly string[];
  context: Partial<Record<string, string>>;
  photo?: File | null; // sent only when included; sending it is the consent the API asks for
};

export type ChatMessage =
  | { id: number; role: "user"; text: string; meta?: string }
  | { id: number; role: "assistant"; analysis: AiAnalysis }
  | { id: number; role: "working"; isFollowUp: boolean; slow: boolean }
  | { id: number; role: "error"; text: string; code: string; retry?: () => void };

export type AiChat = {
  messages: ChatMessage[];
  latest: AiAnalysis | null; // the newest finished answer
  sending: boolean;
};

const POLL_MS = 2000;
const MAX_POLLS = 200; // about 6½ minutes, longer than the slowest provider's timeout
const SLOW_AFTER_POLLS = 6;

// A photo needs multipart; everything else goes as JSON.
function requestBody(request: AiRequest): { body?: unknown; form?: FormData } {
  const { photo, ...fields } = request;
  if (!photo) return { body: fields };
  const form = new FormData();
  form.append("query", fields.query);
  fields.concerns.forEach((c) => form.append("concerns", c));
  fields.skinTypes.forEach((s) => form.append("skinTypes", s));
  fields.extraConcerns.forEach((c) => form.append("extraConcerns", c));
  for (const [key, value] of Object.entries(fields.context)) if (value) form.append(key, value);
  form.append("photos", photo, photo.name);
  form.append("photoLabels", "Front");
  form.append("consent", "true");
  return { form };
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

let nextId = 1;

export function useAiAnalysis() {
  const [chat, setChat] = useState<AiChat>({ messages: [], latest: null, sending: false });
  const controller = useRef<AbortController | null>(null);
  const latestRef = useRef<AiAnalysis | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const reset = useCallback(() => {
    controller.current?.abort();
    latestRef.current = null;
    setChat({ messages: [], latest: null, sending: false });
  }, []);

  // Sends one turn and follows it until it finishes; the "working" bubble becomes the answer or an error.
  const run = useCallback(async (send: (signal: AbortSignal) => Promise<AiAnalysis>, isFollowUp: boolean, retry: () => void) => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const workingId = nextId++;
    const replaceWorking = (message: ChatMessage | null) =>
      setChat((c) => ({ ...c, messages: c.messages.flatMap((m) => (m.id === workingId ? (message ? [message] : []) : [m])) }));
    setChat((c) => ({ ...c, sending: true, messages: [...c.messages, { id: workingId, role: "working", isFollowUp, slow: false }] }));
    try {
      let analysis = await send(abort.signal);
      for (let i = 0; i < MAX_POLLS && (analysis.status === "pending" || analysis.status === "running"); i++) {
        if (i === SLOW_AFTER_POLLS) replaceWorking({ id: workingId, role: "working", isFollowUp, slow: true });
        await sleep(POLL_MS, abort.signal);
        analysis = await api<AiAnalysis>(`finder/analyses/${analysis.id}`, { signal: abort.signal });
      }
      if (analysis.status === "complete") {
        latestRef.current = analysis;
        replaceWorking({ id: workingId, role: "assistant", analysis });
        setChat((c) => ({ ...c, latest: analysis, sending: false }));
        return;
      }
      const text = analysis.status === "failed" ? analysis.error : "That’s taking too long. Please try again.";
      replaceWorking({ id: workingId, role: "error", text, code: "failed", retry });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (error instanceof ApiError) {
        const field = Object.values(error.errors)[0];
        const canRetry = error.status === 0 || error.status >= 500 || error.code === "busy";
        replaceWorking({ id: workingId, role: "error", text: field ?? error.message, code: error.code, retry: canRetry ? retry : undefined });
      } else {
        replaceWorking({ id: workingId, role: "error", text: NETWORK_ERROR, code: "network", retry });
      }
    }
    setChat((c) => ({ ...c, sending: false }));
  }, []);

  /** Starts a new conversation with the Finder's question, filters and details (and the photo, if included). */
  const start = useCallback(
    (request: AiRequest) => {
      controller.current?.abort();
      latestRef.current = null;
      const meta = [request.photo ? "with your photo" : "", request.concerns.length || request.skinTypes.length ? "with your filters" : ""]
        .filter(Boolean)
        .join(", ");
      setChat({ messages: [{ id: nextId++, role: "user", text: request.query, meta: meta || undefined }], latest: null, sending: false });
      const send = (signal: AbortSignal) =>
        api<AiAnalysis>("finder/analyses", { method: "POST", ...requestBody(request), signal });
      const attempt = () => void run(send, false, attempt);
      attempt();
    },
    [run],
  );

  /** Continues the conversation: the AI sees the earlier turns and reuses the photo while it's kept. */
  const followUp = useCallback(
    (text: string) => {
      const message = text.trim();
      const latest = latestRef.current;
      if (!message || !latest) return;
      setChat((c) => ({ ...c, messages: [...c.messages, { id: nextId++, role: "user", text: message }] }));
      const send = (signal: AbortSignal) =>
        api<AiAnalysis>(`finder/analyses/${latest.id}/follow-ups`, { method: "POST", body: { message }, signal });
      const attempt = () => void run(send, true, attempt);
      attempt();
    },
    [run],
  );

  /** Removes a message (an error bubble before its "Try again"). */
  const dismiss = useCallback((id: number) => {
    setChat((c) => ({ ...c, messages: c.messages.filter((m) => m.id !== id) }));
  }, []);

  return { chat, start, followUp, reset, dismiss };
}
