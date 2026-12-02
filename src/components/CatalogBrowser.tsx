"use client";

import { SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CATEGORIES, PRODUCTS } from "@/data/catalog";
import type { CategorySlug } from "@/lib/types";
import { ProductCard } from "./ProductCard";

type SortOption = "featured" | "price-asc" | "price-desc" | "rating";
type PriceFilter = "all" | "under-1500" | "1500-5000" | "over-5000";

export function CatalogBrowser({
  initialCategory,
}: {
  initialCategory?: CategorySlug;
}) {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";

  const [searchText, setSearchText] = useState(urlQuery);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>("all");
  const [giOnly, setGiOnly] = useState(false);
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>("featured");

  const activeCategory = CATEGORIES.find((c) => c.slug === initialCategory);

  const filteredProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list = PRODUCTS.filter((p) => {
      if (initialCategory && p.categorySlug !== initialCategory) return false;
      if (giOnly && !p.giCertified) return false;
      if (p.rating < minRating) return false;

      const basePrice = p.variants[0].pricePaise;
      if (priceFilter === "under-1500" && basePrice >= 150_000) return false;
      if (
        priceFilter === "1500-5000" &&
        (basePrice < 150_000 || basePrice > 500_000)
      ) {
        return false;
      }
      if (priceFilter === "over-5000" && basePrice <= 500_000) return false;

      if (q) {
        const hay =
          `${p.title} ${p.subtitle} ${p.origin} ${p.material} ${p.giRegistry}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "price-asc") {
        return a.variants[0].pricePaise - b.variants[0].pricePaise;
      }
      if (sortBy === "price-desc") {
        return b.variants[0].pricePaise - a.variants[0].pricePaise;
      }
      if (sortBy === "rating") {
        return b.rating - a.rating;
      }
      return Number(b.featured) - Number(a.featured);
    });
  }, [initialCategory, giOnly, minRating, priceFilter, searchText, sortBy]);

  const resetFilters = () => {
    setSearchText("");
    setPriceFilter("all");
    setGiOnly(false);
    setMinRating(0);
    setSortBy("featured");
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Header */}
      <div className="border-b border-outline pb-6 mb-6 flex flex-col gap-3">
        <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
          {activeCategory ? activeCategory.giTag : "Kongposh Collection"}
        </span>
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface">
          {activeCategory ? activeCategory.name : "All Kashmiri Offerings"}
        </h1>
        <p className="font-body text-sm text-on-surface-variant max-w-2xl">
          {activeCategory
            ? activeCategory.description
            : "Small-batch saffron, hand-spun Changthangi Pashmina, single-orchard nuts, and seasoned Srinagar walnut crafts."}
        </p>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/shop"
            className={`px-3.5 py-1.5 border rounded-xs font-label text-xs uppercase tracking-wider transition-colors ${
              !initialCategory
                ? "bg-walnut-deep text-on-walnut-deep border-walnut-deep"
                : "bg-surface border-outline text-on-surface-variant hover:border-on-surface"
            }`}
          >
            All Houses
          </Link>
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              href={`/shop/${cat.slug}`}
              className={`px-3.5 py-1.5 border rounded-xs font-label text-xs uppercase tracking-wider transition-colors ${
                initialCategory === cat.slug
                  ? "bg-walnut-deep text-on-walnut-deep border-walnut-deep"
                  : "bg-surface border-outline text-on-surface-variant hover:border-on-surface"
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="bg-surface-container border border-outline rounded-xs p-4 mb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 font-label text-xs uppercase tracking-wider text-on-surface-variant">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters:
          </div>

          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Filter by keyword..."
            className="bg-surface border border-outline px-3 py-1.5 rounded-xs text-xs font-body focus:outline-none focus:border-on-surface w-44 sm:w-52"
          />

          <select
            aria-label="Filter by price"
            value={priceFilter}
            onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
            className="bg-surface border border-outline px-3 py-1.5 rounded-xs text-xs font-body focus:outline-none"
          >
            <option value="all">All Prices</option>
            <option value="under-1500">Under ₹1,500</option>
            <option value="1500-5000">₹1,500 – ₹5,000</option>
            <option value="over-5000">Above ₹5,000</option>
          </select>

          <select
            aria-label="Filter by minimum rating"
            value={minRating}
            onChange={(e) => setMinRating(Number(e.target.value))}
            className="bg-surface border border-outline px-3 py-1.5 rounded-xs text-xs font-body focus:outline-none"
          >
            <option value={0}>All Ratings</option>
            <option value={4.8}>4.8★ &amp; above</option>
            <option value={4.9}>4.9★ &amp; above</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-body text-on-surface cursor-pointer select-none px-2.5 py-1.5 bg-surface border border-outline rounded-xs">
            <input
              type="checkbox"
              checked={giOnly}
              onChange={(e) => setGiOnly(e.target.checked)}
              className="accent-tertiary"
            />
            GI Certified Only
          </label>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3">
          <span className="font-label text-xs text-on-surface-variant tabular-nums">
            {filteredProducts.length} offering
            {filteredProducts.length === 1 ? "" : "s"}
          </span>
          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="bg-surface border border-outline px-3 py-1.5 rounded-xs text-xs font-body focus:outline-none"
          >
            <option value="featured">Sort: Curated</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>
        </div>
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="border border-outline bg-surface-container/50 rounded-xs p-12 text-center flex flex-col items-center gap-3">
          <p className="font-title text-2xl text-on-surface">
            No offerings match your current filters
          </p>
          <p className="font-body text-sm text-on-surface-variant">
            Clear one or more filters to browse the full Kashmir Valley catalog.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 inline-flex items-center gap-1.5 bg-primary text-on-primary px-5 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider"
          >
            <X className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
