import { fabric } from 'fabric';

export type MaskableObject = fabric.Object & {
  id?: string;
  customName?: string;
  clippedToId?: string;
  layerMaskDataUrl?: string;
  layerMaskEnabled?: boolean;
  layerMaskWidth?: number;
  layerMaskHeight?: number;
};

export function hasLayerMask(obj: fabric.Object | null | undefined): boolean {
  const m = obj as MaskableObject | null | undefined;
  return Boolean(m && m.layerMaskDataUrl);
}

function getObjectMaskSize(target: MaskableObject): { width: number; height: number } {
  const w = Math.max(16, Math.round(target.getScaledWidth()));
  const h = Math.max(16, Math.round(target.getScaledHeight()));
  return {
    width: target.layerMaskWidth || w,
    height: target.layerMaskHeight || h,
  };
}

function createSolidMaskDataUrl(width: number, height: number, fill = '#ffffff'): string {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d');
  if (ctx) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
  }
  return el.toDataURL('image/png');
}

export function applyLayerMaskFromDataUrl(
  target: MaskableObject,
  dataUrl: string,
  canvas: fabric.Canvas
): Promise<void> {
  return new Promise((resolve) => {
    fabric.Image.fromURL(
      dataUrl,
      (maskImg) => {
        const bounds = target.getBoundingRect(true, true);
        const mw = maskImg.width || bounds.width || 1;
        const mh = maskImg.height || bounds.height || 1;

        maskImg.set({
          originX: 'left',
          originY: 'top',
          left: bounds.left,
          top: bounds.top,
          scaleX: (bounds.width || mw) / mw,
          scaleY: (bounds.height || mh) / mh,
          absolutePositioned: true,
        });
        maskImg.setCoords();

        target.layerMaskDataUrl = dataUrl;
        target.layerMaskEnabled = true;
        target.layerMaskWidth = mw;
        target.layerMaskHeight = mh;
        target.set('clipPath', maskImg);
        target.dirty = true;
        canvas.requestRenderAll();
        resolve();
      },
      { crossOrigin: 'anonymous' }
    );
  });
}

export async function addLayerMask(
  target: MaskableObject,
  canvas: fabric.Canvas
): Promise<void> {
  const { width, height } = getObjectMaskSize(target);
  const dataUrl = createSolidMaskDataUrl(width, height, '#ffffff');
  await applyLayerMaskFromDataUrl(target, dataUrl, canvas);
}

export function removeLayerMask(target: MaskableObject, canvas: fabric.Canvas): void {
  delete target.layerMaskDataUrl;
  delete target.layerMaskEnabled;
  delete target.layerMaskWidth;
  delete target.layerMaskHeight;
  if (!target.clippedToId) {
    target.set('clipPath', undefined);
  }
  target.dirty = true;
  canvas.requestRenderAll();
}

export async function toggleLayerMaskEnabled(
  target: MaskableObject,
  canvas: fabric.Canvas
): Promise<boolean> {
  if (!target.layerMaskDataUrl) return false;
  if (target.layerMaskEnabled) {
    target.layerMaskEnabled = false;
    target.set('clipPath', undefined);
    target.dirty = true;
    canvas.requestRenderAll();
    return false;
  }
  await applyLayerMaskFromDataUrl(target, target.layerMaskDataUrl, canvas);
  return true;
}

export function paintLayerMask(
  target: MaskableObject,
  canvas: fabric.Canvas,
  canvasX: number,
  canvasY: number,
  radius: number,
  mode: 'hide' | 'reveal'
): Promise<void> {
  return new Promise((resolve) => {
    if (!target.layerMaskDataUrl) {
      resolve();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const bounds = target.getBoundingRect(true, true);
      const mw = target.layerMaskWidth || img.width || 1;
      const mh = target.layerMaskHeight || img.height || 1;

      const el = document.createElement('canvas');
      el.width = mw;
      el.height = mh;
      const ctx = el.getContext('2d');
      if (!ctx) {
        resolve();
        return;
      }
      ctx.drawImage(img, 0, 0, mw, mh);

      const scaleX = mw / (bounds.width || 1);
      const scaleY = mh / (bounds.height || 1);
      const lx = (canvasX - bounds.left) * scaleX;
      const ly = (canvasY - bounds.top) * scaleY;
      const r = Math.max(1, radius * ((scaleX + scaleY) / 2));

      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.fillStyle = mode === 'hide' ? '#000000' : '#ffffff';
      ctx.fill();

      const nextUrl = el.toDataURL('image/png');
      void applyLayerMaskFromDataUrl(target, nextUrl, canvas).then(resolve);
    };
    img.src = target.layerMaskDataUrl;
  });
}

export async function syncAllLayerMasks(canvas: fabric.Canvas): Promise<void> {
  const objects = canvas.getObjects() as MaskableObject[];
  for (const obj of objects) {
    if (obj.layerMaskDataUrl && obj.layerMaskEnabled !== false) {
      await applyLayerMaskFromDataUrl(obj, obj.layerMaskDataUrl, canvas);
    }
  }
}
