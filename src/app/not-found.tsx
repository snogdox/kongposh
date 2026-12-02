import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl mx-auto px-4 py-20 text-center flex flex-col items-center gap-4">
      <span className="font-label text-xs uppercase tracking-widest text-primary">
        Error 404
      </span>
      <h1 className="font-headline text-4xl text-on-surface">
        This Path Leads Beyond the Meadows
      </h1>
      <p className="font-body text-sm text-on-surface-variant">
        The page you requested could not be found. Return to the Kongposh
        collection to explore Pampore saffron, Kani Pashmina, and heritage
        crafts.
      </p>
      <div className="flex gap-3 pt-2">
        <Link
          href="/"
          className="bg-primary text-on-primary px-6 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider"
        >
          Return Home
        </Link>
        <Link
          href="/shop"
          className="border border-outline px-6 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface"
        >
          Browse Catalog
        </Link>
      </div>
    </div>
  );
}
