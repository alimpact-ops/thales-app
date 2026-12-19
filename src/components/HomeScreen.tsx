import { FilePlus2, FolderOpen, UploadCloud } from 'lucide-react';
import { useState } from 'react';

interface HomeScreenProps {
  onNewFile: () => void;
  onOpenFile: () => void;
  onDropFiles: (files: FileList) => void;
}

export function HomeScreen({ onNewFile, onOpenFile, onDropFiles }: HomeScreenProps) {
  const [isDragging, setIsDragging] = useState(false);

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center bg-[#1b1b1b] p-8 transition-colors ${
        isDragging ? 'bg-[#1e293b]/40 ring-2 ring-inset ring-cyan-400/70' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      <div className="flex w-full max-w-xl flex-col items-center gap-6 rounded-2xl border border-[#323232] bg-[#242424]/90 p-10 text-center shadow-2xl">
        <div className="flex flex-col items-center gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/15 text-lg font-bold tracking-tight text-cyan-400 ring-1 ring-cyan-500/30">
            Th
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white">THALES</h1>
          <p className="text-xs text-gray-400">
            Buat dokumen baru, buka file proyek, atau seret &amp; lepas file ke sini.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onNewFile}
            className="flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-cyan-400"
          >
            <FilePlus2 className="h-4 w-4" />
            New File
          </button>
          <button
            type="button"
            onClick={onOpenFile}
            className="flex items-center gap-2 rounded-lg border border-[#3d3d3d] bg-[#2f2f2f] px-5 py-2.5 text-sm font-medium text-gray-100 transition hover:bg-[#3a3a3a]"
          >
            <FolderOpen className="h-4 w-4" />
            Open File
          </button>
        </div>

        <div className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-[#444] bg-[#1e1e1e]/70 px-6 py-8">
          <UploadCloud className="h-7 w-7 text-cyan-400/80" />
          <p className="text-xs font-medium text-gray-300">
            Drag &amp; drop <span className="text-cyan-400">.PSD</span>,{' '}
            <span className="text-cyan-400">.thales.json</span>,{' '}
            <span className="text-cyan-400">.SVG</span>,{' '}
            <span className="text-cyan-400">.PNG</span>,{' '}
            <span className="text-cyan-400">.JPG</span>, atau{' '}
            <span className="text-cyan-400">.WEBP</span>
          </p>
          <p className="text-[11px] text-gray-500">
            Otomatis dibuka di tab baru
          </p>
        </div>
      </div>
    </div>
  );
}
