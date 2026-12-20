"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { BILLING, type Billing } from "@/data/premium";
import { api, ApiError, NETWORK_ERROR } from "@/lib/api/client";
import { API_ENABLED } from "@/lib/api/config";
import styles from "@/components/layout/Page.module.css";

// With the API off: a walk-through with no payment fields, no requests and no activation. With it on, "Continue to
// payment" opens Stripe's hosted checkout (card details never touch GlowNomi); if payments aren't configured on the
// server, the preview completes as before and says so.
export function CheckoutPreview() {
  const [billing, setBilling] = useState<Billing>(BILLING[0]);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<string>();
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(undefined);
    setNeedsSignIn(false);
    if (API_ENABLED) {
      setBusy(true);
      try {
        const { url } = await api<{ url: string }>("billing/checkout", { method: "POST", body: { interval: billing.id } });
        window.location.assign(url);
        return;
      } catch (error) {
        if (!(error instanceof ApiError)) return setMessage(NETWORK_ERROR);
        if (error.status === 401) {
          setNeedsSignIn(true);
          return setMessage("Sign in or create an account first, then come back to finish.");
        }
        if (error.code !== "payments_unavailable") return setMessage(error.message);
      } finally {
        setBusy(false);
      }
    }
    setDone(true);
  }

  if (done) return <PreviewDone onRestart={() => setDone(false)} />;
  return (
    <form className={styles.stack} aria-label="Checkout preview" onSubmit={submit}>
      <fieldset className={styles.fieldset}>
        <legend>Billing interval</legend>
        <div className={styles.chips}>
          {BILLING.map((option) => (
            <label key={option.id} className={styles.chip}>
              <input type="radio" name="billing" checked={billing.id === option.id} onChange={() => setBilling(option)} />
              {option.label} · {option.price}
            </label>
          ))}
        </div>
      </fieldset>
      <OrderSummary billing={billing} />
      <section className={styles.panel} aria-labelledby="payment-title">
        <h2 id="payment-title" className={styles.panelTitle}>
          Payment
        </h2>
        <p>
          {API_ENABLED
            ? "You’ll enter your card on Stripe’s secure page, which shows the price, billing terms and cancellation details before anything is charged. GlowNomi never sees your card number."
            : "Payment isn’t available in this preview, so there are no card or payment fields. A connected checkout would show the price, billing terms and cancellation details before anything was charged."}
        </p>
      </section>
      {message ? (
        <p className={styles.error} role="alert">
          {message} {needsSignIn ? <Link href="/sign-in">Sign in</Link> : null}
        </p>
      ) : null}
      <Button type="submit" className={styles.buttonLink} disabled={busy}>
        {API_ENABLED ? (busy ? "Opening secure checkout…" : "Continue to payment") : "Complete preview"}
      </Button>
    </form>
  );
}

function OrderSummary({ billing }: { billing: Billing }) {
  const rows = [
    ["Plan", "GlowNomi Premium"],
    ["Billing", billing.label],
    ["Price", billing.price],
    ["Due today", "Nothing. This is a preview."],
  ];
  return (
    <section className={styles.panel} aria-labelledby="order-summary-title">
      <h2 id="order-summary-title" className={styles.panelTitle}>
        Order summary
      </h2>
      <dl className={styles.facts}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PreviewDone({ onRestart }: { onRestart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className={styles.panel} role="status" aria-labelledby="checkout-done-title">
      <h2 id="checkout-done-title" ref={heading} tabIndex={-1} className={styles.panelTitle}>
        Preview complete
      </h2>
      <p>No payment was taken, no subscription was created and Premium wasn’t activated. This is a prototype.</p>
      <div className={styles.row}>
        <Button variant="secondary" onClick={onRestart}>
          Start the preview again
        </Button>
        <Link href="/premium">Back to plans</Link>
      </div>
    </section>
  );
}
