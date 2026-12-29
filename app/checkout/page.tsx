import Link from "next/link";
import { notFound } from "next/navigation";
import { loadStore } from "@/storefront/server";
import Checkout from "./checkout";
import "./checkout.css";

export default async function CheckoutPage() {
  const result = await loadStore();
  if (!result) notFound();
  if (!result.store.paymentMode) return <main className="checkout-page"><h1>Checkout unavailable</h1><Link href="/">Back to store</Link></main>;
  return <Checkout name={result.store.name} mode={result.store.paymentMode} />;
}
