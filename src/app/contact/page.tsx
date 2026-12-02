"use client";

import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { EditorialArticle } from "@/components/EditorialArticle";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);

  return (
    <EditorialArticle
      eyebrow="Concierge & Grievance"
      title="Contact Kongposh"
      subtitle="Reach our Srinagar dispatch desk or New Delhi patronage team for bulk gifting, GI certificates, or order assistance."
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-outline p-5 rounded-xs bg-surface-container/50 flex flex-col gap-3 text-xs">
          <h2 className="font-title text-xl font-semibold text-on-surface">
            Registered Studios
          </h2>
          <p>
            <strong>Srinagar Cellar &amp; Dispatch:</strong> 14 Residency Road,
            Srinagar, Jammu &amp; Kashmir — 190001
          </p>
          <p>
            <strong>Pampore Procurement:</strong> Lethpora Saffron Cooperative,
            Pulwama — 192121
          </p>
          <p>
            <strong>Email:</strong> concierge@kongposh.in •{" "}
            <strong>Grievance Officer:</strong> Tariq Ahmad (Mon–Sat, 10 AM –
            6 PM IST)
          </p>
          <a
            href="https://wa.me/919906000000"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center justify-center gap-2 bg-tertiary text-on-tertiary px-4 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider w-fit"
          >
            <MessageCircle className="w-4 h-4" />
            Chat on WhatsApp
          </a>
        </div>

        <div className="border border-outline p-5 rounded-xs bg-surface">
          {submitted ? (
            <p className="text-tertiary font-medium">
              Thank you — your message has been logged. Our Srinagar concierge
              will reply within 1 business day.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSubmitted(true);
              }}
              className="flex flex-col gap-3"
            >
              <h2 className="font-title text-xl font-semibold">
                Send a Note
              </h2>
              <input
                type="text"
                required
                placeholder="Your Name"
                className="border border-outline px-3 py-2 rounded-xs text-xs"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                className="border border-outline px-3 py-2 rounded-xs text-xs"
              />
              <textarea
                required
                rows={4}
                placeholder="Order number, gifting enquiry, or product question..."
                className="border border-outline px-3 py-2 rounded-xs text-xs"
              />
              <button
                type="submit"
                className="bg-primary text-on-primary py-2.5 rounded-xs font-label text-xs uppercase tracking-wider cursor-pointer"
              >
                Send Message
              </button>
            </form>
          )}
        </div>
      </div>
    </EditorialArticle>
  );
}
