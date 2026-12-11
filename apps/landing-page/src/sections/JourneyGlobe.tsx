import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { useReducedMotion } from 'motion/react';
import { RADIUS, type Place } from '../components/globe/geometry';
import {
  animateMarkers,
  createGlobeScene,
  disposeScene,
  FOV,
  orientGlobe,
  projectMarker,
  scaleLandDots,
} from '../components/globe/scene';
import { DESTINATIONS, HOME_VIEW } from './destinations';

export type GlobeHandle = { zoomBy: (factor: number) => void };

type JourneyGlobeProps = {
  /** City names, in the current language (same order as DESTINATIONS). */
  labels: string[];
  /** Index in DESTINATIONS of the city shown in the panel, or null. */
  selected: number | null;
  onSelect: (index: number) => void;
  onError?: () => void;
  ref?: Ref<GlobeHandle>;
};

// Camera distance from the globe centre (the globe has a radius of 1).
const MIN_ZOOM = 1.5;
const MAX_ZOOM = 4.6;
const HOME_ZOOM = 3.2;
const CITY_ZOOM = 2.2; // zoom used when flying to a selected city, if further out
const MIN_LAT = -70;
const MAX_LAT = 80;
const TAP_SLOP = 6; // px a pointer may move and still count as a tap
const LABEL_GAP = 4; // px kept between two names

const clamp = THREE.MathUtils.clamp;
/** Signed shortest way round from longitude `a` to `b`. */
const lonDelta = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

type Rect = { x: number; y: number; w: number; h: number };
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w + LABEL_GAP &&
  b.x < a.x + a.w + LABEL_GAP &&
  a.y < b.y + b.h + LABEL_GAP &&
  b.y < a.y + a.h + LABEL_GAP;

/**
 * Interactive globe of every Seego destination: drag (mouse or finger) to spin it, pinch,
 * ctrl + wheel or the parent's buttons to zoom, tap a city to select it. City names are laid
 * out every frame and only drawn where they don't overlap, so zooming in reveals more of them.
 */
