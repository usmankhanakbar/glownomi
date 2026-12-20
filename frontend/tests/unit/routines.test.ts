import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addToRoutine,
  createRoutine,
  daysBetween,
  DEFAULT_ROUTINE_DATA,
  deleteRoutine,
  editRoutine,
  exportModel,
  isDue,
  linkedStep,
  localDateOf,
  MAX_EXPORT_TITLE,
  moveStep,
  parseRoutineData,
  progressFor,
  removeStep,
  routineNameError,
  scheduleLabel,
  selectRoutine,
  setMainRoutine,
  shiftDate,
  toggleCheckIn,
  updateStep,
  weekdayOf,
  type RoutineData,
  type RoutineStep,
} from "@/data/routines";
import { DEFAULT_SHELVES } from "@/data/shelves";
import { updateRoutine } from "@/features/routine/useRoutine";
import { STORAGE_KEY, statusFromRaw } from "@/lib/storage/saved-data";

const fresh = (): RoutineData => structuredClone(DEFAULT_ROUTINE_DATA);
const step = (over: Partial<RoutineStep> = {}): RoutineStep => ({
  id: "s1", productId: "p1", period: "AM", order: 0, frequency: "daily", days: [], customLabel: "",
  notes: "", paused: false, createdOn: "2026-11-01", ...over,
});
function routineOf(data: RoutineData, id = "main") {
  const found = data.routines.find((r) => r.id === id);
  if (!found) throw new Error(`no routine ${id}`);
  return found;
}
const stepOf = (data: RoutineData, id: string, routineId = "main") => routineOf(data, routineId).steps.find((s) => s.id === id);
const mainWith = (steps: RoutineStep[]): RoutineData => ({ ...fresh(), routines: [{ ...fresh().routines[0], steps }] });
let seq = 0;
const nextId = () => `step-${++seq}`;

// "main" was created first; "travel" is newer than main but older than "night", although it is listed last.
function threeRoutines(): RoutineData {
  const data = createRoutine(fresh(), "night", "Night", "", false, "2026-11-10T00:00:00.000Z");
  return createRoutine(data, "travel", "Travel", "", false, "2026-11-05T00:00:00.000Z");
}

describe("stored routine data", () => {
  it("starts as one main routine", () => {
    const data = parseRoutineData(undefined);
    expect(data?.routines.map((r) => [r.name, r.isMain])).toEqual([["My routine", true]]);
    expect(data?.selectedId).toBe("main");
  });

  it("is rejected rather than guessed when malformed, so the whole entry is left alone", () => {
    expect(parseRoutineData("broken")).toBeNull();
    expect(parseRoutineData({ ...fresh(), routines: [] })).toBeNull();
    expect(parseRoutineData({ ...fresh(), checkins: [{ routineId: "main", stepId: "s1", localDate: "18/11/2026", kind: "scheduled" }] })).toBeNull();
    const badStep = { ...fresh(), routines: [{ ...fresh().routines[0], steps: [{ ...step(), period: "noon" }] }] };
    expect(parseRoutineData(badStep)).toBeNull();
    const shelvesFine = { version: 1, data: { shelves: DEFAULT_SHELVES, routine: { routines: "broken" } } };
    expect(statusFromRaw(JSON.stringify(shelvesFine))).toEqual({ state: "invalid" });
  });

  it("keeps exactly one main routine, a known selection and one step per product and period", () => {
    const raw = threeRoutines();
    raw.routines.forEach((r) => (r.isMain = r.id !== "main"));
    raw.routines[0].steps = [step(), step({ id: "s2" }), step({ id: "s3", period: "PM" })];
    raw.selectedId = "gone";
    const data = parseRoutineData(JSON.parse(JSON.stringify(raw)));
    expect(data?.routines.filter((r) => r.isMain).map((r) => r.id)).toEqual(["travel"]);
    expect(data?.selectedId).toBe("travel");
    expect(data?.routines[0].steps.map((s) => s.id)).toEqual(["s1", "s3"]);
    const none = threeRoutines();
    none.routines.forEach((r) => (r.isMain = false));
    expect(parseRoutineData(none)?.routines.find((r) => r.isMain)?.id).toBe("main");
  });

  it("drops a repeated routine id so one change can't hit two routines", () => {
    const raw = threeRoutines();
    raw.routines.push({ ...raw.routines[1], name: "Copy" });
    expect(parseRoutineData(raw)?.routines.map((r) => r.name)).toEqual(["My routine", "Night", "Travel"]);
  });
});

