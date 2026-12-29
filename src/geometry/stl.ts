import type { BinDims } from './binGeometry';

function writeHeader(view: DataView, bytes: Uint8Array, text: string): void {
  const encoded = new TextEncoder().encode(text);
  bytes.fill(32, 0, 80);
  bytes.set(encoded.slice(0, 80), 0);
  void view;
}

/**
 * Encode an indexed triangle mesh as a binary STL (little-endian, millimetres).
 */
export function encodeBinaryStl(
  positions: Float32Array,
  indices: Uint32Array,
  dims?: BinDims,
): Uint8Array {
  if (indices.length % 3 !== 0) throw new Error('Индексный буфер не кратен трём');
  const triangleCount = indices.length / 3;
  const byteLength = 84 + triangleCount * 50;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const header = dims
    ? `Gridfinity Planner ${dims.w}x${dims.d}x${dims.h}u mm`
    : 'Gridfinity Planner binary STL mm';
  writeHeader(view, bytes, header);
  view.setUint32(80, triangleCount, true);

  let offset = 84;
  for (let t = 0; t < triangleCount; t += 1) {
    const i0 = indices[t * 3] * 3;
    const i1 = indices[t * 3 + 1] * 3;
    const i2 = indices[t * 3 + 2] * 3;
    const ax = positions[i0];
    const ay = positions[i0 + 1];
    const az = positions[i0 + 2];
    const bx = positions[i1];
    const by = positions[i1 + 1];
    const bz = positions[i1 + 2];
    const cx = positions[i2];
    const cy = positions[i2 + 1];
    const cz = positions[i2 + 2];

    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);
    view.setFloat32(offset + 12, ax, true);
    view.setFloat32(offset + 16, ay, true);
    view.setFloat32(offset + 20, az, true);
    view.setFloat32(offset + 24, bx, true);
    view.setFloat32(offset + 28, by, true);
    view.setFloat32(offset + 32, bz, true);
    view.setFloat32(offset + 36, cx, true);
    view.setFloat32(offset + 40, cy, true);
    view.setFloat32(offset + 44, cz, true);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }
  return bytes;
}

export interface ParsedStl {
  triangleCount: number;
  header: string;
}

export function parseBinaryStl(bytes: Uint8Array): ParsedStl {
  if (bytes.length < 84) throw new Error('Слишком короткий STL');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triangleCount = view.getUint32(80, true);
  if (bytes.length !== 84 + triangleCount * 50) throw new Error('Размер STL не совпадает с числом треугольников');
  const header = new TextDecoder().decode(bytes.slice(0, 80)).replace(/\0+$/g, '').trimEnd();
  return { triangleCount, header };
}
