import type { ComponentType } from "react";
import type { Product, Storefront } from "../types";
import Muse from "./muse/muse";

export const templates = {
  muse: Muse,
} satisfies Record<string, ComponentType<{ store: Storefront; slug: string; product?: Product; initialCollection?: string }>>;

export type TemplateId = keyof typeof templates;
