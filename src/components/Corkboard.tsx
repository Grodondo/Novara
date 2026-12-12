import { FileText, Folder } from "lucide-react";
import { useState } from "react";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import type { TreeNode } from "../lib/types";
import { t, nItems, nWords } from "../i18n";

const excerpt = (html: string) => {
  const text = htmlToText(html).replace(/\s+/g, " ").trim();
  return text.length > 140 ? `${text.slice(0, 140).trimEnd()}…` : text;
};

function Card({ node, words, onDrop, dragging, setDragging }: { node: TreeNode; words: number; onDrop: (target: TreeNode) => void; dragging: string | null; setDragging: (path: string | null) => void }) {
  const synopsis = useStore((s) => s.meta?.synopses?.[node.path] ?? "");
  const html = useStore((s) => (node.kind === "document" ? s.docs[node.path] ?? "" : ""));
  const { open, setSynopsis } = useStore.getState();
  const [over, setOver] = useState(false);
  const fallback = node.kind === "document" ? excerpt(html) : nItems((node.children ?? []).length);

  return (
    <li
      className={`cork-card${over ? " over" : ""}${dragging === node.path ? " dragging" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", node.path);
        setDragging(node.path);
      }}
      onDragEnd={() => setDragging(null)}
      onDragOver={(e) => {
        if (dragging && dragging !== node.path) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onDrop(node);
      }}
    >
      <button className="cork-head" onClick={() => open(node.path)} title={t("Open")}>
        {node.kind === "folder" ? <Folder size={15} strokeWidth={1.6} /> : <FileText size={15} strokeWidth={1.6} />}
        <strong>{node.title}</strong>
      </button>
      <textarea
        key={synopsis}
        className="cork-note"
        defaultValue={synopsis}
        placeholder={fallback || t("Write a short summary…")}
        aria-label={t("Summary of {title}", { title: node.title })}
        rows={4}
        onBlur={(e) => e.target.value.trim() !== synopsis && setSynopsis(node.path, e.target.value)}
      />
      <small>{nWords(words)}</small>
    </li>
  );
}

/** A folder's pages as index cards: write a summary on each, drag cards to put the scenes in a new order. */
export function Corkboard({ nodes, totals }: { nodes: TreeNode[]; totals: Map<string, number> }) {
  const move = useStore((s) => s.move);
  const [dragging, setDragging] = useState<string | null>(null);

  return (
    <ul className="cork">
      {nodes.map((node) => (
        <Card
          key={node.path}
          node={node}
          words={totals.get(node.path) ?? 0}
          dragging={dragging}
          setDragging={setDragging}
          onDrop={(target) => {
            if (dragging) void move(dragging, target.path, "before");
            setDragging(null);
          }}
        />
      ))}
    </ul>
  );
}
