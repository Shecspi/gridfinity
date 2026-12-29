import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import {
  BASEPLATE_HEIGHT_MM,
  BASEPLATE_INNER_RADIUS_MM,
  BASEPLATE_OUTER_RADIUS_MM,
  BASEPLATE_PROFILE_MID_MM,
  GRID_MM,
} from '../domain/constants';
import { manifoldToMeshData } from './binGeometry';
import {
  CLIP_LENGTH_MM,
  CLIP_PROFILE,
  SOCKET_LENGTH_MM,
  SOCKET_PROFILE,
  type ProfilePoint,
} from './connector';
import { loftRounded, prism, subtract, unionAll, type LoftLevel } from './primitives';
import { encodeBinaryStl } from './stl';

type Vec3 = readonly [number, number, number];
type Mat4Tuple = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

/** Affine matrix from three column vectors and an origin (column-major). */
function affine(colX: Vec3, colY: Vec3, colZ: Vec3, origin: Vec3): Mat4Tuple {
  return [
    colX[0], colX[1], colX[2], 0,
    colY[0], colY[1], colY[2], 0,
    colZ[0], colZ[1], colZ[2], 0,
    origin[0], origin[1], origin[2], 1,
  ];
}

function extrudedProfile(
  wasm: ManifoldToplevel,
  points: readonly ProfilePoint[],
  height: number,
): Manifold {
  const section = new wasm.CrossSection(points.map(([x, y]) => [x, y] as [number, number]));
  const solid = section.extrude(height);
  section.delete();
  return solid;
}

/** Outer slab of the plate minus per-cell pockets (Rebuilt thin style profile). */
const POCKET_CORE_MM = GRID_MM - 2 * BASEPLATE_OUTER_RADIUS_MM; // 34

const POCKET_LEVELS: readonly LoftLevel[] = [
  { z: -0.2, x: BASEPLATE_INNER_RADIUS_MM }, // 1.15
  { z: 0.25, x: BASEPLATE_INNER_RADIUS_MM },
  { z: 0.95, x: BASEPLATE_PROFILE_MID_MM }, // 1.85
  { z: 2.75, x: BASEPLATE_PROFILE_MID_MM },
  { z: BASEPLATE_HEIGHT_MM, x: BASEPLATE_OUTER_RADIUS_MM }, // 5.0, 4.0
  { z: BASEPLATE_HEIGHT_MM + 0.2, x: BASEPLATE_OUTER_RADIUS_MM + 0.2 },
];

export interface BaseplatePieceOptions {
  clipHoles?: boolean;
}

export function validateBaseplatePiece(cols: number, rows: number): void {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) {
    throw new Error(`Некорректные размеры части основания: ${cols}×${rows}`);
  }
}

/**
 * Build one rectangular baseplate piece (`cols × rows` cells): 5 mm tall,
 * 42 mm cells, R4 outer corners, thin-style pockets matching the Rebuilt
 * spec, optionally with clip sockets on every edge (one per cell).
 * Centered on X/Y, bottom at Z = 0.
 */
