export { checkSite } from "./tools/check-site.js";
export { diagnosePage } from "./tools/diagnose.js";
export { getHBStatus, listScripts, listStyles, HBClient } from "./tools/hb-client.js";
export { testExclusion } from "./tools/test-exclusion.js";
export { auditSite } from "./tools/audit.js";
export { auditWooPages } from "./tools/audit-woo.js";
export { buildExclusionUrl } from "./tools/build-exclusion-url.js";
export { capturePage, BrowserManager } from "./tools/screenshot.js";
export { compareScreenshots } from "./tools/diff.js";
export { clearScreenshots } from "./tools/clear-screenshots.js";

export type {
  SiteCheckResult,
  DiagnoseResult,
  TestExclusionResult,
  AuditReport,
  CaptureResult,
  DiffResult,
  HBStatusResponse,
  HBScriptsResponse,
  HBStylesResponse,
  ExclusionSet,
  DisableFlags,
  ViewportConfig,
  AuditOptions,
  TestOptions,
} from "./types.js";
