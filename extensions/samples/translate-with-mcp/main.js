async function translate(target) {
  const text = (await novara.editor.getSelection()).trim();
  if (!text) return novara.ui.notify("Select some text first.");
  const result = await novara.mcp.callTool("translator", "translate", { text, target });
  if (result.isError) return novara.ui.notify(result.text || "The translator reported an error.");
  await novara.ui.show({ title: `Translation (${target})`, text: result.text });
}

novara.commands.register("to-english", () => translate("en"));
novara.commands.register("to-spanish", () => translate("es"));
