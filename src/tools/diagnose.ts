import { chromium } from "playwright";
import {
  PAGE_LOAD_TIMEOUT_MS,
  POST_LOAD_DELAY_MS,
  POST_INTERACTION_DELAY_MS,
  DEFAULT_VIEWPORT,
} from "../config.js";
import { ScreenshotError } from "../errors.js";
import type { DiagnoseResult, ViewportConfig } from "../types.js";

export async function diagnosePage(
  url: string,
  viewport?: ViewportConfig,
): Promise<DiagnoseResult> {
  const vw = viewport?.width ?? DEFAULT_VIEWPORT.width;
  const vh = viewport?.height ?? DEFAULT_VIEWPORT.height;

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    throw new ScreenshotError(url, error);
  }

  const context = await browser.newContext({
    viewport: { width: vw, height: vh },
    ignoreHTTPSErrors: true,
  });

  try {
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const consoleWarnings: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
      if (msg.type() === "warning") consoleWarnings.push(msg.text());
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(`${err.name}: ${err.message}`);
    });

    await page.goto(url, { waitUntil: "networkidle", timeout: PAGE_LOAD_TIMEOUT_MS });
    await page.waitForTimeout(POST_LOAD_DELAY_MS);

    const preInteraction = await page.evaluate(() => {
      const result = {
        delayed_scripts: [] as Array<{ src: string; id: string | null }>,
        critical_css_active: false,
        critical_css_id: null as string | null,
        minified_assets: 0,
        visible_text_length: document.body?.innerText?.trim().length || 0,
        body_html_length: document.body?.innerHTML?.trim().length || 0,
        title: document.title,
      };

      document.querySelectorAll('script[type="wphb-delay-type"]').forEach((s) => {
        result.delayed_scripts.push({
          src: (s as HTMLScriptElement).src || "(inline)",
          id: s.id || null,
        });
      });

      const criticalStyle =
        document.querySelector('style[id*="wphb-critical"]') ||
        document.querySelector('style[id*="critical-css"]');
      if (criticalStyle) {
        result.critical_css_active = true;
        result.critical_css_id = criticalStyle.id;
      }

      result.minified_assets = document.querySelectorAll("[data-wphb-type]").length;

      return result;
    });

    const errorsBeforeInteraction = [...consoleErrors];

    await page.mouse.move(100, 100);
    await page.mouse.move(200, 200);
    await page.waitForTimeout(POST_INTERACTION_DELAY_MS);

    const errorsAfterInteraction = consoleErrors.filter(
      (e) => !errorsBeforeInteraction.includes(e),
    );

    const postInteraction = await page.evaluate(() => {
      return {
        remaining_delayed: document.querySelectorAll('script[type="wphb-delay-type"]').length,
        visible_text_length: document.body?.innerText?.trim().length || 0,
      };
    });

    const popups = await page.evaluate(() => {
      let count = 0;
      const viewportArea = window.innerWidth * window.innerHeight;
      const allElements = document.querySelectorAll("*");
      for (const el of allElements) {
        const style = window.getComputedStyle(el);
        if (
          (style.position === "fixed" || style.position === "absolute") &&
          parseInt(style.zIndex) > 999 &&
          style.display !== "none" &&
          style.visibility !== "hidden"
        ) {
          const rect = el.getBoundingClientRect();
          if (rect.width * rect.height > viewportArea * 0.1) count++;
        }
      }
      return count;
    });

    const issues: string[] = [];

    if (consoleErrors.length > 0) {
      issues.push(`${consoleErrors.length} console error(s) found`);
    }
    if (errorsAfterInteraction.length > 0) {
      issues.push(
        `${errorsAfterInteraction.length} NEW error(s) appeared after user interaction (likely caused by Delay JS)`,
      );
    }
    if (preInteraction.body_html_length < 50) {
      issues.push("Page body appears empty (possible rendering failure)");
    }
    if (preInteraction.visible_text_length < 100) {
      issues.push("Very little visible text content on the page");
    }
    if (preInteraction.delayed_scripts.length > 0) {
      issues.push(
        `${preInteraction.delayed_scripts.length} script(s) are being delayed by HB Delay JS`,
      );
    }
    if (preInteraction.critical_css_active) {
      issues.push("Hummingbird Critical CSS is active");
    }
    if (popups > 0) {
      issues.push(`${popups} overlay popup(s) detected that may obscure content`);
    }

    const summary =
      issues.length === 0
        ? "Page appears healthy. No obvious Hummingbird-related issues detected."
        : `Found ${issues.length} potential issue(s):\n- ${issues.join("\n- ")}`;

    return {
      url,
      page_title: preInteraction.title,
      console_errors: consoleErrors,
      console_warnings: consoleWarnings,
      errors_before_interaction: errorsBeforeInteraction,
      errors_after_interaction: errorsAfterInteraction,
      delayed_scripts: preInteraction.delayed_scripts,
      scripts_still_delayed_after_interaction: postInteraction.remaining_delayed,
      critical_css_active: preInteraction.critical_css_active,
      critical_css_id: preInteraction.critical_css_id,
      minified_assets_count: preInteraction.minified_assets,
      visible_text_length: preInteraction.visible_text_length,
      popups_detected: popups,
      summary,
    };
  } finally {
    await context.close();
    await browser.close();
  }
}
