"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { API_ENABLED } from "@/lib/api/config";
import styles from "./Finder.module.css";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 1600; // captured photos are scaled down; the server re-encodes them again before analysis

type Facing = "user" | "environment";

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access was blocked. Allow the camera for this site in your browser’s settings, or add a photo instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device. Add a photo instead.";
  if (name === "NotReadableError") return "The camera is being used by another app. Close it and try again.";
  return "The camera couldn’t start. Add a photo instead.";
}

// The photo stays in this tab. With the API on it can be included in the Finder's AI answer (only when the person
// ticks that box); it is never stored in the browser. The object URL is released when the photo goes.
type PhotoPreviewProps = {
  onChange: (photo: File | null) => void;
  includeInAi?: boolean; // connected mode: whether this photo goes with AI answers (unticked until the person says so)
  onIncludeInAi?: (include: boolean) => void;
};

export function PhotoPreview({ onChange, includeInAi = false, onIncludeInAi }: PhotoPreviewProps) {
  const headingId = useId();
  const hintId = useId();
  const [photo, setPhoto] = useState<{ url: string; name: string } | null>(null);
  const [error, setError] = useState("");
  const [camera, setCamera] = useState<{ facing: Facing; ready: boolean } | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const captureInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  const stopCamera = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };
  useEffect(() => stopCamera, []); // release the camera when the Finder unmounts

  function accept(file: File) {
    if (!ACCEPTED_TYPES.includes(file.type)) return setError("Choose a JPEG, PNG or WebP image.");
    if (file.size > MAX_BYTES) return setError("Choose an image smaller than 10 MB.");
    setError("");
    setPhoto({ url: URL.createObjectURL(file), name: file.name });
    onChange(file);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) accept(file);
  }

  async function openCamera(facing: Facing) {
    setError("");
    // Without getUserMedia (older browsers, or a page not served over HTTPS/localhost) fall back to the phone's own
    // camera app through the file input's capture hint.
    if (!navigator.mediaDevices?.getUserMedia) {
      if (!window.isSecureContext) setError("The live camera needs HTTPS. Using your device’s camera app instead.");
      captureInput.current?.click();
      return;
    }
    stopCamera();
    try {
      // This is where the browser asks for permission.
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      setCamera({ facing, ready: false });
    } catch (failure) {
      setCamera(null);
      setError(cameraError(failure));
    }
  }

  // Attach the stream once the <video> exists.
  useEffect(() => {
    const element = video.current;
    if (!camera || !element || !stream.current || element.srcObject === stream.current) return;
    element.srcObject = stream.current;
    void element.play().catch(() => undefined);
  }, [camera]);

  function closeCamera() {
    stopCamera();
    setCamera(null);
  }

  function capture() {
    const element = video.current;
    if (!element || !element.videoWidth) return;
    const scale = Math.min(1, MAX_SIDE / Math.max(element.videoWidth, element.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(element.videoWidth * scale);
    canvas.height = Math.round(element.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(element, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return setError("The photo couldn’t be captured. Try again.");
        closeCamera();
        accept(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.9,
    );
  }

  function remove() {
    setPhoto(null);
    onChange(null);
  }

  return (
    <div role="group" aria-labelledby={headingId} className={styles.photos}>
      <h3 id={headingId}>
        Photo <small>Optional</small>
      </h3>
      <p>1 photo · JPG, PNG or WebP · 10 MB · {photo ? "1 of 1 added" : "0 of 1 added"}</p>
      {camera ? (
        <div className={styles.camera}>
          <video
            ref={video}
            className={styles.cameraVideo}
            data-mirrored={camera.facing === "user"}
            playsInline
            muted
            aria-label="Camera preview"
            onLoadedMetadata={() => setCamera((c) => (c ? { ...c, ready: true } : c))}
          />
          <div className={styles.photoActions}>
            <button type="button" className={styles.upload} onClick={capture} disabled={!camera.ready}>
              ◉ Capture
            </button>
            <button
              type="button"
              className={styles.upload}
              onClick={() => openCamera(camera.facing === "user" ? "environment" : "user")}
            >
              ⇄ Switch camera
            </button>
            <button type="button" className={styles.upload} onClick={closeCamera}>
              Cancel
            </button>
          </div>
        </div>
      ) : photo ? (
        <div className={styles.photoRow}>
          <div
            role="img"
            aria-label={`Preview of ${photo.name}`}
            className={styles.photo}
            style={{ backgroundImage: `url("${photo.url}")` }}
          />
          <p>{API_ENABLED ? (includeInAi ? "Will be analysed with your question" : "Not sent unless you tick the box") : "Not analysed"}</p>
          <button type="button" className={styles.upload} onClick={remove}>
            Remove photo
          </button>
          {API_ENABLED && onIncludeInAi ? (
            <label className={styles.chip}>
              <input
                type="checkbox"
                checked={includeInAi}
                onChange={(event: ChangeEvent<HTMLInputElement>) => onIncludeInAi(event.target.checked)}
              />
              <span>Use this photo in my AI answer</span>
            </label>
          ) : null}
        </div>
      ) : (
        <div className={styles.photoActions}>
          <label className={styles.upload}>
            ＋ Add a photo
            <input type="file" accept={ACCEPTED_TYPES.join(",")} aria-describedby={hintId} onChange={choose} />
          </label>
          <button type="button" className={styles.upload} aria-describedby={hintId} onClick={() => openCamera("user")}>
            ◎ Take a photo
          </button>
          {/* Fallback only: opens the device's camera app where the live camera isn't available. */}
          <input
            ref={captureInput}
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            capture="user"
            hidden
            tabIndex={-1}
            onChange={choose}
          />
        </div>
      )}
      <p id={hintId}>
        {API_ENABLED
          ? "Your photo stays in this tab unless you include it in an AI answer. An included photo is kept for a day so your follow-up questions can use it, then deleted. It’s never saved in this browser."
          : "Your photo stays in this browser tab. It isn’t analysed, uploaded or saved, and it’s gone when you leave or reload the page."}
      </p>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
