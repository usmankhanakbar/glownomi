"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { addToRoutine, localDateOf, PERIODS, type Period } from "@/data/routines";
import { newId, updateRoutine, useRoutine } from "./useRoutine";
import dialog from "./AddToRoutineDialog.module.css";
import styles from "./Routine.module.css";

const CHOICES = [...PERIODS, { id: "both", label: "Both" }] as const;
type Choice = (typeof CHOICES)[number]["id"];
type Outcome = ReturnType<typeof addToRoutine>;
type Props = {
  products: readonly { id: string; name: string }[];
  // Set in the builder, where the routine is already chosen; on product pages the user picks one.
  routineId?: string;
  // "dialog": the prototype's product-page routine dialog layout, with the same behaviour.
  variant?: "dialog";
};

const SHORT_LABELS: Record<Choice, string> = { AM: "AM", PM: "PM", both: "AM + PM" };
const SUMMARIES: Record<Choice, string> = { AM: "Morning routine", PM: "Evening routine", both: "Morning and evening routines" };

export function AddToRoutine({ products, routineId, variant }: Props) {
  const state = useRoutine();
  const uid = useId();
  const [chosenRoutine, setChosenRoutine] = useState<string | null>(null);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [choice, setChoice] = useState<Choice>("AM");
  const [result, setResult] = useState<{ text: string; href?: string } | null>(null);

  if (state.state !== "ready") {
    return (
      <p className={styles.small}>
        {state.state === "loading" ? "Loading your routines…" : "Your saved routines can’t be read right now."}
      </p>
    );
  }
  const routines = state.data.routines;
  const target = routines.find((r) => r.id === (routineId ?? chosenRoutine ?? state.data.selectedId)) ?? routines[0];
  const product = products.find((p) => p.id === productId) ?? products[0];

  function add() {
    if (!product) return;
    const periods: Period[] = choice === "both" ? ["AM", "PM"] : [choice];
    const box: { outcome?: Outcome } = {};
    const write = updateRoutine((data) => {
      box.outcome = addToRoutine(data, target.id, product.id, periods, localDateOf(), () => newId("step"));
      return box.outcome.data;
    });
    const outcome = box.outcome;
    if (write !== "ok" || !outcome) {
      setResult({ text: "This browser couldn’t save the change, so your routine is unchanged." });
      return;
    }
    const { added, existing, stepIds } = outcome;
    const stepId = stepIds[added[0] ?? existing[0]] ?? "";
    const text =
      added.length === 0
        ? `${product.name} is already in ${target.name} for ${existing.join(" and ")}.`
        : existing.length === 0
          ? `Added ${product.name} to ${target.name} (${added.join(" and ")}).`
          : `Added the ${added.join("")} step only. ${product.name} was already in ${target.name} for ${existing.join("")}, and that step keeps its settings.`;
    const href = routineId
      ? undefined
      : `/routine?tab=builder&routine=${encodeURIComponent(target.id)}&step=${encodeURIComponent(stepId)}`;
    setResult({ text, href });
  }

  const status = (
    <p role="status" className={variant === "dialog" ? dialog.status : styles.small}>
      {result ? (
        <>
          {result.text} {result.href ? <Link href={result.href}>View My Routine</Link> : null}
        </>
      ) : null}
    </p>
  );

  if (variant === "dialog") {
    return (
      <div role="group" aria-label="Add to a routine" className={dialog.body}>
        <label className={dialog.label} htmlFor={`${uid}-routine`}>
          Choose routine
        </label>
        <select id={`${uid}-routine`} value={target.id} onChange={(event) => setChosenRoutine(event.target.value)}>
          {routines.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.isMain ? " · Main" : ""}
            </option>
          ))}
        </select>
        <div className={dialog.segments} role="radiogroup" aria-label="When to use it">
          {CHOICES.map((c) => (
            <label key={c.id} className={dialog.segment}>
              <input
                type="radio"
                name={`${uid}-period`}
                checked={choice === c.id}
                onChange={() => setChoice(c.id)}
                aria-label={c.id === "both" ? "AM + PM (both)" : c.label}
              />
              <span>{SHORT_LABELS[c.id]}</span>
            </label>
          ))}
        </div>
        <div className={dialog.fit}>
          <span aria-hidden="true">✳</span>
          <div>
            <b>Does it fit your routine?</b>
            <small>Routine-fit analysis is a future feature.</small>
          </div>
          <em>Preview</em>
        </div>
        <div className={dialog.footer}>
          <div>
            <b>{SUMMARIES[choice]}</b>
            <small>Saved on this device</small>
          </div>
          <button type="button" className={dialog.add} onClick={add} disabled={!product}>
            Add to routine
          </button>
        </div>
        {status}
      </div>
    );
  }

  return (
    <fieldset className={styles.addBox}>
      <legend>{routineId ? `Add a product to ${target.name}` : "Add to a routine"}</legend>
      {routineId ? null : (
        <div className={styles.field}>
          <label htmlFor={`${uid}-routine`}>Routine</label>
          <select id={`${uid}-routine`} value={target.id} onChange={(event) => setChosenRoutine(event.target.value)}>
            {routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.isMain ? " (main)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {products.length > 1 ? (
        <div className={styles.field}>
          <label htmlFor={`${uid}-product`}>Product</label>
          <select id={`${uid}-product`} value={product?.id} onChange={(event) => setProductId(event.target.value)}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className={styles.chips} role="radiogroup" aria-label="When to use it">
        {CHOICES.map((c) => (
          <label key={c.id} className={styles.chip}>
            <input type="radio" name={`${uid}-period`} checked={choice === c.id} onChange={() => setChoice(c.id)} />
            {c.label}
          </label>
        ))}
      </div>
      <div>
        <Button onClick={add} disabled={!product}>
          Add to routine
        </Button>
      </div>
      {status}
    </fieldset>
  );
}
