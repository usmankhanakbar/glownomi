"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { resetSavedData, useSavedDataStatus } from "@/lib/storage/useSavedData";
import styles from "./SavedDataNotice.module.css";

type ResetOutcome = "done" | "failed" | null;

// Shows storage problems instead of hiding them. Saved data is never replaced without the user's confirmation.
export function SavedDataNotice() {
  const status = useSavedDataStatus();
  const [confirming, setConfirming] = useState(false);
  const [outcome, setOutcome] = useState<ResetOutcome>(null);

  // autoFocus moves focus here after a reset, because the button that opened the dialog has gone.
  const dismiss = (
    <Button variant="secondary" onClick={() => setOutcome(null)} autoFocus>
      Dismiss
    </Button>
  );

  let message: ReactNode = null;
  if (outcome === "failed") {
    message = (
      <StatusMessage tone="error" title="Saved data couldn't be reset" action={dismiss}>
        <p>This browser blocked the change. You can also clear site data for GlowNomi in the browser’s settings.</p>
      </StatusMessage>
    );
  } else if (status.state === "unavailable") {
    message = (
      <StatusMessage tone="warning" title="Saving is off in this browser">
        <p>
          You can keep browsing, but anything you add won’t be kept. To turn saving back on, allow site data for
          GlowNomi in your browser’s settings, then reload the page.
        </p>
      </StatusMessage>
    );
  } else if (status.state === "invalid" || status.state === "newer") {
    message = (
      <StatusMessage
        tone="error"
        title={
          status.state === "invalid" ? "Saved data couldn't be read" : "Saved data is from a newer version of GlowNomi"
        }
        action={
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            Reset saved data
          </Button>
        }
      >
        <p>
          GlowNomi has left it untouched. Resetting removes everything GlowNomi saved in this browser, so only reset if
          you don’t need it.
        </p>
      </StatusMessage>
    );
  } else if (outcome === "done") {
    message = <StatusMessage tone="success" title="Saved data was reset" action={dismiss} />;
  }

  return (
    <>
      {message ? <div className={styles.notice}>{message}</div> : null}
      <ConfirmDialog
        open={confirming}
        title="Reset saved data?"
        description="This removes everything GlowNomi has saved in this browser. It can’t be undone."
        confirmLabel="Reset data"
        tone="danger"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          setOutcome(resetSavedData() === "ok" ? "done" : "failed");
        }}
      />
    </>
  );
}
