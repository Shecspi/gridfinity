import {
  LIP_DEPTH_MM,
  LIP_FILLET_RADIUS_MM,
  LIP_SUPPORT_HEIGHT_MM,
  LIP_TOLERANCE_MM,
} from '../domain/constants';

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Stacking lip polygon in Rebuilt profile coordinates (l.x grows outward from
 * the inner face, y is height above the wall top). Includes Rebuilt's support
 * wedge under the lip.
 */
export const LIP_PROFILE_RAW: readonly Vec2[] = [
  { x: 0, y: 0 },
  { x: 0.7, y: 0.7 },
  { x: 0.7, y: 2.5 },
  { x: 2.6, y: 4.4 },
  { x: 2.6 - LIP_TOLERANCE_MM, y: -(LIP_SUPPORT_HEIGHT_MM + LIP_DEPTH_MM) },
  { x: 0, y: -LIP_SUPPORT_HEIGHT_MM },
];

function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(a: Vec2, k: number): Vec2 {
  return { x: a.x * k, y: a.y * k };
}

function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

function length(a: Vec2): number {
  return Math.hypot(a.x, a.y);
}

function normalize(a: Vec2): Vec2 {
  const len = length(a);
  return len === 0 ? { x: 0, y: 0 } : { x: a.x / len, y: a.y / len };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Replace a convex polygon corner with a tangent circular arc of the given
 * radius, returning only the arc points from the first tangent point to the
 * second one.
 */
export function filletArc(prev: Vec2, corner: Vec2, next: Vec2, radius: number, segments: number): Vec2[] {
  const u1 = normalize(sub(prev, corner));
  const u2 = normalize(sub(next, corner));
  const phi = Math.acos(clamp(dot(u1, u2), -1, 1));
  const half = phi / 2;
  const tangentDistance = radius / Math.tan(half);
  const t1 = add(corner, scale(u1, tangentDistance));
  const t2 = add(corner, scale(u2, tangentDistance));
  const bisector = normalize(add(u1, u2));
  const center = add(corner, scale(bisector, radius / Math.sin(half)));

  const a1 = Math.atan2(t1.y - center.y, t1.x - center.x);
  const a2 = Math.atan2(t2.y - center.y, t2.x - center.x);
  let delta = a2 - a1;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  const points: Vec2[] = [];
  const steps = Math.max(1, segments);
  for (let i = 0; i <= steps; i += 1) {
    const angle = a1 + (delta * i) / steps;
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

export function roundedLipProfile(arcSegments = 10): Vec2[] {
  const p = LIP_PROFILE_RAW;
  const arc = filletArc(p[2], p[3], p[4], LIP_FILLET_RADIUS_MM, arcSegments);
  return [p[0], p[1], p[2], ...arc, p[4], p[5]];
}

export interface LipLevel {
  /** Height relative to the top of the bin wall. */
  y: number;
  /** Horizontal extent of the lip solid in profile coordinates. */
  lMin: number;
  lMax: number;
}

function polygonXRangeAtY(points: readonly Vec2[], y: number): { min: number; max: number } | null {
  const xs: number[] = [];
  const eps = 1e-7;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const lo = Math.min(a.y, b.y) - eps;
    const hi = Math.max(a.y, b.y) + eps;
    if (y < lo || y > hi) continue;
    const dy = b.y - a.y;
    if (Math.abs(dy) < 1e-12) {
      xs.push(a.x, b.x);
    } else {
      const t = clamp((y - a.y) / dy, 0, 1);
      xs.push(a.x + (b.x - a.x) * t);
    }
  }
  if (xs.length === 0) return null;
  return { min: Math.min(...xs), max: Math.max(...xs) };
}

/**
 * Horizontal cross-section extents of the filleted lip profile at every
 * height where the profile changes slope. Between two consecutive levels both
 * lMin and lMax vary linearly with height.
 */
export function lipProfileLevels(arcSegments = 10): LipLevel[] {
  const pts = roundedLipProfile(arcSegments);
  const ysRaw = pts.map((p) => p.y).sort((a, b) => a - b);
  const ys: number[] = [];
  for (const y of ysRaw) {
    if (ys.length === 0 || Math.abs(y - ys[ys.length - 1]) > 1e-6) ys.push(y);
  }
  const levels: LipLevel[] = [];
  for (const y of ys) {
    const range = polygonXRangeAtY(pts, y);
    if (!range) continue;
    levels.push({ y, lMin: range.min, lMax: range.max });
  }
  return levels;
}

export function lipTopY(arcSegments = 10): number {
  return Math.max(...roundedLipProfile(arcSegments).map((p) => p.y));
}
