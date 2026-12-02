import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { CartDrawer } from "@/components/CartDrawer";
import { SearchOverlay } from "@/components/SearchOverlay";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Kongposh — Kashmiri Saffron, Pashmina & Heritage Crafts",
    template: "%s | Kongposh Kashmir",
  },
  description:
    "Authentic GI-certified Pampore Mongra saffron, hand-spun Kani Pashmina, single-orchard Mamra almonds, and Srinagar walnut woodwork delivered across India.",
  keywords: [
    "Kashmiri saffron",
    "Pampore Mongra saffron",
    "Kani Pashmina",
    "Kashmiri Mamra almonds",
    "Kashmir walnut woodcraft",
    "GI certified Kashmiri products",
  ],
  openGraph: {
    title: "Kongposh — Kashmiri Saffron, Pashmina & Heritage Crafts",
    description:
      "From the Valley's High Meadows to Your Home. GI-certified saffron, hand-spun Pashmina, orchards, and walnut craft.",
    type: "website",
    locale: "en_IN",
    siteName: "Kongposh",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Kongposh Heritage Craft",
    url: "https://kongposh.in",
    description:
      "Authentic GI-certified Kashmiri saffron, Pashmina, dry fruits, and heritage handicrafts.",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Srinagar",
      addressRegion: "Jammu & Kashmir",
      postalCode: "190001",
      addressCountry: "IN",
    },
  };

  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${jakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-surface text-on-surface font-body selection:bg-primary selection:text-on-primary">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd),
          }}
        />
        <SiteHeader />
        <CartDrawer />
        <SearchOverlay />
        <main className="flex-1 flex flex-col">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
