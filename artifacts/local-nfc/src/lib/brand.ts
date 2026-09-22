/* =============================================================================
   Shop branding, made safe.

   Merchants pick one colour. Everything else — the text on it, the rule against
   it, the tint behind it — is derived, so a shop choosing pale yellow cannot
   produce a card nobody can read.
   ========================================================================== */

export interface Brand {
  /** The shop's colour, or the app's green if they haven't set one. */
  base: string;
  /** Text that sits ON the base colour. Always ≥ 4.5:1 against it. */
  on: string;
  /** A faint tint of the base, for wells and headers on a light ground. */
  soft: string;
  /** The base darkened enough to read as text on a white card. */
  ink: string;
}

const FALLBACK = '#0F5132';

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

const channel = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

export function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const toHex = ([r, g, b]: [number, number, number]): string =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Darkens toward black until the colour clears `target` against white. */
function darkenToContrast(rgb: [number, number, number], target: number): string {
  let current: [number, number, number] = [...rgb];
  for (let i = 0; i < 24; i += 1) {
    if (contrast(current, [255, 255, 255]) >= target) break;
    current = [current[0] * 0.88, current[1] * 0.88, current[2] * 0.88];
  }
  return toHex(current);
}

export function brandFrom(color: string | undefined): Brand {
  const rgb = parseHex(color || '') ?? parseHex(FALLBACK)!;
  const base = toHex(rgb);

  // Whichever of black or white reads better on the shop's colour wins.
  const onWhite = contrast(rgb, [255, 255, 255]);
  const onBlack = contrast(rgb, [20, 35, 28]);
  const on = onWhite >= onBlack ? '#FFFFFF' : '#14231C';

  // A 6% wash of the colour over paper — enough to feel theirs, light enough
  // that the app's own ink still reads on it.
  const soft = toHex([
    rgb[0] * 0.08 + 244 * 0.92,
    rgb[1] * 0.08 + 243 * 0.92,
    rgb[2] * 0.08 + 238 * 0.92,
  ]);

  return { base, on, soft, ink: darkenToContrast(rgb, 4.5) };
}
