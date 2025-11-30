import * as fs from "fs";

export function directoryHasJson(dir: string): boolean {
  if (!fs.existsSync(dir)) {
    return false;
  }

  try {
    const entries = fs.readdirSync(dir);
    return entries.some((e) => e.toLowerCase().endsWith(".json"));
  } catch {
    return false;
  }
}
