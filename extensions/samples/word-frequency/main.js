const STOP = new Set("the a an and or but of to in on at for with as is was were be been it its he she they them his her their i you we that this from by not had has have so if then than".split(" "));

novara.commands.register("count", async () => {
  const selection = await novara.editor.getSelection();
  const text = selection.trim() ? selection : await novara.editor.getText();
  const counts = new Map();
  for (const word of text.toLowerCase().match(/[\p{L}'’-]+/gu) ?? []) {
    if (word.length > 2 && !STOP.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 25);
  if (!top.length) return novara.ui.notify("There is no text to look at yet.");
  await novara.ui.show({ title: "Most used words", text: top.map(([w, n]) => `${n}  ${w}`).join("\n") });
});
