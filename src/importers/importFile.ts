import { fabric } from 'fabric';
import type { Layer } from 'ag-psd';
import { loadGoogleFont, parsePsdFontName } from '../core/fonts';

type TagFn = (obj: fabric.Object, label: string) => fabric.Object;

export interface ImportOptions {
  openAsNewDocument?: (widthMM: number, heightMM: number, name: string) => void;
}

function psdColorToHex(colorObj: unknown): string {
  if (!colorObj || typeof colorObj !== 'object') return '#000000';
  const c = colorObj as { r?: number; g?: number; b?: number; red?: number; green?: number; blue?: number };
  const r = Math.max(0, Math.min(255, Math.round(c.r ?? c.red ?? 0)));
  const g = Math.max(0, Math.min(255, Math.round(c.g ?? c.green ?? 0)));
  const b = Math.max(0, Math.min(255, Math.round(c.b ?? c.blue ?? 0)));
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function mapJustification(j?: string): 'left' | 'center' | 'right' | 'justify' {
  if (!j) return 'left';
  const low = j.toLowerCase();
  if (low.includes('center')) return 'center';
  if (low.includes('right')) return 'right';
  if (low.includes('justify')) return 'justify';
  return 'left';
}

async function importPsdFile(
  file: File,
  canvas: fabric.Canvas,
  tagObj: TagFn,
  options?: ImportOptions
): Promise<string> {
  const [{ readPsd }, buffer] = await Promise.all([import('ag-psd'), file.arrayBuffer()]);

  let psd;
  try {
    psd = readPsd(buffer, {
      skipCompositeImageData: false,
      skipLayerImageData: false,
      skipThumbnail: true,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (/cmyk|color mode|bit|channel/i.test(rawMsg)) {
      throw new Error(
        'PSD mode CMYK / 16-bit belum didukung browser. Ubah dulu ke RGB Color 8-bit lalu simpan ulang.',
        { cause: err }
      );
    }
    throw new Error(`Gagal membaca PSD: ${rawMsg}`, { cause: err });
  }

  const psdW = psd.width || canvas.getWidth();
  const psdH = psd.height || canvas.getHeight();

  if (options?.openAsNewDocument && psdW > 0 && psdH > 0) {
    const resInfo = psd.imageResources?.resolutionInfo;
    const dpi =
      resInfo?.horizontalResolution && resInfo.horizontalResolution > 0
        ? resInfo.horizontalResolution
        : psdW > 1200 || psdH > 1200
          ? 300
          : 96;
    const wMM = Math.max(10, Math.min(3000, +((psdW / dpi) * 25.4).toFixed(1)));
    const hMM = Math.max(10, Math.min(3000, +((psdH / dpi) * 25.4).toFixed(1)));
    const cleanName = file.name.replace(/\.psd$/i, '');
    options.openAsNewDocument(wMM, hMM, cleanName);
  }

  const scaleX = canvas.getWidth() / psdW;
  const scaleY = canvas.getHeight() / psdH;
  const uniformScale = Math.min(scaleX, scaleY);
  const offsetX = (canvas.getWidth() - psdW * uniformScale) / 2;
  const offsetY = (canvas.getHeight() - psdH * uniformScale) / 2;

  let importedCount = 0;
  const createdTexts: fabric.IText[] = [];

  async function processLayers(layers: Layer[]): Promise<void> {
    for (const layer of layers) {
      if (layer.children && layer.children.length > 0) {
        await processLayers(layer.children);
        continue;
      }

      const opacity =
        typeof layer.opacity === 'number'
          ? layer.opacity > 1
            ? layer.opacity / 255
            : layer.opacity
          : 1;
      const visible = !layer.hidden;
      const name = layer.name || 'PSD Layer';

      if (layer.text && layer.text.text) {
        const style = layer.text.style ?? layer.text.styleRuns?.[0]?.style;
        const para = layer.text.paragraphStyle ?? layer.text.paragraphStyleRuns?.[0]?.style;

        let rawText = String(layer.text.text).replace(/\r\n?/g, '\n').replace(/\n+$/, '');
        const styleCaps = style as { fontCaps?: number | string } | undefined;
        if (styleCaps?.fontCaps === 2 || styleCaps?.fontCaps === 'all') {
          rawText = rawText.toUpperCase();
        }

        // Compute true fontSize & rotation from PSD affine transform matrix [xx, xy, yx, yy, tx, ty]
        const tr = layer.text.transform;
        const xx = tr?.[0] ?? 1;
        const xy = tr?.[1] ?? 0;
        const yx = tr?.[2] ?? 0;
        const yy = tr?.[3] ?? 1;
        const matrixScaleY = Math.hypot(yx, yy) || 1;
        const angleDeg = Math.round(((Math.atan2(xy, xx) * 180) / Math.PI) * 10) / 10;

        const baseFontSize = style?.fontSize ?? 24;
        const computedFontSize = Math.max(4, +(baseFontSize * matrixScaleY * uniformScale).toFixed(2));

        const parsedFont = parsePsdFontName(style?.font?.name);
        const fontWeight = style?.fauxBold ? '700' : parsedFont.weight;
        const fontStyle: '' | 'italic' = style?.fauxItalic || parsedFont.italic ? 'italic' : '';

        await loadGoogleFont(parsedFont.family);

        const fillColor = psdColorToHex(style?.fillColor);
        const lineHeight =
          style?.leading && baseFontSize > 0
            ? Math.max(0.8, Math.min(3, +(style.leading / baseFontSize).toFixed(2)))
            : 1.16;
        const charSpacing = typeof style?.tracking === 'number' ? style.tracking : 0;
        const textAlign = mapJustification(para?.justification);

        const left = offsetX + (layer.left ?? 0) * uniformScale;
        const top = offsetY + (layer.top ?? 0) * uniformScale;

        const itext = new fabric.IText(rawText, {
          left,
          top,
          fontSize: computedFontSize,
          fill: fillColor,
          fontFamily: parsedFont.family,
          fontWeight,
          fontStyle,
          underline: Boolean(style?.underline),
          lineHeight,
          charSpacing,
          textAlign,
          angle: Math.abs(angleDeg) > 0.2 ? angleDeg : 0,
          opacity,
          visible,
        });

        tagObj(itext, name);
        canvas.add(itext);
        createdTexts.push(itext);
        importedCount++;
        continue;
      }

      if (layer.canvas) {
        const dataUrl = layer.canvas.toDataURL('image/png');
        await new Promise<void>((resolve) => {
          fabric.Image.fromURL(dataUrl, (img) => {
        if (options?.openAsNewDocument) {
          const wPx = Math.max(100, img.width || 800);
          const hPx = Math.max(100, img.height || 600);
          const wMM = Math.max(10, Math.min(3000, +((wPx / 96) * 25.4).toFixed(1)));
          const hMM = Math.max(10, Math.min(3000, +((hPx / 96) * 25.4).toFixed(1)));
          const cleanName = file.name.replace(/\.[^.]+$/, '');
          options.openAsNewDocument(wMM, hMM, cleanName);
          img.set({ left: canvas.getWidth() / 2, top: canvas.getHeight() / 2, originX: 'center', originY: 'center' });
        }
            img.set({
              left: offsetX + (layer.left ?? 0) * uniformScale,
              top: offsetY + (layer.top ?? 0) * uniformScale,
              scaleX: uniformScale,
              scaleY: uniformScale,
              opacity,
              visible,
            });
            tagObj(img, name);
            canvas.add(img);
            importedCount++;
            resolve();
          });
        });
      }
    }
  }

  if (psd.children && psd.children.length > 0) {
    await processLayers(psd.children);
  } else if (psd.canvas) {
    const dataUrl = psd.canvas.toDataURL('image/png');
    await new Promise<void>((resolve) => {
      fabric.Image.fromURL(dataUrl, (img) => {
        img.set({
          left: offsetX,
          top: offsetY,
          scaleX: uniformScale,
          scaleY: uniformScale,
        });
        tagObj(img, file.name);
        canvas.add(img);
        importedCount++;
        resolve();
      });
    });
  }

  // Re-measure all imported text layers after Google Fonts finish loading
  createdTexts.forEach((t) => t.initDimensions());
  canvas.renderAll();

  return importedCount > 0
    ? `Berhasil membuka ${importedCount} layer dari PSD (presisi + Google Fonts)`
    : 'Tidak ada layer yang bisa diimpor (coba simpan dengan Maximize Compatibility)';
}

function importSvgFile(file: File, canvas: fabric.Canvas, tagObj: TagFn, options?: ImportOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const svgText = String(reader.result ?? '');
      fabric.loadSVGFromString(svgText, (objects, svgOpts) => {
        const obj = fabric.util.groupSVGElements(objects, svgOpts);
        if (options?.openAsNewDocument) {
          const wPx = Math.max(100, Math.round(obj.getScaledWidth() || 800));
          const hPx = Math.max(100, Math.round(obj.getScaledHeight() || 600));
          const wMM = Math.max(10, Math.min(3000, +((wPx / 96) * 25.4).toFixed(1)));
          const hMM = Math.max(10, Math.min(3000, +((hPx / 96) * 25.4).toFixed(1)));
          options.openAsNewDocument(wMM, hMM, file.name.replace(/\.svg$/i, ''));
          obj.scaleToWidth(canvas.getWidth());
          canvas.centerObject(obj);
        } else {
          obj.scaleToWidth(Math.min(canvas.getWidth() * 0.45, 180));
          canvas.centerObject(obj);
        }
        tagObj(obj, `SVG: ${file.name.slice(0, 14)}`);
        canvas.add(obj);
        canvas.setActiveObject(obj);
        canvas.renderAll();
        resolve('SVG ditambahkan sebagai vektor');
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file SVG'));
    reader.readAsText(file);
  });
}

function importImageFile(
  file: File,
  canvas: fabric.Canvas,
  tagObj: TagFn,
  options?: ImportOptions
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      fabric.Image.fromURL(dataUrl, (img) => {
        if (options?.openAsNewDocument) {
          const wPx = Math.max(100, img.width || 800);
          const hPx = Math.max(100, img.height || 600);
          const wMM = Math.max(10, Math.min(3000, +((wPx / 96) * 25.4).toFixed(1)));
          const hMM = Math.max(10, Math.min(3000, +((hPx / 96) * 25.4).toFixed(1)));
          const cleanName = file.name.replace(/\.[^.]+$/, '');
          options.openAsNewDocument(wMM, hMM, cleanName);
          img.scaleToWidth(canvas.getWidth());
          canvas.centerObject(img);
        } else {
          img.scaleToWidth(Math.min(canvas.getWidth() * 0.5, 200));
          canvas.centerObject(img);
        }
        tagObj(img, `IMG: ${file.name.slice(0, 14)}`);
        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.renderAll();
        resolve(options?.openAsNewDocument ? `Dibuka di tab baru: ${file.name}` : 'Gambar ditambahkan ke kanvas');
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });
}

export async function importAssetFile(
  file: File,
  canvas: fabric.Canvas,
  tagObj: TagFn,
  options?: ImportOptions
): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.psd') || file.type === 'image/vnd.adobe.photoshop') {
    return importPsdFile(file, canvas, tagObj, options);
  }
  if (lower.endsWith('.svg') || file.type === 'image/svg+xml') {
    return importSvgFile(file, canvas, tagObj, options);
  }
  return importImageFile(file, canvas, tagObj, options);
}
