import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { create } from "zustand";
import { getActiveEditor } from "../editor/editorRef";
import { useStore } from "../lib/store";
import { parseManifest, type Manifest } from "./manifest";
import { authorize, WORKER_BOOT } from "./sandbox";
import { t } from "../i18n";

export interface McpServerConfig {
  name: string;
  command: string;
  args: string[];
  env: Record<string, string>;
}

export interface LoadedExtension {
  manifest: Manifest;
  source: string;
}

interface Output {
  extId: string;
  title: string;
  text: string;
  done: () => void;
}

interface Scan {
  installed: { id: string; manifest: string; source: string }[];
  problems: string[];
  folder: string;
}

const GRANTS_KEY = "novara.extension-grants";
const SERVERS_KEY = "novara.mcp-servers";

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
};

/** What the user approved: if an extension later asks for more, it must be approved again. */
export const grantOf = (m: Manifest) => JSON.stringify([m.permissions, m.network, m.mcp]);

interface ExtensionState {
  loaded: LoadedExtension[];
  problems: string[];
  folder: string;
  grants: Record<string, string>;
  servers: McpServerConfig[];
  output: Output | null;
  notice: string | null;
  running: string | null;
  refresh: () => Promise<void>;
  install: () => Promise<string | null>;
  remove: (id: string) => Promise<void>;
  setEnabled: (id: string, on: boolean) => void;
  isEnabled: (id: string) => boolean;
  saveServers: (servers: McpServerConfig[]) => void;
  runCommand: (extId: string, commandId: string) => Promise<void>;
  closeOutput: () => void;
  applyOutput: (how: "replace" | "insert") => void;
  clearNotice: () => void;
}

interface Selection {
  from: number;
  to: number;
}

const workers = new Map<string, Worker>();
const selections = new Map<string, Selection>();

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const textToHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

function documentEditor() {
  const editor = getActiveEditor();
  if (!editor || useStore.getState().view.kind !== "document") throw new Error(t("Open a document first."));
  return editor;
}

