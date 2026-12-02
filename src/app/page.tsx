import { ArrowRight } from "lucide-react";
import Link from "next/link";
import {
  ArtisanStarEmblem,
  LabFlaskEmblem,
  ShieldSealEmblem,
} from "@/components/KongposhLogo";
import { PincodeChecker } from "@/components/PincodeChecker";
import { ProductCard } from "@/components/ProductCard";
import { SafeImage } from "@/components/SafeImage";
import { CATEGORIES, HERO_IMAGE, PRODUCTS } from "@/data/catalog";

export default function HomePage() {
  const bestsellers = PRODUCTS.filter((p) => p.bestseller);
  const leadSaffron = bestsellers[0];
  const kaniStole = bestsellers[1];
  const mamraAlmonds = bestsellers[2];
  const walnutTray = bestsellers[3];

  return (
    <div className="flex flex-col">
      {/* 3. Editorial Hero Section */}
      <section className="relative w-full border-b border-outline bg-walnut-deep">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-6 relative aspect-[3/4] sm:aspect-[4/3] lg:aspect-auto lg:min-h-[580px] overflow-hidden bg-surface-container">
            <SafeImage
              src={HERO_IMAGE}
              alt="Deep red Kashmiri Mongra saffron threads in a hammered brass bowl beside raw Pashmina wool weave"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
            <div className="lg:hidden absolute inset-0 bg-gradient-to-t from-walnut-deep via-walnut-deep/75 to-transparent" />
            <div className="lg:hidden absolute inset-x-0 bottom-0 p-5 pb-8 flex flex-col items-start gap-4">
              <span className="font-label text-[11px] uppercase tracking-widest text-on-walnut-deep border-b border-secondary pb-1">
                Autumn Harvest • Pampore &amp; Srinagar
              </span>
              <h1 className="font-display text-3xl sm:text-4xl leading-tight text-on-primary font-medium">
                From the Valley’s High Meadows to Your Home.
              </h1>
              <Link
                href="#bestsellers"
                className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-6 py-3 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors"
              >
                Explore the Harvest
              </Link>
            </div>
          </div>

          {/* Desktop Editorial Hero Copy Column */}
          <div className="hidden lg:flex lg:col-span-6 bg-walnut-deep text-on-walnut-deep p-12 xl:p-16 flex-col justify-center items-start gap-6 border-l border-outline/20">
            <span className="font-label text-xs uppercase tracking-[0.2em] text-on-walnut-deep border-b border-secondary pb-1.5">
              Autumn Harvest • Pampore &amp; Srinagar
            </span>
            <h1 className="font-display text-5xl xl:text-[54px] leading-[1.08] tracking-tight text-on-primary font-medium">
              From the Valley’s High Meadows to Your Home.
            </h1>
            <p className="font-body text-sm text-on-walnut-deep/80 max-w-md leading-relaxed">
              Kongposh—the Kashmiri word for the saffron flower—curates
              GI-certified Pampore Mongra stigmas, hand-spun Changthangi Kani
              Pashmina, single-orchard Mamra almonds, and Srinagar walnut
              carvings.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="#bestsellers"
                className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-7 py-3.5 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors"
              >
                Explore the Harvest
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/shop"
                className="inline-flex items-center justify-center border border-on-walnut-deep/40 text-on-walnut-deep px-6 py-3.5 rounded-xs font-label text-xs uppercase tracking-wider hover:border-secondary transition-colors"
              >
                View Full Catalog
              </Link>
            </div>
            <div className="pt-6 mt-2 border-t border-on-walnut-deep/20 w-full grid grid-cols-3 gap-4 text-xs">
              <div>
                <p className="font-label uppercase tracking-widest text-secondary">
                  GI Tag #214
                </p>
                <p className="text-on-walnut-deep/75 mt-0.5">Pampore Saffron</p>
              </div>
              <div>
                <p className="font-label uppercase tracking-widest text-secondary">
                  ISO 3632 Lab
                </p>
                <p className="text-on-walnut-deep/75 mt-0.5">Crocin 268+ Tested</p>
              </div>
              <div>
                <p className="font-label uppercase tracking-widest text-secondary">
                  Insured COD
                </p>
                <p className="text-on-walnut-deep/75 mt-0.5">Across 19,000+ Pincodes</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Curated Category Strip (4 Houses) */}
      <section className="py-10 sm:py-12 border-b border-outline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-baseline justify-between">
            <h2 className="font-headline text-2xl sm:text-3xl text-on-surface">
              Curated Provenance
            </h2>
            <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
              4 Houses
            </span>
          </div>

          <div className="flex lg:grid lg:grid-cols-4 gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
            {CATEGORIES.map((category) => (
              <Link
                key={category.id}
                href={`/shop/${category.slug}`}
                className="snap-start shrink-0 w-44 sm:w-56 lg:w-auto bg-surface-container border border-outline rounded-xs overflow-hidden hover:border-secondary transition-colors group"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden border-b border-outline">
                  <SafeImage
                    src={category.image}
                    alt={category.name}
                    fill
                    sizes="(max-width: 1024px) 220px, 25vw"
                    className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-3.5">
                  <h3 className="font-title text-lg sm:text-xl text-on-surface leading-tight font-semibold">
                    {category.name}
                  </h3>
                  <p className="font-body text-xs text-on-surface-variant mt-1">
                    {category.tagline}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Bestsellers Showcase (Asymmetric Editorial Grid) */}
      <section
        id="bestsellers"
        className="py-12 border-b border-outline"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex items-end justify-between border-b border-outline pb-3">
            <div>
              <span className="font-label text-[11px] uppercase tracking-widest text-tertiary border-b border-secondary pb-0.5">
                Seasonal Selection
              </span>
              <h2 className="font-headline text-3xl sm:text-4xl text-on-surface mt-2">
                Bestsellers
              </h2>
            </div>
            <Link
              href="/shop"
              className="font-label text-xs uppercase tracking-widest text-primary hover:underline underline-offset-4"
            >
              View All {PRODUCTS.length} Offerings →
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Asymmetric Lead Card */}
            {leadSaffron && (
              <div className="lg:col-span-5">
                <ProductCard product={leadSaffron} priority />
              </div>
            )}

            {/* Right Editorial Group: Staggered 2-Column Pair + Horizontal Split Card */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                {kaniStole && (
                  <ProductCard product={kaniStole} variant="tall" />
                )}
                {mamraAlmonds && (
                  <div className="sm:mt-6">
                    <ProductCard product={mamraAlmonds} />
                  </div>
                )}
              </div>

              {walnutTray && (
                <ProductCard product={walnutTray} variant="horizontal" />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Trust & Provenance Band */}
      <section className="bg-surface-container border-b border-outline py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-secondary/40 text-center">
            <div className="py-4 sm:py-0 sm:px-6 flex flex-col items-center gap-3">
              <ArtisanStarEmblem />
              <p className="font-body text-xs sm:text-sm text-on-surface leading-snug max-w-[220px]">
                Direct from Pampore &amp; Srinagar Artisans
              </p>
            </div>

            <div className="py-4 sm:py-0 sm:px-6 flex flex-col items-center gap-3">
              <LabFlaskEmblem />
              <p className="font-body text-xs sm:text-sm text-on-surface leading-snug max-w-[220px]">
                Lab-Tested Grade A1 Mongra (ISO 3632)
              </p>
            </div>

            <div className="py-4 sm:py-0 sm:px-6 flex flex-col items-center gap-3">
              <ShieldSealEmblem />
              <p className="font-body text-xs sm:text-sm text-on-surface leading-snug max-w-[220px]">
                Verified COD &amp; Tamper-Proof Packaging
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Kashmir Valley Serviceability & Provenance Quick Check */}
      <section className="py-12 border-b border-outline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 flex flex-col gap-3">
            <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
              Direct Valley Logistics
            </span>
            <h2 className="font-headline text-3xl text-on-surface">
              Srinagar Dispatch, Insured Pan-India Delivery
            </h2>
            <p className="font-body text-sm text-on-surface-variant leading-relaxed max-w-2xl">
              Every saffron apothecary jar, Pashmina wrap, and walnut carving is
              sealed in Srinagar with a batch authenticity card and dispatched
              via air corridor. Check live delivery timelines and Cash on
              Delivery eligibility for your pincode.
            </p>
          </div>
          <div className="lg:col-span-5">
            <PincodeChecker />
          </div>
        </div>
      </section>
    </div>
  );
}
