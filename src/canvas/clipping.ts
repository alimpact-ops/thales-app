import { fabric } from 'fabric';

export type ClippableObject = fabric.Object & {
  id?: string;
  customName?: string;
  clippedToId?: string;
};

function syncClipTransform(base: fabric.Object, clip: fabric.Object): void {
  clip.set({
    left: base.left,
    top: base.top,
    scaleX: base.scaleX,
    scaleY: base.scaleY,
    angle: base.angle,
    flipX: base.flipX,
    flipY: base.flipY,
    skewX: base.skewX,
    skewY: base.skewY,
    originX: base.originX,
    originY: base.originY,
    absolutePositioned: true,
  });
  clip.setCoords();
}

export function applyClipFromBase(
  target: ClippableObject,
  base: ClippableObject,
  canvas: fabric.Canvas
): Promise<void> {
  return new Promise((resolve) => {
    base.clone((cloned: fabric.Object) => {
      syncClipTransform(base, cloned);
      target.clippedToId = base.id;
      target.set('clipPath', cloned);
      target.dirty = true;
      canvas.requestRenderAll();
      resolve();
    });
  });
}

export function releaseClippingMask(target: ClippableObject, canvas: fabric.Canvas): void {
  delete target.clippedToId;
  target.set('clipPath', undefined);
  target.dirty = true;
  canvas.requestRenderAll();
}

export async function toggleClippingMask(
  canvas: fabric.Canvas
): Promise<{ status: 'clipped' | 'released' | 'error'; message: string }> {
  const active = canvas.getActiveObject() as ClippableObject | null;
  if (!active || active.type === 'activeSelection') {
    return { status: 'error', message: 'Pilih 1 layer terlebih dahulu untuk Clipping Mask.' };
  }

  if (active.clippedToId) {
    releaseClippingMask(active, canvas);
    return { status: 'released', message: 'Clipping Mask dilepas.' };
  }

  const objs = canvas.getObjects() as ClippableObject[];
  const idx = objs.indexOf(active);
  if (idx <= 0) {
    return {
      status: 'error',
      message: 'Harus ada layer lain tepat di bawah layer ini sebagai dasar Clipping Mask.',
    };
  }

  // Follow chain down to the root unclipped base layer (just like Photoshop)
  let baseIdx = idx - 1;
  while (baseIdx > 0 && objs[baseIdx].clippedToId) {
    baseIdx -= 1;
  }
  const base = objs[baseIdx];
  if (!base.id) {
    base.id = `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }

  await applyClipFromBase(active, base, canvas);
  return {
    status: 'clipped',
    message: `Layer di-clip ke "${base.customName || base.type}" (⌥⌘G untuk lepas)`,
  };
}

export async function syncAllClipPaths(canvas: fabric.Canvas): Promise<void> {
  const objs = canvas.getObjects() as ClippableObject[];
  const byId = new Map<string, ClippableObject>();
  objs.forEach((o) => {
    if (o.id) byId.set(o.id, o);
  });

  for (const obj of objs) {
    if (obj.clippedToId) {
      const base = byId.get(obj.clippedToId);
      if (base) {
        await applyClipFromBase(obj, base, canvas);
      } else {
        releaseClippingMask(obj, canvas);
      }
    }
  }
}

export function attachClippingSync(canvas: fabric.Canvas): void {
  const syncDependents = (base?: fabric.Object) => {
    if (!base) return;
    const baseTagged = base as ClippableObject;
    if (!baseTagged.id) return;

    const objs = canvas.getObjects() as ClippableObject[];
    let changed = false;
    objs.forEach((o) => {
      if (o.clippedToId === baseTagged.id && o.clipPath) {
        syncClipTransform(baseTagged, o.clipPath);
        o.dirty = true;
        changed = true;
      }
    });
    if (changed) canvas.requestRenderAll();
  };

  canvas.on('object:moving', (opt) => syncDependents(opt.target));
  canvas.on('object:scaling', (opt) => syncDependents(opt.target));
  canvas.on('object:rotating', (opt) => syncDependents(opt.target));
  canvas.on('object:modified', (opt) => syncDependents(opt.target));
  canvas.on('object:removed', (opt) => {
    const removed = opt.target as ClippableObject | undefined;
    if (!removed?.id) return;
    (canvas.getObjects() as ClippableObject[]).forEach((o) => {
      if (o.clippedToId === removed.id) {
        releaseClippingMask(o, canvas);
      }
    });
  });
}
