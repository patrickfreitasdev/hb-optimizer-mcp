import type { ExclusionSet, DisableFlags } from "../types.js";
import { urlWithLiteralBrackets } from "../utils/url-builder.js";

export function buildExclusionUrl(
  pageUrl: string,
  exclusions: ExclusionSet = {},
  disableModules: DisableFlags = {},
): string {
  const url = new URL(pageUrl);

  if (disableModules.delay) url.searchParams.set("hb_disable_delay", "1");
  if (disableModules.critical) url.searchParams.set("hb_disable_critical", "1");
  if (disableModules.minify) url.searchParams.set("hb_disable_minify", "1");

  if (exclusions.delay) {
    for (const v of exclusions.delay) {
      url.searchParams.append("hb_exc_delay[]", v);
    }
  }
  if (exclusions.critical) {
    for (const v of exclusions.critical) {
      url.searchParams.append("hb_exc_critical[]", v);
    }
  }
  if (exclusions.minify) {
    for (const v of exclusions.minify) {
      url.searchParams.append("hb_exc_minify[]", v);
    }
  }

  url.searchParams.set("_hb_nocache", Date.now().toString());

  return urlWithLiteralBrackets(url);
}
