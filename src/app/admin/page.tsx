"use client";

import { AlertTriangle, Bell, CheckCircle2, Package, Tag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { COUPONS, PRODUCTS } from "@/data/catalog";
import { formatINR } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";
import { useHydrated } from "@/lib/useHydrated";
import { useKongposhStore } from "@/store/useKongposhStore";

const ADMIN_STATUSES: OrderStatus[] = [
  "COD_PENDING_CONFIRMATION",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
];

export default function AdminPage() {
  const mounted = useHydrated();

  const orders = useKongposhStore((s) => s.orders);
  const updateOrderStatus = useKongposhStore((s) => s.updateOrderStatus);
  const stockOverrides = useKongposhStore((s) => s.productStockOverrides);
  const updateVariantStock = useKongposhStore((s) => s.updateVariantStock);
  const dispatchNotice = useKongposhStore((s) => s.dispatchNotice);
  const setDispatchNotice = useKongposhStore((s) => s.setDispatchNotice);
  const showToast = useKongposhStore((s) => s.showToast);

  const [bannerEnabledOverride, setBannerEnabledOverride] = useState<boolean | null>(
    null
  );
  const [bannerTextOverride, setBannerTextOverride] = useState<string | null>(
    null
  );

  const bannerEnabled = bannerEnabledOverride ?? dispatchNotice.enabled;
  const bannerText = bannerTextOverride ?? dispatchNotice.message;

  if (!mounted) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 font-body text-sm text-on-surface-variant">
        Loading Kongposh Admin Operations...
      </div>
    );
  }

  const totalRevenuePaise = orders
    .filter((o) => o.status !== "CANCELLED" && o.status !== "REFUNDED")
    .reduce((sum, o) => sum + o.totalPaise, 0);

  const pendingCodCount = orders.filter(
    (o) => o.status === "COD_PENDING_CONFIRMATION"
  ).length;

  const allVariants = PRODUCTS.flatMap((p) =>
    p.variants.map((v) => ({
      productTitle: p.title,
      hsn: p.hsnCode,
      variant: v,
      liveStock: stockOverrides[v.id] ?? v.stock,
    }))
  );
  const lowStockCount = allVariants.filter((x) => x.liveStock <= 5).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8">
      <div className="border-b border-outline pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-label text-[11px] uppercase tracking-widest text-primary">
            Cloud-Hosted Operations • Srinagar &amp; Delhi
          </span>
          <h1 className="font-headline text-3xl sm:text-4xl text-on-surface mt-1">
            Kongposh Admin Console
          </h1>
          <p className="font-body text-xs text-on-surface-variant mt-1">
            Interactive storefront operations preview: manage orders, inventory,
            and live Kashmir Valley weather/dispatch notices.
          </p>
        </div>
        <span className="font-label text-[11px] uppercase tracking-wider px-3 py-1.5 border border-tertiary text-tertiary rounded-xs">
          Role: Store Manager (Demo)
        </span>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-outline rounded-xs p-4 bg-surface">
          <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Gross Sales
          </p>
          <p className="font-headline text-2xl sm:text-3xl text-on-surface mt-1 tabular-nums">
            {formatINR(totalRevenuePaise)}
          </p>
        </div>
        <div className="border border-outline rounded-xs p-4 bg-surface">
          <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Total Orders
          </p>
          <p className="font-headline text-2xl sm:text-3xl text-on-surface mt-1 tabular-nums">
            {orders.length}
          </p>
        </div>
        <div className="border border-outline rounded-xs p-4 bg-surface">
          <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            COD Pending Confirm
          </p>
          <p className="font-headline text-2xl sm:text-3xl text-primary mt-1 tabular-nums">
            {pendingCodCount}
          </p>
        </div>
        <div className="border border-outline rounded-xs p-4 bg-surface">
          <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Low Stock SKUs (≤5)
          </p>
          <p className="font-headline text-2xl sm:text-3xl text-secondary mt-1 tabular-nums">
            {lowStockCount}
          </p>
        </div>
      </div>

      {/* Kashmir Valley Dispatch / Weather Notice Control (Section 13) */}
      <section className="border border-outline rounded-xs p-5 bg-surface-container/60 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-title text-xl font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4 text-primary" />
            Kashmir Valley Weather / Dispatch Banner
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-body cursor-pointer">
            <input
              type="checkbox"
              checked={bannerEnabled}
              onChange={(e) => setBannerEnabledOverride(e.target.checked)}
              className="accent-tertiary"
            />
            Show on storefront top bar
          </label>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={bannerText}
            onChange={(e) => setBannerTextOverride(e.target.value)}
            className="flex-1 bg-surface border border-outline px-3 py-2 rounded-xs text-xs font-body"
          />
          <button
            type="button"
            onClick={() => {
              setDispatchNotice(bannerEnabled, bannerText);
              showToast("Storefront dispatch banner updated");
            }}
            className="bg-walnut-deep text-on-walnut-deep px-5 py-2 rounded-xs font-label text-xs uppercase tracking-wider cursor-pointer"
          >
            Publish Notice
          </button>
        </div>
      </section>

      {/* Order Fulfillment Table */}
      <section className="border border-outline rounded-xs bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
          <h2 className="font-title text-xl font-semibold flex items-center gap-2">
            <Package className="w-4 h-4 text-primary" />
            Order Management &amp; Shiprocket Queue
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-body">
            <thead>
              <tr className="border-b border-outline bg-surface-container">
                <th className="py-3 px-4 font-label uppercase tracking-wider">
                  Order
                </th>
                <th className="py-3 px-4 font-label uppercase tracking-wider">
                  Customer &amp; City
                </th>
                <th className="py-3 px-4 font-label uppercase tracking-wider">
                  Payment
                </th>
                <th className="py-3 px-4 font-label uppercase tracking-wider">
                  Total
                </th>
                <th className="py-3 px-4 font-label uppercase tracking-wider">
                  Fulfillment Status
                </th>
                <th className="py-3 px-4 font-label uppercase tracking-wider">
                  Invoice
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((ord) => (
                <tr key={ord.id} className="border-b border-outline">
                  <td className="py-3 px-4 font-semibold text-primary">
                    <Link href={`/orders/${ord.number}`} className="hover:underline">
                      {ord.number}
                    </Link>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-on-surface">
                      {ord.addressSnapshot.fullName}
                    </p>
                    <p className="text-on-surface-variant">
                      {ord.addressSnapshot.city}, {ord.addressSnapshot.pincode}
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    {ord.paymentMethod} ({ord.paymentStatus})
                  </td>
                  <td className="py-3 px-4 font-semibold tabular-nums">
                    {formatINR(ord.totalPaise)}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      aria-label={`Status for ${ord.number}`}
                      value={ord.status}
                      onChange={(e) =>
                        updateOrderStatus(
                          ord.number,
                          e.target.value as OrderStatus
                        )
                      }
                      className="bg-surface border border-outline px-2 py-1.5 rounded-xs text-xs"
                    >
                      {ADMIN_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <Link
                      href={`/orders/${ord.number}`}
                      className="underline text-on-surface hover:text-primary"
                    >
                      {ord.invoiceNumber}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inventory & Coupons Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 border border-outline rounded-xs bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-outline">
            <h2 className="font-title text-xl font-semibold">
              SKU Inventory &amp; Low-Stock Alerts
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-body">
              <thead>
                <tr className="border-b border-outline bg-surface-container">
                  <th className="py-2.5 px-4 font-label uppercase">Product / SKU</th>
                  <th className="py-2.5 px-4 font-label uppercase">Price</th>
                  <th className="py-2.5 px-4 font-label uppercase">Stock</th>
                  <th className="py-2.5 px-4 font-label uppercase">Alert</th>
                </tr>
              </thead>
              <tbody>
                {allVariants.map(({ productTitle, variant, liveStock }) => (
                  <tr key={variant.id} className="border-b border-outline">
                    <td className="py-2.5 px-4">
                      <p className="font-medium text-on-surface">
                        {productTitle} ({variant.label})
                      </p>
                      <p className="text-on-surface-variant">{variant.sku}</p>
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {formatINR(variant.pricePaise)}
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="number"
                        min={0}
                        value={liveStock}
                        onChange={(e) =>
                          updateVariantStock(variant.id, Number(e.target.value))
                        }
                        className="w-16 bg-surface border border-outline px-2 py-1 rounded-xs tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      {liveStock <= 5 ? (
                        <span className="inline-flex items-center gap-1 text-error font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-tertiary">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Healthy
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 border border-outline rounded-xs p-5 bg-surface flex flex-col gap-3">
          <h2 className="font-title text-xl font-semibold flex items-center gap-2 border-b border-outline pb-2">
            <Tag className="w-4 h-4 text-primary" />
            Active Coupons
          </h2>
          {COUPONS.map((c) => (
            <div
              key={c.code}
              className="border border-outline rounded-xs p-3 bg-surface-container/40 text-xs"
            >
              <p className="font-label font-semibold text-primary tracking-wider">
                {c.code}
              </p>
              <p className="font-body text-on-surface-variant mt-0.5">
                {c.description}
              </p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
