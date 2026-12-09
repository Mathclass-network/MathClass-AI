/**
 * Site-level SEO constants.
 *
 * Page links stay relative: browsers and crawlers resolve them against the host
 * that served the page. Sitemaps and robots.txt need absolute URLs, so they get
 * the origin from the request headers in `requestBase`.
 */

export const SITE_NAME = "Chat Studio";

export const SITE_TAGLINE = "Your AI chat agent";

export const SITE_DESCRIPTION =
  "An AI chat agent that researches the web, reads and makes images, draws charts and remembers what matters — with every step shown as it happens.";

export function siteUrl(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

/**
 * Absolute origin for the current request: the host the proxy forwarded,
 * otherwise the request URL itself. Sitemaps and robots.txt need absolute URLs
 * to be valid.
 */
export function requestBase(request: Request): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) {
    try {
      return new URL(request.url).origin;
    } catch {
      return "";
    }
  }
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host);
  const proto = request.headers.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto.split(",")[0]!.trim()}://${host.split(",")[0]!.trim()}`;
}
