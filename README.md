# Hummingbird Optimizer MCP Server v2.0

MCP server for diagnosing and fixing [Hummingbird](https://wpmudev.com/project/wp-hummingbird/) WordPress performance plugin issues. Works with any MCP-compatible client (Claude Desktop, Claude Code, etc.) and also exports clean functions for programmatic use.

---

## Full Installation Guide (Step by Step)

### Prerequisites

- **Node.js >= 18** installed on your machine
- **WordPress site** with Hummingbird Pro plugin active
- **WP-CLI** (optional, for getting the API key from terminal)

### Step 1: Install Playwright Browsers

```bash
npx playwright install chromium
```

### Step 2: Install the WordPress Companion Plugin

1. Copy the entire `hb-optimizer-companion/` folder into your WordPress site's `wp-content/plugins/` directory:
   ```bash
   cp -r /path/to/hummingbird-mcp/hb-optimizer-companion/ /path/to/wordpress/wp-content/plugins/hb-optimizer-companion/
   ```
2. Go to **WordPress Admin > Plugins** and activate **HB Optimizer Companion**
3. Go to **Settings > HB Optimizer** to see your auto-generated API key
4. Copy the API key. You can also get it via WP-CLI:
   ```bash
   wp option get hb_companion_key
   ```

**What the companion plugin does:**
- Exposes read-only REST API endpoints for HB module state and enqueued assets
- Adds query-string hooks to test exclusions per-request (zero database writes)
- All testing is non-destructive. Remove the query string and the page returns to normal

### Step 3: Build the MCP Server

```bash
cd /path/to/hummingbird-mcp/mcp-server
npm install
npm run build
```

Verify the build succeeded:
```bash
node dist/index.js &  # Should print "hb-optimizer-mcp v2.0.0 running on stdio"
kill %1               # Stop it
```

### Step 4: Connect to Your AI Client

#### Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "hb-optimizer": {
      "command": "node",
      "args": ["/absolute/path/to/hummingbird-mcp/mcp-server/dist/index.js"]
    }
  }
}
```

Restart Claude Desktop after saving.

#### Claude Code

Add to your project's `.claude/settings.json` or global settings:

```json
{
  "mcpServers": {
    "hb-optimizer": {
      "command": "node",
      "args": ["/absolute/path/to/hummingbird-mcp/mcp-server/dist/index.js"]
    }
  }
}
```

#### MCP Inspector (Manual Testing)

```bash
cd /path/to/hummingbird-mcp/mcp-server
npx @modelcontextprotocol/inspector node dist/index.js
```

### Step 5: Verify Everything Works

**Test the REST API directly:**
```bash
SITE_URL="https://your-wordpress-site.com"
KEY="your-api-key-here"

# Check HB status
curl -H "Authorization: Bearer $KEY" "$SITE_URL/?rest_route=/hb-optimizer/v1/status"

# List scripts
curl -H "Authorization: Bearer $KEY" "$SITE_URL/?rest_route=/hb-optimizer/v1/scripts"
```

**Test via your AI assistant:**

> "Use hb_check_site to check https://your-site.com with API key abc123"

---

## AI Agent Installation Prompt

**Copy and paste this entire block into your AI assistant's system instructions or CLAUDE.md to teach it how to use this MCP:**

---

```
You have access to the **HB Optimizer MCP server** (v2.0) for diagnosing and fixing
Hummingbird WordPress performance plugin issues. All tool names are prefixed with `hb_`.

## Investigation Workflow

Always follow this order:

1. **`hb_check_site`** — START HERE. One-call health check that fetches HB module status,
   diagnoses the homepage (console errors, delayed scripts, Critical CSS, popups),
   and lists all scripts/styles. Returns a summary and actionable recommendations.
   Parameters: site_url (WordPress URL), hb_key (API key from wp option hb_companion_key).

2. **`hb_diagnose_page`** — If you need to check a SPECIFIC page (not homepage).
   Same diagnostics as check_site but for any URL.

3. **`hb_list_scripts` / `hb_list_styles`** — Get the full asset list with handles
   and source URLs. Use the src values when building exclusion patterns.

