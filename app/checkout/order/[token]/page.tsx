import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { apiBase, resolveStore } from "@/storefront/server";
import "../../checkout.css";

export const metadata = { title: "Track your order", robots: { index: false, follow: false }, referrer: "no-referrer" } as const;

type Order = {
  reference: string; fulfillment: string; amountMinor: number; currency: string;
  items: { productId: string; name: string; image?: string; quantity: number; unitMinor: number }[];
};

const labels: Record<string, string> = { PROCESSING: "Processing", PACKED: "Packed", SHIPPED: "Shipped", DELIVERED: "Delivered" };

export default async function TrackOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{43}$/.test(token)) notFound();
  const store = await resolveStore((await headers()).get("host"));
  if (!store) notFound();
  const response = await fetch(`${apiBase}/v1/storefronts/${store}/order/${token}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (response.status === 404) notFound();
  if (!response.ok) return <main className="checkout-page"><h1>Order status unavailable</h1><p>Try again in a moment.</p><Link href="/">Back to store</Link></main>;
  const order: Order = await response.json();
  const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: order.currency }).format(value / 100);
  return <main className="checkout-page">
    <Link href="/">← Back to store</Link>
    <section className="checkout-card checkout-confirmation">
      <h1>Track your order</h1>
      <p>Order <strong>{order.reference}</strong></p>
      <p>Payment confirmed · <strong>{labels[order.fulfillment]}</strong></p>
      <div className="checkout-summary">
        <h2>Items ordered</h2>
        <ul>{order.items.map((item) => <li key={item.productId}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.image && <img src={item.image} alt="" width={44} height={44} loading="lazy" />}
          <span>{item.quantity} × {item.name}</span><strong>{money(item.unitMinor * item.quantity)}</strong>
        </li>)}</ul>
        <p><strong>Total paid</strong><strong>{money(order.amountMinor)}</strong></p>
      </div>
      <Link href="/">Continue shopping</Link>
    </section>
  </main>;
}
