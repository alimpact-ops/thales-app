import { useState } from 'react';
import { X } from 'lucide-react';

interface NewDocModalProps {
  open: boolean;
  initialName: string;
  initialWidthMM: number;
  initialHeightMM: number;
  onClose: () => void;
  onCreate: (name: string, widthMM: number, heightMM: number) => void;
}

export function NewDocModal({
  open,
  initialName,
  initialWidthMM,
  initialHeightMM,
  onClose,
  onCreate,
}: NewDocModalProps) {
  const [name, setName] = useState(initialName);
  const [w, setW] = useState(String(initialWidthMM));
  const [h, setH] = useState(String(initialHeightMM));

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const widthMM = Math.max(10, Math.min(3000, parseFloat(w) || 105));
    const heightMM = Math.max(10, Math.min(3000, parseFloat(h) || 60));
    onCreate(name.trim() || 'Untitled Print', widthMM, heightMM);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xs overflow-hidden rounded-lg border border-[#383838] bg-[#282828] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#383838] bg-[#232323] px-4 py-2.5">
          <span className="text-xs font-semibold text-white">New Print Document</span>
          <button type="button" onClick={onClose} className="text-[#9ca3af] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <label className="block">
            <span className="text-[10px] text-[#9ca3af]">Project Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-xs text-white outline-none focus:border-blue-500"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[10px] text-[#9ca3af]">Width (mm)</span>
              <input
                type="number"
                min={10}
                max={3000}
                step="0.5"
                value={w}
                onChange={(e) => setW(e.target.value)}
                className="mt-1 w-full rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 font-mono text-xs text-white outline-none focus:border-blue-500"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-[#9ca3af]">Height (mm)</span>
              <input
                type="number"
                min={10}
                max={3000}
                step="0.5"
                value={h}
                onChange={(e) => setH(e.target.value)}
                className="mt-1 w-full rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 font-mono text-xs text-white outline-none focus:border-blue-500"
              />
            </label>
          </div>
          <p className="text-[10px] text-[#9ca3af]">
            Membuat kanvas kosong baru. Bleed (3mm) & Safe Area (5mm) otomatis tampil sebagai panduan.
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#383838] bg-[#232323] px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#383838] bg-[#1e1e1e] px-3 py-1 text-xs hover:bg-[#333]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-500"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
}
