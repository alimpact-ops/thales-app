import { useState } from 'react';
import { Plus, X, FileText } from 'lucide-react';

export interface DocumentTabItem {
  id: string;
  name: string;
  widthMM: number;
  heightMM: number;
}

interface DocumentTabsProps {
  tabs: DocumentTabItem[];
  activeTabId: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
  onDropFiles?: (files: FileList) => void;
}

export function DocumentTabs({
  tabs,
  activeTabId,
  onSelect,
  onClose,
  onNew,
  onDropFiles,
}: DocumentTabsProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragOver(false);
        }
      }}
      onDrop={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
      data-drop-tab-bar={isDragOver ? 'true' : undefined} className={`flex h-7 shrink-0 items-end gap-0.5 overflow-x-auto border-b px-1 pt-0.5 select-none transition-colors ${
        isDragOver
          ? 'border-cyan-400 bg-cyan-950/40 ring-1 ring-inset ring-cyan-400'
          : 'border-[#383838] bg-[#1e1e1e]'
      }`}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            onClick={() => onSelect(tab.id)}
            title={`${tab.name} (${tab.widthMM} × ${tab.heightMM} mm)`}
            className={`group flex h-full max-w-[200px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t border-x border-t px-2.5 text-[11px] transition ${
              isActive
                ? 'border-[#383838] border-t-blue-500 bg-[#2a2a2a] text-white'
                : 'border-transparent bg-[#222222] text-[#9ca3af] hover:bg-[#282828] hover:text-[#e5e5e5]'
            }`}
          >
            <FileText className={`h-3 w-3 shrink-0 ${isActive ? 'text-blue-400' : 'opacity-50'}`} />
            <span className="truncate font-medium">{tab.name}</span>
            <span className="shrink-0 font-mono text-[9px] opacity-55">
              {tab.widthMM}×{tab.heightMM}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.id);
              }}
              title="Tutup Tab"
              className={`ml-0.5 rounded p-0.5 transition ${
                isActive
                  ? 'text-[#9ca3af] hover:bg-[#3e3e3e] hover:text-white'
                  : 'opacity-0 group-hover:opacity-100 hover:bg-[#383838] hover:text-white'
              }`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onNew}
        title="New Document Tab"
        className="mb-0.5 ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
