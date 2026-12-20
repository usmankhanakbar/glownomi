import type { MockImage, ProductImageData } from "@/data/types";
import styles from "./ProductImage.module.css";

// The prototype's "illustrative product" art (finder.css .finder-art and .pack): a cream pack on the product's colour,
// standing in for product photos until real images are rights-approved.
const PACK_CLASS: Record<MockImage["shape"], string> = {
  tube: styles.tube,
  jar: styles.jar,
  bottle: styles.bottle,
  pump: styles.bottle,
};

const VIEW_NAMES = { front: "front", back: "back of pack", texture: "texture swatch" } as const;

export function imageViewLabel(image: ProductImageData): string {
  return VIEW_NAMES[image.view ?? "front"];
}

// Scales from the prototype: product hero 1.5, result cards 1, related cards 0.6, gallery thumbnails 0.3.
export type ProductImageSize = "hero" | "card" | "tile" | "thumb";

type ProductImageProps = {
  image: ProductImageData | null;
  productName: string;
  brandName?: string;
  size?: ProductImageSize;
};

export function ProductImage({ image, productName, brandName, size = "card" }: ProductImageProps) {
  if (!image) {
    return (
      <div className={`${styles.frame} ${styles[size]} ${styles.missing}`} role="img" aria-label={`No image available for ${productName}`}>
        <span aria-hidden="true">No image</span>
      </div>
    );
  }

  if (image.kind === "photo") {
    return (
      <figure className={`${styles.frame} ${styles[size]} ${styles.photo}`} style={{ background: image.tone }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote product photo from the catalog source */}
        <img src={image.url} alt={brandName ? `${brandName} ${productName}` : productName} loading="lazy" referrerPolicy="no-referrer" />
        {size === "hero" ? <figcaption className={styles.caption}>Product photo</figcaption> : null}
      </figure>
    );
  }

  const view = image.view ?? "front";
  const subject = view === "front" ? productName : `${productName}, ${VIEW_NAMES[view]}`;
  return (
    <figure className={`${styles.frame} ${styles[size]}`} style={{ background: image.tone }}>
      <div role="img" aria-label={`Illustration of ${subject}, not a product photo`} className={styles.art}>
        {view === "texture" ? (
          <span className={styles.swatch} aria-hidden="true" />
        ) : (
          <div className={`${styles.pack} ${PACK_CLASS[image.shape]}`} aria-hidden="true">
            {view === "back" ? (
              <span className={styles.backLines}>
                <i />
                <i />
                <i />
              </span>
            ) : (
              <>
                {brandName ? <small>{brandName}</small> : null}
                <b>{productName}</b>
                <span>
                  GlowNomi
                  <br />
                  example
                </span>
              </>
            )}
          </div>
        )}
      </div>
      <figcaption className={styles.caption}>{view === "front" ? "Illustrative product" : `Illustrative product · ${view}`}</figcaption>
    </figure>
  );
}
