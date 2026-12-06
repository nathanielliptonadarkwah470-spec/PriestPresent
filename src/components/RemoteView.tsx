import { useMemo } from 'react';
import {
  Play,
  SkipBack,
  SkipForward,
  ChevronRight,
  EyeOff,
  Wifi,
  WifiOff,
  ArrowLeft,
} from 'lucide-react';
import type {
  BackgroundConfig,
  ClearState,
  PresentationRoomState,
  Slide,
} from '../types/presentation';
import type { SyncConnectionStatus } from '../utils/syncEngine';
import { countRevealUnits } from '../utils/revealEngine';

interface RemoteViewProps {
  roomState: PresentationRoomState;
  syncStatus: SyncConnectionStatus;
  onPatchRoom: (patch: Partial<PresentationRoomState>) => void;
  onExit?: () => void;
}

export function RemoteView({
  roomState,
  syncStatus,
  onPatchRoom,
  onExit,
}: RemoteViewProps) {
  const liveSlide = roomState.liveSlideSnapshot;

  const previewItem = useMemo(
    () =>
      roomState.serviceItems.find((i) => i.id === roomState.preview.itemId) ??
      roomState.serviceItems[0] ??
      null,
    [roomState.serviceItems, roomState.preview.itemId]
  );

  const { previewSlide, nextLabelTitle } = useMemo(() => {
    const flat: Array<{ itemId: string; slide: Slide }> = [];
    for (const item of roomState.serviceItems) {
      for (const s of item.slides) {
        flat.push({ itemId: item.id, slide: s });
      }
    }
    const pSlide =
      previewItem?.slides.find((s) => s.id === roomState.preview.slideId) ??
      previewItem?.slides[0] ??
      null;
    if (pSlide && pSlide.id !== roomState.live.slideId) {
      return { previewSlide: pSlide, nextLabelTitle: pSlide.label };
    }
    const liveIdx = flat.findIndex((e) => e.slide.id === roomState.live.slideId);
    if (liveIdx >= 0 && liveIdx + 1 < flat.length) {
      return {
        previewSlide: flat[liveIdx + 1].slide,
        nextLabelTitle: flat[liveIdx + 1].slide.label,
      };
    }
    return {
      previewSlide: pSlide,
      nextLabelTitle: pSlide?.label ?? 'None',
    };
  }, [
    roomState.serviceItems,
    previewItem,
    roomState.preview.slideId,
    roomState.live.slideId,
  ]);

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

    const currentIdx = flat.findIndex((entry) => entry.slide.id === roomState.live.slideId);
    const nextIdx =
      currentIdx === -1
        ? 0
        : Math.max(0, Math.min(flat.length - 1, currentIdx + direction));
    const chosen = flat[nextIdx];
    const nextPreview = flat[Math.min(flat.length - 1, nextIdx + 1)];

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

  const goLivePreview = () => {
    if (!previewSlide) return;
    const bg =
      previewSlide.backgroundOverride ??
      previewItem?.background ??
      roomState.backgrounds.find((b) => b.id === roomState.defaultBackgroundId) ??
      null;
    onPatchRoom({
      live: { itemId: previewItem?.id ?? null, slideId: previewSlide.id },
      liveSlideSnapshot: previewSlide,
      liveBackgroundSnapshot: bg,
      liveRevealedCount: previewSlide.reveal?.clickToAdvance ? 1 : 999,
      clearState: {
        ...roomState.clearState,
        clearAll: false,
        clearText: false,
        blankText: false,
      },
    });
  };

  const toggleClear = (key: keyof ClearState) => {
    onPatchRoom({
      clearState: { ...roomState.clearState, [key]: !roomState.clearState[key] },
    });
  };

  const totalUnits = liveSlide?.reveal
    ? countRevealUnits(liveSlide.text, liveSlide.reveal.mode)
    : 1;
  const canAdvanceReveal =
    Boolean(liveSlide?.reveal?.clickToAdvance) &&
    (roomState.liveRevealedCount || 1) < totalUnits;

  return (
    <main
      data-testid="phone-remote-view"
      className="min-h-screen max-w-md mx-auto bg-[#0F1020] text-[#EEF0FF] flex flex-col p-4 gap-4"
    >
      <header className="flex items-center justify-between pb-2 border-b border-[#2F3363]">
        <div>
          <h1 className="text-base font-bold">PriestPresent Remote</h1>
          <div className="text-xs text-[#9A9DC8] flex items-center gap-1.5">
            {syncStatus.connected ? (
              <Wifi className="w-3.5 h-3.5 text-[#5B8CFF]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#E154C7]" />
            )}
            <span>Room: {roomState.roomId}</span>
          </div>
        </div>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#181A32] border border-[#2F3363] text-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Console</span>
          </button>
        )}
      </header>

      {/* Live & Next Cards */}
      <div className="space-y-2.5">
        <div className="p-3.5 rounded-xl bg-[#181A32] border-2 border-[#E154C7]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="px-2 py-0.5 rounded bg-[#E154C7] text-white font-bold text-[10px]">
              LIVE
            </span>
            <span className="text-[#9A9DC8]">{liveSlide?.label ?? 'None'}</span>
          </div>
          <p className="text-sm font-medium whitespace-pre-line line-clamp-3">
            {roomState.clearState.clearAll
              ? 'Screen Cleared (Blackout)'
              : liveSlide?.text || '—'}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-[#181A32] border border-[#5B8CFF]">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="px-2 py-0.5 rounded bg-[#5B8CFF] text-[#0F1020] font-bold text-[10px]">
              NEXT
            </span>
            <span className="text-[#9A9DC8]">{nextLabelTitle}</span>
          </div>
          <p className="text-xs text-[#D5D8F5] whitespace-pre-line line-clamp-2">
            {previewSlide?.text || '—'}
          </p>
        </div>
      </div>

      {/* Big One-Thumb Clicker Controls */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => stepLiveSlide(-1)}
          className="h-16 rounded-2xl bg-[#181A32] active:bg-[#22254A] border border-[#2F3363] flex items-center justify-center gap-2 text-base font-semibold"
        >
          <SkipBack className="w-5 h-5" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          onClick={() => stepLiveSlide(1)}
          className="h-16 rounded-2xl bg-[#7C6CFF] active:bg-[#6A59F0] text-white flex items-center justify-center gap-2 text-base font-bold"
        >
          <span>Next Slide</span>
          <SkipForward className="w-5 h-5" />
        </button>
      </div>

      <button
        type="button"
        onClick={goLivePreview}
        className="h-14 rounded-2xl bg-[#E154C7] active:bg-[#CC42B3] text-white flex items-center justify-center gap-2 text-base font-bold"
      >
        <Play className="w-5 h-5 fill-current" />
        <span>Send Preview Live</span>
      </button>

      {canAdvanceReveal && (
        <button
          type="button"
          onClick={() =>
            onPatchRoom({
              liveRevealedCount: Math.min(totalUnits, (roomState.liveRevealedCount || 1) + 1),
            })
          }
          className="h-14 rounded-2xl bg-[#A76BFF] text-white flex items-center justify-center gap-2 text-sm font-bold"
        >
          <ChevronRight className="w-5 h-5" />
          <span>
            Next Sermon Point ({roomState.liveRevealedCount}/{totalUnits})
          </span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => toggleClear('blankText')}
          className={`h-12 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
            roomState.clearState.blankText
              ? 'bg-[#7C6CFF] border-[#7C6CFF] text-white'
              : 'bg-[#181A32] border-[#2F3363] text-[#EEF0FF]'
          }`}
        >
          <EyeOff className="w-4 h-4" />
          <span>Blank Text</span>
        </button>
        <button
          type="button"
          onClick={() => toggleClear('clearAll')}
          className={`h-12 rounded-xl border text-xs font-semibold ${
            roomState.clearState.clearAll
              ? 'bg-[#E154C7] border-[#E154C7] text-white'
              : 'bg-[#181A32] border-[#2F3363] text-[#EEF0FF]'
          }`}
        >
          Clear All
        </button>
      </div>

      {/* Quick Jump Service Order */}
      <section aria-label="Jump to Service Item" className="flex-1 space-y-2 pt-2">
        <h2 className="text-xs font-semibold text-[#9A9DC8]">Service Order</h2>
        <div className="space-y-1.5">
          {roomState.serviceItems.map((item, idx) => {
            const isLive = roomState.live.itemId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  const first = item.slides[0];
                  if (!first) return;
                  onPatchRoom({
                    preview: { itemId: item.id, slideId: first.id },
                  });
                }}
                className={`w-full text-left px-3.5 py-3 rounded-xl border flex items-center justify-between text-xs ${
                  isLive
                    ? 'bg-[#22254A] border-[#E154C7] text-[#EEF0FF]'
                    : 'bg-[#181A32] border-[#2F3363] text-[#EEF0FF]'
                }`}
              >
                <span className="font-semibold truncate">
                  {idx + 1}. {item.title}
                </span>
                <span className="text-[#9A9DC8] shrink-0">
                  {item.slides.length} {item.slides.length === 1 ? 'slide' : 'slides'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
