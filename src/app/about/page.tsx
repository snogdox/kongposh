import type { Metadata } from "next";
import Link from "next/link";
import { EditorialArticle } from "@/components/EditorialArticle";

export const metadata: Metadata = {
  title: "About Kongposh — Pampore & Srinagar Provenance",
  description:
    "Discover the heritage of Kongposh, sourcing GI-certified saffron, Changthangi Pashmina, Mamra almonds, and Srinagar walnut woodwork.",
};

export default function AboutPage() {
  return (
    <EditorialArticle
      eyebrow="Our Heritage"
      title="Kongposh: The Saffron Flower of Kashmir"
      subtitle="In Kashmiri, Kongposh names the autumn crocus blossom whose crimson stigmas turn the Karewa fields of Pampore purple each October."
    >
      <p>
        Kongposh exists to bridge Kashmir’s master growers, weavers, and
        karkhana woodcarvers directly with discerning homes across India—without
        middlemen, adulterated blends, or unverified claims.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2">
        <div className="border border-outline p-4 rounded-xs bg-surface-container/60">
          <h2 className="font-title text-lg font-semibold">
            Pampore Saffron (GI #214)
          </h2>
          <p className="text-xs text-on-surface-variant mt-1">
            Only Grade A1 Mongra stigmas, ISO 3632 crocin-verified and sealed in
            UV-shielded jars.
          </p>
        </div>
        <div className="border border-outline p-4 rounded-xs bg-surface-container/60">
          <h2 className="font-title text-lg font-semibold">
            Kanihama Looms (GI #56)
          </h2>
          <p className="text-xs text-on-surface-variant mt-1">
            Hand-spun Changthangi Pashmina woven slowly on wooden looms using
            traditional kani bobbins.
          </p>
        </div>
        <div className="border border-outline p-4 rounded-xs bg-surface-container/60">
          <h2 className="font-title text-lg font-semibold">
            Srinagar Karkhana (GI #183)
          </h2>
          <p className="text-xs text-on-surface-variant mt-1">
            Ten-year seasoned Kashmir walnut timber carved by hand and finished
            in Himalayan beeswax.
          </p>
        </div>
      </div>
      <div>
        <Link
          href="/shop"
          className="inline-flex bg-primary text-on-primary px-6 py-3 rounded-xs font-label text-xs uppercase tracking-wider"
        >
          Explore the Harvest
        </Link>
      </div>
    </EditorialArticle>
  );
}
