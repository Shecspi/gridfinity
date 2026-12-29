import Module, { type ManifoldToplevel } from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { zipSync } from 'fflate';
import { buildBinMesh, buildBinStl, type BinMeshData } from './binGeometry';
import type { GeometryRequest, GeometryResponse } from './protocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent<GeometryRequest>) => void) | null;
  postMessage(message: GeometryResponse, transfer?: Transferable[]): void;
}

const ctx = self as unknown as WorkerScope;

let wasmPromise: Promise<ManifoldToplevel> | null = null;

function loadWasm(): Promise<ManifoldToplevel> {
  if (!wasmPromise) {
    wasmPromise = Module({ locateFile: () => wasmUrl }).then((wasm) => {
      wasm.setup();
      return wasm;
    });
  }
  return wasmPromise;
}

const MAX_PREVIEW_CACHE = 12;
const previewCache = new Map<string, BinMeshData>();
const stlCache = new Map<string, Uint8Array>();

function dimsKey(dims: { w: number; d: number; h: number }): string {
  return `${dims.w}x${dims.d}x${dims.h}`;
}

function getPreviewMesh(wasm: ManifoldToplevel, dims: { w: number; d: number; h: number }): BinMeshData {
  const key = dimsKey(dims);
  const cached = previewCache.get(key);
  if (cached) return cached;
  const mesh = buildBinMesh(wasm, dims);
  if (previewCache.size >= MAX_PREVIEW_CACHE) {
    const oldest = previewCache.keys().next().value;
    if (oldest !== undefined) previewCache.delete(oldest);
  }
  previewCache.set(key, mesh);
  return mesh;
}

function getStl(wasm: ManifoldToplevel, dims: { w: number; d: number; h: number }): Uint8Array {
  const key = dimsKey(dims);
  const cached = stlCache.get(key);
  if (cached) return cached;
  const stl = buildBinStl(wasm, dims);
  stlCache.set(key, stl);
  return stl;
}

ctx.onmessage = async (event: MessageEvent<GeometryRequest>) => {
  const request = event.data;
  try {
    const wasm = await loadWasm();
    if (request.type === 'preview') {
      const mesh = getPreviewMesh(wasm, request.dims);
      const positions = mesh.positions.slice();
      const indices = mesh.indices.slice();
      ctx.postMessage(
        {
          id: request.id,
          ok: true,
          type: 'preview',
          positions,
          indices,
          triangleCount: mesh.triangleCount,
        },
        [positions.buffer as ArrayBuffer, indices.buffer as ArrayBuffer],
      );
      return;
    }

    const files = request.files.map((file) => ({ name: file.name, bytes: getStl(wasm, file.dims) }));
    if (files.length === 0) throw new Error('Нет боксов для выгрузки');

    if (request.single) {
      const bytes = files[0].bytes.slice();
      ctx.postMessage(
        {
          id: request.id,
          ok: true,
          type: 'export',
          filename: files[0].name,
          mime: 'model/stl',
          bytes,
        },
        [bytes.buffer as ArrayBuffer],
      );
      return;
    }

    const zipInput: Record<string, Uint8Array> = {};
    for (const file of files) zipInput[file.name] = file.bytes;
    const zip = zipSync(zipInput, { level: 6 });
    ctx.postMessage(
      {
        id: request.id,
        ok: true,
        type: 'export',
        filename: request.archiveName,
        mime: 'application/zip',
        bytes: zip,
      },
      [zip.buffer as ArrayBuffer],
    );
  } catch (error) {
    ctx.postMessage({
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
