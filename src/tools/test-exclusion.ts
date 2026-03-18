import { capturePage, BrowserManager } from "./screenshot.js";
import { compareScreenshots } from "./diff.js";
import { registerCleanup } from "../cleanup.js";
import { DEFAULT_VIEWPORT, DEFAULT_DIFF_THRESHOLD } from "../config.js";
import type { ExclusionSet, TestExclusionResult, TestOptions } from "../types.js";
import path from "path";
import os from "os";
import fs from "fs";

export async function testExclusion(
  pageUrl: string,
  apiKey: string,
  exclusions: ExclusionSet = {},
  options: TestOptions = {},
): Promise<TestExclusionResult> {
  const {
    viewport_width = DEFAULT_VIEWPORT.width,
    viewport_height = DEFAULT_VIEWPORT.height,
    diff_threshold = DEFAULT_DIFF_THRESHOLD,
  } = options;

  const delayExclusions = exclusions.delay ?? [];
  const criticalExclusions = exclusions.critical ?? [];
  const minifyExclusions = exclusions.minify ?? [];

  const workDir = path.join(os.tmpdir(), `hb-test-excl-${Date.now()}`);
  fs.mkdirSync(workDir, { recursive: true });
  registerCleanup(workDir);

  const browserManager = new BrowserManager();

  try {
    const browser = await browserManager.launch();

    // Baseline URL: all HB modules disabled.
    const baselineUrl = new URL(pageUrl);
    baselineUrl.searchParams.set("hb_disable_delay", "1");
    baselineUrl.searchParams.set("hb_disable_critical", "1");
    baselineUrl.searchParams.set("hb_disable_minify", "1");
    baselineUrl.searchParams.set("_hb_nocache", Date.now().toString());

    // Test URL: HB active, with specified exclusions.
    const testUrl = new URL(pageUrl);
    for (const v of delayExclusions) testUrl.searchParams.append("hb_exc_delay[]", v);
    for (const v of criticalExclusions) testUrl.searchParams.append("hb_exc_critical[]", v);
    for (const v of minifyExclusions) testUrl.searchParams.append("hb_exc_minify[]", v);
    testUrl.searchParams.set("_hb_nocache", (Date.now() + 1).toString());

    const baselineResult = await capturePage(
      baselineUrl.toString(),
      { width: viewport_width, height: viewport_height },
      path.join(workDir, "baseline.png"),
      browser,
    );

    const testResult = await capturePage(
      testUrl.toString(),
      { width: viewport_width, height: viewport_height },
      path.join(workDir, "test.png"),
      browser,
    );

    const diff = await compareScreenshots(
      baselineResult.screenshot_path,
      testResult.screenshot_path,
      path.join(workDir, "diff.png"),
    );

    const baselineSet = new Set(baselineResult.console_errors);
    const newErrors = testResult.console_errors.filter((e) => !baselineSet.has(e));
    const fixed = diff.diff_percent <= diff_threshold && newErrors.length === 0;

    const parts: string[] = [];
    if (delayExclusions.length > 0) parts.push(`Delay JS exclusions: ${delayExclusions.join(", ")}`);
    if (criticalExclusions.length > 0) parts.push(`Critical CSS exclusions: ${criticalExclusions.join(", ")}`);
    if (minifyExclusions.length > 0) parts.push(`Minify exclusions: ${minifyExclusions.join(", ")}`);

    const summary = fixed
      ? `FIXED: The specified exclusions resolve the issues. ${parts.join("; ")}`
      : `NOT FIXED: ${diff.diff_percent.toFixed(1)}% visual diff, ${newErrors.length} new error(s). ${parts.join("; ")}`;

    return {
      baseline_errors: baselineResult.console_errors,
      test_errors: testResult.console_errors,
      new_errors: newErrors,
      diff_percent: diff.diff_percent,
      diff_threshold,
      fixed,
      summary,
      exclusions_tested: {
        delay: delayExclusions,
        critical: criticalExclusions,
        minify: minifyExclusions,
      },
      screenshots: {
        baseline: baselineResult.screenshot_path,
        test: testResult.screenshot_path,
        diff: diff.diff_path,
      },
      work_directory: workDir,
    };
  } finally {
    await browserManager.close();
  }
}
