import type { Metadata } from "next";
import { checkComparison } from "@/data/comparisons";
import { productRepository } from "@/data/repositories/products";
import { ComparisonCollections } from "@/features/compare/ComparisonCollections";
import { ComparisonRecovery, ComparisonResult } from "@/features/compare/ComparisonResult";
import landing from "@/features/compare/CompareLanding.module.css";
import result from "@/features/compare/CompareResult.module.css";

type Props = { params: Promise<{ first: string; second: string }> };

async function load(params: Props["params"]) {
  const [{ first, second }, catalog] = await Promise.all([params, productRepository.listDetails()]);
  return { first, second, catalog, view: checkComparison(catalog, first, second) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { view } = await load(params);
  return view.state === "ok"
    ? { title: `${view.first.product.name} vs ${view.second.product.name}` }
    : { title: "Comparison not available", robots: { index: false } };
}

export default async function ComparisonPage({ params }: Props) {
  const { first, second, catalog, view } = await load(params);
  // Keyed by the pair, so opening another comparison starts on At a glance with nothing left open.
  return (
    <div key={`${first}/${second}`} className={landing.page}>
      <div className={result.wrap}>
        {view.state === "ok" ? (
          <ComparisonResult first={view.first} second={view.second} catalog={catalog} />
        ) : (
          <ComparisonRecovery view={view} />
        )}
      </div>
      {/* Only a valid comparison is passed on to be recorded as recent. */}
      <ComparisonCollections catalog={catalog} viewing={view.state === "ok" ? { firstId: first, secondId: second } : undefined} />
    </div>
  );
}
