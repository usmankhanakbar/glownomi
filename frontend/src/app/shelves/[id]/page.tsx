import type { Metadata } from "next";
import { productRepository } from "@/data/repositories/products";
import { ShelfDetail } from "@/features/shelves/ShelfDetail";
import styles from "@/features/shelves/Shelves.module.css";

export const metadata: Metadata = { title: "Shelf" };

// Shelves live in this browser's storage, so the shelf itself is read on the client.
export default async function ShelfPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, catalog] = await Promise.all([params, productRepository.listDetails()]);
  return (
    <div className={styles.page}>
      <ShelfDetail shelfId={id} catalog={catalog} />
    </div>
  );
}
