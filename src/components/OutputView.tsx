import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, ArrowLeft, Wifi, WifiOff } from 'lucide-react';
import type { PresentationRoomState } from '../types/presentation';
import { DEFAULT_TEMPLATES } from '../data/defaultData';
import { SlideCanvas } from './SlideCanvas';
import type { SyncConnectionStatus } from '../utils/syncEngine';

interface OutputViewProps {
  roomState: PresentationRoomState;
  syncStatus: SyncConnectionStatus;
  onExitOutput?: () => void;
}

export function OutputView({ roomState, syncStatus, onExitOutput }: OutputViewProps) {
  const [hudVisible, setHudVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let hideTimer: number | null = null;
    const resetHud = () => {
      setHudVisible(true);
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => setHudVisible(false), 3200);
    };
    resetHud();
    window.addEventListener('mousemove', resetHud);
    window.addEventListener('keydown', resetHud);
    return () => {
      window.removeEventListener('mousemove', resetHud);
      window.removeEventListener('keydown', resetHud);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in embedded sandboxes
    }
  };

  const liveSlide = roomState.liveSlideSnapshot;
  const liveBg =
    liveSlide?.backgroundOverride ??
    roomState.liveBackgroundSnapshot ??
    roomState.backgrounds.find((b) => b.id === roomState.defaultBackgroundId) ??
    roomState.backgrounds[0] ??
    null;

  const template =
    roomState.templates.find((t) => t.id === liveSlide?.templateId) ??
    roomState.templates[0] ??
    DEFAULT_TEMPLATES[0];

  return (
    <main
      data-testid="projector-output-view"
      className="relative w-screen h-screen bg-black flex items-center justify-center overflow-hidden"
    >
      <div className="w-full h-full flex items-center justify-center">
        <div className="w-full max-w-[177.78vh] aspect-video">
          <SlideCanvas
            slide={liveSlide}
            background={liveBg}
            template={template}
            globalTextStyle={roomState.globalTextStyle}
            clearState={roomState.clearState}
            layers={roomState.layers}
            stageTimer={roomState.stageTimer}
            transition={roomState.transition}
            liveRevealedCount={roomState.liveRevealedCount}
            animateBackground={true}
            testId="output-stage-canvas"
          />
        </div>
      </div>

      {/* Auto-hiding Projector HUD */}
      <div
        className={`fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#181A32]/90 border border-[#2F3363] px-3 py-2 text-xs text-[#EEF0FF] backdrop-blur-md transition-opacity duration-300 ${
          hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span className="flex items-center gap-1.5 text-[#9A9DC8]">
          {syncStatus.connected ? (
            <Wifi className="w-3.5 h-3.5 text-[#5B8CFF]" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-[#E154C7]" />
          )}
          <span>Room: {roomState.roomId}</span>
        </span>
        <span className="text-[#2F3363]">|</span>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] transition-colors whitespace-nowrap"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span>{isFullscreen ? 'Windowed' : 'Fullscreen'}</span>
        </button>
        {onExitOutput && (
          <button
            type="button"
            onClick={onExitOutput}
            aria-label="Return to Control Console"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#7C6CFF]/20 hover:bg-[#7C6CFF]/35 text-[#EEF0FF] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Control</span>
          </button>
        )}
      </div>
    </main>
  );
}
