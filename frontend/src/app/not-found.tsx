import Link from "next/link";
import { PagePlaceholder } from "@/components/layout/PagePlaceholder";

export default function NotFound() {
  return (
    <PagePlaceholder eyebrow="Error 404" title="Page not found">
      <p>This page doesn’t exist in the GlowNomi prototype. The link may be mistyped, or the page may have moved.</p>
      <p>
        <Link href="/">Go to the homepage</Link>
      </p>
    </PagePlaceholder>
  );
}
