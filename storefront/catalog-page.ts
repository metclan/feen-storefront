"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Storefront } from "./types";

type Page = Pick<Storefront, "products" | "catalogPage">;

async function readCatalogPage(query: string, signal: AbortSignal): Promise<Page> {
  const response = await fetch(`/api/storefront/catalog?${query}`, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not refresh products. Try again shortly.");
  return response.json() as Promise<Page>;
}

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
        const data = await readCatalogPage(query, controller.signal);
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

export function useCatalogContinuation(scope: string, category: string, firstPage?: Page["catalogPage"]) {
  const currentRequest = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<{ scope: string; pages: Page[]; loading?: boolean; error?: string }>();
  const current = progress?.scope === scope ? progress : undefined;
  const pages = current?.pages;
  const info = pages?.at(-1)?.catalogPage ?? firstPage;
  const next = info && info.page < info.totalPages ? info.page + 1 : undefined;

  useEffect(() => () => {
    currentRequest.current?.abort();
    currentRequest.current = null;
  }, [scope]);

  const load = useCallback(async () => {
    if (!next || currentRequest.current) return;
    const controller = new AbortController();
    currentRequest.current = controller;
    setProgress({ scope, pages: pages ?? [], loading: true });
    try {
      const query = new URLSearchParams({ page: String(next), category }).toString();
      const page = await readCatalogPage(query, controller.signal);
      if (page.catalogPage?.page !== next) throw new Error("Could not load the next page. Try again.");
      if (!controller.signal.aborted) setProgress({ scope, pages: [...(pages ?? []), page] });
    } catch (error) {
      if (!controller.signal.aborted) setProgress({
        scope, pages: pages ?? [], error: error instanceof Error ? error.message : "Could not load more products.",
      });
    } finally {
      if (currentRequest.current === controller) currentRequest.current = null;
    }
  }, [category, next, pages, scope]);

  return { products: pages?.flatMap((page) => page.products) ?? [], hasMore: Boolean(next), loading: current?.loading, error: current?.error, load };
}
