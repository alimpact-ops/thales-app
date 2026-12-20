import { fabric } from 'fabric';
import { traceFabricImageToVector } from '../core/vectorizer';

export interface PdfExportOptions {
  includeCropMarks: boolean;
  bleedMM: number;
  autoVectorizeImages?: boolean;
}

type GuideToggleFn = (enabled: boolean) => void;

function sanitizeFileName(name: string): string {
  return (name || 'THALES_Print').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function withCleanCanvas<T>(
  canvas: fabric.Canvas,
  setRenderGuides: GuideToggleFn,
  task: () => T
): T {
  canvas.discardActiveObject();
  setRenderGuides(false);
  canvas.renderAll();
  try {
    return task();
  } finally {
    setRenderGuides(true);
    canvas.renderAll();
  }
}

async function withOptionalVectorizedImages<T>(
  canvas: fabric.Canvas,
  autoVectorize: boolean,
  task: () => Promise<T> | T
): Promise<T> {
  if (!autoVectorize) {
    return await task();
  }

  const replacements: Array<{ img: fabric.Image; vec: fabric.Object; index: number }> = [];
  const objs = canvas.getObjects().slice();

  try {
    for (let i = 0; i < objs.length; i++) {
      const obj = objs[i];
      if (obj.type === 'image' && obj.visible) {
        try {
          const img = obj as fabric.Image;
          const vec = await traceFabricImageToVector(img, 'color');
          const idx = canvas.getObjects().indexOf(img);
          if (idx !== -1) {
            canvas.remove(img);
            canvas.insertAt(vec, idx, false);
            replacements.push({ img, vec, index: idx });
          }
        } catch (err) {
          console.warn('Skipped auto-vectorize for an image layer:', err);
        }
      }
    }
    canvas.renderAll();
    return await task();
  } finally {
    for (let i = replacements.length - 1; i >= 0; i--) {
      const { img, vec, index } = replacements[i];
      canvas.remove(vec);
      canvas.insertAt(img, index, false);
    }
    canvas.renderAll();
  }
}

export async function exportCleanSvg(
  canvas: fabric.Canvas,
  widthMM: number,
  heightMM: number,
  docName: string,
  setRenderGuides: GuideToggleFn,
  autoVectorizeImages = false
): Promise<void> {
  canvas.discardActiveObject();
  setRenderGuides(false);
  canvas.renderAll();

  try {
    await withOptionalVectorizedImages(canvas, autoVectorizeImages, () => {
      const svg = canvas.toSVG({
        width: `${widthMM}mm`,
        height: `${heightMM}mm`,
        viewBox: { x: 0, y: 0, width: canvas.getWidth(), height: canvas.getHeight() },
      });
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = autoVectorizeImages ? '_FullVector' : '';
      a.download = `${sanitizeFileName(docName)}_${widthMM}x${heightMM}mm${suffix}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    });
  } finally {
    setRenderGuides(true);
    canvas.renderAll();
  }
}

export function exportHighResPng(
  canvas: fabric.Canvas,
  widthMM: number,
  heightMM: number,
  docName: string,
  setRenderGuides: GuideToggleFn
): void {
  withCleanCanvas(canvas, setRenderGuides, () => {
    // 300 DPI / 96 CSS DPI = 3.125x
    const dataUrl = canvas.toDataURL({
      format: 'png',
      multiplier: 3.125,
      quality: 1,
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${sanitizeFileName(docName)}_${widthMM}x${heightMM}mm_300DPI.png`;
    a.click();
  });
}

export async function exportPrintPdf(
  canvas: fabric.Canvas,
  widthMM: number,
  heightMM: number,
  docName: string,
  options: PdfExportOptions,
  setRenderGuides: GuideToggleFn
): Promise<void> {
  canvas.discardActiveObject();
  setRenderGuides(false);
  canvas.renderAll();

  try {
    await withOptionalVectorizedImages(canvas, Boolean(options.autoVectorizeImages), async () => {
      const svgString = canvas.toSVG({
        width: `${widthMM}mm`,
        height: `${heightMM}mm`,
        viewBox: { x: 0, y: 0, width: canvas.getWidth(), height: canvas.getHeight() },
      });

      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgString, 'image/svg+xml');
      const svgEl = svgDoc.documentElement;

      const margin = options.includeCropMarks ? 10 : 0;
      const pageW = widthMM + margin * 2;
      const pageH = heightMM + margin * 2;
      const orientation = pageW >= pageH ? 'landscape' : 'portrait';

      const [{ jsPDF }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
      const pdf = new jsPDF({
        orientation,
        unit: 'mm',
        format: [pageW, pageH],
        compress: true,
      });

      const pdfWithSvg = pdf as unknown as {
        svg: (
          el: Element,
          opts: { x: number; y: number; width: number; height: number }
        ) => Promise<void>;
      };

      await pdfWithSvg.svg(svgEl, {
        x: margin,
        y: margin,
        width: widthMM,
        height: heightMM,
      });

      if (options.includeCropMarks) {
        const bleed = Math.max(0, Math.min(options.bleedMM, Math.min(widthMM, heightMM) / 4));
        const trimLeft = margin + bleed;
        const trimTop = margin + bleed;
        const trimRight = margin + widthMM - bleed;
        const trimBottom = margin + heightMM - bleed;

        const gap = 2;
        const markLen = 6;

        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(0.15);

        // Top-Left corner marks
        pdf.line(margin - gap - markLen, trimTop, margin - gap, trimTop);
        pdf.line(trimLeft, margin - gap - markLen, trimLeft, margin - gap);

        // Top-Right corner marks
        pdf.line(margin + widthMM + gap, trimTop, margin + widthMM + gap + markLen, trimTop);
        pdf.line(trimRight, margin - gap - markLen, trimRight, margin - gap);

        // Bottom-Left corner marks
        pdf.line(margin - gap - markLen, trimBottom, margin - gap, trimBottom);
        pdf.line(trimLeft, margin + heightMM + gap, trimLeft, margin + heightMM + gap + markLen);

        // Bottom-Right corner marks
        pdf.line(margin + widthMM + gap, trimBottom, margin + widthMM + gap + markLen, trimBottom);
        pdf.line(trimRight, margin + heightMM + gap, trimRight, margin + heightMM + gap + markLen);

        // Subtle print metadata slug
        const trimW = +(widthMM - bleed * 2).toFixed(1);
        const trimH = +(heightMM - bleed * 2).toFixed(1);
        pdf.setFontSize(6);
        pdf.setTextColor(100, 100, 100);
        pdf.text(
          `${docName} | Artboard: ${widthMM}x${heightMM}mm | Trim: ${trimW}x${trimH}mm (Bleed ${bleed}mm) — THALES`,
          margin,
          pageH - 3
        );
      }

      const suffix = options.includeCropMarks ? '_PrintReady_CropMarks' : '_Vector';
      pdf.save(`${sanitizeFileName(docName)}_${widthMM}x${heightMM}mm${suffix}.pdf`);
    });
  } finally {
    setRenderGuides(true);
    canvas.renderAll();
  }
}

export function exportHighResWebp(
  canvas: fabric.Canvas,
  docWidthMM: number,
  _docHeightMM: number,
  docName: string,
  setOverlayEnabled?: (enabled: boolean) => void,
  quality = 0.92,
  dpi = 300
): void {
  const prevVpt = canvas.viewportTransform ? [...canvas.viewportTransform] : null;
  const prevZoom = canvas.getZoom();
  setOverlayEnabled?.(false);
  canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
  canvas.setZoom(1);
  canvas.renderAll();

  const targetWidthPx = Math.round((docWidthMM / 25.4) * dpi);
  const multiplier = Math.max(1, targetWidthPx / Math.max(1, canvas.getWidth()));

  const dataUrl = canvas.toDataURL({
    format: 'webp',
    quality,
    multiplier,
    enableRetinaScaling: false,
  });

  if (prevVpt) canvas.setViewportTransform(prevVpt);
  canvas.setZoom(prevZoom);
  setOverlayEnabled?.(true);
  canvas.renderAll();

  const a = document.createElement('a');
  a.href = dataUrl;
  const safeName = (docName || 'thales-export').replace(/[^a-zA-Z0-9_-]+/g, '-');
  a.download = `${safeName}-${dpi}dpi.webp`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