describe("routines", () => {
  it("validate names", () => {
    const routines = threeRoutines().routines;
    expect(routineNameError(routines, "  ")).toBe("Enter a routine name.");
    expect(routineNameError(routines, "x".repeat(41))).toBe("Use 40 characters or fewer.");
    expect(routineNameError(routines, " night ")).toBe("You already have a routine with that name.");
    expect(routineNameError(routines, "Night", "night")).toBeNull();
  });

  it("select a new routine and move the main flag only when asked", () => {
    const data = createRoutine(fresh(), "am", " Weekend ", " Slow mornings ", true, "2026-11-18T00:00:00.000Z");
    expect(data.selectedId).toBe("am");
    expect(data.routines.filter((r) => r.isMain).map((r) => r.id)).toEqual(["am"]);
    expect(routineOf(data, "am")).toMatchObject({ name: "Weekend", description: "Slow mornings" });
    expect(routineOf(editRoutine(data, "am", "Sunday ", ""), "am").name).toBe("Sunday");
    const back = setMainRoutine(data, "main");
    expect(back.routines.filter((r) => r.isMain).map((r) => r.id)).toEqual(["main"]);
    expect(setMainRoutine(data, "missing")).toBe(data);
    expect(selectRoutine(data, "missing")).toBe(data);
  });

  it("protect the last routine", () => {
    const data = fresh();
    expect(deleteRoutine(data, "main")).toEqual({ data, error: "last-routine" });
  });

  it("promote the earliest-created remaining routine when the main one is deleted", () => {
    let data = threeRoutines();
    data = toggleCheckIn(data, "main", step(), "2026-11-18");
    data = toggleCheckIn(data, "night", step(), "2026-11-18");
    const { data: next, error } = deleteRoutine(selectRoutine(data, "main"), "main");
    expect(error).toBeUndefined();
    expect(next.routines.map((r) => [r.id, r.isMain])).toEqual([["night", false], ["travel", true]]);
    expect(next.selectedId).toBe("travel");
    expect(next.checkins.map((c) => c.routineId)).toEqual(["night"]);
  });

  it("keep the main routine and the selection when another routine is deleted", () => {
    const next = deleteRoutine(selectRoutine(threeRoutines(), "travel"), "night").data;
    expect(next.routines.find((r) => r.isMain)?.id).toBe("main");
    expect(next.selectedId).toBe("travel");
  });
});

