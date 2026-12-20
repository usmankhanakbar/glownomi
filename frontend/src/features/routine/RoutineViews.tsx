"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { ProductDetail } from "@/data/repositories/products";
import {
  isDue,
  isFlexible,
  progressFor,
  scheduleLabel,
  toggleCheckIn,
  type Reminders,
  type Routine,
  type RoutineData,
  type RoutineStep,
} from "@/data/routines";
import type { Save } from "./useRoutine";
import styles from "./Routine.module.css";

// Morning steps first, each period in the user's order.
const byPeriodThenOrder = (a: RoutineStep, b: RoutineStep) => a.period.localeCompare(b.period) || a.order - b.order;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PERIOD_NAMES = { AM: ["Morning", "☀"], PM: ["Evening", "☾"] } as const;

// Formats a local calendar date ("YYYY-MM-DD") without a time zone shift.
function formatDay(localDate: string, weekday: "long" | "short") {
  const [y, m, d] = localDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday, month: weekday, day: "numeric" });
}

function weekdayOf(localDate: string) {
  const [y, m, d] = localDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short" });
}

type HeadProps = { eyebrow: string; title: string; lead: string; routine: Routine; onManage: () => void };

// The prototype's dashboard heading and active-routine bar (.rd-heading, .rd-routine-label).
function DashHead({ eyebrow, title, lead, routine, onManage }: HeadProps) {
  return (
    <>
      <div className={styles.dashHead}>
        <div>
          <p className={styles.dashEyebrow}>{eyebrow}</p>
          <h2>{title}</h2>
          <p>{lead}</p>
        </div>
        <button type="button" className={styles.textButton} onClick={onManage}>
          Manage routine ↗
        </button>
      </div>
      <div className={styles.label}>
        <span>Active routine</span>
        <strong>{routine.name}</strong>
        <button type="button" className={styles.textButton} onClick={onManage}>
          Change or edit
        </button>
      </div>
    </>
  );
}

type AsideProps = { eyebrow: string; title: string; lead: string; note: string; mark?: boolean; children?: ReactNode };

// The prototype's aside card (.rd-aside): heading, lead, a note, then any action.
function Aside({ eyebrow, title, lead, note, mark = true, children }: AsideProps) {
  return (
    <aside className={`${styles.card} ${styles.aside}`}>
      <span className={styles.dashEyebrow}>{eyebrow}</span>
      <h3>{title}</h3>
      <p>{lead}</p>
      <p className={styles.note}>
        {mark ? <span aria-hidden="true">✳ </span> : null}
        {note}
      </p>
      {children}
    </aside>
  );
}

type TodayProps = {
  data: RoutineData;
  routine: Routine;
  catalog: ProductDetail[];
  today: string;
  save: Save;
  onManage: () => void;
  onProgress: () => void;
};

export function TodayView({ data, routine, catalog, today, save, onManage, onProgress }: TodayProps) {
  const titleId = useId();
  const nameOf = (s: RoutineStep) => catalog.find((d) => d.product.id === s.productId)?.product.name ?? "Unavailable product";
  const active = routine.steps.filter((s) => !s.paused);
  const due = active.filter((s) => isDue(s, today)).sort(byPeriodThenOrder);
  const flexible = active.filter(isFlexible).sort(byPeriodThenOrder);
  const done = new Set(data.checkins.filter((c) => c.routineId === routine.id && c.localDate === today).map((c) => c.stepId));
  const doneDue = due.filter((s) => done.has(s.id)).length;
  const notToday = active.length - due.length - flexible.length;
  const paused = routine.steps.length - active.length;

  const item = (s: RoutineStep) => {
    const [period, icon] = PERIOD_NAMES[s.period];
    return (
      <li key={s.id}>
        <label className={styles.checkRow}>
          <input
            type="checkbox"
            checked={done.has(s.id)}
            aria-label={`${nameOf(s)} (${s.period})`}
            onChange={() => save((d) => toggleCheckIn(d, routine.id, s, today))}
          />
          <span className={styles.checkIcon} aria-hidden="true">
            ✳
          </span>
          <span className={styles.checkText}>
            <strong>{nameOf(s)}</strong>
            <small>
              {period} <span aria-hidden="true">{icon}</span> · {scheduleLabel(s)}
            </small>
            {s.notes ? <small>Notes: {s.notes}</small> : null}
          </span>
        </label>
      </li>
    );
  };

  return (
    <>
      <DashHead
        eyebrow="Your daily ritual"
        title="A little time for you."
        lead={`Your routine for ${formatDay(today, "long")}.`}
        routine={routine}
        onManage={onManage}
      />
      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby={titleId}>
          <div className={styles.cardTitle}>
            <div>
              <span className={styles.dashEyebrow}>Your checklist</span>
              <h3 id={titleId}>Today’s steps</h3>
            </div>
            <span className={styles.count} aria-hidden="true">
              {doneDue} / {due.length} done
            </span>
          </div>
          <p className={styles.srOnly}>
            {routine.name}: {doneDue} of {due.length} scheduled steps done
            {flexible.length ? ` · ${flexible.filter((s) => done.has(s.id)).length} flexible used` : ""}.
          </p>
          {due.length ? (
            <ul className={styles.checks}>{due.map(item)}</ul>
          ) : (
            <div className={styles.emptyState}>
              <span aria-hidden="true">☼</span>
              <strong>No scheduled steps today</strong>
              <p>Add products or update your routine to make it yours.</p>
              <button type="button" className={styles.textButton} onClick={onManage}>
                Build your routine ↗
              </button>
            </div>
          )}
          {flexible.length ? (
            <section className={styles.flexible} aria-label="Flexible steps">
              <h4>Use when needed</h4>
              <p>These steps have flexible schedules and aren’t counted in today’s scheduled total.</p>
              <ul className={styles.checks}>{flexible.map(item)}</ul>
            </section>
          ) : null}
          {notToday + paused > 0 ? (
            <p className={styles.foot}>
              {notToday} not scheduled today · {paused} paused
            </p>
          ) : null}
        </section>
        <Aside
          eyebrow="Your moment"
          title="Small steps, your way."
          lead="Check off a step when you complete it. Paused products and steps scheduled for other days stay out of today’s list."
          note="Your check-ins are saved on this device."
        >
          <button type="button" className={styles.textButton} onClick={onProgress}>
            See your progress ↗
          </button>
        </Aside>
      </div>
    </>
  );
}

