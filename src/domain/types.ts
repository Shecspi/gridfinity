export interface Box {
  id: string;
  col: number;
  row: number;
  w: number;
  d: number;
  h: number;
  color: number;
}

export type HorizontalAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'center' | 'bottom';

export interface Alignment {
  h: HorizontalAlign;
  v: VerticalAlign;
}

export interface PlaceMm {
  width: number;
  depth: number;
}

export interface BedMm {
  width: number;
  height: number;
}

export interface LayoutSnapshot {
  placeMm: PlaceMm;
  alignment: Alignment;
  boxes: Box[];
  printerBedMm: BedMm;
  columnCuts: number[];
  rowCuts: number[];
  connectable: boolean;
}

export type PlannerMode = 'layout' | 'baseplate';

export interface Project extends LayoutSnapshot {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface PersistedState {
  projects: Project[];
  activeProjectId: string | null;
}

export interface GridInfo {
  cols: number;
  rows: number;
  gridWidthMm: number;
  gridDepthMm: number;
  leftoverWidthMm: number;
  leftoverDepthMm: number;
}

export interface InsetsMm {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Rect {
  col: number;
  row: number;
  w: number;
  d: number;
}
