import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Clock, Wifi, WifiOff, MessageSquare } from 'lucide-react';
import type { PresentationRoomState } from '../types/presentation';
import type { SyncConnectionStatus } from '../utils/syncEngine';
import { computeRemainingSeconds, formatCountdown } from '../utils/timerUtils';

interface StageViewProps {
  roomState: PresentationRoomState;
  syncStatus: SyncConnectionStatus;
  onExit?: () => void;
}

export function StageView({ roomState, syncStatus, onExit }: StageViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const clockStr = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const remainingSeconds = computeRemainingSeconds(roomState.stageTimer, nowMs);
  const timerStr = formatCountdown(remainingSeconds);

  const liveSlide = roomState.liveSlideSnapshot;
  const { nextSlide, nextItemTitle } = useMemo(() => {
    const flat: Array<{ itemTitle: string; slide: NonNullable<typeof liveSlide> }> = [];
    for (const item of roomState.serviceItems) {
      for (const s of item.slides) {
        flat.push({ itemTitle: item.title, slide: s });
      }
    }
    const pItem =
      roomState.serviceItems.find((i) => i.id === roomState.preview.itemId) ?? null;
    const pSlide =
      pItem?.slides.find((s) => s.id === roomState.preview.slideId) ??
      pItem?.slides[0] ??
      null;

    if (pSlide && pSlide.id !== roomState.live.slideId) {
      return {
        nextSlide: pSlide,
        nextItemTitle: pItem?.title ?? roomState.serviceTitle,
      };
    }

    const liveIdx = flat.findIndex((entry) => entry.slide.id === roomState.live.slideId);
    if (liveIdx >= 0 && liveIdx + 1 < flat.length) {
      return {
        nextSlide: flat[liveIdx + 1].slide,
        nextItemTitle: flat[liveIdx + 1].itemTitle,
      };
    }

    return {
      nextSlide: pSlide,
      nextItemTitle: pItem?.title ?? roomState.serviceTitle,
    };
  }, [
    roomState.serviceItems,
    roomState.preview.itemId,
    roomState.preview.slideId,
    roomState.live.slideId,
    roomState.serviceTitle,
  ]);

  const isBlackout = roomState.clearState.clearAll || roomState.clearState.clearText;

  return (
    <main
      data-testid="stage-display-view"
      className="min-h-screen bg-[#090A14] text-[#EEF0FF] flex flex-col p-5 gap-4"
    >
      {/* Stage Top Strip */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 rounded-2xl bg-[#181A32] border border-[#2F3363]">
        <div className="flex items-center gap-4">
          <span className="text-sm font-bold tracking-wide text-[#EEF0FF]">
            STAGE CONFIDENCE MONITOR
          </span>
          <span className="text-xs text-[#9A9DC8] flex items-center gap-1.5">
            {syncStatus.connected ? (
              <Wifi className="w-3.5 h-3.5 text-[#5B8CFF]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#E154C7]" />
            )}
            <span>{roomState.roomId}</span>
          </span>
        </div>

        <div className="flex items-center gap-6">
          {/* Service Countdown */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[#9A9DC8]">{roomState.stageTimer.label}</span>
            <span
              className={`font-mono-tabular text-2xl font-bold ${
                remainingSeconds <= 30 && roomState.stageTimer.running
                  ? 'text-[#E154C7]'
                  : 'text-[#E8C56D]'
              }`}
            >
              {timerStr}
            </span>
          </div>

          {/* Wall Clock */}
          <div className="flex items-center gap-2 font-mono-tabular text-2xl font-semibold text-[#5B8CFF]">
            <Clock className="w-5 h-5" />
            <span>{clockStr}</span>
          </div>

          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-xs font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Control</span>
            </button>
          )}
        </div>
      </header>

      {/* Optional Pastor / Band Alert Banner */}
      {roomState.stageMessage.trim() && (
        <div
          role="status"
          className="px-6 py-4 rounded-2xl bg-[#E154C7]/20 border-2 border-[#E154C7] flex items-center gap-3 text-xl font-bold text-[#EEF0FF]"
        >
          <MessageSquare className="w-6 h-6 text-[#E154C7] shrink-0" />
          <span>{roomState.stageMessage}</span>
        </div>
      )}

      {/* Main Split: Current LIVE (Left 65%) + NEXT Slide (Right 35%) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0">
        <section
          aria-label="Current Live Slide for Stage"
          className="lg:col-span-8 rounded-2xl bg-[#121428] border-2 border-[#E154C7] p-6 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between border-b border-[#2F3363] pb-3">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-1 rounded bg-[#E154C7] text-white text-xs font-bold">
                LIVE NOW
              </span>
              <span className="text-base font-semibold text-[#EEF0FF]">
                {liveSlide?.label ?? 'Blank'}
              </span>
            </div>
            {liveSlide?.reference && (
              <span className="text-sm text-[#E8C56D] font-medium">
                {liveSlide.reference}
              </span>
            )}
          </div>

          <div className="my-auto py-6">
            {isBlackout ? (
              <p className="text-3xl text-[#9A9DC8] font-medium text-center">
                (Congregation screen is cleared / black)
              </p>
            ) : liveSlide?.stageText ? (
              <pre className="whitespace-pre-wrap font-mono-tabular text-3xl md:text-4xl leading-relaxed text-[#F6EFE0]">
                {liveSlide.stageText}
              </pre>
            ) : (
              <p className="whitespace-pre-line text-3xl md:text-5xl font-bold leading-snug text-[#FFFFFF]">
                {liveSlide?.text || '—'}
              </p>
            )}
          </div>

          {liveSlide?.notes && (
            <div className="pt-3 border-t border-[#2F3363] text-sm text-[#5B8CFF]">
              Stage Note: {liveSlide.notes}
            </div>
          )}
        </section>

        <section
          aria-label="Next Up Slide for Stage"
          className="lg:col-span-4 rounded-2xl bg-[#181A32] border-2 border-[#5B8CFF] p-6 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between border-b border-[#2F3363] pb-3">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded bg-[#5B8CFF] text-[#0F1020] text-xs font-bold">
                NEXT
              </span>
              <span className="text-sm font-semibold text-[#EEF0FF]">
                {nextSlide?.label ?? 'End of Item'}
              </span>
            </div>
          </div>

          <div className="my-auto py-4">
            {nextSlide?.stageText ? (
              <pre className="whitespace-pre-wrap font-mono-tabular text-xl md:text-2xl leading-relaxed text-[#D5D8F5]">
                {nextSlide.stageText}
              </pre>
            ) : (
              <p className="whitespace-pre-line text-xl md:text-2xl font-medium leading-relaxed text-[#D5D8F5]">
                {nextSlide?.text || '—'}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-[#2F3363] text-xs text-[#9A9DC8]">
            {nextItemTitle}
          </div>
        </section>
      </div>
    </main>
  );
}
