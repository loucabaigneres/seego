import * as THREE from 'three';
import { colors } from '@seego/ui';
import {
  ACCENT,
  buildAtmosphere,
  buildMarker,
  INK,
  RADIUS,
  type Marker,
  type Place,
} from './geometry';
import { buildLandDots, buildLandOutlines, buildLandTexture, COARSE_DOTS, FINE_DOTS } from './land';

export const FOV = 35;

/**
 * Builds the whole globe with a marker per place. `tilt` handles pitch, `spin` (inside it) yaw.
 * `anisotropy` sharpens the land map seen at a grazing angle (the renderer's maximum).
 */
export function createGlobeScene(places: Place[], anisotropy = 1) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, 4.2);

  scene.add(new THREE.HemisphereLight('#ffffff', colors.surface, 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.2);
  sun.position.set(-3, 2, 4);
  scene.add(sun);

  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  tilt.add(spin);
  scene.add(tilt, buildAtmosphere());

  // The fine layer (~58k dots) is only built the first time the globe is zoomed in.
  const land = {
    coarse: buildLandDots(COARSE_DOTS),
    fine: null as THREE.Points | null,
    parent: spin,
  };
  spin.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 128, 128),
      new THREE.MeshPhongMaterial({
        color: '#ffffff',
        map: buildLandTexture(anisotropy),
        shininess: 8,
      }),
    ),
    buildLandOutlines(),
    land.coarse,
  );

  const markers = places.map((p) => buildMarker(p));
  markers.forEach(({ group }) => spin.add(group));

  return { scene, camera, tilt, spin, land, markers };
}

/** Turns the globe so `view` faces the camera, dead centre. */
export function orientGlobe(tilt: THREE.Object3D, spin: THREE.Object3D, view: Place) {
  spin.rotation.y = THREE.MathUtils.degToRad(-90 - view.lon);
  tilt.rotation.x = THREE.MathUtils.degToRad(view.lat);
}

type LandDots = ReturnType<typeof createGlobeScene>['land'];
const smoothstep = THREE.MathUtils.smoothstep;

/**
 * `scale` is the zoom relative to the default view (1, smaller when closer). Zooming in, the
 * coarse dots keep their size on screen and hand over to the fine layer, which draws the coasts.
 */
export function scaleLandDots(land: LandDots, scale: number) {
  const detail = 1 - smoothstep(scale, 0.45, 0.8);
  const coarseMaterial = land.coarse.material as THREE.PointsMaterial;
  coarseMaterial.size = COARSE_DOTS.size * Math.min(1, scale);
  coarseMaterial.opacity = 1 - detail;
  land.coarse.visible = detail < 1;
  if (detail > 0 && !land.fine) {
    land.fine = buildLandDots(FINE_DOTS);
    land.parent.add(land.fine);
  }
  if (!land.fine) return;
  (land.fine.material as THREE.PointsMaterial).opacity = detail;
  land.fine.visible = detail > 0;
}

const ink = new THREE.Color(INK);
const accent = new THREE.Color(ACCENT);

/**
 * `scale` keeps the markers the same size on screen whatever the zoom.
 * Markers for which `isActive` is true (selected, hovered) turn ink and show a ring, whose
 * `pulse` (0..1) grows and fades it.
 */
export function animateMarkers(
  markers: Marker[],
  pulse: number,
  scale: number,
  isActive: (index: number) => boolean,
) {
  markers.forEach(({ group, dot, ring }, i) => {
    const active = isActive(i);
    group.scale.setScalar(scale * (active ? 1.4 : 1));
    (dot.material as THREE.MeshBasicMaterial).color.copy(active ? ink : accent);
    ring.visible = active;
    if (!active) return;
    ring.scale.setScalar(1 + pulse * 1.6);
    (ring.material as THREE.MeshBasicMaterial).opacity = 1 - pulse;
  });
}

const worldPos = new THREE.Vector3();
const toCamera = new THREE.Vector3();

/** Screen position of a marker and how much it faces the camera (0 on the far side, 1 facing). */
export function projectMarker(marker: Marker, camera: THREE.Camera, width: number, height: number) {
  marker.group.getWorldPosition(worldPos);
  toCamera.copy(camera.position).sub(worldPos).normalize();
  // The globe is centred on the origin, so the marker's normal is its normalised position.
  const facing = toCamera.dot(worldPos) / worldPos.length();
  worldPos.project(camera);
  return {
    x: (worldPos.x * 0.5 + 0.5) * width,
    y: (-worldPos.y * 0.5 + 0.5) * height,
    opacity: THREE.MathUtils.clamp((facing - 0.15) * 4, 0, 1),
  };
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.LineSegments
    ) {
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((m: THREE.Material & { map?: THREE.Texture | null }) => {
        m.map?.dispose();
        m.dispose();
      });
    }
  });
}
