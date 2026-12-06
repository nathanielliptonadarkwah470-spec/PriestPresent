import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { PresentationRoomState } from '../types/presentation';

type StreamMode = 'lower-third' | 'chroma-green' | 'transparent';

interface StreamOutputViewProps {
  roomState: PresentationRoomState;
  onExit?: () => void;
}

export function StreamOutputView({ roomState, onExit }: StreamOutputViewProps) {
  const [mode, setMode] = useState<StreamMode>('lower-third');
  const [hudVisible, setHudVisible] = useState(true);

  useEffect(() => {
    let t: number | null = null;
    const wake = () => {
      setHudVisible(true);
      if (t) window.clearTimeout(t);
      t = window.setTimeout(() => setHudVisible(false), 3000);
    };
    wake();
    window.addEventListener('mousemove', wake);
    return () => {
      window.removeEventListener('mousemove', wake);
      if (t) window.clearTimeout(t);
    };
  }, []);

  const liveSlide = roomState.liveSlideSnapshot;
  const hidden =
    roomState.clearState.clearAll ||
    roomState.clearState.clearText ||
    roomState.clearState.blankText ||
    !liveSlide ||
    liveSlide.kind === 'blank';

  const bgColor =
    mode === 'chroma-green' ? '#00FF00' : 'transparent';

  return (
    <main
      data-testid="obs-stream-view"
      style={{ backgroundColor: bgColor }}
      className="relative w-screen h-screen overflow-hidden flex flex-col justify-end"
    >
      {/* Broadcast Lower-Third Overlay */}
      {!hidden && (
        <div className="w-full px-12 pb-10 flex justify-center">
          <div
            className={
              mode === 'transparent'
                ? 'w-full max-w-5xl px-10 py-6 text-center drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)]'
                : 'w-full max-w-5xl rounded-2xl bg-[#0F1020]/88 border border-[#7C6CFF]/60 px-10 py-6 backdrop-blur-md shadow-2xl text-center'
            }
          >
            <p className="whitespace-pre-line text-3xl md:text-4xl font-bold text-[#FFFFFF] leading-snug">
              {liveSlide.text}
            </p>
            {liveSlide.secondaryText && (
              <p className="mt-2 text-xl text-[#D5D8F5]">
                {liveSlide.secondaryText}
              </p>
            )}
            {liveSlide.reference && (
              <p className="mt-2 text-base font-semibold text-[#E8C56D] tracking-wide">
                {liveSlide.reference}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Optional Speaker Lower Third */}
      {!roomState.clearState.clearAll && roomState.layers.lowerThirdEnabled && (
        <div className="fixed left-10 bottom-10 rounded-xl bg-[#181A32]/92 border border-[#E154C7] px-6 py-3.5 shadow-xl">
          <div className="text-xl font-bold text-[#EEF0FF]">
            {roomState.layers.lowerThirdTitle}
          </div>
          {roomState.layers.lowerThirdSubtitle && (
            <div className="text-sm text-[#E8C56D]">
              {roomState.layers.lowerThirdSubtitle}
            </div>
          )}
        </div>
      )}

      {/* Auto-hiding OBS Mode Switcher */}
      <div
        className={`fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#181A32]/95 border border-[#2F3363] px-3 py-2 text-xs text-[#EEF0FF] transition-opacity ${
          hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span className="text-[#9A9DC8]">OBS Mode:</span>
        <select
          aria-label="OBS Stream background mode"
          value={mode}
          onChange={(e) => setMode(e.target.value as StreamMode)}
          className="bg-[#0F1020] border border-[#2F3363] rounded px-2 py-1 text-xs"
        >
          <option value="lower-third">Transparent Lower-Thirds</option>
          <option value="chroma-green">Chroma Key Green (#00FF00)</option>
          <option value="transparent">Alpha Overlay</option>
        </select>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22254A] hover:bg-[#2F3363]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Control</span>
          </button>
        )}
      </div>
    </main>
  );
}
