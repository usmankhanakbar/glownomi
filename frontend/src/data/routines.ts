// Routines, check-ins and reminder preferences: the `routine` slice of the saved-data envelope.
// Dates are local calendar days ("YYYY-MM-DD"); day arithmetic runs on those strings in UTC, so DST can't shift it.

export type Period = "AM" | "PM";
export type Frequency = "daily" | "alternate-days" | "specific-days" | "as-needed" | "custom";
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Sunday = 0

export type RoutineStep = {
  id: string;
  productId: string;
  period: Period;
  order: number;
  frequency: Frequency;
  days: Weekday[];
  customLabel: string;
  notes: string;
  paused: boolean;
  createdOn: string; // local date the step was added; anchors "every other day"
  pairId?: string; // shared only by the AM and PM steps added together with "Both"
};

export type Routine = { id: string; name: string; description: string; isMain: boolean; createdAt: string; steps: RoutineStep[] };
export type CheckIn = { routineId: string; stepId: string; localDate: string; kind: "scheduled" | "flexible" };
export type Reminders = { enabled: boolean; morning: string; evening: string };
export type RoutineData = { selectedId: string; routines: Routine[]; checkins: CheckIn[]; reminders: Reminders };
export type StepPatch = Partial<Pick<RoutineStep, "frequency" | "days" | "customLabel" | "notes" | "paused">>;

export const FREQUENCIES: readonly { id: Frequency; label: string }[] = [
  { id: "daily", label: "Every day" },
  { id: "alternate-days", label: "Every other day" },
  { id: "specific-days", label: "Specific days" },
  { id: "as-needed", label: "As needed (flexible)" },
  { id: "custom", label: "Custom (flexible)" },
];
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const PERIODS = [
  { id: "AM", label: "Morning (AM)" },
  { id: "PM", label: "Evening (PM)" },
] as const;
export const MAX_ROUTINE_NAME = 40;
export const MAX_TEXT = 300;
export const MAX_CUSTOM_LABEL = 60;

