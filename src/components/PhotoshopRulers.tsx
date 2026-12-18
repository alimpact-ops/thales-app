import { useEffect, useRef } from 'react';
import { mmToPx } from '../core/units';

interface PhotoshopRulersProps {
  viewportWidth: number;
  viewportHeight: number;
  docWidthMM: number;
  docHeightMM: number;
  zoom: number;
  pan: { x: number; y: number };
  mousePos: { x: number; y: number } | null;
  onStartDragGuide: (orientation: 'h' | 'v', clientX: number, clientY: number) => void;
}

const RULER_SIZE = 20;

function pickMajorStepMM(pxPerMM: number): { major: number; minorDivisions: number } {
  const candidates = [
    { major: 1, minorDivisions: 2 },
    { major: 2, minorDivisions: 2 },
    { major: 5, minorDivisions: 5 },
    { major: 10, minorDivisions: 5 },
    { major: 20, minorDivisions: 4 },
    { major: 50, minorDivisions: 5 },
    { major: 100, minorDivisions: 5 },
    { major: 200, minorDivisions: 4 },
    { major: 500, minorDivisions: 5 },
  ];
  for (const c of candidates) {
    if (c.major * pxPerMM >= 48) return c;
  }
  return { major: 1000, minorDivisions: 5 };
}

