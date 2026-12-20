import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ADMIN_SECTIONS, type AdminSectionId } from "@/features/admin/admin-data";
import { AdminSection } from "@/features/admin/AdminPanels";
import styles from "@/components/layout/Page.module.css";

type Props = { params: Promise<{ section: string }> };

export const dynamicParams = false; // only the listed admin sections exist; any other path is a 404

export function generateStaticParams(): { section: AdminSectionId }[] {
  return ADMIN_SECTIONS.map((s) => ({ section: s.id }));
}

async function findSection(params: Props["params"]) {
  const { section } = await params;
  return ADMIN_SECTIONS.find((s) => s.id === section);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await findSection(params))?.label ?? "Not found" };
}

export default async function AdminSectionPage({ params }: Props) {
  const section = await findSection(params);
  if (!section) notFound();
  return (
    <>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Admin demo</p>
        <h1 className={styles.title}>{section.label}</h1>
      </header>
      <AdminSection id={section.id} />
    </>
  );
}
