import Link from "next/link";
import { productRepository } from "@/data/repositories/products";
import { Finder } from "@/features/finder/Finder";
import { HeroCarousel } from "@/features/home/HeroCarousel";
import styles from "./page.module.css";

// The prototype's "One search. More clarity." grid. Videos and natural care ideas aren't connected, so they say so.
const BENEFITS = [
  { number: "01", title: "Question analysis", text: "Start with guidance tailored to your question." },
  { number: "02", title: "Ingredients & reviews", text: "Understand formulas and what people say." },
  { number: "03", title: "Relevant products", text: "Explore options for your preferred platform." },
  { number: "04", title: "Relevant videos", text: "Explore educational content and summaries.", later: true },
  { number: "05", title: "Natural care ideas", text: "Explore care ideas and helpful context.", later: true },
] as const;

export default async function HomePage() {
  const [catalog, concerns] = await Promise.all([productRepository.listDetails(), productRepository.listConcerns()]);

  return (
    <>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>
            <span aria-hidden="true">✳</span> Your intelligent beauty finder
          </p>
          <h1>
            Beauty feels better
            <br />
            when you <em>know more.</em>
          </h1>
          <p className={styles.lede}>One question brings your beauty search together, so you can choose with confidence.</p>
          <a className={styles.heroLink} href="#finder">
            Let’s find your answer <span aria-hidden="true">↘</span>
          </a>
          <p className={styles.caption}>Discover. Personalize. Glow your way.</p>
        </div>
        <div className={styles.imagePane}>
          <HeroCarousel />
        </div>
      </section>

      <Finder catalog={catalog} concerns={concerns} />

      <section className={styles.discover} aria-labelledby="discover-heading">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Your discovery, simplified</p>
            <h2 id="discover-heading">
              One search. <em>More clarity.</em>
            </h2>
          </div>
          <p>All the pieces you need to explore your options—thoughtfully brought together.</p>
        </div>
        <ul className={styles.benefits}>
          {BENEFITS.map((benefit) => (
            <li key={benefit.number}>
              <span>
                {benefit.number} /{"later" in benefit ? " Coming later" : ""}
              </span>
              <h3>{benefit.title}</h3>
              <p>{benefit.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.feature} aria-labelledby="feature-heading">
        <div className={styles.featureImage} style={{ backgroundImage: 'url("/images/beauty-editorial.webp")' }} />
        <div className={styles.featureCopy}>
          <p className={styles.eyebrow}>A thoughtful way to beauty</p>
          <h2 id="feature-heading">
            A little more knowing.
            <br />
            <em>A lot less guessing.</em>
          </h2>
          <p>
            From understanding ingredients to building a routine, explore the tools that help you make sense of your
            choices.
          </p>
          <Link className={styles.outline} href="/tools">
            Explore skin tools ↗
          </Link>
        </div>
      </section>
    </>
  );
}
