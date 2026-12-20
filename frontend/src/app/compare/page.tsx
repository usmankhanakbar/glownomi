import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { productRepository } from "@/data/repositories/products";
import { ComparePicker } from "@/features/compare/ComparePicker";
import { ComparisonCollections } from "@/features/compare/ComparisonCollections";
import styles from "@/features/compare/CompareLanding.module.css";

export const metadata: Metadata = { title: "Compare Products" };

const TOOLKIT = [
  { href: "/tools/ingredients", icon: "◌", title: "Ingredient checker", text: "Explore what’s in a formula" },
  { href: "/routine", icon: "☼", title: "My Routine", text: "Make a little space for yourself" },
  { href: "/shelves", icon: "♡", title: "Shelves", text: "Keep your beauty finds together" },
  { href: "/tools/alternatives", icon: "⇄", title: "Find alternatives", text: "Discover more to consider" },
] as const;

// Laid out like the prototype's comparison landing (compare-landing.js): intro, toolkit card, then the collections.
export default async function ComparePage() {
  await connection(); // the picker starts from the choices in the URL, so each request renders them into the first HTML
  const catalog = await productRepository.listDetails();
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>A closer look, side by side</p>
            <h1>
              Make room for
              <br />
              <em>better choices.</em>
            </h1>
            <p className={styles.lead}>
              Two products. One clearer picture. Explore the details that matter to you, together.
            </p>
            <ul className={styles.features}>
              <li>
                <span aria-hidden="true">✳</span>
                <p>
                  <b>See what’s inside.</b> Explore ingredients side by side and spot what they share.
                </p>
              </li>
              <li>
                <span aria-hidden="true">◌</span>
                <p>
                  <b>Explore the details.</b> Compare example benefits, concerns and product information in one place.
                </p>
              </li>
              <li>
                <span aria-hidden="true">♡</span>
                <p>
                  <b>Choose with confidence.</b> Keep your preferences in mind as you find your next favorite.
                </p>
              </li>
            </ul>
            <ComparePicker catalog={catalog} />
            <p className={styles.caption}>This preview uses fictional products and information.</p>
          </div>
          <aside className={styles.aside} aria-labelledby="toolkit-title">
            <span className={styles.asideMark} aria-hidden="true">
              ✳
            </span>
            <p className={styles.eyebrow}>Your beauty toolkit</p>
            <h2 id="toolkit-title">
              A little more
              <br />
              <em>knowing.</em>
            </h2>
            <p className={styles.asideText}>Helpful tools for all the questions that come up along the way.</p>
            <ul>
              {TOOLKIT.map((tool) => (
                <li key={tool.href}>
                  <Link href={tool.href}>
                    <span aria-hidden="true">{tool.icon}</span>
                    <span>
                      <strong>{tool.title}</strong>
                      <small>{tool.text}</small>
                    </span>
                    <span aria-hidden="true">↗</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
      <ComparisonCollections catalog={catalog} />
    </div>
  );
}
