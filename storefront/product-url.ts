import type { Product } from "./types";

export function productPath(product: Pick<Product, "id" | "name" | "slug">) {
  if (product.slug) return "/products/" + encodeURIComponent(product.slug);
  const name = product.name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100).replace(/-$/, "");
  return "/products/" + (name ? `${name}--${product.id}` : product.id);
}
