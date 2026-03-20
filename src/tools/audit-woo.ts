import { HBClient } from "./hb-client.js";
import { auditSite } from "./audit.js";
import type { AuditOptions, AuditWooPagesResult } from "../types.js";

export async function auditWooPages(
  siteUrl: string,
  apiKey: string,
  options: AuditOptions = {},
): Promise<AuditWooPagesResult> {
  const client = new HBClient(siteUrl, apiKey);

  let status;
  try {
    status = await client.getStatus();
  } catch (e: unknown) {
    return {
      woocommerce_detected: false,
      pages_discovered: {},
      audit_report: null,
      error: `Failed to fetch site status: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  if (!status.woocommerce?.active || !status.woocommerce.pages) {
    return {
      woocommerce_detected: false,
      pages_discovered: {},
      audit_report: null,
      error:
        "WooCommerce is not detected on this site. Ensure WooCommerce is installed and active, " +
        "and the HB Optimizer Companion plugin is up to date.",
    };
  }

  const wooPages = status.woocommerce.pages;
  const testPages: string[] = [];

  // Include the most important WooCommerce page types for testing.
  const priorityKeys = ["shop", "sample_product", "sample_category", "cart", "checkout"];
  for (const key of priorityKeys) {
    if (wooPages[key]) {
      testPages.push(wooPages[key]);
    }
  }

  if (testPages.length === 0) {
    return {
      woocommerce_detected: true,
      pages_discovered: wooPages,
      audit_report: null,
      error: "WooCommerce is active but no page URLs could be discovered. Check your WooCommerce page settings.",
    };
  }

  const auditReport = await auditSite(siteUrl, apiKey, {
    ...options,
    test_pages: testPages,
  });

  return {
    woocommerce_detected: true,
    pages_discovered: wooPages,
    audit_report: auditReport,
  };
}
