export const SERVER_NAME = "hb-optimizer-mcp";
export const SERVER_VERSION = "2.0.0";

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
