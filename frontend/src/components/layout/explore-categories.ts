// The prototype's Explore taxonomy (app.js exploreData). Each item is also a catalog category: its id is
// exploreItemId(label), the same slug the backend's domain/taxonomy.py uses, and the product scraper fills those
// categories. An item links to its products once the catalog has some; before that, an item with a `query` searches
// the example catalog by words, and any other item is shown as a preview. Keep labels in step with taxonomy.py
// (a backend test compares them).
export type ExploreItem = { label: string; query?: string };
export type ExploreCategory = { name: string; description: string; groups: readonly { title: string; items: readonly ExploreItem[] }[] };

const preview = (...labels: string[]): ExploreItem[] => labels.map((label) => ({ label }));

export const EXPLORE_CATEGORIES: readonly ExploreCategory[] = [
  {
    name: "Skincare",
    description: "Cleansers, serums & more",
    groups: [
      {
        title: "Cleansers",
        items: [
          ...preview("Makeup Removers", "Cleansing Oils & Balms"),
          { label: "Face Cleansers", query: "cleanser" },
          ...preview("Exfoliators", "Toners"),
        ],
      },
      {
        title: "Masks",
        items: [{ label: "Wash Off Masks", query: "clay" }, ...preview("Sheet Masks"), { label: "Overnight Masks", query: "overnight" }],
      },
      {
        title: "Treatments",
        items: [
          ...preview("Ampoules", "Essences"),
          { label: "Serums", query: "serum" },
          ...preview("Facial Treatments", "Emulsions", "Spot Treatments", "Pimple Patches"),
        ],
      },
      {
        title: "Moisturizers",
        items: [
          ...preview("Oils", "Day Moisturizers"),
          { label: "General Moisturizers", query: "moisturizer" },
          ...preview("Night Moisturizers"),
        ],
      },
      { title: "Eye Care", items: preview("Eye Moisturizers", "Eye Masks") },
      {
        title: "Sun Care",
        items: [...preview("Body Sunscreens"), { label: "Sunscreens", query: "sunscreen" }, ...preview("Tanning", "After Sun Care")],
      },
      { title: "Lip Care", items: preview("Lip Masks", "Lip Moisturizers") },
      { title: "Other Skincare", items: preview("Prescription", "Tools") },
    ],
  },
  {
    name: "Makeup",
    description: "Face, eyes & lips",
    groups: [
      {
        title: "Face Makeup",
        items: preview(
          "Color Correctors",
          "BB, CC, Tinted Moisturizers",
          "Foundations",
          "Concealers",
          "Face Primers",
          "Setting Spray & Powders",
          "Highlighters",
          "Contours",
          "Blushes",
          "Bronzers",
          "Other Face Makeup",
        ),
      },
      {
        title: "Eye Makeup",
        items: preview(
          "Eyeshadows",
          "Mascaras",
          "Eyeliners",
          "Eye Primers",
          "Eyebrows",
          "Other Eye Makeup",
          "Lash & Brow Serums",
          "False Eyelashes",
        ),
      },
      {
        title: "Lip Makeup",
        items: preview("Lip Glosses", "Lip Plumpers", "Lip Stains", "Lip Oils", "Lip Liners", "Lipsticks", "Other Lip Makeup"),
      },
      { title: "Makeup Tools", items: preview("Makeup Applicators") },
    ],
  },
  {
    name: "Haircare",
    description: "Wash, treat & style",
    groups: [
      {
        title: "Shampoo & Conditioner",
        items: preview("Scalp Scrubs", "Dry Shampoos", "Shampoos", "Leave In Conditioners", "Conditioners", "Other Hair Cleansers"),
      },
      {
        title: "Hair Treatments",
        items: preview(
          "Hair Serums",
          "Scalp Treatments",
          "Detanglers",
          "Leave In Treatments",
          "Hair Masks",
          "Hair Oils",
          "Hair Loss Treatments",
          "Other Haircare",
        ),
      },
      {
        title: "Hair Styling",
        items: preview(
          "Styling Creams & Sprays",
          "Mousse & Foam",
          "Gel, Pomade & Wax",
          "Hair Sprays",
          "Heat Protectants",
          "Styling Tools",
          "Other Styling",
        ),
      },
    ],
  },
  {
    name: "Bath & Body",
    description: "Everyday care",
    groups: [
      { title: "Hand & Foot", items: preview("Hand Soaps", "Hand Cream", "Foot Cream", "Other Hand & Foot") },
      { title: "Bath & Shower", items: preview("Body Scrubs", "Body Washes") },
      { title: "Body Moisturizers", items: preview("Body Treatments", "Body Lotions", "Body Oils", "Body Serums") },
      { title: "Body Care", items: preview("Grooming Tools", "Bath Tools", "Grooming", "Deodorant", "Other Bath & Body") },
      { title: "Other Beauty", items: preview("Fragrances", "Nail Tools", "Nail Care") },
    ],
  },
];

/** The Finder link for a catalog search; the Finder reads `q` once when the homepage loads. */
export const finderSearchHref = (query: string) => `/?q=${encodeURIComponent(query)}#results`;

/** The Finder link that lists one product type (catalog category). */
export const categoryHref = (categoryId: string) => `/?category=${encodeURIComponent(categoryId)}#results`;

/** "BB, CC, Tinted Moisturizers" -> "bb-cc-tinted-moisturizers" (same rule as the backend's slugify). */
export const exploreItemId = (label: string) =>
  label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

/** Where an item links: its own products, the old word search, or nowhere (a preview). */
export function exploreHref(item: ExploreItem, live: ReadonlySet<string> | null): string | null {
  const id = exploreItemId(item.label);
  if (live?.has(id)) return categoryHref(id);
  return item.query ? finderSearchHref(item.query) : null;
}

export const hasCatalogItems = (items: readonly ExploreItem[], live: ReadonlySet<string> | null = null) =>
  items.some((item) => exploreHref(item, live) !== null);
