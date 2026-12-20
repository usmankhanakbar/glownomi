import Link from "next/link";
import { PagePlaceholder } from "@/components/layout/PagePlaceholder";

export default function ProductNotFound() {
  return (
    <PagePlaceholder eyebrow="Product not found" title="We couldn’t find that product">
      <p>It isn’t in the example catalog. The link may be mistyped, or the product may have been removed.</p>
      <p>
        <Link href="/">Search the Finder</Link>
      </p>
    </PagePlaceholder>
  );
}
