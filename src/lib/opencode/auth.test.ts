import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  AUTH_COOKIE,
  IDENTITY_COOKIE,
  accessMode,
  authCookie,
  clearedAuthCookie,
  getUserIdFromRequest,
  identityCookie,
  isSignedIn,
  parseCookies,
  resetAuthSecretCache,
  verifyAccessPassword,
} from "./auth";
import { makeConfig } from "./tests/helpers";

const previousSecret = process.env.APP_AUTH_SECRET;
let dataDir = "";

beforeEach(async () => {
  process.env.APP_AUTH_SECRET = "test-secret-that-is-long-enough-1234";
  resetAuthSecretCache();
  dataDir = await mkdtemp(path.join(os.tmpdir(), "miles-auth-"));
});

afterEach(async () => {
  if (previousSecret === undefined) delete process.env.APP_AUTH_SECRET;
  else process.env.APP_AUTH_SECRET = previousSecret;
  resetAuthSecretCache();
  await rm(dataDir, { recursive: true, force: true });
});

function config(overrides = {}) {
  return makeConfig({ dataDir, cookieSecure: false, ...overrides });
}

function requestWithCookies(pairs: Array<[string, string]>): Request {
  return new Request("http://localhost/api/opencode", {
    headers: { cookie: pairs.map(([name, value]) => `${name}=${value}`).join("; ") },
  });
}

function cookieValue(setCookie: string): string {
  const first = setCookie.split(";")[0] ?? "";
  return first.slice(first.indexOf("=") + 1);
}

describe("identity cookies", () => {
  it("round-trips a signed identity", () => {
    const userId = "usr_abc";
    const cookie = identityCookie(userId, new Request("http://localhost/"), config());
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");

    const request = requestWithCookies([[IDENTITY_COOKIE, cookieValue(cookie)]]);
    expect(getUserIdFromRequest(request)).toBe(userId);
  });

  it("rejects tampered cookies", () => {
    const cookie = identityCookie("usr_abc", new Request("http://localhost/"), config());
    const value = cookieValue(cookie);
    const tampered = `${value.slice(0, -2)}xy`;
    const request = requestWithCookies([[IDENTITY_COOKIE, tampered]]);
    expect(getUserIdFromRequest(request)).toBeNull();
  });

  it("rejects expired cookies", () => {
    const cookie = identityCookie(
      "usr_abc",
      new Request("http://localhost/"),
      config({ sessionTtlMs: -1_000 }),
    );
    const request = requestWithCookies([[IDENTITY_COOKIE, cookieValue(cookie)]]);
    expect(getUserIdFromRequest(request)).toBeNull();
  });

  it("verifies the signed-in cookie against the identity", () => {
    const userId = "usr_abc";
    const cookie = authCookie(userId, new Request("http://localhost/"), config());
    expect(
      isSignedIn(requestWithCookies([[AUTH_COOKIE, cookieValue(cookie)]]), userId),
    ).toBe(true);
    expect(
      isSignedIn(requestWithCookies([[AUTH_COOKIE, cookieValue(cookie)]]), "usr_other"),
    ).toBe(false);
    expect(isSignedIn(requestWithCookies([]), userId)).toBe(false);
  });

  it("clears the auth cookie", () => {
    expect(clearedAuthCookie(new Request("http://localhost/"), config())).toContain(
      "Max-Age=0",
    );
  });

  it("adds Secure when the request is https", () => {
    const cookie = identityCookie(
      "usr_abc",
      new Request("https://example.com/"),
      config({ cookieSecure: null }),
    );
    expect(cookie).toContain("Secure");
  });

  it("parses cookie headers", () => {
    expect(parseCookies("a=1; b=two%20words")).toEqual({ a: "1", b: "two words" });
    expect(parseCookies(null)).toEqual({});
  });
});

describe("access policy", () => {
  it("selects the access mode from configuration", () => {
    expect(accessMode(config({ accessPassword: "secret" }))).toBe("login");
    expect(accessMode(config({ accessPassword: null, allowAnonymous: true }))).toBe("open");
    expect(accessMode(config({ accessPassword: null, allowAnonymous: false }))).toBe(
      "disabled",
    );
  });

  it("compares passwords in constant time", () => {
    const cfg = config({ accessPassword: "correct horse" });
    expect(verifyAccessPassword("correct horse", cfg)).toBe(true);
    expect(verifyAccessPassword("wrong", cfg)).toBe(false);
    expect(verifyAccessPassword("", cfg)).toBe(false);
    expect(verifyAccessPassword("correct horse", config({ accessPassword: null }))).toBe(
      false,
    );
  });
});
