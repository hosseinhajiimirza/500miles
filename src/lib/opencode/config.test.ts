import { afterEach, describe, expect, it } from "vitest";
import { ConfigError, getConfig, parseModelRef } from "./config";

const previousModel = process.env.OPENCODE_MODEL;

afterEach(() => {
  if (previousModel === undefined) delete process.env.OPENCODE_MODEL;
  else process.env.OPENCODE_MODEL = previousModel;
});

describe("parseModelRef", () => {
  it("returns null for empty values", () => {
    expect(parseModelRef(undefined)).toBeNull();
    expect(parseModelRef("")).toBeNull();
    expect(parseModelRef("   ")).toBeNull();
  });

  it("parses provider/model", () => {
    expect(parseModelRef("opencode/deepseek-v4.1-flash")).toEqual({
      providerID: "opencode",
      id: "deepseek-v4.1-flash",
    });
  });

  it("parses provider/model#variant", () => {
    expect(parseModelRef("opencode-go/deepseek-v4.1-flash#high")).toEqual({
      providerID: "opencode-go",
      id: "deepseek-v4.1-flash",
      variant: "high",
    });
  });

  it("rejects malformed values", () => {
    for (const value of ["model-only", "/model", "provider/", "provider/model#"]) {
      expect(() => parseModelRef(value)).toThrow(ConfigError);
    }
  });
});

describe("getConfig", () => {
  it("includes the parsed model in the config", () => {
    process.env.OPENCODE_MODEL = "opencode/deepseek-v4.1-flash";
    expect(getConfig().model).toEqual({
      providerID: "opencode",
      id: "deepseek-v4.1-flash",
    });
  });

  it("defaults to no model", () => {
    delete process.env.OPENCODE_MODEL;
    expect(getConfig().model).toBeNull();
  });
});
