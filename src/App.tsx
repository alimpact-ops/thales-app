import { useEffect, useRef, useState, useCallback } from 'react';
import { fabric } from 'fabric';
import {
  MousePointer2, Hand, Search, Pipette, Type, Square, RectangleHorizontal,
  Circle, Minus, ImagePlus, ArrowLeftRight, Undo2, Redo2, Scan, Grid3X3,
  Group, Ungroup,
  FolderUp, CheckCircle2, Download,
  AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal
} from 'lucide-react';
import { mmToPx, pxToMM } from './core/units';
import { GOOGLE_FONTS, loadGoogleFont } from './core/fonts';
import { traceFabricImageToVector, type VectorizeMode } from './core/vectorizer';
import { PRINT_PRESETS } from './core/presets';
import {
  saveAutosave,
  loadAutosave,
  downloadThalesFile,
  parseThalesFile,
} from './core/storage';
import { attachSmartSnapping, type SnapGuide } from './canvas/snapping';
import {
  applyPhotoshopTransformControls,
  attachPhotoshopShiftMove,
} from './canvas/photoshopTransform';
import {
  attachClippingSync,
  syncAllClipPaths,
  toggleClippingMask,
  type ClippableObject,
} from './canvas/clipping';
import {
  addLayerMask,
  hasLayerMask,
  removeLayerMask,
  syncAllLayerMasks,
  type MaskableObject,
} from './canvas/layerMask';
import {
  applyLayerFx,
  createDefaultFx,
  hasActiveFx,
  readLayerFx,
  type LayerFxState,
  type StyledObject,
} from './canvas/layerStyles';
import { LayerStyleModal } from './components/LayerStyleModal';
import { importAssetFile } from './importers/importFile';
import { NewDocModal } from './components/NewDocModal';
import { ExportModal } from './components/ExportModal';
import { TopMenuBar, type MenuGroupDef } from './components/TopMenuBar';
import { DocumentTabs } from './components/DocumentTabs';
import { HomeScreen } from './components/HomeScreen';
import { RightPanel, type InspectorProps } from './components/RightPanel';
import { PhotoshopRulers } from './components/PhotoshopRulers';
import {
  exportCleanSvg,
  exportHighResPng,
  exportHighResWebp,
  exportPrintPdf,
  type PdfExportOptions,
} from './exporters/exportPrint';
import type { ThalesDocument, ToolType } from './types/document';

type TaggedObject = ClippableObject & StyledObject;

interface WorkspaceTab {
  id: string;
  name: string;
  widthMM: number;
  heightMM: number;
  presetKey: string;
  doc: ThalesDocument | null;
}

