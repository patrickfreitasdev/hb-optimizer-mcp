import fs from "fs";
import path from "path";
import { SCREENSHOTS_BASE_DIR, sanitizeForPath } from "../config.js";

export interface ClearScreenshotsResult {
  deleted: string[];
  errors: string[];
  base_directory: string;
}

export async function clearScreenshots(siteUrl?: string): Promise<ClearScreenshotsResult> {
  const result: ClearScreenshotsResult = {
    deleted: [],
    errors: [],
    base_directory: SCREENSHOTS_BASE_DIR,
  };

  if (!fs.existsSync(SCREENSHOTS_BASE_DIR)) {
    return result;
  }

  if (siteUrl) {
    const siteName = sanitizeForPath(siteUrl);
    const siteDir = path.join(SCREENSHOTS_BASE_DIR, siteName);

    if (fs.existsSync(siteDir)) {
      try {
        fs.rmSync(siteDir, { recursive: true, force: true });
        result.deleted.push(siteDir);
      } catch (e: unknown) {
        result.errors.push(`Failed to delete ${siteDir}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } else {
    const entries = fs.readdirSync(SCREENSHOTS_BASE_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const dirPath = path.join(SCREENSHOTS_BASE_DIR, entry.name);
        try {
          fs.rmSync(dirPath, { recursive: true, force: true });
          result.deleted.push(dirPath);
        } catch (e: unknown) {
          result.errors.push(`Failed to delete ${dirPath}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
  }

  return result;
}
