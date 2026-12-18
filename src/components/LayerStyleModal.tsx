import { useState } from 'react';
import { X, Sparkles, RotateCcw } from 'lucide-react';
import { createDefaultFx, type LayerFxState } from '../canvas/layerStyles';

interface LayerStyleModalProps {
  open: boolean;
  layerName: string;
  fx: LayerFxState;
  onChange: (next: LayerFxState) => void;
  onClose: () => void;
}

type FxSection = 'dropShadow' | 'outerGlow' | 'stroke' | 'colorOverlay';

export function LayerStyleModal({
  open,
  layerName,
  fx,
  onChange,
  onClose,
}: LayerStyleModalProps) {
  const [section, setSection] = useState<FxSection>('dropShadow');

  if (!open) return null;

  const updateDropShadow = (patch: Partial<LayerFxState['dropShadow']>) => {
    const nextEnabled = patch.enabled ?? fx.dropShadow.enabled;
    onChange({
      ...fx,
      dropShadow: { ...fx.dropShadow, ...patch },
      outerGlow: nextEnabled ? { ...fx.outerGlow, enabled: false } : fx.outerGlow,
    });
  };

  const updateOuterGlow = (patch: Partial<LayerFxState['outerGlow']>) => {
    const nextEnabled = patch.enabled ?? fx.outerGlow.enabled;
    onChange({
      ...fx,
      outerGlow: { ...fx.outerGlow, ...patch },
      dropShadow: nextEnabled ? { ...fx.dropShadow, enabled: false } : fx.dropShadow,
    });
  };

  const updateStroke = (patch: Partial<LayerFxState['stroke']>) => {
    onChange({ ...fx, stroke: { ...fx.stroke, ...patch } });
  };

  const updateOverlay = (patch: Partial<LayerFxState['colorOverlay']>) => {
    onChange({ ...fx, colorOverlay: { ...fx.colorOverlay, ...patch } });
  };

  const navItems: Array<{ id: FxSection; label: string; enabled: boolean; toggle: (v: boolean) => void }> = [
    { id: 'dropShadow', label: 'Drop Shadow', enabled: fx.dropShadow.enabled, toggle: (v) => updateDropShadow({ enabled: v }) },
    { id: 'outerGlow', label: 'Outer Glow', enabled: fx.outerGlow.enabled, toggle: (v) => updateOuterGlow({ enabled: v }) },
    { id: 'stroke', label: 'Stroke', enabled: fx.stroke.enabled, toggle: (v) => updateStroke({ enabled: v }) },
    { id: 'colorOverlay', label: 'Color Overlay', enabled: fx.colorOverlay.enabled, toggle: (v) => updateOverlay({ enabled: v }) },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#3e3e3e] bg-[#282828] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#383838] bg-[#232323] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-blue-600/25 font-serif text-[11px] font-bold italic text-blue-400">
              fx
            </span>
            <div>
              <p className="text-xs font-semibold text-white">Layer Style</p>
              <p className="max-w-[240px] truncate font-mono text-[10px] text-[#9ca3af]">{layerName}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-[#9ca3af] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Photoshop Split Body: Left Effect List + Right Controls */}
        <div className="flex min-h-[250px]">
          <aside className="w-40 shrink-0 space-y-1 border-r border-[#383838] bg-[#222222] p-2">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[11px] transition ${
                    active ? 'bg-blue-600 text-white' : 'text-[#e5e5e5] hover:bg-[#333]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      item.toggle(e.target.checked);
                      setSection(item.id);
                    }}
                    className="accent-blue-400"
                  />
                  <span className="truncate font-medium">{item.label}</span>
                </div>
              );
            })}
          </aside>

          <div className="flex-1 space-y-3 p-4 text-[11px]">
            {section === 'dropShadow' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Drop Shadow</span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-[#9ca3af]">
                    <input
                      type="checkbox"
                      checked={fx.dropShadow.enabled}
                      onChange={(e) => updateDropShadow({ enabled: e.target.checked })}
                      className="accent-blue-500"
                    />
                    Aktif
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9ca3af]">Shadow Color</span>
                  <input
                    type="color"
                    value={fx.dropShadow.color}
                    onChange={(e) => updateDropShadow({ enabled: true, color: e.target.value })}
                    className="h-6 w-10 cursor-pointer rounded border border-[#4a4a4a]"
                  />
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Opacity</span>
                    <span className="font-mono text-white">{fx.dropShadow.opacity}%</span>
                  </div>
                  <input
                    type="range" min={0} max={100}
                    value={fx.dropShadow.opacity}
                    onChange={(e) => updateDropShadow({ enabled: true, opacity: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Angle</span>
                    <span className="font-mono text-white">{fx.dropShadow.angle}°</span>
                  </div>
                  <input
                    type="range" min={0} max={360}
                    value={fx.dropShadow.angle}
                    onChange={(e) => updateDropShadow({ enabled: true, angle: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Distance</span>
                    <span className="font-mono text-white">{fx.dropShadow.distance} px</span>
                  </div>
                  <input
                    type="range" min={0} max={60}
                    value={fx.dropShadow.distance}
                    onChange={(e) => updateDropShadow({ enabled: true, distance: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Size / Blur</span>
                    <span className="font-mono text-white">{fx.dropShadow.blur} px</span>
                  </div>
                  <input
                    type="range" min={0} max={80}
                    value={fx.dropShadow.blur}
                    onChange={(e) => updateDropShadow({ enabled: true, blur: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
              </>
            )}

            {section === 'outerGlow' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Outer Glow</span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-[#9ca3af]">
                    <input
                      type="checkbox"
                      checked={fx.outerGlow.enabled}
                      onChange={(e) => updateOuterGlow({ enabled: e.target.checked })}
                      className="accent-blue-500"
                    />
                    Aktif
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9ca3af]">Glow Color</span>
                  <input
                    type="color"
                    value={fx.outerGlow.color}
                    onChange={(e) => updateOuterGlow({ enabled: true, color: e.target.value })}
                    className="h-6 w-10 cursor-pointer rounded border border-[#4a4a4a]"
                  />
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Opacity</span>
                    <span className="font-mono text-white">{fx.outerGlow.opacity}%</span>
                  </div>
                  <input
                    type="range" min={0} max={100}
                    value={fx.outerGlow.opacity}
                    onChange={(e) => updateOuterGlow({ enabled: true, opacity: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Glow Size / Blur</span>
                    <span className="font-mono text-white">{fx.outerGlow.blur} px</span>
                  </div>
                  <input
                    type="range" min={0} max={80}
                    value={fx.outerGlow.blur}
                    onChange={(e) => updateOuterGlow({ enabled: true, blur: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
              </>
            )}

            {section === 'stroke' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Stroke (Outline)</span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-[#9ca3af]">
                    <input
                      type="checkbox"
                      checked={fx.stroke.enabled}
                      onChange={(e) => updateStroke({ enabled: e.target.checked })}
                      className="accent-blue-500"
                    />
                    Aktif
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9ca3af]">Stroke Color</span>
                  <input
                    type="color"
                    value={fx.stroke.color}
                    onChange={(e) => updateStroke({ enabled: true, color: e.target.value })}
                    className="h-6 w-10 cursor-pointer rounded border border-[#4a4a4a]"
                  />
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Size</span>
                    <span className="font-mono text-white">{fx.stroke.width} px</span>
                  </div>
                  <input
                    type="range" min={0.5} max={30} step={0.5}
                    value={fx.stroke.width}
                    onChange={(e) => updateStroke({ enabled: true, width: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
              </>
            )}

            {section === 'colorOverlay' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Color Overlay</span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-[#9ca3af]">
                    <input
                      type="checkbox"
                      checked={fx.colorOverlay.enabled}
                      onChange={(e) => updateOverlay({ enabled: e.target.checked })}
                      className="accent-blue-500"
                    />
                    Aktif
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9ca3af]">Overlay Color</span>
                  <input
                    type="color"
                    value={fx.colorOverlay.color}
                    onChange={(e) => updateOverlay({ enabled: true, color: e.target.value })}
                    className="h-6 w-10 cursor-pointer rounded border border-[#4a4a4a]"
                  />
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9ca3af]">
                    <span>Opacity</span>
                    <span className="font-mono text-white">{fx.colorOverlay.opacity}%</span>
                  </div>
                  <input
                    type="range" min={0} max={100}
                    value={fx.colorOverlay.opacity}
                    onChange={(e) => updateOverlay({ enabled: true, opacity: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                </label>
                <p className="text-[10px] text-[#9ca3af]">
                  Berfungsi di layer vektor maupun gambar PNG/PSD (tint overlay).
                </p>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#383838] bg-[#232323] px-4 py-2.5">
          <button
            type="button"
            onClick={() => onChange(createDefaultFx())}
            className="flex items-center gap-1 rounded border border-[#383838] bg-[#1e1e1e] px-2.5 py-1 text-[11px] text-[#9ca3af] hover:bg-[#333] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" /> Reset fx
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 rounded bg-blue-600 px-3.5 py-1 text-[11px] font-medium text-white hover:bg-blue-500"
          >
            <Sparkles className="h-3 w-3" /> Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
