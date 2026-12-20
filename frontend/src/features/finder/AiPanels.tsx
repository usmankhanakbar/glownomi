"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { MockBadge } from "@/components/ui/MockBadge";
import { ProductCard } from "@/features/products/ProductCard";
import type { AiAnalysis, ChatMessage } from "./useAiAnalysis";
import styles from "./Finder.module.css";

// AI results for the Finder's tabs, built from the Finder's own card, list and grid styles.


const SUGGESTIONS = ["Make it simpler", "Fragrance-free options", "More budget-friendly", "What should I avoid?"] as const;
const WORKING_STEPS = {
  first: ["Reading your question", "Preparing your answer and routine", "Finding products and videos"],
  followUp: ["Reading your follow-up", "Updating your answer and routine", "Refreshing products and videos"],
} as const;

type ConversationProps = {
  messages: ChatMessage[];
  sending: boolean;
  canAsk: boolean;
  onAsk: () => void;
  onFollowUp: (text: string) => void;
  onNewQuestion: () => void;
  onRetry: (message: ChatMessage & { role: "error" }) => void;
  hasPhoto: boolean;
  includePhoto: boolean;
  onIncludePhoto: (include: boolean) => void;
};

// The AI conversation in the Question analysis tab: the first question comes from the Finder above, then the
// person can keep asking follow-ups (typed, or a suggestion) until the answer covers what they need.
export function AiConversation(props: ConversationProps) {
  const { messages, sending, canAsk, onAsk, onFollowUp, onNewQuestion, onRetry } = props;
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const composerId = useId();
  const answered = messages.some((m) => m.role === "assistant");
  const lastAnswerId = [...messages].reverse().find((m) => m.role === "assistant")?.id;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight; // keep the newest message in view
  }, [messages]);

  function send(value = text) {
    const message = value.trim();
    if (!message) return inputRef.current?.focus();
    if (sending) return;
    setText("");
    onFollowUp(message);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault(); // Enter sends; Shift+Enter adds a line
      send();
    }
  }

  return (
    <article className={styles.resultCard}>
      <p className={styles.eyebrow}>Beauty Finder · AI analysis</p>
      <h3>Ask GlowNomi AI</h3>
      {messages.length === 0 ? (
        <>
          <p>
            Get a written answer to your question, with a routine, ingredients to look for and catalog products that fit.
            Not quite what you needed? Ask follow-up questions until it is. It’s general guidance, not a diagnosis.
          </p>
          {props.hasPhoto ? (
            <label className={styles.chip}>
              <input
                type="checkbox"
                checked={props.includePhoto}
                onChange={(event: ChangeEvent<HTMLInputElement>) => props.onIncludePhoto(event.target.checked)}
              />
              <span>Include my photo. It’s analysed, kept for your follow-ups for a day, then deleted.</span>
            </label>
          ) : null}
          <div className={styles.actions}>
            <Button onClick={onAsk} disabled={!canAsk}>
              Get an AI answer
            </Button>
            {!canAsk ? <span className={styles.small}>Type a question above first (at least 3 characters).</span> : null}
          </div>
        </>
      ) : (
        <>
          <div ref={logRef} className={styles.chatLog} role="log" aria-live="polite" aria-label="Conversation with GlowNomi AI" tabIndex={0}>
            {messages.map((m) => (
              <ChatBubble key={m.id} message={m} expanded={m.id === lastAnswerId} onRetry={onRetry} />
            ))}
          </div>
          <div className={styles.composer}>
            {answered && !sending ? (
              <div className={styles.suggestions} role="group" aria-label="Suggested follow-ups">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => send(suggestion)}>
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
            <form className={styles.composerForm} onSubmit={submit}>
              <label htmlFor={composerId} className={styles.srOnly}>
                Ask a follow-up question
              </label>
              <textarea
                ref={inputRef}
                id={composerId}
                rows={2}
                maxLength={1000}
                value={text}
                placeholder={answered ? "Not complete? Ask a follow-up…" : "You can ask a follow-up once the first answer is ready"}
                disabled={!answered}
                onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setText(event.target.value)}
                onKeyDown={onKeyDown}
              />
              <button type="submit" className={styles.searchButton} disabled={!answered || sending || !text.trim()}>
                {sending ? "Thinking…" : "Send"}
              </button>
            </form>
            <p className={styles.small}>
              Enter sends, Shift+Enter starts a new line.{" "}
              <button type="button" className={styles.linkButton} onClick={onNewQuestion} disabled={sending}>
                Start a new question
              </button>
            </p>
          </div>
        </>
      )}
    </article>
  );
}

