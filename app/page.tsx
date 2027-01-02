import { notFound } from "next/navigation";
import { CatalogRefresh } from "@/storefront/catalog-refresh";
import { StoreAnalytics } from "@/storefront/analytics";
import { canonicalStoreUrl, loadStore } from "@/storefront/server";
import { templates, type TemplateId } from "@/storefront/templates";

export async function generateMetadata() {
  try {
    const entry = await loadStore();
    return {
      title: entry?.store.name ?? "Feen storefront",
      alternates: entry ? { canonical: canonicalStoreUrl(entry.slug, entry.store.primaryDomain) } : undefined,
    };
  } catch {
    return { title: "Feen storefront" };
  }
}

export default async function Home({ searchParams }: { searchParams: Promise<{ collection?: string }> }) {
  let entry;
  try {
    entry = await loadStore();
  } catch {
    return <main className="store-message"><h1>Store unavailable</h1><p>Please try again in a moment.</p></main>;
  }
  if (!entry || !Object.hasOwn(templates, entry.store.template)) notFound();
  const Template = templates[entry.store.template as TemplateId];

  const requested = (await searchParams).collection;
  const initialCollection = requested && [...entry.store.categories, "Shop all", "Wishlist", "Offers"].includes(requested) ? requested : "";
  return (
    <StoreAnalytics key={entry.slug} slug={entry.slug}>
      {entry.store.catalogMode === "external" && <CatalogRefresh />}
      <Template key={entry.store.catalogMode ?? "feen"} store={entry.store} slug={entry.slug} initialCollection={initialCollection} />
    </StoreAnalytics>
  );
}
