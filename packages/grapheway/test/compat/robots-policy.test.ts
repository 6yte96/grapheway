import { describe, expect, test } from "bun:test";
import { buildRobotsTxt } from "../../src/compat/robots.ts";
import { analyzeRobotsPolicy } from "../../src/compat/robots.ts";
import type { GraphewayConfig } from "../../src/core/index.js";

const base: GraphewayConfig = {
  name: "Acme",
  url: "https://acme.example",
};

describe("analyzeRobotsPolicy", () => {
  test("the generated default blocks training and leaves retrieval open", () => {
    const policy = analyzeRobotsPolicy(buildRobotsTxt(base));
    expect(policy.declared).toBe(true);
    expect(policy.trainingBlocked).toBe(true);
    expect(policy.blockedTraining).toContain("GPTBot");
    expect(policy.retrievalAllowed).toBe(true);
  });

  test("a blanket disallow for * blocks retrieval and is not a policy", () => {
    const policy = analyzeRobotsPolicy("User-agent: *\nDisallow: /\n");
    expect(policy.retrievalAllowed).toBe(false);
    expect(policy.declared).toBe(false);
  });

  test("a wildcard PDF disallow does not block retrieval (BUG-12)", () => {
    const policy = analyzeRobotsPolicy("User-agent: *\nDisallow: /*.pdf$\n");
    expect(policy.retrievalAllowed).toBe(true);
    expect(policy.blockedRetrieval).toEqual([]);
  });

  test("a wildcard query disallow does not block retrieval (BUG-12)", () => {
    const policy = analyzeRobotsPolicy("User-agent: *\nDisallow: /*?\n");
    expect(policy.retrievalAllowed).toBe(true);
  });

  test("only OAI-SearchBot allowed passes the retrieval half", () => {
    const policy = analyzeRobotsPolicy("User-agent: OAI-SearchBot\nAllow: /\n");
    expect(policy.declared).toBe(true);
    expect(policy.retrievalAllowed).toBe(true);
  });

  test("blocking GPTBot alone is a training note, not a readiness pass", () => {
    const policy = analyzeRobotsPolicy("User-agent: GPTBot\nDisallow: /\n");
    expect(policy.declared).toBe(true);
    expect(policy.trainingBlocked).toBe(true);
    expect(policy.blockedTraining).toContain("GPTBot");
    // No * group and no retrieval block: robots defaults to allow.
    expect(policy.retrievalAllowed).toBe(true);
  });

  test("a specific retrieval block overrides the * allow for that agent", () => {
    const policy = analyzeRobotsPolicy(
      ["User-agent: *", "Allow: /", "", "User-agent: OAI-SearchBot", "Disallow: /", ""].join("\n"),
    );
    expect(policy.blockedRetrieval).toContain("OAI-SearchBot");
    expect(policy.allowedRetrieval).toContain("Claude-User");
    // Claude-User still falls back to the * allow, so retrieval is not dead.
    expect(policy.retrievalAllowed).toBe(true);
  });

  test("Allow wins a same-length tie with Disallow", () => {
    const policy = analyzeRobotsPolicy("User-agent: *\nDisallow: /\nAllow: /\n");
    expect(policy.retrievalAllowed).toBe(true);
  });

  test("a group with several user-agents applies to each", () => {
    const policy = analyzeRobotsPolicy("User-agent: OAI-SearchBot\nUser-agent: Claude-User\nDisallow: /\n");
    expect(policy.declared).toBe(true);
    expect(policy.blockedRetrieval).toEqual(["OAI-SearchBot", "Claude-User"]);
    expect(policy.retrievalAllowed).toBe(false);
  });
});
