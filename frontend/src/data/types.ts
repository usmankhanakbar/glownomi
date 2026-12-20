// Catalog types from docs/04-MOCK-DATA-CONTRACTS.md. Every value that uses them in this phase is fictional.

export type SkinType = "dry" | "oily" | "combination" | "normal" | "sensitive";

export type ConcernId = "dryness" | "oiliness" | "acne-breakouts" | "sensitivity" | "dark-spots" | "dullness";

export type MockImage = {
  kind: "illustration";
  shape: "jar" | "tube" | "bottle" | "pump";
  tone: string;
  view?: "front" | "back" | "texture"; // omitted means "front"
};

export type Brand = { id: string; name: string };

export type Category = { id: string; name: string };

export type Concern = { id: ConcernId; label: string };

export type Ingredient = { id: string; name: string; mockRole?: string };

// A partial list always names at least one ingredient; an unknown list names none.
export type IngredientList =
  | { completeness: "partial"; ids: readonly [string, ...string[]] }
  | { completeness: "unknown"; ids: readonly [] };

// A real product photo (imported products). `tone` is the background behind it, as for illustrations.
export type PhotoImage = {
  kind: "photo";
  url: string;
  tone: string;
  view?: "front" | "back" | "texture";
};

export type ProductImageData = MockImage | PhotoImage;

export type Product = {
  id: string;
  slug: string;
  brandId: string;
  name: string;
  categoryId: string;
  summary: string;
  image: ProductImageData | null;
  additionalImages?: readonly ProductImageData[]; // further gallery views, only for a product with an image
  ingredients: IngredientList;
  skinTypes: readonly SkinType[];
  concerns: readonly ConcernId[];
  price: { amount: number; currency: "USD"; isMock: true } | null;
  rating: { value: number; count: number; isMock: true } | null;
  mockBenefits: readonly string[];
  mockConcerns: readonly string[];
  tags: readonly string[];
  isExample?: false; // present (false) only on real, imported products; fixtures are examples
  source?: { name: string; url: string }; // where a real product's data and photo came from (credited in the app)
};

// An example pair of catalog products chosen for this prototype, shown as a curated comparison.
export type CuratedComparison = { firstId: string; secondId: string; title: string };
