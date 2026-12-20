import type { Metadata } from "next";
import { DM_Sans, Playfair_Display } from "next/font/google";
import type { ReactNode } from "react";
import { SavedDataNotice } from "@/components/layout/SavedDataNotice";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { productRepository } from "@/data/repositories/products";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: {
    default: "GlowNomi prototype",
    template: "%s · GlowNomi prototype",
  },
  description:
    "Frontend prototype of GlowNomi, an inclusive beauty discovery platform. All products and data are fictional examples.",
  // The prototype's GlowNomi icon (380×500 PNG), as its pages use it.
  icons: { icon: { url: "/brand/glownomi-icon.png", type: "image/png" } },
};

// The prototype's typefaces (both SIL Open Font License), downloaded at build time and served from this site.
// Same weights and styles as the prototype's Google Fonts request, so italics are synthesized the same way.
const sans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-dm-sans" });
const serif = Playfair_Display({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-playfair" });

// Which Explore menu items have products. If the catalog can't be read, the menu keeps its built-in links.
async function liveCategoryIds(): Promise<string[] | null> {
  try {
    return await productRepository.listCategoryIdsInUse();
  } catch {
    return null;
  }
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const live = await liveCategoryIds();
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <SiteHeader liveCategoryIds={live} />
        <SavedDataNotice />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
