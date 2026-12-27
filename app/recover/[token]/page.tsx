import type { Metadata } from "next";
import RecoveryActions from "./recovery-actions";

export const metadata: Metadata = {
  title: "Restore your cart",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function RecoveryPage({ params }: PageProps<"/recover/[token]">) {
  const { token } = await params;
  return <main className="store-message">
    <h1>Restore your cart</h1>
    <p>Confirm to restore available items at their current prices.</p>
    <RecoveryActions token={token} />
  </main>;
}
