import { notFound } from "next/navigation";
import { StoreAnalytics } from "@/storefront/analytics";
import { loadStore } from "@/storefront/server";
import { templates, type TemplateId } from "@/storefront/templates";

export async function generateMetadata() {
  try {
    const entry = await loadStore();
    return { title: entry?.store.name ?? "Feen storefront" };
  } catch {
    return { title: "Feen storefront" };
  }
}

export default async function Home() {
  let entry;
  try {
    entry = await loadStore();
  } catch {
    return <main className="store-message"><h1>Store unavailable</h1><p>Please try again in a moment.</p></main>;
  }
  if (!entry || !Object.hasOwn(templates, entry.store.template)) notFound();
  const Template = templates[entry.store.template as TemplateId];

  return (
    <StoreAnalytics key={entry.slug} slug={entry.slug}>
      <Template store={entry.store} slug={entry.slug} />
    </StoreAnalytics>
  );
}
