import { fabric } from 'fabric';

export interface SnapGuide {
  x?: number;
  y?: number;
}

const SNAP_THRESHOLD = 5;

export function attachSmartSnapping(
  canvas: fabric.Canvas,
  onGuidesChange: (guides: SnapGuide[]) => void
) {
  canvas.on('object:moving', (e) => {
    const obj = e.target;
    if (!obj) return;

    const cw = canvas.getWidth();
    const ch = canvas.getHeight();
    const ow = obj.getScaledWidth();
    const oh = obj.getScaledHeight();

    const objLeft = obj.left ?? 0;
    const objTop = obj.top ?? 0;
    const objCenterX = objLeft + ow / 2;
    const objCenterY = objTop + oh / 2;
    const objRight = objLeft + ow;
    const objBottom = objTop + oh;

    const targetX: number[] = [0, cw / 2, cw];
    const targetY: number[] = [0, ch / 2, ch];

    canvas.getObjects().forEach((other) => {
      if (other === obj || !other.visible) return;
      const l = other.left ?? 0;
      const t = other.top ?? 0;
      const w = other.getScaledWidth();
      const h = other.getScaledHeight();
      targetX.push(l, l + w / 2, l + w);
      targetY.push(t, t + h / 2, t + h);
    });

    const guides: SnapGuide[] = [];

    for (const tx of targetX) {
      if (Math.abs(objLeft - tx) < SNAP_THRESHOLD) {
        obj.set('left', tx);
        guides.push({ x: tx });
        break;
      }
      if (Math.abs(objCenterX - tx) < SNAP_THRESHOLD) {
        obj.set('left', tx - ow / 2);
        guides.push({ x: tx });
        break;
      }
      if (Math.abs(objRight - tx) < SNAP_THRESHOLD) {
        obj.set('left', tx - ow);
        guides.push({ x: tx });
        break;
      }
    }

    for (const ty of targetY) {
      if (Math.abs(objTop - ty) < SNAP_THRESHOLD) {
        obj.set('top', ty);
        guides.push({ y: ty });
        break;
      }
      if (Math.abs(objCenterY - ty) < SNAP_THRESHOLD) {
        obj.set('top', ty - oh / 2);
        guides.push({ y: ty });
        break;
      }
      if (Math.abs(objBottom - ty) < SNAP_THRESHOLD) {
        obj.set('top', ty - oh);
        guides.push({ y: ty });
        break;
      }
    }

    onGuidesChange(guides);
  });

  canvas.on('object:modified', () => onGuidesChange([]));
  canvas.on('mouse:up', () => onGuidesChange([]));
}
