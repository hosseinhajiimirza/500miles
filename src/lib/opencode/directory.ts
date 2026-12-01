/**
 * Directory sandbox.
 *
 * The frontend may ask for a project directory, but it is never trusted.
 * Every request is canonicalized with `realpath` (so symlinks cannot escape)
 * and must equal, or live inside, one of the configured allowed roots.
 */

import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { AppError } from "./errors";
import { getConfig, type OpenCodeConfig } from "./config";

const resolvedRoots = new Map<string, string>();

async function canonicalRoot(directory: string): Promise<string> {
  const cached = resolvedRoots.get(directory);
  if (cached) return cached;
  const resolved = await realpath(directory).catch(() => null);
  if (!resolved) return directory;
  resolvedRoots.set(directory, resolved);
  return resolved;
}

function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

/** Test-only hook so a suite can exercise symlink changes. */
export function clearDirectoryCache(): void {
  resolvedRoots.clear();
}

/**
 * Resolves the directory requested by the caller.
 *
 * - omitted → the configured default (OPENCODE_DIRECTORY)
 * - must be an absolute path to an existing directory
 * - must resolve inside OPENCODE_ALLOWED_DIRECTORIES (or the default)
 */
export async function resolveAllowedDirectory(
  requested: string | null | undefined,
  config: OpenCodeConfig = getConfig(),
): Promise<string> {
  if (requested !== undefined && requested !== null && requested.includes("\0")) {
    throw new AppError("directory_not_allowed", {
      message: "The directory path contains invalid characters.",
    });
  }

  const candidate = (requested ?? "").trim() || config.defaultDirectory;
  if (!path.isAbsolute(candidate)) {
    throw new AppError("directory_not_allowed", {
      message: "The directory must be an absolute path.",
    });
  }

  let canonical: string;
  try {
    canonical = await realpath(candidate);
  } catch {
    // Do not reveal whether the path exists.
    throw new AppError("directory_not_allowed", {
      message: "That project directory is not available.",
    });
  }

  const info = await stat(canonical).catch(() => null);
  if (!info?.isDirectory()) {
    throw new AppError("directory_not_allowed", {
      message: "That project directory is not available.",
    });
  }

  const roots = await Promise.all(config.allowedDirectories.map(canonicalRoot));
  const allowed = roots.some((root) => isInside(root, canonical));
  if (!allowed) {
    throw new AppError("directory_not_allowed", {
      message: "That project directory is not allowed.",
    });
  }

  return canonical;
}
