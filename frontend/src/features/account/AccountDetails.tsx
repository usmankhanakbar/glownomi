"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { api, ApiError, NETWORK_ERROR, setSession, type Session } from "@/lib/api/client";
import { API_ENABLED } from "@/lib/api/config";
import { useSession } from "@/lib/api/useSession";
import { forgetLocalCopy } from "@/lib/storage/server-sync";
import styles from "@/components/layout/Page.module.css";

// The account details panel. With the API off it renders the page's demo content (children) unchanged.
export function AccountDetails({ children }: { children: ReactNode }) {
  const session = useSession();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (!API_ENABLED) return <>{children}</>;
  if (session === null) return <p className={styles.small}>Checking your account…</p>;
  if (!session.authenticated || !session.user) {
    return (
      <>
        <p>You’re not signed in, so anything you save stays in this browser only.</p>
        <p className={styles.row}>
          <Link href="/sign-in">Sign in</Link>
          <Link href="/sign-up">Create an account</Link>
        </p>
      </>
    );
  }

  const user = session.user;
  const rows = [
    { label: "Name", value: user.name || "Not set" },
    { label: "Email", value: user.email },
    { label: "Plan", value: user.planLabel },
  ];

  async function signOut() {
    setBusy(true);
    setMessage(undefined);
    try {
      setSession(await api<Session>("auth/sign-out", { method: "POST" }));
      forgetLocalCopy(); // the account keeps the data; this browser's copy goes
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function manage() {
    setMessage(undefined);
    try {
      const { url } = await api<{ url: string }>("billing/portal", { method: "POST" });
      window.location.assign(url);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : NETWORK_ERROR);
    }
  }

  return (
    <>
      <dl className={styles.facts}>
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {message ? (
        <p className={styles.error} role="alert">
          {message}
        </p>
      ) : null}
      <div className={styles.row}>
        {user.plan === "premium" ? (
          <Button variant="secondary" onClick={manage}>
            Manage subscription
          </Button>
        ) : null}
        {user.isStaff ? <Link href="/admin">Open the admin workspace</Link> : null}
        <Button variant="secondary" onClick={signOut} disabled={busy}>
          {busy ? "Signing out…" : "Sign out"}
        </Button>
      </div>
    </>
  );
}