describe("adding products", () => {
  it("adds daily steps at the end of each period, dated today", () => {
    const first = addToRoutine(fresh(), "main", "p0", ["AM"], "2026-11-17", nextId).data;
    const out = addToRoutine(first, "main", "p1", ["AM", "PM"], "2026-11-18", nextId);
    expect(out.added).toEqual(["AM", "PM"]);
    const steps = routineOf(out.data).steps.filter((s) => s.productId === "p1");
    expect(steps.map((s) => [s.period, s.order, s.frequency, s.createdOn])).toEqual([
      ["AM", 1, "daily", "2026-11-18"],
      ["PM", 0, "daily", "2026-11-18"],
    ]);
    expect(steps.map((s) => s.id)).toEqual([out.stepIds.AM, out.stepIds.PM]);
  });

  it("never duplicates a product within a period", () => {
    const once = addToRoutine(fresh(), "main", "p1", ["AM"], "2026-11-18", nextId);
    const twice = addToRoutine(once.data, "main", "p1", ["AM"], "2026-11-19", nextId);
    expect(twice.added).toEqual([]);
    expect(twice.existing).toEqual(["AM"]);
    expect(twice.stepIds.AM).toBe(once.stepIds.AM);
    expect(twice.data).toEqual(once.data);
  });

  it("adds only the missing period and leaves the existing step's settings alone", () => {
    const once = addToRoutine(fresh(), "main", "p1", ["AM"], "2026-11-01", nextId);
    const amId = once.stepIds.AM as string;
    const edited = updateStep(once.data, "main", amId, { frequency: "specific-days", days: [1, 3], notes: "Thin layer", paused: true });
    const before = stepOf(edited, amId);
    const out = addToRoutine(edited, "main", "p1", ["AM", "PM"], "2026-11-18", nextId);
    expect(out.added).toEqual(["PM"]);
    expect(out.existing).toEqual(["AM"]);
    expect(stepOf(out.data, amId)).toEqual(before);
    expect(stepOf(out.data, out.stepIds.PM as string)).toMatchObject({ frequency: "daily", notes: "", paused: false });
  });

  it("adds to the chosen routine only, and nothing to one that doesn't exist", () => {
    const out = addToRoutine(threeRoutines(), "night", "p1", ["PM"], "2026-11-18", nextId);
    expect(routineOf(out.data, "night").steps).toHaveLength(1);
    expect(routineOf(out.data, "main").steps).toHaveLength(0);
    const missing = addToRoutine(fresh(), "gone", "p1", ["AM"], "2026-11-18", nextId);
    expect(missing.added).toEqual([]);
    expect(missing.data).toEqual(fresh());
  });
});

describe("editing steps", () => {
  const linked = () => {
    const both = addToRoutine(fresh(), "main", "p1", ["AM", "PM"], "2026-11-18", nextId);
    const other = addToRoutine(both.data, "main", "p2", ["AM", "PM"], "2026-11-18", nextId);
    return { data: other.data, am: both.stepIds.AM as string, pm: both.stepIds.PM as string, otherAm: other.stepIds.AM as string };
  };

  it("changes one period unless 'apply to both' is chosen", () => {
    const { data, am, pm, otherAm } = linked();
    const alone = updateStep(data, "main", am, { notes: "AM only", frequency: "alternate-days" });
    expect(stepOf(alone, am)).toMatchObject({ notes: "AM only", frequency: "alternate-days" });
    expect(stepOf(alone, pm)).toEqual(stepOf(data, pm));
    const both = updateStep(data, "main", am, { notes: "Both" }, true);
    expect(stepOf(both, pm)?.notes).toBe("Both");
    expect(stepOf(both, otherAm)).toEqual(stepOf(data, otherAm));
  });

  it("links only the same product's other period", () => {
    const { data, am, pm } = linked();
    expect(linkedStep(routineOf(data), stepOf(data, am) as RoutineStep)?.id).toBe(pm);
    const single = addToRoutine(fresh(), "main", "p1", ["AM"], "2026-11-18", nextId);
    const routine = routineOf(single.data);
    expect(linkedStep(routine, routine.steps[0])).toBeNull();
  });

  it("reorders within a period and stops at the ends", () => {
    const { data, am, pm, otherAm } = linked();
    const moved = moveStep(data, "main", otherAm, -1);
    expect([stepOf(moved, otherAm)?.order, stepOf(moved, am)?.order, stepOf(moved, pm)?.order]).toEqual([0, 1, 0]);
    expect(moveStep(moved, "main", otherAm, -1)).toEqual(moved);
  });

  it("pauses a step so it isn't due, and keeps check-ins when a step is removed", () => {
    const { data, am } = linked();
    const paused = updateStep(data, "main", am, { paused: true });
    expect(isDue(stepOf(paused, am) as RoutineStep, "2026-11-18")).toBe(false);
    const checked = toggleCheckIn(data, "main", stepOf(data, am) as RoutineStep, "2026-11-18");
    const removed = removeStep(checked, "main", am);
    expect(stepOf(removed, am)).toBeUndefined();
    expect(removed.checkins).toEqual(checked.checkins);
  });
});

