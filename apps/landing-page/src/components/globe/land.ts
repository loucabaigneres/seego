import * as THREE from 'three';
import { geoEquirectangular, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import countries50m from 'world-atlas/countries-50m.json';
import { INK, RADIUS, toVector } from './geometry';

/** Dot layers: coarse for the whole globe, fine once zoomed in (sizes in world units). */
export const COARSE_DOTS = { count: 14000, size: 0.024 };
export const FINE_DOTS = { count: 200000, size: 0.0055 };

// 1:50m Natural Earth: sharp enough coasts (and the small islands) for the closest zoom.
const topology = countries50m as unknown as Parameters<typeof feature>[0];
const land = feature(topology, topology.objects.land);
const borders = mesh(
  topology,
  topology.objects.countries as Parameters<typeof mesh>[1],
  (a, b) => a !== b,
);

/** Draws `shape` on a 2D canvas in equirectangular projection (the sphere's UV layout). */
function drawShape(ctx: CanvasRenderingContext2D, shape: GeoPermissibleObjects) {
  const { width, height } = ctx.canvas;
  const projection = geoEquirectangular()
    .translate([width / 2, height / 2])
    .scale(width / (2 * Math.PI));
  ctx.beginPath();
  geoPath(projection, ctx)(shape);
}

/** Rasterises the land polygons once so we can ask "is this lat/lon on land?". */
function buildLandMask(width = 2048, height = 1024) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return () => false;
  drawShape(ctx, land);
  ctx.fill();

  const alpha = ctx.getImageData(0, 0, width, height).data;
  return (lat: number, lon: number) => {
    const x = Math.min(width - 1, Math.floor(((lon + 180) / 360) * width));
    const y = Math.min(height - 1, Math.floor(((90 - lat) / 180) * height));
    return alpha[(y * width + x) * 4 + 3] > 128;
  };
}

/** Map painted on the sphere under the dots: the land, tinted. Coasts are lines (see below). */
export function buildLandTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  // Only tints the land (the coasts are lines), so a modest size is enough: ~11 MB of GPU memory.
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  if (!ctx) return texture;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawShape(ctx, land);
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = INK;
  ctx.fill();

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

type Geo = {
  type: string;
  coordinates?: unknown;
  geometry?: Geo;
  geometries?: Geo[];
  features?: Geo[];
};

/** Every line of a GeoJSON object (polygon rings included), as [lon, lat] point lists. */
function linesOf(geo: Geo): number[][][] {
  switch (geo.type) {
    case 'FeatureCollection':
      return (geo.features ?? []).flatMap(linesOf);
    case 'Feature':
      return geo.geometry ? linesOf(geo.geometry) : [];
    case 'GeometryCollection':
      return (geo.geometries ?? []).flatMap(linesOf);
    case 'LineString':
      return [geo.coordinates as number[][]];
    case 'MultiLineString':
    case 'Polygon':
      return geo.coordinates as number[][][];
    case 'MultiPolygon':
      return (geo.coordinates as number[][][][]).flat();
    default:
      return [];
  }
}

/** Lines drawn just above the surface: crisp at any zoom, unlike a texture. */
function buildLines(geo: Geo, opacity: number) {
  const positions: number[] = [];
  linesOf(geo).forEach((line) => {
    for (let i = 1; i < line.length; i++) {
      const a = toVector(line[i - 1][1], line[i - 1][0], RADIUS * 1.001);
      const b = toVector(line[i][1], line[i][0], RADIUS * 1.001);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity, depthWrite: false }),
  );
}

/** Coastlines and country borders. */
export function buildLandOutlines() {
  const group = new THREE.Group();
  group.add(buildLines(land as Geo, 0.45), buildLines(borders as Geo, 0.18));
  return group;
}

let isLand: ((lat: number, lon: number) => boolean) | null = null;

/** Dotted continents: evenly spaced points on the sphere, kept only where there is land. */
export function buildLandDots({ count, size }: { count: number; size: number }) {
  isLand ??= buildLandMask();
  const positions: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  // Fibonacci sphere: evenly spaced points, kept only where there is land.
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const lat = THREE.MathUtils.radToDeg(Math.asin(y));
    const lon = (THREE.MathUtils.radToDeg(golden * i) % 360) - 180;
    if (!isLand(lat, lon)) continue;
    const v = toVector(lat, lon, RADIUS * 1.002);
    positions.push(v.x, v.y, v.z);
  }

  const dotTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(16, 16, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(c);
  })();

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    // Ink continents stay readable on the white sphere against the cream page.
    color: INK,
    size,
    map: dotTexture,
    transparent: true,
    alphaTest: 0.01, // low, so the layers can fade in and out
    depthWrite: false,
  });
  return new THREE.Points(geometry, material);
}
