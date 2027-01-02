export type ContactEntry = {
  id: string;
  kind: "social" | "address" | "phone" | "email" | "link" | "text";
  label: string;
  value: string;
};

export type Product = {
  id: string;
  slug?: string;
  name: string;
  category: string;
  brand: string;
  price: number;
  originalPrice?: number;
  size: string;
  stock?: number;
  trackInventory?: boolean;
  description: string;
  image: { src: string; position?: string; size?: string };
};

export type Storefront = {
  recoveryEmail?: boolean;
  paymentMethods?: PaymentOption[];
  paymentMode?: "test" | "live" | null;
  catalogMode?: "external";
  catalogUnavailable?: boolean;
  catalogPage?: { page: number; totalPages: number; total: number; canFilter: boolean; canBuy: boolean; category: string; restricted: boolean };
  branding?: { logo?: string; primary?: string; accent?: string; cta?: string; description?: string };
  contacts?: ContactEntry[];
  name: string;
  wordmark: { text: string; accent: string };
  currency: string;
  locale: string;
  categories: string[];
  hero: { title: string; emphasis: string; caption: string; image: string; category: string };
  featuredHeading: string;
  preorder: { notice: string; dispatchDateLabel: string };
  policies: { delivery: string; returns: string };
  products: Product[];
};

export type PaymentOption = { id: "paystack" | "flutterwave" | "bachs" | "bankTransfer"; mode: "test" | "live" };
