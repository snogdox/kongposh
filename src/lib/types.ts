export type CategorySlug =
  | "pampore-saffron"
  | "kani-pashmina"
  | "dry-fruits"
  | "walnut-crafts";

export interface Category {
  id: string;
  name: string;
  slug: CategorySlug;
  tagline: string;
  description: string;
  giTag: string;
  image: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  label: string;
  weightGrams: number;
  pricePaise: number;
  mrpPaise: number;
  stock: number;
  attributes: Record<string, string>;
}

export interface ProductReview {
  id: string;
  author: string;
  city: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  date: string;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  categorySlug: CategorySlug;
  giCertified: boolean;
  giRegistry: string;
  batchCode: string;
  origin: string;
  material: string;
  hsnCode: string;
  gstRate: 5 | 12 | 18;
  rating: number;
  reviewCount: number;
  featured: boolean;
  bestseller: boolean;
  images: { url: string; alt: string }[];
  variants: ProductVariant[];
  authenticityNotes: string[];
  reviews: ProductReview[];
}

export interface Coupon {
  code: string;
  type: "PERCENT" | "FLAT";
  value: number; // percentage (e.g. 10) or paise (e.g. 50000)
  minOrderPaise: number;
  description: string;
}

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "COD_PENDING_CONFIRMATION"
  | "CONFIRMED"
  | "PACKED"
  | "SHIPPED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURN_REQUESTED"
  | "RETURNED"
  | "REFUNDED";

export type PaymentMethod = "RAZORPAY" | "COD";

export interface Address {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface OrderItem {
  productSlug: string;
  variantId: string;
  sku: string;
  titleSnapshot: string;
  variantLabel: string;
  pricePaise: number;
  quantity: number;
  gstRate: number;
  hsnCode: string;
  image: string;
}

export interface Order {
  id: string;
  number: string;
  createdAt: string;
  addressSnapshot: Address;
  items: OrderItem[];
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: "PAID" | "PENDING" | "COD_DUE" | "REFUNDED";
  paymentRef?: string;
  couponCode?: string;
  subtotalPaise: number;
  discountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  shippingPaise: number;
  totalPaise: number;
  invoiceNumber: string;
  shipment?: {
    courier: string;
    awb: string;
    estimatedDelivery: string;
  };
}

export interface PincodeServiceability {
  valid: boolean;
  serviceable: boolean;
  regionLabel: string;
  estimatedDays: string;
  codAvailable: boolean;
  shippingPaise: number;
  isIntraStateJK: boolean;
  advisory?: string;
}
