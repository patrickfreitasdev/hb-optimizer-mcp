import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

export const SERVER_NAME = "hb-optimizer-mcp";
export const SERVER_VERSION = "2.0.0";

// Resolve project root from compiled dist/config.js -> project root.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");

export const SCREENSHOTS_BASE_DIR = path.join(PROJECT_ROOT, "screenshots");

export const FETCH_TIMEOUT_MS = 30_000;
export const PAGE_LOAD_TIMEOUT_MS = 30_000;
export const POST_LOAD_DELAY_MS = 2000;
export const POST_INTERACTION_DELAY_MS = 1500;
export const POPUP_DISMISS_DELAY_MS = 300;
export const POST_DISMISS_DELAY_MS = 500;

export const DEFAULT_VIEWPORT = { width: 1920, height: 1080 };
export const DEFAULT_DIFF_THRESHOLD = 10;
export const DEFAULT_MAX_ATTEMPTS = 10;

export const DEFAULT_VIEWPORTS = [
  { w: 1920, h: 1080, label: "desktop" },
  { w: 375, h: 812, label: "mobile" },
] as const;

/**
 * Sanitize a string for use as a directory name.
 */
export function sanitizeForPath(str: string): string {
  return str
    .replace(/https?:\/\//, "")
    .replace(/[^a-zA-Z0-9.-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 60);
}

/**
 * Get a screenshot work directory for a given site URL and operation label.
 * Creates the directory if it doesn't exist.
 *
 * Structure: screenshots/<sanitized-site-url>/<label>-<timestamp>/
 */
export function getScreenshotDir(siteUrl: string, label: string): string {
  const siteName = sanitizeForPath(siteUrl);
  const dir = path.join(SCREENSHOTS_BASE_DIR, siteName, `${label}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
