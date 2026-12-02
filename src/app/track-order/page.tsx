"use client";

import { ArrowRight, PackageSearch } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatINR } from "@/lib/format";
import { useHydrated } from "@/lib/useHydrated";
import { useKongposhStore } from "@/store/useKongposhStore";

export default function TrackOrderPage() {
  const router = useRouter();
  const [orderNum, setOrderNum] = useState("");
  const mounted = useHydrated();
  const orders = useKongposhStore((s) => s.orders);

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderNum.trim()) return;
    router.push(`/orders/${encodeURIComponent(orderNum.trim().toUpperCase())}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-8">
      <div className="border-b border-outline pb-4">
        <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
          Shiprocket Air &amp; Valley Dispatch
        </span>
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface mt-1">
          Track Your Order
        </h1>
        <p className="font-body text-sm text-on-surface-variant mt-2">
          Enter your Kongposh order reference to inspect real-time courier
          progress and download your GST tax invoice.
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="border border-outline rounded-xs p-5 bg-surface-container flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <PackageSearch className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={orderNum}
            onChange={(e) => setOrderNum(e.target.value)}
            placeholder="Enter Order ID (e.g. KP-2026-1042)"
            className="w-full bg-surface border border-outline pl-9 pr-3 py-2.5 rounded-xs text-sm font-body"
          />
        </div>
        <button
          type="submit"
          className="bg-primary text-on-primary px-6 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 cursor-pointer"
        >
          Track Shipment
        </button>
      </form>

      {mounted && (
        <div className="flex flex-col gap-3">
          <h2 className="font-title text-xl font-semibold text-on-surface">
            Recent Dispatches on This Device
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {orders.slice(0, 4).map((ord) => (
              <Link
                key={ord.id}
                href={`/orders/${ord.number}`}
                className="border border-outline rounded-xs p-4 bg-surface hover:border-secondary transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-label text-xs uppercase tracking-wider text-primary font-semibold">
                    {ord.number}
                  </p>
                  <p className="font-body text-xs text-on-surface mt-1">
                    {ord.addressSnapshot.fullName} • {ord.addressSnapshot.city}
                  </p>
                  <p className="font-body text-[11px] text-on-surface-variant mt-0.5">
                    {ord.status.replace(/_/g, " ")} • {formatINR(ord.totalPaise)}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
