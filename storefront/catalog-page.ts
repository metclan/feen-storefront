"use client";

import { useEffect, useState } from "react";
import type { Storefront } from "./types";

type Page = Pick<Storefront, "products" | "catalogPage">;

export function useCatalogPage(enabled: boolean, page: number, category: string, search = "") {
  const query = enabled ? new URLSearchParams({ page: String(page), category, search }).toString() : "";
  const [result, setResult] = useState<{ query: string; data?: Page; error?: string }>();
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const response = await fetch(`/api/storefront/catalog?${query}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Could not refresh products. Try again shortly.");
        const data: Page = await response.json();
        if (!controller.signal.aborted) setResult({ query, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ query, error: error instanceof Error ? error.message : "Catalog unavailable." });
      } finally { running = false; }
    }
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    void load();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [query]);
  return result?.query === query && query ? result : undefined;
}
