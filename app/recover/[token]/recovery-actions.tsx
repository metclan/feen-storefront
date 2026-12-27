"use client";

import { useState } from "react";

export default function RecoveryActions({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(action: "restore" | "unsubscribe") {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/storefront/recover", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      if (action === "restore") window.location.replace("/");
      else setMessage("Cart reminders turned off.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not complete the request.");
    } finally { setBusy(false); }
  }
  return <>
    <button disabled={busy} onClick={() => void submit("restore")}>Restore cart</button>{" "}
    <button disabled={busy} onClick={() => void submit("unsubscribe")}>Turn off reminders</button>
    {message && <p role="status">{message}</p>}
  </>;
}
