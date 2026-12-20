import type { ReactNode } from "react";
import styles from "./SubHero.module.css";

// The prototype's page banner (.subhero in style.css), with the image each page uses there:
// Skin tools and Contact show banner-skin-tools.webp, About shows beauty-campaign.webp.
const BANNERS = { "skin-tools": styles.skinTools, about: styles.about, contact: styles.contact } as const;

type SubHeroProps = {
  banner: keyof typeof BANNERS;
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  children?: ReactNode;
};

export function SubHero({ banner, eyebrow, title, lede, children }: SubHeroProps) {
  return (
    <header className={`${styles.subhero} ${BANNERS[banner]}`}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1>{title}</h1>
      {lede ? <p className={styles.lede}>{lede}</p> : null}
      {children}
    </header>
  );
}
