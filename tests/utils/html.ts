/**
 * Helpers for inspecting the served SPA shell. Asset file names are content
 * hashed and therefore differ between builds/environments, so tests always
 * discover them from index.html instead of hardcoding them.
 */
const SCRIPT_SRC_RE = /<script[^>]+src=["']([^"']+)["']/gi
const STYLESHEET_TAG_RE = /<link[^>]+rel=["']stylesheet["'][^>]*>/gi
const HREF_RE = /href=["']([^"']+)["']/i
const ABSOLUTE_URL_RE = /^https?:\/\//i
const LEADING_DOT_SLASH_RE = /^\.?\//

export function extractScriptSrcs(html: string): string[] {
  return Array.from(html.matchAll(SCRIPT_SRC_RE), m => m[1])
}

export function extractStylesheetHrefs(html: string): string[] {
  return Array.from(html.matchAll(STYLESHEET_TAG_RE), tag => tag[0].match(HREF_RE)?.[1])
    .filter((href): href is string => Boolean(href))
}

/** Turn an index.html-relative asset reference into a server absolute path. */
export function toServerPath(assetRef: string): string {
  if (ABSOLUTE_URL_RE.test(assetRef)) { return new URL(assetRef).pathname }
  return `/${assetRef.replace(LEADING_DOT_SLASH_RE, '')}`
}
