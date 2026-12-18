import { fabric } from 'fabric';

export interface LayerFxState {
  dropShadow: {
    enabled: boolean;
    color: string;
    opacity: number;
    angle: number;
    distance: number;
    blur: number;
  };
  outerGlow: {
    enabled: boolean;
    color: string;
    opacity: number;
    blur: number;
  };
  stroke: {
    enabled: boolean;
    color: string;
    width: number;
  };
  colorOverlay: {
    enabled: boolean;
    color: string;
    opacity: number;
    originalFill?: string;
  };
}

export type StyledObject = fabric.Object & {
  fxState?: LayerFxState;
};

export function createDefaultFx(): LayerFxState {
  return {
    dropShadow: {
      enabled: false,
      color: '#000000',
      opacity: 45,
      angle: 135,
      distance: 6,
      blur: 10,
    },
    outerGlow: {
      enabled: false,
      color: '#38bdf8',
      opacity: 75,
      blur: 16,
    },
    stroke: {
      enabled: false,
      color: '#000000',
      width: 2,
    },
    colorOverlay: {
      enabled: false,
      color: '#2563eb',
      opacity: 100,
    },
  };
}

function hexToRgba(hex: string, opacityPct: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = Number.isNaN(num) ? 0 : (num >> 16) & 255;
  const g = Number.isNaN(num) ? 0 : (num >> 8) & 255;
  const b = Number.isNaN(num) ? 0 : num & 255;
  const a = Math.max(0, Math.min(1, opacityPct / 100));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

export function hasActiveFx(obj: fabric.Object): boolean {
  const s = (obj as StyledObject).fxState;
  if (s) {
    return Boolean(
      s.dropShadow.enabled ||
        s.outerGlow.enabled ||
        s.stroke.enabled ||
        s.colorOverlay.enabled
    );
  }
  return Boolean(obj.shadow);
}

export function readLayerFx(obj: fabric.Object): LayerFxState {
  const existing = (obj as StyledObject).fxState;
  if (existing) {
    return {
      dropShadow: { ...existing.dropShadow },
      outerGlow: { ...existing.outerGlow },
      stroke: {
        enabled: existing.stroke.enabled || Boolean((obj.strokeWidth ?? 0) > 0),
        color:
          typeof obj.stroke === 'string' && obj.stroke.startsWith('#')
            ? obj.stroke
            : existing.stroke.color,
        width: (obj.strokeWidth ?? 0) > 0 ? (obj.strokeWidth ?? 2) : existing.stroke.width,
      },
      colorOverlay: { ...existing.colorOverlay },
    };
  }

  const base = createDefaultFx();
  if ((obj.strokeWidth ?? 0) > 0) {
    base.stroke.enabled = true;
    base.stroke.width = obj.strokeWidth ?? 2;
    if (typeof obj.stroke === 'string' && obj.stroke.startsWith('#')) {
      base.stroke.color = obj.stroke;
    }
  }
  if (obj.shadow && typeof obj.shadow === 'object') {
    const sh = obj.shadow as fabric.Shadow;
    const ox = sh.offsetX ?? 0;
    const oy = sh.offsetY ?? 0;
    const dist = Math.round(Math.hypot(ox, oy));
    if (dist === 0) {
      base.outerGlow.enabled = true;
      base.outerGlow.blur = Math.round(sh.blur ?? 12);
    } else {
      base.dropShadow.enabled = true;
      base.dropShadow.distance = dist;
      base.dropShadow.blur = Math.round(sh.blur ?? 10);
      base.dropShadow.angle = Math.round(((Math.atan2(oy, ox) * 180) / Math.PI + 360) % 360);
    }
  }
  return base;
}

export function applyLayerFx(
  obj: fabric.Object,
  nextFx: LayerFxState,
  canvas: fabric.Canvas
): void {
  const styled = obj as StyledObject;
  const prevOverlay = styled.fxState?.colorOverlay;

  // 1. Shadow (Drop Shadow or Outer Glow)
  if (nextFx.dropShadow.enabled) {
    const rad = (nextFx.dropShadow.angle * Math.PI) / 180;
    const offsetX = +(Math.cos(rad) * nextFx.dropShadow.distance).toFixed(2);
    const offsetY = +(Math.sin(rad) * nextFx.dropShadow.distance).toFixed(2);
    obj.set(
      'shadow',
      new fabric.Shadow({
        color: hexToRgba(nextFx.dropShadow.color, nextFx.dropShadow.opacity),
        blur: nextFx.dropShadow.blur,
        offsetX,
        offsetY,
      })
    );
  } else if (nextFx.outerGlow.enabled) {
    obj.set(
      'shadow',
      new fabric.Shadow({
        color: hexToRgba(nextFx.outerGlow.color, nextFx.outerGlow.opacity),
        blur: nextFx.outerGlow.blur,
        offsetX: 0,
        offsetY: 0,
      })
    );
  } else {
    obj.set('shadow', undefined);
  }

  // 2. Stroke (Outline)
  if (nextFx.stroke.enabled) {
    obj.set({
      stroke: nextFx.stroke.color,
      strokeWidth: Math.max(0.5, nextFx.stroke.width),
      strokeUniform: true,
    });
  } else if (styled.fxState?.stroke.enabled) {
    obj.set({ strokeWidth: 0 });
  }

  // 3. Color Overlay
  const savedOriginalFill =
    nextFx.colorOverlay.originalFill ??
    prevOverlay?.originalFill ??
    (typeof obj.fill === 'string' ? obj.fill : '#1e293b');

  if (obj.type === 'image') {
    const img = obj as fabric.Image;
    const filters = (img.filters ?? []).filter(
      (f) => (f as { type?: string }).type !== 'BlendColor'
    );
    if (nextFx.colorOverlay.enabled) {
      filters.push(
        new fabric.Image.filters.BlendColor({
          color: nextFx.colorOverlay.color,
          mode: 'tint',
          alpha: Math.max(0, Math.min(1, nextFx.colorOverlay.opacity / 100)),
        })
      );
    }
    img.filters = filters;
    img.applyFilters();
  } else if (nextFx.colorOverlay.enabled) {
    obj.set(
      'fill',
      nextFx.colorOverlay.opacity >= 99
        ? nextFx.colorOverlay.color
        : hexToRgba(nextFx.colorOverlay.color, nextFx.colorOverlay.opacity)
    );
  } else if (prevOverlay?.enabled) {
    obj.set('fill', savedOriginalFill);
  }

  styled.fxState = {
    dropShadow: { ...nextFx.dropShadow },
    outerGlow: { ...nextFx.outerGlow },
    stroke: { ...nextFx.stroke },
    colorOverlay: {
      ...nextFx.colorOverlay,
      originalFill: savedOriginalFill,
    },
  };

  obj.dirty = true;
  canvas.requestRenderAll();
}
