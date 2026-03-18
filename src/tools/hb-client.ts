import { FETCH_TIMEOUT_MS } from "../config.js";
import { HBApiError, HBAuthError, HBTimeoutError } from "../errors.js";
import type {
  HBStatusResponse,
  HBScriptsResponse,
  HBStylesResponse,
  ScriptInfo,
  StyleInfo,
} from "../types.js";

export class HBClient {
  private siteUrl: string;
  private hbKey: string;

  constructor(siteUrl: string, hbKey: string) {
    this.siteUrl = siteUrl.replace(/\/+$/, "");
    this.hbKey = hbKey;
  }

  private async get<T>(route: string): Promise<T> {
    // Pass hb_key as query param AND Authorization header for maximum compatibility.
    // Many hosting setups (nginx, Apache) strip Authorization headers before PHP sees them.
    const url = `${this.siteUrl}/?rest_route=/hb-optimizer/v1${route}&hb_key=${encodeURIComponent(this.hbKey)}`;

    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${this.hbKey}`,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        throw new HBTimeoutError(url, FETCH_TIMEOUT_MS);
      }
      if (error instanceof TypeError) {
        throw new HBApiError(
          0,
          url,
          `Cannot reach ${this.siteUrl}. Verify the site is accessible and the HB Optimizer Companion plugin is active.`,
        );
      }
      throw error;
    }

    if (res.status === 401 || res.status === 403) {
      throw new HBAuthError(url);
    }

    if (res.status === 404) {
      throw new HBApiError(
        404,
        url,
        "REST API route not found. Ensure HB Optimizer Companion plugin is active and up to date.",
      );
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new HBApiError(
        res.status,
        url,
        `WordPress returned status ${res.status}. ${body ? body.slice(0, 200) : "Check PHP error logs for details."}`,
      );
    }

    return res.json() as Promise<T>;
  }

  async getStatus(): Promise<HBStatusResponse> {
    return this.get<HBStatusResponse>("/status");
  }

  async getScripts(): Promise<HBScriptsResponse> {
    return this.get<HBScriptsResponse>("/scripts");
  }

  async getStyles(): Promise<HBStylesResponse> {
    return this.get<HBStylesResponse>("/styles");
  }

  async getPhpErrors(): Promise<unknown> {
    return this.get<unknown>("/php-errors");
  }

  async dumpAssets(pageUrl: string): Promise<{ scripts?: Record<string, ScriptInfo>; styles?: Record<string, StyleInfo> }> {
    const url = new URL(pageUrl);
    url.searchParams.set("hb_dump_assets", "1");
    url.searchParams.set("hb_key", this.hbKey);
    url.searchParams.set("_hb_nocache", Date.now().toString());

    let res: Response;
    try {
      res = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${this.hbKey}`,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        throw new HBTimeoutError(url.toString(), FETCH_TIMEOUT_MS);
      }
      throw error;
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new HBApiError(res.status, url.toString(), `Asset dump error: ${body.slice(0, 200)}`);
    }

    return res.json() as Promise<{ scripts?: Record<string, ScriptInfo>; styles?: Record<string, StyleInfo> }>;
  }

  buildUrlHandleMap(
    scriptsData: HBScriptsResponse,
    stylesData: HBStylesResponse,
  ): Record<string, string> {
    const map: Record<string, string> = {};

    const processItems = (items: Array<{ handle: string; src: string }> | undefined): void => {
      if (!items) return;
      for (const item of items) {
        if (item.src) {
          map[item.src] = item.handle;
          const filename = item.src.split("/").pop()?.split("?")[0];
          if (filename && !map[filename]) {
            map[filename] = item.handle;
          }
        }
      }
    };

    processItems(scriptsData?.scripts);
    processItems(stylesData?.styles);

    return map;
  }
}

export async function getHBStatus(siteUrl: string, apiKey: string): Promise<HBStatusResponse> {
  const client = new HBClient(siteUrl, apiKey);
  return client.getStatus();
}

export async function listScripts(siteUrl: string, apiKey: string): Promise<HBScriptsResponse> {
  const client = new HBClient(siteUrl, apiKey);
  return client.getScripts();
}

export async function listStyles(siteUrl: string, apiKey: string): Promise<HBStylesResponse> {
  const client = new HBClient(siteUrl, apiKey);
  return client.getStyles();
}
