import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  SkipBack,
  SkipForward,
  ExternalLink,
  LayoutTemplate,
  SlidersHorizontal,
  BookOpen,
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  RotateCcw,
  Wifi,
  WifiOff,
  EyeOff,
  FileText,
  Square,
  Sparkles,
  Download,
  Upload,
  Lock,
  Unlock,
  FolderOpen,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  BackgroundConfig,
  BibleTranslation,
  ClearState,
  CustomFont,
  LayerState,
  PanelId,
  PresentationRoomState,
  ServiceItem,
  ServiceTemplate,
  Slide,
  SlideKind,
  SlideTemplate,
  Song,
  StageTimerState,
  TextStyleConfig,
  ThemePreset,
  TransitionConfig,
  WorkspaceLayout,
} from '../types/presentation';
import { DEFAULT_TEMPLATES, THEME_PRESETS } from '../data/defaultData';
import type { SyncConnectionStatus } from '../utils/syncEngine';
import { SlideCanvas } from './SlideCanvas';
import { LibraryInspectorPanel, type LibraryTab } from './LibraryInspectorPanel';
import { SlideLayoutDesigner } from './SlideLayoutDesigner';
import { BibleSetupModal } from './BibleSetupModal';
import { GoogleDriveModal } from './GoogleDriveModal';
import type { DriveCategoryFilter } from '../utils/googleDrive';
import { countRevealUnits } from '../utils/revealEngine';

const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayout = {
  order: ['service', 'stages', 'library'],
  visible: { service: true, stages: true, library: true },
  widths: { service: 22, stages: 48, library: 30 },
};

const LAYOUT_STORAGE_KEY = 'priestpresent_workspace_layout';
const SERVICE_TEMPLATES_KEY = 'priestpresent_service_templates';

interface ControlConsoleProps {
  roomState: PresentationRoomState;
  syncStatus: SyncConnectionStatus;
  translations: BibleTranslation[];
  apiConfig: { provider: 'none' | 'esv' | 'apibible'; apiKey: string; bibleId: string };
  googleUser: User | null;
  googleNeedsAuth: boolean;
  onGoogleAuthChange: (user: User | null, needsAuth: boolean) => void;
  onPatchRoom: (patch: Partial<PresentationRoomState>) => void;
  onChangeRoomId: (newRoomId: string) => void;
  onImportTranslation: (t: BibleTranslation) => void;
  onRemoveTranslation: (id: string) => void;
  onSaveApiConfig: (cfg: { provider: 'none' | 'esv' | 'apibible'; apiKey: string; bibleId: string }) => void;
  onOpenOutputInTab: () => void;
  onAddCustomFont: (font: CustomFont) => void;
}

