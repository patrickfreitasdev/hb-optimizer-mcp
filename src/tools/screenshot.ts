import { chromium, type Browser, type Page } from "playwright";
import path from "path";
import {
  PAGE_LOAD_TIMEOUT_MS,
  POST_LOAD_DELAY_MS,
  POST_INTERACTION_DELAY_MS,
  POPUP_DISMISS_DELAY_MS,
  POST_DISMISS_DELAY_MS,
  DEFAULT_VIEWPORT,
  getScreenshotDir,
} from "../config.js";
import { ScreenshotError } from "../errors.js";
import type { CaptureResult, ViewportConfig } from "../types.js";

export class BrowserManager {
  private browser: Browser | null = null;

  async launch(): Promise<Browser> {
    if (!this.browser) {
      this.browser = await chromium.launch({ headless: true });
    }
    return this.browser;
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

export async function capturePage(
  url: string,
  viewport?: ViewportConfig,
  outputPath?: string,
  sharedBrowser?: Browser,
): Promise<CaptureResult> {
  const vw = viewport?.width ?? DEFAULT_VIEWPORT.width;
  const vh = viewport?.height ?? DEFAULT_VIEWPORT.height;
  const screenshotPath = outputPath || path.join(getScreenshotDir(url, "capture"), `screenshot-${Date.now()}.png`);

  const ownBrowser = !sharedBrowser;
  let browser: Browser;

  try {
    browser = sharedBrowser || (await chromium.launch({ headless: true }));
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
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(`${err.name}: ${err.message}`);
    });

    await page.goto(url, { waitUntil: "networkidle", timeout: PAGE_LOAD_TIMEOUT_MS });

    await autoScroll(page);
    await page.waitForTimeout(POST_LOAD_DELAY_MS);

    await page.mouse.move(100, 100);
    await page.mouse.move(200, 200);
    await page.waitForTimeout(POST_INTERACTION_DELAY_MS);

    const popupsDismissed = await dismissPopups(page);

    await page.waitForTimeout(POST_DISMISS_DELAY_MS);

    await page.screenshot({ path: screenshotPath, fullPage: true });

    return {
      screenshot_path: screenshotPath,
      console_errors: consoleErrors,
      popups_dismissed: popupsDismissed,
    };
  } catch (error) {
    throw new ScreenshotError(url, error);
  } finally {
    await context.close();
    if (ownBrowser) {
      await browser.close();
    }
  }
}

async function autoScroll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      let totalHeight = 0;
      const distance = 300;
      const timer = setInterval(() => {
        const scrollHeight = document.body.scrollHeight;
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= scrollHeight) {
          clearInterval(timer);
          window.scrollTo(0, 0);
          resolve();
        }
      }, 100);
    });
  });
}

async function dismissPopups(page: Page): Promise<number> {
  let dismissed = 0;

  const closeSelectors = [
    '[class*="close" i]:not(body)',
    'button[aria-label*="close" i]',
    'button[aria-label*="dismiss" i]',
    '[class*="modal"] [class*="close" i]',
    '[class*="popup"] [class*="close" i]',
    '[role="dialog"] button',
    ".close-button",
    ".modal-close",
    ".popup-close",
  ];

  const overlayElements = await page.evaluate(() => {
    const found: Array<{ tagName: string; className: string; id: string }> = [];
    const allElements = document.querySelectorAll("*");
    const viewportArea = window.innerWidth * window.innerHeight;

    for (const el of allElements) {
      const style = window.getComputedStyle(el);
      const position = style.getPropertyValue("position");
      const zIndex = parseInt(style.getPropertyValue("z-index"), 10);
      const display = style.getPropertyValue("display");
      const visibility = style.getPropertyValue("visibility");

      if (
        (position === "fixed" || position === "absolute") &&
        zIndex > 999 &&
        display !== "none" &&
        visibility !== "hidden"
      ) {
        const rect = el.getBoundingClientRect();
        const elArea = rect.width * rect.height;

        if (elArea > viewportArea * 0.1) {
          found.push({
            tagName: el.tagName,
            className: typeof el.className === "string" ? el.className : "",
            id: el.id,
          });
        }
      }
    }
    return found;
  });

  if (overlayElements.length > 0) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(POPUP_DISMISS_DELAY_MS);
    dismissed++;

    for (const selector of closeSelectors) {
      try {
        const button = await page.$(selector);
        if (button && (await button.isVisible())) {
          await button.click();
          await page.waitForTimeout(POPUP_DISMISS_DELAY_MS);
          dismissed++;
          break;
        }
      } catch {
        // Continue to next selector.
      }
    }
  }

  const popupSelectors = [
    '[class*="popup" i]:not(body)',
    '[class*="modal" i]:not(body)',
    '[id*="popup" i]',
    '[role="dialog"]',
    ".overlay",
  ];

  for (const sel of popupSelectors) {
    try {
      const el = await page.$(sel);
      if (el && (await el.isVisible())) {
        for (const closeSel of closeSelectors) {
          try {
            const closeBtn = await el.$(closeSel);
            if (closeBtn && (await closeBtn.isVisible())) {
              await closeBtn.click();
              await page.waitForTimeout(POPUP_DISMISS_DELAY_MS);
              dismissed++;
              break;
            }
          } catch {
            continue;
          }
        }
      }
    } catch {
      continue;
    }
  }

  return dismissed;
}
