"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { COUPONS, INITIAL_ORDERS, PRODUCTS } from "@/data/catalog";
import { calculateCouponDiscount } from "@/lib/format";
import type { Address, Order, OrderStatus } from "@/lib/types";

export interface CartItem {
  productSlug: string;
  variantId: string;
  quantity: number;
}

export interface UserState {
  isAuthenticated: boolean;
  name: string;
  phone: string;
  email: string;
  addresses: Address[];
}

interface DispatchNotice {
  enabled: boolean;
  message: string;
}

interface KongposhStore {
  cart: CartItem[];
  couponCode: string | null;
  isCartDrawerOpen: boolean;
  isSearchOpen: boolean;
  wishlist: string[];
  orders: Order[];
  user: UserState;
  productStockOverrides: Record<string, number>;
  dispatchNotice: DispatchNotice;
  toastMessage: string | null;

  openCartDrawer: () => void;
  closeCartDrawer: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  showToast: (message: string) => void;

  addToCart: (productSlug: string, variantId: string, quantity?: number) => void;
  updateCartQuantity: (variantId: string, quantity: number) => void;
  removeFromCart: (variantId: string) => void;
  clearCart: () => void;
  applyCoupon: (code: string) => { ok: boolean; message: string };
  removeCoupon: () => void;

  toggleWishlist: (productSlug: string) => void;

  placeOrder: (order: Order) => void;
  updateOrderStatus: (orderNumber: string, status: OrderStatus) => void;

  loginDemoUser: (payload: { name: string; phone: string; email?: string }) => void;
  logoutUser: () => void;
  addAddress: (address: Address) => void;
  removeAddress: (id: string) => void;

  updateVariantStock: (variantId: string, stock: number) => void;
  setDispatchNotice: (enabled: boolean, message: string) => void;
}

const DEFAULT_USER: UserState = {
  isAuthenticated: false,
  name: "Guest Patron",
  phone: "",
  email: "",
  addresses: [
    {
      id: "addr-default-1",
      fullName: "Zoya Qureshi",
      phone: "+91 98112 44019",
      email: "zoya.qureshi@example.in",
      line1: "14 Residency Road, Lal Chowk",
      line2: "Near Press Enclave",
      city: "Srinagar",
      state: "Jammu & Kashmir",
      pincode: "190001",
      isDefault: true,
    },
  ],
};

