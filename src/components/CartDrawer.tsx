"use client";

import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { COUPONS, PRODUCTS } from "@/data/catalog";
import {
  calculateCouponDiscount,
  FREE_SHIPPING_THRESHOLD_PAISE,
  formatINR,
} from "@/lib/format";
import { useKongposhStore } from "@/store/useKongposhStore";
import { SafeImage } from "./SafeImage";

export function CartDrawer() {
  const isOpen = useKongposhStore((s) => s.isCartDrawerOpen);
  const closeDrawer = useKongposhStore((s) => s.closeCartDrawer);
  const cart = useKongposhStore((s) => s.cart);
  const couponCode = useKongposhStore((s) => s.couponCode);
  const updateQuantity = useKongposhStore((s) => s.updateCartQuantity);
  const removeFromCart = useKongposhStore((s) => s.removeFromCart);
  const applyCoupon = useKongposhStore((s) => s.applyCoupon);
  const removeCoupon = useKongposhStore((s) => s.removeCoupon);

  const [couponInput, setCouponInput] = useState("");
  const [couponFeedback, setCouponFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (!isOpen) return null;

  const resolvedItems = cart
    .map((item) => {
      const product = PRODUCTS.find((p) => p.slug === item.productSlug);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) return null;
      return { ...item, product, variant };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotalPaise = resolvedItems.reduce(
    (sum, item) => sum + item.variant.pricePaise * item.quantity,
    0
  );
  const activeCoupon = COUPONS.find((c) => c.code === couponCode);
  const discountPaise = calculateCouponDiscount(subtotalPaise, activeCoupon);
  const netSubtotal = Math.max(0, subtotalPaise - discountPaise);
  const remainingForFreeShipping = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD_PAISE - netSubtotal
  );

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    const res = applyCoupon(couponInput);
    setCouponFeedback(res);
    if (res.ok) setCouponInput("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-walnut-deep/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <div className="fixed inset-0" onClick={closeDrawer} />
      <aside className="relative z-10 w-full max-w-md bg-surface border-l border-outline h-full flex flex-col">
        <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-primary" />
            <h2 className="font-title text-xl font-semibold text-on-surface">
              Your Heritage Bag
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close bag"
            className="w-8 h-8 inline-flex items-center justify-center border border-outline rounded-xs hover:border-on-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-surface-container border-b border-outline text-xs font-body text-on-surface-variant">
          {remainingForFreeShipping === 0 && resolvedItems.length > 0 ? (
            <span className="text-tertiary font-medium">
              Complimentary insured shipping unlocked across India.
            </span>
          ) : (
            <span>
              Add {formatINR(remainingForFreeShipping)} more for complimentary
              insured shipping.
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          {resolvedItems.length === 0 ? (
            <div className="py-16 text-center flex flex-col items-center gap-4">
              <ShoppingBag className="w-10 h-10 text-outline-variant" />
              <div>
                <p className="font-title text-xl text-on-surface">
                  Your bag is currently empty
                </p>
                <p className="font-body text-xs text-on-surface-variant mt-1">
                  Explore Pampore saffron, Kani pashmina, and Srinagar woodwork.
                </p>
              </div>
              <Link
                href="/shop"
                onClick={closeDrawer}
                className="bg-primary text-on-primary px-5 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider"
              >
                Explore the Harvest
              </Link>
            </div>
          ) : (
            resolvedItems.map(({ product, variant, quantity }) => (
              <div
                key={variant.id}
                className="flex gap-3 pb-4 border-b border-outline"
              >
                <Link
                  href={`/products/${product.slug}`}
                  onClick={closeDrawer}
                  className="relative w-20 h-20 shrink-0 bg-surface-container border border-outline rounded-xs overflow-hidden"
                >
                  <SafeImage
                    src={product.images[0].url}
                    alt={product.title}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </Link>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/products/${product.slug}`}
                        onClick={closeDrawer}
                        className="font-title text-base font-semibold text-on-surface hover:text-primary leading-snug block"
                      >
                        {product.title}
                      </Link>
                      <p className="font-label text-[11px] text-on-surface-variant uppercase tracking-wider mt-0.5">
                        {variant.label} • HSN {product.hsnCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(variant.id)}
                      aria-label={`Remove ${product.title}`}
                      className="text-on-surface-variant hover:text-error p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between mt-2">
                    <div className="inline-flex items-center border border-outline rounded-xs">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(variant.id, quantity - 1)
                        }
                        aria-label="Decrease quantity"
                        className="w-7 h-7 inline-flex items-center justify-center hover:bg-surface-container"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 font-label text-xs tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(variant.id, quantity + 1)
                        }
                        aria-label="Increase quantity"
                        className="w-7 h-7 inline-flex items-center justify-center hover:bg-surface-container"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="font-body text-sm font-semibold text-on-surface tabular-nums">
                      {formatINR(variant.pricePaise * quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {resolvedItems.length > 0 && (
          <div className="border-t border-outline p-5 bg-surface-container flex flex-col gap-3">
            {activeCoupon ? (
              <div className="flex items-center justify-between bg-surface border border-tertiary px-3 py-2 rounded-xs text-xs">
                <span className="text-tertiary font-medium">
                  Coupon <strong>{activeCoupon.code}</strong> applied (-
                  {formatINR(discountPaise)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeCoupon();
                    setCouponFeedback(null);
                  }}
                  className="text-on-surface-variant hover:text-error underline"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon (e.g. KASHMIR10)"
                  className="flex-1 bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body focus:outline-none focus:border-on-surface"
                />
                <button
                  type="submit"
                  className="bg-surface border border-outline px-3 py-2 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface"
                >
                  Apply
                </button>
              </form>
            )}

            {couponFeedback && !activeCoupon && (
              <p
                className={`text-xs ${
                  couponFeedback.ok ? "text-tertiary" : "text-error"
                }`}
              >
                {couponFeedback.message}
              </p>
            )}

            <div className="flex items-center justify-between text-sm pt-1">
              <span className="font-body text-on-surface-variant">
                Estimated Total (incl. GST)
              </span>
              <span className="font-body text-base font-semibold text-on-surface tabular-nums">
                {formatINR(netSubtotal)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="inline-flex items-center justify-center bg-surface border border-outline text-on-surface py-2.5 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface"
              >
                View Bag
              </Link>
              <Link
                href="/checkout"
                onClick={closeDrawer}
                className="inline-flex items-center justify-center bg-primary text-on-primary py-2.5 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90"
              >
                Checkout
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
