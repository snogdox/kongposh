"use client";

import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/useHydrated";
import { useKongposhStore } from "@/store/useKongposhStore";
import { CrocusMark } from "./KongposhLogo";

const NAV_LINKS = [
  { href: "/shop", label: "Catalog" },
  { href: "/shop/pampore-saffron", label: "Saffron" },
  { href: "/shop/kani-pashmina", label: "Pashmina" },
  { href: "/shop/dry-fruits", label: "Orchards" },
  { href: "/shop/walnut-crafts", label: "Woodwork" },
  { href: "/track-order", label: "Track Order" },
  { href: "/admin", label: "Admin" },
];

export function SiteHeader() {
  const mounted = useHydrated();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cart = useKongposhStore((s) => s.cart);
  const openCartDrawer = useKongposhStore((s) => s.openCartDrawer);
  const openSearch = useKongposhStore((s) => s.openSearch);
  const dispatchNotice = useKongposhStore((s) => s.dispatchNotice);
  const isAuthenticated = useKongposhStore((s) => s.user.isAuthenticated);
  const toastMessage = useKongposhStore((s) => s.toastMessage);

  const cartCount = mounted
    ? cart.reduce((sum, item) => sum + item.quantity, 0)
    : 2;

  return (
    <>
      {/* 1. Top Utility Bar */}
      <div className="bg-walnut-deep text-on-walnut-deep px-4 py-2 text-center border-b border-outline/20 no-print">
        <p className="font-label text-[11px] tracking-wide">
          {mounted && dispatchNotice.enabled
            ? dispatchNotice.message
            : "Complimentary Insured Shipping Across India • Cash on Delivery Available"}
        </p>
      </div>

      {/* 2. Sticky Editorial Header */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-outline no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Crocus Mark & Mobile Menu */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-on-surface hover:text-primary rounded-xs"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>

            <Link
              href="/"
              aria-label="Kongposh Home"
              className="inline-flex items-center gap-2.5 text-primary hover:opacity-85 transition-opacity"
            >
              <CrocusMark className="w-7 h-7" />
              <span className="font-display text-xl sm:text-2xl tracking-[0.2em] uppercase text-on-surface font-semibold">
                KONGPOSH
              </span>
            </Link>
          </div>

          {/* Center: Desktop Editorial Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="font-label text-xs uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Right: Store Utilities */}
          <nav
            aria-label="Store utilities"
            className="flex items-center gap-1 sm:gap-2"
          >
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search store"
              className="inline-flex items-center justify-center w-9 h-9 text-on-surface hover:text-primary rounded-xs transition-colors"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>

            <Link
              href={mounted && isAuthenticated ? "/account" : "/login"}
              aria-label="Account"
              className="inline-flex items-center justify-center w-9 h-9 text-on-surface hover:text-primary rounded-xs transition-colors"
            >
              <User className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </Link>

            <button
              type="button"
              onClick={openCartDrawer}
              aria-label={`Shopping bag with ${cartCount} items`}
              className="relative inline-flex items-center justify-center w-9 h-9 text-on-surface hover:text-primary rounded-xs transition-colors"
            >
              <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={1.75} />
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 bg-primary text-on-primary rounded-xs font-label text-[10px] font-semibold tabular-nums"
              >
                {cartCount}
              </span>
            </button>
          </nav>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-outline bg-surface px-4 py-4 flex flex-col gap-3"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="font-label text-xs uppercase tracking-widest text-on-surface hover:text-primary py-1"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-outline flex gap-4">
              <Link
                href="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="font-body text-xs text-on-surface-variant"
              >
                Our Provenance
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="font-body text-xs text-on-surface-variant"
              >
                Contact
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Editorial Toast Notification */}
      {mounted && toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-walnut-deep text-on-walnut-deep border border-secondary px-4 py-2.5 rounded-xs font-body text-xs shadow-sm no-print"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}
