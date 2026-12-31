"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "./types";

type PurchaseType = "STANDARD" | "PRE_ORDER";
type CartItem = { availability?: "AVAILABLE" | "OUT_OF_STOCK" | "UNKNOWN" | "REMOVED"; productId: string; purchaseType: PurchaseType; quantity: number; name: string; price: number; image: Product["image"] };
type Cart = { version: number; items: CartItem[]; subtotal: number };
const emptyCart: Cart = { version: 0, items: [], subtotal: 0 };

export function useGuestCart(slug: string, products: Product[], cartSession: () => Promise<string | undefined>) {
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef<Cart>(emptyCart);
  const loaded = useRef(false);
  const working = useRef(false);
  const read = useRef<Promise<Cart> | null>(null);
  const key = `feen_cart_${slug}`;

  function commit(value: Cart, added?: Pick<Product, "id" | "image">) {
    const previous = new Map(current.current.items.map(({ productId, image }) => [productId, image]));
    const listed = new Map(products.map(({ id, image }) => [id, image]));
    const items = value.items.map((item) => {
      if (item.image.src) return item;
      const image = (item.productId === added?.id && added.image.src ? added.image : undefined)
        ?? previous.get(item.productId) ?? listed.get(item.productId);
      return image?.src ? { ...item, image } : item;
    });
    current.current = { ...value, items };
    setCart(current.current);
    try {
      const snapshot = JSON.stringify({
        version: value.version,
        items: value.items.map(({ productId, purchaseType, quantity }) => ({ productId, purchaseType, quantity })),
      });
      if (localStorage.getItem(key) !== snapshot) localStorage.setItem(key, snapshot);
    } catch {}
  }

  async function restore(): Promise<Cart> {
    if (read.current) return read.current;
    read.current = fetch("/api/storefront/cart", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Cart could not be refreshed.");
      loaded.current = true;
      return response.json() as Promise<Cart>;
    }).finally(() => { read.current = null; });
    return read.current;
  }

  useEffect(() => {
    let active = true;
    async function refresh() {
      if (working.current) return;
      try {
        const value = await restore();
        if (active && !working.current) { commit(value); setError(""); }
      } catch {
        if (active && !working.current) setError("Cart could not be refreshed.");
      }
    }
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? "null");
      if (stored && Array.isArray(stored.items)) {
        const items: CartItem[] = [];
        for (const item of stored.items.slice(0, 100)) {
          const product = item && products.find(({ id }) => id === item.productId);
          if (!product || !["STANDARD", "PRE_ORDER"].includes(item.purchaseType) ||
              !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) continue;
          items.push({
            productId: product.id, name: product.name, price: product.price, image: product.image,
            purchaseType: item.purchaseType, quantity: item.quantity,
          });
        }
        queueMicrotask(() => {
          if (active && !loaded.current && !working.current) {
            setCart({ version: 0, items, subtotal: items.reduce((sum, item) => sum + item.price * item.quantity, 0) });
          }
        });
      }
    } catch {}
    const onStorage = (event: StorageEvent) => { if (event.key === key) void refresh(); };
    void refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
    // The host selects the tenant, and a template is remounted when that tenant changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, products]);

  async function change(product: Pick<Product, "id" | "name" | "price" | "image">, purchaseType: PurchaseType, delta: number | "remove") {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    let baseline = current.current;
    const matches = (item: CartItem) => item.productId === product.id && item.purchaseType === purchaseType;
    const id = crypto.randomUUID();
    try {
      if (!loaded.current) baseline = await restore();
      const session = cartSession();
      for (let attempt = 0; attempt < 3; attempt++) {
        const previous = baseline.items.find(matches);
        const quantity = delta === "remove" ? 0 : Math.max(0, Math.min(20, (previous?.quantity ?? 0) + delta));
        const item = { availability: previous?.availability, productId: product.id, purchaseType, quantity, name: product.name, price: product.price, image: product.image };
        const items = baseline.items.some(matches)
          ? baseline.items.map((previous) => matches(previous) ? item : previous).filter(({ quantity }) => quantity > 0)
          : quantity ? [...baseline.items, item] : baseline.items;
        setCart({ version: baseline.version, items, subtotal: items.reduce((sum, item) => sum + (!item.availability || item.availability === "AVAILABLE" ? item.price * item.quantity : 0), 0) });
        let response: Response;
        try {
          response = await fetch("/api/storefront/cart", {
            method: "PUT", keepalive: true, headers: { "content-type": "application/json" },
            body: JSON.stringify({ id, version: baseline.version, productId: product.id, purchaseType, quantity, sessionId: await session }),
          });
        } catch (issue) {
          if (attempt === 2) throw issue;
          continue;
        }
        if (response.ok) {
          commit(await response.json() as Cart, product);
          return quantity > (previous?.quantity ?? 0);
        }
        if (response.status === 409 || response.status === 410) {
          baseline = await restore();
          continue;
        }
        if (response.status >= 500 && attempt < 2) continue;
        throw new Error((await response.json()).error ?? "Cart could not be updated.");
      }
      throw new Error("Cart changed. Please try again.");
    } catch (issue) {
      try { commit(await restore()); } catch { commit(baseline); }
      setError(issue instanceof Error ? issue.message : "Cart could not be updated.");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  return { cart, busy, error, change };
}