4. **`hb_test_exclusion`** — Verify a suspected fix. Pass specific exclusion patterns
   and it compares a baseline (HB disabled) vs test (HB active + exclusions).
   For Delay JS: use script src patterns (e.g., "slider.min.js").
   For Critical CSS: use stylesheet patterns.
   For Minify: use WordPress handle names.

5. **`hb_build_exclusion_url`** — Generate a shareable test link the site owner
   can open in their browser to verify the fix visually.

6. **`hb_audit_site`** — Full automated binary search across all modules.
   ONLY use this when manual investigation with the above tools isn't enough.
   This is slow (many screenshots) but thorough.

## Key Concepts

- Hummingbird has 3 optimization modules: **Delay JS** (defers script execution
  until user interaction), **Critical CSS** (inlines above-the-fold styles),
  and **Minify** (combines/minifies assets).
- Each module can break pages. Delay JS is the most common culprit — it delays
  scripts that other scripts depend on, causing runtime errors.
- The fix is adding **exclusions** — telling HB to skip specific scripts/styles.
- All testing is non-destructive. Query string parameters control exclusions
  per-request. Nothing is written to the database.
- The companion plugin requires an **API key** (hb_key) stored in WordPress
  option `hb_companion_key`. Ask the user for it or tell them to find it at
  Settings > HB Optimizer in WordPress admin.

## Common Patterns

- "jQuery is not defined" → Exclude `jquery.min.js` from Delay JS
- Broken sliders/carousels → Find the slider script via hb_list_scripts,
  exclude from Delay JS
- Flash of unstyled content (FOUC) → Test excluding stylesheets from Critical CSS
- Broken layout → Could be minification. Test with hb_test_exclusion or
  hb_build_exclusion_url with disable_minify=true
- Empty script lists → Asset Optimization hasn't been scanned. Tell user:
  Dashboard > Hummingbird > Asset Optimization > Re-Check Files

## Exclusion Pattern Format

- **Delay JS** (delay_exclusions): Use src URL substrings like "slider.min.js"
  or "plugins/popup/popup.js". HB matches these against the full script tag.
- **Critical CSS** (critical_exclusions): Use stylesheet handle names or URL patterns.
- **Minify** (minify_exclusions): Use WordPress handle names like "jquery-core".

## All Available Tools

