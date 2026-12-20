/* eslint-disable @next/next/no-img-element -- a fixed-size local logo; next/image adds nothing here */
import styles from "./Logo.module.css";

// The approved GlowNomi logo (1640×520, transparent PNG), sized by the header and footer.
export function Logo({ className }: { className?: string }) {
  return (
    <img
      src="/brand/glownomi-logo.png"
      alt="GlowNomi"
      width={1640}
      height={520}
      className={`${styles.image} ${className ?? ""}`}
    />
  );
}
