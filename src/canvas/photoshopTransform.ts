import { fabric } from 'fabric';

const ROTATE_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24'%3E%3Cpath d='M7 4L3 8l4 4M17 12l4 4-4 4M4 8c5 0 11 2 16 8' fill='none' stroke='%23000' stroke-width='3.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M7 4L3 8l4 4M17 12l4 4-4 4M4 8c5 0 11 2 16 8' fill='none' stroke='%23fff' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") 10 10, alias`;

interface CornerDef {
  key: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
}

const OUTER_CORNERS: CornerDef[] = [
  { key: 'rot_tl', x: -0.5, y: -0.5, sx: -1, sy: -1 },
  { key: 'rot_tr', x: 0.5, y: -0.5, sx: 1, sy: -1 },
  { key: 'rot_bl', x: -0.5, y: 0.5, sx: -1, sy: 1 },
  { key: 'rot_br', x: 0.5, y: 0.5, sx: 1, sy: 1 },
];

type ControlMap = Record<string, fabric.Control>;

/**
 * Configures Photoshop-style transform box:
 * - Hides Fabric's top rotation dot (mtr)
 * - Adds 4 invisible outer-corner rotate zones so hovering just outside
 *   any corner switches cursor to rotate and lets you drag-rotate directly
 */
export function applyPhotoshopTransformControls(zoom: number, canvas?: fabric.Canvas | null): void {
  const inv = 1 / Math.max(zoom, 0.25);
  const cornerSize = Math.max(2, Math.min(10, 6.5 * inv));
  const borderW = Math.max(0.35, Math.min(1.5, 1 * inv));
  const rotOffset = Math.max(4, Math.min(18, 11 * inv));
  const rotHitSize = Math.max(6, Math.min(24, 15 * inv));

  const styleOpts = {
    transparentCorners: false,
    cornerStyle: 'rect' as const,
    cornerColor: '#ffffff',
    cornerStrokeColor: '#3b82f6',
    borderColor: '#3b82f6',
    cornerSize,
    borderScaleFactor: borderW,
    padding: 0,
  };

  fabric.Object.prototype.set(styleOpts);

  const controls = fabric.Object.prototype.controls as ControlMap | undefined;
  if (controls) {
    const mtr = controls.mtr;
    if (mtr) {
      mtr.visible = false;
    }

    const rotateHandler = mtr?.actionHandler;
    if (rotateHandler) {
      for (const c of OUTER_CORNERS) {
        if (!controls[c.key]) {
          controls[c.key] = new fabric.Control({
            x: c.x,
            y: c.y,
            offsetX: c.sx * rotOffset,
            offsetY: c.sy * rotOffset,
            sizeX: rotHitSize,
            sizeY: rotHitSize,
            touchSizeX: rotHitSize * 1.4,
            touchSizeY: rotHitSize * 1.4,
            actionHandler: rotateHandler,
            actionName: 'rotate',
            cursorStyle: ROTATE_CURSOR,
            withConnection: false,
            render: () => {
              // Invisible hit zone — cursor changes to rotate on hover
            },
          });
        } else {
          controls[c.key].offsetX = c.sx * rotOffset;
          controls[c.key].offsetY = c.sy * rotOffset;
          controls[c.key].sizeX = rotHitSize;
          controls[c.key].sizeY = rotHitSize;
          controls[c.key].touchSizeX = rotHitSize * 1.4;
          controls[c.key].touchSizeY = rotHitSize * 1.4;
          controls[c.key].cursorStyle = ROTATE_CURSOR;
        }
      }
    }
  }

  if (canvas) {
    canvas.getObjects().forEach((o) => {
      o.set(styleOpts);
      o.setControlVisible('mtr', false);
    });
    const active = canvas.getActiveObject();
    if (active) {
      active.set(styleOpts);
      active.setControlVisible('mtr', false);
    }
    canvas.requestRenderAll();
  }
}

/**
 * Photoshop Shift+Move rule:
 * Holding Shift while dragging an object constrains movement to 0°, 45°, or 90°.
 */
export function attachPhotoshopShiftMove(canvas: fabric.Canvas): void {
  let dragStart: { target: fabric.Object; left: number; top: number } | null = null;

  canvas.on('mouse:down', (opt) => {
    if (opt.target) {
      dragStart = {
        target: opt.target,
        left: opt.target.left ?? 0,
        top: opt.target.top ?? 0,
      };
    } else {
      dragStart = null;
    }
  });

  canvas.on('object:moving', (opt) => {
    const ev = opt.e as MouseEvent | undefined;
    const target = opt.target;
    if (!ev?.shiftKey || !target || !dragStart || dragStart.target !== target) return;

    const dx = (target.left ?? 0) - dragStart.left;
    const dy = (target.top ?? 0) - dragStart.top;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX > absY * 2.414) {
      target.set('top', dragStart.top);
    } else if (absY > absX * 2.414) {
      target.set('left', dragStart.left);
    } else {
      const dist = (absX + absY) / 2;
      target.set({
        left: dragStart.left + Math.sign(dx) * dist,
        top: dragStart.top + Math.sign(dy) * dist,
      });
    }
  });

  canvas.on('mouse:up', () => {
    dragStart = null;
  });
}
