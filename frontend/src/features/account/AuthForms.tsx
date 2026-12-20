"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError, NETWORK_ERROR, setSession, type Session } from "@/lib/api/client";
import { API_ENABLED } from "@/lib/api/config";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import fieldStyles from "@/components/ui/TextField.module.css";
import { focusFirstInvalid } from "@/lib/focus";
import {
  EMAIL_ERROR,
  isEmail,
  newPasswordErrors,
  PASSWORD_RULES,
  passwordStrength,
  RESET_DEMO_CODE,
  resetErrors,
  signInErrors,
  signUpErrors,
  type Errors,
} from "@/lib/validation";
import styles from "@/components/layout/Page.module.css";

// Inputs have no `name` and live only in component state, which is cleared when a form finishes, so passwords and
// reset details never reach storage, a URL or a log. With the API off these are demos and nothing is sent; with it
// on (NEXT_PUBLIC_GLOWNOMI_API=on) they create and sign in to real accounts over the same-origin /api/v1 proxy.

export function DemoAuthNotice() {
  if (API_ENABLED) {
    return (
      <p className={styles.notice}>
        Your account keeps your shelves, routines and preferences in step across devices. Passwords are stored only as
        secure hashes.
      </p>
    );
  }
  return (
    <p className={styles.notice}>
      <strong>Demo only.</strong> No account is created, no email is sent and passwords are never stored. Use made-up
      details.
    </p>
  );
}

const hasErrors = (errors: object) => Object.keys(errors).length > 0;

// Maps an API failure onto the form's own fields; anything else becomes a message above the button.
function apiFailure<K extends string>(error: unknown, fields: readonly K[]): { errors: Errors<K>; message?: string } {
  if (!(error instanceof ApiError)) return { errors: {}, message: NETWORK_ERROR };
  const errors: Errors<K> = {};
  for (const key of fields) if (error.errors[key]) errors[key] = error.errors[key];
  return hasErrors(errors) ? { errors } : { errors, message: error.message };
}

function FormMessage({ message }: { message?: string }) {
  return message ? (
    <p className={fieldStyles.error} role="alert">
      {message}
    </p>
  ) : null;
}

function SignedInDone({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className={styles.panel} role="status">
      <h2 ref={heading} tabIndex={-1} className={styles.panelTitle}>
        {title}
      </h2>
      <p>{children}</p>
      <p className={styles.row}>
        <Link href="/account">Go to your account</Link>
        <Link href="/routine">Open My Routine</Link>
      </p>
    </div>
  );
}

type PasswordProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  error?: string;
  strength?: boolean;
};

