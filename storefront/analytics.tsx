"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Event =
  | { type: "PAGE_VIEW" | "HEARTBEAT" | "VIEW_CART" }
  | { type: "PRODUCT_VIEW" | "ADD_TO_WISHLIST" | "REMOVE_FROM_WISHLIST"; productId: string }
  | { type: "CATEGORY_VIEW"; category: string }
  | { type: "SEARCH_RESULT_CLICK"; productId: string; query: string }
  | { type: "SEARCH"; query: string; resultCount: number };

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
type BatchEvent = Event & { id: string };
type Identity = { visitorId: string; sessionId: string };
const IDLE = 30 * 60000;

function createTracker(slug: string) {
  let enabled = false;
  let queue: BatchEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> | undefined;
  let retry = 1000;
  let identity: Identity | undefined;
  let touchedAt = 0;
  let trackPage = true;
  const prefKey = `feen_analytics_${slug}`;
  const visitorKey = `feen_visitor_${slug}`;
  const sessionKey = `feen_session_${slug}`;

  function eligible() {
    return !("globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true) &&
      new URLSearchParams(location.search).get("preview") !== "1" &&
      !/bot\b|crawl|spider|preview|slurp/i.test(navigator.userAgent);
  }

  function getIdentity() {
    if (identity && Date.now() - touchedAt < IDLE) {
      touchedAt = Date.now();
      try {
        sessionStorage.setItem(sessionKey, JSON.stringify({ sessionId: identity.sessionId, at: touchedAt }));
      } catch {}
      return identity;
    }
    try {
      const previous = JSON.parse(sessionStorage.getItem(sessionKey) ?? "null");
      const visitorId = localStorage.getItem(visitorKey) ?? crypto.randomUUID();
      const sessionId = previous?.sessionId && Date.now() - previous.at < IDLE
        ? previous.sessionId as string : crypto.randomUUID();
      localStorage.setItem(visitorKey, visitorId);
      sessionStorage.setItem(sessionKey, JSON.stringify({ sessionId, at: Date.now() }));
      identity = { visitorId, sessionId };
    } catch {
      identity = { visitorId: crypto.randomUUID(), sessionId: crypto.randomUUID() };
    }
    touchedAt = Date.now();
    return identity;
  }

  function schedule(delay = 650) {
    if (!timer) timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, delay);
  }

  function flush(): Promise<void> {
    if (pending) return pending;
    if (timer) clearTimeout(timer);
    timer = undefined;
    if (!enabled || !queue.length) return Promise.resolve();
    const sent = queue.splice(0, 20);
    const query = new URLSearchParams(location.search);
    const attribution = Object.fromEntries(UTM_KEYS.flatMap((key) => {
      const value = query.get(key);
      return value ? [[key, value.slice(0, 100)]] : [];
    }));
    let referrer: string | undefined;
    if (document.referrer) {
      const url = new URL(document.referrer);
      if (url.hostname !== location.hostname) referrer = url.hostname;
    }
    const body = JSON.stringify({ ...getIdentity(), attribution, referrer, events: sent });
    pending = fetch("/api/storefront/events", {
      method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true,
    }).then((response) => {
      if (response.status >= 500 || response.status === 429) throw new Error("Retry analytics");
      retry = 1000;
    }).catch(() => {
      if (enabled) {
        queue = [...sent, ...queue].slice(-60);
        schedule(retry);
        retry = Math.min(retry * 2, 30000);
      }
    }).finally(() => {
      pending = undefined;
      if (enabled && queue.length) schedule();
    });
    return pending;
  }

  function track(event: Event) {
    if (!enabled || !eligible() || !globalThis.crypto?.randomUUID) return;
    if ("query" in event && (!/^[\p{L}\p{N} .'’-]+$/u.test(event.query) ||
        /\d[ .-]*\d[ .-]*\d[ .-]*\d|\b(?:https?|www|password|passcode)\b/iu.test(event.query))) return;
    getIdentity();
    queue = [...queue, { ...event, id: crypto.randomUUID() }].slice(-60);
    schedule();
  }

  function setConsent(value: boolean) {
    enabled = value && eligible() && Boolean(globalThis.crypto?.randomUUID);
    try {
      localStorage.setItem(prefKey, enabled ? "yes" : "no");
      if (!enabled) {
        localStorage.removeItem(visitorKey);
        sessionStorage.removeItem(sessionKey);
      }
    } catch {}
    if (!enabled) {
      queue = [];
      identity = undefined;
      trackPage = true;
    } else if (trackPage) {
      trackPage = false;
      track({ type: "PAGE_VIEW" });
    }
    return enabled;
  }

  return {
    track, setConsent,
    resume() {
      let selected = false;
      try { selected = localStorage.getItem(prefKey) === "yes"; } catch {}
      return setConsent(selected);
    },
    flush,
    async cartSession() {
      if (!enabled || !eligible()) return undefined;
      // Drain browser activity before the authoritative cart event is recorded.
      await flush();
      if (!enabled || queue.length) return undefined;
      return getIdentity().sessionId;
    },
  };
}

type TrackingContext = { analytics: ReturnType<typeof createTracker>; consent: boolean; updateConsent: (value: boolean) => void };
const Tracking = createContext<TrackingContext | null>(null);

export function StoreAnalytics({ slug, children }: { slug: string; children: ReactNode }) {
  const analytics = useMemo(() => createTracker(slug), [slug]);
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setConsent(analytics.resume()));
    const update = () => {
      if (document.visibilityState === "visible") analytics.track({ type: "HEARTBEAT" });
      else void analytics.flush();
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") analytics.track({ type: "HEARTBEAT" });
    }, 60000);
    const hide = () => void analytics.flush();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("pagehide", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pagehide", hide);
    };
  }, [analytics]);

  return (
    <Tracking.Provider value={{ analytics, consent, updateConsent: (value) => setConsent(analytics.setConsent(value)) }}>
      {children}
    </Tracking.Provider>
  );
}

export function useStoreAnalytics() {
  const tracking = useContext(Tracking);
  if (!tracking) throw new Error("StoreAnalytics provider is required.");
  return tracking;
}