export function ControlConsole({
  roomState,
  syncStatus,
  translations,
  apiConfig,
  googleUser,
  googleNeedsAuth,
  onGoogleAuthChange,
  onPatchRoom,
  onChangeRoomId,
  onImportTranslation,
  onRemoveTranslation,
  onSaveApiConfig,
  onOpenOutputInTab,
  onAddCustomFont,
}: ControlConsoleProps) {
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('scripture');
  const [showDesigner, setShowDesigner] = useState(false);
  const [showBibleSetup, setShowBibleSetup] = useState(false);
  const [driveModalFilter, setDriveModalFilter] = useState<DriveCategoryFilter | null>(null);
  const [showPanelMenu, setShowPanelMenu] = useState(false);
  const [editingSlideInline, setEditingSlideInline] = useState(false);
  const [transientPreview, setTransientPreview] = useState<{
    slide: Slide;
    bg?: BackgroundConfig;
  } | null>(null);
  const [themeId, setThemeId] = useState<ThemePreset['id']>('analogous');
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayout>(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as WorkspaceLayout;
    } catch {
      // ignore
    }
    return DEFAULT_WORKSPACE_LAYOUT;
  });

  const [serviceTemplates, setServiceTemplates] = useState<ServiceTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(SERVICE_TEMPLATES_KEY);
      if (raw) return JSON.parse(raw) as ServiceTemplate[];
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(workspaceLayout));
    } catch {
      // ignore
    }
  }, [workspaceLayout]);

  const activeTheme = useMemo(
    () => THEME_PRESETS.find((t) => t.id === themeId) ?? THEME_PRESETS[0],
    [themeId]
  );

  // Resolve Preview item & slide
  const previewItem = useMemo(
    () =>
      roomState.serviceItems.find((i) => i.id === roomState.preview.itemId) ??
      roomState.serviceItems[0] ??
      null,
    [roomState.serviceItems, roomState.preview.itemId]
  );

  const previewSlide = useMemo(() => {
    if (transientPreview) return transientPreview.slide;
    if (!previewItem) return null;
    return (
      previewItem.slides.find((s) => s.id === roomState.preview.slideId) ??
      previewItem.slides[0] ??
      null
    );
  }, [transientPreview, previewItem, roomState.preview.slideId]);

  const previewBackground = useMemo(() => {
    if (transientPreview?.bg) return transientPreview.bg;
    return (
      previewSlide?.backgroundOverride ??
      previewItem?.background ??
      roomState.backgrounds.find((b) => b.id === roomState.defaultBackgroundId) ??
      roomState.backgrounds[0] ??
      null
    );
  }, [transientPreview, previewSlide, previewItem, roomState.backgrounds, roomState.defaultBackgroundId]);

  const previewTemplate = useMemo(
    () =>
      roomState.templates.find((t) => t.id === previewSlide?.templateId) ??
      roomState.templates[0] ??
      DEFAULT_TEMPLATES[0],
    [roomState.templates, previewSlide?.templateId]
  );

  const liveSlide = roomState.liveSlideSnapshot;
  const liveBackground =
    liveSlide?.backgroundOverride ??
    roomState.liveBackgroundSnapshot ??
    roomState.backgrounds.find((b) => b.id === roomState.defaultBackgroundId) ??
    roomState.backgrounds[0] ??
    null;
  const liveTemplate =
    roomState.templates.find((t) => t.id === liveSlide?.templateId) ??
    roomState.templates[0] ??
    DEFAULT_TEMPLATES[0];

  const selectSlideForPreview = (itemId: string, slideId: string) => {
    setTransientPreview(null);
    onPatchRoom({
      preview: { itemId, slideId },
    });
  };

  const sendPreviewToLive = (
    overrideSlide?: Slide,
    overrideBg?: BackgroundConfig | null,
    overrideItemId?: string | null
  ) => {
    const targetSlide = overrideSlide ?? previewSlide;
    const targetBg = overrideBg ?? previewBackground;
    if (!targetSlide) return;

    const initialReveal =
      targetSlide.reveal?.clickToAdvance
        ? 1
        : 999;

    onPatchRoom({
      live: {
        itemId: overrideItemId ?? (transientPreview ? null : previewItem?.id ?? null),
        slideId: targetSlide.id,
      },
      liveSlideSnapshot: targetSlide,
      liveBackgroundSnapshot: targetBg,
      liveRevealedCount: initialReveal,
      clearState: {
        ...roomState.clearState,
        clearAll: false,
        clearText: false,
        blankText: false,
      },
    });
  };

  // Step through service slides sequentially
  const stepLiveSlide = (direction: -1 | 1) => {
    const flat: Array<{ itemId: string; slide: Slide; bg: BackgroundConfig | null }> = [];
    for (const item of roomState.serviceItems) {
      const bg =
        item.background ??
        roomState.backgrounds.find((b) => b.id === roomState.defaultBackgroundId) ??
        null;
      for (const s of item.slides) {
        flat.push({ itemId: item.id, slide: s, bg });
      }
    }
    if (flat.length === 0) return;

    const currentIdx = flat.findIndex(
      (entry) => entry.slide.id === roomState.live.slideId
    );
    const nextIdx =
      currentIdx === -1
        ? 0
        : Math.max(0, Math.min(flat.length - 1, currentIdx + direction));
    const chosen = flat[nextIdx];
    const nextPreviewIdx = Math.min(flat.length - 1, nextIdx + 1);
    const nextPreview = flat[nextPreviewIdx];

    setTransientPreview(null);
    onPatchRoom({
      live: { itemId: chosen.itemId, slideId: chosen.slide.id },
      liveSlideSnapshot: chosen.slide,
      liveBackgroundSnapshot: chosen.bg,
      liveRevealedCount: chosen.slide.reveal?.clickToAdvance ? 1 : 999,
      preview: { itemId: nextPreview.itemId, slideId: nextPreview.slide.id },
      clearState: {
        ...roomState.clearState,
        clearAll: false,
        clearText: false,
        blankText: false,
      },
    });
  };

  // Advance click-to-reveal sermon point on live slide
  const advanceLiveReveal = () => {
    if (!liveSlide?.reveal) return;
    const total = countRevealUnits(liveSlide.text, liveSlide.reveal.mode);
    const next = Math.min(total, (roomState.liveRevealedCount || 1) + 1);
    onPatchRoom({ liveRevealedCount: next });
  };

  const toggleClear = (key: keyof ClearState) => {
    onPatchRoom({
      clearState: {
        ...roomState.clearState,
        [key]: !roomState.clearState[key],
      },
    });
  };

  // Keyboard shortcuts for fast operator control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (showDesigner || showBibleSetup) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepLiveSlide(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepLiveSlide(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (liveSlide?.reveal?.clickToAdvance) {
          const total = countRevealUnits(liveSlide.text, liveSlide.reveal.mode);
          if ((roomState.liveRevealedCount || 1) < total) {
            advanceLiveReveal();
            return;
          }
        }
        sendPreviewToLive();
      } else if (e.key.toLowerCase() === 'b') {
        toggleClear('clearAll');
      } else if (e.key.toLowerCase() === 't') {
        toggleClear('clearText');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Service item mutations
  const addServiceItem = (item: ServiceItem, goLiveImmediately = false) => {
    const nextItems = [...roomState.serviceItems, item];
    const firstSlide = item.slides[0] ?? null;
    const patch: Partial<PresentationRoomState> = {
      serviceItems: nextItems,
      preview: {
        itemId: item.id,
        slideId: firstSlide?.id ?? null,
      },
    };
    if (goLiveImmediately && firstSlide) {
      patch.live = { itemId: item.id, slideId: firstSlide.id };
      patch.liveSlideSnapshot = firstSlide;
      patch.liveBackgroundSnapshot = item.background ?? null;
    }
    setTransientPreview(null);
    onPatchRoom(patch);
  };

  const moveServiceItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= roomState.serviceItems.length) return;
    const copy = [...roomState.serviceItems];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onPatchRoom({ serviceItems: copy });
  };

  const duplicateServiceItem = (item: ServiceItem) => {
    const copy: ServiceItem = {
      ...structuredClone(item),
      id: `item-${Date.now().toString(36)}`,
      title: `${item.title} (Copy)`,
      slides: item.slides.map((s, idx) => ({
        ...s,
        id: `${s.id}-cp-${Date.now().toString(36)}-${idx}`,
      })),
    };
    onPatchRoom({ serviceItems: [...roomState.serviceItems, copy] });
  };

  const deleteServiceItem = (id: string) => {
    const next = roomState.serviceItems.filter((i) => i.id !== id);
    onPatchRoom({ serviceItems: next });
  };

  const addQuickItem = (kind: SlideKind) => {
    const id = `item-${Date.now().toString(36)}`;
    if (kind === 'blank') {
      addServiceItem({
        id,
        title: 'Blank Slide',
        kind: 'blank',
        templateId: 'tpl-lyrics-center',
        background: roomState.backgrounds[0],
        slides: [
          {
            id: `sl-${Date.now().toString(36)}`,
            label: 'Blank',
            kind: 'blank',
            text: '',
            templateId: 'tpl-lyrics-center',
          },
        ],
      });
    } else {
      addServiceItem({
        id,
        title: 'New Announcement',
        kind: 'announcement',
        templateId: 'tpl-announcement-warm',
        background: roomState.backgrounds[6] ?? roomState.backgrounds[0],
        slides: [
          {
            id: `sl-${Date.now().toString(36)}`,
            label: 'Announcement',
            kind: 'announcement',
            text: 'Community Announcement\nEdit this slide text in the console',
            reference: 'Sunday Service Notice',
            templateId: 'tpl-announcement-warm',
          },
        ],
      });
    }
  };

  // Update slide / text style / background across requested scope
  const updatePreviewSlide = (
    updated: Partial<Slide>,
    scope: 'slide' | 'item' | 'type'
  ) => {
    if (!previewSlide) return;

    if (transientPreview) {
      const merged = { ...transientPreview.slide, ...updated };
      setTransientPreview({ ...transientPreview, slide: merged });
      if (roomState.live.slideId === merged.id) {
        onPatchRoom({ liveSlideSnapshot: merged });
      }
      return;
    }

    const nextItems = roomState.serviceItems.map((item) => {
      const matchesItem = item.id === previewItem?.id;
      return {
        ...item,
        slides: item.slides.map((sl) => {
          const shouldUpdate =
            (scope === 'slide' && sl.id === previewSlide.id) ||
            (scope === 'item' && matchesItem) ||
            (scope === 'type' && sl.kind === previewSlide.kind);
          if (!shouldUpdate) return sl;
          return { ...sl, ...updated };
        }),
      };
    });

    const patch: Partial<PresentationRoomState> = { serviceItems: nextItems };
    if (
      roomState.liveSlideSnapshot &&
      ((scope === 'slide' && roomState.liveSlideSnapshot.id === previewSlide.id) ||
        (scope === 'type' && roomState.liveSlideSnapshot.kind === previewSlide.kind) ||
        (scope === 'item' && roomState.live.itemId === previewItem?.id))
    ) {
      patch.liveSlideSnapshot = { ...roomState.liveSlideSnapshot, ...updated };
    }
    onPatchRoom(patch);
  };

  const updateTextStyle = (
    stylePatch: Partial<TextStyleConfig>,
    scope: 'slide' | 'item' | 'type' | 'global'
  ) => {
    if (scope === 'global') {
      onPatchRoom({
        globalTextStyle: { ...roomState.globalTextStyle, ...stylePatch },
      });
      return;
    }
    if (!previewSlide) {
      onPatchRoom({
        globalTextStyle: { ...roomState.globalTextStyle, ...stylePatch },
      });
      return;
    }

    const nextItems = roomState.serviceItems.map((item) => {
      const matchesItem = item.id === previewItem?.id;
      return {
        ...item,
        slides: item.slides.map((sl) => {
          const shouldUpdate =
            (scope === 'slide' && sl.id === previewSlide.id) ||
            (scope === 'item' && matchesItem) ||
            (scope === 'type' && sl.kind === previewSlide.kind);
          if (!shouldUpdate) return sl;
          return {
            ...sl,
            styleOverride: { ...(sl.styleOverride ?? {}), ...stylePatch },
          };
        }),
      };
    });

    const patch: Partial<PresentationRoomState> = { serviceItems: nextItems };
    if (
      roomState.liveSlideSnapshot &&
      ((scope === 'slide' && roomState.liveSlideSnapshot.id === previewSlide.id) ||
        (scope === 'type' && roomState.liveSlideSnapshot.kind === previewSlide.kind) ||
        (scope === 'item' && roomState.live.itemId === previewItem?.id))
    ) {
      patch.liveSlideSnapshot = {
        ...roomState.liveSlideSnapshot,
        styleOverride: {
          ...(roomState.liveSlideSnapshot.styleOverride ?? {}),
          ...stylePatch,
        },
      };
    }
    onPatchRoom(patch);
  };

  const bumpFontSize = (delta: number, scope: 'slide' | 'item' | 'type') => {
    const baseSize =
      previewSlide?.styleOverride?.fontSize ??
      previewTemplate.defaultStyle?.fontSize ??
      roomState.globalTextStyle.fontSize;
    const nextSize = Math.max(24, Math.min(130, baseSize + delta));
    updateTextStyle({ fontSize: nextSize }, scope);
  };

  const updateBackground = (
    bg: BackgroundConfig,
    scope: 'slide' | 'item' | 'default'
  ) => {
    const nextBackgrounds = roomState.backgrounds.map((b) =>
      b.id === bg.id ? bg : b
    );
    const patch: Partial<PresentationRoomState> = { backgrounds: nextBackgrounds };

    if (scope === 'default') {
      patch.defaultBackgroundId = bg.id;
      patch.liveBackgroundSnapshot = bg;
    } else if (scope === 'item' && previewItem) {
      patch.serviceItems = roomState.serviceItems.map((it) =>
        it.id === previewItem.id ? { ...it, background: bg } : it
      );
      if (roomState.live.itemId === previewItem.id) {
        patch.liveBackgroundSnapshot = bg;
      }
    } else if (scope === 'slide' && previewSlide && previewItem) {
      patch.serviceItems = roomState.serviceItems.map((it) =>
        it.id === previewItem.id
          ? {
              ...it,
              slides: it.slides.map((sl) =>
                sl.id === previewSlide.id ? { ...sl, backgroundOverride: bg } : sl
              ),
            }
          : it
      );
      if (roomState.live.slideId === previewSlide.id && roomState.liveSlideSnapshot) {
        patch.liveSlideSnapshot = {
          ...roomState.liveSlideSnapshot,
          backgroundOverride: bg,
        };
      }
    }
    onPatchRoom(patch);
  };

  // Service template save / export / import
  const saveCurrentAsServiceTemplate = () => {
    const tpl: ServiceTemplate = {
      id: `svctpl-${Date.now().toString(36)}`,
      name: `${roomState.serviceTitle} (${new Date().toLocaleDateString()})`,
      items: structuredClone(roomState.serviceItems),
      createdAt: Date.now(),
    };
    const next = [tpl, ...serviceTemplates].slice(0, 10);
    setServiceTemplates(next);
    try {
      localStorage.setItem(SERVICE_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const exportServiceJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            serviceTitle: roomState.serviceTitle,
            serviceItems: roomState.serviceItems,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${roomState.serviceTitle.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importServiceJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        serviceTitle?: string;
        serviceItems?: ServiceItem[];
      };
      if (Array.isArray(parsed.serviceItems)) {
        onPatchRoom({
          serviceTitle: parsed.serviceTitle || roomState.serviceTitle,
          serviceItems: parsed.serviceItems,
        });
      }
    } catch {
      // ignore invalid JSON
    }
  };

  // Panel drag-resize handler
  const workspaceGridRef = useRef<HTMLDivElement | null>(null);
  const startResizePanels = (leftId: PanelId, rightId: PanelId, e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const origLeft = workspaceLayout.widths[leftId];
    const origRight = workspaceLayout.widths[rightId];
    const containerWidth = workspaceGridRef.current?.getBoundingClientRect().width ?? 1200;

    const onMove = (mv: MouseEvent) => {
      const deltaPct = ((mv.clientX - startX) / containerWidth) * 100;
      const minPct = 16;
      const clampedDelta = Math.max(
        minPct - origLeft,
        Math.min(origRight - minPct, deltaPct)
      );
      setWorkspaceLayout((prev) => ({
        ...prev,
        widths: {
          ...prev.widths,
          [leftId]: Math.round((origLeft + clampedDelta) * 10) / 10,
          [rightId]: Math.round((origRight - clampedDelta) * 10) / 10,
        },
      }));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const visiblePanels = workspaceLayout.order.filter(
    (pid) => workspaceLayout.visible[pid]
  );

  const totalLiveRevealUnits = liveSlide?.reveal
    ? countRevealUnits(liveSlide.text, liveSlide.reveal.mode)
    : 1;
  const canAdvanceReveal =
    Boolean(liveSlide?.reveal?.clickToAdvance) &&
    (roomState.liveRevealedCount || 1) < totalLiveRevealUnits;

  const isLightTheme = themeId === 'light';

  return (
    <div
      style={{
        backgroundColor: activeTheme.bg,
        color: activeTheme.text,
      }}
      className="min-h-screen flex flex-col"
    >
      {/* 3-Zone Studio Top Bar */}
      <header
        style={{
          backgroundColor: activeTheme.panel,
          borderColor: activeTheme.border,
        }}
        className="h-14 px-5 border-b flex items-center justify-between gap-8 shrink-0"
      >
        {/* Zone 1: Single-line Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            PriestPresent
          </span>
        </div>

        {/* Zone 2: Concise Navigation & Studio Tools */}
        <nav
          aria-label="Workspace Tools"
          className="flex items-center gap-5 text-xs font-medium overflow-x-auto"
        >
          <button
            type="button"
            disabled={roomState.volunteerLocked}
            onClick={() => setShowDesigner(true)}
            className="inline-flex items-center gap-1.5 hover:opacity-100 opacity-85 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-[#A76BFF]" />
            <span>Layout Designer</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBibleSetup(true)}
            className="inline-flex items-center gap-1.5 hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#5B8CFF]" />
            <span>Pairing & Bibles</span>
          </button>

          <button
            type="button"
            onClick={() => setDriveModalFilter('all')}
            className="inline-flex items-center gap-1.5 hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#5B8CFF]" />
            <span>Google Drive</span>
            {!googleNeedsAuth && googleUser && (
              <span
                aria-label="Google Drive connected"
                className="w-1.5 h-1.5 rounded-full bg-emerald-400"
              />
            )}
          </button>

          <button
            type="button"
            aria-pressed={roomState.volunteerLocked}
            onClick={() =>
              onPatchRoom({ volunteerLocked: !roomState.volunteerLocked })
            }
            className={`inline-flex items-center gap-1.5 transition-opacity whitespace-nowrap shrink-0 ${
              roomState.volunteerLocked
                ? 'text-[#E8C56D] font-semibold'
                : 'opacity-85 hover:opacity-100'
            }`}
          >
            {roomState.volunteerLocked ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 text-[#9A9DC8]" />
            )}
            <span>{roomState.volunteerLocked ? 'Sunday Lock On' : 'Sunday Lock'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPanelMenu((v) => !v)}
              aria-expanded={showPanelMenu}
              className="inline-flex items-center gap-1.5 hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C6CFF]" />
              <span>Workspace</span>
            </button>

            {showPanelMenu && (
              <div
                style={{
                  backgroundColor: activeTheme.panel,
                  borderColor: activeTheme.border,
                }}
                className="fixed right-24 top-13 z-50 w-72 rounded-xl border p-4 shadow-2xl space-y-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Control Screen Panels</span>
                  <button
                    type="button"
                    onClick={() => setWorkspaceLayout(DEFAULT_WORKSPACE_LAYOUT)}
                    className="inline-flex items-center gap-1 text-[#5B8CFF] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Default</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {workspaceLayout.order.map((pid, idx) => {
                    const names: Record<PanelId, string> = {
                      service: 'Service Order',
                      stages: 'Preview / Live & Slides',
                      library: 'Library & Inspector',
                    };
                    return (
                      <div
                        key={pid}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0F1020]/60 border border-[#2F3363]"
                      >
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={pid === 'stages'}
                            checked={workspaceLayout.visible[pid]}
                            onChange={(e) =>
                              setWorkspaceLayout((prev) => ({
                                ...prev,
                                visible: { ...prev.visible, [pid]: e.target.checked },
                              }))
                            }
                            className="accent-[#7C6CFF]"
                          />
                          <span>{names[pid]}</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Move ${names[pid]} left`}
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...workspaceLayout.order];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              setWorkspaceLayout((prev) => ({ ...prev, order: next }));
                            }}
                            className="p-1 disabled:opacity-30 hover:text-[#5B8CFF]"
                          >
                            <ArrowUp className="w-3 h-3 -rotate-90" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${names[pid]} right`}
                            disabled={idx === workspaceLayout.order.length - 1}
                            onClick={() => {
                              const next = [...workspaceLayout.order];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              setWorkspaceLayout((prev) => ({ ...prev, order: next }));
                            }}
                            className="p-1 disabled:opacity-30 hover:text-[#5B8CFF]"
                          >
                            <ArrowDown className="w-3 h-3 -rotate-90" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#2F3363] pt-3 space-y-2">
                  <span className="font-semibold block">Interface Theme</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setThemeId(preset.id)}
                        className={`px-2 py-1.5 rounded-lg border text-left text-[11px] ${
                          themeId === preset.id
                            ? 'border-[#7C6CFF] bg-[#7C6CFF]/20 font-semibold'
                            : 'border-[#2F3363] opacity-80 hover:opacity-100'
                        }`}
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowBibleSetup(true)}
            className="hidden lg:inline-flex items-center gap-1.5 text-[#9A9DC8] hover:text-[#EEF0FF] whitespace-nowrap shrink-0"
          >
            {syncStatus.connected ? (
              <Wifi className="w-3.5 h-3.5 text-[#5B8CFF]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#E154C7]" />
            )}
            <span>
              {roomState.roomId} · {syncStatus.presence.length || 1} synced
            </span>
          </button>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenOutputInTab}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Output</span>
          </button>
        </div>
      </header>

      {/* Main Rearrangeable Studio Workspace */}
      <main
        ref={workspaceGridRef}
        className="flex-1 flex flex-col lg:flex-row gap-2 p-3 overflow-hidden min-w-0"
      >
        {visiblePanels.map((panelId, visIdx) => {
          const totalVisibleWidth = visiblePanels.reduce(
            (sum, id) => sum + workspaceLayout.widths[id],
            0
          );
          const pctWidth = (workspaceLayout.widths[panelId] / totalVisibleWidth) * 100;
          const nextPanelId = visiblePanels[visIdx + 1];

          return (
            <div
              key={panelId}
              className="flex flex-col lg:flex-row min-h-0 min-w-0"
              style={{
                flex: `${pctWidth} 1 0%`,
              }}
            >
              {/* PANEL 1: SERVICE ORDER */}
              {panelId === 'service' && (
                <section
                  aria-label="Service Order"
                  style={{
                    backgroundColor: activeTheme.panel,
                    borderColor: activeTheme.border,
                  }}
                  className="flex-1 min-w-0 flex flex-col border rounded-xl overflow-hidden min-h-[320px] lg:max-h-[calc(100vh-5rem)]"
                >
                  <div className="px-3.5 py-2.5 border-b border-[#2F3363] flex items-center justify-between gap-2 min-w-0">
                    <input
                      type="text"
                      aria-label="Service Title"
                      value={roomState.serviceTitle}
                      onChange={(e) => onPatchRoom({ serviceTitle: e.target.value })}
                      className="bg-transparent text-xs font-semibold focus:outline-none truncate flex-1 min-w-0"
                    />
                    <span className="text-[11px] font-mono-tabular text-[#9A9DC8] shrink-0">
                      {roomState.serviceItems.length} items
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                    {roomState.serviceItems.map((item, idx) => {
                      const isPreviewItem = previewItem?.id === item.id && !transientPreview;
                      const isLiveItem = roomState.live.itemId === item.id;
                      return (
                        <div
                          key={item.id}
                          style={{
                            backgroundColor: isPreviewItem
                              ? activeTheme.raised
                              : isLightTheme
                                ? '#F8F9FD'
                                : '#0F1020',
                            borderColor: isLiveItem
                              ? activeTheme.liveAccent
                              : isPreviewItem
                                ? activeTheme.previewAccent
                                : activeTheme.border,
                          }}
                          className="rounded-lg border p-2.5 transition-colors overflow-hidden"
                        >
                          <div className="flex items-start justify-between gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (item.slides[0]) {
                                  selectSlideForPreview(item.id, item.slides[0].id);
                                }
                              }}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[11px] font-mono-tabular text-[#9A9DC8] shrink-0">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="text-xs font-semibold truncate">
                                  {item.title}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#9A9DC8] mt-0.5 truncate">
                                {item.kind} · {item.slides.length} slide
                                {item.slides.length === 1 ? '' : 's'}
                                {isLiveItem ? ' · LIVE' : isPreviewItem ? ' · NEXT' : ''}
                              </div>
                            </button>

                            {!roomState.volunteerLocked && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Move ${item.title} up`}
                                  onClick={() => moveServiceItem(idx, -1)}
                                  disabled={idx === 0}
                                  className="p-1 text-[#9A9DC8] hover:text-[#EEF0FF] disabled:opacity-25"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move ${item.title} down`}
                                  onClick={() => moveServiceItem(idx, 1)}
                                  disabled={idx === roomState.serviceItems.length - 1}
                                  className="p-1 text-[#9A9DC8] hover:text-[#EEF0FF] disabled:opacity-25"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Duplicate ${item.title}`}
                                  onClick={() => duplicateServiceItem(item)}
                                  className="p-1 text-[#9A9DC8] hover:text-[#5B8CFF]"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${item.title}`}
                                  onClick={() => deleteServiceItem(item.id)}
                                  className="p-1 text-[#9A9DC8] hover:text-[#E154C7]"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Add & Service Templates Footer */}
                  <div className="p-2.5 border-t border-[#2F3363] space-y-2 text-[11px]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => addQuickItem('announcement')}
                        className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Announcement</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addQuickItem('blank')}
                        className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Blank Slide</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={saveCurrentAsServiceTemplate}
                        className="px-2 py-1 rounded bg-[#0F1020] hover:bg-[#22254A] text-[#9A9DC8] hover:text-[#EEF0FF] border border-[#2F3363]"
                      >
                        Save Template
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Export service"
                          onClick={exportServiceJson}
                          className="p-1.5 rounded bg-[#0F1020] hover:bg-[#22254A] text-[#9A9DC8] border border-[#2F3363]"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        <label className="p-1.5 rounded bg-[#0F1020] hover:bg-[#22254A] text-[#9A9DC8] border border-[#2F3363] cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <input
                            type="file"
                            accept=".json,application/json"
                            onChange={importServiceJson}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {serviceTemplates.length > 0 && (
                      <select
                        aria-label="Load service template"
                        defaultValue=""
                        onChange={(e) => {
                          const tpl = serviceTemplates.find((t) => t.id === e.target.value);
                          if (tpl) {
                            onPatchRoom({ serviceItems: structuredClone(tpl.items) });
                          }
                        }}
                        className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2 py-1 text-[11px] text-[#9A9DC8]"
                      >
                        <option value="" disabled>
                          Load saved service template...
                        </option>
                        {serviceTemplates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </section>
              )}

              {/* PANEL 2: PREVIEW / LIVE STAGES + SLIDE GRID */}
              {panelId === 'stages' && (
                <section
                  aria-label="Stage Monitors and Slides"
                  className="flex-1 min-w-0 flex flex-col gap-3 min-h-0 lg:max-h-[calc(100vh-5rem)] overflow-y-auto"
                >
                  {/* Dual Preview (NEXT) & Output (LIVE) Monitors */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
                    {/* PREVIEW MONITOR (Blue, NEXT) */}
                    <div
                      data-testid="preview-monitor-card"
                      style={{
                        backgroundColor: activeTheme.panel,
                        borderColor: activeTheme.previewAccent,
                      }}
                      className="rounded-xl border-2 p-2.5 flex flex-col gap-2 min-w-0"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-[#5B8CFF] text-[#0F1020] font-bold tracking-wide text-[10px] shrink-0">
                            NEXT
                          </span>
                          <span className="font-semibold truncate">
                            {previewSlide?.label ?? 'Preview'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingSlideInline((v) => !v)}
                          className="text-[11px] text-[#5B8CFF] hover:underline shrink-0"
                        >
                          {editingSlideInline ? 'Done' : 'Edit Slide'}
                        </button>
                      </div>

                      <div className="rounded-lg overflow-hidden border border-[#2F3363]">
                        <SlideCanvas
                          slide={previewSlide}
                          background={previewBackground}
                          template={previewTemplate}
                          globalTextStyle={roomState.globalTextStyle}
                          clearState={{
                            clearText: false,
                            clearBackground: false,
                            clearMedia: false,
                            clearAll: false,
                            blankText: false,
                          }}
                          animateBackground={!showDesigner && !showBibleSetup && !driveModalFilter}
                          testId="preview-stage-canvas"
                        />
                      </div>
                    </div>

                    {/* LIVE OUTPUT MONITOR (Magenta, Glowing, LIVE) */}
                    <div
                      data-testid="live-monitor-card"
                      style={{
                        backgroundColor: activeTheme.panel,
                        borderColor: activeTheme.liveAccent,
                        boxShadow: `0 0 24px -6px ${activeTheme.liveAccent}66`,
                      }}
                      className="rounded-xl border-2 p-2.5 flex flex-col gap-2 min-w-0"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#E154C7] text-white font-bold tracking-wide text-[10px] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            <span>LIVE</span>
                          </span>
                          <span className="font-semibold truncate">
                            {roomState.clearState.clearAll
                              ? 'Blackout Active'
                              : liveSlide?.label ?? 'Live Output'}
                          </span>
                        </div>
                        <a
                          href={`/?view=output&room=${encodeURIComponent(roomState.roomId)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-[#9A9DC8] hover:text-[#EEF0FF] whitespace-nowrap shrink-0"
                        >
                          Pop Out
                        </a>
                      </div>

                      <div className="rounded-lg overflow-hidden border border-[#2F3363]">
                        <SlideCanvas
                          slide={liveSlide}
                          background={liveBackground}
                          template={liveTemplate}
                          globalTextStyle={roomState.globalTextStyle}
                          clearState={roomState.clearState}
                          layers={roomState.layers}
                          stageTimer={roomState.stageTimer}
                          transition={roomState.transition}
                          liveRevealedCount={roomState.liveRevealedCount}
                          animateBackground={!showDesigner && !showBibleSetup && !driveModalFilter}
                          testId="live-stage-canvas"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Transport & One-Tap Independent Clear Bar */}
                  <div
                    style={{
                      backgroundColor: activeTheme.panel,
                      borderColor: activeTheme.border,
                    }}
                    className="rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0"
                  >
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Previous slide"
                        onClick={() => stepLiveSlide(-1)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] text-xs font-medium whitespace-nowrap"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => sendPreviewToLive()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E154C7] hover:bg-[#CC42B3] text-white text-xs font-bold shadow-sm whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Go Live</span>
                      </button>

                      <button
                        type="button"
                        aria-label="Next slide"
                        onClick={() => stepLiveSlide(1)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] text-xs font-medium whitespace-nowrap"
                      >
                        <span>Next</span>
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>

                      {canAdvanceReveal && (
                        <button
                          type="button"
                          onClick={advanceLiveReveal}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#7C6CFF] hover:bg-[#6A59F0] text-white text-xs font-semibold whitespace-nowrap"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                          <span>
                            Next Reveal ({roomState.liveRevealedCount}/{totalLiveRevealUnits})
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Clear Buttons (each leaves other layers running) */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        aria-pressed={roomState.clearState.clearText}
                        onClick={() => toggleClear('clearText')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                          roomState.clearState.clearText
                            ? 'bg-[#E154C7] border-[#E154C7] text-white font-semibold'
                            : 'bg-[#0F1020] border-[#2F3363] text-[#9A9DC8] hover:text-[#EEF0FF]'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        <span>Clear Text</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={roomState.clearState.clearBackground}
                        onClick={() => toggleClear('clearBackground')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                          roomState.clearState.clearBackground
                            ? 'bg-[#E154C7] border-[#E154C7] text-white font-semibold'
                            : 'bg-[#0F1020] border-[#2F3363] text-[#9A9DC8] hover:text-[#EEF0FF]'
                        }`}
                      >
                        <Square className="w-3 h-3" />
                        <span>Clear BG</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={roomState.clearState.clearMedia}
                        onClick={() => toggleClear('clearMedia')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                          roomState.clearState.clearMedia
                            ? 'bg-[#E154C7] border-[#E154C7] text-white font-semibold'
                            : 'bg-[#0F1020] border-[#2F3363] text-[#9A9DC8] hover:text-[#EEF0FF]'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Clear Media</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={roomState.clearState.blankText}
                        onClick={() => toggleClear('blankText')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                          roomState.clearState.blankText
                            ? 'bg-[#7C6CFF] border-[#7C6CFF] text-white font-semibold'
                            : 'bg-[#0F1020] border-[#2F3363] text-[#9A9DC8] hover:text-[#EEF0FF]'
                        }`}
                      >
                        <EyeOff className="w-3 h-3" />
                        <span>Blank Text</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={roomState.clearState.clearAll}
                        onClick={() => toggleClear('clearAll')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                          roomState.clearState.clearAll
                            ? 'bg-[#E154C7] border-[#E154C7] text-white font-semibold'
                            : 'bg-[#0F1020] border-[#2F3363] text-[#EEF0FF] hover:border-[#E154C7]'
                        }`}
                      >
                        <span>Clear All</span>
                      </button>
                    </div>
                  </div>

                  {/* Optional Inline Quick Slide Editor */}
                  {editingSlideInline && previewSlide && (
                    <div
                      style={{
                        backgroundColor: activeTheme.panel,
                        borderColor: activeTheme.selectedAccent,
                      }}
                      className="rounded-xl border p-3 space-y-2.5 text-xs shrink-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          Editing Slide: {previewSlide.label}
                        </span>
                        <select
                          aria-label="Slide layout template"
                          value={previewSlide.templateId}
                          onChange={(e) =>
                            updatePreviewSlide({ templateId: e.target.value }, 'slide')
                          }
                          className="bg-[#0F1020] border border-[#2F3363] rounded-lg px-2 py-1 text-xs text-[#EEF0FF]"
                        >
                          {roomState.templates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={3}
                        aria-label="Edit slide main text"
                        value={previewSlide.text}
                        onChange={(e) =>
                          updatePreviewSlide({ text: e.target.value }, 'slide')
                        }
                        className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg p-2 text-xs text-[#EEF0FF]"
                      />
                      <input
                        type="text"
                        aria-label="Edit slide reference"
                        value={previewSlide.reference ?? ''}
                        onChange={(e) =>
                          updatePreviewSlide({ reference: e.target.value }, 'slide')
                        }
                        placeholder="Reference or attribution line..."
                        className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-xs text-[#EEF0FF]"
                      />
                    </div>
                  )}

                  {/* Active Item Slides Grid */}
                  <div
                    style={{
                      backgroundColor: activeTheme.panel,
                      borderColor: activeTheme.border,
                    }}
                    className="flex-1 rounded-xl border p-3 overflow-y-auto min-h-[180px]"
                  >
                    <div className="flex items-center justify-between mb-2.5 text-xs">
                      <span className="font-semibold">
                        {transientPreview
                          ? `Quick Scripture Preview · ${transientPreview.slide.label}`
                          : previewItem?.title ?? 'Select a service item'}
                      </span>
                      <span className="text-[#9A9DC8]">
                        Click to Preview · Double-click to Go Live
                      </span>
                    </div>

                    {previewItem && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {previewItem.slides.map((slide, sIdx) => {
                          const isPrev = previewSlide?.id === slide.id && !transientPreview;
                          const isLive = roomState.live.slideId === slide.id;
                          const slideBg =
                            slide.backgroundOverride ??
                            previewItem.background ??
                            roomState.backgrounds[0];
                          const slideTpl =
                            roomState.templates.find((t) => t.id === slide.templateId) ??
                            roomState.templates[0];
                          return (
                            <button
                              key={slide.id}
                              type="button"
                              onClick={() => selectSlideForPreview(previewItem.id, slide.id)}
                              onDoubleClick={() =>
                                sendPreviewToLive(slide, slideBg, previewItem.id)
                              }
                              style={{
                                borderColor: isLive
                                  ? activeTheme.liveAccent
                                  : isPrev
                                    ? activeTheme.previewAccent
                                    : activeTheme.border,
                              }}
                              className="group text-left rounded-lg border-2 overflow-hidden bg-[#0F1020] transition-transform hover:-translate-y-0.5"
                            >
                              <div className="pointer-events-none">
                                <SlideCanvas
                                  slide={slide}
                                  background={slideBg}
                                  template={slideTpl}
                                  globalTextStyle={roomState.globalTextStyle}
                                  clearState={{
                                    clearText: false,
                                    clearBackground: false,
                                    clearMedia: false,
                                    clearAll: false,
                                    blankText: false,
                                  }}
                                  animateBackground={false}
                                />
                              </div>
                              <div className="px-2 py-1.5 flex items-center justify-between text-[11px] bg-[#0F1020]">
                                <span className="truncate font-medium text-[#EEF0FF]">
                                  {sIdx + 1}. {slide.label}
                                </span>
                                {isLive && (
                                  <span className="text-[10px] font-bold text-[#E154C7] shrink-0">
                                    LIVE
                                  </span>
                                )}
                                {!isLive && isPrev && (
                                  <span className="text-[10px] font-bold text-[#5B8CFF] shrink-0">
                                    NEXT
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* PANEL 3: LIBRARY & INSPECTOR */}
              {panelId === 'library' && (
                <div className="flex-1 min-w-0 min-h-[340px] lg:max-h-[calc(100vh-5rem)]">
                  <LibraryInspectorPanel
                    roomState={roomState}
                    activeTab={libraryTab}
                    onChangeTab={setLibraryTab}
                    translations={translations}
                    apiConfig={apiConfig}
                    previewSlide={previewSlide}
                    previewItem={previewItem}
                    previewBackground={previewBackground}
                    onAddServiceItem={addServiceItem}
                    onPreviewTransientSlide={(slide, bg, goLive) => {
                      setTransientPreview({ slide, bg });
                      if (goLive) {
                        sendPreviewToLive(slide, bg ?? previewBackground, null);
                      }
                    }}
                    onUpdateSongs={(songs: Song[]) => onPatchRoom({ songs })}
                    onImportSongs={(imported: Song[]) => {
                      const existingIds = new Set(roomState.songs.map((s) => s.id));
                      const merged = [
                        ...roomState.songs,
                        ...imported.filter((s) => !existingIds.has(s.id)),
                      ];
                      onPatchRoom({ songs: merged });
                    }}
                    onUpdatePreviewSlide={updatePreviewSlide}
                    onUpdateTextStyle={updateTextStyle}
                    onBumpFontSize={bumpFontSize}
                    onUpdateBackground={updateBackground}
                    onAddCustomBackground={(bg) =>
                      onPatchRoom({ backgrounds: [bg, ...roomState.backgrounds] })
                    }
                    onAddCustomFont={onAddCustomFont}
                    onUpdateLayers={(layerPatch: Partial<LayerState>) =>
                      onPatchRoom({ layers: { ...roomState.layers, ...layerPatch } })
                    }
                    onUpdateStageTimer={(stageTimer: StageTimerState) =>
                      onPatchRoom({ stageTimer })
                    }
                    onUpdateStageMessage={(stageMessage: string) =>
                      onPatchRoom({ stageMessage })
                    }
                    onUpdateTransition={(transition: TransitionConfig) =>
                      onPatchRoom({ transition })
                    }
                    onOpenBibleSetup={() => setShowBibleSetup(true)}
                    onOpenGoogleDrive={(filter) => setDriveModalFilter(filter)}
                  />
                </div>
              )}

              {/* Drag Resize Divider */}
              {nextPanelId && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onMouseDown={(e) => startResizePanels(panelId, nextPanelId, e)}
                  title="Drag to resize panels"
                  className="hidden lg:flex w-2.5 items-center justify-center cursor-col-resize group shrink-0"
                >
                  <div className="w-0.5 h-12 rounded-full bg-[#2F3363] group-hover:bg-[#7C6CFF] transition-colors" />
                </div>
              )}
            </div>
          );
        })}
      </main>

      {/* Modals */}
      {showDesigner && (
        <SlideLayoutDesigner
          templates={roomState.templates}
          activeTemplateId={previewTemplate.id}
          onSelectTemplate={(tplId) =>
            updatePreviewSlide({ templateId: tplId }, 'slide')
          }
          onSaveTemplate={(tpl: SlideTemplate) => {
            const exists = roomState.templates.some((t) => t.id === tpl.id);
            const next = exists
              ? roomState.templates.map((t) => (t.id === tpl.id ? tpl : t))
              : [...roomState.templates, tpl];
            onPatchRoom({ templates: next });
          }}
          onClose={() => setShowDesigner(false)}
        />
      )}

      {showBibleSetup && (
        <BibleSetupModal
          roomId={roomState.roomId}
          serviceTitle={roomState.serviceTitle}
          serviceItems={roomState.serviceItems}
          presence={syncStatus.presence}
          translations={translations}
          apiConfig={apiConfig}
          onChangeRoomId={onChangeRoomId}
          onImportTranslation={onImportTranslation}
          onRemoveTranslation={onRemoveTranslation}
          onSaveApiConfig={onSaveApiConfig}
          onClose={() => setShowBibleSetup(false)}
        />
      )}

      {driveModalFilter !== null && (
        <GoogleDriveModal
          roomState={roomState}
          user={googleUser}
          needsAuth={googleNeedsAuth}
          initialFilter={driveModalFilter}
          onAuthChange={onGoogleAuthChange}
          onLoadServiceSnapshot={(patch) => onPatchRoom(patch)}
          onImportSongs={(importedSongs) => {
            const byId = new Map(roomState.songs.map((s) => [s.id, s]));
            importedSongs.forEach((s) => byId.set(s.id, s));
            onPatchRoom({ songs: Array.from(byId.values()) });
          }}
          onAddCustomBackground={(bg) =>
            onPatchRoom({ backgrounds: [bg, ...roomState.backgrounds] })
          }
          onClose={() => setDriveModalFilter(null)}
        />
      )}
    </div>
  );
}