export function buildBaseplatePiece(
  wasm: ManifoldToplevel,
  cols: number,
  rows: number,
  options: BaseplatePieceOptions = {},
): Manifold {
  validateBaseplatePiece(cols, rows);
  const clipHoles = options.clipHoles ?? true;
  const width = cols * GRID_MM;
  const depth = rows * GRID_MM;

  // Pocket cutters: identical template per cell.
  const pocketTemplate = loftRounded(wasm, POCKET_LEVELS, 0, 0, POCKET_CORE_MM, POCKET_CORE_MM);
  const pockets: Manifold[] = [];
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const cx = (i - (cols - 1) / 2) * GRID_MM;
      const cy = (j - (rows - 1) / 2) * GRID_MM;
      pockets.push(pocketTemplate.translate(cx, cy, 0));
    }
  }
  pocketTemplate.delete();

  // Socket cutters: edge profile extruded 10 mm along the edge, one per cell.
  // Local cutter coordinates before the affine transform: X = u (inward),
  // Y = z (height), Z = e (position along the edge, 0..10).
  const sockets: Manifold[] = [];
  if (clipHoles) {
    const halfW = width / 2;
    const halfD = depth / 2;
    const socketTemplate = extrudedProfile(wasm, SOCKET_PROFILE, SOCKET_LENGTH_MM);

    // Bottom edge (y = -halfD), inward +Y, along X.
    const bottomTemplate = socketTemplate.transform(
      affine([0, 1, 0], [0, 0, 1], [1, 0, 0], [-SOCKET_LENGTH_MM / 2, -halfD, 0]),
    );
    // Top edge (y = +halfD), inward -Y, along X.
    const topTemplate = socketTemplate.transform(
      affine([0, -1, 0], [0, 0, 1], [-1, 0, 0], [SOCKET_LENGTH_MM / 2, halfD, 0]),
    );
    // Left edge (x = -halfW), inward +X, along Y.
    const leftTemplate = socketTemplate.transform(
      affine([1, 0, 0], [0, 0, 1], [0, -1, 0], [-halfW, SOCKET_LENGTH_MM / 2, 0]),
    );
    // Right edge (x = +halfW), inward -X, along Y.
    const rightTemplate = socketTemplate.transform(
      affine([-1, 0, 0], [0, 0, 1], [0, 1, 0], [halfW, -SOCKET_LENGTH_MM / 2, 0]),
    );
    socketTemplate.delete();

    for (let i = 0; i < cols; i += 1) {
      const cx = (i - (cols - 1) / 2) * GRID_MM;
      sockets.push(bottomTemplate.translate(cx, 0, 0));
      sockets.push(topTemplate.translate(cx, 0, 0));
    }
    for (let j = 0; j < rows; j += 1) {
      const cy = (j - (rows - 1) / 2) * GRID_MM;
      sockets.push(leftTemplate.translate(0, cy, 0));
      sockets.push(rightTemplate.translate(0, cy, 0));
    }
    bottomTemplate.delete();
    topTemplate.delete();
    leftTemplate.delete();
    rightTemplate.delete();
  }

  let solid = prism(wasm, width, depth, BASEPLATE_OUTER_RADIUS_MM, 0, BASEPLATE_HEIGHT_MM);
  solid = subtract(solid, unionAll(wasm, pockets));
  if (sockets.length > 0) {
    solid = subtract(solid, unionAll(wasm, sockets));
  }
  return solid;
}

/**
 * Build the connector clip in print orientation: symmetric profile in X-Z
 * extruded along Y (length 9.8 mm), lying flat with its bottom at Z = 0.
 */
export function buildClip(wasm: ManifoldToplevel): Manifold {
  const raw = extrudedProfile(wasm, CLIP_PROFILE, CLIP_LENGTH_MM);
  // Local X = across the seam, local Y = height, local Z = along the seam.
  const clip = raw.transform(
    affine([1, 0, 0], [0, 0, 1], [0, -1, 0], [0, CLIP_LENGTH_MM / 2, 0]),
  );
  raw.delete();
  return clip;
}

export function buildBaseplatePieceMesh(
  wasm: ManifoldToplevel,
  cols: number,
  rows: number,
  options: BaseplatePieceOptions = {},
) {
  const solid = buildBaseplatePiece(wasm, cols, rows, options);
  try {
    return manifoldToMeshData(solid);
  } finally {
    solid.delete();
  }
}

export function buildBaseplatePieceStl(
  wasm: ManifoldToplevel,
  cols: number,
  rows: number,
  options: BaseplatePieceOptions = {},
): Uint8Array {
  const solid = buildBaseplatePiece(wasm, cols, rows, options);
  try {
    const mesh = manifoldToMeshData(solid);
    return encodeBinaryStl(
      mesh.positions,
      mesh.indices,
      `Gridfinity Planner baseplate ${cols}x${rows} mm`,
    );
  } finally {
    solid.delete();
  }
}

export function buildClipStl(wasm: ManifoldToplevel): Uint8Array {
  const solid = buildClip(wasm);
  try {
    const mesh = manifoldToMeshData(solid);
    return encodeBinaryStl(mesh.positions, mesh.indices, 'Gridfinity Planner connector clip mm');
  } finally {
    solid.delete();
  }
}
