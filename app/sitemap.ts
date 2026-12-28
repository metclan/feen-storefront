import type { MetadataRoute } from "next";
import { canonicalStoreUrl, loadStore } from "@/storefront/server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const store = await loadStore();
  return store ? [{ url: canonicalStoreUrl(store.slug, store.store.primaryDomain) }] : [];
}
