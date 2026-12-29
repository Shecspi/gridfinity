import Module, { type ManifoldToplevel } from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { zipSync } from 'fflate';
import type { ExportFile } from '../domain/export';
import { buildBaseplatePieceStl, buildClipStl } from './baseplateGeometry';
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

function cacheGetOrBuild(
  cache: Map<string, Uint8Array>,
  key: string,
  build: () => Uint8Array,
): Uint8Array {
  const cached = cache.get(key);
  if (cached) return cached;
  const bytes = build();
  cache.set(key, bytes);
  return bytes;
}

function fileStl(wasm: ManifoldToplevel, file: ExportFile): Uint8Array {
  if (file.kind === 'box') {
    const { w, d, h } = file.dims;
    return cacheGetOrBuild(stlCache, `box:${w}x${d}x${h}`, () => buildBinStl(wasm, { w, d, h }));
  }
  if (file.kind === 'baseplate') {
    const { cols, rows, clipHoles } = file;
    return cacheGetOrBuild(
      stlCache,
      `baseplate:${cols}x${rows}:${clipHoles ? 'holes' : 'plain'}`,
      () => buildBaseplatePieceStl(wasm, cols, rows, { clipHoles }),
    );
  }
  return cacheGetOrBuild(stlCache, 'clip', () => buildClipStl(wasm));
}

ctx.onmessage = async (event: MessageEvent<GeometryRequest>) => {
  const request = event.data;
  try {
    const wasm = await loadWasm();
    if (request.type === 'preview') {
      const key = `${request.dims.w}x${request.dims.d}x${request.dims.h}`;
      let mesh = previewCache.get(key);
      if (!mesh) {
        mesh = buildBinMesh(wasm, request.dims);
        if (previewCache.size >= MAX_PREVIEW_CACHE) {
          const oldest = previewCache.keys().next().value;
          if (oldest !== undefined) previewCache.delete(oldest);
        }
        previewCache.set(key, mesh);
      }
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

    const files = request.files.map((file) => ({ name: file.name, bytes: fileStl(wasm, file) }));
    if (files.length === 0) throw new Error('Нет файлов для выгрузки');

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
