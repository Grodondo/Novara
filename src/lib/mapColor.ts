/** Colour helpers shared by the map maker's drawing code. */

const channels = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Blends two #rrggbb colours: 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const part = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${part(ar, br)}${part(ag, bg)}${part(ab, bb)}`;
}

/** A #rrggbb colour with an opacity, as a CSS colour. */
export function alpha(c: string, a: number): string {
  const [r, g, b] = channels(c);
  return `rgba(${r},${g},${b},${a})`;
}