describe("linked AM/PM pairs", () => {
  // p1 is added with "Both"; p2 is added for AM and later, separately, for PM.
  const mixed = () => {
    const pair = addToRoutine(fresh(), "main", "p1", ["AM", "PM"], "2026-11-18", nextId);
    const am = addToRoutine(pair.data, "main", "p2", ["AM"], "2026-11-18", nextId);
    const pm = addToRoutine(am.data, "main", "p2", ["PM"], "2026-11-19", nextId);
    const ids = { pairAm: pair.stepIds.AM as string, pairPm: pair.stepIds.PM as string, soloAm: am.stepIds.AM as string, soloPm: pm.stepIds.PM as string };
    return { data: pm.data, ...ids };
  };

  it("share a pair id only when added together", () => {
    const { data, pairAm, pairPm, soloAm, soloPm } = mixed();
    const routine = routineOf(data);
    expect(stepOf(data, pairAm)?.pairId).toBeTruthy();
    expect(stepOf(data, pairPm)?.pairId).toBe(stepOf(data, pairAm)?.pairId);
    expect(linkedStep(routine, stepOf(data, pairPm) as RoutineStep)?.id).toBe(pairAm);
    expect([stepOf(data, soloAm)?.pairId, stepOf(data, soloPm)?.pairId]).toEqual([undefined, undefined]);
    expect(linkedStep(routine, stepOf(data, soloAm) as RoutineStep)).toBeNull();
    expect(linkedStep(routine, stepOf(data, soloPm) as RoutineStep)).toBeNull();
  });

  it("never change an independent step through 'apply to both'", () => {
    const { data, soloAm, soloPm, pairAm, pairPm } = mixed();
    const next = updateStep(data, "main", soloAm, { notes: "AM only" }, true);
    expect(stepOf(next, soloAm)?.notes).toBe("AM only");
    expect(stepOf(next, soloPm)).toEqual(stepOf(data, soloPm));
    expect(stepOf(next, pairAm)).toEqual(stepOf(data, pairAm));
    expect(stepOf(next, pairPm)).toEqual(stepOf(data, pairPm));
  });

  it("aren't formed by a partial add, which leaves the existing step exactly as it was", () => {
    const once = addToRoutine(fresh(), "main", "p1", ["AM"], "2026-11-01", nextId);
    const out = addToRoutine(once.data, "main", "p1", ["AM", "PM"], "2026-11-18", nextId);
    expect(stepOf(out.data, out.stepIds.AM as string)).toEqual(stepOf(once.data, once.stepIds.AM as string));
    expect(linkedStep(routineOf(out.data), stepOf(out.data, out.stepIds.PM as string) as RoutineStep)).toBeNull();
  });

  it("survive saving and reading back, and saved steps without a pair id stay independent", () => {
    const { data, pairAm, pairPm, soloAm } = mixed();
    const read = parseRoutineData(JSON.parse(JSON.stringify(data))) as RoutineData;
    expect(read).toEqual(data);
    expect(linkedStep(routineOf(read), stepOf(read, pairAm) as RoutineStep)?.id).toBe(pairPm);
    const phase4 = mainWith([step({ id: "a", productId: "p1", period: "AM" }), step({ id: "b", productId: "p1", period: "PM" })]);
    expect(linkedStep(routineOf(phase4), routineOf(phase4).steps[0])).toBeNull();
    // A pair id copied onto another product's step doesn't link them.
    const odd = mainWith([step({ id: "a", productId: "p1", pairId: "x" }), step({ id: "b", productId: "p2", period: "PM", pairId: "x" })]);
    expect(linkedStep(routineOf(odd), routineOf(odd).steps[0])).toBeNull();
    expect(stepOf(read, soloAm)).not.toHaveProperty("pairId");
  });

  it("keep recorded activity when one half is removed", () => {
    const { data, pairAm, pairPm } = mixed();
    const checked = toggleCheckIn(data, "main", stepOf(data, pairAm) as RoutineStep, "2026-11-18");
    const removed = removeStep(checked, "main", pairAm);
    expect(removed.checkins).toEqual(checked.checkins);
    expect(progressFor(removed, "main", "2026-11-18")).toEqual(progressFor(checked, "main", "2026-11-18"));
    expect(linkedStep(routineOf(removed), stepOf(removed, pairPm) as RoutineStep)).toBeNull();
  });
});