export function PhotoshopRulers({
  viewportWidth,
  viewportHeight,
  docWidthMM,
  docHeightMM,
  zoom,
  pan,
  mousePos,
  onStartDragGuide,
}: PhotoshopRulersProps) {
  const topCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const pxPerMM = mmToPx(1) * zoom;
    const originX = viewportWidth / 2 + pan.x - (mmToPx(docWidthMM) * zoom) / 2;
    const originY = viewportHeight / 2 + pan.y - (mmToPx(docHeightMM) * zoom) / 2;
    const { major, minorDivisions } = pickMajorStepMM(pxPerMM);
    const minor = major / minorDivisions;

    // --- DRAW TOP HORIZONTAL RULER ---
    const topEl = topCanvasRef.current;
    if (topEl && viewportWidth > RULER_SIZE) {
      const w = viewportWidth - RULER_SIZE;
      const h = RULER_SIZE;
      topEl.width = Math.round(w * dpr);
      topEl.height = Math.round(h * dpr);
      const ctx = topEl.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);

        // Background
        ctx.fillStyle = '#232323';
        ctx.fillRect(0, 0, w, h);

        // Highlight active artboard span
        const artStart = originX - RULER_SIZE;
        const artEnd = artStart + docWidthMM * pxPerMM;
        ctx.fillStyle = '#2c2c2c';
        ctx.fillRect(Math.max(0, artStart), 0, Math.max(0, Math.min(w, artEnd) - Math.max(0, artStart)), h);

        const startMM = Math.floor((RULER_SIZE - originX) / pxPerMM / minor) * minor;
        const endMM = Math.ceil((viewportWidth - originX) / pxPerMM / minor) * minor;

        ctx.strokeStyle = '#6b7280';
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textBaseline = 'top';

        for (let mm = startMM; mm <= endMM + minor * 0.1; mm += minor) {
          const rounded = Math.round(mm * 100) / 100;
          const x = Math.round(originX + rounded * pxPerMM - RULER_SIZE) + 0.5;
          if (x < -20 || x > w + 20) continue;

          const isMajor = Math.abs(rounded % major) < 0.001 || Math.abs(Math.abs(rounded % major) - major) < 0.001;
          const isMid = !isMajor && minorDivisions % 2 === 0 && Math.abs((rounded % major) - major / 2) < 0.001;
          const tickH = isMajor ? 11 : isMid ? 7 : 4;

          ctx.beginPath();
          ctx.moveTo(x, h);
          ctx.lineTo(x, h - tickH);
          ctx.stroke();

          if (isMajor) {
            ctx.fillText(String(Math.round(rounded)), x + 2.5, 2);
          }
        }

        // Bottom border
        ctx.strokeStyle = '#3f3f46';
        ctx.beginPath();
        ctx.moveTo(0, h - 0.5);
        ctx.lineTo(w, h - 0.5);
        ctx.stroke();

        // Live cursor tracker
        if (mousePos) {
          const cx = Math.round(mousePos.x - RULER_SIZE) + 0.5;
          if (cx >= 0 && cx <= w) {
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx, 0);
            ctx.lineTo(cx, h);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // --- DRAW LEFT VERTICAL RULER ---
    const leftEl = leftCanvasRef.current;
    if (leftEl && viewportHeight > RULER_SIZE) {
      const w = RULER_SIZE;
      const h = viewportHeight - RULER_SIZE;
      leftEl.width = Math.round(w * dpr);
      leftEl.height = Math.round(h * dpr);
      const ctx = leftEl.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);

        ctx.fillStyle = '#232323';
        ctx.fillRect(0, 0, w, h);

        // Highlight active artboard span
        const artStart = originY - RULER_SIZE;
        const artEnd = artStart + docHeightMM * pxPerMM;
        ctx.fillStyle = '#2c2c2c';
        ctx.fillRect(0, Math.max(0, artStart), w, Math.max(0, Math.min(h, artEnd) - Math.max(0, artStart)));

        const startMM = Math.floor((RULER_SIZE - originY) / pxPerMM / minor) * minor;
        const endMM = Math.ceil((viewportHeight - originY) / pxPerMM / minor) * minor;

        ctx.strokeStyle = '#6b7280';
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textBaseline = 'top';

        for (let mm = startMM; mm <= endMM + minor * 0.1; mm += minor) {
          const rounded = Math.round(mm * 100) / 100;
          const y = Math.round(originY + rounded * pxPerMM - RULER_SIZE) + 0.5;
          if (y < -20 || y > h + 20) continue;

          const isMajor = Math.abs(rounded % major) < 0.001 || Math.abs(Math.abs(rounded % major) - major) < 0.001;
          const isMid = !isMajor && minorDivisions % 2 === 0 && Math.abs((rounded % major) - major / 2) < 0.001;
          const tickW = isMajor ? 11 : isMid ? 7 : 4;

          ctx.beginPath();
          ctx.moveTo(w, y);
          ctx.lineTo(w - tickW, y);
          ctx.stroke();

          if (isMajor) {
            ctx.save();
            ctx.translate(2, y + 2.5);
            ctx.rotate(-Math.PI / 2);
            ctx.textAlign = 'right';
            ctx.fillText(String(Math.round(rounded)), 0, 0);
            ctx.restore();
          }
        }

        // Right border
        ctx.strokeStyle = '#3f3f46';
        ctx.beginPath();
        ctx.moveTo(w - 0.5, 0);
        ctx.lineTo(w - 0.5, h);
        ctx.stroke();

        // Live cursor tracker
        if (mousePos) {
          const cy = Math.round(mousePos.y - RULER_SIZE) + 0.5;
          if (cy >= 0 && cy <= h) {
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, cy);
            ctx.lineTo(w, cy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
  }, [docHeightMM, docWidthMM, mousePos, pan.x, pan.y, viewportHeight, viewportWidth, zoom]);

  return (
    <>
      {/* Corner Origin Box */}
      <div
        title="Satuan: Millimeters (mm) · Drag dari penggaris untuk membuat Guide"
        className="absolute top-0 left-0 z-30 flex items-center justify-center border-r border-b border-[#3f3f46] bg-[#1e1e1e] font-mono text-[8px] text-[#9ca3af]"
        style={{ width: RULER_SIZE, height: RULER_SIZE }}
      >
        mm
      </div>

      {/* Top Horizontal Ruler */}
      <canvas
        ref={topCanvasRef}
        onMouseDown={(e) => {
          e.stopPropagation();
          onStartDragGuide('h', e.clientX, e.clientY);
        }}
        title="Drag ke bawah untuk membuat Horizontal Guide"
        className="absolute top-0 right-0 z-30 block cursor-ns-resize"
        style={{ left: RULER_SIZE, width: Math.max(0, viewportWidth - RULER_SIZE), height: RULER_SIZE }}
      />

      {/* Left Vertical Ruler */}
      <canvas
        ref={leftCanvasRef}
        onMouseDown={(e) => {
          e.stopPropagation();
          onStartDragGuide('v', e.clientX, e.clientY);
        }}
        title="Drag ke kanan untuk membuat Vertical Guide"
        className="absolute bottom-0 left-0 z-30 block cursor-ew-resize"
        style={{ top: RULER_SIZE, width: RULER_SIZE, height: Math.max(0, viewportHeight - RULER_SIZE) }}
      />
    </>
  );
}
