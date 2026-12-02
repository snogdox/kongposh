import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogBrowser } from "@/components/CatalogBrowser";

export const metadata: Metadata = {
  title: "Shop Kashmiri Saffron, Pashmina & Heritage Crafts",
  description:
    "Browse GI-certified Pampore Mongra saffron, hand-spun Kani Pashmina shawls, Mamra almonds, Kagzi walnuts, and carved Srinagar walnut woodwork.",
};

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 font-body text-sm text-on-surface-variant">
          Loading curated Kashmiri catalog...
        </div>
      }
    >
      <CatalogBrowser />
    </Suspense>
  );
}
