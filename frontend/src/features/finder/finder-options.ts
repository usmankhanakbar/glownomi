import type { SkinType } from "@/data/types";

export const MAX_QUERY_LENGTH = 200;

// The result tabs from the reference prototype. Only "products" and "analysis" are backed by data in this prototype.
export const RESULT_TABS = [
  { id: "analysis", label: "Question analysis" },
  { id: "products", label: "Relevant products" },
  { id: "videos", label: "Relevant videos" },
  { id: "remedies", label: "Natural care ideas" },
  { id: "reviews", label: "Review insights" },
] as const;

export type ResultTabId = (typeof RESULT_TABS)[number]["id"];

export const isResultTab = (id: unknown): id is ResultTabId => RESULT_TABS.some((tab) => tab.id === id);

export const SKIN_TYPES: readonly { id: SkinType; label: string }[] = [
  { id: "dry", label: "Dry" },
  { id: "oily", label: "Oily" },
  { id: "combination", label: "Combination" },
  { id: "normal", label: "Normal" },
  { id: "sensitive", label: "Sensitive" },
];

// Concerns people can pick that no example product is tagged with; they are shown as not affecting the results.
export const UNSUPPORTED_CONCERNS = ["Fine lines", "Redness", "Uneven texture"] as const;

// Optional context from the prototype. None of it changes matching, and none of it is ever stored.
export const CONTEXT_FIELDS = [
  {
    id: "bodyArea",
    label: "Where on your body?",
    name: "Body area",
    options: ["Face", "Scalp", "Hair", "Neck", "Body", "Hands", "Other"],
  },
  {
    id: "duration",
    label: "How long?",
    name: "How long",
    options: ["Less than a week", "1–4 weeks", "1–6 months", "More than 6 months", "Not sure"],
  },
  { id: "gender", label: "Gender", name: "Gender", options: ["Woman", "Man", "Non-binary", "Prefer not to say"] },
  {
    id: "ageRange",
    label: "Age range",
    name: "Age range",
    options: ["Under 18", "18–24", "25–34", "35–44", "45–54", "55–64", "65+"],
  },
] as const;

export type ContextValues = Partial<Record<(typeof CONTEXT_FIELDS)[number]["id"], string>>;
