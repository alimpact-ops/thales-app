export type ToolType =
  | 'select' | 'marquee'
  | 'hand'
  | 'zoom'
  | 'eyedropper'
  | 'text'
  | 'rect'
  | 'roundrect'
  | 'circle'
  | 'line';

export interface PrintPreset {
  key: string;
  name: string;
  widthMM: number;
  heightMM: number;
}

export interface ArtboardConfig {
  widthMM: number;
  heightMM: number;
  bleedMM: number;
  safeMM: number;
  backgroundColor: string;
}

export interface ThalesDocument {
  version: string;
  id: string;
  name: string;
  updatedAt: number;
  artboard: ArtboardConfig;
  canvasJson: Record<string, unknown>;
}
