"use client";

import Image from "next/image";
import { ArrowLeft, Building2, Globe2, Hash, Landmark, LockKeyhole, Mail, MapPin, NotebookPen, Phone, UserRound } from "lucide-react";
import type { PaymentOption } from "@/storefront/types";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

const methodLabels = { paystack: "Paystack", flutterwave: "Flutterwave", bachs: "Bachs", bankTransfer: "Bank transfer" };
const logos = { paystack: "paystack.jpeg", flutterwave: "flutterwave-wordmark.webp", bachs: "bachs.png" };
const format = (minor: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(minor / 100);
type Transfer = { bankName: string; accountName: string; accountNumber: string; amountMinor: number };

type Cart = { version: number; items: { productId: string; purchaseType: string; name: string; price: number; quantity: number; availability?: string }[] };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/storefront/" + path, { ...init, cache: "no-store" });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? "Checkout is temporarily unavailable.");
  return value as T;
}

export default function Checkout({ name, methods }: { name: string; methods: PaymentOption[] }) {
  const [selected, setSelected] = useState(methods[0].id);
  const method = methods.find(({ id }) => id === selected) ?? methods[0];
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
        body: JSON.stringify({ ...fields, provider: method.id, version: cart.version, amountMinor: total }),
      });
      window.location.assign(order.checkoutUrl && !order.paid ? order.checkoutUrl : "/checkout/confirmation?reference=" + encodeURIComponent(order.reference));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not start checkout.");
      setBusy(false);
    }
  }

  return <main className="checkout-page">
    <Link className="checkout-back" href="/"><ArrowLeft size={17} /> Back to {name}</Link>
    <h1>Checkout</h1>
    <p className="checkout-intro">Enter your delivery details and choose how to pay.</p>
    {error && <p className="checkout-error" role="alert">{error} <button type="button" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Refresh cart</button></p>}
    {!cart && !error && <p role="status">Loading your cart…</p>}
    {cart && !cart.items.length && <p>Your cart is empty.</p>}
    {cart && cart.items.length > 0 && <div className="checkout-grid">
      <form className="checkout-card" onSubmit={submit}>
        <h2>Contact and delivery</h2>
        <label><span className="checkout-label"><UserRound size={15} aria-hidden="true" />Full name</span><input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>
        <label><span className="checkout-label"><Mail size={15} aria-hidden="true" />Email address</span><input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label><span className="checkout-label"><Phone size={15} aria-hidden="true" />Phone number</span><input name="phone" type="tel" autoComplete="tel" required maxLength={24} /></label>
        <label><span className="checkout-label"><MapPin size={15} aria-hidden="true" />Street address</span><input name="address" autoComplete="street-address" required minLength={5} maxLength={200} /></label>
        <div className="checkout-fields">
          <label><span className="checkout-label"><Building2 size={15} aria-hidden="true" />City</span><input name="city" autoComplete="address-level2" required minLength={2} maxLength={80} /></label>
          <label><span className="checkout-label"><MapPin size={15} aria-hidden="true" />State</span><input name="state" autoComplete="address-level1" required minLength={2} maxLength={80} /></label>
          <label><span className="checkout-label"><Hash size={15} aria-hidden="true" />Postal code (optional)</span><input name="postalCode" autoComplete="postal-code" maxLength={20} /></label>
          <label><span className="checkout-label"><Globe2 size={15} aria-hidden="true" />Country</span><input value="Nigeria" autoComplete="country-name" readOnly /></label>
        </div>
        <label><span className="checkout-label"><NotebookPen size={15} aria-hidden="true" />Delivery notes (optional)</span><textarea name="notes" maxLength={400} rows={3} /></label>
        {!purchasable && <p role="alert">Review unavailable or pre-order items before proceeding.</p>}
        <fieldset className="checkout-methods" disabled={busy}>
          <legend>Payment method</legend>
          {methods.map(({ id, mode }) => <label className="checkout-method" key={id}>
            <input type="radio" name="paymentChoice" value={id} checked={method.id === id} onChange={() => setSelected(id)} />
            {id === "bankTransfer" ? <Landmark size={24} aria-hidden="true" />
              : <Image src={"/brands/" + logos[id]} width={id === "flutterwave" ? 100 : 28} height={28} alt="" />}
            <strong>{methodLabels[id]}</strong>
            {mode === "test" && <small>Test mode</small>}
          </label>)}
        </fieldset>
        {method.mode === "test" && <p role="status" className="checkout-test">Use {methodLabels[method.id]} test payment details.</p>}
        <button className="checkout-submit" disabled={busy || !purchasable || total < 5000}><LockKeyhole size={17} />
          {busy ? "Preparing checkout…" : method.id === "bankTransfer" ? "Place order and get transfer details" : `Pay ${format(total)} with ${methodLabels[method.id]}`}
        </button>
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
  const [transfer, setTransfer] = useState<Transfer>();
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<"checking" | "pending" | "paid" | "error">("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void request<{ paid: boolean; transfer?: Transfer }>("checkout-status?reference=" + encodeURIComponent(reference), { signal: controller.signal })
      .then(({ paid, transfer }) => { setTransfer(transfer); setStatus(paid ? "paid" : "pending"); })
      .catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [reference, attempt]);
  return <main className="checkout-page">
    <Link className="checkout-back" href="/"><ArrowLeft size={17} /> Back to store</Link>
    <section className="checkout-card checkout-confirmation">
      <h1>{status === "paid" ? "Payment confirmed" : "Order confirmation"}</h1>
      <p>Order <strong>{reference}</strong></p>
      <p role="status">{status === "paid" ? "Thank you. The store has received your order." :
        status === "checking" ? "Checking payment status…" :
          status === "pending" ? transfer ? "Your order is awaiting bank transfer." : "We’re still waiting for payment confirmation." : "We couldn’t verify this payment right now."}</p>
      {status === "pending" && transfer && <div className="checkout-transfer">
        <p>Transfer <strong>{format(transfer.amountMinor)}</strong> and use the order reference as the transfer description. The store will confirm your order after receiving payment.</p>
        <dl><dt>Bank</dt><dd>{transfer.bankName}</dd><dt>Account name</dt><dd>{transfer.accountName}</dd>
          <dt>Account number</dt><dd>{transfer.accountNumber} <button type="button" className="checkout-copy" onClick={async () => {
            try { await navigator.clipboard.writeText(transfer.accountNumber); setCopied(true); } catch { setCopied(false); }
          }}>{copied ? "Copied" : "Copy"}</button></dd>
        </dl>
      </div>}
      {(status === "pending" || status === "error") && <button className="checkout-submit" onClick={() => { setStatus("checking"); setAttempt(attempt + 1); }}>Check payment again</button>}
    </section>
  </main>;
}
