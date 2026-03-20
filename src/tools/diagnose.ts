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
        critical_css_method: null as string | null,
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

      // Detect Critical CSS via multiple strategies.
      const criticalSelectors = [
        'style[id*="wphb-critical"]',
        'style[id*="critical-css"]',
        'style[id*="criticalcss"]',
        'style[data-source*="critical"]',
        'style[data-hb-critical]',
      ];

      let criticalMatch: Element | null = null;
      let criticalMethod = "";

      for (const sel of criticalSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          criticalMatch = el;
          criticalMethod = `selector:${sel}`;
          break;
        }
      }

      // Check for <link rel="preload" as="style"> — a strong indicator that
      // Critical CSS is active (original stylesheets get preloaded while
      // critical CSS is inlined).
      if (!criticalMatch) {
        const preloadLinks = document.querySelectorAll('link[rel="preload"][as="style"]');
        if (preloadLinks.length > 0) {
          criticalMethod = `preload-links:${preloadLinks.length}`;
          result.critical_css_active = true;
          result.critical_css_id = null;
          result.critical_css_method = criticalMethod;
        }
      }

      // Check for inline <style> elements whose content contains critical CSS markers.
      if (!criticalMatch && !result.critical_css_active) {
        const allStyles = document.querySelectorAll("style");
        for (const style of allStyles) {
          const text = style.textContent || "";
          if (
            text.includes("/* Critical CSS */") ||
            text.includes("/* WPHB Critical") ||
            text.includes("wphb-critical")
          ) {
            criticalMatch = style;
            criticalMethod = "inline-marker";
            break;
          }
        }
      }

      // Check HTML comments for critical CSS markers.
      if (!criticalMatch && !result.critical_css_active) {
        const walker = document.createTreeWalker(
          document.head || document,
          NodeFilter.SHOW_COMMENT,
        );
        let comment;
        while ((comment = walker.nextNode())) {
          const text = (comment as Comment).textContent || "";
          if (text.toLowerCase().includes("critical css") || text.toLowerCase().includes("wphb critical")) {
            criticalMethod = "html-comment";
            result.critical_css_active = true;
            result.critical_css_id = null;
            result.critical_css_method = criticalMethod;
            break;
          }
        }
      }

      if (criticalMatch) {
        result.critical_css_active = true;
        result.critical_css_id = (criticalMatch as HTMLElement).id || null;
        result.critical_css_method = criticalMethod;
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
      issues.push(
        `Hummingbird Critical CSS is active (detected via: ${preInteraction.critical_css_method || "unknown"})`,
      );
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
      critical_css_method: preInteraction.critical_css_method,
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
