export class HBApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly url: string,
    message: string,
  ) {
    super(message);
    this.name = "HBApiError";
  }
}

export class HBAuthError extends Error {
  constructor(url: string) {
    super(
      `API key rejected by ${url}. ` +
        "Run `wp option get hb_companion_key` on the WordPress site to verify the key.",
    );
    this.name = "HBAuthError";
  }
}

export class HBTimeoutError extends Error {
  constructor(url: string, timeoutMs: number) {
    super(
      `Request to ${url} timed out after ${timeoutMs}ms. ` +
        "The WordPress site may be under heavy load or unreachable.",
    );
    this.name = "HBTimeoutError";
  }
}

export class ScreenshotError extends Error {
  constructor(url: string, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(
      `Failed to capture screenshot of ${url}: ${detail}. ` +
        "Ensure the URL is accessible and Playwright browsers are installed (`npx playwright install chromium`).",
    );
    this.name = "ScreenshotError";
  }
}

export function formatToolError(error: unknown): string {
  if (error instanceof HBAuthError) {
    return `Authentication Error: ${error.message}`;
  }
  if (error instanceof HBTimeoutError) {
    return `Timeout Error: ${error.message}`;
  }
  if (error instanceof HBApiError) {
    return `API Error (${error.statusCode}): ${error.message}`;
  }
  if (error instanceof ScreenshotError) {
    return `Screenshot Error: ${error.message}`;
  }
  if (error instanceof Error) {
    return `Error: ${error.message}`;
  }
  return `Error: ${String(error)}`;
}
