"use client";

import {
  CheckCircle2,
  Package,
  Printer,
  RotateCcw,
  Truck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatINR } from "@/lib/format";
import { useHydrated } from "@/lib/useHydrated";
import type { OrderStatus } from "@/lib/types";
import { useKongposhStore } from "@/store/useKongposhStore";

const TIMELINE_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "CONFIRMED", label: "Order Confirmed" },
  { status: "PACKED", label: "Packed in Srinagar" },
  { status: "SHIPPED", label: "Dispatched (Air)" },
  { status: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { status: "DELIVERED", label: "Delivered" },
];

export function OrderDetailClient({ orderNumber }: { orderNumber: string }) {
  const searchParams = useSearchParams();
  const justCreated = searchParams.get("created") === "1";
  const mounted = useHydrated();

  const orders = useKongposhStore((s) => s.orders);
  const updateOrderStatus = useKongposhStore((s) => s.updateOrderStatus);

  if (!mounted) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 font-body text-sm text-on-surface-variant">
        Loading order {orderNumber}...
      </div>
    );
  }

  const order = orders.find(
    (o) => o.number.toUpperCase() === orderNumber.toUpperCase()
  );

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-4">
        <h1 className="font-headline text-3xl text-on-surface">
          Order Not Found
        </h1>
        <p className="font-body text-sm text-on-surface-variant">
          We could not locate order <strong>{orderNumber}</strong>. Try{" "}
          <code>KP-2026-1042</code> or <code>KP-2026-1043</code>.
        </p>
        <Link
          href="/track-order"
          className="bg-primary text-on-primary px-5 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider"
        >
          Back to Order Tracker
        </Link>
      </div>
    );
  }

  const currentIdx = TIMELINE_STEPS.findIndex((s) => s.status === order.status);
  const isTerminalCancel =
    order.status === "CANCELLED" ||
    order.status === "RETURN_REQUESTED" ||
    order.status === "RETURNED" ||
    order.status === "REFUNDED";

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8">
      {justCreated && (
        <div className="border border-tertiary bg-surface-container p-4 rounded-xs flex items-start gap-3 no-print">
          <CheckCircle2 className="w-5 h-5 text-tertiary shrink-0 mt-0.5" />
          <div>
            <p className="font-title text-lg font-semibold text-on-surface">
              Shukriya! Your order {order.number} is confirmed.
            </p>
            <p className="font-body text-xs text-on-surface-variant mt-0.5">
              Your GST invoice ({order.invoiceNumber}) is ready below and
              dispatch tracking has been queued.
            </p>
          </div>
        </div>
      )}

      {/* Header & Print */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-outline pb-4 no-print">
        <div>
          <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
            Order #{order.number} •{" "}
            {new Date(order.createdAt).toLocaleDateString("en-IN", {
              dateStyle: "medium",
            })}
          </span>
          <h1 className="font-headline text-3xl text-on-surface mt-1">
            Status: {order.status.replace(/_/g, " ")}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 bg-walnut-deep text-on-walnut-deep px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save GST Invoice
          </button>

          {!isTerminalCancel &&
            order.status !== "DELIVERED" &&
            order.status !== "SHIPPED" && (
              <button
                type="button"
                onClick={() => updateOrderStatus(order.number, "CANCELLED")}
                className="inline-flex items-center gap-1.5 border border-outline px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider text-error hover:border-error cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel Order
              </button>
            )}

          {order.status === "DELIVERED" && (
            <button
              type="button"
              onClick={() =>
                updateOrderStatus(order.number, "RETURN_REQUESTED")
              }
              className="inline-flex items-center gap-1.5 border border-outline px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Request Return
            </button>
          )}
        </div>
      </div>

      {/* Shipment Timeline */}
      {!isTerminalCancel && (
        <section className="border border-outline rounded-xs p-5 bg-surface no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-title text-xl font-semibold flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" />
              Shipment Progress
            </h2>
            {order.shipment && (
              <span className="font-label text-xs text-on-surface-variant">
                {order.shipment.courier} • AWB:{" "}
                <strong className="text-on-surface">{order.shipment.awb}</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {TIMELINE_STEPS.map((step, idx) => {
              const reached = currentIdx >= idx;
              return (
                <div
                  key={step.status}
                  className={`p-3 border rounded-xs ${
                    reached
                      ? "border-tertiary bg-surface-container"
                      : "border-outline opacity-60"
                  }`}
                >
                  <p className="font-label text-[10px] uppercase tracking-wider text-tertiary">
                    Step {idx + 1}
                  </p>
                  <p className="font-body text-xs font-semibold text-on-surface mt-1">
                    {step.label}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Printable GST Tax Invoice */}
      <section className="border border-outline rounded-xs p-6 sm:p-8 bg-surface flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-outline pb-4">
          <div>
            <p className="font-display text-2xl tracking-[0.2em] uppercase text-on-surface font-semibold">
              KONGPOSH HERITAGE CRAFT
            </p>
            <p className="font-body text-xs text-on-surface-variant mt-1">
              Residency Road, Srinagar, Jammu &amp; Kashmir — 190001
            </p>
            <p className="font-body text-xs text-on-surface-variant">
              GSTIN: <strong>01AABCK4921M1Z4</strong> • State Code: 01 (J&amp;K)
            </p>
          </div>
          <div className="sm:text-right">
            <p className="font-label text-xs uppercase tracking-widest text-primary font-semibold">
              Tax Invoice
            </p>
            <p className="font-body text-sm font-semibold mt-1">
              {order.invoiceNumber}
            </p>
            <p className="font-body text-xs text-on-surface-variant">
              Order: {order.number} •{" "}
              {order.paymentMethod === "RAZORPAY"
                ? `Prepaid (${order.paymentRef ?? "Razorpay"})`
                : `Cash on Delivery (${order.paymentStatus})`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-body">
          <div className="border border-outline p-3.5 rounded-xs bg-surface-container/40">
            <p className="font-label uppercase tracking-wider text-on-surface-variant mb-1">
              Bill To / Ship To
            </p>
            <p className="font-semibold text-on-surface">
              {order.addressSnapshot.fullName}
            </p>
            <p>{order.addressSnapshot.line1}</p>
            {order.addressSnapshot.line2 && <p>{order.addressSnapshot.line2}</p>}
            <p>
              {order.addressSnapshot.city}, {order.addressSnapshot.state} —{" "}
              {order.addressSnapshot.pincode}
            </p>
            <p className="mt-1">Phone: {order.addressSnapshot.phone}</p>
          </div>

          <div className="border border-outline p-3.5 rounded-xs bg-surface-container/40">
            <p className="font-label uppercase tracking-wider text-on-surface-variant mb-1">
              Place of Supply &amp; Tax Jurisdiction
            </p>
            <p className="font-semibold text-on-surface">
              {order.addressSnapshot.state}
            </p>
            <p className="mt-1 text-on-surface-variant">
              {order.igstPaise > 0
                ? "Inter-State Supply (IGST applicable under Section 5 of IGST Act)"
                : "Intra-State J&K Supply (CGST + SGST applicable)"}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-body">
            <thead>
              <tr className="border-y border-outline bg-surface-container">
                <th className="py-2.5 px-3 font-label uppercase tracking-wider">
                  Item Description
                </th>
                <th className="py-2.5 px-3 font-label uppercase tracking-wider">
                  HSN
                </th>
                <th className="py-2.5 px-3 font-label uppercase tracking-wider text-right">
                  Qty
                </th>
                <th className="py-2.5 px-3 font-label uppercase tracking-wider text-right">
                  GST %
                </th>
                <th className="py-2.5 px-3 font-label uppercase tracking-wider text-right">
                  Amount (Incl. GST)
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.sku} className="border-b border-outline">
                  <td className="py-3 px-3">
                    <p className="font-semibold text-on-surface">
                      {item.titleSnapshot}
                    </p>
                    <p className="text-on-surface-variant">
                      Variant: {item.variantLabel} • SKU: {item.sku}
                    </p>
                  </td>
                  <td className="py-3 px-3 tabular-nums">{item.hsnCode}</td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {item.quantity}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {item.gstRate}%
                  </td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">
                    {formatINR(item.pricePaise * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-xs font-body">
          <div className="w-full sm:w-72 flex justify-between">
            <span className="text-on-surface-variant">Subtotal</span>
            <span className="tabular-nums">{formatINR(order.subtotalPaise)}</span>
          </div>
          {order.discountPaise > 0 && (
            <div className="w-full sm:w-72 flex justify-between text-tertiary">
              <span>Discount ({order.couponCode})</span>
              <span className="tabular-nums">
                -{formatINR(order.discountPaise)}
              </span>
            </div>
          )}
          {order.igstPaise > 0 ? (
            <div className="w-full sm:w-72 flex justify-between text-on-surface-variant">
              <span>Included IGST</span>
              <span className="tabular-nums">{formatINR(order.igstPaise)}</span>
            </div>
          ) : (
            <>
              <div className="w-full sm:w-72 flex justify-between text-on-surface-variant">
                <span>Included CGST</span>
                <span className="tabular-nums">
                  {formatINR(order.cgstPaise)}
                </span>
              </div>
              <div className="w-full sm:w-72 flex justify-between text-on-surface-variant">
                <span>Included SGST</span>
                <span className="tabular-nums">
                  {formatINR(order.sgstPaise)}
                </span>
              </div>
            </>
          )}
          <div className="w-full sm:w-72 flex justify-between">
            <span className="text-on-surface-variant">Shipping</span>
            <span className="tabular-nums">
              {order.shippingPaise === 0
                ? "Complimentary"
                : formatINR(order.shippingPaise)}
            </span>
          </div>
          <div className="w-full sm:w-72 flex justify-between border-t border-outline pt-2 mt-1 text-sm font-semibold">
            <span>Invoice Total</span>
            <span className="tabular-nums">{formatINR(order.totalPaise)}</span>
          </div>
        </div>
      </section>

      <div className="flex justify-between items-center text-xs no-print">
        <Link
          href="/track-order"
          className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary"
        >
          <Package className="w-3.5 h-3.5" />
          Track another order
        </Link>
        <Link href="/shop" className="text-primary hover:underline">
          Continue exploring Kongposh →
        </Link>
      </div>
    </div>
  );
}
