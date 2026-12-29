import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';

export const SLAB_EPS = 0.002;
export const ROUND_SEGMENTS = 64;

export interface LoftLevel {
  z: number;
  /** Radial offset from the core rectangle (effective corner radius). */
  x: number;
}

export function roundedSection(
  wasm: ManifoldToplevel,
  width: number,
  depth: number,
  radius: number,
): CrossSection {
  const core = wasm.CrossSection.square([width - 2 * radius, depth - 2 * radius], true);
  const rounded = core.offset(radius, 'Round', 2, { segments: ROUND_SEGMENTS });
  core.delete();
  return rounded;
}

/** Extruded rounded rectangle prism from z = z0 to z0 + height. */
export function prism(
  wasm: ManifoldToplevel,
  width: number,
  depth: number,
  radius: number,
  z0: number,
  height: number,
): Manifold {
  const section = roundedSection(wasm, width, depth, radius);
  const extruded = section.extrude(height);
  section.delete();
  const moved = extruded.translate(0, 0, z0);
  extruded.delete();
  return moved;
}

/** Thin filled rounded rectangle slab centered on z. */
export function slab(
  wasm: ManifoldToplevel,
  cx: number,
  cy: number,
  width: number,
  depth: number,
  radius: number,
  z: number,
): Manifold {
  const base = prism(wasm, width, depth, radius, z - SLAB_EPS / 2, SLAB_EPS);
  if (cx === 0 && cy === 0) return base;
  const moved = base.translate(cx, cy, 0);
  base.delete();
  return moved;
}

export function hullTwo(wasm: ManifoldToplevel, a: Manifold, b: Manifold): Manifold {
  const hull = wasm.Manifold.hull([a, b]);
  a.delete();
  b.delete();
  return hull;
}

export function unionAll(wasm: ManifoldToplevel, pieces: Manifold[]): Manifold {
  if (pieces.length === 0) throw new Error('Нет тел для объединения');
  if (pieces.length === 1) return pieces[0];
  const union = wasm.Manifold.union(pieces);
  for (const piece of pieces) piece.delete();
  return union;
}

export function subtract(a: Manifold, b: Manifold): Manifold {
  const result = a.subtract(b);
  a.delete();
  b.delete();
  return result;
}

/**
 * Loft a rounded-rectangle family along Z. At every level the contour is the
 * core rectangle offset by x (dimensions core + 2x, corner radius x). Convex
 * hulls between consecutive slabs reproduce the ruled sweep of the profile
 * exactly between levels.
 */
export function loftRounded(
  wasm: ManifoldToplevel,
  levels: readonly LoftLevel[],
  cx: number,
  cy: number,
  coreW: number,
  coreD: number,
): Manifold {
  const pieces: Manifold[] = [];
  for (let i = 0; i < levels.length - 1; i += 1) {
    const a = levels[i];
    const b = levels[i + 1];
    if (b.z - a.z < 1e-9) continue;
    const slabA = slab(wasm, cx, cy, coreW + 2 * a.x, coreD + 2 * a.x, a.x, a.z);
    const slabB = slab(wasm, cx, cy, coreW + 2 * b.x, coreD + 2 * b.x, b.x, b.z);
    pieces.push(hullTwo(wasm, slabA, slabB));
  }
  return unionAll(wasm, pieces);
}