| Tool                     | Purpose                                             |
|--------------------------|-----------------------------------------------------|
| hb_check_site            | Full health check: status + diagnosis + assets      |
| hb_diagnose_page         | Quick single-page diagnostic                        |
| hb_get_status            | HB module states and DB exclusion settings          |
| hb_list_scripts          | All JS handles + source URLs                        |
| hb_list_styles           | All CSS handles + source URLs                       |
| hb_test_exclusion        | Compare baseline vs test with exclusions applied    |
| hb_build_exclusion_url   | Generate shareable test URL with exclusion params   |
| hb_audit_site            | Full automated audit with binary search             |
| hb_capture_page          | Screenshot any URL with Playwright                  |
| hb_compare_screenshots   | Pixel-diff two screenshot images                    |
```

---

## MCP Tools Reference

All 10 tools are prefixed with `hb_` to avoid conflicts with other MCP servers.

### hb_check_site

**Comprehensive site health check in one call.** Fetches HB module status, diagnoses the homepage with Playwright, and lists all scripts/styles. Returns a combined report with recommendations.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `site_url` | string (URL) | Yes | WordPress site base URL |
| `hb_key` | string | Yes | API key from `wp option get hb_companion_key` |

### hb_diagnose_page

**Quick single-page diagnostic.** Visits a page with Playwright, captures console errors, checks for HB markers (delayed scripts via `type='wphb-delay-type'`, Critical CSS, minified assets), and detects popup overlays.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `url` | string (URL) | Yes | - | Page URL to diagnose |
| `viewport_width` | number | No | 1920 | Viewport width (320-3840) |
| `viewport_height` | number | No | 1080 | Viewport height (320-3840) |

### hb_get_status

**Check HB plugin status.** Returns active modules, version, and current exclusion settings from the database.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `site_url` | string (URL) | Yes | WordPress site base URL |
| `hb_key` | string | Yes | API key |

### hb_list_scripts / hb_list_styles

**List all JS/CSS handles and source URLs** from HB's Asset Optimization Sources_Collector.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `site_url` | string (URL) | Yes | WordPress site base URL |
| `hb_key` | string | Yes | API key |

### hb_test_exclusion

**Test whether specific exclusion patterns fix a page.** Captures baseline (HB disabled) and test (HB active + exclusions) screenshots, then compares pixel-by-pixel.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `page_url` | string (URL) | Yes | - | Page URL to test |
| `hb_key` | string | Yes | - | API key |
| `delay_exclusions` | string[] | No | [] | Scripts to exclude from Delay JS |
| `critical_exclusions` | string[] | No | [] | Styles to exclude from Critical CSS |
| `minify_exclusions` | string[] | No | [] | Handles to exclude from minification |
| `viewport_width` | number | No | 1920 | Viewport width |
| `viewport_height` | number | No | 1080 | Viewport height |
| `diff_threshold` | number | No | 10 | Max acceptable visual diff % |

### hb_audit_site

**Full automated audit with binary search.** Tests each HB module independently, then finds the minimal exclusion set.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `site_url` | string (URL) | Yes | - | WordPress site base URL |
| `hb_key` | string | Yes | - | API key |
| `diff_threshold` | number | No | 10 | Max visual diff % |
| `viewports` | object[] | No | desktop + mobile | `[{w, h, label}]` |
| `max_exclusion_attempts` | number | No | 10 | Binary search limit (1-50) |
| `test_pages` | string[] | No | [homepage] | Specific page URLs to test |

### hb_build_exclusion_url

**Generate a shareable test URL** with HB exclusion query parameters for manual browser testing.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `page_url` | string (URL) | Yes | - | Page URL to add params to |
| `delay_exclusions` | string[] | No | [] | Src patterns for Delay JS |
| `critical_exclusions` | string[] | No | [] | Patterns for Critical CSS |
| `minify_exclusions` | string[] | No | [] | Handles for minification |
| `disable_delay` | boolean | No | false | Disable Delay JS entirely |
| `disable_critical` | boolean | No | false | Disable Critical CSS entirely |
| `disable_minify` | boolean | No | false | Disable minification entirely |

### hb_capture_page

**Take a full-page screenshot** with Playwright. Auto-scrolls, triggers Delay JS, dismisses popups.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `url` | string (URL) | Yes | - | URL to visit |
| `viewport_width` | number | No | 1920 | Viewport width |
| `viewport_height` | number | No | 1080 | Viewport height |
| `output_path` | string | No | auto | Path to save screenshot PNG |

### hb_compare_screenshots

**Pixel-by-pixel image comparison** with diff heatmap generation.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `baseline_path` | string | Yes | Path to baseline screenshot |
| `test_path` | string | Yes | Path to test screenshot |
| `diff_output_path` | string | No | Path to save diff image |

---

## Programmatic API (Functions)

All tools are also available as clean functions you can import directly:

```typescript
import {
  checkSite,
  diagnosePage,
  getHBStatus,
  listScripts,
  listStyles,
  testExclusion,
  auditSite,
  buildExclusionUrl,
  capturePage,
  compareScreenshots,
} from "hb-optimizer-mcp/functions";

// One-call site health check
const report = await checkSite("https://example.com", "your-api-key");
console.log(report.summary);
console.log(report.recommendations);

// Diagnose a specific page
const diagnosis = await diagnosePage("https://example.com/contact");

// Test an exclusion
const result = await testExclusion(
  "https://example.com",
  "your-api-key",
  { delay: ["slider.min.js", "popup.js"] },
);
console.log(result.fixed); // true or false

// Full audit
const audit = await auditSite("https://example.com", "your-api-key", {
  diff_threshold: 5,
  test_pages: ["https://example.com/", "https://example.com/contact"],
});