export const useExtensions = create<ExtensionState>((set, get) => {
  const stop = (id: string) => {
    workers.get(id)?.terminate();
    workers.delete(id);
  };

  const mcpCall = async (name: string, method: string, params: unknown) => {
    const server = get().servers.find((s) => s.name === name);
    if (!server) throw new Error(t("The MCP server “{name}” is not set up. Add it under Extensions → Manage extensions → MCP servers.", { name }));
    return invoke<Record<string, unknown>>("mcp_call", { key: name, config: { command: server.command, args: server.args, env: server.env }, method, params });
  };

  async function handleCall(manifest: Manifest, method: string, args: unknown[]): Promise<unknown> {
    const denied = authorize(manifest, method, args);
    if (denied) throw new Error(denied);
    const sel = selections.get(manifest.id) ?? { from: 0, to: 0 };
    switch (method) {
      case "editor.getSelection":
        return documentEditor().state.doc.textBetween(sel.from, sel.to, "\n\n");
      case "editor.getText":
        return documentEditor().getText({ blockSeparator: "\n\n" });
      case "editor.replaceSelection": {
        const editor = documentEditor();
        editor.chain().focus().insertContentAt({ from: sel.from, to: sel.to }, textToHtml(String(args[0]))).run();
        selections.set(manifest.id, { from: sel.from, to: editor.state.selection.to });
        return null;
      }
      case "editor.insert": {
        const editor = documentEditor();
        editor.chain().focus().insertContentAt(sel.to, textToHtml(String(args[0]))).run();
        return null;
      }
      case "book.characters":
        return useStore.getState().characters.map((c) => ({ name: c.name, aliases: c.aliases, role: c.role }));
      case "http.fetch": {
        const init = (args[1] ?? {}) as { method?: string; headers?: Record<string, string>; body?: unknown };
        const body = init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body);
        const res = await invoke<{ status: number; body: string }>("http_request", { request: { url: args[0], method: init.method, headers: init.headers ?? {}, body } });
        return { status: res.status, ok: res.status >= 200 && res.status < 300, body: res.body };
      }
      case "mcp.listTools": {
        const result = await mcpCall(String(args[0]), "tools/list", {});
        return result.tools ?? [];
      }
      case "mcp.callTool": {
        const result = await mcpCall(String(args[0]), "tools/call", { name: String(args[1]), arguments: args[2] ?? {} });
        const content = Array.isArray(result.content) ? (result.content as { type?: string; text?: string }[]) : [];
        return { text: content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n"), content, isError: Boolean(result.isError), structured: result.structuredContent };
      }
      case "ui.notify":
        set({ notice: String(args[0]) });
        return null;
      case "ui.show": {
        const opts = (args[0] ?? {}) as { title?: string; text?: string };
        return new Promise<void>((resolve) => set({ output: { extId: manifest.id, title: String(opts.title ?? manifest.name), text: String(opts.text ?? ""), done: resolve } }));
      }
      case "storage.get": {
        const raw = localStorage.getItem(`novara.ext.${manifest.id}.${String(args[0])}`);
        return raw === null ? null : JSON.parse(raw);
      }
      case "storage.set":
        localStorage.setItem(`novara.ext.${manifest.id}.${String(args[0])}`, JSON.stringify(args[1] ?? null));
        return null;
    }
    throw new Error(`Unknown call “${method}”.`);
  }

  function startWorker(ext: LoadedExtension): Worker {
    const url = URL.createObjectURL(new Blob([WORKER_BOOT, "\n", ext.source], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.addEventListener("message", (event: MessageEvent) => {
      const m = event.data as { type?: string; id?: number; method?: string; args?: unknown[] };
      if (m?.type !== "call" || typeof m.id !== "number" || typeof m.method !== "string") return;
      handleCall(ext.manifest, m.method, Array.isArray(m.args) ? m.args : []).then(
        (value) => worker.postMessage({ type: "reply", id: m.id, ok: true, value: value ?? null }),
        (error) => worker.postMessage({ type: "reply", id: m.id, ok: false, error: String(error?.message ?? error) }),
      );
    });
    worker.addEventListener("error", (event) => {
      set({ notice: `${ext.manifest.name} stopped: ${event.message || "it could not start"}` });
      stop(ext.manifest.id);
    });
    workers.set(ext.manifest.id, worker);
    return worker;
  }

  return {
    loaded: [],
    problems: [],
    folder: "",
    grants: readJson(GRANTS_KEY, {}),
    servers: readJson(SERVERS_KEY, []),
    output: null,
    notice: null,
    running: null,

    refresh: async () => {
      const scan = await invoke<Scan>("ext_list");
      const loaded: LoadedExtension[] = [];
      const problems = [...scan.problems];
      for (const item of scan.installed) {
        const manifest = parseManifest(item.manifest);
        if (typeof manifest === "string") problems.push(`${item.id}: ${manifest}`);
        else loaded.push({ manifest, source: item.source });
      }
      for (const id of [...workers.keys()]) if (!loaded.some((l) => l.manifest.id === id) || !get().isEnabled(id)) stop(id);
      set({ loaded, problems, folder: scan.folder });
    },

    install: async () => {
      const source = await open({ directory: true, multiple: false, title: t("Choose the extension's folder") });
      if (typeof source !== "string") return null;
      const id = await invoke<string>("ext_install", { source });
      stop(id);
      await get().refresh();
      return id;
    },

    remove: async (id) => {
      stop(id);
      await invoke("ext_remove", { id });
      const { [id]: _gone, ...grants } = get().grants;
      localStorage.setItem(GRANTS_KEY, JSON.stringify(grants));
      set({ grants });
      await get().refresh();
    },

    isEnabled: (id) => {
      const ext = get().loaded.find((l) => l.manifest.id === id);
      return Boolean(ext) && get().grants[id] === grantOf(ext!.manifest);
    },

    setEnabled: (id, on) => {
      const ext = get().loaded.find((l) => l.manifest.id === id);
      if (!ext) return;
      const grants = { ...get().grants };
      if (on) grants[id] = grantOf(ext.manifest);
      else {
        delete grants[id];
        stop(id);
      }
      localStorage.setItem(GRANTS_KEY, JSON.stringify(grants));
      set({ grants });
    },

    saveServers: (servers) => {
      localStorage.setItem(SERVERS_KEY, JSON.stringify(servers));
      set({ servers });
    },

    runCommand: async (extId, commandId) => {
      const ext = get().loaded.find((l) => l.manifest.id === extId);
      if (!ext || !get().isEnabled(extId)) return;
      const editor = getActiveEditor();
      const { from, to } = editor?.state.selection ?? { from: 0, to: 0 };
      selections.set(extId, { from, to });
      const worker = workers.get(extId) ?? startWorker(ext);
      const runId = Date.now();
      set({ running: `${ext.manifest.name}…` });
      await new Promise<void>((resolve) => {
        const onMessage = (event: MessageEvent) => {
          const m = event.data as { type?: string; id?: number; error?: string };
          if (m?.type !== "done" || m.id !== runId) return;
          worker.removeEventListener("message", onMessage);
          if (m.error) set({ notice: `${ext.manifest.name}: ${m.error}` });
          resolve();
        };
        worker.addEventListener("message", onMessage);
        worker.postMessage({ type: "run", id: runId, command: commandId });
      });
      set({ running: null });
    },

    closeOutput: () => {
      get().output?.done();
      set({ output: null });
    },

    applyOutput: (how) => {
      const out = get().output;
      const editor = getActiveEditor();
      if (!out || !editor) return;
      const sel = selections.get(out.extId) ?? { from: editor.state.selection.from, to: editor.state.selection.to };
      const html = textToHtml(out.text);
      if (how === "replace") editor.chain().focus().insertContentAt({ from: sel.from, to: sel.to }, html).run();
      else editor.chain().focus().insertContentAt(sel.to, html).run();
      get().closeOutput();
    },

    clearNotice: () => set({ notice: null }),
  };
});