describe("image export model", () => {
  const names: Record<string, string> = { p1: "Cleanser", p2: "Serum", p3: "Balm" };
  const nameOf = (id: string) => names[id];
  const routine = () =>
    routineOf(
      mainWith([
        step({ id: "a", productId: "p2", order: 1, notes: "Private note", frequency: "specific-days", days: [1] }),
        step({ id: "b", productId: "p1", order: 0 }),
        step({ id: "c", productId: "p3", period: "PM", order: 0, paused: true }),
        step({ id: "d", productId: "gone", period: "PM", order: 1 }),
        step({ id: "e", productId: "p3", period: "PM", order: 2 }),
      ]),
    );

  it("holds only the title and active product names by period, in routine order", () => {
    const { model, leftOut } = exportModel(routine(), nameOf, "  Morning ritual  ");
    expect(model).toEqual({
      title: "Morning ritual",
      groups: [
        { period: "AM", products: ["Cleanser", "Serum"] },
        { period: "PM", products: ["Balm"] },
      ],
    });
    expect(Object.keys(model)).toEqual(["title", "groups"]);
    expect(JSON.stringify(model)).not.toMatch(/Private note|Mon|2026|main/);
    expect(leftOut).toEqual({ paused: 1, unavailable: 1 });
  });

  it("caps long titles and leaves out empty periods", () => {
    const { model } = exportModel(routineOf(mainWith([step({ productId: "p1", period: "PM" })])), nameOf, "x".repeat(200));
    expect(model.title).toHaveLength(MAX_EXPORT_TITLE);
    expect(model.groups.map((g) => g.period)).toEqual(["PM"]);
    expect(exportModel(routineOf(fresh()), nameOf, "Empty").model.groups).toEqual([]);
  });
});

describe("scheduling on local calendar dates", () => {
  it("is due daily, every other day from the step's creation date, or on chosen weekdays", () => {
    expect(isDue(step(), "2026-11-18")).toBe(true);
    const alternate = step({ frequency: "alternate-days", createdOn: "2026-11-16" });
    expect(["2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18"].map((d) => isDue(alternate, d))).toEqual([false, true, false, true]);
    expect(weekdayOf("2026-11-18")).toBe(3);
    const weekdays = step({ frequency: "specific-days", days: [1, 3] });
    expect(["2026-11-16", "2026-11-17", "2026-11-18"].map((d) => isDue(weekdays, d))).toEqual([true, false, true]);
  });

  it("never schedules flexible steps", () => {
    expect(isDue(step({ frequency: "as-needed" }), "2026-11-18")).toBe(false);
    expect(isDue(step({ frequency: "custom", customLabel: "After a peel" }), "2026-11-18")).toBe(false);
    expect(scheduleLabel(step({ frequency: "custom", customLabel: "After a peel" }))).toBe("After a peel · flexible");
    expect(scheduleLabel(step({ frequency: "specific-days", days: [1, 3] }))).toBe("On Mon, Wed");
  });

  it("counts whole days across daylight saving changes", () => {
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween("2026-10-31", "2026-11-02")).toBe(2);
    expect(shiftDate("2026-03-08", 1)).toBe("2026-03-09");
    expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
    const alternate = step({ frequency: "alternate-days", createdOn: "2026-03-07" });
    expect(["2026-03-08", "2026-03-09", "2026-11-01", "2026-11-02"].map((d) => isDue(alternate, d))).toEqual([false, true, false, true]);
  });

  describe("in New York", () => {
    const original = process.env.TZ;
    beforeEach(() => {
      process.env.TZ = "America/New_York";
    });
    afterEach(() => {
      process.env.TZ = original;
    });

    it("rolls over at local midnight, including the night the clocks change", () => {
      expect(localDateOf(new Date("2026-11-19T04:59:59Z"))).toBe("2026-11-18");
      expect(localDateOf(new Date("2026-11-19T05:00:00Z"))).toBe("2026-11-19");
      expect(localDateOf(new Date("2026-03-09T03:59:59Z"))).toBe("2026-03-08"); // 23:59:59 EDT on the 23-hour day
      expect(localDateOf(new Date("2026-03-09T04:00:00Z"))).toBe("2026-03-09");
    });
  });
});

