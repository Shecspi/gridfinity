export const GRID_MM = 42;
export const MIN_PLACE_MM = 42;
export const MAX_PLACE_CELLS = 30;
export const MAX_PLACE_MM = GRID_MM * MAX_PLACE_CELLS;
export const MIN_HEIGHT_UNITS = 2;
export const MAX_HEIGHT_UNITS = 20;
export const PLACE_DECIMALS = 1;

export const DEFAULT_PLACE_WIDTH_MM = 440;
export const DEFAULT_PLACE_DEPTH_MM = 350;
export const DEFAULT_BOX_HEIGHT_UNITS = 3;

export const MIN_BED_MM = 42;
export const MAX_BED_MM = 2000;
export const DEFAULT_BED_WIDTH_MM = 220;
export const DEFAULT_BED_HEIGHT_MM = 220;

// Baseplate constants — Gridfinity Rebuilt v2.0.0 (thin style, see docs/adr/0004).
export const BASEPLATE_HEIGHT_MM = 5;
export const BASEPLATE_OUTER_RADIUS_MM = 4;
export const BASEPLATE_INNER_RADIUS_MM = 1.15;
export const BASEPLATE_PROFILE_MID_MM = 1.85;

// Geometry constants — Gridfinity Rebuilt v2.0.0 (see docs/adr/0001).
export const FOOTPRINT_GAP_MM = 0.5;
export const WALL_THICKNESS_MM = 1.2;
export const HEIGHT_UNIT_MM = 7;
export const TOP_RADIUS_MM = 3.75;
export const BASE_HEIGHT_MM = 7;
export const BASE_PROFILE_HEIGHT_MM = 4.75;
export const BASE_TOP_MM = 41.5;
export const BASE_BOTTOM_MM = 35.6;
export const BASE_BOTTOM_RADIUS_MM = 0.8;
export const LIP_DEPTH_MM = 2.6;
export const LIP_FILLET_RADIUS_MM = 0.6;
export const LIP_SUPPORT_HEIGHT_MM = 1.2;
export const LIP_TOLERANCE_MM = 0.02;

export interface BoxColor {
  name: string;
  bg: string;
  border: string;
  ink: string;
}

export const BOX_PALETTE: readonly BoxColor[] = [
  { name: 'sage', bg: '#DDE8D8', border: '#9DB597', ink: '#3F5A3A' },
  { name: 'sand', bg: '#F0E6D2', border: '#CBB58B', ink: '#6B5630' },
  { name: 'blue', bg: '#DDE5EF', border: '#9FB2CB', ink: '#3C5477' },
  { name: 'clay', bg: '#F2DFD6', border: '#D6A793', ink: '#7A4936' },
  { name: 'neutral', bg: '#EAE7E2', border: '#C4BEB6', ink: '#57534E' },
];
