import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetailClient } from "@/components/OrderDetailClient";

export const metadata: Metadata = {
  title: "Order Details & GST Tax Invoice",
};

async function OrderRouteContent({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const { number } = await params;
  return <OrderDetailClient orderNumber={number} />;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 py-12 font-body text-sm text-on-surface-variant">
          Loading order details &amp; GST invoice...
        </div>
      }
    >
      <OrderRouteContent params={params} />
    </Suspense>
  );
}
