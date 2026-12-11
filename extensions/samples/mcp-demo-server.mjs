// A tiny MCP server for trying the "Translate with MCP" sample: it "translates" by shouting the text.
// Add it under Extensions → Manage extensions → MCP servers:  name "translator", program "node", argument "<path to this file>".
import { createInterface } from "node:readline";

const send = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");

createInterface({ input: process.stdin }).on("line", (line) => {
  const msg = JSON.parse(line);
  if (msg.id === undefined) return;
  if (msg.method === "initialize") {
    send(msg.id, { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "demo-translator", version: "1.0.0" } });
  } else if (msg.method === "tools/list") {
    send(msg.id, {
      tools: [{ name: "translate", description: "Translate text", inputSchema: { type: "object", properties: { text: { type: "string" }, target: { type: "string" } }, required: ["text", "target"] } }],
    });
  } else if (msg.method === "tools/call") {
    const { text, target } = msg.params.arguments;
    send(msg.id, { content: [{ type: "text", text: `[${target}] ${text.toUpperCase()}` }] });
  } else {
    send(msg.id, {});
  }
});
