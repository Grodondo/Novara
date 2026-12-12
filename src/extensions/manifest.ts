import { t } from "../i18n";
export type Permission = "editor.read" | "editor.write" | "book.read" | "network" | "mcp";

export const PERMISSIONS: Record<Permission, { label: string; detail: string }> = {
  "editor.read": { label: t("Read the text you select or have open"), detail: t("It can see the selected passage and the open document.") },
  "editor.write": { label: t("Change the text"), detail: t("It can replace your selection or insert text, only when you run one of its commands.") },
  "book.read": { label: t("Read the book's characters"), detail: t("It can see character names, aliases and roles.") },
  network: { label: t("Use the internet"), detail: t("It can send data to the websites listed below, and only those.") },
  mcp: { label: t("Use MCP servers"), detail: t("It can call the tools of the MCP servers listed below. Those programs run on your computer.") },
};

export interface ExtensionCommand {
  id: string;
  title: string;
  description?: string;
}

export interface Manifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  permissions: Permission[];
  /** Hosts the extension may contact (needs the "network" permission). */
  network: string[];
  /** Names of MCP servers the extension uses (needs the "mcp" permission). */
  mcp: string[];
  commands: ExtensionCommand[];
}

const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const isString = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isString).map((s) => s.trim()) : []);

/** Checks an `extension.json`; returns the manifest, or a sentence saying what is wrong with it. */
export function parseManifest(text: string): Manifest | string {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return "extension.json is not valid JSON.";
  }
  if (!raw || typeof raw !== "object") return "extension.json must be an object.";
  const m = raw as Record<string, unknown>;
  if (!isString(m.id) || !ID.test(m.id)) return t("The id must use lowercase letters, digits, dots, dashes or underscores.");
  if (!isString(m.name)) return t("The extension needs a name.");

  const permissions = strings(m.permissions);
  const unknown = permissions.find((p) => !(p in PERMISSIONS));
  if (unknown) return `Unknown permission “${unknown}”.`;

  const commands: ExtensionCommand[] = [];
  for (const c of Array.isArray(m.commands) ? m.commands : []) {
    const cmd = c as Record<string, unknown>;
    if (!isString(cmd?.id) || !isString(cmd?.title)) return t("Every command needs an id and a title.");
    if (commands.some((x) => x.id === cmd.id)) return `The command “${cmd.id}” appears twice.`;
    commands.push({ id: cmd.id, title: cmd.title, description: isString(cmd.description) ? cmd.description : undefined });
  }

  const network = strings(m.network).map((h) => h.toLowerCase());
  if (network.some((h) => h.includes("*") || h.includes("/"))) return t("Network hosts are plain names like api.example.com, with no wildcards or paths.");
  if (network.length && !permissions.includes("network")) return t("Listing network hosts needs the “network” permission.");
  const mcp = strings(m.mcp);
  if (mcp.length && !permissions.includes("mcp")) return t("Listing MCP servers needs the “mcp” permission.");

  return {
    id: m.id,
    name: m.name,
    version: isString(m.version) ? m.version : "0.0.0",
    description: isString(m.description) ? m.description : "",
    author: isString(m.author) ? m.author : "",
    permissions: permissions as Permission[],
    network,
    mcp,
    commands,
  };
}
