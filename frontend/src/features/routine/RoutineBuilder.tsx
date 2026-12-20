"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import type { ProductDetail } from "@/data/repositories/products";
import {
  FREQUENCIES,
  linkedStep,
  MAX_CUSTOM_LABEL,
  MAX_TEXT,
  moveStep,
  PERIODS,
  removeStep,
  scheduleLabel,
  updateStep,
  WEEKDAYS,
  type Frequency,
  type Period,
  type Routine,
  type RoutineData,
  type RoutineStep,
  type StepPatch,
  type Weekday,
} from "@/data/routines";
import { AddToRoutine } from "./AddToRoutine";
import { RoutineDialog } from "./RoutineDialog";
import { RoutineExport } from "./RoutineExport";
import { focusLater, type Save } from "./useRoutine";
import styles from "./Routine.module.css";

const PERIOD_HEADINGS: Record<Period, { name: string; icon: string; lower: string }> = {
  AM: { name: "Morning", icon: "☀", lower: "morning" },
  PM: { name: "Evening", icon: "☾", lower: "evening" },
};

const productCount = (routine: Routine) => new Set(routine.steps.map((s) => s.productId)).size;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

type BuilderProps = {
  data: RoutineData;
  routine: Routine;
  catalog: ProductDetail[];
  highlightId?: string;
  headingId: string;
  settingsId: string;
  save: Save;
  onChoose: (routineId: string) => void;
  onNew: () => void;
  onSettings: () => void;
};

