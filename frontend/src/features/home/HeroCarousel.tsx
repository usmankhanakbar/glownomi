"use client";
/* eslint-disable @next/next/no-img-element -- the prototype photos; the mosaic needs plain, absolutely placed images */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import styles from "./HeroCarousel.module.css";

// The prototype's slides, in its order, served from public/images/.
const SLIDES: readonly { src: string; alt: string }[] = [
  { src: "/images/beauty-campaign.webp", alt: "Woman holding a skincare cream" },
  { src: "/images/beauty-serum.webp", alt: "Woman with a skincare serum" },
  { src: "/images/beauty-lipstick.webp", alt: "Woman with lipstick" },
  { src: "/images/beauty-hair.webp", alt: "Woman with hair oil" },
  { src: "/images/beauty-sunscreen.webp", alt: "Woman with sunscreen" },
];

// Timing from the prototype's app.js: a new slide every 3 s, revealed by a 6×4 mosaic that finishes at 900 ms.
const INTERVAL_MS = 3000;
const MOSAIC_MS = 900;
const TILE_STAGGER_MS = 45;
const ROWS = 4;
const COLUMNS = 6;
const TILES = Array.from({ length: ROWS * COLUMNS }, (_, i) => ({ row: Math.floor(i / COLUMNS), column: i % COLUMNS }));

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;
const watchReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

function ImageLabel() {
  return (
    <p className={styles.label}>
      <span aria-hidden="true">✳</span> A little more clarity
      <br />
      <b>for your kind of beauty.</b>
    </p>
  );
}

export function HeroCarousel() {
  const slides = SLIDES;
  const [selected, setSelected] = useState(0); // the dot that is pressed
  const [shown, setShown] = useState(0); // the slide fully on screen; differs from `selected` while the mosaic plays
  // Autoplay runs unless someone pauses it, and never by itself for people who prefer reduced motion
  // (the server render assumes they do, so nothing moves before hydration).
  const reducedMotion = useSyncExternalStore(watchReducedMotion, prefersReducedMotion, () => true);
  const [choice, setChoice] = useState<"auto" | "paused" | "playing">("auto");
  const playing = choice === "playing" || (choice === "auto" && !reducedMotion);
  const finishTimer = useRef<number | undefined>(undefined);
  const selectedRef = useRef(0);

  function show(index: number) {
    window.clearTimeout(finishTimer.current);
    selectedRef.current = index;
    setSelected(index);
    if (prefersReducedMotion()) {
      setShown(index);
      return;
    }
    finishTimer.current = window.setTimeout(() => setShown(index), MOSAIC_MS);
  }

  useEffect(() => () => window.clearTimeout(finishTimer.current), []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) show((selectedRef.current + 1) % SLIDES.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [playing, selected]); // a dot press restarts the 3 s count, as in the prototype

  return (
    <div className={styles.frame} role="region" aria-roledescription="carousel" aria-label="Beauty inspiration">
      <div className={styles.slides}>
        {slides.map((slide, index) => (
          <img
            key={slide.src}
            src={slide.src}
            alt={slide.alt}
            aria-hidden={index !== selected}
            className={index === shown ? `${styles.slide} ${styles.active}` : styles.slide}
            fetchPriority={index === 0 ? "high" : undefined}
          />
        ))}
        {selected !== shown ? (
          <div key={selected} className={styles.mosaic} aria-hidden="true">
            {TILES.map(({ row, column }) => (
              <span key={`${row}-${column}`} className={styles.tile} style={{ animationDelay: `${(row + column) * TILE_STAGGER_MS}ms` }}>
                <img src={slides[selected].src} alt="" style={{ left: `${-column * 100}%`, top: `${-row * 100}%` }} />
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <ImageLabel />
      <div className={styles.controls} role="group" aria-label="Beauty inspiration slides">
        {slides.map((slide, index) => (
          <button
            key={slide.src}
            type="button"
            className={styles.dot}
            aria-label={`Show slide ${index + 1}`}
            aria-pressed={index === selected}
            onClick={() => show(index)}
          />
        ))}
        {/* Not in the prototype: WCAG 2.2.2 needs a way to stop content that moves on its own. */}
        <button
          type="button"
          className={styles.pause}
          aria-label={playing ? "Pause slideshow" : "Play slideshow"}
          onClick={() => setChoice(playing ? "paused" : "playing")}
        >
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
        </button>
      </div>
    </div>
  );
}
