"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PRODUCTS } from "@/data/catalog";
import { formatINR } from "@/lib/format";
import { useKongposhStore } from "@/store/useKongposhStore";
import { SafeImage } from "./SafeImage";

export function SearchOverlay() {
  const isOpen = useKongposhStore((s) => s.isSearchOpen);
  const closeSearch = useKongposhStore((s) => s.closeSearch);
  const [query, setQuery] = useState("");
  const router = useRouter();

  if (!isOpen) return null;

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? PRODUCTS.filter(
        (p) =>
          p.title.toLowerCase().includes(trimmed) ||
          p.subtitle.toLowerCase().includes(trimmed) ||
          p.origin.toLowerCase().includes(trimmed) ||
          p.categorySlug.toLowerCase().includes(trimmed)
      )
    : PRODUCTS.slice(0, 4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    closeSearch();
    router.push(
      trimmed ? `/shop?q=${encodeURIComponent(query.trim())}` : "/shop"
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-walnut-deep/60 backdrop-blur-[1px] flex items-start justify-center pt-16 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search Kongposh Catalog"
    >
      <div className="fixed inset-0" onClick={closeSearch} />
      <div className="relative z-10 w-full max-w-2xl bg-surface border border-outline rounded-xs overflow-hidden">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 px-4 py-3 border-b border-outline"
        >
          <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saffron, kani pashmina, mamra almonds, walnut..."
            className="flex-1 bg-transparent font-body text-sm text-on-surface focus:outline-none"
          />
          <button
            type="button"
            onClick={closeSearch}
            aria-label="Close search"
            className="p-1 text-on-surface-variant hover:text-on-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        <div className="p-4 max-h-[65vh] overflow-y-auto">
          <p className="font-label text-[11px] uppercase tracking-widest text-on-surface-variant mb-3">
            {trimmed ? `Matches (${matches.length})` : "Curated Searches"}
          </p>
          {matches.length === 0 ? (
            <p className="font-body text-sm text-on-surface-variant py-6 text-center">
              No Kashmiri crafts matched &ldquo;{query}&rdquo;. Try Saffron,
              Pashmina, Walnuts, or Kahwa.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matches.map((p) => (
                <Link
                  key={p.id}
                  href={`/products/${p.slug}`}
                  onClick={closeSearch}
                  className="flex items-center gap-3 p-2.5 border border-outline rounded-xs hover:border-secondary bg-surface-container/50 transition-colors"
                >
                  <div className="relative w-14 h-14 shrink-0 border border-outline overflow-hidden">
                    <SafeImage
                      src={p.images[0].url}
                      alt={p.title}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-title text-base font-semibold text-on-surface truncate">
                      {p.title}
                    </h4>
                    <p className="font-body text-xs text-on-surface-variant truncate">
                      {p.origin}
                    </p>
                    <p className="font-body text-xs font-semibold text-primary mt-0.5 tabular-nums">
                      From {formatINR(p.variants[0].pricePaise)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
