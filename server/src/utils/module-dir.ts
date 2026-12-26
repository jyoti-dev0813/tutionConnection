import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

function bundledFilename(): string | undefined {
  try {
    const filename = Function("return typeof __filename === 'string' ? __filename : ''")() as string;
    return filename || undefined;
  } catch {
    return undefined;
  }
}

export function currentModuleFile(metaUrl = import.meta.url): string | undefined {
  if (typeof metaUrl === "string" && metaUrl.length > 0) {
    return fileURLToPath(metaUrl);
  }
  return bundledFilename();
}

export function currentModuleDir(metaUrl = import.meta.url): string {
  const filename = currentModuleFile(metaUrl);
  return filename ? dirname(filename) : process.cwd();
}
