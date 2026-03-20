#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SERVER_NAME, SERVER_VERSION } from "./config.js";
import { formatToolError } from "./errors.js";

import {
  DiagnosePageSchema,
  CheckSiteSchema,
  GetHBStatusSchema,
  ListScriptsSchema,
  ListStylesSchema,
  TestExclusionSchema,
  AuditSiteSchema,
  AuditWooPagesSchema,
  BuildExclusionUrlSchema,
  CapturePageSchema,
  CompareScreenshotsSchema,
  ClearScreenshotsSchema,
} from "./schemas/tool-schemas.js";

import { checkSite } from "./tools/check-site.js";
import { diagnosePage } from "./tools/diagnose.js";
import { getHBStatus, listScripts, listStyles } from "./tools/hb-client.js";
import { testExclusion } from "./tools/test-exclusion.js";
import { auditSite } from "./tools/audit.js";
import { auditWooPages } from "./tools/audit-woo.js";
import { buildExclusionUrl } from "./tools/build-exclusion-url.js";
import { capturePage } from "./tools/screenshot.js";
import { compareScreenshots } from "./tools/diff.js";
import { clearScreenshots } from "./tools/clear-screenshots.js";

// Import cleanup module to register exit handlers.
import "./cleanup.js";

const server = new McpServer({
  name: SERVER_NAME,
  version: SERVER_VERSION,
});

// ─── hb_check_site ──────────────────────────────────────────────────────────

