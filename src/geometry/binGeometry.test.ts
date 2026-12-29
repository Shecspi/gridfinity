import { beforeAll, describe, expect, it } from 'vitest';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import { buildBin, buildBinMesh, buildBinStl } from './binGeometry';
import { lipProfileLevels, lipTopY } from './lipProfile';
import { parseBinaryStl } from './stl';

let wasm: ManifoldToplevel;

beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

describe('lip profile', () => {
  it('reproduces the Rebuilt filleted lip height', () => {
    expect(lipTopY(10)).toBeCloseTo(3.55147, 1);
  });

  it('levels are ordered by height and contain the key profile landmarks', () => {
    const levels = lipProfileLevels(10);
    const ys = levels.map((l) => l.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(ys[0]).toBeCloseTo(-3.8, 5);
    expect(levels[levels.length - 1].y).toBeCloseTo(lipTopY(10), 5);
    // widest inner extent at the support ledge
    const minLMIn = Math.min(...levels.map((l) => l.lMin));
    expect(minLMIn).toBeCloseTo(0, 5);
    const maxLMax = Math.max(...levels.map((l) => l.lMax));
    expect(maxLMax).toBeCloseTo(2.6, 2);
  });
});

describe('bin geometry', () => {
  it('builds a 1×1×2u bin with expected bounding box', () => {
    const solid = buildBin(wasm, { w: 1, d: 1, h: 2 });
    const box = solid.boundingBox();
    const volume = solid.volume();
    const status = solid.status();
    const tris = solid.numTri();
    console.log('1x1x2u bbox', box, 'volume', volume, 'status', status, 'tris', tris);
    expect(status).toBe('NoError');
    expect(Math.abs(box.max[0] - box.min[0] - 41.5)).toBeLessThan(0.03);
    expect(Math.abs(box.max[1] - box.min[1] - 41.5)).toBeLessThan(0.03);
    expect(Math.abs(box.max[0] + box.min[0])).toBeLessThan(0.001);
    expect(Math.abs(box.max[1] + box.min[1])).toBeLessThan(0.001);
    expect(box.min[2]).toBeGreaterThan(-0.001);
    expect(box.min[2]).toBeLessThan(0.001);
    expect(Math.abs(box.max[2] - (14 + lipTopY(10)))).toBeLessThan(0.03);
    expect(volume).toBeGreaterThan(1000);
    solid.delete();
  });

  it('builds a 2×3×6u bin', () => {
    const dims = { w: 2, d: 3, h: 6 };
    const solid = buildBin(wasm, dims);
    const box = solid.boundingBox();
    console.log('2x3x6u bbox', box, 'volume', solid.volume(), 'tris', solid.numTri());
    expect(solid.status()).toBe('NoError');
    expect(Math.abs(box.max[0] - box.min[0] - 83.5)).toBeLessThan(0.03);
    expect(Math.abs(box.max[1] - box.min[1] - 125.5)).toBeLessThan(0.03);
    expect(Math.abs(box.max[2] - (42 + lipTopY(10)))).toBeLessThan(0.03);
    solid.delete();
  });

  it('exports mesh and binary STL', () => {
    const dims = { w: 1, d: 1, h: 2 };
    const mesh = buildBinMesh(wasm, dims);
    expect(mesh.positions.length).toBeGreaterThan(0);
    expect(mesh.indices.length).toBe(mesh.triangleCount * 3);
    const stl = buildBinStl(wasm, dims);
    const parsed = parseBinaryStl(stl);
    expect(parsed.triangleCount).toBe(mesh.triangleCount);
    expect(stl.length).toBe(84 + mesh.triangleCount * 50);
    expect(parsed.header).toContain('1x1x2u');
  });
});
