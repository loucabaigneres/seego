import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { useReducedMotion } from 'motion/react';
import { RADIUS, type Place } from '../components/globe/geometry';
import { cityAt, layoutLabels, type Rect, type ScreenPoint } from '../components/globe/labels';
import { attachPointerInput } from '../components/globe/pointerInput';
import {
  animateMarkers,
  createGlobeScene,
  disposeScene,
  FOV,
  orientGlobe,
  scaleLandDots,
} from '../components/globe/scene';
import {
  CITY_ZOOM,
  clamp,
  HOME_ZOOM,
  lonDelta,
  MAX_LAT,
  MAX_ZOOM,
  MIN_LAT,
  MIN_ZOOM,
  PULSE_RATE,
  PULSE_SECONDS,
} from '../components/globe/view';
import { DESTINATIONS, HOME_VIEW } from './destinations';

export type GlobeHandle = { zoomBy: (factor: number) => void };

type JourneyGlobeProps = {
  /** City names, in the current language (same order as DESTINATIONS). */
  labels: string[];
  /** Accessible name of the globe. */
  label: string;
  /** Index in DESTINATIONS of the city shown in the panel, or null. */
  selected: number | null;
  onSelect: (index: number) => void;
  onError?: () => void;
  ref?: Ref<GlobeHandle>;
};

/**
 * Interactive globe of every Seego destination: drag (mouse or finger) to spin it, pinch,
 * ctrl + wheel or the parent's buttons to zoom, tap a city to select it. City names are laid
 * out every frame and only drawn where they don't overlap, so zooming in reveals more of them.
 * Frames are only drawn while something moves: a still globe costs nothing.
 */