type ProgressProps = { data: RoutineData; routine: Routine; today: string; onManage: () => void };

export function ProgressView({ data, routine, today, onManage }: ProgressProps) {
  const titleId = useId();
  const days = progressFor(data, routine.id, today);
  const scheduled = days.reduce((sum, d) => sum + d.scheduled, 0);
  const flexible = days.reduce((sum, d) => sum + d.flexible, 0);
  const activeDays = days.filter((d) => d.scheduled + d.flexible > 0).length;
  const total = scheduled + flexible;
  return (
    <>
      <DashHead eyebrow="Your journey" title="Your progress." lead="A gentle look at the last seven days." routine={routine} onManage={onManage} />
      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby={titleId}>
          <span className={styles.dashEyebrow}>Last 7 days</span>
          <h3 id={titleId}>Your check-in activity</h3>
          <div className={styles.stats}>
            <div>
              <strong>{activeDays}</strong>
              <span>active {activeDays === 1 ? "day" : "days"}</span>
            </div>
            <div>
              <strong>{total}</strong>
              <span>{total === 1 ? "step" : "steps"} checked</span>
            </div>
          </div>
          <ul className={styles.week} aria-label="Check-ins by day">
            {days.map((d) => {
              const count = d.scheduled + d.flexible;
              return (
                <li key={d.date}>
                  <span className={styles.dot} data-done={count ? "" : undefined} aria-hidden="true">
                    {count ? "✓" : "·"}
                  </span>
                  <small aria-hidden="true">{weekdayOf(d.date)}</small>
                  <span className={styles.srOnly}>
                    {formatDay(d.date, "short")}
                    {d.date === today ? " (today)" : ""}: {d.scheduled} scheduled, {d.flexible} flexible
                  </span>
                </li>
              );
            })}
          </ul>
          <p className={styles.foot}>
            {routine.name}: {scheduled} scheduled and {flexible} flexible check-ins. An active day means at least one step was
            checked. Changing a schedule later doesn’t change past days.
          </p>
        </section>
        <Aside
          eyebrow="A gentle reminder"
          title="Every step counts."
          lead="Your journey is personal. Use this view to notice the habits that fit your life, at your own pace."
          note="Activity is saved in this browser."
        />
      </div>
    </>
  );
}

type ReminderProps = { routine: Routine; reminders: Reminders; save: Save; onManage: () => void };

export function ReminderLab({ routine, reminders, save, onManage }: ReminderProps) {
  const [enabled, setEnabled] = useState(reminders.enabled);
  const [morning, setMorning] = useState(reminders.morning);
  const [evening, setEvening] = useState(reminders.evening);
  const [error, setError] = useState("");
  const errorId = useId();
  const titleId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!TIME.test(morning) || !TIME.test(evening)) {
      setError("Enter a morning and an evening time.");
      return;
    }
    setError("");
    save((d) => ({ ...d, reminders: { enabled, morning, evening } }), "Saved on this device. Reminder delivery is not connected.");
  }

  return (
    <>
      <DashHead
        eyebrow="Make space for you"
        title="Reminder Lab."
        lead="Plan a reminder rhythm that fits your day."
        routine={routine}
        onManage={onManage}
      />
      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby={titleId}>
          <span className={styles.dashEyebrow}>A little nudge</span>
          <h3 id={titleId}>Choose your rhythm</h3>
          <p>Preview when you’d like a reminder.</p>
          <form className={styles.reminderForm} onSubmit={submit} noValidate>
            <label className={styles.toggle}>
              <span>
                <strong>Reminder preference</strong>
                <small>Save your preferred schedule in this browser.</small>
              </span>
              <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            </label>
            <div className={styles.time}>
              <label>
                Morning
                <input
                  type="time"
                  value={morning}
                  aria-describedby={error ? errorId : undefined}
                  onChange={(event) => setMorning(event.target.value)}
                />
              </label>
              <label>
                Evening
                <input
                  type="time"
                  value={evening}
                  aria-describedby={error ? errorId : undefined}
                  onChange={(event) => setEvening(event.target.value)}
                />
              </label>
            </div>
            {error ? (
              <p id={errorId} role="alert" className={styles.error}>
                {error}
              </p>
            ) : null}
            <button type="submit" className={styles.primary}>
              Save preferences
            </button>
          </form>
        </section>
        <Aside
          eyebrow="Preview only"
          title="Made for your day."
          lead="Choose the rhythm you’d prefer. Delivery and notification permissions will be connected in a later version."
          note="No email, SMS, calendar event or automatic reminder is sent from this preview."
          mark={false}
        />
      </div>
    </>
  );
}
