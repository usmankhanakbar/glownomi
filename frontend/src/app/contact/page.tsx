import type { Metadata } from "next";
import { ContactForm } from "@/features/contact/ContactForm";
import styles from "@/components/layout/Page.module.css";
import { SubHero } from "@/components/layout/SubHero";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <>
      {/* The prototype's banner copy; its length sets the banner height, and so the photo's crop. */}
      <SubHero
        banner="contact"
        eyebrow="We would love to hear from you"
        title="Let’s connect."
        lede="Questions, ideas, or feedback? We would love to hear what is on your mind."
      />
      <div className={styles.page}>
        <p className={styles.notice}>
          <strong>Preview only.</strong> This prototype can check your message, but it can’t send it: nothing is sent,
          saved or shared.
        </p>
        <ContactForm />
      </div>
    </>
  );
}
