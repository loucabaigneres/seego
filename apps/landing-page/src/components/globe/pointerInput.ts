const TAP_SLOP = 6; // px a pointer may move and still count as a tap

type PointerHooks = {
  /** Degrees per second after a flick; written here, read by the render loop. */
  velocity: { lat: number; lon: number };
  reduced: boolean;
  /** Called when a finger or the mouse grabs the globe: stops any flight. */
  grab: () => void;
  rotateBy: (dLon: number, dLat: number) => void;
  degreesPerPixel: () => number;
  getZoomTarget: () => number;
  setZoom: (zoom: number, immediate?: boolean) => void;
  cityAt: (x: number, y: number, touch: boolean) => number | null;
  getHovered: () => number | null;
  setHovered: (city: number | null) => void;
  onSelect: (city: number) => void;
  invalidate: () => void;
};

/**
 * Drag (one pointer) spins the globe with a flick, two pointers pinch to zoom, a tap selects a
 * city, a hovering mouse highlights one, and ctrl + wheel (what trackpads send for a pinch)
 * zooms. Returns whether a drag is in progress, and the cleanup.
 */
export function attachPointerInput(container: HTMLElement, hooks: PointerHooks) {
  const { velocity, reduced, invalidate } = hooks;
  const pointers = new Map<number, { x: number; y: number }>();
  let travelled = 0; // px moved since the gesture started (tells a tap from a drag)
  let pinch: { distance: number; zoom: number } | null = null;
  let lastMove = 0;

  const local = (e: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const pinchDistance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    container.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    hooks.grab();
    velocity.lat = velocity.lon = 0;
    if (pointers.size === 1) travelled = 0;
    if (pointers.size === 2) pinch = { distance: pinchDistance(), zoom: hooks.getZoomTarget() };
    container.style.cursor = 'grabbing';
    invalidate();
  };

  const onPointerMove = (e: PointerEvent) => {
    const point = local(e);
    const previous = pointers.get(e.pointerId);
    if (!previous) {
      // Plain hover (mouse): highlight the city under the cursor.
      if (e.pointerType !== 'mouse') return;
      const next = hooks.cityAt(point.x, point.y, false);
      container.style.cursor = next === null ? 'grab' : 'pointer';
      if (next !== hooks.getHovered()) {
        hooks.setHovered(next);
        invalidate();
      }
      return;
    }
    pointers.set(e.pointerId, point);

    if (pinch && pointers.size >= 2) {
      travelled = Infinity; // a pinch never ends in a tap
      hooks.setZoom((pinch.zoom * pinch.distance) / Math.max(1, pinchDistance()), reduced);
      invalidate();
      return;
    }

    const dx = point.x - previous.x;
    const dy = point.y - previous.y;
    travelled += Math.hypot(dx, dy);
    if (travelled < TAP_SLOP) return;
    const k = hooks.degreesPerPixel();
    hooks.rotateBy(-dx * k, dy * k);
    const now = performance.now();
    const dt = Math.max(1, now - lastMove) / 1000;
    lastMove = now;
    // Smoothed so the flick speed doesn't hang on the very last event.
    velocity.lon = velocity.lon * 0.6 + ((-dx * k) / dt) * 0.4;
    velocity.lat = velocity.lat * 0.6 + ((dy * k) / dt) * 0.4;
    invalidate();
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    const point = local(e);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size > 0) return; // still dragging with the other finger
    container.style.cursor = 'grab';

    if (e.type === 'pointerup' && travelled < TAP_SLOP) {
      const city = hooks.cityAt(point.x, point.y, e.pointerType !== 'mouse');
      if (city !== null) hooks.onSelect(city);
    }
    // No flick if the pointer stood still before letting go, or with reduced motion.
    if (reduced || performance.now() - lastMove > 80) velocity.lat = velocity.lon = 0;
    invalidate();
  };

  const onPointerLeave = () => {
    if (pointers.size > 0 || hooks.getHovered() === null) return;
    hooks.setHovered(null);
    invalidate();
  };

  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    hooks.setZoom(hooks.getZoomTarget() * Math.exp(e.deltaY * 0.01));
    invalidate();
  };

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
  container.addEventListener('pointerleave', onPointerLeave);
  container.addEventListener('wheel', onWheel, { passive: false });

  return {
    /** True while a finger or the mouse button is down on the globe. */
    isDragging: () => pointers.size > 0,
    detach: () => {
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('wheel', onWheel);
    },
  };
}
