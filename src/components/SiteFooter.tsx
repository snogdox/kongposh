import { MessageCircle } from "lucide-react";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="bg-walnut-deep text-on-walnut-deep border-t border-outline/20 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-on-walnut-deep/20 pb-6">
          <div>
            <p className="font-display text-2xl tracking-[0.2em] uppercase text-on-walnut-deep">
              KONGPOSH
            </p>
            <p className="font-body text-xs text-on-walnut-deep/75 mt-1">
              Srinagar • Pampore • New Delhi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://wa.me/919906000000?text=Adab%20Kongposh%2C%20I%20have%20a%20question%20about%20an%20order."
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 border border-tertiary bg-tertiary/30 text-on-walnut-deep px-3 py-1.5 rounded-xs font-label text-[11px] uppercase tracking-wider hover:bg-tertiary/50 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp Concierge
            </a>
            <span className="font-label text-[11px] uppercase tracking-widest border border-secondary px-2.5 py-1.5 rounded-xs text-on-walnut-deep">
              GI Registered
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div className="flex flex-col gap-2.5">
            <p className="font-label text-[11px] uppercase tracking-widest text-secondary">
              The Houses
            </p>
            <Link
              href="/shop/pampore-saffron"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Pampore Saffron
            </Link>
            <Link
              href="/shop/kani-pashmina"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Kani &amp; Pashmina
            </Link>
            <Link
              href="/shop/dry-fruits"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Mamra &amp; Walnuts
            </Link>
            <Link
              href="/shop/walnut-crafts"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Walnut Woodwork
            </Link>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="font-label text-[11px] uppercase tracking-widest text-secondary">
              Patron Care
            </p>
            <Link
              href="/track-order"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Track Order
            </Link>
            <Link
              href="/account"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              My Account &amp; GST Invoices
            </Link>
            <Link
              href="/faq"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              GI Authenticity &amp; FAQ
            </Link>
            <Link
              href="/contact"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Contact Concierge
            </Link>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="font-label text-[11px] uppercase tracking-widest text-secondary">
              Policies
            </p>
            <Link
              href="/shipping-policy"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Shipping &amp; Valley Dispatch
            </Link>
            <Link
              href="/refund-policy"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Returns &amp; Refunds
            </Link>
            <Link
              href="/privacy-policy"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Privacy Policy (DPDP 2023)
            </Link>
            <Link
              href="/terms"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Terms of Service
            </Link>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="font-label text-[11px] uppercase tracking-widest text-secondary">
              House &amp; Operations
            </p>
            <Link
              href="/about"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              About Kongposh
            </Link>
            <Link
              href="/admin"
              className="font-body text-xs text-on-walnut-deep/85 hover:underline underline-offset-4"
            >
              Admin Backoffice
            </Link>
          </div>
        </div>

        <div className="pt-6 border-t border-on-walnut-deep/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <p className="font-label text-[11px] text-on-walnut-deep/70">
            © 2026 Kongposh Heritage Craft Pvt. Ltd. • GSTIN: 01AABCK4921M1Z4
          </p>
          <p className="font-label text-[11px] text-on-walnut-deep/70">
            INR (₹) • Insured Pan-India Delivery
          </p>
        </div>
      </div>
    </footer>
  );
}
