import { beforeAll, describe, expect, it } from 'vitest';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import {
  buildBaseplatePiece,
  buildBaseplatePieceStl,
  buildClip,
  buildClipStl,
} from './baseplateGeometry';
import { parseBinaryStl } from './stl';

let wasm: ManifoldToplevel;

beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

function stats(solid: ReturnType<typeof buildBaseplatePiece>) {
  const box = solid.boundingBox();
  return { min: box.min, max: box.max, volume: solid.volume(), tris: solid.numTri(), status: solid.status() };
}

describe('baseplate piece', () => {
  it('builds a 1×1 thin plate matching the Rebuilt profile', () => {
    const solid = buildBaseplatePiece(wasm, 1, 1, { clipHoles: false });
    const s = stats(solid);
    expect(s.status).toBe('NoError');
    expect(s.min[0]).toBeCloseTo(-21, 5);
    expect(s.max[0]).toBeCloseTo(21, 5);
    expect(s.min[1]).toBeCloseTo(-21, 5);
    expect(s.max[1]).toBeCloseTo(21, 5);
    expect(s.min[2]).toBeGreaterThan(-0.001);
    expect(s.max[2]).toBeCloseTo(5, 2);
    // Analytic Rebuilt thin profile gives ≈1352 mm³ for one cell.
    expect(s.volume).toBeGreaterThan(1300);
    expect(s.volume).toBeLessThan(1400);
    solid.delete();
  });

  it('builds a 4×2 plate with the expected outer size and volume', () => {
    const solid = buildBaseplatePiece(wasm, 4, 2, { clipHoles: false });
    const s = stats(solid);
    expect(s.status).toBe('NoError');
    expect(s.min[0]).toBeCloseTo(-84, 5);
    expect(s.max[0]).toBeCloseTo(84, 5);
    expect(s.min[1]).toBeCloseTo(-42, 5);
    expect(s.max[1]).toBeCloseTo(42, 5);
    expect(s.max[2]).toBeCloseTo(5, 2);
    expect(s.volume).toBeGreaterThan(11000);
    expect(s.volume).toBeLessThan(11600);
    solid.delete();
  });

  it('cuts clip sockets on every edge (4 per cell): 12 sockets for 4×2', () => {
    const plain = buildBaseplatePiece(wasm, 4, 2, { clipHoles: false });
    const holed = buildBaseplatePiece(wasm, 4, 2, { clipHoles: true });
    const removed = plain.volume() - holed.volume();
    const s = stats(holed);
    expect(s.status).toBe('NoError');
    expect(s.min[2]).toBeGreaterThan(-0.01);
    expect(s.max[2]).toBeCloseTo(5, 2);
    // Each socket removes roughly 50 mm³ of material; 12 sockets ≈ 600 mm³.
    expect(removed).toBeGreaterThan(520);
    expect(removed).toBeLessThan(680);
    expect(s.volume).toBeLessThan(10000 + 1000);
    plain.delete();
    holed.delete();
  });

  it('adds proportionally more socket volume for a bigger piece', () => {
    const plain1 = buildBaseplatePiece(wasm, 1, 1, { clipHoles: false });
    const holed1 = buildBaseplatePiece(wasm, 1, 1, { clipHoles: true });
    const removedSmall = plain1.volume() - holed1.volume();
    const plain5 = buildBaseplatePiece(wasm, 5, 4, { clipHoles: false });
    const holed5 = buildBaseplatePiece(wasm, 5, 4, { clipHoles: true });
    const removedBig = plain5.volume() - holed5.volume();
    // 1×1 has 4 sockets, 5×4 has 2*(5+4)=18 sockets.
    expect(removedSmall).toBeGreaterThan(150);
    expect(removedSmall).toBeLessThan(250);
    expect(removedBig / removedSmall).toBeGreaterThan(3.8);
    expect(removedBig / removedSmall).toBeLessThan(5.2);
    plain1.delete();
    holed1.delete();
    plain5.delete();
    holed5.delete();
  });

  it('builds different sizes with the expected outer dimensions', () => {
    const solid = buildBaseplatePiece(wasm, 5, 4, { clipHoles: true });
    const box = solid.boundingBox();
    expect(box.max[0] - box.min[0]).toBeCloseTo(210, 5);
    expect(box.max[1] - box.min[1]).toBeCloseTo(168, 5);
    expect(box.max[2] - box.min[2]).toBeCloseTo(5, 2);
    expect(solid.status()).toBe('NoError');
    solid.delete();
  });

  it('rejects invalid piece sizes', () => {
    expect(() => buildBaseplatePiece(wasm, 0, 1)).toThrow();
    expect(() => buildBaseplatePiece(wasm, 1, 1.5)).toThrow();
  });

  it('exports a binary STL with matching triangle count', () => {
    const stl = buildBaseplatePieceStl(wasm, 2, 2, { clipHoles: true });
    const parsed = parseBinaryStl(stl);
    expect(parsed.triangleCount).toBeGreaterThan(100);
    expect(stl.length).toBe(84 + parsed.triangleCount * 50);
    expect(parsed.header).toContain('baseplate 2x2');
  });
});

describe('connector clip', () => {
  it('has the expected bounding box and volume', () => {
    const solid = buildClip(wasm);
    const s = stats(solid);
    expect(s.status).toBe('NoError');
    expect(s.min[0]).toBeCloseTo(-2.4, 5);
    expect(s.max[0]).toBeCloseTo(2.4, 5);
    expect(s.min[1]).toBeCloseTo(-4.9, 5);
    expect(s.max[1]).toBeCloseTo(4.9, 5);
    expect(s.min[2]).toBeCloseTo(0, 5);
    expect(s.max[2]).toBeCloseTo(4.19, 5);
    expect(s.tris).toBe(44);
    expect(Math.abs(s.volume - 97.803)).toBeLessThan(0.1);
    solid.delete();
  });

  it('exports a binary STL', () => {
    const stl = buildClipStl(wasm);
    const parsed = parseBinaryStl(stl);
    expect(parsed.triangleCount).toBe(44);
    expect(stl.length).toBe(84 + parsed.triangleCount * 50);
    expect(parsed.header).toContain('connector clip');
  });
});
