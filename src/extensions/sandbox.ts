import type { Manifest, Permission } from "./manifest";
import { t } from "../i18n";

/** Which permission each host call needs; calls not listed here need none. */
const NEEDS: Record<string, Permission> = {
  "editor.getSelection": "editor.read",
  "editor.getText": "editor.read",
  "editor.replaceSelection": "editor.write",
  "editor.insert": "editor.write",
  "book.characters": "book.read",
  "http.fetch": "network",
  "mcp.listTools": "mcp",
  "mcp.callTool": "mcp",
};

const OPEN = new Set(["ui.notify", "ui.show", "storage.get", "storage.set"]);

export function hostAllowed(url: unknown, hosts: string[]): boolean {
  if (typeof url !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) return false;
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

/** Returns why an extension may not make this call, or null when it is allowed. */
export function authorize(manifest: Manifest, method: string, args: unknown[]): string | null {
  const need = NEEDS[method];
  if (!need) return OPEN.has(method) ? null : `Unknown call “${method}”.`;
  if (!manifest.permissions.includes(need)) return `${manifest.name} did not ask for the “${need}” permission.`;
  if (method === "http.fetch" && !hostAllowed(args[0], manifest.network)) return t("That address is not in the extension's list of allowed websites.");
  if ((method === "mcp.listTools" || method === "mcp.callTool") && !manifest.mcp.includes(String(args[0]))) return `${manifest.name} did not list the MCP server “${String(args[0])}”.`;
  return null;
}

/**
 * The script that runs inside the worker before the extension's own code: it removes the ways of
 * reaching the outside world and gives the extension the `novara` object, whose calls are checked by the app.
 */
export const WORKER_BOOT = `"use strict";
(() => {
  const post = self.postMessage.bind(self);
  const listen = self.addEventListener.bind(self);
  const handlers = Object.create(null);
  const pending = new Map();
  let next = 1;
  for (const name of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "indexedDB", "caches", "BroadcastChannel", "Worker", "SharedWorker"]) {
    try { Object.defineProperty(self, name, { value: undefined, configurable: false, writable: false }); } catch (e) {}
  }
  const call = (method, ...args) => new Promise((resolve, reject) => {
    const id = next++;
    pending.set(id, { resolve, reject });
    post({ type: "call", id, method, args });
  });
  listen("message", async (event) => {
    const m = event.data;
    if (m.type === "reply") {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.ok) p.resolve(m.value); else p.reject(new Error(m.error));
    } else if (m.type === "run") {
      try {
        const fn = handlers[m.command];
        if (!fn) throw new Error("This extension has no command called " + m.command);
        await fn();
        post({ type: "done", id: m.id });
      } catch (e) {
        post({ type: "done", id: m.id, error: String((e && e.message) || e) });
      }
    }
  });
  self.novara = Object.freeze({
    commands: Object.freeze({ register: (id, fn) => { handlers[id] = fn; } }),
    editor: Object.freeze({
      getSelection: () => call("editor.getSelection"),
      getText: () => call("editor.getText"),
      replaceSelection: (text) => call("editor.replaceSelection", String(text)),
      insert: (text) => call("editor.insert", String(text)),
    }),
    book: Object.freeze({ characters: () => call("book.characters") }),
    http: Object.freeze({ fetch: (url, init) => call("http.fetch", url, init || {}) }),
    mcp: Object.freeze({
      listTools: (server) => call("mcp.listTools", server),
      callTool: (server, name, args) => call("mcp.callTool", server, name, args || {}),
    }),
    ui: Object.freeze({
      notify: (message) => call("ui.notify", String(message)),
      show: (options) => call("ui.show", options || {}),
    }),
    storage: Object.freeze({ get: (key) => call("storage.get", String(key)), set: (key, value) => call("storage.set", String(key), value) }),
  });
})();
`;
