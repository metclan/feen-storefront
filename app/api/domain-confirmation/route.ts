import { apiBase } from "@/storefront/server";

export async function HEAD(request: Request) {
  const host = request.headers.get("host")?.toLowerCase() ?? "";
  const token = request.headers.get("x-feen-domain-probe") ?? "";
  const secret = process.env.FEEN_DOMAIN_PROBE_SECRET ?? "";
  if (Buffer.byteLength(secret) < 32 || !/^[a-z0-9.-]{1,253}$/.test(host) || !/^[\w-]{43}$/.test(token)) return new Response(null, { status: 404 });
  try {
    const result = await fetch(`${apiBase}/v1/domains/${encodeURIComponent(host)}/probe`, {
      method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(3000),
      headers: { "x-feen-domain-probe": token, "x-feen-probe-auth": secret },
    });
    const proof = result.headers.get("x-feen-domain-confirmed") ?? "";
    if (result.status === 204 && /^[\w-]{43}$/.test(proof)) {
      return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-feen-domain-confirmed": proof } });
    }
  } catch {}
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}
