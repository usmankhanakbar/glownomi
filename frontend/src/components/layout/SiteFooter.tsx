import Link from "next/link";
import { API_ENABLED } from "@/lib/api/config";
import { FooterInfo } from "./FooterInfo";
import { Logo } from "./Logo";
import styles from "./SiteFooter.module.css";

const columns = [
  {
    title: "Explore",
    links: [
      { href: "/#finder", label: "Beauty Finder" },
      { href: "/#results", label: "Your search results" },
      { href: "/tools", label: "Skin tools" },
      { href: "/routine", label: "My routine" },
      { href: "/shelves", label: "Shelves" },
    ],
  },
  {
    title: "Tools",
    links: [
      { href: "/tools/ingredients", label: "Ingredient checker" },
      { href: "/compare", label: "Compare products" },
      { href: "/tools/alternatives", label: "Find alternatives" },
      { href: "/tools/flags", label: "Ingredient flags" },
    ],
  },
  {
    title: "GlowNomi",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact us" },
      { href: "/contact", label: "Support" },
      { href: "/account", label: "My account" },
      { href: "/premium", label: "Premium" },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.brand}>
        <div className={styles.logo}>
          <Logo className={styles.logoImage} />
        </div>
        <p>Beauty questions, made a little clearer.</p>
        <small>Discover. Personalize. Glow your way.</small>
      </div>
      {columns.map((column) => (
        <nav key={column.title} aria-label={`Footer: ${column.title}`} className={styles.column}>
          <h2>{column.title}</h2>
          {column.links.map((link) => (
            <Link key={link.label} href={link.href}>
              {link.label}
            </Link>
          ))}
          {column.title === "GlowNomi" ? (
            <>
              <FooterInfo
                title="Privacy"
                text="Shelves, routines and profile details in this prototype are stored only in this browser."
              />
              <FooterInfo
                title="Affiliate disclosure"
                text="Future retailer links may include affiliate links. There are no live retailer links in this prototype."
              />
            </>
          ) : null}
        </nav>
      ))}
      <p className={styles.bottom}>
        © 2026 GlowNomi ·{" "}
        {API_ENABLED ? "Real product data from Open Beauty Facts (ODbL), alongside fictional examples" : "Concept prototype with fictional examples"}{" "}
        <span>Educational information, not medical advice.</span>
      </p>
    </footer>
  );
}
