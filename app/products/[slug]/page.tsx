import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StoreAnalytics } from "@/storefront/analytics";
import { productPath } from "@/storefront/product-url";
import { canonicalStoreUrl, loadStoreProduct } from "@/storefront/server";
import { templates, type TemplateId } from "@/storefront/templates";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = await loadStoreProduct((await params).slug);
  if (!entry) notFound();
  const { product, store, slug } = entry;
  const base = canonicalStoreUrl(slug, store.primaryDomain);
  const url = new URL(productPath(product), base).href;
  const title = `${product.name} | ${store.name}`;
  const price = new Intl.NumberFormat(store.locale, { style: "currency", currency: store.currency }).format(product.price);
  const description = (product.description.trim() || [product.brand, product.category, price].filter(Boolean).join(" · "))
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  const image = product.image.src && URL.canParse(product.image.src, base) ? new URL(product.image.src, base) : undefined;
  const images = image?.protocol === "https:" ? [{ url: image.href, alt: product.name }] : undefined;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, siteName: store.name, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images: images?.map(({ url }) => url) },
  };
}

export default async function ProductPage({ params }: Props) {
  const entry = await loadStoreProduct((await params).slug);
  if (!entry || !Object.hasOwn(templates, entry.store.template)) notFound();
  const Template = templates[entry.store.template as TemplateId];
  return <StoreAnalytics key={entry.slug} slug={entry.slug}>
    <Template store={entry.store} slug={entry.slug} product={entry.product} />
  </StoreAnalytics>;
}
