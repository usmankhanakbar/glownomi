"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tabs } from "@/components/ui/Tabs";
import { TextField } from "@/components/ui/TextField";
import type { ProductDetail } from "@/data/repositories/products";
import {
  createRoutine,
  deleteRoutine,
  editRoutine,
  MAX_ROUTINE_NAME,
  MAX_TEXT,
  routineNameError,
  selectRoutine,
  setMainRoutine,
  type Routine,
  type RoutineData,
} from "@/data/routines";
import { RoutineBuilder } from "./RoutineBuilder";
import { RoutineDialog } from "./RoutineDialog";
import { ProgressView, ReminderLab, TodayView } from "./RoutineViews";
import { focusLater, newId, updateRoutine, useLocalDate, useRoutine, type Save } from "./useRoutine";
import styles from "./Routine.module.css";

const SAVE_FAILED = "This browser couldn’t save the change, so your routine is unchanged.";

type Props = { catalog: ProductDetail[]; initialTab?: string; routineParam?: string; stepParam?: string };

export function RoutineApp({ catalog, initialTab, routineParam, stepParam }: Props) {
  const state = useRoutine();
  const today = useLocalDate();
  // A routine named in the URL ("View My Routine") is shown until the user picks one; picking one saves it.
  const [viewId, setViewId] = useState(routineParam ?? null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [tab, setTab] = useState(initialTab ?? "today");
  const [form, setForm] = useState<"create" | "settings" | null>(null);
  const uid = useId();

  if (state.state === "loading") return <p className={`${styles.shell} ${styles.small}`}>Loading your routines…</p>;
  if (state.state === "unreadable") {
    return <p className={styles.shell}>Your saved routines can’t be read. Use the notice at the top of the page to reset saved data.</p>;
  }
  const { data, canSave } = state;
  const routine =
    data.routines.find((r) => r.id === viewId) ?? data.routines.find((r) => r.id === data.selectedId) ?? data.routines[0];
  const builderHeading = `${uid}-builder`;
  const settingsButton = `${uid}-settings`;

  const save: Save = (change, done) => {
    const ok = updateRoutine(change) === "ok";
    setMessage(ok ? (done ? { tone: "success", text: done } : null) : { tone: "error", text: SAVE_FAILED });
    return ok;
  };

  // "Manage routine" and "Change or edit" open the builder and move focus to its routine name.
  const manage = () => {
    setTab("builder");
    focusLater(builderHeading);
  };
  const choose = (id: string) => {
    if (save((d) => selectRoutine(d, id))) setViewId(null);
  };
  const closeForm = (saved: boolean) => {
    setForm(null);
    if (saved) setViewId(null);
  };

  const tabs = [
    {
      id: "today",
      label: "Today",
      content: (
        <TodayView data={data} routine={routine} catalog={catalog} today={today} save={save} onManage={manage} onProgress={() => setTab("progress")} />
      ),
    },
    {
      id: "builder",
      label: "My routine",
      content: (
        <RoutineBuilder
          data={data}
          routine={routine}
          catalog={catalog}
          highlightId={stepParam}
          headingId={builderHeading}
          settingsId={settingsButton}
          save={save}
          onChoose={choose}
          onNew={() => setForm("create")}
          onSettings={() => setForm("settings")}
        />
      ),
    },
    { id: "progress", label: "Progress", content: <ProgressView data={data} routine={routine} today={today} onManage={manage} /> },
    {
      id: "reminders",
      label: "Reminder Lab",
      content: <ReminderLab key={JSON.stringify(data.reminders)} routine={routine} reminders={data.reminders} save={save} onManage={manage} />,
    },
  ];

  return (
    <div className={styles.shell}>
      <nav aria-label="Breadcrumb" className={styles.crumb}>
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span>My Routines</span>
        <span aria-hidden="true">/</span>
        <b aria-current="page">{routine.name}</b>
      </nav>
      <div className={styles.top}>
        <div>
          <span className={styles.kicker}>Your beauty, your way</span>
          <h1 className={styles.title}>My routines</h1>
          <p>Build a routine that fits your day.</p>
        </div>
        <button type="button" className={styles.outline} disabled={!canSave} onClick={() => setForm("create")}>
          + New routine
        </button>
      </div>
      {canSave ? null : <p className={styles.notice}>Saving is off in this browser, so routines can’t be changed.</p>}
      <Tabs
        label="Routine sections"
        tabs={tabs}
        defaultTabId={tab}
        onChange={setTab}
        classNames={{ list: styles.tabs, tab: styles.tab, panel: styles.tabPanel }}
      />
      <p className={styles.bottom}>Example products are for this prototype. No personalized analysis is connected.</p>
      <div role="status" className={message ? styles.toast : undefined} data-tone={message?.tone}>
        {message ? (
          <>
            <span>{message.text}</span>
            <Button variant="secondary" onClick={() => setMessage(null)}>
              Dismiss
            </Button>
          </>
        ) : null}
      </div>
      <RoutineDialog
        open={form === "create"}
        onClose={() => setForm(null)}
        kicker="Your routines"
        title="Create a routine"
        lead="Give it a name, then add products to it."
      >
        <RoutineForm key={`create-${routine.id}`} mode="create" data={data} routine={routine} save={save} onClose={closeForm} />
      </RoutineDialog>
      <RoutineSettings
        open={form === "settings"}
        data={data}
        routine={routine}
        save={save}
        onClose={closeForm}
        returnFocusId={settingsButton}
      />
    </div>
  );
}

type SettingsProps = {
  open: boolean;
  data: RoutineData;
  routine: Routine;
  save: Save;
  onClose: (saved: boolean) => void;
  // Safari doesn't focus a clicked button, so focus returns to Settings by id rather than to "the opener".
  returnFocusId: string;
};

// The prototype's "Settings": rename and describe the routine, make it the main one, or delete it.
function RoutineSettings({ open, data, routine, save, onClose, returnFocusId }: SettingsProps) {
  const [confirming, setConfirming] = useState(false);
  const uid = useId();
  const only = data.routines.length === 1;
  const preview = deleteRoutine(data, routine.id);
  const nextMain = routine.isMain && !preview.error ? preview.data.routines.find((r) => r.isMain) : undefined;

  function remove() {
    setConfirming(false);
    const done = `Deleted ${routine.name}.${nextMain ? ` ${nextMain.name} is now your main routine.` : ""}`;
    if (save((d) => deleteRoutine(d, routine.id).data, done)) onClose(true);
  }

  return (
    <RoutineDialog
      open={open}
      onClose={() => onClose(false)}
      kicker="Your routine"
      title="Routine settings"
      lead={routine.name}
      returnFocusId={returnFocusId}
    >
      <RoutineForm key={`edit-${routine.id}`} mode="edit" data={data} routine={routine} save={save} onClose={onClose} />
      <div className={styles.dangerZone}>
        <p id={`${uid}-about`} className={styles.small}>
          {routine.isMain ? "This is your main routine." : "Not your main routine."}
          {only ? " You need at least one routine, so your last routine can’t be deleted." : ""}
        </p>
        <div className={styles.row}>
          {routine.isMain ? null : (
            <Button
              variant="secondary"
              onClick={() => {
                if (save((d) => setMainRoutine(d, routine.id), `${routine.name} is now your main routine.`)) onClose(true);
              }}
            >
              Make main
            </Button>
          )}
          <Button variant="danger" disabled={only} aria-describedby={`${uid}-about`} onClick={() => setConfirming(true)}>
            Delete routine
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirming}
        title={`Delete ${routine.name}?`}
        description={`This removes the routine, its steps and its check-in history. It can’t be undone.${
          nextMain ? ` ${nextMain.name} will become your main routine.` : ""
        }`}
        confirmLabel="Delete routine"
        tone="danger"
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
      />
    </RoutineDialog>
  );
}

