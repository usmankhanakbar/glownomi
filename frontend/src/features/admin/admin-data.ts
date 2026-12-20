import { EMAIL_ERROR, isEmail } from "@/lib/validation";

// The admin demo's own fictional data and rules. It is kept apart from the customer app: it lives only in memory on the
// admin pages, never in the customer's saved data, and nothing here grants, checks or enforces real access.

export type Role = "owner" | "catalog" | "content" | "viewer";
export const ROLES: readonly { id: Role; label: string; summary: string }[] = [
  { id: "owner", label: "Owner", summary: "Can change everything in the demo." },
  { id: "catalog", label: "Catalog manager", summary: "Can change the catalog and the import review." },
  { id: "content", label: "Content manager", summary: "Can change content." },
  { id: "viewer", label: "Viewer", summary: "Can look but not change anything." },
];
export const roleLabel = (role: Role): string => ROLES.find((r) => r.id === role)?.label ?? role;

export type Field = {
  key: string;
  label: string;
  kind: "text" | "email" | "select" | "textarea";
  options?: readonly string[];
  required?: boolean;
  unique?: boolean;
};
export type RecordModuleId = "products" | "brands" | "categories" | "ingredients" | "imports" | "customers" | "content" | "plans" | "team";
export type RecordModule = {
  id: RecordModuleId;
  title: string;
  singular: string;
  summary: string;
  fields: readonly Field[]; // the first field names the record
  filter?: string; // key of a select field the list can be filtered by
  editors: readonly Role[];
  canCreate: boolean;
  createNote?: string;
};
export type AdminRecord = { id: string; values: Record<string, string> };
export type Settings = { siteName: string; supportEmail: string; announcement: string; maintenance: string };
export type Activity = { id: string; at: string; who: string; area: string; text: string };
export type AdminState = {
  role: Role;
  records: Record<RecordModuleId, AdminRecord[]>;
  settings: Settings;
  activity: Activity[];
  nextId: number;
};
export type Errors = Record<string, string>;

const CATEGORIES = ["Cleanser", "Toner", "Serum", "Moisturizer", "Sunscreen", "Mask"];
const name = (unique = true): Field => ({ key: "name", label: "Name", kind: "text", required: true, unique });
const status = (options: readonly string[]): Field => ({ key: "status", label: "Status", kind: "select", options, required: true });
const email: Field = { key: "email", label: "Email", kind: "email", required: true, unique: true };

export const RECORD_MODULES: Record<RecordModuleId, RecordModule> = {
  products: {
    id: "products", title: "Products", singular: "product", editors: ["owner", "catalog"], canCreate: true, filter: "status",
    summary: "Admin demo records, separate from the customer catalog. Changing them changes nothing customers see.",
    fields: [name(), { key: "brand", label: "Brand", kind: "text", required: true }, { key: "category", label: "Category", kind: "select", options: CATEGORIES, required: true }, status(["Draft", "Needs review", "Published"])],
  },
  brands: {
    id: "brands", title: "Brands", singular: "brand", editors: ["owner", "catalog"], canCreate: true, filter: "status",
    summary: "Fictional brands for the admin demo.", fields: [name(), status(["Active", "Paused"])],
  },
  categories: {
    id: "categories", title: "Categories", singular: "category", editors: ["owner", "catalog"], canCreate: true,
    summary: "Product categories for the admin demo.", fields: [name(), { key: "description", label: "Description", kind: "textarea" }],
  },
  ingredients: {
    id: "ingredients", title: "Ingredients", singular: "ingredient", editors: ["owner", "catalog"], canCreate: true,
    summary: "Fictional ingredient records with example roles. Not safety information.",
    fields: [name(), { key: "role", label: "Example role", kind: "text" }],
  },
  imports: {
    id: "imports", title: "Import review", singular: "import row", editors: ["owner", "catalog"], canCreate: false, filter: "status",
    summary: "Rows from a fictional supplier file waiting for review. Approving a row imports nothing.",
    fields: [{ key: "product", label: "Product", kind: "text", required: true }, { key: "source", label: "Source file", kind: "text", required: true }, { key: "issue", label: "Issue", kind: "text" }, status(["Pending", "Approved", "Rejected"])],
  },
  customers: {
    id: "customers", title: "Customers", singular: "customer", editors: ["owner"], canCreate: true, filter: "status",
    summary: "Fictional customer records. They aren’t real people or accounts.", createNote: "No account is created and no email is sent.",
    fields: [name(false), email, { key: "plan", label: "Plan", kind: "select", options: ["Free", "Premium (preview)"], required: true }, status(["Active", "Suspended"])],
  },
  content: {
    id: "content", title: "Content", singular: "content item", editors: ["owner", "content"], canCreate: true, filter: "status",
    summary: "Fictional editorial items. Nothing is published to the customer app.",
    fields: [{ key: "title", label: "Title", kind: "text", required: true, unique: true }, { key: "type", label: "Type", kind: "select", options: ["Article", "Guide", "Video note"], required: true }, status(["Draft", "In review", "Published"]), { key: "author", label: "Author", kind: "text" }],
  },
  plans: {
    id: "plans", title: "Membership plans", singular: "plan", editors: ["owner"], canCreate: true,
    summary: "Plan records for the demo. Prices and entitlements stay TBD, and no plan can be bought.",
    fields: [name(), { key: "price", label: "Price", kind: "text", required: true }, status(["Active", "Draft"]), { key: "description", label: "Description", kind: "textarea" }],
  },
  team: {
    id: "team", title: "Team", singular: "team member", editors: ["owner"], canCreate: true, filter: "role",
    summary: "Fictional staff and their preview roles. Roles here aren’t enforced anywhere.", createNote: "Preview only: no invitation is sent.",
    fields: [name(false), email, { key: "role", label: "Role", kind: "select", options: ROLES.map((r) => r.label), required: true }, status(["Invited", "Active"])],
  },
};

