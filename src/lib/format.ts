import type { Coupon, OrderItem, PincodeServiceability } from "./types";

export const COD_LIMIT_PAISE = 1_500_000; // ₹15,000 COD cap per policy
export const FREE_SHIPPING_THRESHOLD_PAISE = 150_000; // ₹1,500
export const STANDARD_SHIPPING_PAISE = 12_000; // ₹120

export function formatINR(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export const INDIAN_STATES = [
  "Jammu & Kashmir",
  "Ladakh",
  "Delhi",
  "Maharashtra",
  "Karnataka",
  "Tamil Nadu",
  "Telangana",
  "West Bengal",
  "Gujarat",
  "Rajasthan",
  "Uttar Pradesh",
  "Punjab",
  "Haryana",
  "Himachal Pradesh",
  "Uttarakhand",
  "Kerala",
  "Madhya Pradesh",
  "Bihar",
  "Odisha",
  "Assam",
  "Goa",
  "Chandigarh",
] as const;

export function isJKState(state: string): boolean {
  const normalized = state.trim().toLowerCase();
  return (
    normalized === "jammu & kashmir" ||
    normalized === "jammu and kashmir" ||
    normalized === "j&k"
  );
}

export function checkPincodeServiceability(
  rawPincode: string,
  orderTotalPaise = 0
): PincodeServiceability {
  const pincode = rawPincode.trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return {
      valid: false,
      serviceable: false,
      regionLabel: "Invalid pincode",
      estimatedDays: "—",
      codAvailable: false,
      shippingPaise: 0,
      isIntraStateJK: false,
    };
  }

  const prefix3 = Number(pincode.slice(0, 3));
  const prefix2 = Number(pincode.slice(0, 2));

  // Unserviceable extreme high-altitude or test invalid codes (e.g. 999xxx)
  if (prefix2 >= 90) {
    return {
      valid: true,
      serviceable: false,
      regionLabel: "Unserviceable Zone",
      estimatedDays: "Unavailable",
      codAvailable: false,
      shippingPaise: 0,
      isIntraStateJK: false,
      advisory:
        "This pincode is currently outside our insured courier network. Please contact Kongposh concierge on WhatsApp.",
    };
  }

  const codAllowedByValue =
    orderTotalPaise === 0 || orderTotalPaise <= COD_LIMIT_PAISE;

  // Kashmir Valley & Jammu (180-194)
  if (prefix3 >= 180 && prefix3 <= 194) {
    const isValley = prefix3 >= 190 && prefix3 <= 193;
    const isLadakh = prefix3 === 194;
    return {
      valid: true,
      serviceable: true,
      regionLabel: isLadakh
        ? "Ladakh Region"
        : isValley
          ? "Kashmir Valley (Local Dispatch)"
          : "Jammu Division",
      estimatedDays: isValley ? "1–2 business days" : isLadakh ? "5–7 business days" : "2–3 business days",
      codAvailable: codAllowedByValue && !isLadakh,
      shippingPaise: 0,
      isIntraStateJK: !isLadakh,
      advisory: isValley
        ? "Dispatched directly from our Pampore & Srinagar heritage cellar. Complimentary Valley delivery."
        : isLadakh
          ? "High-altitude weather dispatch; prepaid orders only."
          : "Intra-state J&K GST (CGST + SGST) applies.",
    };
  }

  // Metro hubs
  const metroPrefixes = [110, 400, 560, 600, 700, 500, 411, 380, 122, 201];
  if (metroPrefixes.includes(prefix3)) {
    return {
      valid: true,
      serviceable: true,
      regionLabel: "Metro Express Air Corridor",
      estimatedDays: "3–4 business days",
      codAvailable: codAllowedByValue,
      shippingPaise:
        orderTotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE
          ? 0
          : STANDARD_SHIPPING_PAISE,
      isIntraStateJK: false,
      advisory: "Insured air-cargo from Srinagar Airport with tamper-evident seal.",
    };
  }

  // Rest of India
  return {
    valid: true,
    serviceable: true,
    regionLabel: "Pan-India Insured Surface/Air",
    estimatedDays: "4–6 business days",
    codAvailable: codAllowedByValue,
    shippingPaise:
      orderTotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE
        ? 0
        : STANDARD_SHIPPING_PAISE,
    isIntraStateJK: false,
  };
}

export function calculateCouponDiscount(
  subtotalPaise: number,
  coupon?: Coupon
): number {
  if (!coupon || subtotalPaise < coupon.minOrderPaise) return 0;
  if (coupon.type === "PERCENT") {
    return Math.round((subtotalPaise * coupon.value) / 100);
  }
  return Math.min(coupon.value, subtotalPaise);
}

/**
 * Computes GST breakdown (inclusive or additive? In Indian B2C retail,
 * product MRP/selling prices are GST-inclusive; we extract the tax component
 * transparently on the GST tax invoice split between CGST+SGST for J&K and IGST for rest of India).
 */
export function calculateGstBreakdown(
  items: Pick<OrderItem, "pricePaise" | "quantity" | "gstRate">[],
  discountPaise: number,
  state: string
) {
  const grossPaise = items.reduce(
    (sum, item) => sum + item.pricePaise * item.quantity,
    0
  );
  if (grossPaise <= 0) {
    return { cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalTaxPaise: 0 };
  }

  const ratio = Math.max(0, (grossPaise - discountPaise) / grossPaise);

  let totalTaxPaise = 0;
  for (const item of items) {
    const lineNet = item.pricePaise * item.quantity * ratio;
    const taxComponent = lineNet - lineNet / (1 + item.gstRate / 100);
    totalTaxPaise += Math.round(taxComponent);
  }

  if (isJKState(state)) {
    const cgstPaise = Math.floor(totalTaxPaise / 2);
    const sgstPaise = totalTaxPaise - cgstPaise;
    return { cgstPaise, sgstPaise, igstPaise: 0, totalTaxPaise };
  }

  return {
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: totalTaxPaise,
    totalTaxPaise,
  };
}

export function createOrderMetadata() {
  const suffix = Math.floor(1050 + Math.random() * 8900);
  const now = Date.now();
  return {
    id: `ord-${now}`,
    addressId: `addr-${now}`,
    createdAt: new Date(now).toISOString(),
    orderNumber: `KP-2026-${suffix}`,
    invoiceNumber: `INV-KP-2627-${suffix}`,
    awb: `SR-JK-${Math.floor(100000000 + Math.random() * 899999999)}`,
  };
}
