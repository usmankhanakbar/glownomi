"use client";

import { useEffect, useState, type ReactNode } from "react";
import { parseRecent, withViewed } from "@/data/comparisons";
import type { WriteResult } from "@/lib/storage/saved-data";
import { updateSavedData, useSavedDataStatus } from "@/lib/storage/useSavedData";
import { ComparisonLinks } from "./ComparisonLinks";
import styles from "./CompareLanding.module.css";

type Pair = { firstId: string; secondId: string };

// Comparisons opened in this browser, newest first. A valid comparison passes `viewing`, which records it.
export function RecentComparisons({ names, viewing }: { names: Record<string, string>; viewing?: Pair }) {
  const status = useSavedDataStatus();
  const [result, setResult] = useState<WriteResult | null>(null);
  const [firstId, secondId] = [viewing?.firstId, viewing?.secondId];

  useEffect(() => {
    if (!firstId || !secondId) return;
    // A tick later, so a remount (React Strict Mode) records the view once.
    const timer = setTimeout(() => {
      setResult(updateSavedData((data) => withViewed(data, firstId, secondId, new Date().toISOString())));
    }, 0);
    return () => clearTimeout(timer);
  }, [firstId, secondId]);

  let body: ReactNode;
  if (status.state === "loading") body = <p>Loading your recent comparisons…</p>;
  else if (status.state === "unavailable") body = <p>Saving is off in this browser, so recent comparisons aren’t kept.</p>;
  else if (status.state === "invalid" || status.state === "newer") body = <p>Your saved data can’t be read, so recent comparisons aren’t shown.</p>;
  else {
    const known = (id: string) => Object.hasOwn(names, id);
    const saved = status.state === "ready" ? (parseRecent(status.saved.data.recentComparisons) ?? []) : [];
    const recent = saved.filter((r) => known(r.firstId) && known(r.secondId));
    body = recent.length ? (
      <ComparisonLinks pairs={recent} names={names} viewing={viewing} />
    ) : (
      <p>
        <span aria-hidden="true">✳</span> Comparisons you open appear here.
      </p>
    );
  }
  const failed = result !== null && result !== "ok" && (status.state === "ready" || status.state === "empty");

  return (
    <section aria-labelledby="recent-comparisons-title">
      <div className={styles.collectionHeading}>
        <div>
          <p className={styles.eyebrow}>Pick up where you left off</p>
          <h2 id="recent-comparisons-title">Recent comparisons</h2>
          <p>Your recently viewed comparisons are saved in this browser only.</p>
        </div>
      </div>
      <div className={styles.recentBox}>
        {failed ? <p role="alert">This browser couldn’t save this comparison to your recent list.</p> : null}
        {body}
      </div>
    </section>
  );
}
