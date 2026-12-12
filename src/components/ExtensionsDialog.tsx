import { Download, FolderPlus, Plug, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PERMISSIONS } from "../extensions/manifest";
import { grantOf, useExtensions, type LoadedExtension, type McpServerConfig } from "../extensions/runtime";
import { useStore } from "../lib/store";
import { Modal } from "./Modal";
import { t } from "../i18n";

function ExtensionCard({ ext }: { ext: LoadedExtension }) {
  const m = ext.manifest;
  const enabled = useExtensions((s) => s.grants[m.id] === grantOf(m));
  const changed = useExtensions((s) => m.id in s.grants && s.grants[m.id] !== grantOf(m));
  const servers = useExtensions((s) => s.servers);
  const { setEnabled, remove } = useExtensions.getState();
  const [error, setError] = useState<string | null>(null);

  return (
    <li className={`ex-card${enabled ? " on" : ""}`}>
      <span className="ex-badge" aria-hidden>
        {m.name.slice(0, 1).toUpperCase()}
      </span>
      <div className="ex-main">
        <div className="ex-title">
          <strong>{m.name}</strong>
          <span className="ex-meta">
            v{m.version}
            {m.author && ` · ${m.author}`}
          </span>
          <span className={`ex-state${enabled ? " on" : ""}`}>{enabled ? t("On") : t("Off")}</span>
        </div>
        {m.description && <p className="ex-desc">{m.description}</p>}
        {m.commands.length > 0 && (
          <div className="ex-section">
            <span className="ex-label">{t("Adds")}</span>
            <span className="ex-chips">
              {m.commands.map((c) => (
                <span key={c.id} className="ex-chip">
                  {c.title}
                </span>
              ))}
            </span>
          </div>
        )}
        <div className="ex-section">
          <span className="ex-label">{t("Can")}</span>
          {m.permissions.length === 0 ? (
            <span className="ex-none">{t("Nothing beyond its own commands")}</span>
          ) : (
            <ul className="ex-perms">
              {m.permissions.map((p) => (
                <li key={p} title={PERMISSIONS[p].detail}>
                  {PERMISSIONS[p].label}
                  {p === "network" && m.network.length > 0 && <em>{m.network.join(", ")}</em>}
                  {p === "mcp" && m.mcp.length > 0 && <em>{m.mcp.map((n) => (servers.some((s) => s.name === n) ? n : t("{name} (not set up yet)", { name: n }))).join(", ")}</em>}
                </li>
              ))}
            </ul>
          )}
        </div>
        {error && <p className="error">{error}</p>}
      </div>
      <div className="ex-actions">
        <button className={enabled ? "" : "primary"} onClick={() => setEnabled(m.id, !enabled)}>
          {enabled ? t("Turn off") : changed ? t("Allow new permissions") : t("Allow and turn on")}
        </button>
        <button className="plain danger" aria-label={t("Remove {name}", { name: m.name })} title={t("Remove")} onClick={() => remove(m.id).catch((e) => setError(String(e)))}>
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  );
}

function ServerForm({ onAdd }: { onAdd: (s: McpServerConfig) => void }) {
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");
  const [env, setEnv] = useState("");
  const taken = useExtensions((s) => s.servers.some((x) => x.name === name.trim()));
  const valid = name.trim() !== "" && command.trim() !== "" && !taken;

  return (
    <form
      className="ex-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const vars: Record<string, string> = {};
        for (const line of env.split("\n")) {
          const at = line.indexOf("=");
          if (at > 0) vars[line.slice(0, at).trim()] = line.slice(at + 1).trim();
        }
        onAdd({ name: name.trim(), command: command.trim(), args: args.split("\n").map((a) => a.trim()).filter(Boolean), env: vars });
        setName("");
        setCommand("");
        setArgs("");
        setEnv("");
      }}
    >
      <h3>{t("Add an MCP server")}</h3>
      <label className="field">
        <span>{t("Name (extensions refer to it by this)")}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("translator")} />
      </label>
      {taken && <p className="error">{t("There is already a server with that name.")}</p>}
      <label className="field">
        <span>{t("Program to run")}</span>
        <input value={command} onChange={(e) => setCommand(e.target.value)} placeholder="npx" />
      </label>
      <label className="field">
        <span>{t("Arguments (one per line)")}</span>
        <textarea rows={3} value={args} onChange={(e) => setArgs(e.target.value)} placeholder={"-y\nsome-mcp-server"} />
      </label>
      <label className="field">
        <span>{t("Environment variables (NAME=value, one per line)")}</span>
        <textarea rows={2} value={env} onChange={(e) => setEnv(e.target.value)} placeholder="API_KEY=…" />
      </label>
      <button type="submit" className="primary" disabled={!valid}>
        <Plug size={15} /> {t("Add server")}</button>
    </form>
  );
}

