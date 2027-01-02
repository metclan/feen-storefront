import { cache } from "react";
import { headers } from "next/headers";
import type { Product, Storefront } from "./types";

export const apiBase = process.env.FEEN_API_URL ?? "http://127.0.0.1:4100";
const reserved = new Set([
  "www", "app", "api", "admin", "dashboard", "auth", "login", "register", "domains", "origin", "fallback",
  "worker-fallback", "support", "help", "mail", "smtp", "webmail", "ftp", "billing", "payments", "checkout",
  "assets", "static", "cdn", "status", "docs", "developer", "developers", "staging", "test", "demo", "security", "getfeen", "feen",
  ...(process.env.FEEN_RESERVED_SLUGS ?? "").split(",").map((name) => name.trim().toLowerCase()).filter(Boolean),
]);
const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export async function resolveStore(hostHeader: string | null) {
  const host = hostHeader?.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (!host) return null;
  if (host === "localhost" || host === "127.0.0.1") {
    const local = process.env.FEEN_LOCAL_STOREFRONT_SLUG;
    return local && slugPattern.test(local) ? local : null;
  }
  const rootDomain = process.env.FEEN_ROOT_DOMAIN ?? "getfeen.com";
  if (host === rootDomain) return null;
  for (const domain of [rootDomain, "localhost"]) {
    if (!host.endsWith(`.${domain}`)) continue;
    const slug = host.slice(0, -domain.length - 1);
    return slugPattern.test(slug) && !reserved.has(slug) ? slug : null;
  }
  if (!/^[a-z0-9.-]{1,253}$/.test(host)) return null;
  const answer = await fetch(`${apiBase}/v1/domains/${encodeURIComponent(host)}`, {
    cache: "no-store", signal: AbortSignal.timeout(4000),
  });
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error("Domain lookup unavailable.");
  const { slug } = await answer.json() as { slug: string };
  return slugPattern.test(slug) ? slug : null;
}

const requestStoreSlug = cache(async () => resolveStore((await headers()).get("host")));

export const loadStore = cache(async () => {
  const slug = await requestStoreSlug();
  if (!slug) return null;
  const response = await fetch(`${apiBase}/v1/storefronts/${slug}`, {
    cache: "no-store", signal: AbortSignal.timeout(4000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Store unavailable.");
  return { slug, store: await response.json() as Storefront & { template: string; primaryDomain?: string | null } };
});

export function canonicalStoreUrl(slug: string, primary?: string | null) {
  const root = process.env.FEEN_ROOT_DOMAIN ?? "getfeen.com";
  return `https://${primary ?? `${slug}.${root}`}`;
}

export const loadStoreProduct = cache(async (productSlug: string) => {
  if (productSlug.length > 240 || !/^[a-z0-9]+(?:-+[a-z0-9]+)*$/.test(productSlug)) return null;
  const slug = await requestStoreSlug();
  if (!slug) return null;
  const [entry, response] = await Promise.all([
    loadStore(),
    fetch(`${apiBase}/v1/storefronts/${slug}/products/${encodeURIComponent(productSlug)}`, {
      cache: "no-store", signal: AbortSignal.timeout(6500),
    }),
  ]);
  if (!entry || response.status === 404) return null;
  if (!response.ok) throw new Error("Product temporarily unavailable.");
  return { ...entry, product: await response.json() as Product };
});
