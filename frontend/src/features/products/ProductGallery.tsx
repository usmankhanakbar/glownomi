"use client";

import { useState } from "react";
import { imageViewLabel, ProductImage } from "@/components/ui/ProductImage";
import type { ProductImageData } from "@/data/types";
import styles from "./ProductGallery.module.css";

type ProductGalleryProps = { images: readonly ProductImageData[]; productName: string; brandName?: string };

// The prototype's gallery (.pd-gallery-layout): a column of thumbnail buttons, then the image shown.
// The pressed thumbnail is the one shown. A single image gets no thumbnails, but keeps the same column.
export function ProductGallery({ images, productName, brandName }: ProductGalleryProps) {
  const [shown, setShown] = useState(0);

  return (
    <div className={styles.gallery}>
      {images.length < 2 ? (
        <div />
      ) : (
        <ul className={styles.thumbs} aria-label={`${productName} images`}>
          {images.map((image, index) => (
            <li key={`${index}-${image.view ?? "front"}`}>
              <button
                type="button"
                className={styles.thumb}
                aria-pressed={index === shown}
                aria-label={`Show image ${index + 1} of ${images.length}: ${imageViewLabel(image)}`}
                onClick={(event) => {
                  event.currentTarget.focus(); // Safari doesn't focus a clicked button; keep focus on the chosen thumbnail
                  setShown(index);
                }}
              >
                <span aria-hidden="true" className={styles.thumbArt}>
                  {(image.view ?? "front") === "front" ? "✳" : <ProductImage image={image} productName={productName} size="thumb" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.stage}>
        <ProductImage image={images[shown] ?? null} productName={productName} brandName={brandName} size="hero" />
      </div>
    </div>
  );
}
