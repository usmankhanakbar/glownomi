# Mock data and contracts

## Rule
One deliberately fictional product dataset is the only source for all product UIs; populate sufficiently diverse records (at least 8–12 across cleanser, moisturizer, serum, SPF, mask, varied skin types/concerns, and an example with missing fields). Do not misrepresent a partial list as a complete ingredient list. All claims, prices, reviews, matches and sourcing are fictional. Product images may use labelled neutral illustrations unless rights-approved. No external API or real people.

## Types (conceptual; implement and validate with schema library if chosen)
```
Product { id: string; slug: string; brandId: string; name: string;
 categoryId: string; summary: string; image: MockImage | null;
 additionalImages?: MockImage[];   // more gallery views; only when image is set; each view different
 // MockImage { kind: 'illustration'; shape: 'jar'|'tube'|'bottle'|'pump'; tone: string; view?: 'front'|'back'|'texture' } (no view = front)
 // image null = no image; image without additionalImages = one image, no gallery
 ingredients: { ids: string[]; completeness: 'partial'|'unknown' };
 skinTypes: SkinType[]; concerns: ConcernId[]; price: { amount: number; currency: 'USD'; isMock: true } | null;
 rating: { value: number; count: number; isMock: true } | null;
 mockBenefits: string[]; mockConcerns: string[]; tags: string[] }
Ingredient { id: string; name: string; mockRole?: string; mockDescription?: string }
Shelf { id: string; name: string; description: string; kind: 'default'|'custom'; items: ShelfItem[] }
ShelfItem { productId: string; status: 'unopened'|'in-use'|'empty'; addedAt: ISODateTime }
Routine { id: string; name: string; description: string; isMain: boolean; steps: RoutineStep[] }
RoutineStep { id: string; productId: string; period: 'AM'|'PM'; order: number;
 frequency: 'daily'|'alternate-days'|'specific-days'|'as-needed'|'custom'; days: Weekday[];
 customLabel?: string; createdAt: ISODateTime; notes: string; paused: boolean; pairId?: string }
Checkin { routineId: string; stepId: string; localDate: 'YYYY-MM-DD'; completed: boolean }
Comparison { firstId: string; secondId: string; viewedAt: ISODateTime }
BeautyProfile { skinType?: string; concerns: string[]; avoid: string[]; interests: string[] }
```
Product identity is a stable ID/slug, not display name; deleting a fixture must render a useful unavailable-product fallback, not crash. Every persisted object has validated `version` and serialization boundary. Pair IDs relate AM/PM copies but edits apply to one period unless explicitly chosen for both. Routines have exactly one main while at least one exists; deleting main promotes deterministically. Recent comparisons dedupe `A/B` and `B/A` while keeping display order of the most recent.

## Provider contract examples
```
ProductRepository.list(filters, sort) -> Promise<{items: Product[]; total: number}>
ProductRepository.getBySlug(slug) -> Promise<Product | null>
ProductRepository.getByIds(ids) -> Promise<Product[]>
ComparisonRepository.get(a, b) -> Promise<ComparisonView | NotFound>
ShelfRepository.list/create/update/move/remove -> Promise<Result<...>>
RoutineRepository.list/create/update/addStep/removeStep/setMain -> Promise<Result<...>>
CheckinRepository.listByDate/toggle -> Promise<Result<...>>
```
Local state mutation must be observable across features and tabs where practical (storage event), with disabled-storage/quota error states. Define explicit validation, referential integrity, deterministic fixtures and edge-case fixtures. Repository APIs are frontend abstractions, **not** a claim of actual backend API shape. No fake 'real-time' results.

## Finder behavior
Tokenized, case-insensitive search on supported fixture fields; avoid promising intelligent/semantic results. All active supported filters combine consistently. Show unsupported/unknown states; do not discard results solely for unsupported tags. Filters for retailer, availability, recommendations and safety are preview-only unless real mock behavior is implemented and labeled.
