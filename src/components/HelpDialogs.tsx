import logoUrl from "../../branding/logo.png";
import { useStore } from "../lib/store";
import { Modal } from "./Modal";
import { t } from "../i18n";

const SHORTCUTS: [string, [string, string][]][] = [
  [
    t("Text"),
    [
      ["Bold", "Ctrl+B"],
      ["Italic", "Ctrl+I"],
      ["Underline", "Ctrl+U"],
      ["Undo / Redo", "Ctrl+Z / Ctrl+Y"],
      [t("Select all"), "Ctrl+A"],
      [t("Heading 1, 2, 3"), "Ctrl+Alt+1, 2, 3"],
      ["Bulleted / numbered list", "Ctrl+Shift+8 / Ctrl+Shift+7"],
      [t("Align left, center, right, justify"), "Ctrl+Shift+L, E, R, J"],
    ],
  ],
  [
    t("Your book"),
    [
      [t("Show or hide the sidebar"), "Ctrl+Shift+\\"],
      [t("Clear formatting (back to default text)"), "Ctrl+\\"],
      [t("Open any note, scene or character"), "Ctrl+O"],
      [t("Book overview: everything on one canvas"), "Ctrl+Shift+O"],
      [t("Find and replace"), "Ctrl+Shift+F"],
      [t("Link to another note or character"), "Type [["],
      [t("Rename the selected item"), "F2"],
      [t("Delete the selected item"), t("Delete")],
      [t("Open a character's card from their name"), "Ctrl+click"],
      [t("Undo an autocorrection"), t("Backspace right after it")],
      [t("Close a menu, dialog or character details"), "Esc"],
    ],
  ],
];

export function ShortcutsDialog() {
  const { openDialog } = useStore.getState();
  return (
    <Modal title={t("Keyboard shortcuts")} onClose={() => openDialog(null)}>
      {SHORTCUTS.map(([group, rows]) => (
        <section key={group} className="shortcut-group">
          <h3>{group}</h3>
          <dl className="shortcuts">
            {rows.map(([name, keys]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{keys}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Modal>
  );
}

export function AboutDialog() {
  const { openDialog } = useStore.getState();
  return (
    <Modal title={t("About")} onClose={() => openDialog(null)}>
      <div className="about">
        <img src={logoUrl} alt="" width={50} height={64} />
        <div>
          <h3>Novara</h3>
          <p>{t("A writing app for books that keeps everything on your computer. No account, no cloud.")}</p>
          <p className="muted small">{t("Your book is a plain folder of files you can open in Windows Explorer, back up or put under version control. Open source under the Apache-2.0 license.")}</p>
        </div>
      </div>
    </Modal>
  );
}
