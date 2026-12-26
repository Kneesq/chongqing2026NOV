export const DEFAULT_TRIP_SLUG = "chongqing-2026-nov";
export const VALID_TABS = ["info", "itinerary", "packing", "ledger"];

/**
 * Parses both clean History API paths (/trip/:slug) and GitHub Pages-safe
 * hash routes (#/trip/:slug or #/trip/:slug/:tab or legacy #:tab).
 */
export function parseTripRoute(pathname = "/", hash = "") {
  const cleanHash = String(hash || "").replace(/^#/, "");
  const cleanPath = String(pathname || "/");

  // 1. Check hash route: #/trip/:slug(/:tab)?
  const hashTripMatch = cleanHash.match(/^\/?trip\/([^\/?#]+)(?:\/([^\/?#]+))?/i);
  if (hashTripMatch) {
    const slug = decodeURIComponent(hashTripMatch[1]).trim() || DEFAULT_TRIP_SLUG;
    const rawTab = (hashTripMatch[2] || "").toLowerCase();
    return {
      slug,
      tab: VALID_TABS.includes(rawTab) ? rawTab : null,
      source: "hash"
    };
  }

  // 2. Check clean path route: /trip/:slug or /<repo>/trip/:slug
  const pathTripMatch = cleanPath.match(/\/trip\/([^\/?#]+)/i);
  if (pathTripMatch) {
    const slug = decodeURIComponent(pathTripMatch[1]).trim() || DEFAULT_TRIP_SLUG;
    const rawTab = cleanHash.replace(/^\//, "").toLowerCase();
    return {
      slug,
      tab: VALID_TABS.includes(rawTab) ? rawTab : null,
      source: "path"
    };
  }

  // 3. Fallback: root / or legacy #info / #itinerary / #packing / #ledger
  const legacyTab = cleanHash.replace(/^\//, "").toLowerCase();
  return {
    slug: DEFAULT_TRIP_SLUG,
    tab: VALID_TABS.includes(legacyTab) ? legacyTab : null,
    source: "default"
  };
}

/**
 * Updates browser hash cleanly so GitHub Pages hard refresh never 404s,
 * while preserving clean /trip/:slug pathname if user entered via path route.
 */
export function buildRouteHash(slug, tab = "info") {
  const safeSlug = encodeURIComponent(slug || DEFAULT_TRIP_SLUG);
  const safeTab = VALID_TABS.includes(tab) ? tab : "info";
  return `#/trip/${safeSlug}/${safeTab}`;
}

export function syncBrowserRoute(slug, tab = "info") {
  if (typeof window === "undefined" || !window.history || !window.history.replaceState) return;
  const currentPath = window.location.pathname || "/";
  const nextHash = buildRouteHash(slug, tab);
  if (currentPath.match(/\/trip\/[^\/?#]+/i)) {
    // Keep clean /trip/:slug path if already on path route; store tab in hash
    window.history.replaceState(null, "", `${currentPath}#${tab}`);
  } else {
    window.history.replaceState(null, "", nextHash);
  }
}
