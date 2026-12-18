import { fabric } from 'fabric';

export type VectorizeMode = 'bw' | 'color';

export async function traceFabricImageToVector(
  img: fabric.Image,
  mode: VectorizeMode = 'color'
): Promise<fabric.Object> {
  const el = img.getElement() as HTMLImageElement | HTMLCanvasElement | null;
  if (!el) {
    throw new Error('Sumber gambar tidak ditemukan untuk di-trace.');
  }

  const srcW = ('naturalWidth' in el && el.naturalWidth) || el.width || img.width || 100;
  const srcH = ('naturalHeight' in el && el.naturalHeight) || el.height || img.height || 100;

  // Cap max tracing resolution so browser stays fast & responsive
  const maxDim = 800;
  const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
  const traceW = Math.max(1, Math.round(srcW * ratio));
  const traceH = Math.max(1, Math.round(srcH * ratio));

  const off = document.createElement('canvas');
  off.width = traceW;
  off.height = traceH;
  const ctx = off.getContext('2d');
  if (!ctx) {
    throw new Error('Context 2D tidak tersedia.');
  }

  ctx.drawImage(el, 0, 0, traceW, traceH);
  const imgData = ctx.getImageData(0, 0, traceW, traceH);

  const mod = (await import('imagetracerjs')) as unknown as {
    default?: { imagedataToSVG: (d: ImageData, o?: Record<string, unknown>) => string };
    imagedataToSVG?: (d: ImageData, o?: Record<string, unknown>) => string;
  };
  const tracer = mod.default ?? mod;
  if (!tracer || typeof tracer.imagedataToSVG !== 'function') {
    throw new Error('Engine ImageTracer gagal dimuat.');
  }

  const traceOpts =
    mode === 'bw'
      ? {
          numberofcolors: 2,
          colorquantcycles: 3,
          ltres: 0.5,
          qtres: 0.5,
          pathomit: 4,
          blurradius: 0,
          strokewidth: 0,
          linefilter: true,
        }
      : {
          numberofcolors: 12,
          colorquantcycles: 3,
          ltres: 1,
          qtres: 1,
          pathomit: 6,
          blurradius: 0,
          strokewidth: 0,
          linefilter: true,
        };

  const svgStr = tracer.imagedataToSVG(imgData, traceOpts);

  return new Promise<fabric.Object>((resolve, reject) => {
    fabric.loadSVGFromString(svgStr, (objects, options) => {
      const valid = objects.filter((o) => {
        if ((o.opacity ?? 1) <= 0.02) return false;
        if (o.fill === 'rgba(0,0,0,0)' || o.fill === 'transparent') return false;
        return true;
      });

      if (valid.length === 0) {
        reject(new Error('Tidak ada bentuk vektor yang terdeteksi dari gambar ini.'));
        return;
      }

      const group = fabric.util.groupSVGElements(valid, options);
      const targetW = (img.width ?? srcW) * (img.scaleX ?? 1);
      const targetH = (img.height ?? srcH) * (img.scaleY ?? 1);
      const sx = targetW / traceW;
      const sy = targetH / traceH;

      const offsetX = (group.left ?? 0) * sx;
      const offsetY = (group.top ?? 0) * sy;
      const angle = img.angle ?? 0;
      const rad = (angle * Math.PI) / 180;
      const rotX = offsetX * Math.cos(rad) - offsetY * Math.sin(rad);
      const rotY = offsetX * Math.sin(rad) + offsetY * Math.cos(rad);

      group.set({
        left: (img.left ?? 0) + rotX,
        top: (img.top ?? 0) + rotY,
        scaleX: sx,
        scaleY: sy,
        angle,
        opacity: img.opacity ?? 1,
        flipX: img.flipX ?? false,
        flipY: img.flipY ?? false,
        visible: img.visible ?? true,
        globalCompositeOperation: img.globalCompositeOperation || 'source-over',
      });
      group.setCoords();
      resolve(group);
    });
  });
}