export default function JourneyGlobe({
  labels,
  label,
  selected,
  onSelect,
  onError,
  ref,
}: JourneyGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const controlsRef = useRef<{
    flyTo: (place: Place) => void;
    zoomBy: (f: number) => void;
    reset: () => void;
    invalidate: () => void;
  }>(null);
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
    controlsRef.current?.invalidate();
  }, [labels]);
  useEffect(() => {
    // Names measured before the web font arrived are too narrow.
    void document.fonts?.ready.then(() => {
      labelWidths.current = [];
      controlsRef.current?.invalidate();
    });
  }, []);
  const previousSelected = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
    if (selected !== null) controlsRef.current?.flyTo(DESTINATIONS[selected]);
    // Back to "all destinations": fly home (not on first display, to keep the arrival dive).
    else if (previousSelected.current !== null) controlsRef.current?.reset();
    previousSelected.current = selected;
    controlsRef.current?.invalidate();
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
      invalidate();
    };

    // Render on demand: the loop runs while something moves, then stops until the next change.
    let frame = 0;
    let lastFrame = 0;
    let visible = true;
    const invalidate = () => {
      if (frame || !visible || document.hidden) return;
      lastFrame = performance.now();
      frame = requestAnimationFrame(render);
    };

    // View state: the point facing the camera, the camera distance, and where they are heading.
    const view: Place = { ...HOME_VIEW };
    let flight: Place | null = null;
    let zoom = reduced ? HOME_ZOOM : MAX_ZOOM; // opens on the whole globe, then dives in
    let zoomTarget = HOME_ZOOM;
    const velocity = { lat: 0, lon: 0 }; // degrees per second, after a flick

    const setZoom = (z: number, immediate = false) => {
      zoomTarget = clamp(z, MIN_ZOOM, MAX_ZOOM);
      if (immediate) zoom = zoomTarget;
    };
    controlsRef.current = {
      flyTo: (place) => {
        flight = { ...place };
        velocity.lat = velocity.lon = 0;
        setZoom(Math.min(zoomTarget, CITY_ZOOM));
      },
      zoomBy: (f) => {
        setZoom(zoomTarget * f);
        invalidate();
      },
      reset: () => {
        flight = { ...HOME_VIEW };
        velocity.lat = velocity.lon = 0;
        setZoom(HOME_ZOOM);
      },
      invalidate,
    };

    // Screen geometry from the last frame, used for hit testing.
    const screen: ScreenPoint[] = DESTINATIONS.map(() => ({ x: 0, y: 0, shown: false }));
    const labelBoxes: (Rect | null)[] = DESTINATIONS.map(() => null);
    const labelState = DESTINATIONS.map(() => ({ opacity: '', active: '' }));
    let hovered: number | null = null;
    let activeKey = ''; // selected + hovered city, to restart the pulse when it changes
    let pulseStart = 0;

    /** Degrees of rotation for one pixel of drag, so the surface roughly follows the pointer. */
    const degreesPerPixel = () =>
      THREE.MathUtils.radToDeg(
        (2 * (zoom - RADIUS) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / (height || 1),
      );

    const rotateBy = (dLon: number, dLat: number) => {
      view.lon = ((view.lon + dLon + 540) % 360) - 180;
      view.lat = clamp(view.lat + dLat, MIN_LAT, MAX_LAT);
    };

    const pointerInput = attachPointerInput(container, {
      velocity,
      reduced,
      grab: () => {
        flight = null;
      },
      rotateBy,
      degreesPerPixel,
      getZoomTarget: () => zoomTarget,
      setZoom,
      cityAt: (x, y, touch) => cityAt(labelBoxes, screen, x, y, touch),
      getHovered: () => hovered,
      setHovered: (city) => {
        hovered = city;
      },
      onSelect: (city) => onSelectRef.current(city),
      invalidate,
    });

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
      } else {
        return;
      }
      invalidate();
    };

    container.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', invalidate);

    land.onDetail = invalidate;

    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      invalidate();
    });
    visibility.observe(container);

    // Declared after `invalidate`, which only calls it once the scene is set up (end of effect).
    const render = () => {
      frame = 0;
      if (!visible || document.hidden) return;
      const now = performance.now();
      const dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      const time = now / 1000;
      // Frame-rate independent easing towards a target.
      const ease = (rate: number) => (reduced ? 1 : 1 - Math.exp(-rate * dt));

      if (!pointerInput.isDragging()) {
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
      if (Math.abs(zoomTarget - zoom) < 2e-3) zoom = zoomTarget; // close enough: stop the loop

      orientGlobe(tilt, spin, view);
      camera.position.z = zoom;
      camera.updateMatrixWorld();

      const current = selectedRef.current;
      const isActive = (i: number) => i === current || i === hovered;
      const key = `${current}|${hovered}`;
      if (key !== activeKey) {
        activeKey = key;
        pulseStart = time;
      }
      const pulsing = !reduced && (current !== null || hovered !== null);
      const pulseTime = time - pulseStart;
      const pulse = pulsing && pulseTime < PULSE_SECONDS ? (pulseTime * PULSE_RATE) % 1 : 0;
      // Markers keep their size on screen at any zoom; so do the continents once zoomed in.
      const screenScale = (zoom - RADIUS) / (HOME_ZOOM - RADIUS);
      animateMarkers(markers, pulse, screenScale, isActive);
      scaleLandDots(land, screenScale);

      layoutLabels({
        markers,
        camera,
        width,
        height,
        elements: labelRefs.current,
        widths: labelWidths.current,
        isActive,
        screen,
        boxes: labelBoxes,
        states: labelState,
      });

      renderer.render(scene, camera);
      // Fade in once the first frame exists, instead of popping in when three.js arrives.
      container.style.opacity = '1';

      const moving =
        flight !== null ||
        velocity.lat !== 0 ||
        velocity.lon !== 0 ||
        zoom !== zoomTarget ||
        (pulsing && pulseTime < PULSE_SECONDS);
      if (moving) frame = requestAnimationFrame(render);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();
    invalidate();

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', invalidate);
      controlsRef.current = null;
      resizeObserver.disconnect();
      visibility.disconnect();
      pointerInput.detach();
      container.removeEventListener('keydown', onKeyDown);
      disposeScene(scene, land);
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
      role="group"
      aria-label={label}
      className="absolute inset-0 cursor-grab touch-pan-y select-none overflow-hidden opacity-0 outline-none transition-opacity duration-700 focus-visible:ring-2 focus-visible:ring-ink/40"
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