describe("check-ins and progress", () => {
  const base = () => {
    const out = addToRoutine(fresh(), "main", "p1", ["AM"], "2026-11-10", nextId);
    const flex = addToRoutine(out.data, "main", "p2", ["PM"], "2026-11-10", nextId);
    const data = updateStep(flex.data, "main", flex.stepIds.PM as string, { frequency: "as-needed" });
    return { data, am: stepOf(data, out.stepIds.AM as string) as RoutineStep, pm: stepOf(data, flex.stepIds.PM as string) as RoutineStep };
  };

  it("are saved per routine, step and local date, and toggle off again", () => {
    const { data, am, pm } = base();
    const once = toggleCheckIn(toggleCheckIn(data, "main", am, "2026-11-18"), "main", pm, "2026-11-18");
    expect(once.checkins).toEqual([
      { routineId: "main", stepId: am.id, localDate: "2026-11-18", kind: "scheduled" },
      { routineId: "main", stepId: pm.id, localDate: "2026-11-18", kind: "flexible" },
    ]);
    expect(toggleCheckIn(once, "main", am, "2026-11-18").checkins).toHaveLength(1);
    expect(toggleCheckIn(once, "main", am, "2026-11-17").checkins).toHaveLength(3);
  });

  it("show the last seven days from recorded check-ins, unchanged by later schedule edits", () => {
    const { data, am, pm } = base();
    let next = toggleCheckIn(data, "main", am, "2026-11-12");
    next = toggleCheckIn(next, "main", am, "2026-11-18");
    next = toggleCheckIn(next, "main", pm, "2026-11-18");
    next = toggleCheckIn(next, "other", am, "2026-11-18");
    next = toggleCheckIn(next, "main", am, "2026-11-11"); // eight days ago: outside the window
    const before = progressFor(next, "main", "2026-11-18");
    expect(before.map((d) => d.date)).toEqual(["2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18"]);
    expect(before[0]).toEqual({ date: "2026-11-12", scheduled: 1, flexible: 0 });
    expect(before[6]).toEqual({ date: "2026-11-18", scheduled: 1, flexible: 1 });
    const rescheduled = updateStep(next, "main", am.id, { frequency: "as-needed" });
    expect(progressFor(rescheduled, "main", "2026-11-18")).toEqual(before);
  });
});

describe("saving the routine slice", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("keeps saved shelves exactly as they were", () => {
    const shelves = structuredClone(DEFAULT_SHELVES);
    shelves[0].items = [{ productId: "p1", status: "in-use", addedAt: "2026-11-18T10:00:00.000Z" }];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, data: { shelves } }));
    expect(updateRoutine((d) => createRoutine(d, "night", "Night", "", false, "2026-11-18T00:00:00.000Z"))).toBe("ok");
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(saved.data.shelves).toEqual(shelves);
    expect(saved.data.routine.routines.map((r: { id: string }) => r.id)).toEqual(["main", "night"]);
  });

  it("leaves storage unchanged when the write fails", () => {
    updateRoutine((d) => d);
    const raw = localStorage.getItem(STORAGE_KEY);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(updateRoutine((d) => createRoutine(d, "night", "Night", "", false, "2026-11-18T00:00:00.000Z"))).toBe("quota");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("refuses to overwrite a routine slice it can't read", () => {
    const raw = JSON.stringify({ version: 1, data: { shelves: DEFAULT_SHELVES, routine: { routines: "broken" } } });
    localStorage.setItem(STORAGE_KEY, raw);
    expect(updateRoutine(() => fresh())).toBe("blocked");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });
});