server.registerTool(
  "hb_check_site",
  {
    title: "Check Site Health",
    description:
      "Run a comprehensive site health check in one call. Fetches HB module status, " +
      "diagnoses the homepage with Playwright, and lists all scripts/styles. " +
      "Returns a combined report with summary and recommendations.\n\n" +
      "WHEN TO USE: As the VERY FIRST step when investigating any Hummingbird issue. " +
      "This replaces the need to call get_status, diagnose_page, list_scripts, and list_styles separately.\n\n" +
      "RETURNS: HB module status, page diagnosis (console errors, delayed scripts, Critical CSS), " +
      "script/style inventory, human-readable summary, and actionable recommendations. " +
      "If WooCommerce is detected, the response includes discovered WooCommerce page URLs " +
      "(shop, cart, checkout, product, category) and recommends using hb_audit_woo_pages.",
    inputSchema: CheckSiteSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await checkSite(args.site_url, args.hb_key);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_diagnose_page ───────────────────────────────────────────────────────

server.registerTool(
  "hb_diagnose_page",
  {
    title: "Diagnose Page",
    description:
      "Quick diagnostic check for a single page. USE THIS FIRST before running a full audit. " +
      "Visits the page with Playwright, captures console errors, checks for Hummingbird markers " +
      "(delayed scripts via type='wphb-delay-type', Critical CSS, minified assets), and detects popup overlays.\n\n" +
      "WHEN TO USE: As the first investigation step when a user reports a page is broken, " +
      "slow, or has visual issues after enabling Hummingbird optimizations.\n\n" +
      "RETURNS: console errors (before/after interaction), delayed script list, Critical CSS status, " +
      "popup count, visible content check, and a summary of detected issues.\n\n" +
      "SUGGESTED FLOW: diagnose_page -> (if issues found) list_scripts/list_styles -> test_exclusion -> (if complex) audit_site",
    inputSchema: DiagnosePageSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await diagnosePage(args.url, {
        width: args.viewport_width,
        height: args.viewport_height,
      });
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_get_status ──────────────────────────────────────────────────────────

server.registerTool(
  "hb_get_status",
  {
    title: "Get HB Status",
    description:
      "Check Hummingbird plugin status: whether it's active, which modules are enabled " +
      "(Delay JS, Critical CSS, Minify, Page Cache), and current exclusion settings stored in the DB.\n\n" +
      "WHEN TO USE: To understand the current HB optimization state before diagnosing issues. " +
      "Also useful to verify the companion plugin is working and the API key is valid.\n\n" +
      "RETURNS: HB version, module active/inactive status, and all current exclusion lists.",
    inputSchema: GetHBStatusSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await getHBStatus(args.site_url, args.hb_key);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_list_scripts ────────────────────────────────────────────────────────

server.registerTool(
  "hb_list_scripts",
  {
    title: "List Scripts",
    description:
      "List all JavaScript handles and source URLs known to Hummingbird's Asset Optimization. " +
      "Data comes from HB's Sources_Collector (populated after an AO scan).\n\n" +
      "WHEN TO USE: After diagnose_page finds delayed scripts causing errors, use this to get " +
      "the full list of JS handles and their src URLs. The src URLs are what you pass to " +
      "test_exclusion's delay_exclusions parameter.\n\n" +
      "RETURNS: Array of {handle, src, ver, deps} for each script.",
    inputSchema: ListScriptsSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await listScripts(args.site_url, args.hb_key);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_list_styles ─────────────────────────────────────────────────────────

server.registerTool(
  "hb_list_styles",
  {
    title: "List Styles",
    description:
      "List all CSS handles and source URLs known to Hummingbird's Asset Optimization. " +
      "Data comes from HB's Sources_Collector (populated after an AO scan).\n\n" +
      "WHEN TO USE: When investigating Critical CSS or minification issues. Use the src URLs " +
      "for test_exclusion's critical_exclusions parameter.\n\n" +
      "RETURNS: Array of {handle, src, ver, deps} for each stylesheet.",
    inputSchema: ListStylesSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await listStyles(args.site_url, args.hb_key);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_test_exclusion ──────────────────────────────────────────────────────

server.registerTool(
  "hb_test_exclusion",
  {
    title: "Test Exclusion",
    description:
      "Test whether specific exclusion patterns fix a page's Hummingbird issues. " +
      "Captures a baseline screenshot (all HB modules disabled) and a test screenshot " +
      "(HB active with specified exclusions), then compares them pixel-by-pixel.\n\n" +
      "WHEN TO USE: After diagnose_page or list_scripts has identified suspect scripts/styles. " +
      "Use this to verify a specific exclusion fixes the page WITHOUT running a full audit.\n\n" +
      "RETURNS: visual diff percentage, new console errors, whether the exclusion fixed the issue, " +
      "and paths to baseline/test/diff screenshots.\n\n" +
      "EXAMPLE: If diagnose_page shows 'slider.min.js' causes errors, call test_exclusion with " +
      "delay_exclusions=['slider.min.js'] to verify.",
    inputSchema: TestExclusionSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await testExclusion(
        args.page_url,
        args.hb_key,
        {
          delay: args.delay_exclusions,
          critical: args.critical_exclusions,
          minify: args.minify_exclusions,
        },
        {
          viewport_width: args.viewport_width,
          viewport_height: args.viewport_height,
          diff_threshold: args.diff_threshold,
        },
      );
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_audit_site ──────────────────────────────────────────────────────────

server.registerTool(
  "hb_audit_site",
  {
    title: "Audit Site",
    description:
      "Run a full automated Hummingbird optimization audit with binary search. " +
      "Tests each HB module (Delay JS, Critical CSS, Minify) independently, " +
      "then uses binary search to find the minimal exclusion set that resolves issues.\n\n" +
      "WHEN TO USE: Only after diagnose_page has confirmed there are issues and you need " +
      "automated discovery of which specific scripts/styles to exclude. This is the most " +
      "thorough but slowest tool.\n\n" +
      "RETURNS: Detailed report with per-module status (CLEAN/VISUAL_ISSUE/JS_ISSUE/FIXED), " +
      "recommended HB exclusion settings, diff percentages, and screenshot paths.\n\n" +
      "SUGGESTED FLOW: diagnose_page -> list_scripts -> test_exclusion -> audit_site (only if needed)",
    inputSchema: AuditSiteSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await auditSite(args.site_url, args.hb_key, {
        diff_threshold: args.diff_threshold,
        viewports: args.viewports,
        max_exclusion_attempts: args.max_exclusion_attempts,
        test_pages: args.test_pages,
      });
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_audit_woo_pages ────────────────────────────────────────────────────

server.registerTool(
  "hb_audit_woo_pages",
  {
    title: "Audit WooCommerce Pages",
    description:
      "Auto-discover and audit WooCommerce pages (shop, product, category, cart, checkout). " +
      "Queries the site's REST API to find WooCommerce page URLs, then runs a full Hummingbird " +
      "audit on those pages using binary search to find minimal exclusion sets.\n\n" +
      "WHEN TO USE: When investigating Hummingbird issues on a WooCommerce site. This tool " +
      "automatically finds the right pages to test — no need to manually look up shop/product URLs.\n\n" +
      "RETURNS: Discovered WooCommerce page URLs and a full audit report with per-module status, " +
      "recommended exclusions, diff percentages, and screenshot paths.\n\n" +
      "PREREQUISITE: WooCommerce must be installed and active. The HB Optimizer Companion plugin " +
      "must be up to date to support WooCommerce page discovery.",
    inputSchema: AuditWooPagesSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await auditWooPages(args.site_url, args.hb_key, {
        diff_threshold: args.diff_threshold,
        viewports: args.viewports,
        max_exclusion_attempts: args.max_exclusion_attempts,
      });
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_build_exclusion_url ─────────────────────────────────────────────────

server.registerTool(
  "hb_build_exclusion_url",
  {
    title: "Build Exclusion URL",
    description:
      "Construct a URL with HB exclusion query parameters for manual testing in a browser. " +
      "Use this to generate a shareable test link that the site owner can open to verify fixes.\n\n" +
      "WHEN TO USE: After identifying exclusions that fix the issue, generate a URL the user " +
      "can paste into their browser to visually verify before applying settings permanently.",
    inputSchema: BuildExclusionUrlSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
  },
  async (args) => {
    try {
      const result = buildExclusionUrl(
        args.page_url,
        {
          delay: args.delay_exclusions,
          critical: args.critical_exclusions,
          minify: args.minify_exclusions,
        },
        {
          delay: args.disable_delay,
          critical: args.disable_critical,
          minify: args.disable_minify,
        },
      );
      return { content: [{ type: "text", text: result }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_capture_page ────────────────────────────────────────────────────────

server.registerTool(
  "hb_capture_page",
  {
    title: "Capture Page",
    description:
      "Take a full-page screenshot of any URL using Playwright. Scrolls to trigger lazy content, " +
      "simulates mouse movement to fire Delay JS, and dismisses popup overlays automatically.\n\n" +
      "WHEN TO USE: For manual before/after visual comparison, or to capture a specific page state. " +
      "Prefer diagnose_page for investigation and test_exclusion for testing fixes.\n\n" +
      "RETURNS: Screenshot file path, console errors collected during the visit, and popup dismiss count.",
    inputSchema: CapturePageSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    },
  },
  async (args) => {
    try {
      const result = await capturePage(args.url, {
        width: args.viewport_width,
        height: args.viewport_height,
      }, args.output_path);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_compare_screenshots ─────────────────────────────────────────────────

server.registerTool(
  "hb_compare_screenshots",
  {
    title: "Compare Screenshots",
    description:
      "Compare two screenshot images pixel-by-pixel and return the visual diff percentage. " +
      "Handles different image dimensions by padding. Generates a diff heatmap image.\n\n" +
      "WHEN TO USE: When you have two screenshots (e.g., from capture_page) and want to " +
      "quantify the visual difference.\n\n" +
      "RETURNS: diff_percent, total/diff pixel counts, diff image path, and both image dimensions.",
    inputSchema: CompareScreenshotsSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
  },
  async (args) => {
    try {
      const result = await compareScreenshots(
        args.baseline_path,
        args.test_path,
        args.diff_output_path,
      );
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── hb_clear_screenshots ──────────────────────────────────────────────────

server.registerTool(
  "hb_clear_screenshots",
  {
    title: "Clear Screenshots",
    description:
      "Delete saved screenshot files from previous tool runs. Screenshots are stored " +
      "in the project's screenshots/ directory, organized by site URL.\n\n" +
      "WHEN TO USE: To free disk space or remove stale screenshots after finishing an investigation. " +
      "Pass a site_url to delete only that site's screenshots, or omit to delete all.\n\n" +
      "RETURNS: List of deleted directories and any errors encountered.",
    inputSchema: ClearScreenshotsSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: false,
    },
  },
  async (args) => {
    try {
      const result = await clearScreenshots(args.site_url);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      return { content: [{ type: "text", text: formatToolError(error) }], isError: true };
    }
  },
);

// ─── Start server ───────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`${SERVER_NAME} v${SERVER_VERSION} running on stdio`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