function ChatBubble({ message, expanded, onRetry }: {
  message: ChatMessage;
  expanded: boolean;
  onRetry: (message: ChatMessage & { role: "error" }) => void;
}) {
  if (message.role === "user") {
    return (
      <div className={styles.bubbleUser}>
        <p>{message.text}</p>
        {message.meta ? <span className={styles.small}>{message.meta}</span> : null}
      </div>
    );
  }
  if (message.role === "working") {
    const steps = message.isFollowUp ? WORKING_STEPS.followUp : WORKING_STEPS.first;
    return (
      <div className={styles.bubbleAi} aria-busy="true">
        <span className={styles.who}>GlowNomi AI</span>
        <ol className={styles.working}>
          {steps.map((step, i) => (
            <li key={step} data-state={i === 0 ? "done" : i === 1 ? "active" : "waiting"}>
              {step}
            </li>
          ))}
        </ol>
        {message.slow ? <p className={styles.small}>Still working — photo answers can take a minute or two.</p> : null}
      </div>
    );
  }
  if (message.role === "error") {
    return (
      <div className={styles.bubbleAi} role="alert">
        <span className={styles.who}>GlowNomi AI</span>
        <p className={styles.error}>{message.text}</p>
        <div className={styles.actions}>
          {message.code === "login_required" ? <Link href="/sign-in">Sign in</Link> : null}
          {message.code === "upgrade_required" ? <Link href="/premium">See Premium</Link> : null}
          {message.retry ? (
            <Button variant="secondary" onClick={() => onRetry(message)}>
              Try again
            </Button>
          ) : null}
        </div>
      </div>
    );
  }
  const result = message.analysis.result;
  return (
    <div className={styles.bubbleAi}>
      <span className={styles.who}>GlowNomi AI</span>
      {result?.reply ? <p>{result.reply}</p> : null}
      {expanded ? (
        <AiAnswer analysis={message.analysis} />
      ) : (
        <details>
          <summary>Show this earlier answer in full</summary>
          <AiAnswer analysis={message.analysis} />
        </details>
      )}
    </div>
  );
}

const PROVIDER_LABEL: Record<string, string> = {
  kimi: "Kimi K3",
  ollama: "Ollama (on this computer)",
  "ollama (fallback)": "Ollama (on this computer)",
};

