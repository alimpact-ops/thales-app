import { fabric } from 'fabric';
import type { Layer } from 'ag-psd';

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
    const wMM = Math.max(10, Math.min(3000, Math.round((psdW / dpi) * 25.4)));
    const hMM = Math.max(10, Math.min(3000, Math.round((psdH / dpi) * 25.4)));
    const cleanName = file.name.replace(/\.psd$/i, '');
    options.openAsNewDocument(wMM, hMM, cleanName);
  }

  const uniformScale = Math.min(canvas.getWidth() / psdW, canvas.getHeight() / psdH, 1);

  let importedCount = 0;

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
        const rawText = String(layer.text.text).replace(/\r/g, '\n');
        const style = layer.text.style;
        const fontSize = Math.max(8, Math.round((style?.fontSize ?? 24) * uniformScale));
        const fillColor = psdColorToHex(style?.fillColor);
        const itext = new fabric.IText(rawText, {
          left: (layer.left ?? 0) * uniformScale,
          top: (layer.top ?? 0) * uniformScale,
          fontSize,
          fill: fillColor,
          fontFamily: 'Inter',
          opacity,
          visible,
        });
        tagObj(itext, name);
        canvas.add(itext);
        importedCount++;
        continue;
      }

      if (layer.canvas) {
        const dataUrl = layer.canvas.toDataURL('image/png');
        await new Promise<void>((resolve) => {
          fabric.Image.fromURL(dataUrl, (img) => {
            img.set({
              left: (layer.left ?? 0) * uniformScale,
              top: (layer.top ?? 0) * uniformScale,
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
        img.set({ left: 0, top: 0, scaleX: uniformScale, scaleY: uniformScale });
        tagObj(img, file.name);
        canvas.add(img);
        importedCount++;
        resolve();
      });
    });
  }

  canvas.renderAll();
  return importedCount > 0
    ? `Berhasil membuka ${importedCount} layer dari PSD`
    : 'Tidak ada layer yang bisa diimpor (coba simpan dengan Maximize Compatibility)';
}

function importSvgFile(file: File, canvas: fabric.Canvas, tagObj: TagFn): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const svgText = String(reader.result ?? '');
      fabric.loadSVGFromString(svgText, (objects, options) => {
        const obj = fabric.util.groupSVGElements(objects, options);
        obj.scaleToWidth(Math.min(canvas.getWidth() * 0.45, 180));
        canvas.centerObject(obj);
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

function importImageFile(file: File, canvas: fabric.Canvas, tagObj: TagFn): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      fabric.Image.fromURL(dataUrl, (img) => {
        img.scaleToWidth(Math.min(canvas.getWidth() * 0.5, 200));
        canvas.centerObject(img);
        tagObj(img, `IMG: ${file.name.slice(0, 14)}`);
        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.renderAll();
        resolve('Gambar ditambahkan ke kanvas');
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
    return importSvgFile(file, canvas, tagObj);
  }
  return importImageFile(file, canvas, tagObj);
}
