import type * as THREE from 'three';
import { projectMarker } from './scene';

const LABEL_GAP = 4; // px kept between two names

export type Rect = { x: number; y: number; w: number; h: number };
export type ScreenPoint = { x: number; y: number; shown: boolean };

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w + LABEL_GAP &&
  b.x < a.x + a.w + LABEL_GAP &&
  a.y < b.y + b.h + LABEL_GAP &&
  b.y < a.y + a.h + LABEL_GAP;

/** Index of the city under a point (its name or its dot), or null. */
export function cityAt(
  boxes: (Rect | null)[],
  screen: ScreenPoint[],
  x: number,
  y: number,
  touch: boolean,
) {
  const hit = boxes.findIndex((b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (hit !== -1) return hit;
  let best: number | null = null;
  let bestDistance = touch ? 26 : 16;
  screen.forEach((s, i) => {
    if (!s.shown) return;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best;
}

type LayoutInput = {
  markers: Parameters<typeof projectMarker>[0][];
  camera: THREE.Camera;
  width: number;
  height: number;
  elements: (HTMLSpanElement | null)[];
  widths: number[];
  isActive: (index: number) => boolean;
  /** Written to: where each dot and name landed this frame (used for hit testing). */
  screen: ScreenPoint[];
  boxes: (Rect | null)[];
  /** Last opacity / active flag written to each element, to skip redundant DOM writes. */
  states: { opacity: string; active: string }[];
};

/**
 * Lays out the names: selected and hovered first, then in catalogue order, skipping any that
 * would overlap one already placed, sit on the far side or leave the frame.
 */
export function layoutLabels(input: LayoutInput) {
  const { markers, camera, width, height, elements, widths, isActive, screen, boxes, states } =
    input;
  const order = markers
    .map((_, i) => i)
    .sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || a - b);
  const placed: Rect[] = [];
  order.forEach((i) => {
    const { x, y, opacity } = projectMarker(markers[i], camera, width, height);
    screen[i] = { x, y, shown: opacity > 0.5 };
    boxes[i] = null;
    const el = elements[i];
    if (!el) return;
    widths[i] ||= el.offsetWidth;
    const box = { x: x + 9, y: y - 10, w: widths[i], h: 20 };
    const fits =
      opacity > 0.5 &&
      box.x > 0 &&
      box.x + box.w < width &&
      box.y > 0 &&
      box.y + box.h < height &&
      !placed.some((p) => overlaps(p, box));
    if (fits) {
      placed.push(box);
      boxes[i] = box;
      el.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`;
    }
    const state = states[i];
    const nextOpacity = fits ? String(Math.min(1, opacity)) : '0';
    if (state.opacity !== nextOpacity) el.style.opacity = state.opacity = nextOpacity;
    const nextActive = String(isActive(i));
    if (state.active !== nextActive) el.dataset.active = state.active = nextActive;
  });
}
