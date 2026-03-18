import { HBClient } from "./hb-client.js";
import { capturePage, BrowserManager } from "./screenshot.js";
import { compareScreenshots } from "./diff.js";
import { registerCleanup } from "../cleanup.js";
import { DEFAULT_DIFF_THRESHOLD, DEFAULT_MAX_ATTEMPTS, DEFAULT_VIEWPORTS } from "../config.js";
import type {
  AuditReport,
  AuditOptions,
  ModuleResult,
  ModuleDisableFlags,
  ModuleTestConfig,
  BinarySearchResult,
  CaptureResult,
  LabeledViewport,
  HBScriptsResponse,
  HBStylesResponse,
} from "../types.js";
import path from "path";
import os from "os";
import fs from "fs";
import type { Browser } from "playwright";

export async function auditSite(
  siteUrl: string,
  apiKey: string,
  options: AuditOptions = {},
): Promise<AuditReport> {
  const {
    diff_threshold = DEFAULT_DIFF_THRESHOLD,
    viewports = DEFAULT_VIEWPORTS as unknown as LabeledViewport[],
    max_exclusion_attempts = DEFAULT_MAX_ATTEMPTS,
    test_pages = [],
  } = options;

  const client = new HBClient(siteUrl, apiKey);
  const workDir = path.join(os.tmpdir(), `hb-audit-${Date.now()}`);
  fs.mkdirSync(workDir, { recursive: true });
  registerCleanup(workDir);

  const report: AuditReport = {
    site_url: siteUrl,
    timestamp: new Date().toISOString(),
    diff_threshold,
    viewports: viewports.map((v) => v.label),
    pages_tested: [],
    module_results: {},
    pre_existing_errors: [],
    final_diff_pct: null,
    recommended_hb_settings: { delay_js_exclusions: [], critical_css_exclusions: [] },
    attempts_used: 0,
    status: "pending",
  };

  const browserManager = new BrowserManager();

  try {
    const browser = await browserManager.launch();

    // Discover test pages.
    const pages = test_pages.length > 0 ? test_pages : [siteUrl.replace(/\/+$/, "") + "/"];
    report.pages_tested = pages;

    // Fetch candidate scripts/styles.
    let scriptsData: HBScriptsResponse;
    let stylesData: HBStylesResponse;
    try {
      scriptsData = await client.getScripts();
      stylesData = await client.getStyles();
    } catch (e: unknown) {
      report.status = "error";
      report.error = `Failed to fetch scripts/styles: ${e instanceof Error ? e.message : String(e)}`;
      return report;
    }

    // Fallback to live dump if Sources_Collector is empty.
    if ((!scriptsData.scripts || scriptsData.scripts.length === 0) && pages.length > 0) {
      let liveDumpError: string | null = null;
      try {
        const liveData = await client.dumpAssets(pages[0]);
        if (liveData.scripts) {
          scriptsData = { scripts: Object.values(liveData.scripts), source: "live_dump" };
        }
        if (liveData.styles) {
          stylesData = { styles: Object.values(liveData.styles), source: "live_dump" };
        }
      } catch (e: unknown) {
        liveDumpError = e instanceof Error ? e.message : String(e);
      }

      const hasScripts = scriptsData.scripts && scriptsData.scripts.length > 0;
      const hasStyles = stylesData.styles && stylesData.styles.length > 0;

      if (!hasScripts && !hasStyles) {
        report.status = "error";
        report.error = "No scripts or styles found. Cannot perform meaningful audit.";
        report.diagnosis = {
          sources_collector_empty: true,
          live_dump_failed: !!liveDumpError,
          live_dump_error: liveDumpError,
          suggestions: [
            "Ensure Hummingbird Asset Optimization has been run at least once (Dashboard > Hummingbird > Asset Optimization > Re-Check Files)",
            "Visit any frontend page so HB can collect asset data",
            "Check that the HB Optimizer Companion plugin is activated",
            "Try visiting a page with ?hb_dump_assets=1&hb_key=YOUR_KEY to verify the fallback works",
          ],
        };
        return report;
      }
    }

    const urlHandleMap = client.buildUrlHandleMap(scriptsData, stylesData);

    // Phase A: Baseline (HB fully disabled).
    const baselines: Record<string, Record<string, CaptureResult>> = {};

    for (const pageUrl of pages) {
      baselines[pageUrl] = {};

      for (const viewport of viewports) {
        const disabledUrl = buildModuleUrl(pageUrl, {
          disableDelay: true,
          disableCritical: true,
          disableMinify: true,
        });

        const result = await capturePage(
          disabledUrl,
          { width: viewport.w, height: viewport.h },
          path.join(workDir, `baseline-${sanitize(pageUrl)}-${viewport.label}.png`),
          browser,
        );

        baselines[pageUrl][viewport.label] = result;

        if (result.console_errors.length > 0) {
          report.pre_existing_errors.push(
            ...result.console_errors.map((e) => ({
              page: pageUrl,
              viewport: viewport.label,
              error: e,
              source: "pre_existing",
            })),
          );
        }
      }
    }

    // Phase B: Module Isolation.
    const modules: ModuleTestConfig[] = [
      {
        name: "delay_js",
        disableOthers: { disableDelay: false, disableCritical: true, disableMinify: true },
        candidates: (scriptsData.scripts || []).map((s) => extractSrcPattern(s.src)).filter(Boolean) as string[],
        paramKey: "hb_exc_delay[]",
      },
      {
        name: "critical_css",
        disableOthers: { disableDelay: true, disableCritical: false, disableMinify: true },
        candidates: (stylesData.styles || []).map((s) => extractSrcPattern(s.src)).filter(Boolean) as string[],
        paramKey: "hb_exc_critical[]",
      },
      {
        name: "minify",
        disableOthers: { disableDelay: true, disableCritical: true, disableMinify: false },
        candidates: [
          ...(scriptsData.scripts || []).map((s) => s.handle),
          ...(stylesData.styles || []).map((s) => s.handle),
        ],
        paramKey: "hb_exc_minify[]",
      },
    ];

    for (const mod of modules) {
      const modResult: ModuleResult = {
        status: "CLEAN",
        new_errors: [],
        max_diff_pct: 0,
        exclusions: [],
        screenshots: {},
      };

      for (const pageUrl of pages) {
        for (const viewport of viewports) {
          const testUrl = buildModuleUrl(pageUrl, mod.disableOthers);
          const result = await capturePage(
            testUrl,
            { width: viewport.w, height: viewport.h },
            path.join(workDir, `${mod.name}-${sanitize(pageUrl)}-${viewport.label}.png`),
            browser,
          );

          const baseline = baselines[pageUrl][viewport.label];
          const diff = await compareScreenshots(
            baseline.screenshot_path,
            result.screenshot_path,
            path.join(workDir, `diff-${mod.name}-${sanitize(pageUrl)}-${viewport.label}.png`),
          );

          const preExistingSet = new Set(baseline.console_errors);
          const newErrors = result.console_errors.filter((e) => !preExistingSet.has(e));

          if (newErrors.length > 0) {
            modResult.new_errors.push(
              ...newErrors.map((e) => ({ page: pageUrl, viewport: viewport.label, error: e })),
            );
          }

          modResult.max_diff_pct = Math.max(modResult.max_diff_pct, diff.diff_percent);
          modResult.screenshots[`${pageUrl}-${viewport.label}`] = {
            screenshot: result.screenshot_path,
            diff_path: diff.diff_path,
            diff_pct: diff.diff_percent,
          };
        }
      }

      // Classify module.
      const hasVisualIssue = modResult.max_diff_pct > diff_threshold;
      const hasJsIssue = modResult.new_errors.length > 0;

      if (hasVisualIssue && hasJsIssue) {
        modResult.status = "BOTH";
      } else if (hasVisualIssue) {
        modResult.status = "VISUAL_ISSUE";
      } else if (hasJsIssue) {
        modResult.status = "JS_ISSUE";
      } else {
        modResult.status = "CLEAN";
      }

      report.module_results[mod.name] = modResult;
    }

    // Phase C: Binary Search Exclusion.
    for (const mod of modules) {
      const modResult = report.module_results[mod.name];
      if (modResult.status === "CLEAN") continue;

      let candidates = mod.candidates.filter(Boolean);
      if (candidates.length === 0) continue;

      if (modResult.new_errors.length > 0) {
        candidates = prioritizeCandidates(candidates, modResult.new_errors, urlHandleMap);
      }

      const solution = await binarySearchExclusions({
        candidates,
        paramKey: mod.paramKey,
        pages,
        viewports,
        baselines,
        diffThreshold: diff_threshold,
        maxAttempts: max_exclusion_attempts,
        workDir,
        modName: mod.name,
        disableOthers: mod.disableOthers,
        browser,
      });

      modResult.exclusions = solution.exclusions;
      if (solution.solved) {
        modResult.status = "FIXED";
      } else if (solution.attempts >= max_exclusion_attempts) {
        modResult.status = "MAX_ATTEMPTS_REACHED";
      }

      report.attempts_used += solution.attempts;
    }

    // Phase D: Combined Verification + Report.
    const allDelayExclusions = report.module_results.delay_js?.exclusions || [];
    const allCriticalExclusions = report.module_results.critical_css?.exclusions || [];

    report.recommended_hb_settings.delay_js_exclusions = allDelayExclusions;
    report.recommended_hb_settings.critical_css_exclusions = allCriticalExclusions;

    if (allDelayExclusions.length > 0 || allCriticalExclusions.length > 0) {
      for (const pageUrl of pages) {
        for (const viewport of viewports) {
          const finalUrl = buildFinalUrl(pageUrl, allDelayExclusions, allCriticalExclusions);
          const result = await capturePage(
            finalUrl,
            { width: viewport.w, height: viewport.h },
            path.join(workDir, `final-${sanitize(pageUrl)}-${viewport.label}.png`),
            browser,
          );

          const baseline = baselines[pageUrl][viewport.label];
          const diff = await compareScreenshots(baseline.screenshot_path, result.screenshot_path);

          report.final_diff_pct = diff.diff_percent;
        }
      }
    } else {
      report.final_diff_pct = 0;
    }

    // Determine overall status.
    const allModsClean = Object.values(report.module_results).every(
      (m) => m.status === "CLEAN" || m.status === "FIXED",
    );
    const anyMaxAttempts = Object.values(report.module_results).some(
      (m) => m.status === "MAX_ATTEMPTS_REACHED",
    );

    if (allModsClean) {
      report.status = "SOLVED";
    } else if (anyMaxAttempts) {
      report.status = "PARTIAL";
    } else {
      report.status = "ISSUES_FOUND";
    }

    report.work_directory = workDir;
    return report;
  } finally {
    await browserManager.close();
  }
}

