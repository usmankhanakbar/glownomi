// Re-exports frontend/src/data/fixtures/catalog.ts to backend/catalog/fixtures/catalog.json (Node 22.6+):
//   node --experimental-strip-types backend/scripts/export_catalog.mts
// then: python manage.py seed_catalog
import { writeFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const c = await import(new URL("frontend/src/data/fixtures/catalog.ts", root).href);
const out = { brands: c.brands, categories: c.categories, concerns: c.concerns, ingredients: c.ingredients,
  products: c.products, curatedComparisons: c.curatedComparisons };
writeFileSync(new URL("backend/catalog/fixtures/catalog.json", root), JSON.stringify(out, null, 2) + "\n");
console.log(`Exported ${out.products.length} products.`);
