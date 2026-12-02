"use client";

import {
  CheckCircle2,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  X,
  ZoomIn,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/useHydrated";
import { formatINR } from "@/lib/format";
import type { Product, ProductReview } from "@/lib/types";
import { useKongposhStore } from "@/store/useKongposhStore";
import { PincodeChecker } from "./PincodeChecker";
import { SafeImage } from "./SafeImage";

export function ProductDetailClient({ product }: { product: Product }) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants[0].id
  );
  const [qty, setQty] = useState(1);
  const mounted = useHydrated();
  const [localReviews, setLocalReviews] = useState<ProductReview[]>(
    product.reviews
  );
  const [reviewName, setReviewName] = useState("");
  const [reviewCity, setReviewCity] = useState("");
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewRating, setReviewRating] = useState(5);

  const addToCart = useKongposhStore((s) => s.addToCart);
  const openCartDrawer = useKongposhStore((s) => s.openCartDrawer);
  const toggleWishlist = useKongposhStore((s) => s.toggleWishlist);
  const wishlist = useKongposhStore((s) => s.wishlist);
  const stockOverrides = useKongposhStore((s) => s.productStockOverrides);
  const showToast = useKongposhStore((s) => s.showToast);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0];
  const stock = stockOverrides[activeVariant.id] ?? activeVariant.stock;
  const isWishlisted = mounted && wishlist.includes(product.slug);
  const discountPct =
    activeVariant.mrpPaise > activeVariant.pricePaise
      ? Math.round(
          ((activeVariant.mrpPaise - activeVariant.pricePaise) /
            activeVariant.mrpPaise) *
            100
        )
      : 0;

  const handleAddAndOpen = () => {
    if (stock <= 0) return;
    addToCart(product.slug, activeVariant.id, qty);
    openCartDrawer();
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewName.trim() || !reviewBody.trim()) return;
    const newRev: ProductReview = {
      id: `rev-local-${Date.now()}`,
      author: reviewName.trim(),
      city: reviewCity.trim() || "India",
      rating: reviewRating,
      title: reviewTitle.trim() || "Verified Patron Review",
      body: reviewBody.trim(),
      verified: true,
      date: new Date().toISOString().slice(0, 10),
    };
    setLocalReviews((prev) => [newRev, ...prev]);
    setReviewName("");
    setReviewCity("");
    setReviewTitle("");
    setReviewBody("");
    showToast("Thank you — your review has been added");
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="font-label text-xs uppercase tracking-wider text-on-surface-variant mb-6 flex flex-wrap items-center gap-2"
      >
        <Link href="/" className="hover:text-primary">
          Home
        </Link>
        <span>/</span>
        <Link href={`/shop/${product.categorySlug}`} className="hover:text-primary">
          {product.categorySlug.replace("-", " ")}
        </Link>
        <span>/</span>
        <span className="text-on-surface">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Left: Image Gallery with Zoom */}
        <div className="lg:col-span-6 flex flex-col gap-3">
          <div className="relative aspect-square bg-surface-container border border-outline rounded-xs overflow-hidden group">
            <SafeImage
              src={product.images[selectedImageIdx].url}
              alt={product.images[selectedImageIdx].alt}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom product image"
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-surface/90 border border-outline px-3 py-1.5 rounded-xs font-label text-[11px] uppercase tracking-wider text-on-surface hover:border-on-surface"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              Zoom
            </button>
          </div>

          {product.images.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={img.url + idx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`relative aspect-square border rounded-xs overflow-hidden bg-surface-container ${
                    idx === selectedImageIdx
                      ? "border-on-surface ring-1 ring-on-surface"
                      : "border-outline opacity-80 hover:opacity-100"
                  }`}
                >
                  <SafeImage
                    src={img.url}
                    alt={img.alt}
                    fill
                    sizes="120px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Details, Variants, Pincode, Authenticity */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-tertiary text-tertiary bg-surface rounded-xs font-label text-[11px] uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              {product.giRegistry}
            </span>
            <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              {product.batchCode}
            </span>
          </div>

          <div>
            <h1 className="font-headline text-3xl sm:text-4xl text-on-surface leading-tight">
              {product.title}
            </h1>
            <p className="font-body text-sm text-on-surface-variant mt-2 leading-relaxed">
              {product.description}
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-body">
            <span className="inline-flex items-center gap-1 font-semibold text-on-surface">
              <Star className="w-3.5 h-3.5 fill-secondary text-secondary" />
              {product.rating.toFixed(1)}
            </span>
            <span className="text-on-surface-variant">
              ({product.reviewCount} verified reviews)
            </span>
            <span className="text-outline-variant">|</span>
            <span className="text-on-surface-variant">
              Origin: {product.origin}
            </span>
          </div>

          {/* Price Block */}
          <div className="py-4 border-y border-outline flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <span className="font-body text-2xl font-semibold text-on-surface tabular-nums">
                {formatINR(activeVariant.pricePaise)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="font-body text-sm text-on-surface-variant line-through tabular-nums">
                    {formatINR(activeVariant.mrpPaise)}
                  </span>
                  <span className="font-label text-xs uppercase tracking-wider text-primary font-semibold">
                    Save {discountPct}%
                  </span>
                </>
              )}
            </div>
            <span className="font-label text-[11px] text-on-surface-variant">
              Incl. of {product.gstRate}% GST (HSN {product.hsnCode})
            </span>
          </div>

          {/* Variant Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-label text-xs uppercase tracking-wider text-on-surface">
                Select Pack / Size
              </span>
              <span className="font-label text-[11px] text-on-surface-variant">
                SKU: {activeVariant.sku} •{" "}
                {stock > 0 ? (
                  <span className="text-tertiary font-medium">
                    In Stock ({stock} units)
                  </span>
                ) : (
                  <span className="text-error font-medium">Out of Stock</span>
                )}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((v) => {
                const active = v.id === activeVariant.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`px-4 py-2 border rounded-xs font-label text-xs transition-colors ${
                      active
                        ? "border-on-surface bg-surface-container text-on-surface font-semibold"
                        : "border-outline bg-surface text-on-surface-variant hover:border-on-surface"
                    }`}
                  >
                    {v.label} — {formatINR(v.pricePaise)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center border border-outline rounded-xs bg-surface">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-11 inline-flex items-center justify-center hover:bg-surface-container"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-10 text-center font-label text-sm tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(stock || 1, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-11 inline-flex items-center justify-center hover:bg-surface-container"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={stock <= 0}
              onClick={handleAddAndOpen}
              className="flex-1 min-w-[180px] h-11 bg-primary text-on-primary rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {stock <= 0 ? "Currently Sold Out" : "Add to Heritage Bag"}
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.slug)}
              aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
              className="w-11 h-11 inline-flex items-center justify-center border border-outline rounded-xs hover:border-on-surface transition-colors"
            >
              <Heart
                className={`w-4 h-4 ${
                  isWishlisted ? "fill-primary text-primary" : ""
                }`}
              />
            </button>
          </div>

          {/* Pincode Delivery & COD Check */}
          <PincodeChecker orderTotalPaise={activeVariant.pricePaise * qty} />

          {/* GI Authenticity & Origin Block */}
          <div className="border border-outline rounded-xs p-4 bg-surface flex flex-col gap-2.5">
            <h2 className="font-title text-lg font-semibold text-on-surface">
              Provenance &amp; Authenticity Guarantee
            </h2>
            <p className="font-body text-xs text-on-surface-variant">
              Material: <strong className="text-on-surface">{product.material}</strong>
            </p>
            <ul className="flex flex-col gap-2 mt-1">
              {product.authenticityNotes.map((note) => (
                <li
                  key={note}
                  className="flex items-start gap-2 font-body text-xs text-on-surface"
                >
                  <CheckCircle2 className="w-4 h-4 text-tertiary shrink-0 mt-0.5" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-14 pt-10 border-t border-outline grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <h2 className="font-headline text-2xl sm:text-3xl text-on-surface">
            Patron Impressions ({localReviews.length})
          </h2>
          {localReviews.length === 0 ? (
            <p className="font-body text-sm text-on-surface-variant border border-outline bg-surface-container/40 p-6 rounded-xs">
              Be the first patron to share your notes on {product.title}.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {localReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="border border-outline rounded-xs p-4 bg-surface"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-title text-base font-semibold text-on-surface">
                        {rev.title}
                      </span>
                      {rev.verified && (
                        <span className="font-label text-[10px] uppercase tracking-wider px-1.5 py-0.5 border border-tertiary text-tertiary rounded-xs">
                          Verified Purchase
                        </span>
                      )}
                    </div>
                    <span className="font-label text-xs text-secondary">
                      {"★".repeat(rev.rating)}
                    </span>
                  </div>
                  <p className="font-body text-xs text-on-surface-variant leading-relaxed">
                    {rev.body}
                  </p>
                  <p className="font-label text-[11px] text-on-surface-variant mt-2">
                    — {rev.author}, {rev.city} • {rev.date}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <form
            onSubmit={handleReviewSubmit}
            className="border border-outline rounded-xs p-5 bg-surface-container/60 flex flex-col gap-3"
          >
            <h3 className="font-title text-xl font-semibold text-on-surface">
              Leave a Patron Note
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={reviewName}
                onChange={(e) => setReviewName(e.target.value)}
                placeholder="Your Name"
                className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
              />
              <input
                type="text"
                value={reviewCity}
                onChange={(e) => setReviewCity(e.target.value)}
                placeholder="City (e.g. Delhi)"
                className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Headline"
                className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
              />
              <select
                aria-label="Rating"
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
              >
                <option value={5}>5 Stars — Exceptional</option>
                <option value={4}>4 Stars — Very Good</option>
                <option value={3}>3 Stars — Good</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              placeholder="Share aroma, craft finish, or delivery experience..."
              className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
            />
            <button
              type="submit"
              className="bg-walnut-deep text-on-walnut-deep py-2.5 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-walnut-deep/90"
            >
              Submit Review
            </button>
          </form>
        </div>
      </section>

      {/* Lightbox Zoom Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-walnut-deep/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom"
            className="absolute top-4 right-4 w-10 h-10 bg-surface text-on-surface rounded-xs inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="relative w-full max-w-2xl aspect-square bg-surface-container border border-outline"
            onClick={(e) => e.stopPropagation()}
          >
            <SafeImage
              src={product.images[selectedImageIdx].url}
              alt={product.images[selectedImageIdx].alt}
              fill
              sizes="(max-width: 768px) 95vw, 680px"
              className="object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
