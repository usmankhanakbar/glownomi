import { describe, expect, it } from "vitest";
import {
  canEdit,
  filterRecords,
  formatTime,
  initialAdminState,
  RECORD_MODULES,
  recordErrors,
  saveRecord,
  saveSettings,
  switchRole,
  type RecordModuleId,
} from "@/features/admin/admin-data";
import { EMAIL_ERROR } from "@/lib/validation";

const AT = "2026-11-19T10:00:00.000Z";

describe("admin demo data", () => {
  it("starts from fictional seeds that match each module's fields", () => {
    const state = initialAdminState();
    expect(state.role).toBe("owner");
    const emails = [...state.records.customers, ...state.records.team].map((r) => r.values.email);
    expect(emails.every((e) => e.endsWith("@example.com"))).toBe(true);
    for (const id of Object.keys(RECORD_MODULES) as RecordModuleId[]) {
      for (const record of state.records[id]) expect(Object.keys(record.values)).toEqual(RECORD_MODULES[id].fields.map((f) => f.key));
    }
  });

  it("validates required fields, emails, listed options and duplicates", () => {
    const state = initialAdminState();
    const customers = RECORD_MODULES.customers;
    expect(recordErrors(customers, { name: "", email: "nope", plan: "Gold", status: "Active" }, state.records.customers)).toEqual({
      name: "Enter name.",
      email: EMAIL_ERROR,
      plan: "Choose one of the listed options.",
    });
    expect(recordErrors(customers, { name: "Casey", email: "ROWAN@example.com", plan: "Free", status: "Active" }, state.records.customers)).toEqual({
      email: "Another customer already uses this email.",
    });
    const rowan = state.records.customers[0];
    expect(recordErrors(customers, rowan.values, state.records.customers, rowan.id)).toEqual({});
  });

  it("adds and edits records, logging each change", () => {
    const added = saveRecord(initialAdminState(), "customers", { name: " Casey Fictional ", email: "casey@example.com", plan: "Free", status: "Active" }, undefined, AT);
    expect(added.errors).toEqual({});
    expect(added.state.records.customers.at(-1)).toEqual({
      id: "customers-1",
      values: { name: "Casey Fictional", email: "casey@example.com", plan: "Free", status: "Active" },
    });
    expect(added.state.activity[0]).toMatchObject({ at: AT, who: "Owner", area: "Customers", text: "Added customer “Casey Fictional”" });

    const draft = added.state.records.content[1];
    const edited = saveRecord(added.state, "content", { ...draft.values, status: "Published" }, draft.id, AT);
    expect(edited.state.records.content).toHaveLength(4);
    expect(edited.state.records.content[1].values.status).toBe("Published");
    expect(edited.state.activity[0].text).toBe("Edited content item “Building a two-step routine”");
  });

  it("refuses changes the previewed role can't make, and logs role switches", () => {
    const viewer = switchRole(initialAdminState(), "viewer", AT);
    expect(viewer.activity[0].text).toBe("Switched the role preview to Viewer");
    const refused = saveRecord(viewer, "customers", { name: "X", email: "x@example.com", plan: "Free", status: "Active" }, undefined, AT);
    expect(refused.state).toBe(viewer);
    expect(refused.errors.form).toBe("The Viewer preview role can’t change customers.");
    const content = switchRole(viewer, "content", AT);
    expect([canEdit(content.role, RECORD_MODULES.content.editors), canEdit(content.role, RECORD_MODULES.customers.editors)]).toEqual([true, false]);
    expect(saveSettings(content, content.settings, AT).errors.form).toBe("The Content manager preview role can’t change settings.");
  });

  it("filters by search words and by the module's filter field", () => {
    const state = initialAdminState();
    const spec = RECORD_MODULES.customers;
    const names = (query: string, filter: string) => filterRecords(spec, state.records.customers, query, filter).map((r) => r.values.name);
    expect(names("", "Suspended")).toEqual(["Jordan Demo"]);
    expect(names("MIKA", "")).toEqual(["Mika Sample"]);
    expect(names("nobody", "")).toEqual([]);
  });

  it("validates settings and shows times the same everywhere", () => {
    const state = initialAdminState();
    expect(saveSettings(state, { ...state.settings, siteName: " ", supportEmail: "bad" }, AT).errors).toEqual({
      siteName: "Enter a site name.",
      supportEmail: EMAIL_ERROR,
    });
    const saved = saveSettings(state, { ...state.settings, announcement: " Hello " }, AT);
    expect(saved.state.settings.announcement).toBe("Hello");
    expect(saved.state.activity[0].text).toBe("Updated platform settings");
    expect(formatTime(AT)).toBe("2026-11-19 10:00 UTC");
  });
});
