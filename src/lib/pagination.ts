/** Sizes in CSS pixels. A "period" is one sheet plus the gap before the next. */
export interface PageGeometry {
  /** Height of one sheet. */
  sheet: number;
  /** Space between sheets. */
  gap: number;
  /** Top and bottom margin inside a sheet. */
  margin: number;
}

/** A top-level block (paragraph, heading, list…) at its natural position, without any page spacers. */
export interface BlockBox {
  top: number;
  bottom: number;
  /** Margin that a spacer in front of this block would add on top of its own height. */
  collapse: number;
}

export interface PageLayout {
  /** Spacer height to insert in front of the block at that index. */
  breaks: Record<number, number>;
  /** Vertical centre of each sheet's page-number label. */
  labels: number[];
  pages: number;
}

/**
 * Works out where blocks must jump to the next sheet. Blocks are never split: one that doesn't fit
 * moves to the top of the next sheet, unless it is taller than a whole sheet, in which case it flows on.
 */
export function layoutPages(blocks: BlockBox[], geo: PageGeometry): PageLayout {
  const period = geo.sheet + geo.gap;
  const contentHeight = geo.sheet - 2 * geo.margin;
  const breaks: Record<number, number> = {};
  let extra = 0;
  let lastBottom = geo.margin;

  blocks.forEach((block, i) => {
    let top = block.top + extra;
    let bottom = block.bottom + extra;
    const sheet = Math.max(0, Math.floor(top / period));
    const contentEnd = sheet * period + geo.sheet - geo.margin;
    const intoMargin = top >= contentEnd;
    const crosses = bottom > contentEnd && bottom - top <= contentHeight;

    if (intoMargin || crosses) {
      const target = (sheet + 1) * period + geo.margin;
      const height = Math.max(0, Math.round(target - top - block.collapse));
      if (height > 0) {
        breaks[i] = height;
        extra += height + block.collapse;
        top += height + block.collapse;
        bottom += height + block.collapse;
      }
    }
    lastBottom = Math.max(lastBottom, bottom);
  });

  const pages = Math.max(1, Math.floor((lastBottom - 1) / period) + 1);
  const labels = Array.from({ length: pages }, (_, k) => k * period + geo.sheet - geo.margin / 2);
  return { breaks, labels, pages };
}
