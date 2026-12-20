"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { api, ApiError, NETWORK_ERROR } from "@/lib/api/client";
import { API_ENABLED } from "@/lib/api/config";
import { TextField } from "@/components/ui/TextField";
import { focusFirstInvalid } from "@/lib/focus";
import { CONTACT_TOPICS, contactErrors, MESSAGE_LENGTH, type ContactInput, type Errors } from "@/lib/validation";
import styles from "@/components/layout/Page.module.css";

const EMPTY: ContactInput = { name: "", email: "", topic: "", message: "" };

// With the API off this validates a message and shows what would be sent (nothing is sent, stored or logged). With
// it on, the same rules are checked again by the server and the message is delivered to the GlowNomi team.
export function ContactForm() {
  const [values, setValues] = useState<ContactInput>(EMPTY);
  const [errors, setErrors] = useState<Errors<keyof ContactInput>>({});
  const [preview, setPreview] = useState<ContactInput | null>(null);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (key: keyof ContactInput) => (value: string) => setValues({ ...values, [key]: value });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = contactErrors(values);
    setErrors(found);
    setMessage(undefined);
    if (Object.keys(found).length > 0) return focusFirstInvalid(form);
    if (API_ENABLED) {
      setBusy(true);
      try {
        await api("contact", { method: "POST", body: values });
        setSent(true);
      } catch (error) {
        if (error instanceof ApiError) {
          const fieldErrors = error.errors as Errors<keyof ContactInput>;
          setErrors(fieldErrors);
          setMessage(Object.keys(fieldErrors).length === 0 ? error.message : undefined);
        } else {
          setMessage(NETWORK_ERROR);
        }
        return focusFirstInvalid(form);
      } finally {
        setBusy(false);
      }
    }
    setPreview(values);
    setValues(EMPTY);
  }

  if (preview) return <ContactPreview input={preview} sent={sent} onReset={() => { setPreview(null); setSent(false); }} />;
  return (
    <form className={styles.form} noValidate aria-label="Contact GlowNomi" onSubmit={submit}>
      <TextField label="Your name" autoComplete="name" value={values.name} error={errors.name} onChange={(e) => set("name")(e.target.value)} />
      <TextField label="Email" type="email" autoComplete="email" value={values.email} error={errors.email} onChange={(e) => set("email")(e.target.value)} />
      <TopicField value={values.topic} error={errors.topic} onChange={set("topic")} />
      <MessageField value={values.message} error={errors.message} onChange={set("message")} />
      {message ? (
        <p className={styles.error} role="alert">
          {message}
        </p>
      ) : null}
      <Button type="submit" className={styles.buttonLink} disabled={busy}>
        {API_ENABLED ? (busy ? "Sending…" : "Send message") : "Preview message"}
      </Button>
    </form>
  );
}

type FieldProps = { value: string; error?: string; onChange: (value: string) => void };

function TopicField({ value, error, onChange }: FieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>Topic</label>
      <select id={id} value={value} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a topic</option>
        {CONTACT_TOPICS.map((topic) => (
          <option key={topic} value={topic}>
            {topic}
          </option>
        ))}
      </select>
      {error ? (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function MessageField({ value, error, onChange }: FieldProps) {
  const id = useId();
  const count = `${value.trim().length.toLocaleString("en-US")} of ${MESSAGE_LENGTH.max.toLocaleString("en-US")} characters`;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>Message</label>
      <p id={`${id}-hint`} className={styles.small}>
        Between {MESSAGE_LENGTH.min} and {MESSAGE_LENGTH.max.toLocaleString("en-US")} characters. Please don’t include
        health details or anything private.
      </p>
      <textarea
        id={id}
        rows={6}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={[`${id}-hint`, `${id}-count`, error ? `${id}-error` : ""].filter(Boolean).join(" ")}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-count`} className={styles.small}>
        {count}
      </p>
      {error ? (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ContactPreview({ input, sent, onReset }: { input: ContactInput; sent: boolean; onReset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className={styles.panel} role="status" aria-labelledby="contact-preview-title">
      <h2 id="contact-preview-title" ref={heading} tabIndex={-1} className={styles.panelTitle}>
        {sent ? "Thanks, your message was sent" : "Preview only: your message wasn’t sent"}
      </h2>
      <p>
        {sent
          ? "The GlowNomi team will reply to the email address you gave. Here’s what you sent:"
          : "This prototype has no message service, so nothing was sent or saved. A connected version would send this to the GlowNomi team:"}
      </p>
      <dl className={styles.facts}>
        <div>
          <dt>Topic</dt>
          <dd>{input.topic}</dd>
        </div>
        <div>
          <dt>Message</dt>
          <dd>{input.message.trim()}</dd>
        </div>
      </dl>
      <Button variant="secondary" className={styles.buttonLink} onClick={onReset}>
        Write another message
      </Button>
    </section>
  );
}