export const useKongposhStore = create<KongposhStore>()(
  persist(
    (set, get) => ({
      cart: [
        {
          productSlug: "grade-a1-pampore-mongra-saffron",
          variantId: "var-mongra-2g",
          quantity: 1,
        },
        {
          productSlug: "kashmiri-mamra-almonds",
          variantId: "var-mamra-250g",
          quantity: 1,
        },
      ],
      couponCode: null,
      isCartDrawerOpen: false,
      isSearchOpen: false,
      wishlist: ["hand-spun-kani-pashmina-stole"],
      orders: INITIAL_ORDERS,
      user: DEFAULT_USER,
      productStockOverrides: {},
      dispatchNotice: {
        enabled: true,
        message:
          "Autumn Harvest Live • Fresh Batch #PK-24 Pampore Saffron & Rain-Fed Mamra Almonds dispatching daily from Srinagar.",
      },
      toastMessage: null,

      openCartDrawer: () => set({ isCartDrawerOpen: true }),
      closeCartDrawer: () => set({ isCartDrawerOpen: false }),
      openSearch: () => set({ isSearchOpen: true }),
      closeSearch: () => set({ isSearchOpen: false }),

      showToast: (message) => {
        set({ toastMessage: message });
        setTimeout(() => {
          set((state) =>
            state.toastMessage === message ? { toastMessage: null } : state
          );
        }, 2600);
      },

      addToCart: (productSlug, variantId, quantity = 1) => {
        set((state) => {
          const existing = state.cart.find((i) => i.variantId === variantId);
          const nextCart = existing
            ? state.cart.map((i) =>
                i.variantId === variantId
                  ? { ...i, quantity: Math.min(20, i.quantity + quantity) }
                  : i
              )
            : [...state.cart, { productSlug, variantId, quantity }];
          return { cart: nextCart };
        });
        const product = PRODUCTS.find((p) => p.slug === productSlug);
        get().showToast(
          product ? `Added ${product.title} to your bag` : "Added to bag"
        );
      },

      updateCartQuantity: (variantId, quantity) => {
        if (quantity <= 0) {
          get().removeFromCart(variantId);
          return;
        }
        set((state) => ({
          cart: state.cart.map((i) =>
            i.variantId === variantId
              ? { ...i, quantity: Math.min(20, quantity) }
              : i
          ),
        }));
      },

      removeFromCart: (variantId) => {
        set((state) => ({
          cart: state.cart.filter((i) => i.variantId !== variantId),
        }));
      },

      clearCart: () => set({ cart: [], couponCode: null }),

      applyCoupon: (rawCode) => {
        const normalized = rawCode.trim().toUpperCase();
        const coupon = COUPONS.find((c) => c.code === normalized);
        if (!coupon) {
          return { ok: false, message: "Invalid coupon code. Try KASHMIR10 or SAFFRON500." };
        }
        const subtotal = get().cart.reduce((sum, item) => {
          const prod = PRODUCTS.find((p) => p.slug === item.productSlug);
          const variant = prod?.variants.find((v) => v.id === item.variantId);
          return sum + (variant?.pricePaise ?? 0) * item.quantity;
        }, 0);
        if (subtotal < coupon.minOrderPaise) {
          return {
            ok: false,
            message: `${coupon.code} requires a minimum order of ₹${Math.round(
              coupon.minOrderPaise / 100
            ).toLocaleString("en-IN")}.`,
          };
        }
        const discount = calculateCouponDiscount(subtotal, coupon);
        set({ couponCode: coupon.code });
        return {
          ok: true,
          message: `${coupon.code} applied — saving ₹${Math.round(
            discount / 100
          ).toLocaleString("en-IN")}`,
        };
      },

      removeCoupon: () => set({ couponCode: null }),

      toggleWishlist: (productSlug) => {
        const exists = get().wishlist.includes(productSlug);
        set((state) => ({
          wishlist: exists
            ? state.wishlist.filter((s) => s !== productSlug)
            : [...state.wishlist, productSlug],
        }));
        get().showToast(
          exists ? "Removed from saved pieces" : "Saved to your wishlist"
        );
      },

      placeOrder: (order) => {
        set((state) => {
          const nextOverrides = { ...state.productStockOverrides };
          for (const item of order.items) {
            const prod = PRODUCTS.find((p) => p.slug === item.productSlug);
            const variant = prod?.variants.find((v) => v.id === item.variantId);
            if (variant) {
              const current = nextOverrides[variant.id] ?? variant.stock;
              nextOverrides[variant.id] = Math.max(0, current - item.quantity);
            }
          }
          return {
            orders: [order, ...state.orders],
            cart: [],
            couponCode: null,
            productStockOverrides: nextOverrides,
          };
        });
      },

      updateOrderStatus: (orderNumber, status) => {
        set((state) => ({
          orders: state.orders.map((ord) => {
            if (ord.number !== orderNumber) return ord;
            const shipment =
              status === "SHIPPED" && !ord.shipment
                ? {
                    courier: "Shiprocket • BlueDart Air",
                    awb: `SR-JK-${Math.floor(100000000 + Math.random() * 899999999)}`,
                    estimatedDelivery: "3–5 business days",
                  }
                : ord.shipment;
            const paymentStatus =
              status === "REFUNDED"
                ? "REFUNDED"
                : status === "DELIVERED" && ord.paymentMethod === "COD"
                  ? "PAID"
                  : ord.paymentStatus;
            return { ...ord, status, shipment, paymentStatus };
          }),
        }));
        get().showToast(`Order ${orderNumber} updated to ${status}`);
      },

      loginDemoUser: ({ name, phone, email }) => {
        set((state) => ({
          user: {
            ...state.user,
            isAuthenticated: true,
            name,
            phone,
            email: email || state.user.email || "patron@kongposh.in",
          },
        }));
        get().showToast(`Welcome back, ${name}`);
      },

      logoutUser: () => {
        set((state) => ({
          user: { ...state.user, isAuthenticated: false },
        }));
        get().showToast("Signed out of Kongposh");
      },

      addAddress: (address) => {
        set((state) => ({
          user: {
            ...state.user,
            addresses: [
              address,
              ...state.user.addresses.map((a) =>
                address.isDefault ? { ...a, isDefault: false } : a
              ),
            ],
          },
        }));
        get().showToast("Address saved");
      },

      removeAddress: (id) => {
        set((state) => ({
          user: {
            ...state.user,
            addresses: state.user.addresses.filter((a) => a.id !== id),
          },
        }));
      },

      updateVariantStock: (variantId, stock) => {
        set((state) => ({
          productStockOverrides: {
            ...state.productStockOverrides,
            [variantId]: Math.max(0, stock),
          },
        }));
      },

      setDispatchNotice: (enabled, message) => {
        set({ dispatchNotice: { enabled, message } });
      },
    }),
    {
      name: "kongposh-store-v1",
      partialize: (state) => ({
        cart: state.cart,
        couponCode: state.couponCode,
        wishlist: state.wishlist,
        orders: state.orders,
        user: state.user,
        productStockOverrides: state.productStockOverrides,
        dispatchNotice: state.dispatchNotice,
      }),
    }
  )
);
