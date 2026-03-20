import { HBClient } from "./hb-client.js";
import { diagnosePage } from "./diagnose.js";
import type {
  SiteCheckResult,
  HBStatusResponse,
  HBScriptsResponse,
  HBStylesResponse,
  DiagnoseResult,
} from "../types.js";

export async function checkSite(siteUrl: string, apiKey: string): Promise<SiteCheckResult> {
  const client = new HBClient(siteUrl, apiKey);

  const [status, diagnosis, scripts, styles] = await Promise.all([
    client.getStatus(),
    diagnosePage(siteUrl),
    client.getScripts(),
    client.getStyles(),
  ]);

  const summary = buildSummary(status, diagnosis);
  const recommendations = buildRecommendations(status, diagnosis, scripts, styles);

  return { status, diagnosis, scripts, styles, summary, recommendations };
}

function buildSummary(status: HBStatusResponse, diagnosis: DiagnoseResult): string {
  const lines: string[] = [];

  lines.push(`Site: ${diagnosis.url}`);
  lines.push(`Page title: ${diagnosis.page_title}`);

  if (status.hb_version) {
    lines.push(`Hummingbird version: ${status.hb_version}`);
  }

  const activeModules = Object.entries(status.modules || {})
    .filter(([, m]) => m.active)
    .map(([name]) => name);

  if (activeModules.length > 0) {
    lines.push(`Active modules: ${activeModules.join(", ")}`);
  } else {
    lines.push("No HB modules currently active.");
  }

  lines.push("");
  lines.push(diagnosis.summary);

  return lines.join("\n");
}

function buildRecommendations(
  status: HBStatusResponse,
  diagnosis: DiagnoseResult,
  scripts: HBScriptsResponse,
  styles: HBStylesResponse,
): string[] {
  const recs: string[] = [];

  if (diagnosis.errors_after_interaction.length > 0) {
    recs.push(
      "Delay JS is causing JavaScript errors after user interaction. " +
        "Use hb_test_exclusion to identify which scripts need to be excluded from Delay JS.",
    );
  }

  if (diagnosis.delayed_scripts.length > 0 && diagnosis.console_errors.length > 0) {
    const scriptHints = diagnosis.delayed_scripts
      .slice(0, 3)
      .map((s) => s.src)
      .join(", ");
    recs.push(
      `Consider testing exclusions for these delayed scripts: ${scriptHints}`,
    );
  }

  if (diagnosis.popups_detected > 0) {
    recs.push(
      "Popup overlays detected. These may interfere with visual comparison tools. " +
        "Consider excluding popup scripts from Delay JS.",
    );
  }

  if (diagnosis.critical_css_active && diagnosis.console_errors.length > 0) {
    recs.push(
      "Critical CSS is active and there are console errors. " +
        "Test with hb_test_exclusion using critical_exclusions to check if Critical CSS is causing layout issues.",
    );
  }

  if (status.woocommerce?.active) {
    const wooPages = Object.entries(status.woocommerce.pages || {})
      .map(([type, url]) => `${type}: ${url}`)
      .slice(0, 4);
    recs.push(
      `WooCommerce detected. Use hb_audit_woo_pages to automatically test shop, product, and category pages. ` +
        `Discovered pages: ${wooPages.join("; ")}`,
    );
  }

  if ((!scripts.scripts || scripts.scripts.length === 0) && (!styles.styles || styles.styles.length === 0)) {
    recs.push(
      "Asset Optimization data is empty. Run HB Asset Optimization scan first " +
        "(Dashboard > Hummingbird > Asset Optimization > Re-Check Files).",
    );
  }

  if (recs.length === 0) {
    recs.push("No immediate issues detected. The site appears to be running well with current HB settings.");
  }

  return recs;
}
