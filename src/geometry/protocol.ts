import type { ExportFile } from '../domain/export';
import type { BinDims } from './binGeometry';

export type { BinDims };

export type GeometryRequest =
  | { id: number; type: 'preview'; dims: BinDims }
  | {
      id: number;
      type: 'export';
      files: ExportFile[];
      archiveName: string;
      single: boolean;
    };

export interface PreviewResponse {
  id: number;
  ok: true;
  type: 'preview';
  positions: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

export interface ExportResponse {
  id: number;
  ok: true;
  type: 'export';
  filename: string;
  mime: string;
  bytes: Uint8Array;
}

export interface ErrorResponse {
  id: number;
  ok: false;
  error: string;
}

export type GeometryResponse = PreviewResponse | ExportResponse | ErrorResponse;
