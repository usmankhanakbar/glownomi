// Premium preview content. Prices, limits and disputed entitlements stay TBD until the owner decides them (docs/01),
// and nothing is gated: every built feature stays open to everyone in this prototype.

export const TBD = "Preview · final availability TBD";
export const COMING_LATER = "Coming later · availability TBD";
export const PRICE_TBD = "Price TBD";

export type Plan = { id: "free" | "premium"; name: string; price: string; summary: string };
export type Entitlement = { feature: string; free: string; premium: string };
export type Billing = { id: "monthly" | "yearly"; label: string; price: string };

export const PLANS: readonly Plan[] = [
  { id: "free", name: "Free", price: "Free", summary: "The essentials for exploring the example catalog." },
  { id: "premium", name: "Premium", price: PRICE_TBD, summary: "More ways to personalize, once they’re built and their terms are set." },
];

export const ENTITLEMENTS: readonly Entitlement[] = [
  { feature: "Finder search of the example catalog", free: "Included · limits TBD", premium: "Included · limits TBD" },
  { feature: "Product details and ingredient notes", free: "Included", premium: "Included" },
  { feature: "Shelves", free: "Included", premium: "Included" },
  { feature: "My Routine: builder, Today and Progress", free: "Included", premium: "Included" },
  { feature: "Compare Products", free: "Included", premium: "Included" },
  { feature: "Routine image export", free: "Included", premium: "Included" },
  { feature: "Reminder Lab", free: TBD, premium: TBD },
  { feature: "Longer ingredient explanations", free: TBD, premium: TBD },
  { feature: "Face or skin photo analysis", free: COMING_LATER, premium: COMING_LATER },
  { feature: "Video summaries", free: COMING_LATER, premium: COMING_LATER },
  { feature: "Natural-remedy routine ideas", free: COMING_LATER, premium: COMING_LATER },
  { feature: "Digital routine handbooks", free: COMING_LATER, premium: COMING_LATER },
];

export const BILLING: readonly Billing[] = [
  { id: "monthly", label: "Monthly", price: PRICE_TBD },
  { id: "yearly", label: "Yearly", price: PRICE_TBD },
];