const rows = (id: RecordModuleId, keys: string[], data: string[][]): AdminRecord[] =>
  data.map((values, i) => ({ id: `${id}-seed-${i + 1}`, values: Object.fromEntries(keys.map((k, j) => [k, values[j]])) }));

// Fixed seeds and timestamps, so the server render and the browser agree.
export function initialAdminState(): AdminState {
  return {
    role: "owner",
    records: {
      products: rows("products", ["name", "brand", "category", "status"], [["Petal Mist Toner", "Fern & Field", "Toner", "Published"], ["Harbor Night Cream", "Harbor Skin", "Moisturizer", "Needs review"], ["Nova Clear Gel", "Nova Lab", "Cleanser", "Draft"], ["Fern Daily Lotion", "Fern & Field", "Moisturizer", "Published"]]),
      brands: rows("brands", ["name", "status"], [["Fern & Field", "Active"], ["Harbor Skin", "Active"], ["Nova Lab", "Paused"]]),
      categories: rows("categories", ["name", "description"], CATEGORIES.map((c) => [c, `Example ${c.toLowerCase()} products.`])),
      ingredients: rows("ingredients", ["name", "role"], [["Aloe Leaf Juice", "Plant extract"], ["Allantoin", "Conditioning agent"], ["Rice Starch", "Absorbent"], ["Jojoba Oil", "Emollient"]]),
      imports: rows("imports", ["product", "source", "issue", "status"], [["Petal Mist Toner", "supplier-sheet-03.csv", "Ingredient list missing", "Pending"], ["Harbor Night Cream", "supplier-sheet-03.csv", "Name already in catalog", "Pending"], ["Nova Clear Gel", "supplier-sheet-02.csv", "Price missing", "Rejected"], ["Fern Daily Lotion", "supplier-sheet-02.csv", "None", "Approved"]]),
      customers: rows("customers", ["name", "email", "plan", "status"], [["Rowan Example", "rowan@example.com", "Free", "Active"], ["Mika Sample", "mika@example.com", "Premium (preview)", "Active"], ["Jordan Demo", "jordan@example.com", "Free", "Suspended"], ["Ari Placeholder", "ari@example.com", "Free", "Active"]]),
      content: rows("content", ["title", "type", "status", "author"], [["Reading a partial ingredient list", "Guide", "Published", "Editorial demo"], ["Building a two-step routine", "Article", "Draft", "Editorial demo"], ["What a fictional example means here", "Article", "In review", "Editorial demo"], ["Clay masks, explained", "Video note", "Draft", "Editorial demo"]]),
      plans: rows("plans", ["name", "price", "status", "description"], [["Free", "Free", "Active", "The essentials for exploring the example catalog."], ["Premium", "TBD", "Draft", "Preview only. Terms and features are still being decided."]]),
      team: rows("team", ["name", "email", "role", "status"], [["Quinn Admin", "quinn@example.com", "Owner", "Active"], ["Lee Catalog", "lee@example.com", "Catalog manager", "Active"], ["Sky Content", "sky@example.com", "Content manager", "Invited"]]),
    },
    settings: { siteName: "GlowNomi (admin demo)", supportEmail: "support@example.com", announcement: "", maintenance: "Off" },
    activity: [
      { id: "activity-2", at: "2026-11-18T09:30:00.000Z", who: "Owner", area: "Import review", text: "Rejected import row “Nova Clear Gel”" },
      { id: "activity-1", at: "2026-11-18T09:00:00.000Z", who: "Owner", area: "Overview", text: "Loaded the fictional demo data" },
    ],
    nextId: 1,
  };
}

export const canEdit = (role: Role, editors: readonly Role[]): boolean => editors.includes(role);

// Times are shown in UTC from the ISO string, so they read the same on the server and in every browser.
export const formatTime = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

export function log(state: AdminState, area: string, text: string, at: string): AdminState {
  const entry = { id: `activity-${state.activity.length + 1}`, at, who: roleLabel(state.role), area, text };
  return { ...state, activity: [entry, ...state.activity] };
}

