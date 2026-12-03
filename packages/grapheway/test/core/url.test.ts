import { describe, expect, test } from "bun:test";
import { isPrivateHost, trimTrailingSlashes } from "../../src/core/url.ts";

describe("trimTrailingSlashes", () => {
  test("removes every trailing slash", () => {
    expect(trimTrailingSlashes("https://example.com///")).toBe("https://example.com");
    expect(trimTrailingSlashes("/")).toBe("");
    expect(trimTrailingSlashes("")).toBe("");
  });

  test("keeps inner slashes", () => {
    expect(trimTrailingSlashes("https://example.com/docs/v1")).toBe("https://example.com/docs/v1");
  });
});

describe("isPrivateHost", () => {
  test("rejects IPv4, IPv6, embedded-v4 and metadata names", () => {
    const blocked = [
      "localhost",
      "metadata.google.internal",
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "::1",
      "fc00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:0:7f00:1",
      "64:ff9b::7f00:1",
      "64:ff9b::0a00:0001",
    ];
    for (const host of blocked) {
      expect(isPrivateHost(host)).toBe(true);
    }
  });

  test("keeps public IPv6 and public embedded IPv4 allowed", () => {
    for (const host of ["2606:4700::1", "64:ff9b::8080:8080", "::ffff:8080:8080", "93.184.216.34"]) {
      expect(isPrivateHost(host)).toBe(false);
    }
  });

  test("strips a trailing dot before the private-name checks (BUG-23)", () => {
    for (const host of [
      "localhost.",
      "localhost..",
      "metadata.google.internal.",
      "metadata.google.",
      "app.local.",
      "service.internal.",
      "LOCALHOST.",
    ]) {
      expect(isPrivateHost(host), host).toBe(true);
    }
    for (const host of ["example.com.", "site.example."]) {
      expect(isPrivateHost(host), host).toBe(false);
    }
  });
});
