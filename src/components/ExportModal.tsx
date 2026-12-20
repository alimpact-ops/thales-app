import { useState } from 'react';
import { X, FileText, FileCode2, Image as ImageIcon, Loader2, Sparkles } from 'lucide-react';
import type { PdfExportOptions } from '../exporters/exportPrint';

interface ExportModalProps {
  open: boolean;
  docName: string;
  widthMM: number;
  heightMM: number;
  onClose: () => void;
  onExportPdf: (opts: PdfExportOptions) => Promise<void>;
  onExportSvg: (autoVectorizeImages: boolean) => Promise<void>;
  onExportPng: () => void;
  onExportWebp?: (dpi?: number) => void;
}

export function ExportModal({
  open,
  docName,
  widthMM,
  heightMM,
  onClose,
  onExportPdf,
  onExportSvg,
  onExportPng,
  onExportWebp,
}: ExportModalProps) {
  const [includeCropMarks, setIncludeCropMarks] = useState(true);
  const [bleedMM, setBleedMM] = useState(3);
  const [autoVectorizeImages, setAutoVectorizeImages] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingSvg, setExportingSvg] = useState(false);

  if (!open) return null;

  const handlePdf = async () => {
    setExportingPdf(true);
    try {
      await onExportPdf({ includeCropMarks, bleedMM, autoVectorizeImages });
      onClose();
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSvg = async () => {
    setExportingSvg(true);
    try {
      await onExportSvg(autoVectorizeImages);
      onClose();
    } finally {
      setExportingSvg(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-lg border border-[#383838] bg-[#282828] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#383838] bg-[#232323] px-4 py-2.5">
          <div>
            <p className="text-xs font-semibold text-white">Export Print-Ready</p>
            <p className="font-mono text-[10px] text-[#9ca3af]">
              {docName} · {widthMM} × {heightMM} mm
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#9ca3af] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          {/* Auto-Vectorize Option */}
          <div className="rounded-md border border-purple-500/35 bg-purple-500/10 p-2.5">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-white">
                <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                Auto-Vectorize semua gambar saat export
              </span>
              <input
                type="checkbox"
                checked={autoVectorizeImages}
                onChange={(e) => setAutoVectorizeImages(e.target.checked)}
                className="accent-purple-500"
              />
            </label>
            <p className="mt-1 text-[10px] text-[#9ca3af]">
              Cocok untuk logo & grafis kemasan tanpa Illustrator. Matikan jika desain berisi foto.
            </p>
          </div>

          {/* PDF Vector Print-Ready Card */}
          <div className="rounded-md border border-blue-500/40 bg-[#1e1e1e] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-400" />
                <div>
                  <p className="text-xs font-semibold text-white">PDF Vector (Print-Ready)</p>
                  <p className="text-[10px] text-[#9ca3af]">Tajam untuk percetakan & offset</p>
                </div>
              </div>
              <span className="rounded bg-blue-600/20 px-1.5 py-0.5 font-mono text-[9px] text-blue-400">
                RECOMMENDED
              </span>
            </div>

            <div className="mt-3 space-y-2 border-t border-[#383838] pt-2.5 text-[11px]">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-[#e5e5e5]">Include Crop Marks (Garis Potong)</span>
                <input
                  type="checkbox"
                  checked={includeCropMarks}
                  onChange={(e) => setIncludeCropMarks(e.target.checked)}
                  className="accent-blue-500"
                />
              </label>

              {includeCropMarks && (
                <label className="flex items-center justify-between">
                  <span className="text-[#9ca3af]">Bleed Inset (mm)</span>
                  <select
                    value={bleedMM}
                    onChange={(e) => setBleedMM(Number(e.target.value))}
                    className="rounded border border-[#383838] bg-[#282828] px-2 py-0.5 font-mono text-[11px] text-white outline-none"
                  >
                    <option value={3}>3 mm (Standar Cetak)</option>
                    <option value={2}>2 mm</option>
                    <option value={0}>0 mm (Trim di tepi artboard)</option>
                  </select>
                </label>
              )}
            </div>

            <button
              type="button"
              disabled={exportingPdf || exportingSvg}
              onClick={() => { void handlePdf(); }}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded bg-blue-600 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {exportingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              {exportingPdf ? 'Generating Vector PDF...' : 'Download PDF Print-Ready'}
            </button>
          </div>

          {/* Secondary Formats: SVG & PNG 300 DPI */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={exportingPdf || exportingSvg}
              onClick={() => { void handleSvg(); }}
              className="flex flex-col items-start gap-1 rounded-md border border-[#383838] bg-[#1e1e1e] p-2.5 text-left hover:border-emerald-500/50 hover:bg-[#252525] disabled:opacity-50"
            >
              <div className="flex items-center gap-1.5 text-emerald-400">
                {exportingSvg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCode2 className="h-3.5 w-3.5" />}
                <span className="text-xs font-semibold text-white">SVG Vector</span>
              </div>
              <span className="text-[10px] text-[#9ca3af]">Skala 1:1 mm, editable</span>
            </button>

            <button
              type="button"
              disabled={exportingPdf || exportingSvg}
              onClick={() => { onExportPng(); onClose(); }}
              className="flex flex-col items-start gap-1 rounded-md border border-[#383838] bg-[#1e1e1e] p-2.5 text-left hover:border-amber-500/50 hover:bg-[#252525] disabled:opacity-50"
            >
              <div className="flex items-center gap-1.5 text-amber-400">
                <ImageIcon className="h-3.5 w-3.5" />
                <span className="text-xs font-semibold text-white">PNG 300 DPI</span>
              </div>
              <span className="text-[10px] text-[#9ca3af]">High-res raster cetak</span>
            </button>
            {onExportWebp && (
              <>
                <button
                  type="button"
                  onClick={() => { onExportWebp(300); onClose(); }}
                  className="flex flex-1 flex-col items-start gap-1 rounded-lg border border-[#3a3a3a] bg-[#2a2a2a] p-3 text-left transition hover:border-cyan-500/60 hover:bg-[#323232]"
                >
                  <span className="text-xs font-semibold text-white">WebP 300 DPI</span>
                  <span className="text-[11px] text-gray-400">Tajam, resolusi tinggi</span>
                </button>
                <button
                  type="button"
                  onClick={() => { onExportWebp(72); onClose(); }}
                  className="flex flex-1 flex-col items-start gap-1 rounded-lg border border-[#3a3a3a] bg-[#2a2a2a] p-3 text-left transition hover:border-cyan-500/60 hover:bg-[#323232]"
                >
                  <span className="text-xs font-semibold text-white">WebP 72 DPI</span>
                  <span className="text-[11px] text-gray-400">Super enteng untuk web</span>
                </button>
              </>
            )}
          </div>

          <p className="text-[10px] text-[#9ca3af]">
            Garis bantu Bleed, Safe Area, Grid, dan Guides otomatis disembunyikan saat export.
          </p>
        </div>
      </div>
    </div>
  );
}