export function recordErrors(spec: RecordModule, values: Record<string, string>, existing: readonly AdminRecord[], editingId?: string): Errors {
  const errors: Errors = {};
  for (const field of spec.fields) {
    const value = (values[field.key] ?? "").trim();
    const label = field.label.toLowerCase();
    if (field.required && !value) errors[field.key] = field.kind === "select" ? `Choose ${label}.` : `Enter ${label}.`;
    else if (field.kind === "email" && value && !isEmail(value)) errors[field.key] = EMAIL_ERROR;
    else if (field.options && value && !field.options.includes(value)) errors[field.key] = "Choose one of the listed options.";
    else if (field.unique && existing.some((r) => r.id !== editingId && r.values[field.key]?.trim().toLowerCase() === value.toLowerCase())) {
      errors[field.key] = `Another ${spec.singular} already uses this ${label}.`;
    }
  }
  return errors;
}

// Adds or edits one record and logs it. The role preview is checked here too, so the rules hold outside the UI.
export function saveRecord(state: AdminState, moduleId: RecordModuleId, values: Record<string, string>, editingId: string | undefined, at: string): { state: AdminState; errors: Errors } {
  const spec = RECORD_MODULES[moduleId];
  if (!canEdit(state.role, spec.editors)) return { state, errors: { form: `The ${roleLabel(state.role)} preview role can’t change ${spec.title.toLowerCase()}.` } };
  const list = state.records[moduleId];
  const errors = recordErrors(spec, values, list, editingId);
  if (Object.keys(errors).length > 0) return { state, errors };
  const clean = Object.fromEntries(spec.fields.map((f) => [f.key, (values[f.key] ?? "").trim()]));
  const id = editingId ?? `${moduleId}-${state.nextId}`;
  const records = editingId ? list.map((r) => (r.id === editingId ? { id, values: clean } : r)) : [...list, { id, values: clean }];
  const next = { ...state, records: { ...state.records, [moduleId]: records }, nextId: state.nextId + (editingId ? 0 : 1) };
  const text = `${editingId ? "Edited" : "Added"} ${spec.singular} “${clean[spec.fields[0].key]}”`;
  return { state: log(next, spec.title, text, at), errors: {} };
}

export function filterRecords(spec: RecordModule, records: readonly AdminRecord[], query: string, filterValue: string): AdminRecord[] {
  const q = query.trim().toLowerCase();
  return records.filter(
    (r) =>
      (!filterValue || !spec.filter || r.values[spec.filter] === filterValue) &&
      (!q || spec.fields.some((f) => r.values[f.key]?.toLowerCase().includes(q))),
  );
}

export const SETTINGS_EDITORS: readonly Role[] = ["owner"];

export function settingsErrors(settings: Settings): Errors {
  return {
    ...(settings.siteName.trim() ? {} : { siteName: "Enter a site name." }),
    ...(isEmail(settings.supportEmail) ? {} : { supportEmail: EMAIL_ERROR }),
    ...(settings.announcement.length <= 140 ? {} : { announcement: "Keep the announcement to 140 characters." }),
    ...(["Off", "On"].includes(settings.maintenance) ? {} : { maintenance: "Choose on or off." }),
  };
}

export function saveSettings(state: AdminState, settings: Settings, at: string): { state: AdminState; errors: Errors } {
  if (!canEdit(state.role, SETTINGS_EDITORS)) return { state, errors: { form: `The ${roleLabel(state.role)} preview role can’t change settings.` } };
  const errors = settingsErrors(settings);
  if (Object.keys(errors).length > 0) return { state, errors };
  const clean = { ...settings, siteName: settings.siteName.trim(), supportEmail: settings.supportEmail.trim(), announcement: settings.announcement.trim() };
  return { state: log({ ...state, settings: clean }, "Settings", "Updated platform settings", at), errors: {} };
}

export const switchRole = (state: AdminState, role: Role, at: string): AdminState =>
  log({ ...state, role }, "Team", `Switched the role preview to ${roleLabel(role)}`, at);

export type AdminSectionId = "catalog" | "customers" | "content" | "memberships" | "team" | "integrations" | "settings" | "activity";
export const ADMIN_SECTIONS: readonly { id: AdminSectionId; label: string }[] = [
  { id: "catalog", label: "Catalog" },
  { id: "customers", label: "Customers" },
  { id: "content", label: "Content" },
  { id: "memberships", label: "Memberships" },
  { id: "team", label: "Team" },
  { id: "integrations", label: "Integrations" },
  { id: "settings", label: "Settings" },
  { id: "activity", label: "Activity" },
];

export const INTEGRATIONS: readonly { id: string; name: string; purpose: string }[] = [
  { id: "retail-feed", name: "Retailer product feed", purpose: "Product data from stores" },
  { id: "affiliates", name: "Affiliate links", purpose: "Links to retailers" },
  { id: "payments", name: "Payments", purpose: "Premium checkout" },
  { id: "email", name: "Email delivery", purpose: "Account and reminder emails" },
  { id: "video", name: "Video discovery", purpose: "Related videos" },
  { id: "ai-search", name: "AI search", purpose: "Smarter Finder answers" },
];
