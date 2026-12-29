import type { Box } from './types';

export const ZIP_FILE_NAME = 'gridfinity-boxes.zip';

export interface ExportDims {
  w: number;
  d: number;
  h: number;
}

export interface ExportEntry {
  name: string;
  dims: ExportDims;
}

export interface ExportPlan {
  single: boolean;
  files: ExportEntry[];
  archiveName: string;
}

/** Row-major: top to bottom, left to right within a row. */
export function sortBoxesForExport<T extends Pick<Box, 'row' | 'col' | 'w' | 'd' | 'h'>>(boxes: readonly T[]): T[] {
  return [...boxes].sort(
    (a, b) => a.row - b.row || a.col - b.col || a.w - b.w || a.d - b.d || a.h - b.h,
  );
}

export function singleFileName(dims: ExportDims): string {
  return `box_${dims.w}x${dims.d}x${dims.h}u.stl`;
}

export function multiFileName(index1Based: number, dims: ExportDims): string {
  return `box_${String(index1Based).padStart(2, '0')}_${dims.w}x${dims.d}x${dims.h}u.stl`;
}

export function buildExportPlan(boxes: readonly Box[]): ExportPlan {
  const sorted = sortBoxesForExport(boxes);
  if (sorted.length === 1) {
    const dims = { w: sorted[0].w, d: sorted[0].d, h: sorted[0].h };
    return { single: true, files: [{ name: singleFileName(dims), dims }], archiveName: ZIP_FILE_NAME };
  }
  return {
    single: false,
    archiveName: ZIP_FILE_NAME,
    files: sorted.map((box, index) => ({
      name: multiFileName(index + 1, box),
      dims: { w: box.w, d: box.d, h: box.h },
    })),
  };
}