type FormProps = { mode: "create" | "edit"; data: RoutineData; routine: Routine; save: Save; onClose: (saved: boolean) => void };

function RoutineForm({ mode, data, routine, save, onClose }: FormProps) {
  const editing = mode === "edit";
  const [name, setName] = useState(editing ? routine.name : "");
  const [description, setDescription] = useState(editing ? routine.description : "");
  const [makeMain, setMakeMain] = useState(false);
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = routineNameError(data.routines, name, editing ? routine.id : undefined);
    if (problem) {
      setError(problem);
      return;
    }
    const saved = editing
      ? save((d) => editRoutine(d, routine.id, name, description), `Saved ${name.trim()}.`)
      : save(
          (d) => createRoutine(d, newId("routine"), name, description, makeMain, new Date().toISOString()),
          `Created ${name.trim()}.`,
        );
    if (saved) onClose(true);
  }

  return (
    <form className={styles.stack} onSubmit={submit} noValidate aria-label={editing ? `Edit ${routine.name}` : "New routine"}>
      <TextField
        label="Routine name"
        value={name}
        maxLength={MAX_ROUTINE_NAME}
        error={error || undefined}
        autoFocus
        onChange={(event) => setName(event.target.value)}
      />
      <TextField
        label="Description (optional)"
        value={description}
        maxLength={MAX_TEXT}
        onChange={(event) => setDescription(event.target.value)}
      />
      {editing ? null : (
        <label className={styles.toggle}>
          <span>
            <strong>Make this my main routine</strong>
            <small>You can change this later in Settings.</small>
          </span>
          <input type="checkbox" checked={makeMain} onChange={(event) => setMakeMain(event.target.checked)} />
        </label>
      )}
      <div className={styles.row}>
        <button type="submit" className={styles.primary}>
          {editing ? "Save routine" : "Create routine"}
        </button>
        <Button variant="secondary" onClick={() => onClose(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