export default function App() {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const fgInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const clipboardRef = useRef<fabric.Object | null>(null);
  const snapGuidesRef = useRef<SnapGuide[]>([]);
  const renderGuidesRef = useRef(true);
  const layerCounterRef = useRef(1);
  const docIdRef = useRef<string>('doc_default');
  const autosaveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [tabs, setTabs] = useState<WorkspaceTab[]>([
    { id: 'doc_default', name: 'Untitled Print', widthMM: 105, heightMM: 60, presetKey: 'label_105x60', doc: null },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('doc_default');
  const tabsRef = useRef<WorkspaceTab[]>(tabs);
  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  const [docName, setDocName] = useState('Untitled Print');
  const [docWidthMM, setDocWidthMM] = useState(105);
  const [docHeightMM, setDocHeightMM] = useState(60);
  const [presetKey, setPresetKey] = useState('label_105x60');
  const [showBleed, setShowBleed] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [showRulers, setShowRulers] = useState(true);
  const [canvasSelected, setCanvasSelected] = useState(false);
  const [viewportSize, setViewportSize] = useState({ w: 800, h: 600 });
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const [userGuides, setUserGuides] = useState<Array<{ id: string; orientation: 'h' | 'v'; posMM: number }>>([]);
  const [draggingGuide, setDraggingGuide] = useState<{ orientation: 'h' | 'v'; posMM: number } | null>(null);
  const [availableFonts, setAvailableFonts] = useState<string[]>(GOOGLE_FONTS);
  const [addingFont, setAddingFont] = useState(false);
  const [customFontQuery, setCustomFontQuery] = useState('');
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [marqueeRect, setMarqueeRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const [isAltDown, setIsAltDown] = useState(false);
  const [isPanningUI, setIsPanningUI] = useState(false);
  const [fgColor, setFgColor] = useState('#1e293b');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [layers, setLayers] = useState<TaggedObject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [fxModalOpen, setFxModalOpen] = useState(false);
  const [fxDraft, setFxDraft] = useState<LayerFxState>(createDefaultFx);
  const [fxTargetName, setFxTargetName] = useState('Layer');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [isTracing, setIsTracing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [props, setProps] = useState<InspectorProps>({
    type: 'None',
    isText: false,
    isRect: false,
    isImage: false,
    hasFill: true,
    x: '0.0', y: '0.0', w: '0.0', h: '0.0',
    angle: 0, rx: 0, opacity: 100,
    blendMode: 'source-over',
    fill: '#1e293b', stroke: '#000000', strokeWidth: 0,
    fontFamily: 'Inter', fontWeight: '400', fontSize: 18,
    fontStyle: '', underline: false, lineHeight: 1.16, charSpacing: 0, textAlign: 'left',
  });

  const activeToolRef = useRef<ToolType>(activeTool);
  const handActive = activeTool === 'hand' || isSpaceDown;
  const activeCursor = handActive
    ? isPanningUI
      ? 'grabbing'
      : 'grab'
    : activeTool === 'zoom'
      ? isAltDown
        ? 'zoom-out'
        : 'zoom-in'
      : activeTool === 'eyedropper' || activeTool === 'marquee'
        ? 'crosshair'
        : 'default';

  useEffect(() => {
    activeToolRef.current = activeTool;
    const c = fabricRef.current;
    if (!c) return;
    const lockCanvas = handActive || activeTool === 'zoom' || activeTool === 'marquee';
    c.selection = activeTool === 'select' && !isSpaceDown;
    c.skipTargetFind = lockCanvas;
    c.defaultCursor = activeCursor;
    c.hoverCursor = activeTool === 'select' && !isSpaceDown ? 'move' : activeCursor;
    c.moveCursor = activeTool === 'select' && !isSpaceDown ? 'move' : activeCursor;
    c.setCursor(activeCursor);
    const upper = (c as unknown as { upperCanvasEl?: HTMLCanvasElement }).upperCanvasEl;
    if (upper) upper.style.cursor = activeCursor;
  }, [activeCursor, activeTool, handActive, isSpaceDown]);

  useEffect(() => {
    applyPhotoshopTransformControls(zoom, fabricRef.current);
  }, [zoom]);

  const docMetaRef = useRef({ name: docName, widthMM: docWidthMM, heightMM: docHeightMM });
  useEffect(() => {
    docMetaRef.current = { name: docName, widthMM: docWidthMM, heightMM: docHeightMM };
  }, [docName, docWidthMM, docHeightMM]);

  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);
  const restoringRef = useRef(false);
  const spaceRef = useRef(false);
  const panningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const buildDocumentSnapshot = useCallback((): ThalesDocument | null => {
    const c = fabricRef.current;
    if (!c) return null;
    const { name, widthMM, heightMM } = docMetaRef.current;
    return {
      version: '1.0.0',
      id: docIdRef.current,
      name,
      updatedAt: Date.now(),
      artboard: {
        widthMM,
        heightMM,
        bleedMM: 3,
        safeMM: 5,
        backgroundColor: '#ffffff',
      },
      canvasJson: c.toJSON(['customName', 'id', 'clippedToId', 'fxState']) as unknown as Record<string, unknown>,
    };
  }, []);

  const scheduleAutosave = useCallback(() => {
    if (restoringRef.current) return;
    setSaveStatus('saving');
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(async () => {
      const snap = buildDocumentSnapshot();
      if (!snap) return;
      try {
        await saveAutosave(snap);
        setSaveStatus('saved');
      } catch {
        setSaveStatus('saved');
      }
    }, 700);
  }, [buildDocumentSnapshot]);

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
      setProps((p) => ({ ...p, type: 'None', isText: false, isRect: false, isImage: false }));
      return;
    }
    const fill = typeof obj.fill === 'string' && obj.fill.startsWith('#') ? obj.fill : '#000000';
    const stroke = typeof obj.stroke === 'string' && obj.stroke.startsWith('#') ? obj.stroke : '#000000';
    const isText = obj.type === 'i-text' || obj.type === 'text';
    const textObj = isText ? (obj as fabric.IText) : null;

    const isRect = obj.type === 'rect';
    const isImage = obj.type === 'image';
    setProps({
      type: (obj.type || 'object').toUpperCase(),
      isText,
      isRect,
      isImage,
      hasFill: Boolean(obj.fill && obj.fill !== 'transparent'),
      x: pxToMM(obj.left ?? 0).toFixed(1),
      y: pxToMM(obj.top ?? 0).toFixed(1),
      w: pxToMM(obj.getScaledWidth()).toFixed(1),
      h: pxToMM(obj.getScaledHeight()).toFixed(1),
      angle: Math.round(obj.angle ?? 0),
      rx: isRect ? Math.round((obj as fabric.Rect).rx ?? 0) : 0,
      opacity: Math.round((obj.opacity ?? 1) * 100),
      blendMode: obj.globalCompositeOperation || 'source-over',
      fill,
      stroke,
      strokeWidth: obj.strokeWidth ?? 0,
      fontFamily: textObj?.fontFamily || 'Inter',
      fontWeight: String(textObj?.fontWeight || '400'),
      fontSize: Math.round(textObj?.fontSize || 18),
      fontStyle: textObj?.fontStyle || '',
      underline: Boolean(textObj?.underline),
      lineHeight: +(textObj?.lineHeight ?? 1.16).toFixed(2),
      charSpacing: Math.round(textObj?.charSpacing ?? 0),
      textAlign: textObj?.textAlign || 'left',
    });
  }, []);

  const saveHistory = useCallback(() => {
    const c = fabricRef.current;
    if (!c || restoringRef.current) return;
    const json = JSON.stringify(c.toJSON(['customName', 'id', 'clippedToId', 'fxState']));
    historyRef.current = historyRef.current.slice(0, historyIdxRef.current + 1);
    historyRef.current.push(json);
    if (historyRef.current.length > 40) historyRef.current.shift();
    historyIdxRef.current = historyRef.current.length - 1;
    scheduleAutosave();
  }, [scheduleAutosave]);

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

  const loadDocumentIntoCanvas = useCallback(
    (doc: ThalesDocument, toastLabel?: string) => {
      const c = fabricRef.current;
      if (!c) return;
      restoringRef.current = true;
      docIdRef.current = doc.id;
      setDocName(doc.name);
      setDocWidthMM(doc.artboard.widthMM);
      setDocHeightMM(doc.artboard.heightMM);
      docMetaRef.current = {
        name: doc.name,
        widthMM: doc.artboard.widthMM,
        heightMM: doc.artboard.heightMM,
      };
      const matched = PRINT_PRESETS.find(
        (p) => p.widthMM === doc.artboard.widthMM && p.heightMM === doc.artboard.heightMM
      );
      setPresetKey(matched ? matched.key : 'custom');

      c.setWidth(mmToPx(doc.artboard.widthMM));
      c.setHeight(mmToPx(doc.artboard.heightMM));
      c.loadFromJSON(doc.canvasJson, () => {
        c.setBackgroundColor(doc.artboard.backgroundColor || '#ffffff', () => {
          void syncAllClipPaths(c);
          void syncAllLayerMasks(c);
          c.renderAll();
          refreshLayers();
          syncProps();
          restoringRef.current = false;
          historyRef.current = [JSON.stringify(c.toJSON(['customName', 'id', 'clippedToId', 'fxState']))];
          historyIdxRef.current = 0;
          setTimeout(fitToScreen, 20);
          if (toastLabel) showToast(toastLabel);
        });
      });
    },
    [fitToScreen, refreshLayers, showToast, syncProps]
  );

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

    attachPhotoshopShiftMove(canvas);
    attachClippingSync(canvas);
    attachSmartSnapping(canvas, (guides) => {
      snapGuidesRef.current = guides;
      canvas.renderAll();
    });

    canvas.on('mouse:down', (opt) => {
      if (activeToolRef.current === 'eyedropper' && opt.target) {
        const fill = opt.target.fill;
        if (typeof fill === 'string' && fill.startsWith('#')) {
          setFgColor(fill);
          showToast(`Eyedropper: ${fill.toUpperCase()}`);
          setActiveTool('select');
        }
      }
    });

    canvas.on('selection:created', () => { syncProps(); refreshLayers(); });
    canvas.on('selection:updated', () => { syncProps(); refreshLayers(); });
    canvas.on('selection:cleared', () => { syncProps(); refreshLayers(); });
    canvas.on('object:modified', () => { syncProps(); refreshLayers(); saveHistory(); });
    canvas.on('object:moving', syncProps);
    canvas.on('object:scaling', syncProps);
    canvas.on('object:rotating', syncProps);

    loadAutosave()
      .then((saved) => {
        if (saved && saved.canvasJson) {
          const matched = PRINT_PRESETS.find(
            (pr) => pr.widthMM === saved.artboard.widthMM && pr.heightMM === saved.artboard.heightMM
          );
          const restoredTab: WorkspaceTab = {
            id: saved.id,
            name: saved.name,
            widthMM: saved.artboard.widthMM,
            heightMM: saved.artboard.heightMM,
            presetKey: matched ? matched.key : 'custom',
            doc: saved,
          };
          tabsRef.current = [restoredTab];
          setTabs([restoredTab]);
          setActiveTabId(saved.id);
          loadDocumentIntoCanvas(saved, 'Sesi terakhir dipulihkan otomatis');
        } else {
          saveHistory();
          fitToScreen();
        }
      })
      .catch(() => {
        saveHistory();
        fitToScreen();
      });

    window.addEventListener('resize', fitToScreen);
    return () => {
      window.removeEventListener('resize', fitToScreen);
      canvas.dispose();
    };
  }, [fitToScreen, loadDocumentIntoCanvas, refreshLayers, saveHistory, showToast, syncProps]);

  useEffect(() => {
    const c = fabricRef.current;
    if (!c) return;
    const onAfterRender = () => {
      if (!renderGuidesRef.current) return;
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
      if (userGuides.length > 0 || draggingGuide) {
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        const allGuides = draggingGuide
          ? [...userGuides, { id: 'preview', ...draggingGuide }]
          : userGuides;
        allGuides.forEach((g) => {
          const posPx = mmToPx(g.posMM);
          ctx.beginPath();
          if (g.orientation === 'v') {
            ctx.moveTo(posPx, 0);
            ctx.lineTo(posPx, h);
          } else {
            ctx.moveTo(0, posPx);
            ctx.lineTo(w, posPx);
          }
          ctx.stroke();
        });
      }
      if (canvasSelected) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(1, 1, Math.max(0, w - 2), Math.max(0, h - 2));
        ctx.strokeStyle = '#ffffff';
        ctx.lineDashOffset = 4;
        ctx.strokeRect(1, 1, Math.max(0, w - 2), Math.max(0, h - 2));
      }
      ctx.restore();
    };
    c.on('after:render', onAfterRender);
    c.renderAll();
    return () => { c.off('after:render', onAfterRender); };
  }, [canvasSelected, draggingGuide, showBleed, showGrid, userGuides]);

  const tagObj = useCallback((obj: fabric.Object, label: string): TaggedObject => {
    const t = obj as TaggedObject;
    t.id = `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    t.customName = `${label} ${layerCounterRef.current++}`;
    return t;
  }, []);

  const addText = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.IText('Double-click to edit', {
      left: c.getWidth() / 2 - 60, top: c.getHeight() / 2 - 12,
      fontFamily: 'Inter', fontSize: 18, fill: fgColor,
    }), 'Text');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [fgColor, refreshLayers, saveHistory, syncProps, tagObj]);

  const addRect = useCallback((rounded = false) => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.Rect({
      left: c.getWidth() / 2 - 35, top: c.getHeight() / 2 - 25,
      width: 70, height: 50, rx: rounded ? 8 : 0, ry: rounded ? 8 : 0, fill: fgColor,
    }), rounded ? 'Rounded Rect' : 'Rect');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [fgColor, refreshLayers, saveHistory, syncProps, tagObj]);

  const addCircle = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.Circle({
      left: c.getWidth() / 2 - 25, top: c.getHeight() / 2 - 25, radius: 25, fill: fgColor,
    }), 'Circle');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [fgColor, refreshLayers, saveHistory, syncProps, tagObj]);

  const addLine = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const obj = tagObj(new fabric.Line([0, 0, 80, 0], {
      left: c.getWidth() / 2 - 40, top: c.getHeight() / 2, stroke: fgColor, strokeWidth: 2,
    }), 'Line');
    c.add(obj); c.setActiveObject(obj); c.renderAll();
    refreshLayers(); syncProps(); saveHistory(); setActiveTool('select');
  }, [fgColor, refreshLayers, saveHistory, syncProps, tagObj]);

  const applyFgColor = useCallback(
    (hex: string) => {
      setFgColor(hex);
      const c = fabricRef.current;
      const obj = c?.getActiveObject();
      if (c && obj) {
        if (obj.type === 'line') obj.set('stroke', hex);
        else obj.set('fill', hex);
        c.renderAll();
        syncProps();
        saveHistory();
      }
    },
    [saveHistory, syncProps]
  );

  const swapFgBgColors = useCallback(() => {
    const nextFg = bgColor;
    const nextBg = fgColor;
    setFgColor(nextFg);
    setBgColor(nextBg);
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (c && obj) {
      if (obj.type === 'line') obj.set('stroke', nextFg);
      else obj.set('fill', nextFg);
      c.renderAll();
      syncProps();
      saveHistory();
    }
  }, [bgColor, fgColor, saveHistory, syncProps]);

  const resetFgBgColors = useCallback(() => {
    setFgColor('#000000');
    setBgColor('#ffffff');
    showToast('Colors reset (Default Black / White)');
  }, [showToast]);

  const persistCurrentTabSnapshot = useCallback((): ThalesDocument | null => {
    const snap = buildDocumentSnapshot();
    if (!snap) return null;
    const currentId = docIdRef.current;
    const nextTabs = tabsRef.current.map((t) =>
      t.id === currentId
        ? {
            ...t,
            name: snap.name,
            widthMM: snap.artboard.widthMM,
            heightMM: snap.artboard.heightMM,
            doc: snap,
          }
        : t
    );
    tabsRef.current = nextTabs;
    setTabs(nextTabs);
    return snap;
  }, [buildDocumentSnapshot]);

  const handleSwitchTab = useCallback(
    (targetId: string) => {
      if (targetId === docIdRef.current) return;
      persistCurrentTabSnapshot();
      const target = tabsRef.current.find((t) => t.id === targetId);
      if (!target) return;
      setActiveTabId(targetId);
      if (target.doc) {
        loadDocumentIntoCanvas(target.doc);
      } else {
        const blankDoc: ThalesDocument = {
          version: '1.0.0',
          id: target.id,
          name: target.name,
          updatedAt: Date.now(),
          artboard: {
            widthMM: target.widthMM,
            heightMM: target.heightMM,
            bleedMM: 3,
            safeMM: 5,
            backgroundColor: '#ffffff',
          },
          canvasJson: { version: '5.3.0', objects: [] },
        };
        loadDocumentIntoCanvas(blankDoc);
      }
    },
    [loadDocumentIntoCanvas, persistCurrentTabSnapshot]
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const currentTabs = tabsRef.current;
      if (currentTabs.length <= 1) {
        const freshId = `doc_${Date.now()}`;
        const freshDoc: ThalesDocument = {
          version: '1.0.0',
          id: freshId,
          name: 'Untitled Print',
          updatedAt: Date.now(),
          artboard: {
            widthMM: 105,
            heightMM: 60,
            bleedMM: 3,
            safeMM: 5,
            backgroundColor: '#ffffff',
          },
          canvasJson: { version: '5.3.0', objects: [] },
        };
        const freshTab: WorkspaceTab = {
          id: freshId,
          name: freshDoc.name,
          widthMM: 105,
          heightMM: 60,
          presetKey: 'label_105x60',
          doc: freshDoc,
        };
        tabsRef.current = [freshTab];
        setTabs([freshTab]);
        setActiveTabId(freshId);
        loadDocumentIntoCanvas(freshDoc, 'Kanvas direset ke dokumen baru');
        return;
      }

      const closingIdx = currentTabs.findIndex((t) => t.id === tabId);
      const remaining = currentTabs.filter((t) => t.id !== tabId);
      tabsRef.current = remaining;
      setTabs(remaining);

      if (tabId === docIdRef.current) {
        const nextTab = remaining[Math.max(0, closingIdx - 1)] ?? remaining[0];
        setActiveTabId(nextTab.id);
        if (nextTab.doc) {
          loadDocumentIntoCanvas(nextTab.doc);
        }
      }
    },
    [loadDocumentIntoCanvas]
  );

  useEffect(() => {
    const preventDefault = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener('dragover', preventDefault);
    window.addEventListener('drop', preventDefault);
    return () => {
      window.removeEventListener('dragover', preventDefault);
      window.removeEventListener('drop', preventDefault);
    };
  }, []);

  const handleIncomingFile = useCallback(
    async (file: File, openMode = false) => {
      const c = fabricRef.current;
      if (!c) return;
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.thales.json') || lower.endsWith('.json')) {
        try {
          persistCurrentTabSnapshot();
          const doc = await parseThalesFile(file);
          if (tabsRef.current.some((t) => t.id === doc.id)) {
            doc.id = `doc_${Date.now()}`;
          }
          const matched = PRINT_PRESETS.find(
            (pr) => pr.widthMM === doc.artboard.widthMM && pr.heightMM === doc.artboard.heightMM
          );
          const newTab: WorkspaceTab = {
            id: doc.id,
            name: doc.name,
            widthMM: doc.artboard.widthMM,
            heightMM: doc.artboard.heightMM,
            presetKey: matched ? matched.key : 'custom',
            doc,
          };
          const nextTabs = [...tabsRef.current, newTab];
          tabsRef.current = nextTabs;
          setTabs(nextTabs);
          setActiveTabId(doc.id);
          loadDocumentIntoCanvas(doc, `Proyek "${doc.name}" dibuka di tab baru`);
          await saveAutosave(doc);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal membuka proyek');
        }
        return;
      }

      if (openMode && lower.endsWith('.psd')) {
        persistCurrentTabSnapshot();
      }

      showToast(`Membuka ${file.name}...`);
      try {
        const msg = await importAssetFile(
          file,
          c,
          tagObj,
          openMode
            ? {
                openAsNewDocument: (wMM, hMM, cleanName) => {
                  const newId = `doc_${Date.now()}`;
                  docIdRef.current = newId;
                  c.clear();
                  setDocName(cleanName);
                  setDocWidthMM(wMM);
                  setDocHeightMM(hMM);
                  docMetaRef.current = { name: cleanName, widthMM: wMM, heightMM: hMM };
                  setPresetKey('custom');
                  const newTab: WorkspaceTab = {
                    id: newId,
                    name: cleanName,
                    widthMM: wMM,
                    heightMM: hMM,
                    presetKey: 'custom',
                    doc: null,
                  };
                  const nextTabs = [...tabsRef.current, newTab];
                  tabsRef.current = nextTabs;
                  setTabs(nextTabs);
                  setActiveTabId(newId);
                  c.setWidth(mmToPx(wMM));
                  c.setHeight(mmToPx(hMM));
                  c.setBackgroundColor('#ffffff', () => c.renderAll());
                  setTimeout(fitToScreen, 30);
                },
              }
            : undefined
        );
        const discovered = new Set<string>();
        c.getObjects().forEach((o) => {
          if (o.type === 'i-text' || o.type === 'text') {
            const fam = (o as fabric.IText).fontFamily;
            if (fam) discovered.add(fam);
          }
        });
        if (discovered.size > 0) {
          setAvailableFonts((prev) => {
            const next = [...prev];
            discovered.forEach((f) => {
              if (!next.some((x) => x.toLowerCase() === f.toLowerCase())) next.unshift(f);
            });
            return next;
          });
        }
        refreshLayers();
        syncProps();
        saveHistory();
        showToast(msg);
      } catch (err) {
        console.error(err);
        showToast(err instanceof Error ? err.message : 'Gagal mengimpor file.');
      }
    },
    [fitToScreen, loadDocumentIntoCanvas, persistCurrentTabSnapshot, refreshLayers, saveHistory, showToast, syncProps, tagObj]
  );

  const handleSaveProject = useCallback(() => {
    const snap = buildDocumentSnapshot();
    if (!snap) return;
    downloadThalesFile(snap);
    showToast(`Tersimpan sebagai ${snap.name}.thales.json`);
  }, [buildDocumentSnapshot, showToast]);

  const handleCreateNewDoc = useCallback(
    (name: string, widthMM: number, heightMM: number) => {
      persistCurrentTabSnapshot();
      const newId = `doc_${Date.now()}`;
      const matched = PRINT_PRESETS.find((p) => p.widthMM === widthMM && p.heightMM === heightMM);
      const newDoc: ThalesDocument = {
        version: '1.0.0',
        id: newId,
        name,
        updatedAt: Date.now(),
        artboard: {
          widthMM,
          heightMM,
          bleedMM: 3,
          safeMM: 5,
          backgroundColor: '#ffffff',
        },
        canvasJson: { version: '5.3.0', objects: [] },
      };
      const newTab: WorkspaceTab = {
        id: newId,
        name,
        widthMM,
        heightMM,
        presetKey: matched ? matched.key : 'custom',
        doc: newDoc,
      };
      const nextTabs = [...tabsRef.current, newTab];
      tabsRef.current = nextTabs;
      setTabs(nextTabs);
      setActiveTabId(newId);
      loadDocumentIntoCanvas(newDoc, `Tab baru "${name}" (${widthMM}×${heightMM} mm) siap`);
      scheduleAutosave();
    },
    [loadDocumentIntoCanvas, persistCurrentTabSnapshot, scheduleAutosave]
  );

  const undo = useCallback(() => {
    const c = fabricRef.current;
    if (!c || historyIdxRef.current <= 0) return;
    restoringRef.current = true;
    historyIdxRef.current -= 1;
    c.loadFromJSON(historyRef.current[historyIdxRef.current], () => {
      c.renderAll(); refreshLayers(); syncProps(); restoringRef.current = false; scheduleAutosave();
    });
  }, [refreshLayers, scheduleAutosave, syncProps]);

  const redo = useCallback(() => {
    const c = fabricRef.current;
    if (!c || historyIdxRef.current >= historyRef.current.length - 1) return;
    restoringRef.current = true;
    historyIdxRef.current += 1;
    c.loadFromJSON(historyRef.current[historyIdxRef.current], () => {
      c.renderAll(); refreshLayers(); syncProps(); restoringRef.current = false; scheduleAutosave();
    });
  }, [refreshLayers, scheduleAutosave, syncProps]);

  const groupSelected = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const active = c.getActiveObject();
    if (!active || active.type !== 'activeSelection') return;
    const grp = (active as fabric.ActiveSelection).toGroup();
    tagObj(grp, 'Group');
    c.requestRenderAll();
    refreshLayers(); syncProps(); saveHistory();
  }, [refreshLayers, saveHistory, syncProps, tagObj]);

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
  }, [refreshLayers, saveHistory, tagObj]);

  const copySelected = useCallback(() => {
    const obj = fabricRef.current?.getActiveObject();
    if (!obj) return;
    obj.clone((cloned: fabric.Object) => {
      clipboardRef.current = cloned;
      showToast('Layer disalin (Cmd+V untuk paste)');
    });
  }, [showToast]);

  const pasteSelected = useCallback(() => {
    const c = fabricRef.current;
    const clip = clipboardRef.current;
    if (!c || !clip) return;
    clip.clone((cloned: fabric.Object) => {
      cloned.set({ left: (cloned.left ?? 0) + 12, top: (cloned.top ?? 0) + 12 });
      tagObj(cloned, 'Pasted Layer');
      c.add(cloned); c.setActiveObject(cloned); c.renderAll();
      refreshLayers(); syncProps(); saveHistory();
    });
  }, [refreshLayers, saveHistory, syncProps, tagObj]);

  const selectAllObjects = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const objs = c.getObjects().filter((o) => o.visible && o.selectable !== false);
    if (objs.length === 0) return;
    c.discardActiveObject();
    const sel = new fabric.ActiveSelection(objs, { canvas: c });
    c.setActiveObject(sel);
    c.requestRenderAll();
    refreshLayers(); syncProps();
  }, [refreshLayers, syncProps]);

  const deleteSelected = useCallback(() => {
    const c = fabricRef.current; if (!c) return;
    const active = c.getActiveObject(); if (!active) return;
    if (active.type === 'activeSelection') {
      (active as fabric.ActiveSelection).forEachObject((o) => c.remove(o));
    } else {
      c.remove(active);
    }
    c.discardActiveObject();
    c.renderAll();
    refreshLayers(); saveHistory();
  }, [refreshLayers, saveHistory]);

  const alignObject = useCallback(
    (dir: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => {
      const c = fabricRef.current;
      const obj = c?.getActiveObject();
      if (!c || !obj) return;
      const w = c.getWidth();
      const h = c.getHeight();

      obj.setCoords();
      const rect = obj.getBoundingRect(true, true);
      let dx = 0;
      let dy = 0;

      if (dir === 'left') dx = 0 - rect.left;
      if (dir === 'centerH') dx = w / 2 - (rect.left + rect.width / 2);
      if (dir === 'right') dx = w - (rect.left + rect.width);
      if (dir === 'top') dy = 0 - rect.top;
      if (dir === 'centerV') dy = h / 2 - (rect.top + rect.height / 2);
      if (dir === 'bottom') dy = h - (rect.top + rect.height);

      obj.set({
        left: (obj.left ?? 0) + dx,
        top: (obj.top ?? 0) + dy,
      });
      obj.setCoords();
      c.requestRenderAll();
      syncProps();
      saveHistory();
    },
    [saveHistory, syncProps]
  );


  const handleToggleLayerMask = useCallback(async () => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObject() as MaskableObject | null;
    if (!active || active.type === 'activeSelection') return;
    if (hasLayerMask(active)) {
      removeLayerMask(active, c);
    } else {
      await addLayerMask(active, c);
    }
    saveHistory();
    refreshLayers();
  }, [refreshLayers, saveHistory]);

  const handleToggleClippingMask = useCallback(async () => {
    const c = fabricRef.current;
    if (!c) return;
    const res = await toggleClippingMask(c);
    if (res.status !== 'error') {
      refreshLayers();
      saveHistory();
    }
    showToast(res.message);
  }, [refreshLayers, saveHistory, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName.toLowerCase();
      const activeObj = fabricRef.current?.getActiveObject() as fabric.IText | undefined;
      const isTyping = tag === 'input' || tag === 'textarea' || Boolean(activeObj?.isEditing);
      if (e.key === 'Alt') setIsAltDown(true);
      if (e.code === 'Space' && !isTyping) {
        e.preventDefault();
        spaceRef.current = true;
        setIsSpaceDown(true);
        return;
      }
      if (isTyping) return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's') { e.preventDefault(); handleSaveProject(); return; }
      if (mod && key === 'e') { e.preventDefault(); setExportModalOpen(true); return; }
      if (mod && key === 'a') {
        e.preventDefault();
        if (e.shiftKey) {
          selectAllObjects();
        } else {
          setCanvasSelected(true);
          showToast('Canvas terpilih (Cmd+A) — klik Align untuk meratakan layer aktif');
        }
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        if (marqueeRect) {
          setMarqueeRect(null);
        }
        if (canvasSelected) {
          setCanvasSelected(false);
        } else {
          fabricRef.current?.discardActiveObject();
          fabricRef.current?.renderAll();
          refreshLayers();
          syncProps();
        }
        return;
      }
      if (mod && key === 'c') { e.preventDefault(); copySelected(); return; }
      if (mod && key === 'v') { e.preventDefault(); pasteSelected(); return; }
      if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) { redo(); } else { undo(); } return; }
      if (mod && e.altKey && key === 'g') {
        e.preventDefault();
        void handleToggleClippingMask();
        return;
      }
      if (mod && key === 'g') { e.preventDefault(); if (e.shiftKey) { ungroupSelected(); } else { groupSelected(); } return; }
      if (mod && key === 'j') { e.preventDefault(); duplicateSelected(); return; }
      if (mod && key === 'r') { e.preventDefault(); setShowRulers((v) => !v); return; }
      if (mod && e.key === '0') { e.preventDefault(); fitToScreen(); return; }
      if (mod && e.key === '1') { e.preventDefault(); setZoom(1); setPan({ x: 0, y: 0 }); return; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom((z) => Math.min(6, +(z + 0.2).toFixed(2))); return; }
      if (mod && e.key === '-') { e.preventDefault(); setZoom((z) => Math.max(0.1, +(z - 0.2).toFixed(2))); return; }

      if (mod && (e.key === ']' || e.key === '}')) {
        e.preventDefault();
        const c = fabricRef.current; const o = c?.getActiveObject();
        if (c && o) {
          if (e.shiftKey) { c.bringToFront(o); } else { c.bringForward(o); }
          c.renderAll(); refreshLayers(); saveHistory();
        }
        return;
      }
      if (mod && (e.key === '[' || e.key === '{')) {
        e.preventDefault();
        const c = fabricRef.current; const o = c?.getActiveObject();
        if (c && o) {
          if (e.shiftKey) { c.sendToBack(o); } else { c.sendBackwards(o); }
          c.renderAll(); refreshLayers(); saveHistory();
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const c = fabricRef.current; const obj = c?.getActiveObject();
        if (c && obj) {
          e.preventDefault();
          const stepPx = mmToPx(e.shiftKey ? 5 : 0.5);
          if (e.key === 'ArrowUp') obj.set('top', (obj.top ?? 0) - stepPx);
          if (e.key === 'ArrowDown') obj.set('top', (obj.top ?? 0) + stepPx);
          if (e.key === 'ArrowLeft') obj.set('left', (obj.left ?? 0) - stepPx);
          if (e.key === 'ArrowRight') obj.set('left', (obj.left ?? 0) + stepPx);
          obj.setCoords(); c.renderAll(); syncProps(); saveHistory();
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') { deleteSelected(); return; }
      if (!mod) {
        if (key === 'v') setActiveTool('select');
        if (key === 'h') setActiveTool('hand');
        if (key === 'z') setActiveTool('zoom');
        if (key === 'i') setActiveTool('eyedropper');
        if (key === 'm') setActiveTool('marquee');
        if (key === 'x') swapFgBgColors();
        if (key === 'd') resetFgBgColors();
        if (key === 't') addText();
        if (key === 'u') addRect(false);
        if (key === 'o') addCircle();
        if (key === 'l') addLine();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceRef.current = false;
        setIsSpaceDown(false);
        panningRef.current = false;
        setIsPanningUI(false);
      }
      if (e.key === 'Alt') setIsAltDown(false);
    };
    const onBlur = () => {
      spaceRef.current = false;
      panningRef.current = false;
      setIsSpaceDown(false);
      setIsAltDown(false);
      setIsPanningUI(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    addCircle, addLine, addRect, addText, canvasSelected, marqueeRect, copySelected, deleteSelected,
    duplicateSelected, fitToScreen, groupSelected, handleSaveProject,
    handleToggleClippingMask, pasteSelected, redo, refreshLayers, resetFgBgColors, saveHistory,
    selectAllObjects, showToast, swapFgBgColors, syncProps, undo, ungroupSelected
  ]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        setZoom((z) => Math.max(0.1, Math.min(6, +(z + delta).toFixed(2))));
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setViewportSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
    });
    ro.observe(vp);
    return () => {
      vp.removeEventListener('wheel', onWheel);
      ro.disconnect();
    };
  }, []);

  const handleStartDragGuide = useCallback(
    (orientation: 'h' | 'v', startClientX: number, startClientY: number) => {
      const computeMM = (clientX: number, clientY: number) => {
        const vp = viewportRef.current;
        if (!vp) return 0;
        const rect = vp.getBoundingClientRect();
        const pxPerMM = mmToPx(1) * zoom;
        if (orientation === 'v') {
          const originX = rect.width / 2 + pan.x - (mmToPx(docWidthMM) * zoom) / 2;
          return +((clientX - rect.left - originX) / pxPerMM).toFixed(1);
        }
        const originY = rect.height / 2 + pan.y - (mmToPx(docHeightMM) * zoom) / 2;
        return +((clientY - rect.top - originY) / pxPerMM).toFixed(1);
      };

      let latestMM = computeMM(startClientX, startClientY);
      setDraggingGuide({ orientation, posMM: latestMM });

      const onMove = (ev: MouseEvent) => {
        latestMM = computeMM(ev.clientX, ev.clientY);
        setDraggingGuide({ orientation, posMM: latestMM });
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        setDraggingGuide(null);
        const limit = orientation === 'v' ? docWidthMM : docHeightMM;
        if (latestMM >= 0 && latestMM <= limit) {
          setUserGuides((prev) => [
            ...prev,
            { id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, orientation, posMM: latestMM },
          ]);
          showToast(`Guide ${orientation === 'v' ? 'X' : 'Y'} = ${latestMM} mm ditambahkan`);
        }
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [docHeightMM, docWidthMM, pan.x, pan.y, showToast, zoom]
  );

  const applyPreset = (key: string) => {
    if (key === 'custom') { setNewModalOpen(true); return; }
    const p = PRINT_PRESETS.find((x) => x.key === key);
    const c = fabricRef.current;
    if (!p || !c) return;
    setPresetKey(key);
    setDocWidthMM(p.widthMM);
    setDocHeightMM(p.heightMM);
    docMetaRef.current = { ...docMetaRef.current, widthMM: p.widthMM, heightMM: p.heightMM };
    setTabs((prev) =>
      prev.map((t) =>
        t.id === docIdRef.current
          ? { ...t, widthMM: p.widthMM, heightMM: p.heightMM, presetKey: key }
          : t
      )
    );
    c.setWidth(mmToPx(p.widthMM));
    c.setHeight(mmToPx(p.heightMM));
    c.renderAll();
    scheduleAutosave();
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

  const applyStyle = (
    field: 'fill' | 'stroke' | 'strokeWidth' | 'angle' | 'opacity' | 'rx' | 'globalCompositeOperation',
    val: string | number
  ) => {
    const c = fabricRef.current; const obj = c?.getActiveObject();
    if (!c || !obj) return;
    if (field === 'fill') {
      const sVal = String(val);
      obj.set('fill', sVal);
      if (sVal.startsWith('#')) setFgColor(sVal);
    }
    if (field === 'stroke') obj.set('stroke', String(val));
    if (field === 'strokeWidth') obj.set('strokeWidth', Number(val));
    if (field === 'angle') obj.set('angle', Number(val));
    if (field === 'opacity') obj.set('opacity', Number(val));
    if (field === 'rx' && obj.type === 'rect') {
      const r = Number(val) || 0;
      (obj as fabric.Rect).set({ rx: r, ry: r });
    }
    if (field === 'globalCompositeOperation') {
      obj.set('globalCompositeOperation', String(val));
    }
    c.renderAll(); syncProps(); saveHistory();
  };

  const flipSelected = (axis: 'X' | 'Y') => {
    const c = fabricRef.current; const obj = c?.getActiveObject();
    if (!c || !obj) return;
    if (axis === 'X') obj.set('flipX', !obj.flipX);
    if (axis === 'Y') obj.set('flipY', !obj.flipY);
    c.renderAll(); syncProps(); saveHistory();
  };

  const applyTextStyle = async (
    field: 'fontFamily' | 'fontWeight' | 'fontSize' | 'fontStyle' | 'underline' | 'lineHeight' | 'charSpacing' | 'textAlign',
    val: string | number | boolean
  ) => {
    const c = fabricRef.current; const obj = c?.getActiveObject();
    if (!c || !obj || (obj.type !== 'i-text' && obj.type !== 'text')) return;
    const t = obj as fabric.IText;
    if (field === 'fontFamily') {
      const fam = String(val).trim();
      if (!fam) return;
      await loadGoogleFont(fam);
      t.set('fontFamily', fam);
      t.initDimensions();
    }
    if (field === 'fontWeight') { t.set('fontWeight', String(val)); t.initDimensions(); }
    if (field === 'fontSize') { t.set('fontSize', Number(val) || 12); t.initDimensions(); }
    if (field === 'fontStyle') { t.set('fontStyle', String(val) as '' | 'italic'); t.initDimensions(); }
    if (field === 'underline') { t.set('underline', Boolean(val)); }
    if (field === 'lineHeight') { t.set('lineHeight', Math.max(0.7, Number(val) || 1.16)); t.initDimensions(); }
    if (field === 'charSpacing') { t.set('charSpacing', Number(val) || 0); t.initDimensions(); }
    if (field === 'textAlign') { t.set('textAlign', String(val)); }
    c.renderAll(); syncProps(); saveHistory();
  };

  const toggleTextUppercase = () => {
    const c = fabricRef.current; const obj = c?.getActiveObject();
    if (!c || !obj || (obj.type !== 'i-text' && obj.type !== 'text')) return;
    const t = obj as fabric.IText;
    const txt = t.text ?? '';
    const isAllUpper = txt === txt.toUpperCase() && txt !== txt.toLowerCase();
    t.set('text', isAllUpper ? txt.toLowerCase() : txt.toUpperCase());
    t.initDimensions();
    c.renderAll(); syncProps(); saveHistory();
  };

  const loadAndApplyFontByName = async (fam: string) => {
    const clean = fam.trim();
    if (!clean) return;
    showToast(`Memuat Google Font "${clean}"...`);
    await loadGoogleFont(clean);
    setAvailableFonts((prev) =>
      prev.some((x) => x.toLowerCase() === clean.toLowerCase()) ? prev : [clean, ...prev]
    );
    await applyTextStyle('fontFamily', clean);
    showToast(`Google Font "${clean}" siap dipakai`);
  };

  const handleAddCustomGoogleFont = async () => {
    const fam = customFontQuery.trim();
    setAddingFont(false);
    setCustomFontQuery('');
    if (!fam) return;
    showToast(`Memuat Google Font "${fam}"...`);
    await loadGoogleFont(fam);
    setAvailableFonts((prev) =>
      prev.some((x) => x.toLowerCase() === fam.toLowerCase()) ? prev : [fam, ...prev]
    );
    await applyTextStyle('fontFamily', fam);
    showToast(`Google Font "${fam}" siap dipakai`);
  };

  const commitRenameLayer = useCallback(
    (layerId: string, nextName: string) => {
      const trimmed = nextName.trim();
      const c = fabricRef.current;
      if (trimmed && layerId && c) {
        const target = (c.getObjects() as TaggedObject[]).find((o) => o.id === layerId);
        if (target) {
          target.customName = trimmed;
          refreshLayers();
          saveHistory();
        }
      }
    },
    [refreshLayers, saveHistory]
  );

  const handleSelectLayerById = useCallback(
    (layerId: string) => {
      const c = fabricRef.current; if (!c) return;
      const target = (c.getObjects() as TaggedObject[]).find((o) => o.id === layerId);
      if (!target || !target.visible || (target.lockMovementX && target.lockMovementY)) return;
      c.setActiveObject(target);
      c.renderAll();
      syncProps();
      refreshLayers();
    },
    [refreshLayers, syncProps]
  );

  const handleToggleLayerVisible = useCallback(
    (layerId: string) => {
      const c = fabricRef.current; if (!c) return;
      const target = (c.getObjects() as TaggedObject[]).find((o) => o.id === layerId);
      if (!target) return;
      target.visible = !target.visible;
      if (!target.visible && c.getActiveObject() === target) c.discardActiveObject();
      c.renderAll();
      refreshLayers();
      saveHistory();
    },
    [refreshLayers, saveHistory]
  );

  const handleToggleLayerLock = useCallback(
    (layerId: string) => {
      const c = fabricRef.current; if (!c) return;
      const target = (c.getObjects() as TaggedObject[]).find((o) => o.id === layerId);
      if (!target) return;
      const next = !(target.lockMovementX && target.lockMovementY);
      target.set({
        lockMovementX: next, lockMovementY: next,
        lockScalingX: next, lockScalingY: next,
        lockRotation: next, selectable: !next,
      });
      if (next && c.getActiveObject() === target) c.discardActiveObject();
      c.renderAll();
      refreshLayers();
      saveHistory();
    },
    [refreshLayers, saveHistory]
  );

  const handleVectorizeSelected = useCallback(
    async (mode: VectorizeMode) => {
      const c = fabricRef.current;
      const obj = c?.getActiveObject() as TaggedObject | null;
      if (!c || !obj || obj.type !== 'image') return;
      setIsTracing(true);
      showToast(mode === 'bw' ? 'Mengonversi logo ke vektor B&W...' : 'Mengonversi gambar ke vektor multi-warna...');
      try {
        const vectorGroup = await traceFabricImageToVector(obj as fabric.Image, mode);
        const idx = c.getObjects().indexOf(obj);
        const baseName = obj.customName || 'Layer';
        tagObj(vectorGroup, `${baseName} [Vector]`);
        c.remove(obj);
        if (idx !== -1) {
          c.insertAt(vectorGroup, idx, false);
        } else {
          c.add(vectorGroup);
        }
        c.setActiveObject(vectorGroup);
        c.requestRenderAll();
        refreshLayers();
        syncProps();
        saveHistory();
        showToast('Berhasil dikonversi menjadi vektor tajam!');
      } catch (err) {
        console.error(err);
        showToast(err instanceof Error ? err.message : 'Gagal mengonversi ke vektor.');
      } finally {
        setIsTracing(false);
      }
    },
    [refreshLayers, saveHistory, showToast, syncProps, tagObj]
  );

  const handleOpenLayerStyle = useCallback(() => {
    const obj = fabricRef.current?.getActiveObject() as TaggedObject | null;
    if (!obj || obj.type === 'activeSelection') {
      showToast('Pilih 1 layer dulu untuk membuka Layer Style (fx).');
      return;
    }
    setFxTargetName(obj.customName || obj.type || 'Layer');
    setFxDraft(readLayerFx(obj));
    setFxModalOpen(true);
  }, [showToast]);

  const handleUpdateLayerFx = useCallback(
    (nextFx: LayerFxState) => {
      setFxDraft(nextFx);
      const c = fabricRef.current;
      const obj = c?.getActiveObject();
      if (!c || !obj) return;
      applyLayerFx(obj, nextFx, c);
      syncProps();
      refreshLayers();
    },
    [refreshLayers, syncProps]
  );

  const handleCloseLayerStyle = useCallback(() => {
    setFxModalOpen(false);
    saveHistory();
  }, [saveHistory]);

  const handleArrangeLayer = useCallback(
    (dir: 'front' | 'forward' | 'backward' | 'back') => {
      const c = fabricRef.current; const o = c?.getActiveObject();
      if (!c || !o) return;
      if (dir === 'front') c.bringToFront(o);
      if (dir === 'forward') c.bringForward(o);
      if (dir === 'backward') c.sendBackwards(o);
      if (dir === 'back') c.sendToBack(o);
      c.renderAll();
      refreshLayers();
      saveHistory();
    },
    [refreshLayers, saveHistory]
  );

  const menuGroups: MenuGroupDef[] = [
    {
      id: 'file',
      label: 'File',
      items: [
        { label: 'New Document...', onClick: () => setNewModalOpen(true) },
        { label: 'Open (.thales / .PSD)...', onClick: () => projectInputRef.current?.click() },
        { label: 'Place Embedded (.PSD / .SVG / IMG)...', onClick: () => assetInputRef.current?.click() },
        { divider: true },
        { label: 'Save Project (.thales.json)', shortcut: '⌘S', onClick: handleSaveProject },
        { label: 'Export Print-Ready (PDF / SVG / PNG / WebP)...', shortcut: '⌘E', onClick: () => setExportModalOpen(true) },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { label: 'Undo', shortcut: '⌘Z', onClick: undo },
        { label: 'Redo', shortcut: '⇧⌘Z', onClick: redo },
        { divider: true },
        { label: 'Copy', shortcut: '⌘C', onClick: copySelected },
        { label: 'Paste', shortcut: '⌘V', onClick: pasteSelected },
        { label: 'Duplicate Layer', shortcut: '⌘J', onClick: duplicateSelected },
        { label: 'Delete', shortcut: '⌫', onClick: deleteSelected },
      ],
    },
    {
      id: 'layer',
      label: 'Layer',
      items: [
        { label: 'Group Layers', shortcut: '⌘G', onClick: groupSelected },
        { label: 'Ungroup Layers', shortcut: '⇧⌘G', onClick: ungroupSelected },
        { divider: true },
        { label: 'Create / Release Clipping Mask', shortcut: '⌥⌘G', onClick: () => { void handleToggleClippingMask(); } },
        { label: 'Layer Style (fx)...', onClick: handleOpenLayerStyle },
        { divider: true },
        {
          label: 'Bring to Front',
          shortcut: '⇧⌘]',
          onClick: () => {
            const c = fabricRef.current; const o = c?.getActiveObject();
            if (c && o) { c.bringToFront(o); c.renderAll(); refreshLayers(); saveHistory(); }
          },
        },
        {
          label: 'Bring Forward',
          shortcut: '⌘]',
          onClick: () => {
            const c = fabricRef.current; const o = c?.getActiveObject();
            if (c && o) { c.bringForward(o); c.renderAll(); refreshLayers(); saveHistory(); }
          },
        },
        {
          label: 'Send Backward',
          shortcut: '⌘[',
          onClick: () => {
            const c = fabricRef.current; const o = c?.getActiveObject();
            if (c && o) { c.sendBackwards(o); c.renderAll(); refreshLayers(); saveHistory(); }
          },
        },
        {
          label: 'Send to Back',
          shortcut: '⇧⌘[',
          onClick: () => {
            const c = fabricRef.current; const o = c?.getActiveObject();
            if (c && o) { c.sendToBack(o); c.renderAll(); refreshLayers(); saveHistory(); }
          },
        },
      ],
    },
    {
      id: 'select',
      label: 'Select',
      items: [
        { label: 'Select All', shortcut: '⌘A', onClick: selectAllObjects },
        {
          label: 'Deselect',
          shortcut: '⌘D',
          onClick: () => {
            fabricRef.current?.discardActiveObject();
            fabricRef.current?.renderAll();
            refreshLayers();
            syncProps();
          },
        },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { label: 'Zoom In', shortcut: '⌘+', onClick: () => setZoom((z) => Math.min(6, +(z + 0.2).toFixed(2))) },
        { label: 'Zoom Out', shortcut: '⌘-', onClick: () => setZoom((z) => Math.max(0.1, +(z - 0.2).toFixed(2))) },
        { label: 'Fit on Screen', shortcut: '⌘0', onClick: fitToScreen },
        { label: 'Actual Size (100%)', shortcut: '⌘1', onClick: () => { setZoom(1); setPan({ x: 0, y: 0 }); } },
        { divider: true },
        { label: 'Bleed & Safe Area', checked: showBleed, onClick: () => setShowBleed((v) => !v) },
        { label: '5mm Grid', checked: showGrid, onClick: () => setShowGrid((v) => !v) },
        { label: 'Rulers (mm)', shortcut: '⌘R', checked: showRulers, onClick: () => setShowRulers((v) => !v) },
        { label: 'Clear Guides', onClick: () => { setUserGuides([]); showToast('Semua guide dihapus'); } },
      ],
    },
  ];



  return (
    <div className="flex h-screen w-screen flex-col bg-[#1a1a1a] text-xs text-[#e5e5e5] select-none">
      {/* Top Bar */}
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-[#383838] bg-[#282828] px-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 border-r border-[#383838] pr-2.5 text-sm font-semibold text-white">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-[11px] font-bold">Th</span>
            <span>THALES</span>
          </div>

          <TopMenuBar menus={menuGroups} />

          <select
            value={presetKey}
            onChange={(e) => applyPreset(e.target.value)}
            className="ml-1 rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none focus:border-blue-500"
          >
            {PRINT_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{p.name}</option>
            ))}
            <option value="custom">Custom Size...</option>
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
            <Scan className="h-3 w-3" /> Bleed
          </button>
          <button onClick={() => setShowGrid((v) => !v)} className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${showGrid ? 'border-blue-500/40 bg-blue-600/20 text-blue-400' : 'border-[#383838] bg-[#1e1e1e] text-[#9ca3af]'}`}>
            <Grid3X3 className="h-3 w-3" /> Grid
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => assetInputRef.current?.click()} title="Import Layer (.PSD / .SVG / IMG)" className="flex items-center gap-1.5 rounded bg-purple-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-purple-500">
            <FolderUp className="h-3.5 w-3.5" /> Import
          </button>
          <button onClick={() => setExportModalOpen(true)} title="Export Print-Ready (Cmd+E)" className="flex items-center gap-1.5 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500">
            <Download className="h-3.5 w-3.5" /> Export
          </button>
          <div className="flex items-center rounded border border-[#383838] bg-[#1e1e1e]">
            <button onClick={() => setZoom((z) => Math.max(0.1, +(z - 0.15).toFixed(2)))} className="px-1.5 py-0.5 text-[#9ca3af] hover:bg-[#333] hover:text-white">−</button>
            <span className="min-w-[44px] text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(6, +(z + 0.15).toFixed(2)))} className="px-1.5 py-0.5 text-[#9ca3af] hover:bg-[#333] hover:text-white">+</button>
          </div>
          <button onClick={fitToScreen} title="Fit to Screen (Cmd+0)" className="rounded border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] hover:bg-[#333]">Fit</button>
        </div>
      </header>

      {/* Contextual Options Bar */}
      <div className="flex h-8 shrink-0 items-center gap-3 overflow-x-auto border-b border-[#383838] bg-[#232323] px-3 text-[11px]">
        <input
          type="text"
          value={docName}
          onChange={(e) => {
            const val = e.target.value;
            setDocName(val);
            setTabs((prev) => prev.map((t) => (t.id === docIdRef.current ? { ...t, name: val || 'Untitled' } : t)));
            scheduleAutosave();
          }}
          title="Klik untuk ganti nama proyek"
          className="w-32 truncate rounded border border-transparent bg-transparent px-1 py-0.5 font-medium text-white outline-none hover:border-[#383838] focus:border-blue-500 focus:bg-[#1e1e1e]"
        />
        <span className="text-[#383838]">|</span>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-[#9ca3af]">
            Fill
            <input type="color" value={props.fill} onChange={(e) => applyStyle('fill', e.target.value)} className="h-5 w-5 cursor-pointer rounded border border-[#4a4a4a]" />
          </label>
          <label className="flex items-center gap-1 text-[#9ca3af]">
            Stroke
            <input type="color" value={props.stroke} onChange={(e) => applyStyle('stroke', e.target.value)} className="h-5 w-5 cursor-pointer rounded border border-[#4a4a4a]" />
          </label>
          <label className="flex items-center gap-1 text-[#9ca3af]">
            <input
              type="number" min={0} max={50} step="0.5"
              value={props.strokeWidth}
              onChange={(e) => applyStyle('strokeWidth', parseFloat(e.target.value) || 0)}
              className="w-12 rounded border border-[#383838] bg-[#1e1e1e] px-1 py-0.5 font-mono text-white outline-none focus:border-blue-500"
            />
            <span>px</span>
          </label>
        </div>

        {props.isText && (
          <div className="flex items-center gap-1.5 border-l border-[#383838] pl-2.5">
            {addingFont ? (
              <input
                autoFocus
                type="text"
                placeholder="Nama Google Font..."
                value={customFontQuery}
                onChange={(e) => setCustomFontQuery(e.target.value)}
                onBlur={() => { void handleAddCustomGoogleFont(); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { void handleAddCustomGoogleFont(); }
                  if (e.key === 'Escape') { setAddingFont(false); setCustomFontQuery(''); }
                }}
                className="w-36 rounded border border-blue-500 bg-[#1e1e1e] px-1.5 py-0.5 text-white outline-none"
              />
            ) : (
              <>
                <select
                  value={props.fontFamily}
                  onChange={(e) => { void applyTextStyle('fontFamily', e.target.value); }}
                  className="max-w-[140px] rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 text-white outline-none"
                >
                  {availableFonts.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setAddingFont(true)}
                  title="Muat Google Font lain (ketik nama font)"
                  className="rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 font-mono text-[10px] text-blue-400 hover:bg-[#333]"
                >
                  +G
                </button>
              </>
            )}
            <select value={props.fontWeight} onChange={(e) => { void applyTextStyle('fontWeight', e.target.value); }} className="rounded border border-[#383838] bg-[#1e1e1e] px-1.5 py-0.5 text-white outline-none">
              <option value="300">Light</option>
              <option value="400">Regular</option>
              <option value="500">Medium</option>
              <option value="600">SemiBold</option>
              <option value="700">Bold</option>
              <option value="800">ExtraBold</option>
            </select>
            <input
              type="number" min={6} max={240}
              value={props.fontSize}
              onChange={(e) => applyTextStyle('fontSize', parseFloat(e.target.value) || 12)}
              className="w-12 rounded border border-[#383838] bg-[#1e1e1e] px-1 py-0.5 font-mono text-white outline-none"
            />
          </div>
        )}

        <div className="flex items-center gap-0.5 border-l border-[#383838] pl-2.5">
          <button onClick={() => alignObject('left')} title="Align Left" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignStartVertical className="h-3.5 w-3.5" /></button>
          <button onClick={() => alignObject('centerH')} title="Center Horizontal" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignCenterVertical className="h-3.5 w-3.5" /></button>
          <button onClick={() => alignObject('right')} title="Align Right" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignEndVertical className="h-3.5 w-3.5" /></button>
          <button onClick={() => alignObject('top')} title="Align Top" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignStartHorizontal className="h-3.5 w-3.5" /></button>
          <button onClick={() => alignObject('centerV')} title="Middle Vertical" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignCenterHorizontal className="h-3.5 w-3.5" /></button>
          <button onClick={() => alignObject('bottom')} title="Align Bottom" className="rounded p-1 text-[#9ca3af] hover:bg-[#333] hover:text-white"><AlignEndHorizontal className="h-3.5 w-3.5" /></button>
        </div>

        <div className="ml-auto flex items-center gap-2 font-mono text-[10px] text-[#9ca3af]">
          <span>{docWidthMM} × {docHeightMM} mm</span>
          <span className="flex items-center gap-1 text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            {saveStatus === 'saving' ? 'Saving...' : 'Auto-Saved'}
          </span>
        </div>
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={assetInputRef}
        type="file"
        accept=".psd,.svg,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleIncomingFile(f, false);
          e.target.value = '';
        }}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".thales.json,.json,.psd"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleIncomingFile(f, true);
          e.target.value = '';
        }}
      />
      <input
        ref={fgInputRef}
        type="color"
        value={fgColor}
        className="hidden"
        onChange={(e) => applyFgColor(e.target.value)}
      />
      <input
        ref={bgInputRef}
        type="color"
        value={bgColor}
        className="hidden"
        onChange={(e) => setBgColor(e.target.value)}
      />

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Photoshop Toolbar */}
        <aside className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-[#383838] bg-[#282828] py-2">
          <button onClick={() => setActiveTool('select')} title="Move Tool (V)" className={`flex h-8 w-8 items-center justify-center rounded ${activeTool === 'select' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}><MousePointer2 className="h-4 w-4" /></button>
          <button onClick={() => setActiveTool('marquee')} title="Rectangular Marquee Tool (M)" className={`flex h-8 w-8 items-center justify-center rounded ${activeTool === 'marquee' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}><svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2"><rect x="2" y="2" width="12" height="12" rx="1" /></svg></button>
          <button onClick={() => setActiveTool('hand')} title="Hand / Pan Tool (H or Space)" className={`flex h-8 w-8 items-center justify-center rounded ${activeTool === 'hand' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}><Hand className="h-4 w-4" /></button>
          <button onClick={() => setActiveTool('zoom')} title="Zoom Tool (Z — Click In, Alt+Click Out)" className={`flex h-8 w-8 items-center justify-center rounded ${activeTool === 'zoom' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}><Search className="h-4 w-4" /></button>
          <button onClick={() => setActiveTool('eyedropper')} title="Eyedropper Tool (I)" className={`flex h-8 w-8 items-center justify-center rounded ${activeTool === 'eyedropper' ? 'bg-blue-600 text-white' : 'text-[#9ca3af] hover:bg-[#333] hover:text-white'}`}><Pipette className="h-4 w-4" /></button>
          <div className="my-0.5 h-px w-6 bg-[#383838]" />
          <button onClick={addText} title="Type Tool (T)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Type className="h-4 w-4" /></button>
          <button onClick={() => addRect(false)} title="Rectangle Tool (U)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Square className="h-4 w-4" /></button>
          <button onClick={() => addRect(true)} title="Rounded Rectangle" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><RectangleHorizontal className="h-4 w-4" /></button>
          <button onClick={addCircle} title="Ellipse / Circle (O)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Circle className="h-4 w-4" /></button>
          <button onClick={addLine} title="Line Tool (L)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><Minus className="h-4 w-4 -rotate-45" /></button>
          <div className="my-0.5 h-px w-6 bg-[#383838]" />
          <button onClick={() => assetInputRef.current?.click()} title="Place Embedded (.PSD / .SVG / IMG)" className="flex h-8 w-8 items-center justify-center rounded text-[#9ca3af] hover:bg-[#333] hover:text-white"><ImagePlus className="h-4 w-4" /></button>

          {/* Photoshop Foreground / Background Color Switcher */}
          <div className="mt-auto flex flex-col items-center gap-1.5 pb-1">
            <div className="flex w-8 items-center justify-between">
              <button
                onClick={resetFgBgColors}
                title="Default Foreground & Background (D)"
                className="relative h-3 w-3 opacity-80 hover:opacity-100"
              >
                <span className="absolute right-0 bottom-0 h-2 w-2 border border-[#525252] bg-white" />
                <span className="absolute top-0 left-0 h-2 w-2 border border-[#737373] bg-black" />
              </button>
              <button
                onClick={swapFgBgColors}
                title="Swap Foreground & Background (X)"
                className="text-[#9ca3af] hover:text-white"
              >
                <ArrowLeftRight className="h-3 w-3" />
              </button>
            </div>
            <div className="relative h-8 w-8">
              <button
                onClick={() => bgInputRef.current?.click()}
                title={`Background Color (${bgColor.toUpperCase()})`}
                className="absolute right-0 bottom-0 h-5 w-5 rounded-[2px] border border-[#666] shadow"
                style={{ backgroundColor: bgColor }}
              />
              <button
                onClick={() => fgInputRef.current?.click()}
                title={`Foreground Color (${fgColor.toUpperCase()})`}
                className="absolute top-0 left-0 z-10 h-5 w-5 rounded-[2px] border border-white/80 shadow-md"
                style={{ backgroundColor: fgColor }}
              />
            </div>
          </div>
        </aside>

        {/* Center Column: Document Tabs + Viewport */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {tabs.length === 0 ? (
            <HomeScreen
              onNewFile={() => setNewModalOpen(true)}
              onOpenFile={() => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.thales.json,.json,.psd,.svg,.png,.jpg,.jpeg,.webp';
                input.onchange = () => {
                  const f = input.files?.[0];
                  if (f) handleIncomingFile(f, true);
                };
                input.click();
              }}
              onDropFiles={(files) => {
                Array.from(files).forEach((f) => handleIncomingFile(f, true));
              }}
            />
          ) : (
            <DocumentTabs
              tabs={tabs}
              activeTabId={activeTabId}
              onSelect={handleSwitchTab}
              onClose={handleCloseTab}
              onNew={() => setNewModalOpen(true)}
              onDropFiles={(files) => {
                Array.from(files).forEach((f) => {
                  void handleIncomingFile(f, true);
                });
              }}
            />
          )}
        <main
          ref={viewportRef}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
            if (!isDraggingFile) setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingFile(false);
            const dropped = e.dataTransfer.files;
            if (!dropped || dropped.length === 0) return;
            Array.from(dropped).forEach((f) => {
              void handleIncomingFile(f, false);
            });
          }}
          onMouseDown={(e) => {
            if (activeTool === 'marquee' && !spaceRef.current) {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              marqueeStartRef.current = { x, y };
              setMarqueeRect({ x, y, w: 0, h: 0 });
              return;
            }
            if (activeTool === 'zoom' && !spaceRef.current) {
              const delta = e.altKey ? -0.25 : 0.25;
              setZoom((z) => Math.max(0.1, Math.min(6, +(z + delta).toFixed(2))));
              return;
            }
            if (spaceRef.current || activeTool === 'hand') {
              e.preventDefault();
              panningRef.current = true;
              setIsPanningUI(true);
              panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
            }
          }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;
            setMousePos({ x: cx, y: cy });
            if (marqueeStartRef.current) {
              const sx = marqueeStartRef.current.x;
              const sy = marqueeStartRef.current.y;
              setMarqueeRect({
                x: Math.min(sx, cx),
                y: Math.min(sy, cy),
                w: Math.abs(cx - sx),
                h: Math.abs(cy - sy),
              });
              return;
            }
            if (!panningRef.current) return;
            setPan({ x: e.clientX - panStartRef.current.x, y: e.clientY - panStartRef.current.y });
          }}
          onMouseUp={() => {
            if (marqueeStartRef.current) {
              marqueeStartRef.current = null;
              setMarqueeRect((r) => (r && (r.w < 4 || r.h < 4) ? null : r));
              return;
            }
            if (panningRef.current) {
              panningRef.current = false;
              setIsPanningUI(false);
            }
          }}
          onMouseLeave={() => {
            setMousePos(null);
            if (panningRef.current) {
              panningRef.current = false;
              setIsPanningUI(false);
            }
          }}
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#1a1a1a]"
          style={{
            backgroundImage: 'radial-gradient(#2a2a2a 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            cursor: activeCursor,
          }}
        >
          {marqueeRect && (
            <div
              className="pointer-events-none absolute z-40 border border-dashed border-cyan-300 bg-cyan-400/10 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
              style={{
                left: marqueeRect.x,
                top: marqueeRect.y,
                width: marqueeRect.w,
                height: marqueeRect.h,
              }}
            />
          )}
          {showRulers && (
            <PhotoshopRulers
              viewportWidth={viewportSize.w}
              viewportHeight={viewportSize.h}
              docWidthMM={docWidthMM}
              docHeightMM={docHeightMM}
              zoom={zoom}
              pan={pan}
              mousePos={mousePos}
              onStartDragGuide={handleStartDragGuide}
            />
          )}

          <div className="relative" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}>
            <div className="shadow-2xl">
              <canvas ref={canvasElRef} />
            </div>
          </div>

          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-50 border-2 border-dashed border-cyan-400/80 bg-cyan-500/5" />
          )}

          <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-black/50 px-2 py-0.5 font-mono text-[10px] text-[#9ca3af]">
            V Move · H Hand · Z Zoom · I Eyedropper · X Swap · D Reset · Cmd+J Dup · Cmd+[/] Order · Cmd+0 Fit
          </div>
        </main>
        </div>

        {/* Right Panel: Photoshop Pro Dock (Properties / Character / Swatches + Layers) */}
        <RightPanel
          props={props}
          layers={layers.map((obj) => ({
            id: obj.id || '',
            name: obj.customName || obj.type || 'Layer',
            type: obj.type || 'object',
            visible: Boolean(obj.visible),
            locked: Boolean(obj.lockMovementX && obj.lockMovementY),
            isClipped: Boolean(obj.clippedToId),
            hasFx: hasActiveFx(obj),
          }))}
          activeId={activeId}
          availableFonts={availableFonts}
          onApplyPropMM={applyPropMM}
          onApplyStyle={applyStyle}
          onApplyTextStyle={(f, v) => { void applyTextStyle(f, v); }}
          onToggleUppercase={toggleTextUppercase}
          onAddCustomFont={(name) => { void loadAndApplyFontByName(name); }}
          onFlip={flipSelected}
          onAlign={alignObject}
          onSelectLayer={handleSelectLayerById}
          onToggleLayerVisible={handleToggleLayerVisible}
          onToggleLayerLock={handleToggleLayerLock}
          onRenameLayer={commitRenameLayer}
          onArrange={handleArrangeLayer}
          onGroup={groupSelected}
          onDuplicate={duplicateSelected}
          onDelete={deleteSelected}
          isTracing={isTracing}
          onVectorizeImage={(mode) => { void handleVectorizeSelected(mode); }}
          onToggleClippingMask={() => { void handleToggleClippingMask(); }}
          onToggleLayerMask={() => { void handleToggleLayerMask(); }}
          onOpenLayerStyle={handleOpenLayerStyle}
        />
      </div>

      <NewDocModal
        open={newModalOpen}
        initialName={docName}
        initialWidthMM={docWidthMM}
        initialHeightMM={docHeightMM}
        onClose={() => setNewModalOpen(false)}
        onCreate={handleCreateNewDoc}
      />

      <ExportModal
        open={exportModalOpen}
        docName={docName}
        widthMM={docWidthMM}
        heightMM={docHeightMM}
        onClose={() => setExportModalOpen(false)}
        onExportPdf={async (opts: PdfExportOptions) => {
          const c = fabricRef.current;
          if (!c) return;
          await exportPrintPdf(c, docWidthMM, docHeightMM, docName, opts, (en) => {
            renderGuidesRef.current = en;
          });
          showToast('PDF Print-Ready berhasil diunduh!');
        }}
        onExportSvg={async (autoVectorize: boolean) => {
          const c = fabricRef.current;
          if (!c) return;
          await exportCleanSvg(c, docWidthMM, docHeightMM, docName, (en) => {
            renderGuidesRef.current = en;
          }, autoVectorize);
          showToast(autoVectorize ? 'Full Vector SVG berhasil diunduh!' : 'Clean Vector SVG berhasil diunduh!');
        }}
        onExportPng={() => {
          const c = fabricRef.current;
          if (!c) return;
          exportHighResPng(c, docWidthMM, docHeightMM, docName, (en) => {
            renderGuidesRef.current = en;
          });
          showToast('PNG 300 DPI berhasil diunduh!');
        }}
        onExportWebp={(dpi = 300) => {
          const c = fabricRef.current;
          if (!c) return;
          const quality = dpi <= 72 ? 0.85 : 0.92;
          exportHighResWebp(
            c,
            docWidthMM,
            docHeightMM,
            docName,
            (en) => {
              renderGuidesRef.current = en;
            },
            quality,
            dpi
          );
          showToast(`WebP ${dpi} DPI berhasil diunduh!`);
        }}
      />

      <LayerStyleModal
        open={fxModalOpen}
        layerName={fxTargetName}
        fx={fxDraft}
        onChange={handleUpdateLayerFx}
        onClose={handleCloseLayerStyle}
      />

      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
