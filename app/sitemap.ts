import type { MetadataRoute } from "next";
import { productPath } from "@/storefront/product-url";
import { canonicalStoreUrl, loadStore } from "@/storefront/server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const store = await loadStore();
  if (!store) return [];
  const base = canonicalStoreUrl(store.slug, store.store.primaryDomain);
  return [{ url: base }, ...store.store.products.map((product) => ({ url: new URL(productPath(product), base).href }))];
}
