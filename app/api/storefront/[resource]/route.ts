import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { apiBase, resolveStore } from "@/storefront/server";

const emptyCart = { version: 0, items: [], subtotal: 0 };
const credential = /^[0-9a-f-]{36}$/i;

async function forward(request: NextRequest, context: RouteContext<"/api/storefront/[resource]">) {
  const { resource } = await context.params;
  const method = request.method;
  if (!(((resource === "events" || resource === "recover" || resource === "checkout") && method === "POST") ||
      (resource === "cart-contact" && method === "PUT") ||
      ((resource === "catalog" || resource === "checkout-status") && method === "GET") ||
      (resource === "cart" && (method === "GET" || method === "PUT")))) {
    return NextResponse.json({ error: "Unknown storefront endpoint." }, { status: 404 });
  }
  const host = request.headers.get("host");
  if (method !== "GET") {
    const origin = request.headers.get("origin");
    let sameOrigin = false;
    try {
      const url = new URL(origin ?? "");
      sameOrigin = url.host === host && ["http:", "https:"].includes(url.protocol);
    } catch {
      // Requests from the storefront browser carry an Origin header.
    }
    if (!sameOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Storefront origin required." }, { status: 403 });
    }
  }

  try {
    const slug = await resolveStore(host);
    if (!slug) return NextResponse.json({ error: "Store not found." }, { status: 404 });
    const cookieName = `feen_cart_${slug}`;
    const cookie = request.cookies.get(cookieName)?.value;
    const newCookie = resource === "cart" && (!cookie || !credential.test(cookie));
    const cartId = newCookie ? randomUUID() : cookie;
    const body = method === "GET" ? undefined : await request.text();
    if (body && new TextEncoder().encode(body).byteLength > 24576) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
    const search = resource === "catalog" || resource === "checkout-status" ? request.nextUrl.search : "";
    const upstream = await fetch(`${apiBase}/v1/storefronts/${slug}/${resource}${search}`, {
      method, body, cache: "no-store", signal: AbortSignal.timeout(resource === "checkout" ? 15000 : resource === "checkout-status" ? 10000 : 6500),
      headers: {
        "content-type": "application/json",
        "user-agent": request.headers.get("user-agent") ?? "",
        "sec-gpc": request.headers.get("sec-gpc") ?? "",
        ...(resource !== "events" && cartId ? { "x-feen-cart": cartId } : {}),
      },
    });
    const secure = request.nextUrl.protocol === "https:" ||
      !/^(?:localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost)(?::\d+)?$/i.test(host ?? "");
    if (resource === "recover" && upstream.ok) {
      const payload = await upstream.json() as { cartId?: string };
      const result = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
      if (payload.cartId && credential.test(payload.cartId)) {
        result.cookies.set(cookieName, payload.cartId, {
          httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30,
        });
      }
      return result;
    }
    const expired = resource === "cart" && upstream.status === 410;
    const result = expired && method === "GET"
      ? NextResponse.json(emptyCart)
      : new NextResponse(upstream.body, {
        status: upstream.status,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    if ((newCookie && upstream.ok && cartId) || expired) {
      result.cookies.set(cookieName, expired ? randomUUID() : cartId!, {
        httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30,
      });
    }
    return result;
  } catch {
    return NextResponse.json({ error: "Storefront service is temporarily unavailable." }, { status: 503 });
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
