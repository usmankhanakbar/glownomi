import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/layout/Page.module.css";
import { SubHero } from "@/components/layout/SubHero";

export const metadata: Metadata = { title: "About GlowNomi" };

export default function AboutPage() {
  return (
    <>
      {/* The prototype's banner copy; its length sets the banner height, and so the photo's crop. */}
      <SubHero
        banner="about"
        eyebrow="Our story"
        title="Beauty discovery, made clearer."
        lede="A thoughtful space to explore beauty and make choices with confidence."
      />
      <div className={styles.page}>
        <section className={styles.panel} aria-labelledby="about-what-title">
          <h2 id="about-what-title" className={styles.panelTitle}>
            What GlowNomi is
          </h2>
          <p>
            GlowNomi is an inclusive beauty discovery experience for people of every gender and age. The idea is simple:
            one question should help you explore products, ingredients, reviews, videos and natural care ideas together,
            without the guesswork.
          </p>
          <p>It’s educational. GlowNomi doesn’t give medical advice or diagnose skin conditions.</p>
        </section>

        <section className={styles.panel} aria-labelledby="about-prototype-title">
          <h2 id="about-prototype-title" className={styles.panelTitle}>
            About this prototype
          </h2>
          <ul className={styles.list}>
            <li>Every product, brand, price, rating and ingredient list here is a fictional example.</li>
            <li>Shelves, routines, comparisons and preferences are kept in this browser only, never on a server.</li>
            <li>There are no real accounts, payments or messages, and nothing is sold.</li>
            <li>Tool results are illustrative. They aren’t recommendations, and they say nothing about your own skin.</li>
          </ul>
        </section>

        <section className={styles.panel} aria-labelledby="about-later-title">
          <h2 id="about-later-title" className={styles.panelTitle}>
            Planned, not built yet
          </h2>
          <p>
            Smarter search, real reviews and videos, retailer links and reminders are ideas for later versions. They aren’t
            connected here, and their availability is still to be decided.
          </p>
        </section>

        <p className={styles.row}>
          <Link href="/">Start with the Finder</Link>
          <Link href="/tools">Explore the skin tools</Link>
          <Link href="/contact">Contact us</Link>
        </p>
      </div>
    </>
  );
}