// Helpers

function buildModuleUrl(pageUrl: string, flags: ModuleDisableFlags): string {
  const url = new URL(pageUrl);
  if (flags.disableDelay) url.searchParams.set("hb_disable_delay", "1");
  if (flags.disableCritical) url.searchParams.set("hb_disable_critical", "1");
  if (flags.disableMinify) url.searchParams.set("hb_disable_minify", "1");
  url.searchParams.set("_hb_nocache", Date.now().toString());
  return url.toString();
}

function buildFinalUrl(pageUrl: string, delayExclusions: string[], criticalExclusions: string[]): string {
  const url = new URL(pageUrl);
  for (const v of delayExclusions) url.searchParams.append("hb_exc_delay[]", v);
  for (const v of criticalExclusions) url.searchParams.append("hb_exc_critical[]", v);
  url.searchParams.set("_hb_nocache", Date.now().toString());
  return url.toString();
}

function buildTestUrl(
  pageUrl: string,
  exclusions: string[],
  paramKey: string,
  disableOthers: ModuleDisableFlags,
): string {
  const url = new URL(pageUrl);
  if (disableOthers.disableDelay) url.searchParams.set("hb_disable_delay", "1");
  if (disableOthers.disableCritical) url.searchParams.set("hb_disable_critical", "1");
  if (disableOthers.disableMinify) url.searchParams.set("hb_disable_minify", "1");
  for (const v of exclusions) url.searchParams.append(paramKey, v);
  url.searchParams.set("_hb_nocache", Date.now().toString());
  return url.toString();
}

