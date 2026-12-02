import type { Metadata } from "next";
import { EditorialArticle } from "@/components/EditorialArticle";

export const metadata: Metadata = {
  title: "Refund & Return Policy",
};

export default function RefundPolicyPage() {
  return (
    <EditorialArticle
      eyebrow="Patron Assurance"
      title="Returns, Exchanges & Refunds"
    >
      <p>
        <strong>Handicrafts &amp; Pashmina:</strong> Eligible for a 7-day
        unworn, unwashed return with intact GI hologram tags and original
        cedar-muslin wrap.
      </p>
      <p>
        <strong>Saffron &amp; Dry Fruits:</strong> Due to food safety norms,
        perishable jars and pouches are non-returnable once opened, unless the
        tamper seal arrived damaged or transit leakage occurred (covered 100% by
        instant replacement or refund).
      </p>
      <p>
        <strong>Refund Processing:</strong> Verified prepaid refunds are
        settled via Razorpay to the original UPI/card source within 5–7 working
        days.
      </p>
    </EditorialArticle>
  );
}
