import { NextResponse, type NextRequest } from "next/server";
import { apiBase, resolveStore } from "@/storefront/server";

export async function proxy(request: NextRequest) {
  if (!["GET", "HEAD"].includes(request.method) || request.nextUrl.searchParams.get("preview") === "1") return NextResponse.next();
  const host = request.headers.get("host")?.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "") ?? "";
  if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost")) return NextResponse.next();
  try {
    const store = await resolveStore(host);
    if (!store) return NextResponse.next();
    const result = await fetch(`${apiBase}/v1/storefronts/${store}/primary-domain`, {
      cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    if (!result.ok) return NextResponse.next();
    const { hostname } = await result.json() as { hostname: string | null };
    if (hostname && /^[a-z0-9.-]{1,253}$/.test(hostname) && hostname !== host) {
      const target = new URL(`https://${hostname}`);
      target.pathname = request.nextUrl.pathname;
      target.search = request.nextUrl.search;
      const response = NextResponse.redirect(target, 307);
      response.headers.set("cache-control", "private, no-store");
      return response;
    }
  } catch {}
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api(?:/|$)|_next(?:/|$)|recover(?:/|$)|checkout(?:/|$)|payments?(?:/|$)|webhooks?(?:/|$)|.*\\.).*)"],
};
