import { useState } from "react";
import { useStore } from "../lib/store";
import { cardOf, findNode } from "../lib/tree";
import { Modal } from "./Modal";
import { t } from "../i18n";

/** A small box to type a new name, for the right-click "Rename…". */
export function RenameDialog({ path }: { path: string }) {
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const { openDialog, rename, renameCharacter } = useStore.getState();
  const node = findNode(tree, path);
  const card = node ? (node.kind === "character" ? node : cardOf(node)) : undefined;
  const character = card ? characters.find((c) => c.id === card.path) : undefined;
  const current = character?.name ?? node?.title ?? "";
  const [value, setValue] = useState(current);
  const close = () => openDialog(null);

  return (
    <Modal title={t("Rename")} onClose={close}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          const name = value.trim();
          close();
          if (!name || name === current) return;
          if (character && card) void renameCharacter(card.path, name);
          else void rename(path, name);
        }}
      >
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.currentTarget.select()} aria-label={t("New name")} />
        <div className="welcome-form-actions">
          <button type="submit" className="primary" disabled={!value.trim()}>
            {t("Rename")}</button>
          <button type="button" onClick={close}>
            {t("Cancel")}</button>
        </div>
      </form>
    </Modal>
  );
}
