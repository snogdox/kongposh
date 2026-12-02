import type { Metadata } from "next";
import { EditorialArticle } from "@/components/EditorialArticle";

export const metadata: Metadata = {
  title: "Shipping & Valley Dispatch Policy",
};

export default function ShippingPolicyPage() {
  return (
    <EditorialArticle
      eyebrow="Logistics"
      title="Shipping & Kashmir Valley Dispatch"
      subtitle="Insured air-cargo shipping from Srinagar across India."
    >
      <p>
        <strong>Dispatch Timeline:</strong> Orders placed before 2:00 PM IST
        dispatch the same business day from our Srinagar facility.
      </p>
      <p>
        <strong>Estimated Delivery:</strong> 1–2 business days within Kashmir
        Valley, 3–4 days to Indian metro cities, and 4–6 days across rest of
        India. During winter highway or airport weather advisories, live
        notices are posted on the storefront top bar.
      </p>
      <p>
        <strong>Shipping Charges:</strong> Complimentary insured shipping on
        orders above ₹1,500 and on all Kashmir Valley pincodes; ₹120 flat fee
        below ₹1,500.
      </p>
    </EditorialArticle>
  );
}
