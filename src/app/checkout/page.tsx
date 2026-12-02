"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Lock, ShieldCheck, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useHydrated } from "@/lib/useHydrated";
import { z } from "zod";
import { COUPONS, PRODUCTS } from "@/data/catalog";
import {
  COD_LIMIT_PAISE,
  INDIAN_STATES,
  calculateCouponDiscount,
  calculateGstBreakdown,
  checkPincodeServiceability,
  createOrderMetadata,
  formatINR,
} from "@/lib/format";
import type { Order, PaymentMethod } from "@/lib/types";
import { useKongposhStore } from "@/store/useKongposhStore";

const checkoutSchema = z.object({
  fullName: z.string().min(2, "Enter recipient's full name"),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z.string().email("Enter a valid email for GST invoice delivery"),
  line1: z.string().min(5, "Enter street / house address"),
  line2: z.string().optional(),
  city: z.string().min(2, "Enter city or town"),
  state: z.string().min(2, "Select state / UT"),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit pincode"),
  dpdpConsent: z.literal(true, {
    message: "Please confirm consent for order & delivery processing",
  }),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

export default function CheckoutPage() {
  const router = useRouter();
  const mounted = useHydrated();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("RAZORPAY");
  const [razorpayModalOpen, setRazorpayModalOpen] = useState(false);
  const [razorpayTab, setRazorpayTab] = useState<"UPI" | "CARD" | "NETBANKING">(
    "UPI"
  );
  const [codOtpModalOpen, setCodOtpModalOpen] = useState(false);
  const [codOtpInput, setCodOtpInput] = useState("");
  const [codOtpSent, setCodOtpSent] = useState(false);
  const [pendingValues, setPendingValues] = useState<CheckoutFormValues | null>(
    null
  );

  const cart = useKongposhStore((s) => s.cart);
  const couponCode = useKongposhStore((s) => s.couponCode);
  const user = useKongposhStore((s) => s.user);
  const placeOrder = useKongposhStore((s) => s.placeOrder);
  const showToast = useKongposhStore((s) => s.showToast);

  const defaultAddr = user.addresses[0];

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: defaultAddr?.fullName ?? "",
      phone: defaultAddr?.phone.replace(/\D/g, "").slice(-10) ?? "",
      email: defaultAddr?.email ?? "",
      line1: defaultAddr?.line1 ?? "",
      line2: defaultAddr?.line2 ?? "",
      city: defaultAddr?.city ?? "Srinagar",
      state: defaultAddr?.state ?? "Jammu & Kashmir",
      pincode: defaultAddr?.pincode ?? "190001",
      dpdpConsent: true,
    },
  });

  const watchedPincode = useWatch({ control, name: "pincode" });
  const watchedState = useWatch({ control, name: "state" });

  const resolvedItems = useMemo(() => {
    return cart
      .map((item) => {
        const product = PRODUCTS.find((p) => p.slug === item.productSlug);
        const variant = product?.variants.find((v) => v.id === item.variantId);
        if (!product || !variant) return null;
        return { ...item, product, variant };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart]);

  const subtotalPaise = resolvedItems.reduce(
    (sum, item) => sum + item.variant.pricePaise * item.quantity,
    0
  );
  const activeCoupon = COUPONS.find((c) => c.code === couponCode);
  const discountPaise = calculateCouponDiscount(subtotalPaise, activeCoupon);
  const netMerchandise = Math.max(0, subtotalPaise - discountPaise);

  const serviceability = checkPincodeServiceability(
    watchedPincode || "",
    netMerchandise
  );
  const shippingPaise = serviceability.serviceable
    ? serviceability.shippingPaise
    : 0;
  const totalPaise = netMerchandise + shippingPaise;

  const gstBreakdown = calculateGstBreakdown(
    resolvedItems.map((r) => ({
      pricePaise: r.variant.pricePaise,
      quantity: r.quantity,
      gstRate: r.product.gstRate,
    })),
    discountPaise,
    watchedState || "Delhi"
  );

  const codEligible =
    serviceability.serviceable &&
    serviceability.codAvailable &&
    totalPaise <= COD_LIMIT_PAISE;

  const effectivePaymentMethod: PaymentMethod = codEligible
    ? paymentMethod
    : "RAZORPAY";

  if (!mounted) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 font-body text-sm text-on-surface-variant">
        Preparing checkout...
      </div>
    );
  }

  if (resolvedItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-4">
        <h1 className="font-headline text-3xl text-on-surface">
          Your bag is empty
        </h1>
        <p className="font-body text-sm text-on-surface-variant">
          Add an authentic Kashmiri product before proceeding to checkout.
        </p>
        <Link
          href="/shop"
          className="bg-primary text-on-primary px-6 py-3 rounded-xs font-label text-xs uppercase tracking-wider"
        >
          Explore Catalog
        </Link>
      </div>
    );
  }

  const finalizeOrder = (
    values: CheckoutFormValues,
    method: PaymentMethod,
    paymentRef?: string
  ) => {
    const meta = createOrderMetadata();

    const newOrder: Order = {
      id: meta.id,
      number: meta.orderNumber,
      createdAt: meta.createdAt,
      addressSnapshot: {
        id: meta.addressId,
        fullName: values.fullName,
        phone: `+91 ${values.phone}`,
        email: values.email,
        line1: values.line1,
        line2: values.line2,
        city: values.city,
        state: values.state,
        pincode: values.pincode,
      },
      items: resolvedItems.map((r) => ({
        productSlug: r.product.slug,
        variantId: r.variant.id,
        sku: r.variant.sku,
        titleSnapshot: r.product.title,
        variantLabel: r.variant.label,
        pricePaise: r.variant.pricePaise,
        quantity: r.quantity,
        gstRate: r.product.gstRate,
        hsnCode: r.product.hsnCode,
        image: r.product.images[0].url,
      })),
      status: "CONFIRMED",
      paymentMethod: method,
      paymentStatus: method === "RAZORPAY" ? "PAID" : "COD_DUE",
      paymentRef,
      couponCode: activeCoupon?.code,
      subtotalPaise,
      discountPaise,
      cgstPaise: gstBreakdown.cgstPaise,
      sgstPaise: gstBreakdown.sgstPaise,
      igstPaise: gstBreakdown.igstPaise,
      shippingPaise,
      totalPaise,
      invoiceNumber: meta.invoiceNumber,
      shipment: {
        courier: "Shiprocket • BlueDart Air (Queued)",
        awb: meta.awb,
        estimatedDelivery: serviceability.estimatedDays,
      },
    };

    placeOrder(newOrder);
    router.push(`/orders/${meta.orderNumber}?created=1`);
  };

  const onSubmit = (values: CheckoutFormValues) => {
    if (!serviceability.serviceable) {
      showToast("Please enter a serviceable Indian pincode.");
      return;
    }
    setPendingValues(values);
    if (effectivePaymentMethod === "RAZORPAY") {
      setRazorpayModalOpen(true);
    } else {
      setCodOtpSent(true);
      setCodOtpInput("482910");
      setCodOtpModalOpen(true);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="border-b border-outline pb-4 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
            Encrypted Checkout • Guest or Patron
          </span>
          <h1 className="font-headline text-3xl sm:text-4xl text-on-surface mt-1">
            Dispatch &amp; Payment
          </h1>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
          <Lock className="w-3.5 h-3.5 text-tertiary" />
          No card data touches Kongposh servers
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        {/* Left: Shipping Address & Payment */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {user.addresses.length > 0 && (
            <div className="border border-outline rounded-xs p-4 bg-surface-container/60 flex flex-wrap items-center justify-between gap-2">
              <span className="font-body text-xs text-on-surface-variant">
                Saved address available:{" "}
                <strong className="text-on-surface">
                  {user.addresses[0].fullName}, {user.addresses[0].city} (
                  {user.addresses[0].pincode})
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  const a = user.addresses[0];
                  setValue("fullName", a.fullName);
                  setValue("phone", a.phone.replace(/\D/g, "").slice(-10));
                  setValue("email", a.email);
                  setValue("line1", a.line1);
                  setValue("line2", a.line2 ?? "");
                  setValue("city", a.city);
                  setValue("state", a.state);
                  setValue("pincode", a.pincode);
                }}
                className="font-label text-xs uppercase tracking-wider text-primary underline"
              >
                Use Saved Address
              </button>
            </div>
          )}

          <section className="border border-outline rounded-xs p-5 bg-surface flex flex-col gap-4">
            <h2 className="font-title text-xl font-semibold text-on-surface border-b border-outline pb-2">
              1. Delivery Coordinates
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                  Full Name *
                </label>
                <input
                  {...register("fullName")}
                  className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm"
                />
                {errors.fullName && (
                  <p className="text-xs text-error mt-1">
                    {errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                  Mobile Number (10 digits) *
                </label>
                <input
                  {...register("phone")}
                  maxLength={10}
                  inputMode="numeric"
                  className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm tabular-nums"
                />
                {errors.phone && (
                  <p className="text-xs text-error mt-1">
                    {errors.phone.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                Email (for GST Tax Invoice &amp; Tracking) *
              </label>
              <input
                {...register("email")}
                type="email"
                className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm"
              />
              {errors.email && (
                <p className="text-xs text-error mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                Address Line 1 *
              </label>
              <input
                {...register("line1")}
                className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm"
              />
              {errors.line1 && (
                <p className="text-xs text-error mt-1">{errors.line1.message}</p>
              )}
            </div>

            <div>
              <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                Landmark / Apartment (Optional)
              </label>
              <input
                {...register("line2")}
                className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                  City / District *
                </label>
                <input
                  {...register("city")}
                  className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm"
                />
                {errors.city && (
                  <p className="text-xs text-error mt-1">{errors.city.message}</p>
                )}
              </div>

              <div>
                <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                  State / UT *
                </label>
                <select
                  {...register("state")}
                  className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                  Pincode *
                </label>
                <input
                  {...register("pincode")}
                  maxLength={6}
                  inputMode="numeric"
                  className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-sm tabular-nums"
                />
                {errors.pincode && (
                  <p className="text-xs text-error mt-1">
                    {errors.pincode.message}
                  </p>
                )}
              </div>
            </div>

            {serviceability.valid && (
              <div className="p-3 bg-surface-container border border-outline rounded-xs text-xs">
                {serviceability.serviceable ? (
                  <p className="text-tertiary font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {serviceability.regionLabel} • Est.{" "}
                    {serviceability.estimatedDays} •{" "}
                    {serviceability.isIntraStateJK
                      ? "Intra-State J&K (CGST + SGST)"
                      : "Inter-State (IGST)"}
                  </p>
                ) : (
                  <p className="text-error">{serviceability.advisory}</p>
                )}
              </div>
            )}
          </section>

          <section className="border border-outline rounded-xs p-5 bg-surface flex flex-col gap-4">
            <h2 className="font-title text-xl font-semibold text-on-surface border-b border-outline pb-2">
              2. Payment Method
            </h2>

            <label
              className={`border rounded-xs p-4 flex items-start gap-3 cursor-pointer ${
                effectivePaymentMethod === "RAZORPAY"
                  ? "border-on-surface bg-surface-container/60"
                  : "border-outline"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                checked={effectivePaymentMethod === "RAZORPAY"}
                onChange={() => setPaymentMethod("RAZORPAY")}
                className="mt-1 accent-primary"
              />
              <div className="flex-1">
                <p className="font-title text-lg font-semibold text-on-surface">
                  UPI / Cards / NetBanking (Razorpay)
                </p>
                <p className="font-body text-xs text-on-surface-variant mt-0.5">
                  Instant confirmation via Google Pay, PhonePe, Paytm UPI,
                  Visa/Mastercard/RuPay, or NetBanking.
                </p>
              </div>
            </label>

            <label
              className={`border rounded-xs p-4 flex items-start gap-3 ${
                codEligible
                  ? "cursor-pointer"
                  : "opacity-55 cursor-not-allowed"
              } ${
                effectivePaymentMethod === "COD"
                  ? "border-on-surface bg-surface-container/60"
                  : "border-outline"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                disabled={!codEligible}
                checked={effectivePaymentMethod === "COD"}
                onChange={() => setPaymentMethod("COD")}
                className="mt-1 accent-primary"
              />
              <div className="flex-1">
                <p className="font-title text-lg font-semibold text-on-surface">
                  Cash on Delivery (OTP Verified)
                </p>
                <p className="font-body text-xs text-on-surface-variant mt-0.5">
                  {codEligible
                    ? "Requires quick SMS/WhatsApp OTP confirmation before dispatch."
                    : `COD is unavailable for orders above ${formatINR(
                        COD_LIMIT_PAISE
                      )} or high-altitude Ladakh corridors.`}
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 text-xs font-body text-on-surface-variant pt-1">
              <input
                type="checkbox"
                {...register("dpdpConsent")}
                className="mt-0.5 accent-tertiary"
              />
              <span>
                I consent to Kongposh processing my delivery and tax-invoice
                details in accordance with India&apos;s DPDP Act 2023.
              </span>
            </label>
            {errors.dpdpConsent && (
              <p className="text-xs text-error">
                {errors.dpdpConsent.message}
              </p>
            )}
          </section>
        </div>

        {/* Right: Order & GST Summary */}
        <aside className="lg:col-span-5 border border-outline rounded-xs p-5 bg-surface-container flex flex-col gap-4">
          <h2 className="font-title text-xl font-semibold text-on-surface border-b border-outline pb-2.5">
            Order &amp; GST Summary
          </h2>

          <div className="flex flex-col gap-3 max-h-64 overflow-y-auto pr-1">
            {resolvedItems.map(({ product, variant, quantity }) => (
              <div
                key={variant.id}
                className="flex justify-between gap-3 text-xs font-body"
              >
                <div>
                  <p className="font-semibold text-on-surface">
                    {product.title}
                  </p>
                  <p className="text-on-surface-variant">
                    {variant.label} × {quantity} • HSN {product.hsnCode} (
                    {product.gstRate}% GST)
                  </p>
                </div>
                <span className="tabular-nums font-semibold">
                  {formatINR(variant.pricePaise * quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-outline pt-3 flex flex-col gap-2 text-xs font-body">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Subtotal (incl. GST)</span>
              <span className="tabular-nums">{formatINR(subtotalPaise)}</span>
            </div>
            {discountPaise > 0 && (
              <div className="flex justify-between text-tertiary">
                <span>Coupon ({activeCoupon?.code})</span>
                <span className="tabular-nums">-{formatINR(discountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Insured Shipping</span>
              <span className="tabular-nums">
                {shippingPaise === 0 ? "Complimentary" : formatINR(shippingPaise)}
              </span>
            </div>

            <div className="bg-surface border border-outline p-2.5 rounded-xs mt-1 text-[11px] text-on-surface-variant flex flex-col gap-1">
              <p className="font-label uppercase tracking-wider text-on-surface">
                Tax Invoice Component (Included)
              </p>
              {gstBreakdown.igstPaise > 0 ? (
                <div className="flex justify-between">
                  <span>IGST (Inter-state)</span>
                  <span className="tabular-nums">
                    {formatINR(gstBreakdown.igstPaise)}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span>CGST (Intra-state J&amp;K)</span>
                    <span className="tabular-nums">
                      {formatINR(gstBreakdown.cgstPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>SGST (Intra-state J&amp;K)</span>
                    <span className="tabular-nums">
                      {formatINR(gstBreakdown.sgstPaise)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="border-t border-outline pt-3 flex items-center justify-between">
            <span className="font-body text-sm font-semibold">Total Payable</span>
            <span className="font-body text-xl font-semibold text-on-surface tabular-nums">
              {formatINR(totalPaise)}
            </span>
          </div>

          <button
            type="submit"
            disabled={!serviceability.serviceable}
            className="w-full bg-primary text-on-primary py-3.5 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {effectivePaymentMethod === "RAZORPAY"
              ? `Pay ${formatINR(totalPaise)} Securely`
              : `Confirm COD Order (${formatINR(totalPaise)})`}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-on-surface-variant">
            <ShieldCheck className="w-3.5 h-3.5 text-tertiary" />
            Tamper-proof Srinagar packaging • Instant GST Invoice
          </p>
        </aside>
      </form>

      {/* Razorpay Hosted Test Checkout Modal */}
      {razorpayModalOpen && pendingValues && (
        <div
          className="fixed inset-0 z-50 bg-walnut-deep/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Razorpay Test Checkout"
        >
          <div className="w-full max-w-md bg-surface border border-outline rounded-xs overflow-hidden">
            <div className="bg-walnut-deep text-on-walnut-deep p-4 flex items-center justify-between">
              <div>
                <p className="font-label text-[10px] uppercase tracking-widest text-secondary">
                  Razorpay Test Mode
                </p>
                <p className="font-title text-lg font-semibold">
                  Kongposh Heritage Craft
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-body text-base font-semibold tabular-nums">
                  {formatINR(totalPaise)}
                </span>
                <button
                  type="button"
                  onClick={() => setRazorpayModalOpen(false)}
                  aria-label="Cancel payment"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2">
                {(["UPI", "CARD", "NETBANKING"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRazorpayTab(tab)}
                    className={`py-2 border rounded-xs font-label text-[11px] uppercase tracking-wider ${
                      razorpayTab === tab
                        ? "border-on-surface bg-surface-container font-semibold"
                        : "border-outline text-on-surface-variant"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {razorpayTab === "UPI" && (
                <div className="border border-outline p-3 rounded-xs bg-surface-container/50 text-xs">
                  <p className="font-medium text-on-surface">
                    Pay via UPI ID / QR
                  </p>
                  <input
                    type="text"
                    defaultValue="patron@okaxis"
                    className="mt-2 w-full bg-surface border border-outline px-3 py-2 rounded-xs text-xs"
                  />
                </div>
              )}

              {razorpayTab === "CARD" && (
                <div className="border border-outline p-3 rounded-xs bg-surface-container/50 text-xs flex flex-col gap-2">
                  <p className="font-medium text-on-surface">
                    Test Card (Simulated)
                  </p>
                  <input
                    type="text"
                    defaultValue="4111 •••• •••• 1111"
                    readOnly
                    className="w-full bg-surface border border-outline px-3 py-2 rounded-xs text-xs tabular-nums"
                  />
                </div>
              )}

              {razorpayTab === "NETBANKING" && (
                <div className="border border-outline p-3 rounded-xs bg-surface-container/50 text-xs">
                  <p className="font-medium text-on-surface">
                    Select Bank (HDFC / SBI / J&amp;K Bank)
                  </p>
                  <select className="mt-2 w-full bg-surface border border-outline px-3 py-2 rounded-xs text-xs">
                    <option>J&amp;K Bank Retail</option>
                    <option>HDFC Bank</option>
                    <option>State Bank of India</option>
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setRazorpayModalOpen(false);
                  finalizeOrder(
                    pendingValues,
                    "RAZORPAY",
                    `pay_RZP${Math.random().toString(36).slice(2, 11).toUpperCase()}`
                  );
                }}
                className="w-full bg-primary text-on-primary py-3 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-primary/90 cursor-pointer"
              >
                Simulate Successful Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COD OTP Confirmation Modal */}
      {codOtpModalOpen && pendingValues && (
        <div
          className="fixed inset-0 z-50 bg-walnut-deep/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cash on Delivery OTP Verification"
        >
          <div className="w-full max-w-sm bg-surface border border-outline rounded-xs p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-primary" />
                <h3 className="font-title text-xl font-semibold">
                  Verify COD Order
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCodOtpModalOpen(false)}
                aria-label="Close OTP dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-body text-xs text-on-surface-variant leading-relaxed">
              {codOtpSent
                ? `A 6-digit confirmation code has been sent to +91 ${pendingValues.phone} (demo code prefilled: 482910).`
                : "Verify mobile number to confirm COD dispatch."}
            </p>

            <input
              type="text"
              maxLength={6}
              value={codOtpInput}
              onChange={(e) => setCodOtpInput(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit OTP"
              className="bg-surface border border-outline px-3 py-2.5 rounded-xs text-center tracking-[0.4em] font-label text-sm tabular-nums"
            />

            <button
              type="button"
              disabled={codOtpInput.length !== 6}
              onClick={() => {
                setCodOtpModalOpen(false);
                finalizeOrder(pendingValues, "COD");
              }}
              className="w-full bg-walnut-deep text-on-walnut-deep py-3 rounded-xs font-label text-xs uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              Verify &amp; Confirm COD Order
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