export default function JourneyGlobe({
  labels,
  selected,
  onSelect,
  onError,
  ref,
}: JourneyGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const controlsRef = useRef<{ flyTo: (place: Place) => void; zoomBy: (f: number) => void }>(
    null,
  );
  const reduced = useReducedMotion() ?? false;

  // Read by the render loop, so props update the scene without rebuilding it.
  const selectedRef = useRef(selected);
  const onSelectRef = useRef(onSelect);
  const labelWidths = useRef<number[]>([]);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    labelWidths.current = []; // new language, new widths
  }, [labels]);
  useEffect(() => {
    // Names measured before the web font arrived are too narrow.
    void document.fonts?.ready.then(() => {
      labelWidths.current = [];
    });
  }, []);
  useEffect(() => {
    selectedRef.current = selected;
    if (selected !== null) controlsRef.current?.flyTo(DESTINATIONS[selected]);
  }, [selected]);

  useImperativeHandle(ref, () => ({ zoomBy: (f) => controlsRef.current?.zoomBy(f) }), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      onError?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.prepend(renderer.domElement);

    const { scene, camera, tilt, spin, land, markers } = createGlobeScene(
      DESTINATIONS,
      renderer.capabilities.getMaxAnisotropy(),
    );

    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    // View state: the point facing the camera, the camera distance, and where they are heading.
    const view: Place = { ...HOME_VIEW };
    let flight: Place | null = null;
    let zoom = reduced ? HOME_ZOOM : MAX_ZOOM; // opens on the whole globe, then dives in
    let zoomTarget = HOME_ZOOM;
    const velocity = { lat: 0, lon: 0 }; // degrees per second, after a flick

    const setZoom = (z: number) => {
      zoomTarget = clamp(z, MIN_ZOOM, MAX_ZOOM);
    };
    controlsRef.current = {
      flyTo: (place) => {
        flight = { ...place };
        velocity.lat = velocity.lon = 0;
        setZoom(Math.min(zoomTarget, CITY_ZOOM));
      },
      zoomBy: (f) => setZoom(zoomTarget * f),
    };

    // Screen geometry from the last frame, used for hit testing.
    const screen = DESTINATIONS.map(() => ({ x: 0, y: 0, shown: false }));
    const labelBoxes: (Rect | null)[] = DESTINATIONS.map(() => null);
    const labelState = DESTINATIONS.map(() => ({ opacity: '', active: '' }));
    let hovered: number | null = null;

    /** Index of the city under a point (its name or its dot), or null. */
    const cityAt = (x: number, y: number, touch: boolean) => {
      const hit = labelBoxes.findIndex(
        (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
      );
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
    };

    /** Degrees of rotation for one pixel of drag, so the surface roughly follows the pointer. */
    const degreesPerPixel = () =>
      THREE.MathUtils.radToDeg(
        (2 * (zoom - RADIUS) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / (height || 1),
      );

    const rotateBy = (dLon: number, dLat: number) => {
      view.lon = ((view.lon + dLon + 540) % 360) - 180;
      view.lat = clamp(view.lat + dLat, MIN_LAT, MAX_LAT);
    };

    // ── Pointer input: one pointer drags, two pinch ──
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
      flight = null;
      velocity.lat = velocity.lon = 0;
      if (pointers.size === 1) travelled = 0;
      if (pointers.size === 2) pinch = { distance: pinchDistance(), zoom: zoomTarget };
      container.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const point = local(e);
      const previous = pointers.get(e.pointerId);
      if (!previous) {
        // Plain hover (mouse): highlight the city under the cursor.
        if (e.pointerType !== 'mouse') return;
        hovered = cityAt(point.x, point.y, false);
        container.style.cursor = hovered === null ? 'grab' : 'pointer';
        return;
      }
      pointers.set(e.pointerId, point);

      if (pinch && pointers.size >= 2) {
        travelled = Infinity; // a pinch never ends in a tap
        setZoom((pinch.zoom * pinch.distance) / Math.max(1, pinchDistance()));
        if (reduced) zoom = zoomTarget;
        return;
      }

      const dx = point.x - previous.x;
      const dy = point.y - previous.y;
      travelled += Math.hypot(dx, dy);
      if (travelled < TAP_SLOP) return;
      const k = degreesPerPixel();
      rotateBy(-dx * k, dy * k);
      const now = performance.now();
      const dt = Math.max(1, now - lastMove) / 1000;
      lastMove = now;
      // Smoothed so the flick speed doesn't hang on the very last event.
      velocity.lon = velocity.lon * 0.6 + ((-dx * k) / dt) * 0.4;
      velocity.lat = velocity.lat * 0.6 + ((dy * k) / dt) * 0.4;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const point = local(e);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size > 0) return; // still dragging with the other finger
      container.style.cursor = 'grab';

      if (e.type === 'pointerup' && travelled < TAP_SLOP) {
        const city = cityAt(point.x, point.y, e.pointerType !== 'mouse');
        if (city !== null) onSelectRef.current(city);
      }
      // No flick if the pointer stood still before letting go, or with reduced motion.
      if (reduced || performance.now() - lastMove > 80) velocity.lat = velocity.lon = 0;
    };

    const onPointerLeave = () => {
      if (pointers.size === 0) hovered = null;
    };

    // Ctrl + wheel is what trackpads send for a pinch: zoom the globe, not the page.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(zoomTarget * Math.exp(e.deltaY * 0.01));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const step = 8;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
      };
      if (moves[e.key]) {
        e.preventDefault();
        const [dLon, dLat] = moves[e.key];
        flight = { lon: view.lon + dLon, lat: clamp(view.lat + dLat, MIN_LAT, MAX_LAT) };
      } else if (e.key === '+' || e.key === '=') {
        setZoom(zoomTarget / 1.4);
      } else if (e.key === '-') {
        setZoom(zoomTarget * 1.4);
      }
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('pointerleave', onPointerLeave);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('keydown', onKeyDown);

    let visible = true;
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    visibility.observe(container);

    const clock = new THREE.Clock();
    let frame = 0;

    const render = () => {
      frame = requestAnimationFrame(render);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!visible || document.hidden) return;
      const time = clock.elapsedTime;
      // Frame-rate independent easing towards a target.
      const ease = (rate: number) => (reduced ? 1 : 1 - Math.exp(-rate * dt));

      if (pointers.size === 0) {
        if (flight) {
          const t = ease(5);
          const dLon = lonDelta(view.lon, flight.lon);
          const dLat = flight.lat - view.lat;
          rotateBy(dLon * t, dLat * t);
          if (Math.abs(dLon) < 0.01 && Math.abs(dLat) < 0.01) flight = null;
        } else if (velocity.lat || velocity.lon) {
          rotateBy(velocity.lon * dt, velocity.lat * dt);
          const decay = Math.exp(-3.5 * dt);
          velocity.lon *= decay;
          velocity.lat *= decay;
          if (Math.hypot(velocity.lon, velocity.lat) < 0.5) velocity.lat = velocity.lon = 0;
        }
      }
      zoom += (zoomTarget - zoom) * ease(4);

      orientGlobe(tilt, spin, view);
      camera.position.z = zoom;
      camera.updateMatrixWorld();

      const current = selectedRef.current;
      const isActive = (i: number) => i === current || i === hovered;
      // Markers keep their size on screen at any zoom; so do the continents once zoomed in.
      const screenScale = (zoom - RADIUS) / (HOME_ZOOM - RADIUS);
      animateMarkers(markers, time, reduced, screenScale, isActive);
      scaleLandDots(land, screenScale);

      // Lay out the names: selected and hovered first, then in catalogue order, skipping any
      // that would overlap one already placed, sit on the far side or leave the frame.
      const order = DESTINATIONS.map((_, i) => i).sort(
        (a, b) => Number(isActive(b)) - Number(isActive(a)) || a - b,
      );
      const placed: Rect[] = [];
      order.forEach((i) => {
        const { x, y, opacity } = projectMarker(markers[i], camera, width, height);
        screen[i] = { x, y, shown: opacity > 0.5 };
        labelBoxes[i] = null;
        const el = labelRefs.current[i];
        if (!el) return;
        labelWidths.current[i] ||= el.offsetWidth;
        const box = { x: x + 9, y: y - 10, w: labelWidths.current[i], h: 20 };
        const fits =
          opacity > 0.5 &&
          box.x > 0 &&
          box.x + box.w < width &&
          box.y > 0 &&
          box.y + box.h < height &&
          !placed.some((p) => overlaps(p, box));
        if (fits) {
          placed.push(box);
          labelBoxes[i] = box;
          el.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`;
        }
        const state = labelState[i];
        const nextOpacity = fits ? String(Math.min(1, opacity)) : '0';
        if (state.opacity !== nextOpacity) el.style.opacity = state.opacity = nextOpacity;
        const nextActive = String(isActive(i));
        if (state.active !== nextActive) el.dataset.active = state.active = nextActive;
      });

      renderer.render(scene, camera);
      // Fade in once the first frame exists, instead of popping in when three.js arrives.
      container.style.opacity = '1';
    };
    render();

    return () => {
      cancelAnimationFrame(frame);
      controlsRef.current = null;
      resizeObserver.disconnect();
      visibility.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('keydown', onKeyDown);
      disposeScene(scene);
      renderer.dispose();
      renderer.domElement.remove();
    };
    // onError only matters at setup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      className="absolute inset-0 cursor-grab touch-none select-none overflow-hidden opacity-0 outline-none transition-opacity duration-700 focus-visible:ring-2 focus-visible:ring-ink/40"
    >
      {DESTINATIONS.map((d, i) => (
        <span
          key={d.id}
          ref={(el) => {
            labelRefs.current[i] = el;
          }}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 flex h-5 items-center whitespace-nowrap rounded-md bg-background/80 px-1.5 text-[0.6rem] font-bold uppercase tracking-[0.18em] text-ink opacity-0 transition-[opacity,background-color,color] duration-200 data-[active=true]:bg-ink data-[active=true]:text-ink-inverse"
        >
          {labels[i]}
        </span>
      ))}
    </div>
  );
}
