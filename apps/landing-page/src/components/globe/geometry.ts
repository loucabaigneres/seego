import { colors } from '@seego/ui';
import * as THREE from 'three';

/** A point on the globe. */
export type Place = { lat: number; lon: number };

// Brand tokens (WebGL can't read CSS variables).
export const ACCENT: string = colors.cta;
export const INK: string = colors.ink.DEFAULT;

export const RADIUS = 1;

export function toVector(lat: number, lon: number, radius = RADIUS) {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

export function buildAtmosphere() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS * 1.12, 64, 64),
    new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(ACCENT) } },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.6 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 4.0);
          gl_FragColor = vec4(color, clamp(intensity * 0.35, 0.0, 0.35));
        }`,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    }),
  );
}

export function buildMarker(place: Place) {
  const group = new THREE.Group();
  const position = toVector(place.lat, place.lon, RADIUS * 1.004);
  group.position.copy(position);
  group.lookAt(position.clone().multiplyScalar(2));

  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.009, 20),
    new THREE.MeshBasicMaterial({ color: ACCENT }),
  );
  // Pulses around the selected (or hovered) city only.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.013, 0.017, 32),
    new THREE.MeshBasicMaterial({ color: INK, transparent: true, side: THREE.DoubleSide }),
  );
  ring.visible = false;
  group.add(dot, ring);
  return { group, dot, ring };
}

export type Marker = ReturnType<typeof buildMarker>;
