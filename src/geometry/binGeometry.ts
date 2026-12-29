import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import {
  BASE_BOTTOM_RADIUS_MM,
  BASE_HEIGHT_MM,
  BASE_PROFILE_HEIGHT_MM,
  BASE_TOP_MM,
  FOOTPRINT_GAP_MM,
  GRID_MM,
  HEIGHT_UNIT_MM,
  LIP_DEPTH_MM,
  MAX_HEIGHT_UNITS,
  MIN_HEIGHT_UNITS,
  TOP_RADIUS_MM,
  WALL_THICKNESS_MM,
} from '../domain/constants';
import { lipProfileLevels } from './lipProfile';
import { encodeBinaryStl } from './stl';

export interface BinDims {
  w: number;
  d: number;
  h: number;
}

export interface BinMeshData {
  positions: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

const SLAB_EPS = 0.004;
const ARC_SEGMENTS = 10;
const ROUND_SEGMENTS = 64;

interface LoftLevel {
  z: number;
  /** Radial offset from the core rectangle (effective corner radius). */
  x: number;
}

/** Profile breakpoints of a single Gridfinity foot (Rebuilt v2.0.0 base profile). */
const FOOT_LEVELS: readonly LoftLevel[] = [
  { z: 0, x: BASE_BOTTOM_RADIUS_MM }, // 0.8
  { z: 0.8, x: BASE_BOTTOM_RADIUS_MM + 0.8 }, // 1.6
  { z: 2.6, x: BASE_BOTTOM_RADIUS_MM + 0.8 }, // 1.6
  { z: BASE_PROFILE_HEIGHT_MM, x: TOP_RADIUS_MM }, // 4.75, 3.75
];

export function validateBinDims(dims: BinDims): void {
  if (
    !Number.isInteger(dims.w) ||
    !Number.isInteger(dims.d) ||
    !Number.isInteger(dims.h) ||
    dims.w < 1 ||
    dims.d < 1 ||
    dims.h < MIN_HEIGHT_UNITS ||
    dims.h > MAX_HEIGHT_UNITS
  ) {
    throw new Error(`Некорректные размеры бокса: ${dims.w}×${dims.d}×${dims.h}u`);
  }
}

export function binFootprintMm(dims: Pick<BinDims, 'w' | 'd'>): { widthMm: number; depthMm: number } {
  return {
    widthMm: GRID_MM * dims.w - FOOTPRINT_GAP_MM,
    depthMm: GRID_MM * dims.d - FOOTPRINT_GAP_MM,
  };
}

export function binWallHeightMm(dims: Pick<BinDims, 'h'>): number {
  return HEIGHT_UNIT_MM * dims.h;
}

function roundedSection(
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
function prism(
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
function slab(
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

function hullTwo(wasm: ManifoldToplevel, a: Manifold, b: Manifold): Manifold {
  const hull = wasm.Manifold.hull([a, b]);
  a.delete();
  b.delete();
  return hull;
}

function unionAll(wasm: ManifoldToplevel, pieces: Manifold[]): Manifold {
  if (pieces.length === 1) return pieces[0];
  const union = wasm.Manifold.union(pieces);
  for (const piece of pieces) piece.delete();
  return union;
}

function subtract(a: Manifold, b: Manifold): Manifold {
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
function loftRounded(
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

/**
 * Build a plain Gridfinity bin solid (Rebuilt v2.0.0 geometry): per-cell
 * feet, bridge, straight walls and the stacking lip with support.
 * Centered on X/Y; feet bottom at Z = 0.
 */
export function buildBin(wasm: ManifoldToplevel, dims: BinDims): Manifold {
  validateBinDims(dims);
  const width = GRID_MM * dims.w - FOOTPRINT_GAP_MM;
  const depth = GRID_MM * dims.d - FOOTPRINT_GAP_MM;
  const wallHeight = HEIGHT_UNIT_MM * dims.h;
  const coreW = width - 2 * TOP_RADIUS_MM;
  const coreD = depth - 2 * TOP_RADIUS_MM;

  const parts: Manifold[] = [];

  // Feet: one per grid cell, identical template translated into place.
  const footCore = BASE_TOP_MM - 2 * TOP_RADIUS_MM;
  const footTemplate = loftRounded(wasm, FOOT_LEVELS, 0, 0, footCore, footCore);
  for (let i = 0; i < dims.w; i += 1) {
    for (let j = 0; j < dims.d; j += 1) {
      const cx = (i - (dims.w - 1) / 2) * GRID_MM;
      const cy = (j - (dims.d - 1) / 2) * GRID_MM;
      parts.push(footTemplate.translate(cx, cy, 0));
    }
  }
  footTemplate.delete();

  // Bridge tying the feet together, from the foot top to the floor at 7 mm.
  parts.push(
    prism(
      wasm,
      width,
      depth,
      TOP_RADIUS_MM,
      BASE_PROFILE_HEIGHT_MM,
      BASE_HEIGHT_MM - BASE_PROFILE_HEIGHT_MM,
    ),
  );

  // Straight walls (hollow ring) from the floor to the wall top.
  const wallOuter = prism(wasm, width, depth, TOP_RADIUS_MM, BASE_HEIGHT_MM, wallHeight - BASE_HEIGHT_MM);
  const wallInner = prism(
    wasm,
    width - 2 * WALL_THICKNESS_MM,
    depth - 2 * WALL_THICKNESS_MM,
    TOP_RADIUS_MM - WALL_THICKNESS_MM,
    BASE_HEIGHT_MM,
    wallHeight - BASE_HEIGHT_MM + 10,
  );
  parts.push(subtract(wallOuter, wallInner));

  // Stacking lip swept around the rounded-rectangle core.
  const levels = lipProfileLevels(ARC_SEGMENTS);
  const radialShift = TOP_RADIUS_MM - LIP_DEPTH_MM;
  const outerLevels: LoftLevel[] = levels.map((level) => ({
    z: wallHeight + level.y,
    x: level.lMax + radialShift,
  }));
  const innerLevels: LoftLevel[] = levels.map((level) => ({
    z: wallHeight + level.y,
    x: level.lMin + radialShift,
  }));
  const lipOuter = loftRounded(wasm, outerLevels, 0, 0, coreW, coreD);
  const lipInner = loftRounded(wasm, innerLevels, 0, 0, coreW, coreD);
  parts.push(subtract(lipOuter, lipInner));

  const result = wasm.Manifold.union(parts);
  for (const part of parts) part.delete();

  // Slabs are a hair thick, so the foot bottom can sit at a tiny negative Z.
  // Shift the solid so the bottom of the feet is exactly at Z = 0.
  const minZ = result.boundingBox().min[2];
  if (Math.abs(minZ) > 1e-9) {
    const shifted = result.translate(0, 0, -minZ);
    result.delete();
    return shifted;
  }
  return result;
}

export function manifoldToMeshData(manifold: Manifold): BinMeshData {
  const mesh = manifold.getMesh();
  const numProp = mesh.numProp;
  let positions: Float32Array;
  if (numProp === 3) {
    positions = new Float32Array(mesh.vertProperties);
  } else {
    const vertCount = mesh.vertProperties.length / numProp;
    positions = new Float32Array(vertCount * 3);
    for (let v = 0; v < vertCount; v += 1) {
      positions[v * 3] = mesh.vertProperties[v * numProp];
      positions[v * 3 + 1] = mesh.vertProperties[v * numProp + 1];
      positions[v * 3 + 2] = mesh.vertProperties[v * numProp + 2];
    }
  }
  const indices = new Uint32Array(mesh.triVerts);
  return { positions, indices, triangleCount: indices.length / 3 };
}

export function buildBinMesh(wasm: ManifoldToplevel, dims: BinDims): BinMeshData {
  const solid = buildBin(wasm, dims);
  try {
    return manifoldToMeshData(solid);
  } finally {
    solid.delete();
  }
}

export function buildBinStl(wasm: ManifoldToplevel, dims: BinDims): Uint8Array {
  const solid = buildBin(wasm, dims);
  try {
    const mesh = manifoldToMeshData(solid);
    return encodeBinaryStl(mesh.positions, mesh.indices, dims);
  } finally {
    solid.delete();
  }
}
