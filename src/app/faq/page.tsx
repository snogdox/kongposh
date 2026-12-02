import type { Metadata } from "next";
import { EditorialArticle } from "@/components/EditorialArticle";

export const metadata: Metadata = {
  title: "GI Authenticity & FAQ",
  description:
    "How to test Kashmiri Mongra saffron, verify GI Pashmina tags, COD limits, and shipping from Srinagar.",
};

const FAQS = [
  {
    q: "How can I verify Kongposh Pampore Mongra Saffron at home?",
    a: "Drop two strands into lukewarm water or milk. Authentic Mongra saffron slowly releases a luminous golden-yellow colour over 10–15 minutes while the crimson threads stay intact and deep red—never turning white or bleeding instant neon red dye.",
  },
  {
    q: "Do your Pashmina shawls carry official GI certification?",
    a: "Yes. Every hand-spun Kani and Sozni piece carries a tamper-evident GI Handloom #56 tag issued under the Craft Development Institute (CDI), Srinagar.",
  },
  {
    q: "How does Cash on Delivery (COD) confirmation work?",
    a: "To prevent spurious dispatches, COD orders (available up to ₹15,000 across eligible pincodes) require a quick 6-digit OTP verification at checkout.",
  },
  {
    q: "Will I receive a GST tax invoice?",
    a: "Yes. Every order generates a sequential GST invoice with HSN codes and CGST+SGST (within Jammu & Kashmir) or IGST (rest of India), downloadable from Track Order or My Account.",
  },
];

export default function FaqPage() {
  return (
    <EditorialArticle
      eyebrow="Authenticity & Patron Guide"
      title="Frequently Asked Questions"
      subtitle="Everything you need to know about GI verification, saffron testing, Pashmina care, and pan-India insured dispatch."
    >
      <div className="flex flex-col gap-4">
        {FAQS.map((item) => (
          <section
            key={item.q}
            className="border border-outline rounded-xs p-5 bg-surface-container/40"
          >
            <h2 className="font-title text-xl font-semibold text-on-surface">
              {item.q}
            </h2>
            <p className="text-on-surface-variant mt-2 text-xs sm:text-sm">
              {item.a}
            </p>
          </section>
        ))}
      </div>
    </EditorialArticle>
  );
}
