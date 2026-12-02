"use client";

import { Heart, LogOut, MapPin, Package, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ProductCard } from "@/components/ProductCard";
import { useHydrated } from "@/lib/useHydrated";
import { PRODUCTS } from "@/data/catalog";
import { INDIAN_STATES, formatINR } from "@/lib/format";
import { useKongposhStore } from "@/store/useKongposhStore";

export default function AccountPage() {
  const mounted = useHydrated();
  const [tab, setTab] = useState<"orders" | "addresses" | "wishlist">("orders");
  const [newCity, setNewCity] = useState("");
  const [newLine1, setNewLine1] = useState("");
  const [newState, setNewState] = useState("Jammu & Kashmir");
  const [newPincode, setNewPincode] = useState("");

  const user = useKongposhStore((s) => s.user);
  const orders = useKongposhStore((s) => s.orders);
  const wishlist = useKongposhStore((s) => s.wishlist);
  const logoutUser = useKongposhStore((s) => s.logoutUser);
  const addAddress = useKongposhStore((s) => s.addAddress);
  const removeAddress = useKongposhStore((s) => s.removeAddress);
  const showToast = useKongposhStore((s) => s.showToast);

  if (!mounted) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 font-body text-sm text-on-surface-variant">
        Loading your patron account...
      </div>
    );
  }

  const wishlistedProducts = PRODUCTS.filter((p) => wishlist.includes(p.slug));

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLine1.trim() || !newCity.trim() || !/^[1-9][0-9]{5}$/.test(newPincode)) {
      showToast("Enter valid street, city, and 6-digit pincode.");
      return;
    }
    addAddress({
      id: `addr-${Date.now()}`,
      fullName: user.name || "Kongposh Patron",
      phone: user.phone || "+91 98112 44019",
      email: user.email || "patron@kongposh.in",
      line1: newLine1.trim(),
      city: newCity.trim(),
      state: newState,
      pincode: newPincode,
    });
    setNewLine1("");
    setNewCity("");
    setNewPincode("");
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8">
      <div className="border-b border-outline pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
            Patron Dashboard
          </span>
          <h1 className="font-headline text-3xl text-on-surface mt-1">
            {user.isAuthenticated ? user.name : "Guest Patron"}
          </h1>
          <p className="font-body text-xs text-on-surface-variant mt-0.5">
            {user.isAuthenticated
              ? `${user.phone} • ${user.email}`
              : "Sign in with OTP to sync addresses & orders across sessions."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user.isAuthenticated ? (
            <button
              type="button"
              onClick={logoutUser}
              className="inline-flex items-center gap-1.5 border border-outline px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          ) : (
            <Link
              href="/login"
              className="bg-primary text-on-primary px-5 py-2 rounded-xs font-label text-xs uppercase tracking-wider"
            >
              Sign In with OTP
            </Link>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-outline pb-3">
        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider border ${
            tab === "orders"
              ? "bg-walnut-deep text-on-walnut-deep border-walnut-deep"
              : "bg-surface border-outline text-on-surface-variant"
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Orders ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("addresses")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider border ${
            tab === "addresses"
              ? "bg-walnut-deep text-on-walnut-deep border-walnut-deep"
              : "bg-surface border-outline text-on-surface-variant"
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          Addresses ({user.addresses.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("wishlist")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider border ${
            tab === "wishlist"
              ? "bg-walnut-deep text-on-walnut-deep border-walnut-deep"
              : "bg-surface border-outline text-on-surface-variant"
          }`}
        >
          <Heart className="w-3.5 h-3.5" />
          Wishlist ({wishlistedProducts.length})
        </button>
      </div>

      {tab === "orders" && (
        <div className="flex flex-col gap-4">
          {orders.map((ord) => (
            <article
              key={ord.id}
              className="border border-outline rounded-xs p-5 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-label text-xs uppercase tracking-wider font-semibold text-primary">
                    {ord.number}
                  </span>
                  <span className="px-2 py-0.5 border border-tertiary text-tertiary rounded-xs font-label text-[10px] uppercase">
                    {ord.status.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="font-body text-xs text-on-surface mt-1.5">
                  {ord.items.map((i) => `${i.titleSnapshot} (${i.variantLabel})`).join(", ")}
                </p>
                <p className="font-body text-xs text-on-surface-variant mt-1">
                  Delivering to {ord.addressSnapshot.city},{" "}
                  {ord.addressSnapshot.state} • Total:{" "}
                  <strong>{formatINR(ord.totalPaise)}</strong>
                </p>
              </div>
              <Link
                href={`/orders/${ord.number}`}
                className="border border-outline px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface text-center shrink-0"
              >
                Track &amp; GST Invoice
              </Link>
            </article>
          ))}
        </div>
      )}

      {tab === "addresses" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 flex flex-col gap-3">
            {user.addresses.map((addr) => (
              <div
                key={addr.id}
                className="border border-outline rounded-xs p-4 bg-surface flex items-start justify-between gap-3"
              >
                <div className="text-xs font-body">
                  <p className="font-semibold text-on-surface">
                    {addr.fullName}
                  </p>
                  <p className="text-on-surface-variant mt-1">{addr.line1}</p>
                  <p className="text-on-surface-variant">
                    {addr.city}, {addr.state} — {addr.pincode}
                  </p>
                  <p className="text-on-surface-variant mt-1">{addr.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeAddress(addr.id)}
                  aria-label="Remove address"
                  className="text-on-surface-variant hover:text-error p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="lg:col-span-5 border border-outline rounded-xs p-4 bg-surface-container/60 flex flex-col gap-3"
          >
            <h2 className="font-title text-lg font-semibold">
              Add New Address
            </h2>
            <input
              type="text"
              value={newLine1}
              onChange={(e) => setNewLine1(e.target.value)}
              placeholder="House / Street address"
              className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs"
            />
            <input
              type="text"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="City"
              className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs"
            />
            <select
              value={newState}
              onChange={(e) => setNewState(e.target.value)}
              className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={6}
              value={newPincode}
              onChange={(e) => setNewPincode(e.target.value.replace(/\D/g, ""))}
              placeholder="6-digit Pincode"
              className="bg-surface border border-outline px-3 py-2 rounded-xs text-xs tabular-nums"
            />
            <button
              type="submit"
              className="bg-walnut-deep text-on-walnut-deep py-2.5 rounded-xs font-label text-xs uppercase tracking-wider"
            >
              Save Address
            </button>
          </form>
        </div>
      )}

      {tab === "wishlist" && (
        <div>
          {wishlistedProducts.length === 0 ? (
            <p className="font-body text-sm text-on-surface-variant">
              No saved items yet. Tap the heart icon on any product to save it
              here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlistedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* DPDP Act 2023 Data Control Note */}
      <div className="border-t border-outline pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-on-surface-variant">
        <span>
          DPDP Act 2023 Compliance: Your personal data is stored locally in this
          frontend preview.
        </span>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem("kongposh-store-v1");
            showToast("Local personal data cleared.");
          }}
          className="underline hover:text-error cursor-pointer"
        >
          Request Data Erasure
        </button>
      </div>
    </div>
  );
}
