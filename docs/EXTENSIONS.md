# Extensions

Extensions add commands to Novara's **Extensions** menu, for example translating a passage, checking repetition or calling an AI tool through MCP. They are optional, off until you allow them, and run in a sandbox.

## Installing

1. **Extensions → Manage extensions… → Install from folder…** and pick a folder that contains an `extension.json`.
2. Read what it asks to do, then press **Allow and turn on**. If a later version asks for more, you are asked again.
3. Its commands appear under **Extensions → *Name***.

Try the samples in [`extensions/samples`](../extensions/samples): `word-frequency` (no permissions beyond reading text) and `translate-with-mcp` (uses an MCP server called `translator`; `mcp-demo-server.mjs` is a small stand-in for one).

## What an extension is

A folder with:

```
extension.json   the manifest
main.js          the script (or the file named by "main")
```

```json
{
  "id": "translate-with-mcp",
  "name": "Translate with MCP",
  "version": "1.0.0",
  "author": "You",
  "description": "What it does, in a sentence.",
  "permissions": ["editor.read", "mcp"],
  "network": ["api.example.com"],
  "mcp": ["translator"],
  "commands": [{ "id": "to-english", "title": "Translate selection to English" }]
}
```

| Permission | Lets the extension |
| --- | --- |
| `editor.read` | read the selected text and the open document |
| `editor.write` | replace the selection or insert text |
| `book.read` | list character names, aliases and roles |
| `network` | call the hosts listed in `network` (https; http only for localhost) |
| `mcp` | call the MCP servers listed in `mcp` |

## The script API

The script runs in a web worker and gets one global, `novara`. Every call is checked against the manifest.

```js
novara.commands.register("id", async () => { … });   // one per command in the manifest

await novara.editor.getSelection();                   // string
await novara.editor.getText();                        // the open document as plain text
await novara.editor.replaceSelection(text);
await novara.editor.insert(text);                     // after the selection
await novara.book.characters();                       // [{ name, aliases, role }]
await novara.http.fetch(url, { method, headers, body });   // { status, ok, body }
await novara.mcp.listTools("server");
await novara.mcp.callTool("server", "tool", { …args });    // { text, content, isError }
await novara.ui.notify("Short message");
await novara.ui.show({ title, text });                // a window with Copy / Insert / Replace selection
await novara.storage.get("key"); await novara.storage.set("key", value);   // private to the extension
```

## MCP servers

**Manage extensions → MCP servers** lists the programs Novara may start (name, program, arguments, environment variables). Novara speaks MCP over standard input/output, starts a server the first time an allowed extension calls it, and stops it when Novara closes. **Test** lists the server's tools. Extensions can only use servers they named in `mcp` and that you added.

## How it is kept safe

- Scripts run in a worker with no page access; `fetch`, `XMLHttpRequest`, `WebSocket` and friends are removed and the app's content policy blocks network access, so the only way out is the checked `novara` calls.
- Network calls go through the app and only reach hosts the manifest lists and you approved.
- Extensions never see your files, only the text you select or the open document, and only with `editor.read`.
- MCP servers are ordinary programs and run with your user's rights, so add only ones you trust.

Extensions live in the app's data folder (shown in the Installed tab). Remove one with the bin button.