function extractSrcPattern(src: string | undefined): string | null {
  if (!src) return null;
  const match = src.match(/wp-content\/(.+?)(\?|$)/);
  if (match) return match[1];
  try {
    const url = new URL(src, "http://dummy");
    return url.pathname.replace(/^\//, "");
  } catch {
    return src;
  }
}

function prioritizeCandidates(
  candidates: string[],
  errors: Array<{ error: string }>,
  urlHandleMap: Record<string, string>,
): string[] {
  const errorTexts = errors.map((e) => e.error).join("\n");
  const prioritized: string[] = [];
  const rest: string[] = [];

  for (const candidate of candidates) {
    if (errorTexts.includes(candidate)) {
      prioritized.push(candidate);
    } else {
      let found = false;
      for (const [urlKey, handle] of Object.entries(urlHandleMap)) {
        if (errorTexts.includes(urlKey) && candidate.includes(handle)) {
          prioritized.push(candidate);
          found = true;
          break;
        }
      }
      if (!found) rest.push(candidate);
    }
  }

  return [...prioritized, ...rest];
}

interface BinarySearchConfig {
  candidates: string[];
  paramKey: string;
  pages: string[];
  viewports: LabeledViewport[];
  baselines: Record<string, Record<string, CaptureResult>>;
  diffThreshold: number;
  maxAttempts: number;
  workDir: string;
  modName: string;
  disableOthers: ModuleDisableFlags;
  browser: Browser;
}

async function binarySearchExclusions(config: BinarySearchConfig): Promise<BinarySearchResult> {
  const {
    candidates,
    paramKey,
    pages,
    viewports,
    baselines,
    diffThreshold,
    maxAttempts,
    workDir,
    modName,
    disableOthers,
    browser,
  } = config;

  let attempts = 0;
  const testPage = pages[0];
  const testViewport = viewports[0];
  const baseline = baselines[testPage][testViewport.label];

  // Step 1: Exclude ALL candidates.
  attempts++;
  const allExcludedUrl = buildTestUrl(testPage, candidates, paramKey, disableOthers);
  const allExcludedResult = await capturePage(
    allExcludedUrl,
    { width: testViewport.w, height: testViewport.h },
    path.join(workDir, `bsearch-${modName}-all-excluded.png`),
    browser,
  );

  const allDiff = await compareScreenshots(baseline.screenshot_path, allExcludedResult.screenshot_path);

  const preExistingSet = new Set(baseline.console_errors);
  const allNewErrors = allExcludedResult.console_errors.filter((e) => !preExistingSet.has(e));

  if (allDiff.diff_percent > diffThreshold || allNewErrors.length > 0) {
    return { exclusions: candidates, solved: false, attempts };
  }

  if (candidates.length <= 1) {
    return { exclusions: candidates, solved: true, attempts };
  }

  // Step 2: Binary search.
  let requiredExclusions: string[] = [];
  let remainingCandidates = [...candidates];

  while (remainingCandidates.length > 1 && attempts < maxAttempts) {
    const mid = Math.ceil(remainingCandidates.length / 2);
    const firstHalf = remainingCandidates.slice(0, mid);
    const secondHalf = remainingCandidates.slice(mid);

    attempts++;
    const testExclusions = [...requiredExclusions, ...firstHalf];
    const testUrl = buildTestUrl(testPage, testExclusions, paramKey, disableOthers);
    const testResult = await capturePage(
      testUrl,
      { width: testViewport.w, height: testViewport.h },
      path.join(workDir, `bsearch-${modName}-attempt-${attempts}.png`),
      browser,
    );

    const testDiff = await compareScreenshots(baseline.screenshot_path, testResult.screenshot_path);
    const testNewErrors = testResult.console_errors.filter((e) => !preExistingSet.has(e));
    const firstHalfFixes = testDiff.diff_percent <= diffThreshold && testNewErrors.length === 0;

    if (firstHalfFixes) {
      remainingCandidates = firstHalf;
    } else {
      attempts++;
      if (attempts >= maxAttempts) break;

      const test2Exclusions = [...requiredExclusions, ...secondHalf];
      const test2Url = buildTestUrl(testPage, test2Exclusions, paramKey, disableOthers);
      const test2Result = await capturePage(
        test2Url,
        { width: testViewport.w, height: testViewport.h },
        path.join(workDir, `bsearch-${modName}-attempt-${attempts}.png`),
        browser,
      );

      const test2Diff = await compareScreenshots(baseline.screenshot_path, test2Result.screenshot_path);
      const test2NewErrors = test2Result.console_errors.filter((e) => !preExistingSet.has(e));
      const secondHalfFixes = test2Diff.diff_percent <= diffThreshold && test2NewErrors.length === 0;

      if (secondHalfFixes) {
        remainingCandidates = secondHalf;
      } else {
        requiredExclusions = [...requiredExclusions, ...firstHalf];
        remainingCandidates = secondHalf;
      }
    }
  }

  const finalExclusions = [...requiredExclusions, ...remainingCandidates];

  attempts++;
  if (attempts <= maxAttempts) {
    const verifyUrl = buildTestUrl(testPage, finalExclusions, paramKey, disableOthers);
    const verifyResult = await capturePage(
      verifyUrl,
      { width: testViewport.w, height: testViewport.h },
      path.join(workDir, `bsearch-${modName}-verify.png`),
      browser,
    );

    const verifyDiff = await compareScreenshots(baseline.screenshot_path, verifyResult.screenshot_path);
    const verifyErrors = verifyResult.console_errors.filter((e) => !preExistingSet.has(e));
    const solved = verifyDiff.diff_percent <= diffThreshold && verifyErrors.length === 0;

    return { exclusions: finalExclusions, solved, attempts };
  }

  return { exclusions: finalExclusions, solved: false, attempts };
}

function sanitize(str: string): string {
  return str
    .replace(/https?:\/\//, "")
    .replace(/[^a-zA-Z0-9]/g, "_")
    .slice(0, 50);
}
