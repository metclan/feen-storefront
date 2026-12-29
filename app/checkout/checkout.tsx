"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type Cart = { version: number; items: { productId: string; purchaseType: string; name: string; price: number; quantity: number; availability?: string }[] };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/storefront/" + path, { ...init, cache: "no-store" });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? "Checkout is temporarily unavailable.");
  return value as T;
}

export default function Checkout({ name, mode }: { name: string; mode: string }) {
  const [cart, setCart] = useState<Cart>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void request<Cart>("cart", { signal: controller.signal }).then(setCart).catch((issue: Error) => {
      if (!controller.signal.aborted) setError(issue.message);
    });
    return () => controller.abort();
  }, [attempt]);
  const format = (minor: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(minor / 100);
  const total = cart?.items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) ?? 0;
  const purchasable = cart?.items.length && cart.items.every((item) =>
    item.purchaseType === "STANDARD" && (!item.availability || item.availability === "AVAILABLE"));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart || busy || !purchasable) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const order = await request<{ checkoutUrl: string | null; reference: string; paid: boolean }>("checkout", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...fields, version: cart.version, amountMinor: total }),
      });
      window.location.assign(order.paid ? "/checkout/confirmation?reference=" + encodeURIComponent(order.reference) : order.checkoutUrl!);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not start checkout.");
      setBusy(false);
    }
  }

  return <main className="checkout-page">
    <Link href="/">← Back to {name}</Link>
    <h1>Checkout</h1>
    {mode === "test" && <p role="status">Test checkout. Use Paystack test payment details.</p>}
    {error && <p className="checkout-error" role="alert">{error} <button type="button" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Refresh cart</button></p>}
    {!cart && !error && <p role="status">Loading your cart…</p>}
    {cart && !cart.items.length && <p>Your cart is empty.</p>}
    {cart && cart.items.length > 0 && <div className="checkout-grid">
      <form className="checkout-card" onSubmit={submit}>
        <h2>Contact and delivery</h2>
        <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>
        <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Phone number<input name="phone" type="tel" autoComplete="tel" required maxLength={24} /></label>
        <label>Street address<input name="address" autoComplete="street-address" required minLength={5} maxLength={200} /></label>
        <div className="checkout-fields">
          <label>City<input name="city" autoComplete="address-level2" required minLength={2} maxLength={80} /></label>
          <label>State<input name="state" autoComplete="address-level1" required minLength={2} maxLength={80} /></label>
          <label>Postal code (optional)<input name="postalCode" autoComplete="postal-code" maxLength={20} /></label>
          <label>Country<input value="Nigeria" autoComplete="country-name" readOnly /></label>
        </div>
        <label>Delivery notes (optional)<textarea name="notes" maxLength={400} rows={3} /></label>
        {!purchasable && <p role="alert">Review unavailable or pre-order items before proceeding.</p>}
        <button className="checkout-submit" disabled={busy || !purchasable || total < 5000}>{busy ? "Opening Paystack…" : `Pay ${format(total)} with Paystack`}</button>
        {!!purchasable && total < 5000 && <p>Minimum checkout total is ₦50.</p>}
      </form>
      <aside className="checkout-card checkout-summary">
        <h2>Order summary</h2>
        <ul>{cart.items.map((item) => <li key={item.productId + item.purchaseType}>
          <span>{item.quantity} × {item.name}</span><span>{format(Math.round(item.price * 100) * item.quantity)}</span>
        </li>)}</ul>
        <p><strong>Total</strong><strong>{format(total)}</strong></p>
      </aside>
    </div>}
  </main>;
}

export function Confirmation({ reference }: { reference: string }) {
  const [status, setStatus] = useState<"checking" | "pending" | "paid" | "error">("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void request<{ paid: boolean }>("checkout-status?reference=" + encodeURIComponent(reference), { signal: controller.signal })
      .then(({ paid }) => setStatus(paid ? "paid" : "pending"))
      .catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [reference, attempt]);
  return <main className="checkout-page">
    <Link href="/">← Back to store</Link>
    <section className="checkout-card checkout-confirmation">
      <h1>{status === "paid" ? "Payment confirmed" : "Order confirmation"}</h1>
      <p>Order <strong>{reference}</strong></p>
      <p role="status">{status === "paid" ? "Thank you. The store has received your order." :
        status === "checking" ? "Verifying payment with Paystack…" :
          status === "pending" ? "We’re still waiting for payment confirmation." : "We couldn’t verify this payment right now."}</p>
      {(status === "pending" || status === "error") && <button className="checkout-submit" onClick={() => { setStatus("checking"); setAttempt(attempt + 1); }}>Check payment again</button>}
    </section>
  </main>;
}
