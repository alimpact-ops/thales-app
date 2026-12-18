import { useEffect, useRef, useState, useCallback } from 'react';
import { fabric } from 'fabric';
import {
  MousePointer2, Type, Square, RectangleHorizontal, Circle, Minus,
  Undo2, Redo2, Scan, Grid3X3, Eye, EyeOff, Lock, Unlock,
  Copy, Trash2, ArrowUp, ArrowDown, Group, Ungroup
} from 'lucide-react';
import { mmToPx, pxToMM } from './core/units';
import { PRINT_PRESETS } from './core/presets';
import { attachSmartSnapping, type SnapGuide } from './canvas/snapping';
import type { ToolType } from './types/document';

type TaggedObject = fabric.Object & { id?: string; customName?: string };

export default function App() {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const snapGuidesRef = useRef<SnapGuide[]>([]);
  const layerCounterRef = useRef(1);

  const [docWidthMM, setDocWidthMM] = useState(105);
  const [docHeightMM, setDocHeightMM] = useState(60);
  const [presetKey, setPresetKey] = useState('label_105x60');
  const [showBleed, setShowBleed] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [layers, setLayers] = useState<TaggedObject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [props, setProps] = useState({
    type: 'None',
    x: '0.0', y: '0.0', w: '0.0', h: '0.0',
    angle: 0, opacity: 100, fill: '#1e293b', stroke: '#000000', strokeWidth: 0,
  });

  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);
  const restoringRef = useRef(false);
  const spaceRef = useRef(false);
  const panningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  const refreshLayers = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    setLayers((c.getObjects() as TaggedObject[]).slice().reverse());
    const act = c.getActiveObject() as TaggedObject | null;
    setActiveId(act?.id ?? null);
  }, []);

  const syncProps = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const obj = c.getActiveObject();
    if (!obj) {
      setProps((p) => ({ ...p, type: 'None' }));
      return;
    }
    const fill = typeof obj.fill === 'string' && obj.fill.startsWith('#') ? obj.fill : '#000000';
    const stroke = typeof obj.stroke === 'string' && obj.stroke.startsWith('#') ? obj.stroke : '#000000';
    setProps({
      type: (obj.type || 'object').toUpperCase(),
      x: pxToMM(obj.left ?? 0).toFixed(1),
      y: pxToMM(obj.top ?? 0).toFixed(1),
      w: pxToMM(obj.getScaledWidth()).toFixed(1),
      h: pxToMM(obj.getScaledHeight()).toFixed(1),
      angle: Math.round(obj.angle ?? 0),
      opacity: Math.round((obj.opacity ?? 1) * 100),
      fill,
      stroke,
      strokeWidth: obj.strokeWidth ?? 0,
    });
  }, []);

  const saveHistory = useCallback(() => {
    const c = fabricRef.current;
    if (!c || restoringRef.current) return;
    const json = JSON.stringify(c.toJSON(['customName', 'id']));
    historyRef.current = historyRef.current.slice(0, historyIdxRef.current + 1);
    historyRef.current.push(json);
    if (historyRef.current.length > 40) historyRef.current.shift();
    historyIdxRef.current = historyRef.current.length - 1;
  }, []);

  const fitToScreen = useCallback(() => {
    const vp = viewportRef.current;
    const c = fabricRef.current;
    if (!vp || !c) return;
    const pad = 72;
    const vw = Math.max(100, vp.clientWidth - pad);
    const vh = Math.max(100, vp.clientHeight - pad);
    const nextZoom = Math.max(0.1, Math.min(vw / c.getWidth(), vh / c.getHeight(), 4));
    setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!canvasElRef.current) return;
    const canvas = new fabric.Canvas(canvasElRef.current, {
      width: mmToPx(105),
      height: mmToPx(60),
      backgroundColor: '#ffffff',
      preserveObjectStacking: true,
      selectionColor: 'rgba(59,130,246,0.15)',
      selectionBorderColor: '#3b82f6',
      selectionLineWidth: 1,
    });
    fabricRef.current = canvas;

    attachSmartSnapping(canvas, (guides) => {
      snapGuidesRef.current = guides;
      canvas.renderAll();
    });

    canvas.on('selection:created', () => { syncProps(); refreshLayers(); });
    canvas.on('selection:updated', () => { syncProps(); refreshLayers(); });
    canvas.on('selection:cleared', () => { syncProps(); refreshLayers(); });
    canvas.on('object:modified', () => { syncProps(); refreshLayers(); saveHistory(); });
    canvas.on('object:moving', syncProps);
    canvas.on('object:scaling', syncProps);
    canvas.on('object:rotating', syncProps);

    saveHistory();
    fitToScreen();
    window.addEventListener('resize', fitToScreen);
    return () => {
      window.removeEventListener('resize', fitToScreen);
      canvas.dispose();
    };
  }, [fitToScreen, refreshLayers, saveHistory, syncProps]);

  useEffect(() => {
    const c = fabricRef.current;
    if (!c) return;
    const onAfterRender = () => {
      const ctx = c.getContext();
      const w = c.getWidth();
      const h = c.getHeight();
      ctx.save();
      if (showGrid) {
        const step = mmToPx(5);
        ctx.strokeStyle = 'rgba(0,0,0,0.06)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
        for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
        ctx.stroke();
      }
      if (showBleed) {
        const bleed = mmToPx(3);
        ctx.strokeStyle = 'rgba(239,68,68,0.6)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(bleed, bleed, Math.max(0, w - bleed * 2), Math.max(0, h - bleed * 2));
        const safe = mmToPx(5);
        ctx.strokeStyle = 'rgba(14,165,233,0.65)';
        ctx.setLineDash([2, 3]);
        ctx.strokeRect(safe, safe, Math.max(0, w - safe * 2), Math.max(0, h - safe * 2));
      }
      if (snapGuidesRef.current.length > 0) {
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        snapGuidesRef.current.forEach((g) => {
          ctx.beginPath();
          if (g.x !== undefined) { ctx.moveTo(g.x, 0); ctx.lineTo(g.x, h); }
          if (g.y !== undefined) { ctx.moveTo(0, g.y); ctx.lineTo(w, g.y); }
          ctx.stroke();
        });
      }
      ctx.restore();
    };
    c.on('after:render', onAfterRender);
    c.renderAll();
    return () => { c.off('after:render', onAfterRender); };
  }, [showBleed, showGrid]);

  const tagObj = (obj: fabric.Object, label: string): TaggedObject => {
    const t = obj as TaggedObject;
    t.id = `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    t.customName = `${label} ${layerCounterRef.current++}`;
    return t;
  };

  const addText = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.IText('Double-click to edit', {
      left: c.getWidth() / 2 - 60, top: c.getHeight() / 2 - 12,
      fontFamily: 'Inter', fontSize: 18, fill: '#0f172a',
    }), 'Text');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [refreshLayers, saveHistory, syncProps]);

  const addRect = useCallback((rounded = false) => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.Rect({
      left: c.getWidth() / 2 - 35, top: c.getHeight() / 2 - 25,
      width: 70, height: 50, rx: rounded ? 8 : 0, ry: rounded ? 8 : 0, fill: '#3b82f6',
    }), rounded ? 'Rounded Rect' : 'Rect');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [refreshLayers, saveHistory, syncProps]);

  const addCircle = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.Circle({
      left: c.getWidth() / 2 - 25, top: c.getHeight() / 2 - 25, radius: 25, fill: '#10b981',
    }), 'Circle');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [refreshLayers, saveHistory, syncProps]);

  const addLine = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.Line([0, 0, 80, 0], {
      left: c.getWidth() / 2 - 40, top: c.getHeight() / 2, stroke: '#0f172a', strokeWidth: 2,
    }), 'Line');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [refreshLayers, saveHistory, syncProps]);

  const undo = useCallback(() => {
    const c = fabricRef.current;
    if (!c || historyIdxRef.current <= 0) return;
    restoringRef.current = true;
    historyIdxRef.current -= 1;
    c.loadFromJSON(historyRef.current[historyIdxRef.current], () => {
      c.renderAll(); refreshLayers(); syncProps(); restoringRef.current = false;
    });
  }, [refreshLayers, syncProps]);

  const redo = useCallback(() => {
    const c = fabricRef.current;
    if (!c || historyIdxRef.current >= historyRef.current.length - 1) return;
    restoringRef.current = true;
    historyIdxRef.current += 1;
    c.loadFromJSON(historyRef.current[historyIdxRef.current], () => {
      c.renderAll(); refreshLayers(); syncProps(); restoringRef.current = false;
    });
  }, [refreshLayers, syncProps]);

  const groupSelected = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const active = c.getActiveObject();
    if (!active || active.type !== 'activeSelection') return;
    const grp = (active as fabric.ActiveSelection).toGroup();
    tagObj(grp, 'Group');
    c.requestRenderAll();
    refreshLayers(); syncProps(); saveHistory();
  }, [refreshLayers, saveHistory, syncProps]);

  const ungroupSelected = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const active = c.getActiveObject();
    if (!active || active.type !== 'group') return;
    (active as fabric.Group).toActiveSelection();
    c.requestRenderAll();
    refreshLayers(); syncProps(); saveHistory();
  }, [refreshLayers, saveHistory, syncProps]);

  const duplicateSelected = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = c.getActiveObject() as TaggedObject | null; if (!obj) return;
    obj.clone((cloned: fabric.Object) => {
      cloned.set({ left: (obj.left ?? 0) + 12, top: (obj.top ?? 0) + 12 });
      tagObj(cloned, `${obj.customName || 'Layer'} Copy`);
      c.add(cloned); c.setActiveObject(cloned); c.renderAll();
      refreshLayers(); saveHistory();
    });
  }, [refreshLayers, saveHistory]);

  const deleteSelected = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const active = c.getActiveObject(); if (!active) return;
    if (active.type === 'activeSelection') {
      (active as fabric.ActiveSelection).forEachObject((o) => c.remove(o));
    } else {
      c.remove(active);
    }
    c.discardActiveObject().renderAll();
    refreshLayers(); saveHistory();
  }, [refreshLayers, saveHistory]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName.toLowerCase();
      const activeObj = fabricRef.current?.getActiveObject() as fabric.IText | undefined;
      const isTyping = tag === 'input' || tag === 'textarea' || Boolean(activeObj?.isEditing);
      if (e.code === 'Space' && !isTyping) spaceRef.current = true;
      if (isTyping) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); e.shiftKey ? ungroupSelected() : groupSelected(); return; }
      if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); duplicateSelected(); return; }
      if (mod && e.key === '0') { e.preventDefault(); fitToScreen(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { deleteSelected(); return; }
      if (e.key.toLowerCase() === 'v') setActiveTool('select');
      if (e.key.toLowerCase() === 't') addText();
      if (e.key.toLowerCase() === 'u') addRect(false);
      if (e.key.toLowerCase() === 'o') addCircle();
      if (e.key.toLowerCase() === 'l') addLine();
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.code === 'Space') spaceRef.current = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, [addCircle, addLine, addRect, addText, deleteSelected, duplicateSelected, fitToScreen, groupSelected, redo, undo, ungroupSelected]);

  const applyPreset = (key: string) => {
    const p = PRINT_PRESETS.find((x) => x.key === key);
    const c = fabricRef.current;
    if (!p || !c) return;
    setPresetKey(key);
    setDocWidthMM(p.widthMM);
    setDocHeightMM(p.heightMM);
    c.setWidth(mmToPx(p.widthMM));
    c.setHeight(mmToPx(p.heightMM));
    c.renderAll();
    setTimeout(fitToScreen, 20);
  };

  const applyPropMM = (field: 'x' | 'y' | 'w' | 'h', val: string) => {
    const c = fabricRef.current; const obj = c?.getActiveObject();
    const num = parseFloat(val);
    if (!c || !obj || Number.isNaN(num)) return;
    if (field === 'x') obj.set('left', mmToPx(num));
    if (field === 'y') obj.set('top', mmToPx(num));
    if (field === 'w' && num > 0) obj.scaleToWidth(mmToPx(num));
    if (field === 'h' && num > 0) obj.scaleToHeight(mmToPx(num));
    obj.setCoords(); c.renderAll(); syncProps(); saveHistory();
  };

  const applyStyle = (field: 'fill' | 'stroke' | 'strokeWidth' | 'angle' | 'opacity', val: string | number) => {
    const c = fabricRef.current; const obj = c?.getActiveObject();
    if (!c || !obj) return;
    obj.set(field, val);
    c.renderAll(); syncProps(); saveHistory();
  };

  const rulerTicksX = Array.from({ length: Math.floor(docWidthMM / 10) + 1 }, (_, i) => i * 10);
  const rulerTicksY = Array.from({ length: Math.floor(docHeightMM / 10) + 1 }, (_, i) => i * 10);

  return (
    <div className="flex h-screen w-screen flex-col bg-[#1a1a1a] text-xs text-[#e5e5e5] select-none">
      {/* Top Bar */}
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-[#383838] bg-[#282828] px-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 border-r border-[#383838] pr-2.5 text-sm font-semibold text-white">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-[11px] font-bold">Th</span>
            <span>THALES</span>
          </div>
          <select
            value={presetKey}
            onChange={(e) => applyPreset(e.target.value)}
            className="rounded border border-[#383838] bg-[#1e1e1e] px-2 py-0.5 text-[11px] text-white outline-none focus:border-blue-500"
          >
            {PRINT_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button onClick={undo} title="Undo (Cmd+Z)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Undo2 className="h-3.5 w-3.5" /></button>
          <button onClick={redo} title="Redo (Cmd+Shift+Z)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Redo2 className="h-3.5 w-3.5" /></button>
          <div className="mx-1 h-4 w-px bg-[#383838]" />
          <button onClick={groupSelected} title="Group (Cmd+G)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Group className="h-3.5 w-3.5" /></button>
          <button onClick={ungroupSelected} title="Ungroup (Cmd+Shift+G)" className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Ungroup className="h-3.5 w-3.5" /></button>
          <div className="mx-1 h-4 w-px bg-[#383838]" />
          <button onClick={() => setShowBleed((v) => !v)} className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${showBleed ? 'border-blue-500/40 bg-blue-600/20 text-blue-400' : 'border-[#383838] bg-[#1e1e1e] text-[#9ca3af]'}`}>
            <Scan className="h-3 w-3" /> Bleed & Safe
          </button>
          <button onClick={() => setShowGrid((v) => !v)} className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${showGrid ? 'border-blue-500/40 bg-blue-600/20 text-blue-400' : 'border-[#383838] bg-[#1e1e1e] text-[#9ca3af]'}`}>
            <Grid3X3 className="h-3 w-3" /> Grid
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-[#9ca3af]">{docWidthMM} × {docHeightMM} mm</span>
          <div className="flex items-center rounded border border-[#383838] bg-[#1e1e1e]">
            <button onClick={() => setZoom((z) => Math.max(0.1, z - 0.15))} className="px-1.5 py-0.5 text-[#9ca3af] hover:bg-[#333] hover:text-white">−</button>
            <span className="min-w-[44px] text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(6, z + 0.15))} className="px-1.5 py-0.5 text-[#9ca3af] hover:bg-[#333] hover:text-white">+</button>
          </div>
          <button onClick={fitToScreen} className="rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] hover:bg-[#333]">Fit</button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Toolbar */}
        <aside className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-[#383838] bg-[#282828] py-2">
          <button onClick={() => setActiveTool('select')} title="Move (V)" className={`flex h-8 w-8 items-center justify-center rounded ${activeTool === 'select' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333]'}`}><MousePointer2 className="h-4 w-4" /></button>
          <button onClick={addText} title="Text (T)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Type className="h-4 w-4" /></button>
          <div className="my-1 h-px w-6 bg-[#383838]" />
          <button onClick={() => addRect(false)} title="Rectangle (U)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Square className="h-4 w-4" /></button>
          <button onClick={() => addRect(true)} title="Rounded Rect" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><RectangleHorizontal className="h-4 w-4" /></button>
          <button onClick={addCircle} title="Circle (O)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Circle className="h-4 w-4" /></button>
          <button onClick={addLine} title="Line (L)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Minus className="h-4 w-4 -rotate-45" /></button>
          <div className="mt-auto text-center font-mono text-[9px] text-[#6b7280]">Space<br />Pan</div>
        </aside>

        {/* Center Viewport with Rulers */}
        <main
          ref={viewportRef}
          onMouseDown={(e) => {
            if (!spaceRef.current) return;
            panningRef.current = true;
            panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
          }}
          onMouseMove={(e) => {
            if (!panningRef.current) return;
            setPan({ x: e.clientX - panStartRef.current.x, y: e.clientY - panStartRef.current.y });
          }}
          onMouseUp={() => { panningRef.current = false; }}
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#1a1a1a]"
          style={{ backgroundImage: 'radial-gradient(#2a2a2a 1px, transparent 1px)', backgroundSize: '20px 20px' }}
        >
          <div className="relative" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}>
            {/* Top Ruler (mm) */}
            <div className="absolute -top-5 left-0 flex h-4 w-full border-b border-[#525252] bg-[#232323]/90">
              {rulerTicksX.map((mm) => (
                <div key={mm} className="absolute bottom-0 flex flex-col items-start" style={{ left: `${mmToPx(mm)}px` }}>
                  <span className="font-mono text-[8px] leading-none text-[#9ca3af] pl-0.5">{mm}</span>
                  <span className="h-1.5 w-px bg-[#737373]" />
                </div>
              ))}
            </div>
            {/* Left Ruler (mm) */}
            <div className="absolute -left-5 top-0 flex h-full w-4 flex-col border-r border-[#525252] bg-[#232323]/90">
              {rulerTicksY.map((mm) => (
                <div key={mm} className="absolute right-0 flex items-center" style={{ top: `${mmToPx(mm)}px` }}>
                  <span className="font-mono text-[8px] leading-none text-[#9ca3af] pr-0.5">{mm}</span>
                  <span className="h-px w-1.5 bg-[#737373]" />
                </div>
              ))}
            </div>
            <div className="shadow-2xl">
              <canvas ref={canvasElRef} />
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-black/50 px-2 py-0.5 font-mono text-[10px] text-[#9ca3af]">
            V Move · T Text · U Rect · O Circle · L Line · Cmd+G Group · Cmd+J Duplicate · Cmd+0 Fit
          </div>
        </main>

        {/* Right Panel: Properties + Layers */}
        <aside className="flex w-64 shrink-0 flex-col border-l border-[#383838] bg-[#282828]">
          <section className="border-b border-[#383838]">
            <div className="flex h-7 items-center justify-between border-b border-[#383838] bg-[#232323] px-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">Properties</span>
              <span className="font-mono text-[10px] text-blue-400">{props.type}</span>
            </div>
            <div className="space-y-2 p-3">
              <div className="grid grid-cols-2 gap-2">
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <label key={k} className="flex items-center rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1">
                    <span className="w-4 text-[10px] uppercase text-[#9ca3af]">{k}</span>
                    <input
                      type="number"
                      step="0.5"
                      value={props[k]}
                      onChange={(e) => applyPropMM(k, e.target.value)}
                      className="w-full bg-transparent text-right font-mono text-[11px] text-white outline-none"
                    />
                    <span className="ml-1 text-[9px] text-[#9ca3af]">mm</span>
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="w-9 text-[10px] text-[#9ca3af]">Fill</span>
                <input type="color" value={props.fill} onChange={(e) => applyStyle('fill', e.target.value)} className="h-6 w-6 cursor-pointer rounded border border-[#4a4a4a]" />
                <input type="text" value={props.fill} onChange={(e) => applyStyle('fill', e.target.value)} className="flex-1 rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-1 font-mono text-[11px] uppercase text-white outline-none" />
              </div>
              <div className="flex items-center gap-2">
                <span className="w-9 text-[10px] text-[#9ca3af]">Opacity</span>
                <input type="range" min={0} max={100} value={props.opacity} onChange={(e) => applyStyle('opacity', Number(e.target.value) / 100)} className="h-1 flex-1 accent-blue-500" />
                <span className="w-8 text-right font-mono text-[10px]">{props.opacity}%</span>
              </div>
            </div>
          </section>

          <section className="flex min-h-0 flex-1 flex-col">
            <div className="flex h-7 items-center justify-between border-b border-[#383838] bg-[#232323] px-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">Layers</span>
              <span className="font-mono text-[10px] text-[#9ca3af]">{layers.length}</span>
            </div>
            <div className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
              {layers.map((obj) => {
                const isActive = obj.id === activeId;
                const isLocked = Boolean(obj.lockMovementX && obj.lockMovementY);
                return (
                  <div
                    key={obj.id}
                    onClick={() => {
                      const c = fabricRef.current;
                      if (!c || isLocked || !obj.visible) return;
                      c.setActiveObject(obj).renderAll();
                      syncProps(); refreshLayers();
                    }}
                    className={`flex cursor-pointer items-center gap-1.5 rounded px-2 py-1.5 text-[11px] ${isActive ? 'bg-blue-600 text-white' : 'hover:bg-[#333]'}`}
                  >
                    <button onClick={(e) => { e.stopPropagation(); obj.visible = !obj.visible; fabricRef.current?.renderAll(); refreshLayers(); }} className="opacity-75 hover:opacity-100">
                      {obj.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-40" />}
                    </button>
                    <span className={`flex-1 truncate ${obj.visible ? '' : 'line-through opacity-50'}`}>{obj.customName || obj.type}</span>
                    <button onClick={(e) => {
                      e.stopPropagation();
                      const next = !isLocked;
                      obj.set({ lockMovementX: next, lockMovementY: next, lockScalingX: next, lockScalingY: next, lockRotation: next, selectable: !next });
                      fabricRef.current?.renderAll(); refreshLayers();
                    }} className="opacity-50 hover:opacity-100">
                      {isLocked ? <Lock className="h-3 w-3 text-amber-300" /> : <Unlock className="h-3 w-3" />}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex h-8 items-center justify-between border-t border-[#383838] bg-[#232323] px-2">
              <div className="flex gap-0.5">
                <button onClick={() => { const c = fabricRef.current; const o = c?.getActiveObject(); if (c && o) { c.bringForward(o); c.renderAll(); refreshLayers(); } }} className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button onClick={() => { const c = fabricRef.current; const o = c?.getActiveObject(); if (c && o) { c.sendBackwards(o); c.renderAll(); refreshLayers(); } }} className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><ArrowDown className="h-3.5 w-3.5" /></button>
              </div>
              <div className="flex gap-0.5">
                <button onClick={duplicateSelected} className="rounded p-1.5 text-[#9ca3af] hover:bg-[#333] hover:text-white"><Copy className="h-3.5 w-3.5" /></button>
                <button onClick={deleteSelected} className="rounded p-1.5 text-[#9ca3af] hover:bg-red-500/20 hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