export function PasswordField({ label, value, onChange, autoComplete, error, strength = false }: PasswordProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const describedBy = [strength && `${id}-strength`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={fieldStyles.field}>
      <label htmlFor={id} className={fieldStyles.label}>
        {label}
      </label>
      <div className={styles.passwordRow}>
        <input
          id={id}
          type={visible ? "text" : "password"}
          className={fieldStyles.input}
          value={value}
          autoComplete={autoComplete}
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button variant="secondary" aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-controls={id} onClick={() => setVisible(!visible)}>
          {visible ? "Hide" : "Show"}
        </Button>
      </div>
      {strength ? <StrengthFeedback id={`${id}-strength`} password={value} /> : null}
      {error ? (
        <p id={`${id}-error`} className={fieldStyles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function StrengthFeedback({ id, password }: { id: string; password: string }) {
  const { score, label } = passwordStrength(password);
  return (
    <div id={id} className={styles.stack}>
      <p className={styles.small}>Strength: {label || "nothing entered yet"}</p>
      <meter className={styles.meter} min={0} max={PASSWORD_RULES.length} value={score} aria-hidden="true" />
      <ul className={styles.rules}>
        {PASSWORD_RULES.map((rule) => (
          <li key={rule.label} data-met={rule.met(password)}>
            {rule.met(password) ? "Met" : "Missing"}: {rule.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DemoDone({ title, children, onRestart }: { title: string; children: ReactNode; onRestart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className={styles.panel} role="status">
      <h2 ref={heading} tabIndex={-1} className={styles.panelTitle}>
        {title}
      </h2>
      <p>{children}</p>
      <Button variant="secondary" className={styles.buttonLink} onClick={onRestart}>
        Try the demo again
      </Button>
    </div>
  );
}

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors<"email" | "password">>({});
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = signInErrors(email, password);
    setErrors(found);
    setMessage(undefined);
    if (hasErrors(found)) return focusFirstInvalid(form);
    if (API_ENABLED) {
      setBusy(true);
      try {
        setSession(await api<Session>("auth/sign-in", { method: "POST", body: { email, password } }));
      } catch (error) {
        const failure = apiFailure(error, ["email", "password"] as const);
        setErrors(failure.errors);
        setMessage(failure.message);
        setPassword("");
        return focusFirstInvalid(form);
      } finally {
        setBusy(false);
      }
    }
    setEmail("");
    setPassword("");
    setDone(true);
  }

  if (done && API_ENABLED) {
    return <SignedInDone title="You’re signed in">Your shelves, routines and preferences now follow your account.</SignedInDone>;
  }
  if (done) {
    return (
      <DemoDone title="Sign-in preview complete" onRestart={() => setDone(false)}>
        Sign-in isn’t connected, so you aren’t signed in. Nothing was checked, sent or saved.
      </DemoDone>
    );
  }
  return (
    <form className={styles.form} noValidate aria-label="Sign in" onSubmit={submit}>
      <TextField label="Email" type="email" autoComplete="email" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" value={password} autoComplete="current-password" error={errors.password} onChange={setPassword} />
      <FormMessage message={message} />
      <Button type="submit" className={styles.buttonLink} disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <p className={styles.row}>
        <Link href="/forgot-password">Forgot your password?</Link>
        <Link href="/sign-up">{API_ENABLED ? "Create an account" : "Create a demo account"}</Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const [values, setValues] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Errors<"name" | "email" | "password" | "confirm">>({});
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (key: keyof typeof values) => (value: string) => setValues({ ...values, [key]: value });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = signUpErrors(values.name, values.email, values.password, values.confirm);
    setErrors(found);
    setMessage(undefined);
    if (hasErrors(found)) return focusFirstInvalid(form);
    if (API_ENABLED) {
      setBusy(true);
      try {
        setSession(await api<Session>("auth/sign-up", { method: "POST", body: values }));
      } catch (error) {
        const failure = apiFailure(error, ["name", "email", "password", "confirm"] as const);
        setErrors(failure.errors);
        setMessage(failure.message);
        return focusFirstInvalid(form);
      } finally {
        setBusy(false);
      }
    }
    setValues({ name: "", email: "", password: "", confirm: "" });
    setDone(true);
  }

  if (done && API_ENABLED) {
    return (
      <SignedInDone title="Your account is ready">
        You’re signed in. Anything you’d already saved in this browser is now kept with your account.
      </SignedInDone>
    );
  }
  if (done) {
    return (
      <DemoDone title="Sign-up preview complete" onRestart={() => setDone(false)}>
        No account was created, no email was sent and none of the details were saved.
      </DemoDone>
    );
  }
  return (
    <form className={styles.form} noValidate aria-label={API_ENABLED ? "Create an account" : "Create a demo account"} onSubmit={submit}>
      <TextField label="Name" autoComplete="name" value={values.name} error={errors.name} onChange={(e) => set("name")(e.target.value)} />
      <TextField label="Email" type="email" autoComplete="email" value={values.email} error={errors.email} onChange={(e) => set("email")(e.target.value)} />
      <PasswordField label="Password" value={values.password} autoComplete="new-password" error={errors.password} strength onChange={set("password")} />
      <PasswordField label="Confirm password" value={values.confirm} autoComplete="new-password" error={errors.confirm} onChange={set("confirm")} />
      <FormMessage message={message} />
      <Button type="submit" className={styles.buttonLink} disabled={busy}>
        {API_ENABLED ? (busy ? "Creating your account…" : "Create account") : "Create demo account"}
      </Button>
      <p>
        {API_ENABLED ? "Already have an account?" : "Already tried it?"} <Link href="/sign-in">Sign in</Link>
      </p>
    </form>
  );
}

// Two steps, as a real reset would have: ask for a code, then use it to choose a new password.
export function ResetPasswordFlow() {
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [email, setEmail] = useState(""); // carried to step two when the API is on; cleared when the flow ends
  if (step === "done" && API_ENABLED) {
    return (
      <div className={styles.panel} role="status">
        <h2 className={styles.panelTitle}>Your password was changed</h2>
        <p>Sign in with your new password.</p>
        <Link href="/sign-in" className={styles.buttonLink}>
          Sign in
        </Link>
      </div>
    );
  }
  if (step === "done") {
    return (
      <DemoDone title="Password reset preview complete" onRestart={() => setStep("request")}>
        No password was changed or saved, and no email was sent.
      </DemoDone>
    );
  }
  if (step === "verify") {
    return (
      <ResetVerify
        email={email}
        onDone={() => {
          setEmail("");
          setStep("done");
        }}
        onBack={() => setStep("request")}
      />
    );
  }
  return (
    <ResetRequest
      onDone={(address) => {
        setEmail(address);
        setStep("verify");
      }}
    />
  );
}

function ResetRequest({ onDone }: { onDone: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage(undefined);
    if (!isEmail(email)) {
      setError(EMAIL_ERROR);
      return focusFirstInvalid(form);
    }
    setError(undefined);
    if (API_ENABLED) {
      setBusy(true);
      try {
        await api("auth/password-reset", { method: "POST", body: { email } });
      } catch (failure) {
        const result = apiFailure(failure, ["email"] as const);
        setError(result.errors.email);
        setMessage(result.message);
        return;
      } finally {
        setBusy(false);
      }
    }
    onDone(email.trim());
  }

  return (
    <form className={styles.form} noValidate aria-label="Reset your password" onSubmit={submit}>
      <TextField label="Email" type="email" autoComplete="email" value={email} error={error} onChange={(e) => setEmail(e.target.value)} />
      <FormMessage message={message} />
      <Button type="submit" className={styles.buttonLink} disabled={busy}>
        {API_ENABLED ? (busy ? "Sending…" : "Email me a reset code") : "Get a demo reset code"}
      </Button>
      <p>
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}

const CODE_ERROR = "Enter the six-digit code from the email.";

function ResetVerify({ email, onDone, onBack }: { email: string; onDone: () => void; onBack: () => void }) {
  const [values, setValues] = useState({ code: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Errors<"code" | "password" | "confirm">>({});
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof values) => (value: string) => setValues({ ...values, [key]: value });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage(undefined);
    const found: Errors<"code" | "password" | "confirm"> = API_ENABLED
      ? { ...(/^\d{6}$/.test(values.code.trim()) ? {} : { code: CODE_ERROR }), ...newPasswordErrors(values.password, values.confirm) }
      : resetErrors(values.code, values.password, values.confirm);
    setErrors(found);
    if (hasErrors(found)) return focusFirstInvalid(form);
    if (API_ENABLED) {
      setBusy(true);
      try {
        await api("auth/password-reset/confirm", { method: "POST", body: { email, ...values, code: values.code.trim() } });
      } catch (error) {
        const failure = apiFailure(error, ["code", "password", "confirm"] as const);
        setErrors(failure.errors);
        setMessage(failure.message);
        return focusFirstInvalid(form);
      } finally {
        setBusy(false);
      }
      setValues({ code: "", password: "", confirm: "" });
    }
    onDone();
  }

  return (
    <form className={styles.form} noValidate aria-label="Choose a new password" onSubmit={submit}>
      <p className={styles.notice} role="status">
        {API_ENABLED
          ? `If an account uses ${email}, we’ve emailed it a six-digit code. It works once and expires soon.`
          : `No email was sent. In this preview, use the code ${RESET_DEMO_CODE}.`}
      </p>
      <TextField label="Reset code" inputMode="numeric" autoComplete="one-time-code" value={values.code} error={errors.code} onChange={(e) => set("code")(e.target.value)} />
      <PasswordField label="New password" value={values.password} autoComplete="new-password" error={errors.password} strength onChange={set("password")} />
      <PasswordField label="Confirm new password" value={values.confirm} autoComplete="new-password" error={errors.confirm} onChange={set("confirm")} />
      <FormMessage message={message} />
      <div className={styles.row}>
        <Button type="submit" disabled={busy}>
          {busy ? "Resetting…" : "Reset password"}
        </Button>
        <Button variant="secondary" onClick={onBack}>
          Use a different email
        </Button>
      </div>
    </form>
  );
}
