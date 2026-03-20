/**
 * Convert encoded brackets back to literals in a URL string.
 *
 * URLSearchParams encodes [] as %5B%5D, but some web servers (notably nginx
 * in Local by Flywheel) don't decode them before passing to PHP, which breaks
 * PHP's $_GET array parsing. Literal brackets are safe in query strings per
 * RFC 3986 and handled correctly by all major browsers and servers.
 */
export function urlWithLiteralBrackets(url: URL): string {
  return url.toString().replace(/%5B/gi, "[").replace(/%5D/gi, "]");
}
