"use client";

import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SafeImage } from "@/components/SafeImage";
import { useHydrated } from "@/lib/useHydrated";
import { COUPONS, PRODUCTS } from "@/data/catalog";
import {
  calculateCouponDiscount,
  FREE_SHIPPING_THRESHOLD_PAISE,
  formatINR,
} from "@/lib/format";
import { useKongposhStore } from "@/store/useKongposhStore";

export default function CartPage() {
  const mounted = useHydrated();
  const [couponInput, setCouponInput] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const cart = useKongposhStore((s) => s.cart);
  const couponCode = useKongposhStore((s) => s.couponCode);
  const updateCartQuantity = useKongposhStore((s) => s.updateCartQuantity);
  const removeFromCart = useKongposhStore((s) => s.removeFromCart);
  const applyCoupon = useKongposhStore((s) => s.applyCoupon);
  const removeCoupon = useKongposhStore((s) => s.removeCoupon);

  if (!mounted) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 font-body text-sm text-on-surface-variant">
        Loading your heritage bag...
      </div>
    );
  }

  const resolved = cart
    .map((item) => {
      const product = PRODUCTS.find((p) => p.slug === item.productSlug);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) return null;
      return { ...item, product, variant };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotalPaise = resolved.reduce(
    (sum, item) => sum + item.variant.pricePaise * item.quantity,
    0
  );
  const activeCoupon = COUPONS.find((c) => c.code === couponCode);
  const discountPaise = calculateCouponDiscount(subtotalPaise, activeCoupon);
  const netSubtotal = Math.max(0, subtotalPaise - discountPaise);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    const res = applyCoupon(couponInput);
    setFeedback(res);
    if (res.ok) setCouponInput("");
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="border-b border-outline pb-4 mb-8 flex items-baseline justify-between">
        <div>
          <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
            Review Selection
          </span>
          <h1 className="font-headline text-3xl sm:text-4xl text-on-surface mt-1">
            Your Heritage Bag
          </h1>
        </div>
        <Link
          href="/shop"
          className="font-label text-xs uppercase tracking-wider text-primary hover:underline"
        >
          Continue Shopping
        </Link>
      </div>

      {resolved.length === 0 ? (
        <div className="border border-outline bg-surface-container/50 rounded-xs p-12 text-center flex flex-col items-center gap-4">
          <ShoppingBag className="w-10 h-10 text-outline-variant" />
          <h2 className="font-title text-2xl text-on-surface">
            Your bag is empty
          </h2>
          <p className="font-body text-sm text-on-surface-variant max-w-md">
            Discover Grade A1 Pampore Mongra Saffron, hand-spun Kani Pashmina,
            and rain-fed Mamra almonds.
          </p>
          <Link
            href="/shop"
            className="bg-primary text-on-primary px-6 py-3 rounded-xs font-label text-xs uppercase tracking-wider"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 flex flex-col gap-4">
            {resolved.map(({ product, variant, quantity }) => (
              <article
                key={variant.id}
                className="border border-outline rounded-xs p-4 bg-surface flex flex-col sm:flex-row gap-4 items-start sm:items-center"
              >
                <Link
                  href={`/products/${product.slug}`}
                  className="relative w-24 h-24 shrink-0 bg-surface-container border border-outline rounded-xs overflow-hidden"
                >
                  <SafeImage
                    src={product.images[0].url}
                    alt={product.title}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </Link>

                <div className="flex-1 min-w-0">
                  <Link
                    href={`/products/${product.slug}`}
                    className="font-title text-xl font-semibold text-on-surface hover:text-primary"
                  >
                    {product.title}
                  </Link>
                  <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant mt-0.5">
                    {variant.label} • SKU {variant.sku} • GST {product.gstRate}%
                  </p>
                  <p className="font-body text-xs text-on-surface-variant mt-1">
                    Unit price: {formatINR(variant.pricePaise)}
                  </p>
                </div>

                <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="inline-flex items-center border border-outline rounded-xs">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(variant.id, quantity - 1)}
                      aria-label="Decrease quantity"
                      className="w-8 h-8 inline-flex items-center justify-center hover:bg-surface-container"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center font-label text-xs tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(variant.id, quantity + 1)}
                      aria-label="Increase quantity"
                      className="w-8 h-8 inline-flex items-center justify-center hover:bg-surface-container"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="font-body text-sm font-semibold text-on-surface tabular-nums min-w-[76px] text-right">
                    {formatINR(variant.pricePaise * quantity)}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeFromCart(variant.id)}
                    aria-label={`Remove ${product.title}`}
                    className="text-on-surface-variant hover:text-error p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>

          <aside className="lg:col-span-4 border border-outline rounded-xs p-5 bg-surface-container flex flex-col gap-4">
            <h2 className="font-title text-xl font-semibold text-on-surface border-b border-outline pb-2.5">
              Order Summary
            </h2>

            {activeCoupon ? (
              <div className="flex items-center justify-between bg-surface border border-tertiary px-3 py-2 rounded-xs text-xs">
                <span className="text-tertiary font-medium">
                  {activeCoupon.code} (-{formatINR(discountPaise)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeCoupon();
                    setFeedback(null);
                  }}
                  className="text-on-surface-variant underline"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon code"
                    className="flex-1 bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
                  />
                  <button
                    type="submit"
                    className="bg-surface border border-outline px-3 py-2 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface"
                  >
                    Apply
                  </button>
                </div>
                <p className="font-body text-[11px] text-on-surface-variant">
                  Try <code>KASHMIR10</code>, <code>SAFFRON500</code>, or{" "}
                  <code>FIRSTORDER</code>
                </p>
              </form>
            )}

            {feedback && !activeCoupon && (
              <p
                className={`text-xs ${
                  feedback.ok ? "text-tertiary" : "text-error"
                }`}
              >
                {feedback.message}
              </p>
            )}

            <div className="flex flex-col gap-2 text-xs font-body border-t border-outline pt-3">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Subtotal</span>
                <span className="tabular-nums font-medium">
                  {formatINR(subtotalPaise)}
                </span>
              </div>
              {discountPaise > 0 && (
                <div className="flex justify-between text-tertiary">
                  <span>Privilege Discount</span>
                  <span className="tabular-nums">
                    -{formatINR(discountPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Insured Shipping</span>
                <span>
                  {netSubtotal >= FREE_SHIPPING_THRESHOLD_PAISE
                    ? "Complimentary"
                    : "Calculated at checkout"}
                </span>
              </div>
            </div>

            <div className="border-t border-outline pt-3 flex items-center justify-between">
              <span className="font-body text-sm font-semibold">
                Estimated Total
              </span>
              <span className="font-body text-lg font-semibold tabular-nums">
                {formatINR(netSubtotal)}
              </span>
            </div>

            <Link
              href="/checkout"
              className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary py-3 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
