import fs from "fs";
import path from "path";

const trackedDirs: Set<string> = new Set();

export function registerCleanup(dirPath: string): void {
  trackedDirs.add(dirPath);
}

export async function cleanupDirectory(dirPath: string): Promise<void> {
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors.
  }
  trackedDirs.delete(dirPath);
}

export async function cleanupAll(): Promise<void> {
  for (const dir of trackedDirs) {
    await cleanupDirectory(dir);
  }
}

function onExit(): void {
  for (const dir of trackedDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup on exit.
    }
  }
}

process.on("exit", onExit);
process.on("SIGINT", () => {
  onExit();
  process.exit(0);
});
process.on("SIGTERM", () => {
  onExit();
  process.exit(0);
});
