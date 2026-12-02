import type { Metadata } from "next";
import { EditorialArticle } from "@/components/EditorialArticle";

export const metadata: Metadata = {
  title: "Privacy Policy (DPDP Act 2023)",
};

export default function PrivacyPolicyPage() {
  return (
    <EditorialArticle
      eyebrow="Data Stewardship"
      title="Privacy Policy — DPDP Act 2023"
    >
      <p>
        Kongposh Heritage Craft Pvt. Ltd. collects only the minimum personal
        data (name, mobile number, email, and delivery address) strictly
        required to fulfill orders, verify Cash on Delivery via OTP, and issue
        statutory GST tax invoices.
      </p>
      <p>
        Payment card and UPI credentials are handled exclusively by
        PCI-DSS-compliant Razorpay Checkout and never touch Kongposh servers.
      </p>
      <p>
        Under India&apos;s Digital Personal Data Protection (DPDP) Act 2023,
        you may request access to or erasure of your personal records anytime
        from My Account or by emailing concierge@kongposh.in.
      </p>
    </EditorialArticle>
  );
}