// The full answer, in clear sections: summary, possible causes, a morning/evening routine, ingredient tags and notes.
function AiAnswer({ analysis }: { analysis: AiAnalysis }) {
  const result = analysis.result;
  if (!result) return null;
  const morning = result.routineSteps.filter((s) => s.period === "AM" || s.period === "both");
  const evening = result.routineSteps.filter((s) => s.period === "PM" || s.period === "both");
  const provider = PROVIDER_LABEL[analysis.provider] ?? (analysis.provider || "the GlowNomi assistant");
  return (
    <div className={styles.aiAnswer}>
      {result.urgentCare.needed ? (
        <p className={styles.aiUrgent} role="alert">
          <strong>Please get medical care soon.</strong> {result.urgentCare.reason}
        </p>
      ) : null}

      {result.analysis && result.analysis !== result.reply ? (
        <section className={styles.aiSection}>
          <h4>In more detail</h4>
          <p>{result.analysis}</p>
        </section>
      ) : null}

      {result.possibleExplanations.length > 0 ? (
        <section className={styles.aiSection}>
          <h4>What it could be</h4>
          <ul className={styles.aiList}>
            {result.possibleExplanations.map((e) => (
              <li key={e.name}>
                <strong>{e.name}</strong> <span className={styles.aiBadge} data-likely={e.likelihood === "likely"}>{e.likelihood}</span>
                {e.reason ? <span className={styles.aiReason}>{e.reason}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {morning.length > 0 || evening.length > 0 ? (
        <section className={styles.aiSection}>
          <h4>Your routine</h4>
          <div className={styles.aiRoutine}>
            {[
              { title: "Morning", icon: "☀", steps: morning },
              { title: "Evening", icon: "☾", steps: evening },
            ]
              .filter((group) => group.steps.length > 0)
              .map((group) => (
                <div key={group.title} className={styles.aiRoutineColumn}>
                  <p className={styles.aiRoutineTitle}>
                    <span aria-hidden="true">{group.icon}</span> {group.title}
                  </p>
                  <ol>
                    {group.steps.map((step) => (
                      <li key={`${group.title}-${step.step}`}>
                        <strong>{step.name}</strong>
                        {step.description ? <span>{step.description}</span> : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      {result.ingredientsToLookFor.length > 0 || result.ingredientsToAvoid.length > 0 ? (
        <section className={styles.aiSection}>
          <h4>Ingredients</h4>
          {result.ingredientsToLookFor.length > 0 ? (
            <p className={styles.aiTagRow}>
              <span className={styles.aiTagLabel}>Look for</span>
              {result.ingredientsToLookFor.map((name) => (
                <span key={name} className={styles.aiTag} data-kind="good">{name}</span>
              ))}
            </p>
          ) : null}
          {result.ingredientsToAvoid.length > 0 ? (
            <p className={styles.aiTagRow}>
              <span className={styles.aiTagLabel}>Avoid</span>
              {result.ingredientsToAvoid.map((name) => (
                <span key={name} className={styles.aiTag} data-kind="avoid">{name}</span>
              ))}
            </p>
          ) : null}
        </section>
      ) : null}

      {result.safetyNote ? (
        <p className={styles.aiNote}>
          <span aria-hidden="true">ⓘ</span> {result.safetyNote}
        </p>
      ) : null}
      {analysis.photosAnalyzed > 0 ? (
        <p className={styles.small}>
          {analysis.photosAnalyzed} photo(s) analysed. Photos are kept for a day so follow-ups can use them, then deleted.
        </p>
      ) : null}
      <p className={styles.aiFooter}>AI-generated guidance from {provider}. It isn’t a diagnosis or medical advice.</p>
    </div>
  );
}

// `limit` shows only the first few catalog picks (the chat tab), with a pointer to the Relevant products tab.
export function AiProducts({
  analysis,
  limit,
  showEmpty = false,
}: {
  analysis: AiAnalysis;
  limit?: number;
  showEmpty?: boolean;
}) {
  if (analysis.catalogMatches.length === 0 && analysis.retailerOffers.length === 0) {
    return showEmpty ? (
      <article className={styles.resultCard}>
        <p className={styles.eyebrow}>Beauty Finder · From your AI analysis</p>
        <h3>Products that fit the analysis</h3>
        <p>
          No catalog products matched the product types and ingredients in this answer. Try a follow-up such as “show me
          a cleanser and a moisturizer”, or scrape more product types into the catalog.
        </p>
      </article>
    ) : null;
  }
  const picks = limit ? analysis.catalogMatches.slice(0, limit) : analysis.catalogMatches;
  const more = analysis.catalogMatches.length - picks.length;
  return (
    <article className={styles.resultCard}>
      <p className={styles.eyebrow}>Beauty Finder · From your AI analysis</p>
      <h3>Products that fit the analysis</h3>
      {picks.length > 0 ? (
        <ul className={styles.grid}>
          {picks.map((match) => (
            <li key={match.productId} className={styles.pick}>
              <ProductCard detail={match.detail} />
              <p className={styles.pickWhy}>
                {match.reasons.join(". ")}.
                {match.cautions.length > 0 ? <em> {match.cautions.join(". ")}.</em> : null}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {more > 0 ? (
        <p className={styles.small}>
          {more} more on the <b>Relevant products</b> tab.
        </p>
      ) : null}
      {analysis.retailerOffers.length > 0 && !limit ? (
        <>
          <h4>From retailers</h4>
          <ul>
            {analysis.retailerOffers.slice(0, 12).map((offer) => (
              <li key={offer.url}>
                <a href={offer.url} target="_blank" rel="noopener noreferrer sponsored">
                  {offer.title}
                </a>{" "}
                <small>
                  {offer.source}
                  {offer.priceUsd !== null ? ` · $${offer.priceUsd.toFixed(2)}` : ""}
                  {offer.ratingText ? ` · ${offer.ratingText}` : ""}
                </small>
              </li>
            ))}
          </ul>
          <p className={styles.disclaimer}>Retailer links may earn GlowNomi a commission. Prices can change.</p>
        </>
      ) : null}
    </article>
  );
}

// YouTube's API returns titles with HTML entities ("Don&#39;t"); show them as plain text.
function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function youtubeId(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/);
  return match ? match[1] : null;
}

// Video tiles: a thumbnail grid. Clicking a tile plays that video in place (youtube-nocookie, so YouTube sets no
// cookies until someone presses play); only one plays at a time.
export function AiVideos({ analysis }: { analysis: AiAnalysis | null }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const videos = (analysis?.videos ?? []).map((video) => ({ ...video, id: youtubeId(video.url), title: decodeEntities(video.title) }));
  return (
    <article className={styles.resultCard}>
      <p className={styles.eyebrow}>Beauty Finder · Videos</p>
      <h3>Relevant videos</h3>
      {videos.length > 0 ? (
        <>
          <ul className={styles.videoGrid}>
            {videos.map((video) => (
              <li key={video.url} className={styles.videoTile}>
                {video.id && playing === video.id ? (
                  <div className={styles.videoFrame}>
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
                      title={video.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className={styles.videoThumb}
                    onClick={() => (video.id ? setPlaying(video.id) : window.open(video.url, "_blank", "noopener"))}
                    aria-label={`Play video: ${video.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- remote YouTube thumbnail */}
                    <img
                      src={video.thumbnailUrl || (video.id ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : "")}
                      alt=""
                      loading="lazy"
                    />
                    <span className={styles.videoPlay} aria-hidden="true">
                      ▶
                    </span>
                  </button>
                )}
                <p className={styles.videoTitle}>{video.title}</p>
                <p className={styles.videoChannel}>
                  {video.channel}
                  {" · "}
                  <a href={video.url} target="_blank" rel="noopener noreferrer">
                    Open on YouTube
                  </a>
                </p>
              </li>
            ))}
          </ul>
          <p className={styles.disclaimer}>Videos are from YouTube and chosen by search, not reviewed by GlowNomi.</p>
        </>
      ) : (
        <p>
          <MockBadge>After an AI answer</MockBadge>{" "}
          {analysis
            ? "No videos were found for this answer. Videos need a YOUTUBE_API_KEY on the server."
            : "Ask GlowNomi AI on the Question analysis tab and related videos appear here."}
        </p>
      )}
    </article>
  );
}

export function AiRemedies({ analysis }: { analysis: AiAnalysis | null }) {
  const ideas = analysis?.result?.naturalCareIdeas ?? [];
  return (
    <article className={styles.resultCard}>
      <p className={styles.eyebrow}>Beauty Finder · Natural care ideas</p>
      <h3>Natural care ideas</h3>
      {ideas.length > 0 ? (
        <>
          {analysis?.result?.naturalCareSource === "guide" ? (
            <p className={styles.small}>
              The AI didn’t suggest any for this answer, so these are gentle, everyday habits from GlowNomi’s care guide
              for the concerns in your question.
            </p>
          ) : null}
          <ul>
            {ideas.map((idea) => (
              <li key={idea.title}>
                <strong>{idea.title}.</strong> {idea.description} {idea.caution ? <em>{idea.caution}</em> : null}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          <MockBadge>After an AI answer</MockBadge>{" "}
          {analysis ? "The analysis didn’t suggest any ideas that are safe to try for this." : "Ask GlowNomi AI on the Question analysis tab first."}
        </p>
      )}
      <p>GlowNomi is educational and doesn’t give medical advice.</p>
    </article>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  amazon: "Amazon", ebay: "eBay", aliexpress: "AliExpress", alibaba: "Alibaba", shopify: "Shopify store",
};

function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span className={styles.reviewStars} aria-label={`${value.toFixed(1)} out of 5 stars`}>
      <span aria-hidden="true">{"★".repeat(full)}{"☆".repeat(Math.max(0, 5 - full))}</span> {value.toFixed(1)}
    </span>
  );
}

// Review insights: only what stores actually report (star ratings, positive-review shares, seller feedback), with a
// link to read the reviews on the store's page. GlowNomi doesn't write or summarise reviews itself.
export function AiReviews({ analysis }: { analysis: AiAnalysis | null }) {
  const signals = (analysis?.retailerOffers ?? [])
    .filter((o) => o.rating !== null || o.ratingText)
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  const rated = signals.filter((o) => o.rating !== null) as (AiAnalysis["retailerOffers"][number] & { rating: number })[];
  // Rounded to one decimal half-up (4.45 -> 4.5; plain toFixed would show 4.4 because of binary floating point).
  const average = rated.length ? Math.round((rated.reduce((sum, o) => sum + o.rating, 0) / rated.length) * 10 + 1e-9) / 10 : null;
  const sources = [...new Set(signals.map((o) => SOURCE_LABEL[o.source] ?? o.source))];

  return (
    <article className={styles.resultCard}>
      <p className={styles.eyebrow}>Beauty Finder · Review insights</p>
      <h3>What shoppers report</h3>
      {!analysis ? (
        <p>
          <MockBadge>After an AI answer</MockBadge> Ask GlowNomi AI on the Question analysis tab. Ratings that stores report
          for the products it finds appear here.
        </p>
      ) : signals.length === 0 ? (
        <ReviewLinks analysis={analysis} />
      ) : (
        <>
          <div className={styles.reviewSummary}>
            {average !== null ? (
              <p>
                <b>Average store rating</b> <Stars value={average} /> <span>across {rated.length} rated product{rated.length === 1 ? "" : "s"}</span>
              </p>
            ) : null}
            <p>
              <b>{signals.length}</b> product{signals.length === 1 ? "" : "s"} with shopper signals from {sources.join(", ")}
            </p>
          </div>
          <ul className={styles.reviewList}>
            {signals.slice(0, 10).map((offer) => (
              <li key={offer.url}>
                {offer.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- remote retailer thumbnail
                  <img src={offer.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <span className={styles.reviewNoImage} aria-hidden="true" />
                )}
                <div>
                  <p className={styles.reviewTitle}>{offer.title}</p>
                  <p className={styles.reviewMeta}>
                    <span className={styles.reviewSource}>{SOURCE_LABEL[offer.source] ?? offer.source}</span>
                    {offer.rating !== null ? <Stars value={offer.rating} /> : null}
                    {offer.ratingText ? <span>{offer.ratingText}</span> : null}
                    {offer.priceUsd !== null ? <span>${offer.priceUsd.toFixed(2)}</span> : null}
                  </p>
                </div>
                <a href={offer.url} target="_blank" rel="noopener noreferrer sponsored" className={styles.reviewLink}>
                  Read reviews ↗
                </a>
              </li>
            ))}
          </ul>
          <p className={styles.disclaimer}>
            Ratings and review scores are as reported by each store and can change. Seller feedback is about the seller,
            not the product. GlowNomi doesn’t write or edit reviews; links may earn a commission.
          </p>
        </>
      )}
    </article>
  );
}

// No store ratings came with the answer (no retailer keys, or none reported): point to where people's reviews of the
// picked catalog products can be read, instead of an empty tab. GlowNomi still writes no reviews itself.
function ReviewLinks({ analysis }: { analysis: AiAnalysis }) {
  const picks = analysis.catalogMatches.slice(0, 8);
  return (
    <>
      <p>
        No store ratings came with this answer (they need AliExpress, eBay or Amazon keys in the backend settings).
        {picks.length > 0 ? " Here is where to read what people say about the products picked for it:" : ""}
      </p>
      {picks.length > 0 ? (
        <ul className={styles.reviewList}>
          {picks.map(({ productId, detail }) => {
            const name = detail.product.name;
            const brand = detail.brand?.name ?? "";
            const search = encodeURIComponent(`${brand} ${name} review`.trim());
            const source = detail.product.source;
            const image = detail.product.image;
            return (
              <li key={productId}>
                {image?.kind === "photo" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- remote Open Beauty Facts photo
                  <img src={image.url} alt="" loading="lazy" />
                ) : (
                  <span className={styles.reviewNoImage} aria-hidden="true" />
                )}
                <div>
                  <p className={styles.reviewTitle}>
                    <Link href={`/products/${detail.product.slug}`}>{name}</Link>
                  </p>
                  <p className={styles.reviewMeta}>
                    {brand ? <span className={styles.reviewSource}>{brand}</span> : null}
                    {detail.category?.name ? <span>{detail.category.name}</span> : null}
                  </p>
                </div>
                <p className={styles.reviewLinks}>
                    <a className={styles.reviewLink} href={`https://www.youtube.com/results?search_query=${search}`} target="_blank" rel="noopener noreferrer">
                      Video reviews ↗
                    </a>
                    <a className={styles.reviewLink} href={`https://www.google.com/search?q=${search}`} target="_blank" rel="noopener noreferrer">
                      Search reviews ↗
                    </a>
                    {source ? (
                      <a className={styles.reviewLink} href={source.url} target="_blank" rel="noopener noreferrer">
                        {source.name} page ↗
                      </a>
                    ) : null}
                </p>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className={styles.disclaimer}>Links open outside GlowNomi. GlowNomi doesn’t write, pick or summarise reviews.</p>
    </>
  );
}
