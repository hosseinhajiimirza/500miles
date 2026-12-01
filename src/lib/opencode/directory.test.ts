import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { clearDirectoryCache, resolveAllowedDirectory } from "./directory";
import { isAppError } from "./errors";
import { makeConfig } from "./tests/helpers";

let root = "";
let rootReal = "";
let outside = "";

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "miles-root-"));
  rootReal = await realpath(root);
  outside = await mkdtemp(path.join(os.tmpdir(), "miles-outside-"));
  clearDirectoryCache();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

function config(overrides = {}) {
  return makeConfig({
    defaultDirectory: root,
    allowedDirectories: [root],
    ...overrides,
  });
}

async function expectDenied(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toSatisfy(
    (error: unknown) => isAppError(error) && error.code === "directory_not_allowed",
  );
}

describe("resolveAllowedDirectory", () => {
  it("falls back to the configured default directory", async () => {
    await expect(resolveAllowedDirectory(undefined, config())).resolves.toBe(rootReal);
  });

  it("accepts a nested directory inside an allowed root", async () => {
    const child = path.join(root, "project");
    await mkdir(child);
    await expect(resolveAllowedDirectory(child, config())).resolves.toBe(
      await realpath(child),
    );
  });

  it("rejects a directory outside the allow-list", async () => {
    await expectDenied(resolveAllowedDirectory(outside, config()));
  });

  it("rejects traversal that escapes the root", async () => {
    const child = path.join(root, "project");
    await mkdir(child);
    await expectDenied(resolveAllowedDirectory(path.join(child, "..", "..", "etc"), config()));
  });

  it("rejects symlinks pointing outside the root", async () => {
    const link = path.join(root, "escape");
    await symlink(outside, link);
    await expectDenied(resolveAllowedDirectory(link, config()));
  });

  it("rejects relative paths", async () => {
    await expectDenied(resolveAllowedDirectory("relative/project", config()));
  });

  it("rejects missing directories without revealing why", async () => {
    await expectDenied(resolveAllowedDirectory(path.join(root, "missing"), config()));
  });

  it("rejects null bytes", async () => {
    await expectDenied(resolveAllowedDirectory(`${root}\0/etc`, config()));
  });

  it("honours multiple allowed roots", async () => {
    const extra = await mkdtemp(path.join(os.tmpdir(), "miles-extra-"));
    try {
      const directory = path.join(extra, "nested");
      await mkdir(directory);
      await expect(
        resolveAllowedDirectory(
          directory,
          config({ allowedDirectories: [root, extra] }),
        ),
      ).resolves.toBe(await realpath(directory));
    } finally {
      await rm(extra, { recursive: true, force: true });
    }
  });
});