export function RoutineBuilder(props: BuilderProps) {
  const { data, routine, catalog, highlightId, headingId, settingsId, save, onChoose, onNew, onSettings } = props;
  const [dialog, setDialog] = useState<"add" | "share" | null>(null);
  const products = catalog.map((d) => ({ id: d.product.id, name: d.product.name }));
  return (
    <div className={styles.layout}>
      <div>
        <RoutineProfile
          data={data}
          routine={routine}
          headingId={headingId}
          settingsId={settingsId}
          onAdd={() => setDialog("add")}
          onShare={() => setDialog("share")}
          onChoose={onChoose}
          onNew={onNew}
          onSettings={onSettings}
        />
        <p className={styles.local}>Your routines are saved in this browser.</p>
      </div>
      <div className={styles.periods}>
        {PERIODS.map((period) => {
          const steps = routine.steps.filter((s) => s.period === period.id).sort((a, b) => a.order - b.order);
          const heading = PERIOD_HEADINGS[period.id];
          return (
            <section key={period.id} className={styles.period} aria-label={`${period.label} steps`}>
              <div className={styles.periodHead}>
                <h2>
                  {heading.name} <span aria-hidden="true">{heading.icon}</span>
                </h2>
                <small>{plural(steps.length, "step")}</small>
              </div>
              <div className={styles.list}>
                {steps.length === 0 ? (
                  <div className={styles.periodEmpty}>
                    <span aria-hidden="true">{heading.icon}</span>
                    <strong>Make this routine yours</strong>
                    <p>Add a product for your {heading.lower} routine.</p>
                    <button type="button" onClick={() => setDialog("add")}>
                      + Add product
                    </button>
                  </div>
                ) : (
                  <ol>
                    {steps.map((step, index) => (
                      <StepItem
                        key={step.id}
                        routine={routine}
                        step={step}
                        index={index}
                        detail={catalog.find((d) => d.product.id === step.productId)}
                        highlighted={step.id === highlightId}
                        last={index === steps.length - 1}
                        save={save}
                      />
                    ))}
                  </ol>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <RoutineDialog open={dialog === "add"} onClose={() => setDialog(null)} kicker="Your routine" title="Add a product" lead={`Adding to ${routine.name}`}>
        <AddToRoutine products={products} routineId={routine.id} />
      </RoutineDialog>
      <RoutineDialog open={dialog === "share"} onClose={() => setDialog(null)} kicker="Share" title="Share your routine">
        <RoutineExport key={routine.id} routine={routine} catalog={catalog} />
      </RoutineDialog>
    </div>
  );
}

type ProfileProps = {
  data: RoutineData;
  routine: Routine;
  headingId: string;
  settingsId: string;
  onAdd: () => void;
  onShare: () => void;
  onChoose: (routineId: string) => void;
  onNew: () => void;
  onSettings: () => void;
};

// The prototype's routine card (.rb-profile), with its routine switcher menu.
function RoutineProfile({ data, routine, headingId, settingsId, onAdd, onShare, onChoose, onNew, onSettings }: ProfileProps) {
  const [menu, setMenu] = useState(false);
  const menuId = useId();
  const toggleId = `${menuId}-toggle`;
  const close = () => {
    setMenu(false);
    focusLater(toggleId);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") close();
  };
  return (
    <div className={styles.profile}>
      {/* The prototype shows the demo account's initial, "G" when there is none; this app keeps no account name. */}
      <span className={styles.avatar} aria-hidden="true">
        G
      </span>
      <h2 id={headingId} tabIndex={-1}>
        {routine.name}
      </h2>
      <p>
        {plural(productCount(routine), "product")}
        {routine.isMain ? " · Main routine" : ""}
      </p>
      {routine.description ? <p>{routine.description}</p> : null}
      <button type="button" className={`${styles.primary} ${styles.wide}`} onClick={onAdd}>
        + Add product
      </button>
      <div className={styles.sideActions}>
        <button type="button" onClick={onShare}>
          <span aria-hidden="true">↗</span> Share
        </button>
        <button type="button" id={settingsId} onClick={onSettings}>
          <span aria-hidden="true">⚙</span> Settings
        </button>
        <button type="button" id={toggleId} aria-expanded={menu} aria-controls={menuId} onClick={() => setMenu(!menu)}>
          <span aria-hidden="true">•••</span>
          <span className={styles.srOnly}>Switch routine</span>
        </button>
      </div>
      {menu ? (
        <div id={menuId} className={styles.switchMenu} onKeyDown={onKeyDown}>
          <small>Switch routine</small>
          <ul>
            {data.routines.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-current={r.id === routine.id ? "true" : undefined}
                  onClick={() => {
                    close();
                    onChoose(r.id);
                  }}
                >
                  <span className={styles.switchIcon} aria-hidden="true">
                    ✳
                  </span>
                  <span className={styles.switchText}>
                    <strong>{r.name}</strong>
                    <small>
                      {plural(productCount(r), "product")}
                      {r.isMain ? " · Main" : ""}
                    </small>
                  </span>
                  {r.id === routine.id ? <span aria-hidden="true">✓</span> : null}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              onNew();
            }}
          >
            <span aria-hidden="true">＋</span> New routine
          </button>
        </div>
      ) : null}
    </div>
  );
}

type StepProps = {
  routine: Routine;
  step: RoutineStep;
  index: number;
  detail: ProductDetail | undefined;
  highlighted: boolean;
  last: boolean;
  save: Save;
};

function StepItem({ routine, step, index, detail, highlighted, last, save }: StepProps) {
  const [editing, setEditing] = useState(false);
  const itemRef = useRef<HTMLLIElement>(null);
  const name = detail?.product.name ?? "Unavailable product";
  const label = `${name} (${step.period})`;
  const tone = detail?.product.image?.tone;

  // A step opened from "View My Routine" is brought into view and focused once.
  useEffect(() => {
    if (!highlighted) return;
    itemRef.current?.scrollIntoView({ block: "center" });
    itemRef.current?.focus({ preventScroll: true });
  }, [highlighted]);

  function move(delta: -1 | 1) {
    save((d) => moveStep(d, routine.id, step.id, delta));
    focusLater(`${step.id}-${delta < 0 ? "up" : "down"}`, `${step.id}-${delta < 0 ? "down" : "up"}`);
  }

  function closeEditor() {
    setEditing(false);
    focusLater(`${step.id}-edit`);
  }

  return (
    <li
      ref={itemRef}
      tabIndex={highlighted ? -1 : undefined}
      className={styles.stepRow}
      data-paused={step.paused ? "" : undefined}
      data-highlight={highlighted ? "" : undefined}
      aria-label={label}
    >
      <span className={styles.art} style={tone ? { background: tone } : undefined} aria-hidden="true">
        ✳
      </span>
      <div className={styles.stepText}>
        {highlighted ? <span className={styles.badge}>From the product page</span> : null}
        <small>{detail?.brand?.name ?? "My product"}</small>
        <strong>{detail ? <Link href={`/products/${detail.product.slug}`}>{name}</Link> : name}</strong>
        <span>
          {detail?.category?.name ?? "Routine step"} · {scheduleLabel(step)}
          {step.paused ? " · Paused" : ""}
        </span>
        {detail ? null : <span>It’s no longer in the example catalog. You can remove it.</span>}
        {step.notes ? (
          <p>
            <span className={styles.srOnly}>Notes: </span>
            {step.notes}
          </p>
        ) : null}
      </div>
      <div className={styles.stepActions}>
        <span className={styles.stepNumber} aria-hidden="true">
          {index + 1}
        </span>
        <button type="button" id={`${step.id}-edit`} aria-label={`Edit ${label}`} onClick={() => setEditing(true)}>
          ✎
        </button>
        <button type="button" id={`${step.id}-up`} aria-label={`Move up ${label}`} disabled={index === 0} onClick={() => move(-1)}>
          ↑
        </button>
        <button type="button" id={`${step.id}-down`} aria-label={`Move down ${label}`} disabled={last} onClick={() => move(1)}>
          ↓
        </button>
        <button
          type="button"
          aria-label={`${step.paused ? "Resume" : "Pause"} ${label}`}
          onClick={() =>
            save((d) => updateStep(d, routine.id, step.id, { paused: !step.paused }), `${step.paused ? "Resumed" : "Paused"} ${label}.`)
          }
        >
          {step.paused ? "▸" : "ǁ"}
        </button>
        <button
          type="button"
          aria-label={`Remove ${label}`}
          onClick={() => save((d) => removeStep(d, routine.id, step.id), `Removed ${label}. Its past check-ins are kept.`)}
        >
          ×
        </button>
      </div>
      <RoutineDialog
        open={editing}
        onClose={closeEditor}
        kicker={`${PERIOD_HEADINGS[step.period].name} step`}
        title={`Edit ${name}`}
        lead={detail?.brand?.name}
      >
        <StepEditor routine={routine} step={step} label={label} save={save} onDone={closeEditor} />
      </RoutineDialog>
    </li>
  );
}

type EditorProps = { routine: Routine; step: RoutineStep; label: string; save: Save; onDone: () => void };

// Edits one period's step. The linked step for the other period changes only when the user ticks "apply to both",
// and then only the fields changed here are copied to it.
function StepEditor({ routine, step, label, save, onDone }: EditorProps) {
  const [frequency, setFrequency] = useState<Frequency>(step.frequency);
  const [days, setDays] = useState<Weekday[]>(step.days);
  const [customLabel, setCustomLabel] = useState(step.customLabel);
  const [notes, setNotes] = useState(step.notes);
  const [both, setBoth] = useState(false);
  const [error, setError] = useState("");
  const partner = linkedStep(routine, step);
  const id = `${step.id}-editor`;

  function toggleDay(day: Weekday) {
    setDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort()));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (frequency === "specific-days" && days.length === 0) {
      setError("Choose at least one day.");
      return;
    }
    const patch: StepPatch = {};
    if (frequency !== step.frequency) patch.frequency = frequency;
    if (days.join() !== step.days.join()) patch.days = days;
    if (customLabel.trim() !== step.customLabel) patch.customLabel = customLabel.trim();
    if (notes.trim() !== step.notes) patch.notes = notes.trim();
    if (Object.keys(patch).length === 0) return onDone();
    const applyBoth = both && partner !== null;
    const done = applyBoth ? `Saved ${label} and its ${partner.period} step.` : `Saved ${label}.`;
    if (save((d) => updateStep(d, routine.id, step.id, patch, applyBoth), done)) onDone();
  }

  return (
    <form className={styles.stack} onSubmit={submit} noValidate aria-label={`Edit ${label}`}>
      <div className={styles.field}>
        <label htmlFor={`${id}-frequency`}>How often</label>
        <select
          id={`${id}-frequency`}
          value={frequency}
          autoFocus
          onChange={(event) => {
            setFrequency(event.target.value as Frequency);
            setError("");
          }}
        >
          {FREQUENCIES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
          <option value="rotate" disabled>
            Rotate between products (coming later)
          </option>
        </select>
      </div>
      {frequency === "alternate-days" ? (
        <p className={styles.small}>Counted from {step.createdOn}, the day this step was added.</p>
      ) : null}
      {frequency === "specific-days" ? (
        <fieldset className={styles.days}>
          <legend>Days</legend>
          <div className={styles.chips}>
            {WEEKDAYS.map((day, index) => (
              <label key={day} className={styles.chip}>
                <input type="checkbox" checked={days.includes(index as Weekday)} onChange={() => toggleDay(index as Weekday)} />
                {day}
              </label>
            ))}
          </div>
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
        </fieldset>
      ) : null}
      {frequency === "custom" ? (
        <TextField
          label="Custom schedule"
          hint="For example, “after exfoliating”. Flexible steps aren’t scheduled, so check them in when you use them."
          value={customLabel}
          maxLength={MAX_CUSTOM_LABEL}
          onChange={(event) => setCustomLabel(event.target.value)}
        />
      ) : null}
      <div className={styles.field}>
        <label htmlFor={`${id}-notes`}>Notes</label>
        <textarea id={`${id}-notes`} rows={3} maxLength={MAX_TEXT} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </div>
      {partner ? (
        <label className={styles.check}>
          <input type="checkbox" checked={both} onChange={(event) => setBoth(event.target.checked)} />
          Apply these changes to both AM and PM
        </label>
      ) : null}
      <div className={styles.row}>
        <button type="submit" className={styles.primary}>
          Save step
        </button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
