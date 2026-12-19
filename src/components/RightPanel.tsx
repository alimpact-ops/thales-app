import { useState } from 'react';
import {
  Eye, EyeOff, Lock, Unlock, Copy, Trash2, ArrowUp, ArrowDown,
  ArrowUpToLine, ArrowDownToLine, Group, Type, Square, Image as ImageIcon,
  Layers, FlipHorizontal2, FlipVertical2, Bold, Italic, Underline,
  AlignLeft, AlignCenter, AlignRight, AlignJustify, Plus, Ban,
  AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, Sparkles, Loader2, CornerDownRight
} from 'lucide-react';

export interface InspectorProps {
  type: string;
  isText: boolean;
  isRect: boolean;
  isImage: boolean;
  hasFill: boolean;
  x: string;
  y: string;
  w: string;
  h: string;
  angle: number;
  rx: number;
  opacity: number;
  blendMode: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  fontFamily: string;
  fontWeight: string;
  fontSize: number;
  fontStyle: string;
  underline: boolean;
  lineHeight: number;
  charSpacing: number;
  textAlign: string;
}

export interface LayerItemView {
  id: string;
  name: string;
  type: string;
  visible: boolean;
  locked: boolean;
  isClipped: boolean;
  hasFx: boolean;
}

interface RightPanelProps {
  props: InspectorProps;
  layers: LayerItemView[];
  activeId: string | null;
  availableFonts: string[];
  onApplyPropMM: (field: 'x' | 'y' | 'w' | 'h', val: string) => void;
  onApplyStyle: (
    field: 'fill' | 'stroke' | 'strokeWidth' | 'angle' | 'opacity' | 'rx' | 'globalCompositeOperation',
    val: string | number
  ) => void;
  onApplyTextStyle: (
    field: 'fontFamily' | 'fontWeight' | 'fontSize' | 'fontStyle' | 'underline' | 'lineHeight' | 'charSpacing' | 'textAlign',
    val: string | number | boolean
  ) => void;
  onToggleUppercase: () => void;
  onAddCustomFont: (fontName: string) => void;
  onFlip: (axis: 'X' | 'Y') => void;
  onAlign: (dir: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => void;
  onSelectLayer: (id: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onToggleLayerLock: (id: string) => void;
  onRenameLayer: (id: string, nextName: string) => void;
  onArrange: (dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onGroup: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  isTracing: boolean;
  onVectorizeImage: (mode: 'bw' | 'color') => void;
  onToggleClippingMask: () => void;
  onToggleLayerMask?: () => void;
  onOpenLayerStyle: () => void;
}

const DEFAULT_SWATCHES = [
  '#000000', '#1e293b', '#475569', '#94a3b8', '#e2e8f0', '#ffffff',
  '#dc2626', '#ea580c', '#d97706', '#eab308', '#16a34a', '#059669',
  '#0284c7', '#2563eb', '#4f46e5', '#7c3aed', '#db2777', '#9f1239',
  '#7c2d12', '#14532d', '#1e3a8a', '#312e81', '#831843', '#f59e0b',
];

const BLEND_MODES = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
];

export function RightPanel({
  props,
  layers,
  activeId,
  availableFonts,
  onApplyPropMM,
  onApplyStyle,
  onApplyTextStyle,
  onToggleUppercase,
  onAddCustomFont,
  onFlip,
  onAlign,
  onSelectLayer,
  onToggleLayerVisible,
  onToggleLayerLock,
  onRenameLayer,
  onArrange,
  onGroup,
  onDuplicate,
  onDelete,
  isTracing,
  onVectorizeImage,
  onToggleClippingMask,
  onToggleLayerMask,
  onOpenLayerStyle,
}: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<'properties' | 'character' | 'swatches'>('properties');
  const [swatches, setSwatches] = useState<string[]>(DEFAULT_SWATCHES);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingVal, setRenamingVal] = useState('');
  const [addingFont, setAddingFont] = useState(false);
  const [fontQuery, setFontQuery] = useState('');

  const renderLayerIcon = (type: string) => {
    if (type === 'i-text' || type === 'text') return <Type className="h-3 w-3 shrink-0 text-sky-400" />;
    if (type === 'image') return <ImageIcon className="h-3 w-3 shrink-0 text-emerald-400" />;
    if (type === 'group') return <Layers className="h-3 w-3 shrink-0 text-amber-400" />;
    return <Square className="h-3 w-3 shrink-0 text-purple-400" />;
  };

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l border-[#383838] bg-[#282828] select-none">
      {/* TOP INSPECTOR DOCK (Properties | Character | Swatches) */}
      <section className="border-b border-[#383838]">
        <div className="flex h-7 items-center border-b border-[#383838] bg-[#232323] px-1">
          {(['properties', 'character', 'swatches'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`h-full px-2.5 text-[10px] font-semibold uppercase tracking-wider transition ${
                activeTab === tab
                  ? 'border-b-2 border-blue-500 bg-[#282828] text-white'
                  : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
          <span className="ml-auto pr-2 font-mono text-[9px] text-blue-400">{props.type}</span>
        </div>

        {/* TAB 1: PROPERTIES */}
        {activeTab === 'properties' && (
          <div className="space-y-2.5 p-3">
            {/* Transform X/Y/W/H */}
            <div className="grid grid-cols-2 gap-1.5">
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <label key={k} className="flex items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1 focus-within:border-blue-500">
                  <span className="w-4 text-[10px] uppercase text-[#9ca3af]">{k}</span>
                  <input
                    type="number"
                    step="0.5"
                    value={props[k]}
                    onChange={(e) => onApplyPropMM(k, e.target.value)}
                    className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                  />
                  <span className="ml-1 text-[9px] text-[#9ca3af]">mm</span>
                </label>
              ))}
            </div>

            {/* Angle + Flip H/V + Corner Radius */}
            <div className="flex items-center gap-1.5">
              <label className="flex flex-1 items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1 focus-within:border-blue-500">
                <span className="mr-1 text-[10px] text-[#9ca3af]">∠</span>
                <input
                  type="number"
                  step="1"
                  value={props.angle}
                  onChange={(e) => onApplyStyle('angle', parseFloat(e.target.value) || 0)}
                  className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                />
                <span className="ml-1 text-[9px] text-[#9ca3af]">°</span>
              </label>
              {props.isRect && (
                <label title="Corner Radius (px)" className="flex w-20 items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1 focus-within:border-blue-500">
                  <span className="mr-1 text-[10px] text-[#9ca3af]">R</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={props.rx}
                    onChange={(e) => onApplyStyle('rx', Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                  />
                </label>
              )}
              <button type="button" onClick={() => onFlip('X')} title="Flip Horizontal" className="rounded border border-[#383838] bg-[#1e1e1e] p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white">
                <FlipHorizontal2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => onFlip('Y')} title="Flip Vertical" className="rounded border border-[#383838] bg-[#1e1e1e] p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white">
                <FlipVertical2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Appearance: Fill & Stroke */}
            <div className="space-y-1.5 border-t border-[#383838] pt-2">
              <div className="flex items-center gap-1.5">
                <span className="w-10 text-[10px] text-[#9ca3af]">Fill</span>
                <input
                  type="color"
                  value={props.fill}
                  onChange={(e) => onApplyStyle('fill', e.target.value)}
                  className="h-5 w-5 shrink-0 cursor-pointer rounded border border-[#4a4a4a]"
                />
                <input
                  type="text"
                  value={props.hasFill ? props.fill : 'NONE'}
                  onChange={(e) => onApplyStyle('fill', e.target.value)}
                  className="flex-1 rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 font-mono text-[11px] uppercase text-white outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => onApplyStyle('fill', 'transparent')}
                  title="No Fill (Transparent)"
                  className={`rounded border p-1 ${!props.hasFill ? 'border-red-500/60 bg-red-500/20 text-red-400' : 'border-[#383838] bg-[#1e1e1e] text-[#9ca3af] hover:text-white'}`}
                >
                  <Ban className="h-3 w-3" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-10 text-[10px] text-[#9ca3af]">Stroke</span>
                <input
                  type="color"
                  value={props.stroke}
                  onChange={(e) => onApplyStyle('stroke', e.target.value)}
                  className="h-5 w-5 shrink-0 cursor-pointer rounded border border-[#4a4a4a]"
                />
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={props.strokeWidth}
                  onChange={(e) => onApplyStyle('strokeWidth', parseFloat(e.target.value) || 0)}
                  className="w-16 rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 text-right font-mono text-[11px] text-white outline-none focus:border-blue-500"
                />
                <span className="text-[10px] text-[#9ca3af]">px</span>
              </div>
            </div>

            {/* 1-Click Image Trace to Vector (for Raster / PSD / PNG Layers) */}
            {props.isImage && (
              <div className="space-y-1.5 rounded-md border border-purple-500/40 bg-purple-500/10 p-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-purple-300">
                    <Sparkles className="h-3 w-3" /> Convert to Vector
                  </span>
                  {isTracing && <Loader2 className="h-3 w-3 animate-spin text-purple-300" />}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isTracing}
                    onClick={() => onVectorizeImage('bw')}
                    className="rounded border border-purple-500/40 bg-[#1e1e1e] px-2 py-1 text-[10px] font-medium text-white hover:bg-purple-600 disabled:opacity-50"
                  >
                    Logo (B&W)
                  </button>
                  <button
                    type="button"
                    disabled={isTracing}
                    onClick={() => onVectorizeImage('color')}
                    className="rounded border border-purple-500/40 bg-purple-600 px-2 py-1 text-[10px] font-medium text-white hover:bg-purple-500 disabled:opacity-50"
                  >
                    Multi-Color
                  </button>
                </div>
              </div>
            )}

            {/* Quick Align to Artboard */}
            <div className="flex items-center justify-between border-t border-[#383838] pt-2">
              <span className="text-[10px] text-[#9ca3af]">Align</span>
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={() => onAlign('left')} title="Align Left" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignStartVertical className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => onAlign('centerH')} title="Center Horizontal" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignCenterVertical className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => onAlign('right')} title="Align Right" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignEndVertical className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => onAlign('top')} title="Align Top" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignStartHorizontal className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => onAlign('centerV')} title="Middle Vertical" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignCenterHorizontal className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => onAlign('bottom')} title="Align Bottom" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignEndHorizontal className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CHARACTER (Typography) */}
        {activeTab === 'character' && (
          <div className="space-y-2.5 p-3">
            {!props.isText && (
              <p className="rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1.5 text-[10px] text-[#9ca3af]">
                Pilih layer teks (atau tekan <span className="font-mono text-white">T</span>) untuk mengatur tipografi.
              </p>
            )}

            {/* Font Family + Add Google Font */}
            <div className="flex items-center gap-1.5">
              {addingFont ? (
                <input
                  autoFocus
                  type="text"
                  placeholder="Ketik nama Google Font..."
                  value={fontQuery}
                  onChange={(e) => setFontQuery(e.target.value)}
                  onBlur={() => {
                    if (fontQuery.trim()) onAddCustomFont(fontQuery.trim());
                    setAddingFont(false);
                    setFontQuery('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (fontQuery.trim()) onAddCustomFont(fontQuery.trim());
                      setAddingFont(false);
                      setFontQuery('');
                    }
                    if (e.key === 'Escape') {
                      setAddingFont(false);
                      setFontQuery('');
                    }
                  }}
                  className="flex-1 rounded border border-blue-500 bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none"
                />
              ) : (
                <>
                  <select
                    value={props.fontFamily}
                    onChange={(e) => onApplyTextStyle('fontFamily', e.target.value)}
                    className="flex-1 rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none focus:border-blue-500"
                  >
                    {availableFonts.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingFont(true)}
                    title="Muat Google Font lain"
                    className="rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 font-mono text-[10px] text-blue-400 hover:bg-[#333]"
                  >
                    +G
                  </button>
                </>
              )}
            </div>

            {/* Weight & Size */}
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={props.fontWeight}
                onChange={(e) => onApplyTextStyle('fontWeight', e.target.value)}
                className="rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none focus:border-blue-500"
              >
                <option value="300">Light</option>
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">SemiBold</option>
                <option value="700">Bold</option>
                <option value="800">ExtraBold</option>
              </select>
              <label className="flex items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1">
                <span className="text-[10px] text-[#9ca3af]">Size</span>
                <input
                  type="number"
                  min={6}
                  max={300}
                  value={props.fontSize}
                  onChange={(e) => onApplyTextStyle('fontSize', parseFloat(e.target.value) || 12)}
                  className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                />
              </label>
            </div>

            {/* Leading (Line Height) & Tracking (Letter Spacing) */}
            <div className="grid grid-cols-2 gap-1.5">
              <label title="Line Height (Leading)" className="flex items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1">
                <span className="text-[10px] text-[#9ca3af]">Lead</span>
                <input
                  type="number"
                  min={0.7}
                  max={3}
                  step="0.05"
                  value={props.lineHeight}
                  onChange={(e) => onApplyTextStyle('lineHeight', parseFloat(e.target.value) || 1.16)}
                  className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                />
              </label>
              <label title="Letter Spacing (Tracking)" className="flex items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1">
                <span className="text-[10px] text-[#9ca3af]">Track</span>
                <input
                  type="number"
                  min={-200}
                  max={800}
                  step="10"
                  value={props.charSpacing}
                  onChange={(e) => onApplyTextStyle('charSpacing', parseFloat(e.target.value) || 0)}
                  className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                />
              </label>
            </div>

            {/* Style Toggles & Text Alignment */}
            <div className="flex items-center justify-between border-t border-[#383838] pt-2">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onApplyTextStyle('fontWeight', props.fontWeight === '700' ? '400' : '700')}
                  title="Bold"
                  className={`rounded p-1.5 ${props.fontWeight === '700' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onApplyTextStyle('fontStyle', props.fontStyle === 'italic' ? '' : 'italic')}
                  title="Italic"
                  className={`rounded p-1.5 ${props.fontStyle === 'italic' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onApplyTextStyle('underline', !props.underline)}
                  title="Underline"
                  className={`rounded p-1.5 ${props.underline ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleUppercase}
                  title="Toggle ALL CAPS"
                  className="rounded px-1.5 py-1 font-mono text-[10px] font-bold text-[#9ca3af] hover:bg-[#333] hover:text-white"
                >
                  TT
                </button>
              </div>

              <div className="flex items-center gap-0.5">
                {([
                  ['left', AlignLeft],
                  ['center', AlignCenter],
                  ['right', AlignRight],
                  ['justify', AlignJustify],
                ] as const).map(([alignKey, Icon]) => (
                  <button
                    key={alignKey}
                    type="button"
                    onClick={() => onApplyTextStyle('textAlign', alignKey)}
                    title={`Align ${alignKey}`}
                    className={`rounded p-1.5 ${props.textAlign === alignKey ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SWATCHES */}
        {activeTab === 'swatches' && (
          <div className="space-y-2.5 p-3">
            <div className="flex items-center justify-between text-[10px] text-[#9ca3af]">
              <span>Klik = Fill · Alt+Klik = Stroke</span>
              <button
                type="button"
                onClick={() => {
                  if (!swatches.includes(props.fill)) {
                    setSwatches((prev) => [props.fill, ...prev]);
                  }
                }}
                title="Simpan warna Fill saat ini ke Swatches"
                className="flex items-center gap-0.5 rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 text-white hover:bg-[#333]"
              >
                <Plus className="h-3 w-3" /> Save
              </button>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {swatches.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={`${hex.toUpperCase()} (Klik = Fill, Alt+Klik = Stroke)`}
                  onClick={(e) => {
                    if (e.altKey) onApplyStyle('stroke', hex);
                    else onApplyStyle('fill', hex);
                  }}
                  className="h-7 w-full rounded border border-white/15 shadow-sm transition hover:scale-105 hover:border-white"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* BOTTOM LAYERS PANEL (Photoshop Style: Blend Mode + Opacity + Layer Stack) */}
      <section className="flex min-h-0 flex-1 flex-col">
        <div className="flex h-7 items-center justify-between border-b border-[#383838] bg-[#232323] px-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">Layers</span>
          <span className="font-mono text-[10px] text-[#9ca3af]">{layers.length}</span>
        </div>

        {/* Blend Mode & Opacity Bar */}
        <div className="flex items-center gap-2 border-b border-[#383838] bg-[#252525] px-2.5 py-1.5">
          <select
            value={props.blendMode}
            onChange={(e) => onApplyStyle('globalCompositeOperation', e.target.value)}
            title="Layer Blend Mode"
            className="w-24 rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 text-[11px] text-white outline-none focus:border-blue-500"
          >
            {BLEND_MODES.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <div className="flex flex-1 items-center gap-1.5">
            <span className="text-[10px] text-[#9ca3af]">Op</span>
            <input
              type="range"
              min={0}
              max={100}
              value={props.opacity}
              onChange={(e) => onApplyStyle('opacity', Number(e.target.value) / 100)}
              className="h-1 flex-1 accent-blue-500"
            />
            <span className="w-8 text-right font-mono text-[10px] text-white">{props.opacity}%</span>
          </div>
        </div>

        {/* Layer Stack List */}
        <div className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
          {layers.map((layer) => {
            const isActive = layer.id === activeId;
            return (
              <div
                key={layer.id}
                onClick={() => onSelectLayer(layer.id)}
                className={`flex cursor-pointer items-center gap-1.5 rounded py-1.5 pr-2 text-[11px] transition ${
                  layer.isClipped ? 'pl-4' : 'pl-2'
                } ${isActive ? 'bg-blue-600 text-white' : 'hover:bg-[#333]'}`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLayerVisible(layer.id);
                  }}
                  className="opacity-75 hover:opacity-100"
                >
                  {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-40" />}
                </button>
                {layer.isClipped && (
                  <span title="Clipped to layer below (⌥⌘G)">
                    <CornerDownRight className={`h-3 w-3 shrink-0 ${isActive ? 'text-cyan-200' : 'text-cyan-400'}`} />
                  </span>
                )}
                {renderLayerIcon(layer.type)}
                {renamingId === layer.id ? (
                  <input
                    autoFocus
                    type="text"
                    value={renamingVal}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenamingVal(e.target.value)}
                    onBlur={() => {
                      onRenameLayer(layer.id, renamingVal);
                      setRenamingId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onRenameLayer(layer.id, renamingVal);
                        setRenamingId(null);
                      }
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 rounded border border-blue-400 bg-[#1e1e1e] px-1 py-0.5 text-[11px] text-white outline-none"
                  />
                ) : (
                  <span
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setRenamingId(layer.id);
                      setRenamingVal(layer.name);
                    }}
                    title="Double-click untuk rename layer"
                    className={`flex-1 truncate ${layer.visible ? '' : 'line-through opacity-50'}`}
                  >
                    {layer.name}
                  </span>
                )}
                {layer.hasFx && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLayer(layer.id);
                      onOpenLayerStyle();
                    }}
                    title="Edit Layer Style (fx)"
                    className={`rounded px-1 font-serif text-[10px] font-bold italic ${
                      isActive ? 'bg-white/20 text-white' : 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30'
                    }`}
                  >
                    fx
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLayerLock(layer.id);
                  }}
                  className="opacity-50 hover:opacity-100"
                >
                  {layer.locked ? <Lock className="h-3 w-3 text-amber-300" /> : <Unlock className="h-3 w-3" />}
                </button>
              </div>
            );
          })}
        </div>

        {/* Layers Footer Action Bar */}
        <div className="flex h-8 items-center justify-between border-t border-[#383838] bg-[#232323] px-2">
          <div className="flex gap-0.5">
            <button type="button" onClick={() => onArrange('front')} title="Bring to Front (Shift+Cmd+])" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><ArrowUpToLine className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => onArrange('forward')} title="Bring Forward (Cmd+])" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => onArrange('backward')} title="Send Backward (Cmd+[)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><ArrowDown className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => onArrange('back')} title="Send to Back (Shift+Cmd+[)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><ArrowDownToLine className="h-3.5 w-3.5" /></button>
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" onClick={onOpenLayerStyle} title="Layer Style (fx): Drop Shadow, Outer Glow, Stroke, Color Overlay" className="rounded px-1.5 py-1 font-serif text-[11px] font-bold italic text-blue-400 hover:bg-[#333] hover:text-white">fx</button>
            <button type="button" onClick={onToggleClippingMask} title="Create / Release Clipping Mask (⌥⌘G)" className="rounded p-1.5 text-cyan-400 hover:bg-[#333] hover:text-white"><CornerDownRight className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={onToggleLayerMask} title="Add / Remove Layer Mask" className="rounded p-1.5 text-gray-300 hover:bg-[#333] hover:text-white"><svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="8" cy="8" r="2.6" fill="currentColor"/></svg></button>
            <button type="button" onClick={onGroup} title="Group Selected (Cmd+G)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Group className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={onDuplicate} title="Duplicate Layer (Cmd+J)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Copy className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={onDelete} title="Delete Layer" className="rounded p-1.5 text-[#9ca3af] hover:bg-red-500/20 hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      </section>
    </aside>
  );
}
