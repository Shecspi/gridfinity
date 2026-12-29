/**
 * Boxie-style connector clip and matching edge sockets.
 *
 * A piece has one socket per cell on every edge. Two adjacent pieces present a
 * mirrored pair of sockets across the seam; a clip presses in from the top and
 * bridges both sockets. The socket profile lives in the plate wall / foot
 * clearance area so it never collides with a bin standing in the cell.
 *
 * Profiles are given as [u, z] points (u grows into the plate from its outer
 * edge, z is height above the plate bottom).
 */
export type ProfilePoint = readonly [number, number];

/** Socket void cut into a piece edge (one per cell along the edge). */
export const SOCKET_PROFILE: readonly ProfilePoint[] = [
  [0, 5.0],
  [0, 2.31],
  [1.0, 2.31],
  [1.0, 0.81],
  [2.4, 0.81],
  [2.15, 1.06],
  [2.15, 2.86],
  [0.01, 5.0],
];

/** Length of the socket along the plate edge. */
export const SOCKET_LENGTH_MM = 10;

/**
 * Clip cross-section in print orientation: x across the seam (symmetric),
 * z is height from the print bed. Extruded along the seam.
 */
export const CLIP_PROFILE: readonly ProfilePoint[] = [
  [-2.4, 0],
  [-1.1, 0],
  [-1.1, 1.6],
  [1.1, 1.6],
  [1.1, 0],
  [2.4, 0],
  [2.15, 0.25],
  [2.15, 2.05],
  [0.01, 4.19],
  [-0.01, 4.19],
  [-2.15, 2.05],
  [-2.15, 0.25],
];

/** Clip length along the seam (socket length is 10 mm → 0.1 mm clearance per end). */
export const CLIP_LENGTH_MM = 9.8;

/** Clip height when it sits in the socket (socket bottom is at z = 0.81 mm). */
export const CLIP_SEAT_Z_MM = 0.81;
