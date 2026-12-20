import Link from "next/link";
import { Logo } from "./Logo";
import { accountLinks, toolsLinks } from "./nav-links";
import { NavMenu } from "./NavMenu";
import styles from "./SiteHeader.module.css";

const [signIn, signUp, myAccount, premium] = accountLinks;

export function SiteHeader({ liveCategoryIds = null }: { liveCategoryIds?: readonly string[] | null }) {
  return (
    <>
      <a href="#main" className={styles.skipLink}>
        Skip to main content
      </a>
      <p className={styles.announcement}>
        Beauty discovery, made personal <span aria-hidden="true">✳</span> Your questions, all in one place
      </p>
      <header className={styles.header}>
        <Link href="/" aria-label="GlowNomi home" className={styles.logoLink}>
          <Logo className={styles.logo} />
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          <NavMenu label="Explore" variant="explore" liveCategoryIds={liveCategoryIds} />
          <Link href="/#results">Discover</Link>
          <NavMenu label="Tools" links={toolsLinks} variant="tools" />
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className={styles.account}>
          <Link href={signIn.href}>{signIn.label}</Link>
          <Link href={signUp.href} className={styles.signup}>
            {signUp.label}
          </Link>
          <Link href={myAccount.href} className={styles.profile}>
            {myAccount.label}
          </Link>
          <Link href={premium.href} className={styles.premium} aria-label={premium.label}>
            <span aria-hidden="true">♛</span> <span className={styles.premiumWord}>{premium.label}</span>
          </Link>
        </div>
      </header>
    </>
  );
}
