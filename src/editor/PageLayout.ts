import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { layoutPages, type BlockBox, type PageGeometry, type PageLayout } from "../lib/pagination";

export const pageKey = new PluginKey<PageLayout & { base: number }>("page-layout");

export interface PageStorage {
  enabled: boolean;
  geometry: PageGeometry;
}

const EMPTY: PageLayout & { base: number } = { breaks: {}, labels: [], pages: 1, base: 0 };
const MAX_PASSES = 4;

const pxOf = (value: string) => parseFloat(value) || 0;

/** Reads each top-level block's natural position (relative to the page), undoing the space our spacers added. */
function measure(dom: HTMLElement): BlockBox[] {
  const boxes: BlockBox[] = [];
  const base = dom.offsetTop;
  let extra = 0;
  let pendingSpacer = 0;
  let previousMarginBottom = 0;

  for (const el of Array.from(dom.children) as HTMLElement[]) {
    if (el.classList.contains("page-spacer")) {
      pendingSpacer = el.offsetHeight;
      continue;
    }
    if (el.classList.contains("page-labels")) continue;
    const style = getComputedStyle(el);
    const collapse = boxes.length ? Math.min(previousMarginBottom, pxOf(style.marginTop)) : 0;
    if (pendingSpacer) extra += pendingSpacer + collapse;
    pendingSpacer = 0;
    boxes.push({ top: base + el.offsetTop - extra, bottom: base + el.offsetTop + el.offsetHeight - extra, collapse });
    previousMarginBottom = pxOf(style.marginBottom);
  }
  return boxes;
}

function sameLayout(a: PageLayout & { base: number }, b: PageLayout & { base: number }) {
  const ka = Object.keys(a.breaks);
  return a.pages === b.pages && a.base === b.base && ka.length === Object.keys(b.breaks).length && ka.every((k) => Math.abs((b.breaks[+k] ?? -99) - a.breaks[+k]) <= 1);
}

function buildDecorations(doc: PMNode, layout: PageLayout & { base: number }): DecorationSet {
  const widgets: Decoration[] = [];
  doc.forEach((_node, offset, index) => {
    const height = layout.breaks[index];
    if (height) {
      widgets.push(
        Decoration.widget(
          offset,
          () => {
            const spacer = document.createElement("div");
            spacer.className = "page-spacer";
            spacer.contentEditable = "false";
            spacer.style.height = `${height}px`;
            return spacer;
          },
          { side: -1, key: `break-${index}-${height}`, ignoreSelection: true },
        ),
      );
    }
  });
  if (layout.labels.length) {
    widgets.push(
      Decoration.widget(
        0,
        () => {
          const holder = document.createElement("div");
          holder.className = "page-labels";
          holder.contentEditable = "false";
          layout.labels.forEach((y, i) => {
            const label = document.createElement("span");
            label.textContent = String(i + 1);
            // The text area is itself positioned, so labels are placed relative to it.
            label.style.top = `${y - layout.base - 8}px`;
            holder.appendChild(label);
          });
          return holder;
        },
        { side: -2, key: `labels-${layout.base}-${layout.labels.join(",")}`, ignoreSelection: true },
      ),
    );
  }
  return DecorationSet.create(doc, widgets);
}

/**
 * Lays the document out as separate sheets, like Google Docs: blocks that would cross the end of a
 * sheet jump to the next one, and each sheet gets a page number. Everything is decoration, so the
 * saved document is unchanged.
 */
export const PageLayoutExtension = Extension.create<unknown, PageStorage>({
  name: "pageLayout",

  addStorage() {
    return { enabled: false, geometry: { sheet: 1056, gap: 24, margin: 96 } };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin<PageLayout>({
        key: pageKey,
        state: {
          init: () => EMPTY,
          apply: (tr, value) => (tr.getMeta(pageKey) as (PageLayout & { base: number }) | undefined) ?? value,
        },
        props: {
          decorations(state) {
            const layout = pageKey.getState(state);
            return storage.enabled && layout ? buildDecorations(state.doc, layout) : DecorationSet.empty;
          },
        },
        view(view) {
          let frame = 0;
          let passes = 0;
          const page = () => view.dom.closest<HTMLElement>(".page");

          const run = () => {
            frame = 0;
            const holder = page();
            if (!storage.enabled) {
              holder?.style.removeProperty("--pages");
              if (pageKey.getState(view.state) !== EMPTY) view.dispatch(view.state.tr.setMeta(pageKey, EMPTY));
              return;
            }
            const next = { ...layoutPages(measure(view.dom), storage.geometry), base: view.dom.offsetTop };
            holder?.style.setProperty("--pages", String(next.pages));
            const current = pageKey.getState(view.state) ?? EMPTY;
            if (!sameLayout(current, next) && passes < MAX_PASSES) {
              passes += 1;
              view.dispatch(view.state.tr.setMeta(pageKey, next).setMeta("addToHistory", false));
            } else {
              passes = 0;
            }
          };
          const schedule = () => {
            if (!frame) frame = requestAnimationFrame(run);
          };

          const observer = new ResizeObserver(schedule);
          observer.observe(view.dom);
          void document.fonts?.ready.then(schedule);
          schedule();

          return {
            update(_view, previous) {
              if (previous.doc !== view.state.doc) passes = 0;
              schedule();
            },
            destroy() {
              cancelAnimationFrame(frame);
              observer.disconnect();
              page()?.style.removeProperty("--pages");
            },
          };
        },
      }),
    ];
  },
});
