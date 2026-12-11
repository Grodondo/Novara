import { describe, expect, it } from "vitest";
import { parseManifest, type Manifest } from "./manifest";
import { authorize, hostAllowed } from "./sandbox";

const base = { id: "translate", name: "Translate", commands: [{ id: "go", title: "Translate selection" }] };

describe("parseManifest", () => {
  it("accepts a minimal manifest and fills defaults", () => {
    const m = parseManifest(JSON.stringify(base)) as Manifest;
    expect(m.id).toBe("translate");
    expect(m.permissions).toEqual([]);
    expect(m.version).toBe("0.0.0");
  });

  it("rejects bad ids, unknown permissions and wildcard hosts", () => {
    expect(parseManifest(JSON.stringify({ ...base, id: "../x" }))).toMatch(/id/);
    expect(parseManifest(JSON.stringify({ ...base, permissions: ["root"] }))).toMatch(/Unknown permission/);
    expect(parseManifest(JSON.stringify({ ...base, permissions: ["network"], network: ["*.com"] }))).toMatch(/wildcards/);
    expect(parseManifest(JSON.stringify({ ...base, network: ["a.com"] }))).toMatch(/network/);
    expect(parseManifest("nope")).toMatch(/JSON/);
  });
});

describe("authorize", () => {
  const manifest = parseManifest(
    JSON.stringify({ ...base, permissions: ["editor.read", "network", "mcp"], network: ["api.example.com"], mcp: ["translator"] }),
  ) as Manifest;

  it("allows what the manifest asked for", () => {
    expect(authorize(manifest, "editor.getSelection", [])).toBeNull();
    expect(authorize(manifest, "ui.notify", ["hi"])).toBeNull();
    expect(authorize(manifest, "http.fetch", ["https://api.example.com/v1"])).toBeNull();
    expect(authorize(manifest, "mcp.callTool", ["translator", "t", {}])).toBeNull();
  });

  it("refuses everything else", () => {
    expect(authorize(manifest, "editor.replaceSelection", ["x"])).toMatch(/editor.write/);
    expect(authorize(manifest, "book.characters", [])).toMatch(/book.read/);
    expect(authorize(manifest, "http.fetch", ["https://evil.com"])).toMatch(/allowed websites/);
    expect(authorize(manifest, "mcp.listTools", ["other"])).toMatch(/other/);
    expect(authorize(manifest, "fs.readFile", [])).toMatch(/Unknown/);
  });
});

describe("hostAllowed", () => {
  it("matches the host or its subdomains over https only", () => {
    expect(hostAllowed("https://api.example.com/x", ["example.com"])).toBe(true);
    expect(hostAllowed("https://notexample.com/x", ["example.com"])).toBe(false);
    expect(hostAllowed("http://example.com/x", ["example.com"])).toBe(false);
    expect(hostAllowed("http://localhost:5000/x", ["localhost"])).toBe(true);
    expect(hostAllowed("garbage", ["example.com"])).toBe(false);
  });
});
