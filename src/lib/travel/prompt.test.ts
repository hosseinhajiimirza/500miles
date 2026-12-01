import { describe, expect, it } from "vitest";
import { parseGuardResult, todayFa } from "./prompt";

describe("parseGuardResult", () => {
  it("parses a clean JSON answer", () => {
    expect(parseGuardResult('{"scope":"off_topic","reason":"کد"}')).toEqual({
      scope: "off_topic",
      reason: "کد",
    });
  });

  it("extracts JSON wrapped in prose or fences", () => {
    expect(parseGuardResult('نتیجه: {"scope":"jailbreak"} پایان')).toEqual({
      scope: "jailbreak",
    });
    expect(parseGuardResult('```json\n{"scope":"travel"}\n```').scope).toBe("travel");
  });

  it("fails open on malformed output", () => {
    expect(parseGuardResult("not json").scope).toBe("travel");
    expect(parseGuardResult('{"scope":"something_else"}').scope).toBe("travel");
  });
});

describe("todayFa", () => {
  it("returns a Persian date", () => {
    expect(todayFa().length).toBeGreaterThan(3);
  });
});
