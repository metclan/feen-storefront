import Link from "next/link";
import { Confirmation } from "../checkout";
import "../checkout.css";

export default async function ConfirmationPage({ searchParams }: { searchParams: Promise<{ reference?: string | string[] }> }) {
  const params = await searchParams;
  const reference = Array.isArray(params.reference) ? params.reference[0] : params.reference;
  if (!reference || !/^FEEN-[a-f0-9-]{36}$/.test(reference)) {
    return <main className="checkout-page"><h1>Order reference missing</h1><Link href="/">Back to store</Link></main>;
  }
  return <Confirmation reference={reference} />;
}