export const DEFAULT_ROUTINE_DATA: RoutineData = {
  selectedId: "main",
  routines: [{ id: "main", name: "My routine", description: "", isMain: true, createdAt: "2000-01-01T00:00:00.000Z", steps: [] }],
  checkins: [],
  reminders: { enabled: false, morning: "08:00", evening: "21:00" },
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isDate = (v: unknown): v is string => isText(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: unknown): v is string => isText(v) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const byCreated = (a: Routine, b: Routine) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

function parseStep(v: unknown): RoutineStep | null {
  if (!isRecord(v) || !isText(v.id) || !isText(v.productId) || (v.period !== "AM" && v.period !== "PM")) return null;
  if (!FREQUENCIES.some((f) => f.id === v.frequency) || !isDate(v.createdOn) || typeof v.order !== "number") return null;
  const days = Array.isArray(v.days) ? v.days.filter((d): d is Weekday => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  return {
    id: v.id, productId: v.productId, period: v.period, order: v.order, frequency: v.frequency as Frequency,
    days: [...new Set(days)].sort(), customLabel: isText(v.customLabel) ? v.customLabel.slice(0, MAX_CUSTOM_LABEL) : "",
    notes: isText(v.notes) ? v.notes.slice(0, MAX_TEXT) : "", paused: v.paused === true, createdOn: v.createdOn,
    ...(isText(v.pairId) && v.pairId ? { pairId: v.pairId } : {}),
  };
}

// Returns null for data it can't trust, so callers report it rather than overwrite it.
export function parseRoutineData(value: unknown): RoutineData | null {
  if (value === undefined) return structuredClone(DEFAULT_ROUTINE_DATA);
  if (!isRecord(value) || !Array.isArray(value.routines) || !Array.isArray(value.checkins)) return null;
  const routines: Routine[] = [];
  for (const r of value.routines) {
    if (!isRecord(r) || !isText(r.id) || !isText(r.name) || !isText(r.createdAt) || !Array.isArray(r.steps)) return null;
    if (routines.some((known) => known.id === r.id)) continue; // a repeated id would make one change hit two routines
    const steps = r.steps.map(parseStep);
    if (steps.some((s) => s === null)) return null;
    const unique = (steps as RoutineStep[]).filter((s, i, all) => all.findIndex((o) => o.productId === s.productId && o.period === s.period) === i);
    routines.push({ id: r.id, name: r.name.slice(0, MAX_ROUTINE_NAME), description: isText(r.description) ? r.description.slice(0, MAX_TEXT) : "", isMain: r.isMain === true, createdAt: r.createdAt, steps: unique });
  }
  if (routines.length === 0) return null;
  const main = routines.filter((r) => r.isMain).sort(byCreated)[0] ?? [...routines].sort(byCreated)[0];
  routines.forEach((r) => (r.isMain = r === main)); // exactly one main routine
  const checkins: CheckIn[] = [];
  for (const c of value.checkins) {
    if (!isRecord(c) || !isText(c.routineId) || !isText(c.stepId) || !isDate(c.localDate)) return null;
    if (c.kind !== "scheduled" && c.kind !== "flexible") return null;
    checkins.push({ routineId: c.routineId, stepId: c.stepId, localDate: c.localDate, kind: c.kind });
  }
  const rem = isRecord(value.reminders) ? value.reminders : {};
  return {
    selectedId: routines.some((r) => r.id === value.selectedId) ? (value.selectedId as string) : main.id,
    routines,
    checkins,
    reminders: {
      enabled: rem.enabled === true,
      morning: isTime(rem.morning) ? rem.morning : DEFAULT_ROUTINE_DATA.reminders.morning,
      evening: isTime(rem.evening) ? rem.evening : DEFAULT_ROUTINE_DATA.reminders.evening,
    },
  };
}

// ---- local dates ----
export function localDateOf(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const utcDay = (localDate: string) => {
  const [y, m, d] = localDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const daysBetween = (from: string, to: string) => Math.round((utcDay(to) - utcDay(from)) / 86_400_000);
export const shiftDate = (localDate: string, days: number) => new Date(utcDay(localDate) + days * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (localDate: string) => new Date(utcDay(localDate)).getUTCDay() as Weekday;

export const isFlexible = (step: RoutineStep) => step.frequency === "as-needed" || step.frequency === "custom";
export function isDue(step: RoutineStep, localDate: string): boolean {
  if (step.paused || isFlexible(step)) return false;
  if (step.frequency === "daily") return true;
  if (step.frequency === "alternate-days") {
    const gap = daysBetween(step.createdOn, localDate);
    return gap >= 0 && gap % 2 === 0;
  }
  return step.days.includes(weekdayOf(localDate));
}

export function scheduleLabel(step: RoutineStep): string {
  switch (step.frequency) {
    case "daily":
      return "Every day";
    case "alternate-days":
      return `Every other day, counted from ${step.createdOn}`;
    case "specific-days":
      return step.days.length ? `On ${step.days.map((d) => WEEKDAYS[d]).join(", ")}` : "No days chosen";
    case "as-needed":
      return "As needed · flexible";
    case "custom":
      return `${step.customLabel || "Custom"} · flexible`;
  }
}

// Counts only recorded check-ins, so later schedule edits can't rewrite past days.
export function progressFor(data: RoutineData, routineId: string, today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(today, i - 6);
    const done = data.checkins.filter((c) => c.routineId === routineId && c.localDate === date);
    return { date, scheduled: done.filter((c) => c.kind === "scheduled").length, flexible: done.filter((c) => c.kind === "flexible").length };
  });
}

// ---- routine changes ----
export function routineNameError(routines: readonly Routine[], name: string, exceptId?: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Enter a routine name.";
  if (trimmed.length > MAX_ROUTINE_NAME) return `Use ${MAX_ROUTINE_NAME} characters or fewer.`;
  return routines.some((r) => r.id !== exceptId && r.name.toLowerCase() === trimmed.toLowerCase())
    ? "You already have a routine with that name."
    : null;
}

export function createRoutine(data: RoutineData, id: string, name: string, description: string, makeMain: boolean, createdAt: string): RoutineData {
  const routine: Routine = { id, name: name.trim(), description: description.trim().slice(0, MAX_TEXT), isMain: makeMain, createdAt, steps: [] };
  const routines = data.routines.map((r) => (makeMain ? { ...r, isMain: false } : r));
  return { ...data, routines: [...routines, routine], selectedId: id };
}

export const editRoutine = (data: RoutineData, id: string, name: string, description: string): RoutineData => ({
  ...data,
  routines: data.routines.map((r) => (r.id === id ? { ...r, name: name.trim(), description: description.trim().slice(0, MAX_TEXT) } : r)),
});

export const setMainRoutine = (data: RoutineData, id: string): RoutineData =>
  data.routines.some((r) => r.id === id) ? { ...data, routines: data.routines.map((r) => ({ ...r, isMain: r.id === id })) } : data;

export const selectRoutine = (data: RoutineData, id: string): RoutineData =>
  data.routines.some((r) => r.id === id) ? { ...data, selectedId: id } : data;

// The last routine can't be deleted. Deleting the main routine promotes the earliest-created one left.
export function deleteRoutine(data: RoutineData, id: string): { data: RoutineData; error?: "last-routine" } {
  const target = data.routines.find((r) => r.id === id);
  if (!target) return { data };
  if (data.routines.length === 1) return { data, error: "last-routine" };
  const left = data.routines.filter((r) => r.id !== id);
  const promoted = target.isMain ? [...left].sort(byCreated)[0].id : null;
  const routines = left.map((r) => (promoted ? { ...r, isMain: r.id === promoted } : r));
  const mainId = routines.find((r) => r.isMain)?.id ?? routines[0].id;
  return {
    data: {
      ...data,
      routines,
      checkins: data.checkins.filter((c) => c.routineId !== id),
      selectedId: data.selectedId === id ? mainId : data.selectedId,
    },
  };
}

const withRoutine = (data: RoutineData, routineId: string, change: (r: Routine) => Routine): RoutineData => ({
  ...data,
  routines: data.routines.map((r) => (r.id === routineId ? change(r) : r)),
});

// Adds a step per requested period. A period the product already has is left exactly as it is.
export function addToRoutine(data: RoutineData, routineId: string, productId: string, periods: readonly Period[], today: string, newId: () => string) {
  const routine = data.routines.find((r) => r.id === routineId);
  const existing = periods.filter((p) => routine?.steps.some((s) => s.productId === productId && s.period === p));
  const added = routine ? periods.filter((p) => !existing.includes(p)) : [];
  const stepIds: Partial<Record<Period, string>> = {};
  for (const p of existing) stepIds[p] = routine?.steps.find((s) => s.productId === productId && s.period === p)?.id;
  for (const period of added) stepIds[period] = newId();
  // Only AM and PM added together form a linked pair, named after its first step. A period added later stays on its own.
  const pairId = added.length === 2 ? stepIds[added[0]] : undefined;
  const next = withRoutine(data, routineId, (r) => {
    const steps = [...r.steps];
    for (const period of added) {
      const order = Math.max(-1, ...steps.filter((s) => s.period === period).map((s) => s.order)) + 1;
      steps.push({
        id: stepIds[period] as string, productId, period, order, frequency: "daily", days: [], customLabel: "", notes: "",
        paused: false, createdOn: today, ...(pairId ? { pairId } : {}),
      });
    }
    return { ...r, steps };
  });
  return { data: next, added, existing, stepIds };
}

// The other half of a pair added with "Both". Steps added for AM and PM separately are never linked.
export const linkedStep = (routine: Routine, step: RoutineStep) =>
  (step.pairId &&
    routine.steps.find((s) => s.pairId === step.pairId && s.id !== step.id && s.period !== step.period && s.productId === step.productId)) ||
  null;

// Edits one period; the linked AM/PM step changes too only when applyToBoth is explicitly chosen.
export function updateStep(data: RoutineData, routineId: string, stepId: string, patch: StepPatch, applyToBoth = false): RoutineData {
  return withRoutine(data, routineId, (r) => {
    const step = r.steps.find((s) => s.id === stepId);
    const partner = step && applyToBoth ? linkedStep(r, step) : null;
    return { ...r, steps: r.steps.map((s) => (s.id === stepId || s.id === partner?.id ? { ...s, ...patch } : s)) };
  });
}

export function moveStep(data: RoutineData, routineId: string, stepId: string, delta: -1 | 1): RoutineData {
  return withRoutine(data, routineId, (r) => {
    const step = r.steps.find((s) => s.id === stepId);
    if (!step) return r;
    const ordered = r.steps.filter((s) => s.period === step.period).sort((a, b) => a.order - b.order);
    const from = ordered.findIndex((s) => s.id === stepId);
    const to = from + delta;
    if (to < 0 || to >= ordered.length) return r;
    [ordered[from], ordered[to]] = [ordered[to], ordered[from]];
    const order = new Map(ordered.map((s, i) => [s.id, i]));
    return { ...r, steps: r.steps.map((s) => (order.has(s.id) ? { ...s, order: order.get(s.id) as number } : s)) };
  });
}

// Removing a step keeps its past check-ins, so recorded history stays as it was.
export const removeStep = (data: RoutineData, routineId: string, stepId: string): RoutineData =>
  withRoutine(data, routineId, (r) => ({ ...r, steps: r.steps.filter((s) => s.id !== stepId) }));

export function toggleCheckIn(data: RoutineData, routineId: string, step: RoutineStep, localDate: string): RoutineData {
  const match = (c: CheckIn) => c.routineId === routineId && c.stepId === step.id && c.localDate === localDate;
  return data.checkins.some(match)
    ? { ...data, checkins: data.checkins.filter((c) => !match(c)) }
    : { ...data, checkins: [...data.checkins, { routineId, stepId: step.id, localDate, kind: isFlexible(step) ? "flexible" : "scheduled" }] };
}

// ---- image export ----
export const MAX_EXPORT_TITLE = 70;
// Everything an exported image shows, and nothing else: no notes, schedules, check-ins, reminders or personal details.
export type RoutineExport = { title: string; groups: { period: Period; products: string[] }[] };

// Lists the routine's active steps by period in routine order. Paused steps and products that are no longer in the
// catalog are left out and counted, so the preview can say so.
export function exportModel(routine: Routine, nameOf: (productId: string) => string | undefined, title: string) {
  const leftOut = { paused: 0, unavailable: 0 };
  const groups = PERIODS.map(({ id }) => ({
    period: id,
    products: routine.steps
      .filter((s) => s.period === id)
      .sort((a, b) => a.order - b.order)
      .flatMap((s) => {
        const name = nameOf(s.productId);
        if (name === undefined) leftOut.unavailable++;
        else if (s.paused) leftOut.paused++;
        return name === undefined || s.paused ? [] : [name];
      }),
  })).filter((group) => group.products.length > 0);
  const model: RoutineExport = { title: title.trim().slice(0, MAX_EXPORT_TITLE), groups };
  return { model, leftOut };
}
