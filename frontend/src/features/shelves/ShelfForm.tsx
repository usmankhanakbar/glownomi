"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { MAX_SHELF_DESCRIPTION, MAX_SHELF_NAME } from "@/data/shelves";
import styles from "./Shelves.module.css";

type ShelfFormProps = {
  submitLabel: string;
  initial?: { name: string; description: string };
  // Saves the shelf and returns null, or returns the problem to show.
  onSubmit: (name: string, description: string) => string | null;
};

// The prototype's create and edit shelf form (.sh-dialog form), with the name's error tied to the field.
export function ShelfForm({ submitLabel, initial, onSubmit }: ShelfFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [error, setError] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = onSubmit(name, description);
    setError(problem ?? "");
    if (problem) nameRef.current?.focus();
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label>
        Shelf name
        <input
          ref={nameRef}
          value={name}
          maxLength={MAX_SHELF_NAME}
          placeholder="e.g. My favorites"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
      </label>
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
      <label>
        Description
        <textarea
          value={description}
          maxLength={MAX_SHELF_DESCRIPTION}
          placeholder="What is this shelf for?"
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      <button type="submit" className={styles.primary}>
        {submitLabel}
      </button>
    </form>
  );
}
