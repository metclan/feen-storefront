import type { ComponentType } from "react";
import type { Storefront } from "../types";
import Muse from "./muse/muse";

export const templates = {
  muse: Muse,
} satisfies Record<string, ComponentType<{ store: Storefront; slug: string }>>;

export type TemplateId = keyof typeof templates;
