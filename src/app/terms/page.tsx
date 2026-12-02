import type { Metadata } from "next";
import { EditorialArticle } from "@/components/EditorialArticle";

export const metadata: Metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  return (
    <EditorialArticle eyebrow="Legal" title="Terms of Service">
      <p>
        All prices displayed on Kongposh are in Indian Rupees (INR) inclusive
        of applicable GST. Handmade Pashmina weaves and hand-carved walnut
        timber carry natural artisanal variations that attest to single-craftsman
        provenance.
      </p>
      <p>
        Kongposh reserves the right to cancel unconfirmed Cash on Delivery
        orders or limit bulk quantities during peak autumn saffron harvest.
      </p>
    </EditorialArticle>
  );
}