function ServersTab() {
  const servers = useExtensions((s) => s.servers);
  const { saveServers } = useExtensions.getState();
  const [report, setReport] = useState<Record<string, string>>({});

  const test = async (s: McpServerConfig) => {
    setReport((r) => ({ ...r, [s.name]: t("Starting…") }));
    try {
      const res = await invoke<{ tools?: { name: string }[] }>("mcp_call", { key: s.name, config: { command: s.command, args: s.args, env: s.env }, method: "tools/list", params: {} });
      const names = (res.tools ?? []).map((t) => t.name);
      setReport((r) => ({ ...r, [s.name]: names.length ? t("Works. Tools: {tools}", { tools: names.join(", ") }) : t("Works, but it offers no tools.") }));
    } catch (e) {
      setReport((r) => ({ ...r, [s.name]: t("Could not start it: {error}", { error: e instanceof Error ? e.message : String(e) }) }));
    }
  };

  return (
    <div className="ex-pane">
      <p className="ex-intro">
        {t("MCP servers are programs on your computer that extensions can use as tools (translation, research and so on). Novara starts them only when an extension you allowed asks for one, and only the servers you add here can be used.")}</p>
      <ul className="ex-list">
        {servers.map((s) => (
          <li key={s.name} className="ex-card">
            <span className="ex-badge" aria-hidden>
              <Plug size={18} />
            </span>
            <div className="ex-main">
              <div className="ex-title">
                <strong>{s.name}</strong>
              </div>
              <p className="ex-code">{[s.command, ...s.args].join(" ")}</p>
              {report[s.name] && <p className="ex-note">{report[s.name]}</p>}
            </div>
              <div className="ex-actions">
                <button onClick={() => void test(s)}>{t("Test")}</button>
                <button className="plain danger" aria-label={t("Remove {name}", { name: s.name })} title={t("Remove")} onClick={() => saveServers(servers.filter((x) => x.name !== s.name))}>
                  <Trash2 size={15} />
                </button>
              </div>
          </li>
        ))}
      </ul>
      <ServerForm onAdd={(s) => saveServers([...servers, s])} />
    </div>
  );
}

/** Installed extensions (each with what it asks to do) and the MCP servers they can use. */
export function ExtensionsDialog() {
  const { openDialog } = useStore.getState();
  const loaded = useExtensions((s) => s.loaded);
  const problems = useExtensions((s) => s.problems);
  const folder = useExtensions((s) => s.folder);
  const { refresh, install } = useExtensions.getState();
  const [tab, setTab] = useState<"installed" | "servers">("installed");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => void refresh().catch((e) => setError(String(e))), [refresh]);

  return (
    <Modal title={t("Extensions")} onClose={() => openDialog(null)} wide>
      <div className="ex-body">
      <div className="ex-top">
        <div className="seg" role="tablist">
          <button className={tab === "installed" ? "on" : ""} onClick={() => setTab("installed")}>
            {t("Installed")}</button>
          <button className={tab === "servers" ? "on" : ""} onClick={() => setTab("servers")}>
            {t("MCP servers")}</button>
        </div>
        {tab === "installed" && (
          <div className="ex-bar">
            <button onClick={() => void refresh()}>
              <RefreshCw size={15} /> {t("Reload")}</button>
            <button className="primary" onClick={() => void install().catch((e) => setError(e instanceof Error ? e.message : String(e)))}>
              <FolderPlus size={15} /> {t("Install from folder…")}</button>
          </div>
        )}
      </div>
      {tab === "installed" ? (
        <div className="ex-pane">
          {error && <p className="error">{error}</p>}
          {loaded.length === 0 ? (
            <div className="ex-empty">
              <Download size={28} />
              <strong>{t("No extensions yet")}</strong>
              <p>
                {t("An extension is a folder with an {file} and a script. Install one with the button above.").split("{file}").flatMap((part, i) => (i ? [<code key={i}>extension.json</code>, part] : [part]))}</p>
              {folder && <small>{t("Installed extensions live in {folder}", { folder })}</small>}
            </div>
          ) : (
            <ul className="ex-list">
              {loaded.map((ext) => (
                <ExtensionCard key={ext.manifest.id} ext={ext} />
              ))}
            </ul>
          )}
          {problems.map((p) => (
            <p key={p} className="error">
              {p}
            </p>
          ))}
        </div>
      ) : (
        <ServersTab />
      )}
      </div>
    </Modal>
  );
}

/** Output an extension asks to show, plus its short messages. Always mounted. */
export function ExtensionLayer() {
  const output = useExtensions((s) => s.output);
  const notice = useExtensions((s) => s.notice);
  const running = useExtensions((s) => s.running);
  const { closeOutput, applyOutput, clearNotice } = useExtensions.getState();
  const name = useExtensions((s) => s.loaded.find((l) => l.manifest.id === output?.extId)?.manifest.name);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(clearNotice, 6000);
    return () => window.clearTimeout(t);
  }, [notice, clearNotice]);

  return (
    <>
      {output && (
        <Modal
          title={output.title}
          onClose={closeOutput}
          footer={
            <>
              <button onClick={() => void navigator.clipboard.writeText(output.text)}>{t("Copy")}</button>
              <button onClick={() => applyOutput("insert")}>{t("Insert after selection")}</button>
              <button className="primary" onClick={() => applyOutput("replace")}>
                {t("Replace selection")}</button>
            </>
          }
        >
          <p className="muted">{t("From {name}", { name: name ?? t("an extension") })}</p>
          <textarea className="ex-output" readOnly value={output.text} rows={12} />
        </Modal>
      )}
      {(notice || running) && (
        <div className="ex-toast" role="status" onClick={clearNotice}>
          {notice ?? running}
        </div>
      )}
    </>
  );
}
