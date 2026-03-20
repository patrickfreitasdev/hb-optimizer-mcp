import { z } from "zod";

export const DiagnosePageSchema = z
  .object({
    url: z.string().url().describe("Full page URL to diagnose (e.g. https://example.com/)"),
    viewport_width: z
      .number()
      .int()
      .min(320)
      .max(3840)
      .default(1920)
      .describe("Viewport width in pixels"),
    viewport_height: z
      .number()
      .int()
      .min(320)
      .max(3840)
      .default(1080)
      .describe("Viewport height in pixels"),
  })
  .strict();

export type DiagnosePageInput = z.infer<typeof DiagnosePageSchema>;

export const CheckSiteSchema = z
  .object({
    site_url: z.string().url().describe("Base URL of the WordPress site"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
  })
  .strict();

export type CheckSiteInput = z.infer<typeof CheckSiteSchema>;

export const GetHBStatusSchema = z
  .object({
    site_url: z.string().url().describe("Base URL of the WordPress site"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
  })
  .strict();

export type GetHBStatusInput = z.infer<typeof GetHBStatusSchema>;

export const ListScriptsSchema = z
  .object({
    site_url: z.string().url().describe("Base URL of the WordPress site"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
  })
  .strict();

export type ListScriptsInput = z.infer<typeof ListScriptsSchema>;

export const ListStylesSchema = z
  .object({
    site_url: z.string().url().describe("Base URL of the WordPress site"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
  })
  .strict();

export type ListStylesInput = z.infer<typeof ListStylesSchema>;

export const TestExclusionSchema = z
  .object({
    page_url: z.string().url().describe("Page URL to test"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
    delay_exclusions: z
      .array(z.string())
      .default([])
      .describe("Src URL patterns to exclude from Delay JS (e.g. 'slider.min.js')"),
    critical_exclusions: z
      .array(z.string())
      .default([])
      .describe("Patterns to exclude from Critical CSS"),
    minify_exclusions: z
      .array(z.string())
      .default([])
      .describe("Handles to exclude from minification"),
    viewport_width: z.number().int().min(320).max(3840).default(1920).describe("Viewport width in pixels"),
    viewport_height: z.number().int().min(320).max(3840).default(1080).describe("Viewport height in pixels"),
    diff_threshold: z
      .number()
      .min(0)
      .max(100)
      .default(10)
      .describe("Max acceptable visual diff percentage"),
  })
  .strict();

export type TestExclusionInput = z.infer<typeof TestExclusionSchema>;

export const AuditSiteSchema = z
  .object({
    site_url: z.string().url().describe("Base URL of the WordPress site"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
    diff_threshold: z
      .number()
      .min(0)
      .max(100)
      .default(10)
      .describe("Max acceptable visual diff percentage"),
    viewports: z
      .array(
        z.object({
          w: z.number().int().min(320).describe("Viewport width"),
          h: z.number().int().min(320).describe("Viewport height"),
          label: z.string().describe("Label for this viewport (e.g. 'desktop', 'mobile')"),
        }),
      )
      .default([
        { w: 1920, h: 1080, label: "desktop" },
        { w: 375, h: 812, label: "mobile" },
      ])
      .describe("Viewport sizes to test"),
    max_exclusion_attempts: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10)
      .describe("Max binary search attempts per module"),
    test_pages: z
      .array(z.string().url())
      .default([])
      .describe("Specific page URLs to test (default: homepage only)"),
  })
  .strict();

export type AuditSiteInput = z.infer<typeof AuditSiteSchema>;

export const AuditWooPagesSchema = z
  .object({
    site_url: z.string().url().describe("Base URL of the WordPress/WooCommerce site"),
    hb_key: z.string().min(1).describe("API key from wp option hb_companion_key"),
    diff_threshold: z
      .number()
      .min(0)
      .max(100)
      .default(10)
      .describe("Max acceptable visual diff percentage"),
    viewports: z
      .array(
        z.object({
          w: z.number().int().min(320).describe("Viewport width"),
          h: z.number().int().min(320).describe("Viewport height"),
          label: z.string().describe("Label for this viewport (e.g. 'desktop', 'mobile')"),
        }),
      )
      .default([
        { w: 1920, h: 1080, label: "desktop" },
        { w: 375, h: 812, label: "mobile" },
      ])
      .describe("Viewport sizes to test"),
    max_exclusion_attempts: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10)
      .describe("Max binary search attempts per module"),
  })
  .strict();

export type AuditWooPagesInput = z.infer<typeof AuditWooPagesSchema>;

export const BuildExclusionUrlSchema = z
  .object({
    page_url: z.string().url().describe("Page URL to add exclusion params to"),
    delay_exclusions: z
      .array(z.string())
      .default([])
      .describe("Src patterns to exclude from Delay JS"),
    critical_exclusions: z
      .array(z.string())
      .default([])
      .describe("Patterns to exclude from Critical CSS"),
    minify_exclusions: z
      .array(z.string())
      .default([])
      .describe("Handles to exclude from minification"),
    disable_delay: z.boolean().default(false).describe("Disable Delay JS entirely"),
    disable_critical: z.boolean().default(false).describe("Disable Critical CSS entirely"),
    disable_minify: z.boolean().default(false).describe("Disable minification entirely"),
  })
  .strict();

export type BuildExclusionUrlInput = z.infer<typeof BuildExclusionUrlSchema>;

export const CapturePageSchema = z
  .object({
    url: z.string().url().describe("URL to visit and screenshot"),
    viewport_width: z.number().int().min(320).max(3840).default(1920).describe("Viewport width in pixels"),
    viewport_height: z.number().int().min(320).max(3840).default(1080).describe("Viewport height in pixels"),
    output_path: z.string().optional().describe("Path to save screenshot PNG (auto-generated if omitted)"),
  })
  .strict();

export type CapturePageInput = z.infer<typeof CapturePageSchema>;

export const ClearScreenshotsSchema = z
  .object({
    site_url: z
      .string()
      .url()
      .optional()
      .describe("If provided, only delete screenshots for this site. Otherwise delete all screenshots."),
  })
  .strict();

export type ClearScreenshotsInput = z.infer<typeof ClearScreenshotsSchema>;

export const CompareScreenshotsSchema = z
  .object({
    baseline_path: z.string().min(1).describe("Path to baseline screenshot"),
    test_path: z.string().min(1).describe("Path to test screenshot"),
    diff_output_path: z
      .string()
      .optional()
      .describe("Path to save diff image (auto-generated if omitted)"),
  })
  .strict();

export type CompareScreenshotsInput = z.infer<typeof CompareScreenshotsSchema>;
