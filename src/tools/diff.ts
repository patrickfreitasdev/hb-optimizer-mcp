import fs from "fs";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import path from "path";
import os from "os";
import type { DiffResult } from "../types.js";

export async function compareScreenshots(
  baselinePath: string,
  testPath: string,
  diffOutputPath?: string,
): Promise<DiffResult> {
  if (!fs.existsSync(baselinePath)) {
    throw new Error(
      `Baseline screenshot not found at ${baselinePath}. Ensure capture_page was run first.`,
    );
  }
  if (!fs.existsSync(testPath)) {
    throw new Error(
      `Test screenshot not found at ${testPath}. Ensure capture_page was run first.`,
    );
  }

  const img1 = PNG.sync.read(fs.readFileSync(baselinePath));
  const img2 = PNG.sync.read(fs.readFileSync(testPath));

  const width = Math.max(img1.width, img2.width);
  const height = Math.max(img1.height, img2.height);

  const padded1 = padImage(img1, width, height);
  const padded2 = padImage(img2, width, height);

  const diff = new PNG({ width, height });

  const diffPixels = pixelmatch(padded1.data, padded2.data, diff.data, width, height, {
    threshold: 0.1,
  });

  const totalPixels = width * height;
  const diffPercent = (diffPixels / totalPixels) * 100;

  let diffPath: string | null = null;
  if (diffOutputPath || diffPercent > 0) {
    diffPath = diffOutputPath || path.join(os.tmpdir(), `hb-diff-${Date.now()}.png`);
    fs.writeFileSync(diffPath, PNG.sync.write(diff));
  }

  return {
    diff_percent: Math.round(diffPercent * 100) / 100,
    total_pixels: totalPixels,
    diff_pixels: diffPixels,
    diff_path: diffPath,
    baseline_dimensions: { w: img1.width, h: img1.height },
    test_dimensions: { w: img2.width, h: img2.height },
  };
}

function padImage(img: PNG, targetWidth: number, targetHeight: number): PNG {
  if (img.width === targetWidth && img.height === targetHeight) {
    return img;
  }

  const padded = new PNG({ width: targetWidth, height: targetHeight });

  for (let i = 0; i < padded.data.length; i += 4) {
    padded.data[i] = 255;
    padded.data[i + 1] = 255;
    padded.data[i + 2] = 255;
    padded.data[i + 3] = 255;
  }

  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const srcIdx = (y * img.width + x) * 4;
      const dstIdx = (y * targetWidth + x) * 4;
      padded.data[dstIdx] = img.data[srcIdx];
      padded.data[dstIdx + 1] = img.data[srcIdx + 1];
      padded.data[dstIdx + 2] = img.data[srcIdx + 2];
      padded.data[dstIdx + 3] = img.data[srcIdx + 3];
    }
  }

  return padded;
}
