import * as THREE from 'three';

// Camera distance from the globe centre (the globe has a radius of 1).
export const MIN_ZOOM = 1.5;
export const MAX_ZOOM = 4.6;
export const HOME_ZOOM = 3.2;
export const CITY_ZOOM = 2.2; // zoom used when flying to a selected city, if further out
export const MIN_LAT = -70;
export const MAX_LAT = 80;
export const PULSE_RATE = 0.8; // ring pulses per second around the selected or hovered city
export const PULSE_SECONDS = 3 / PULSE_RATE; // three pulses, then the ring rests (and so does the loop)

export const clamp = THREE.MathUtils.clamp;

/** Signed shortest way round from longitude `a` to `b`. */
export const lonDelta = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;
