export interface ViewportConfig {
  width: number;
  height: number;
}

export interface LabeledViewport {
  w: number;
  h: number;
  label: string;
}

export interface CaptureResult {
  screenshot_path: string;
  console_errors: string[];
  popups_dismissed: number;
}

export interface DiffResult {
  diff_percent: number;
  total_pixels: number;
  diff_pixels: number;
  diff_path: string | null;
  baseline_dimensions: { w: number; h: number };
  test_dimensions: { w: number; h: number };
}

export interface DiagnoseResult {
  url: string;
  page_title: string;
  console_errors: string[];
  console_warnings: string[];
  errors_before_interaction: string[];
  errors_after_interaction: string[];
  delayed_scripts: Array<{ src: string; id: string | null }>;
  scripts_still_delayed_after_interaction: number;
  critical_css_active: boolean;
  critical_css_id: string | null;
  critical_css_method: string | null;
  minified_assets_count: number;
  visible_text_length: number;
  popups_detected: number;
  summary: string;
}

export interface ExclusionSet {
  delay?: string[];
  critical?: string[];
  minify?: string[];
}

export interface DisableFlags {
  delay?: boolean;
  critical?: boolean;
  minify?: boolean;
}

export interface TestOptions {
  viewport_width?: number;
  viewport_height?: number;
  diff_threshold?: number;
}

export interface TestExclusionResult {
  baseline_errors: string[];
  test_errors: string[];
  new_errors: string[];
  diff_percent: number;
  diff_threshold: number;
  fixed: boolean;
  summary: string;
  exclusions_tested: ExclusionSet;
  screenshots: {
    baseline: string;
    test: string;
    diff: string | null;
  };
  work_directory: string;
}

export interface AuditOptions {
  diff_threshold?: number;
  viewports?: LabeledViewport[];
  max_exclusion_attempts?: number;
  test_pages?: string[];
}

export interface ModuleResult {
  status: "CLEAN" | "VISUAL_ISSUE" | "JS_ISSUE" | "BOTH" | "FIXED" | "MAX_ATTEMPTS_REACHED";
  new_errors: Array<{ page: string; viewport: string; error: string }>;
  max_diff_pct: number;
  exclusions: string[];
  screenshots: Record<string, { screenshot: string; diff_path: string | null; diff_pct: number }>;
}

export interface AuditReport {
  site_url: string;
  timestamp: string;
  diff_threshold: number;
  viewports: string[];
  pages_tested: string[];
  module_results: Record<string, ModuleResult>;
  pre_existing_errors: Array<{ page: string; viewport: string; error: string; source: string }>;
  final_diff_pct: number | null;
  recommended_hb_settings: {
    delay_js_exclusions: string[];
    critical_css_exclusions: string[];
  };
  attempts_used: number;
  status: string;
  work_directory?: string;
  error?: string;
  diagnosis?: {
    sources_collector_empty: boolean;
    live_dump_failed: boolean;
    live_dump_error: string | null;
    suggestions: string[];
  };
}

export interface HBModuleStatus {
  active: boolean;
  [key: string]: unknown;
}

export interface HBStatusResponse {
  hb_version?: string;
  modules: Record<string, HBModuleStatus>;
  exclusions?: Record<string, string[]>;
  woocommerce?: {
    active: boolean;
    pages: Record<string, string>;
  };
  [key: string]: unknown;
}

export interface AuditWooPagesResult {
  woocommerce_detected: boolean;
  pages_discovered: Record<string, string>;
  audit_report: AuditReport | null;
  error?: string;
}

export interface ScriptInfo {
  handle: string;
  src: string;
  ver?: string;
  deps?: string[];
}

export interface StyleInfo {
  handle: string;
  src: string;
  ver?: string;
  deps?: string[];
}

export interface HBScriptsResponse {
  scripts: ScriptInfo[];
  source?: string;
}

export interface HBStylesResponse {
  styles: StyleInfo[];
  source?: string;
}

export interface SiteCheckResult {
  status: HBStatusResponse;
  diagnosis: DiagnoseResult;
  scripts: HBScriptsResponse;
  styles: HBStylesResponse;
  summary: string;
  recommendations: string[];
}

export interface ModuleDisableFlags {
  disableDelay: boolean;
  disableCritical: boolean;
  disableMinify: boolean;
}

export interface ModuleTestConfig {
  name: string;
  disableOthers: ModuleDisableFlags;
  candidates: string[];
  paramKey: string;
}

export interface BinarySearchResult {
  exclusions: string[];
  solved: boolean;
  attempts: number;
}
