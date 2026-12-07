import { describe, expect, test } from "bun:test";
import { matchesRobotsPath } from "../../src/core/robots.ts";

describe("matchesRobotsPath", () => {
  test("an unanchored rule is a prefix match", () => {
    expect(matchesRobotsPath("/private", "/private/x")).toBe(true);
    expect(matchesRobotsPath("/private", "/public")).toBe(false);
    expect(matchesRobotsPath("/", "/anything?q=1")).toBe(true);
  });

  test("/*.pdf$ blocks only PDFs (BUG-12)", () => {
    expect(matchesRobotsPath("/*.pdf$", "/guide.pdf")).toBe(true);
    expect(matchesRobotsPath("/*.pdf$", "/guide.html")).toBe(false);
    expect(matchesRobotsPath("/*.pdf$", "/")).toBe(false);
  });

  test("/*? blocks paths with a query only", () => {
    expect(matchesRobotsPath("/*?", "/search?q=1")).toBe(true);
    expect(matchesRobotsPath("/*?", "/search")).toBe(false);
  });

  test("/$ is the root only", () => {
    expect(matchesRobotsPath("/$", "/")).toBe(true);
    expect(matchesRobotsPath("/$", "/x")).toBe(false);
  });

  test("* matches inside a rule", () => {
    expect(matchesRobotsPath("/api/*/private", "/api/v1/private")).toBe(true);
    expect(matchesRobotsPath("/api/*/private", "/api/v1/public")).toBe(false);
  });
});