// Generate test URL for the user to open in their browser
const url = buildExclusionUrl(
  "https://example.com",
  { delay: ["slider.min.js"] },
  { critical: true },
);
```

### Function Signatures

```typescript
checkSite(siteUrl: string, apiKey: string): Promise<SiteCheckResult>
diagnosePage(url: string, viewport?: ViewportConfig): Promise<DiagnoseResult>
getHBStatus(siteUrl: string, apiKey: string): Promise<HBStatusResponse>
listScripts(siteUrl: string, apiKey: string): Promise<HBScriptsResponse>
listStyles(siteUrl: string, apiKey: string): Promise<HBStylesResponse>
testExclusion(pageUrl: string, apiKey: string, exclusions: ExclusionSet, options?: TestOptions): Promise<TestExclusionResult>
auditSite(siteUrl: string, apiKey: string, options?: AuditOptions): Promise<AuditReport>
buildExclusionUrl(pageUrl: string, exclusions?: ExclusionSet, disableModules?: DisableFlags): string
capturePage(url: string, viewport?: ViewportConfig, outputPath?: string): Promise<CaptureResult>
compareScreenshots(baselinePath: string, testPath: string, diffOutputPath?: string): Promise<DiffResult>
```

---

## Companion Plugin Details

### Authentication

The companion plugin accepts the API key via:
- **Authorization header** (preferred): `Authorization: Bearer <key>`
- **Query parameter** (backward compat): `?hb_key=<key>`

### REST Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/hb-optimizer/v1/status` | GET | HB module states and exclusion settings |
| `/hb-optimizer/v1/scripts` | GET | JS handles from Sources_Collector |
| `/hb-optimizer/v1/styles` | GET | CSS handles from Sources_Collector |
| `/hb-optimizer/v1/php-errors` | GET | Last 50 lines of PHP error log |

### Query String Parameters (Frontend Testing)

These work on any page URL. The companion plugin intercepts them per-request:

| Parameter | Description |
|-----------|-------------|
| `hb_exc_delay[]=pattern` | Exclude src pattern from Delay JS |
| `hb_exc_critical[]=pattern` | Exclude pattern from Critical CSS |
| `hb_exc_minify[]=handle` | Exclude handle from minification |
| `hb_disable_delay=1` | Disable Delay JS entirely |
| `hb_disable_critical=1` | Disable Critical CSS entirely |
| `hb_disable_minify=1` | Disable minification entirely |
| `hb_dump_assets=1` | Output JSON of all enqueued scripts/styles |

---

## Project Structure

```
mcp-server/
├── src/
│   ├── index.ts              # MCP server entry (registerTool calls)
│   ├── functions.ts          # Clean function exports for programmatic use
│   ├── types.ts              # TypeScript interfaces
│   ├── config.ts             # Centralized constants (timeouts, defaults)
│   ├── errors.ts             # Custom error classes with actionable messages
│   ├── cleanup.ts            # Temp file cleanup on process exit
│   ├── declarations.d.ts     # Type declarations for untyped deps
│   ├── schemas/
│   │   └── tool-schemas.ts   # Zod validation schemas for all tools
│   └── tools/
│       ├── hb-client.ts      # WordPress REST API client
│       ├── screenshot.ts     # Playwright browser automation
│       ├── diff.ts           # Pixel-by-pixel image comparison
│       ├── diagnose.ts       # Single-page diagnostics
│       ├── test-exclusion.ts # Exclusion pattern testing
│       ├── audit.ts          # 4-phase audit with binary search
│       ├── check-site.ts     # Combined health check (NEW in v2)
│       └── build-exclusion-url.ts  # URL builder utility
├── dist/                     # Compiled JavaScript output
├── tsconfig.json
└── package.json
```

## Development

```bash
npm run build    # Compile TypeScript to dist/
npm run dev      # Watch mode (recompile on changes)
npm start        # Run the compiled server
```

## Troubleshooting

**"Cannot find module" errors when starting**
Run `npm run build` first. The server runs from `dist/`, not `src/`.

**"API key rejected" errors**
Verify the key matches: `wp option get hb_companion_key` on the WordPress site.

**"Request timed out" errors**
The WordPress site may be unreachable or under heavy load. Verify you can access it from the machine running the MCP server.

**Empty script/style lists**
HB's Asset Optimization scanner hasn't been run. Go to Dashboard > Hummingbird > Asset Optimization > Re-Check Files.

**Playwright browser errors**
Run `npx playwright install chromium` to install the required browser.
