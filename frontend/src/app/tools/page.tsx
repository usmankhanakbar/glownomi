import type { Metadata } from "next";
import Link from "next/link";
import { TOOLS } from "@/data/tools";
import styles from "@/components/layout/Page.module.css";
import { SubHero } from "@/components/layout/SubHero";

export const metadata: Metadata = { title: "Skin tools" };

export default function ToolsPage() {
  return (
    <>
      {/* The prototype's banner copy; its length sets the banner height, and so the photo's crop. */}
      <SubHero
        banner="skin-tools"
        eyebrow="Your skincare toolkit"
        title="Less guessing, more knowing."
        lede="Helpful tools for the questions that come up along the way."
      />
      <div className={styles.page}>
        <ul className={styles.cards}>
          {TOOLS.map((tool) => (
            <li key={tool.id} className={styles.panel}>
              <h2 className={styles.panelTitle}>
                <Link href={`/tools/${tool.id}`}>{tool.title}</Link>
              </h2>
              <p>{tool.summary}</p>
            </li>
          ))}
        </ul>
        <section className={styles.panel} aria-labelledby="tools-more-title">
          <h2 id="tools-more-title" className={styles.panelTitle}>
            More ways to explore
          </h2>
          <ul className={styles.list}>
            <li>
              <Link href="/">Finder</Link>
            </li>
            <li>
              <Link href="/compare">Compare Products</Link>
            </li>
            <li>
              <Link href="/routine">My Routine</Link>
            </li>
          </ul>
        </section>
        <p className={styles.small}>Educational information, not medical advice. The tools use fictional example data only.</p>
      </div>
    </>
  );
}
