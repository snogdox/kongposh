"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/useHydrated";
import { formatINR } from "@/lib/format";
import type { Product } from "@/lib/types";
import { useKongposhStore } from "@/store/useKongposhStore";
import { SafeImage } from "./SafeImage";

interface ProductCardProps {
  product: Product;
  variant?: "default" | "horizontal" | "tall";
  priority?: boolean;
}

export function ProductCard({
  product,
  variant = "default",
  priority = false,
}: ProductCardProps) {
  const defaultIdx = product.variants.length > 1 && product.slug === "grade-a1-pampore-mongra-saffron" ? 1 : 0;
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants[defaultIdx]?.id ?? product.variants[0].id
  );
  const [justAdded, setJustAdded] = useState(false);
  const mounted = useHydrated();

  const addToCart = useKongposhStore((s) => s.addToCart);
  const toggleWishlist = useKongposhStore((s) => s.toggleWishlist);
  const wishlist = useKongposhStore((s) => s.wishlist);
  const stockOverrides = useKongposhStore((s) => s.productStockOverrides);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0];
  const currentStock = stockOverrides[activeVariant.id] ?? activeVariant.stock;
  const isWishlisted = mounted && wishlist.includes(product.slug);

  const handleAdd = () => {
    if (currentStock <= 0) return;
    addToCart(product.slug, activeVariant.id, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 950);
  };

  if (variant === "horizontal") {
    return (
      <article className="bg-surface border border-outline rounded-xs overflow-hidden grid grid-cols-12 hover:border-secondary transition-colors">
        <Link
          href={`/products/${product.slug}`}
          className="col-span-5 bg-surface-container p-3 border-r border-outline flex items-center group overflow-hidden"
        >
          <div className="relative w-full aspect-square overflow-hidden">
            <SafeImage
              src={product.images[0].url}
              alt={product.images[0].alt}
              fill
              sizes="(max-width: 768px) 40vw, 240px"
              className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
          </div>
        </Link>
        <div className="col-span-7 p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center px-1.5 py-0.5 border border-tertiary text-tertiary bg-surface rounded-xs font-label text-[10px] uppercase tracking-wider">
                {product.giCertified ? "GI Certified" : "Single-Orchard"}
              </span>
              <button
                type="button"
                onClick={() => toggleWishlist(product.slug)}
                aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
                className="text-on-surface-variant hover:text-primary transition-colors"
              >
                <Heart
                  className={`w-4 h-4 ${isWishlisted ? "fill-primary text-primary" : ""}`}
                />
              </button>
            </div>
            <Link href={`/products/${product.slug}`}>
              <h3 className="font-title text-lg font-semibold text-on-surface leading-snug hover:text-primary transition-colors">
                {product.title}
              </h3>
            </Link>
            <p className="font-body text-xs text-on-surface-variant mt-1 line-clamp-2">
              {product.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {product.variants.map((v) => {
              const active = v.id === activeVariant.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  className={`px-2 py-0.5 border rounded-xs font-label text-[11px] transition-colors ${
                    active
                      ? "border-on-surface bg-surface-container text-on-surface font-semibold"
                      : "border-outline bg-surface text-on-surface-variant hover:border-on-surface"
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>

          <footer className="pt-2.5 border-t border-outline flex items-center justify-between gap-2">
            <div>
              <span className="font-body text-sm font-semibold text-on-surface tabular-nums">
                {formatINR(activeVariant.pricePaise)}
              </span>
              {activeVariant.mrpPaise > activeVariant.pricePaise && (
                <span className="ml-1.5 font-body text-xs text-on-surface-variant line-through tabular-nums">
                  {formatINR(activeVariant.mrpPaise)}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={currentStock <= 0}
              onClick={handleAdd}
              className="inline-flex items-center justify-center bg-surface text-on-surface border border-outline px-3 py-1.5 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface hover:bg-surface-container transition-colors disabled:opacity-50 cursor-pointer"
            >
              {currentStock <= 0 ? "Sold Out" : justAdded ? "Added" : "+ Add"}
            </button>
          </footer>
        </div>
      </article>
    );
  }

  return (
    <article className="bg-surface border border-outline rounded-xs overflow-hidden flex flex-col hover:border-secondary transition-colors">
      <div className="bg-surface-container p-3 border-b border-outline relative">
        <Link
          href={`/products/${product.slug}`}
          className={`block relative w-full overflow-hidden group ${
            variant === "tall" ? "aspect-[4/5]" : "aspect-square"
          }`}
        >
          <SafeImage
            src={product.images[0].url}
            alt={product.images[0].alt}
            fill
            priority={priority}
            sizes="(max-width: 768px) 50vw, 320px"
            className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </Link>

        <button
          type="button"
          onClick={() => toggleWishlist(product.slug)}
          aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          className="absolute top-5 right-5 w-8 h-8 inline-flex items-center justify-center bg-surface/90 border border-outline rounded-xs text-on-surface hover:text-primary transition-colors"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? "fill-primary text-primary" : ""}`}
          />
        </button>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-tertiary text-tertiary bg-surface rounded-xs font-label text-[10px] uppercase tracking-wider">
            <span className="w-1.5 h-1.5 bg-tertiary rounded-xs" aria-hidden="true" />
            {product.giCertified ? `GI Certified • ${product.batchCode}` : product.batchCode}
          </span>
          {currentStock <= 5 && currentStock > 0 && (
            <span className="font-label text-[10px] uppercase tracking-wider text-primary">
              Only {currentStock} left
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <Link href={`/products/${product.slug}`}>
            <h3 className="font-title text-xl font-semibold text-on-surface leading-snug hover:text-primary transition-colors">
              {product.title}
            </h3>
          </Link>
          <p className="font-body text-xs text-on-surface-variant mt-1 line-clamp-2">
            {product.subtitle}
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={`Select option for ${product.title}`}
        >
          {product.variants.map((v) => {
            const active = v.id === activeVariant.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVariantId(v.id)}
                className={`px-2.5 py-1 border rounded-xs font-label text-[11px] transition-colors ${
                  active
                    ? "border-on-surface bg-surface-container text-on-surface font-semibold"
                    : "border-outline bg-surface text-on-surface-variant hover:border-on-surface"
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>

        <footer className="pt-3 border-t border-outline flex items-center justify-between gap-2">
          <div>
            <span className="font-body text-sm font-semibold text-on-surface tabular-nums">
              {formatINR(activeVariant.pricePaise)}
            </span>
            {activeVariant.mrpPaise > activeVariant.pricePaise && (
              <span className="ml-1.5 font-body text-xs text-on-surface-variant line-through tabular-nums">
                {formatINR(activeVariant.mrpPaise)}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={currentStock <= 0}
            onClick={handleAdd}
            className="inline-flex items-center justify-center bg-surface text-on-surface border border-outline px-3.5 py-1.5 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface hover:bg-surface-container transition-colors disabled:opacity-50 cursor-pointer"
          >
            {currentStock <= 0 ? "Sold Out" : justAdded ? "Added" : "+ Add"}
          </button>
        </footer>
      </div>
    </article>
  );
}
