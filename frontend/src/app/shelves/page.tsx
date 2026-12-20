import type { Metadata } from "next";
import { productRepository } from "@/data/repositories/products";
import { ShelvesOverview } from "@/features/shelves/ShelvesOverview";
import styles from "@/features/shelves/Shelves.module.css";

export const metadata: Metadata = { title: "Shelves" };

// Shelves live in this browser's storage, so they're read on the client; the catalog supplies the tile art.
export default async function ShelvesPage() {
  const catalog = await productRepository.listDetails();
  return (
    <div className={styles.page}>
      <ShelvesOverview catalog={catalog} />
    </div>
  );
}
