import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackgroundConfig,
  ClearState,
  LayerState,
  Slide,
  SlideTemplate,
  StageTimerState,
  TextStyleConfig,
  TransitionConfig,
} from '../types/presentation';
import { MotionBackdropCanvas } from './MotionBackdropCanvas';
import { computeRemainingSeconds, formatCountdown } from '../utils/timerUtils';
import {
  applyTextCase,
  computeAutoFitFontSize,
  countRevealUnits,
  tokenizeForReveal,
} from '../utils/revealEngine';

interface SlideCanvasProps {
  slide: Slide | null;
  background: BackgroundConfig | null;
  template: SlideTemplate;
  globalTextStyle: TextStyleConfig;
  clearState: ClearState;
  layers?: LayerState;
  stageTimer?: StageTimerState;
  transition?: TransitionConfig;
  liveRevealedCount?: number;
  animateBackground?: boolean;
  showSafeGuides?: boolean;
  className?: string;
  testId?: string;
}

export function SlideCanvas({
  slide,
  background,
  template,
  globalTextStyle,
  clearState,
  layers,
  stageTimer,
  transition = { type: 'fade', durationMs: 400 },
  liveRevealedCount,
  animateBackground = true,
  showSafeGuides = false,
  className = '',
  testId,
}: SlideCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.3);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  // Measure container width to scale 1920x1080 virtual canvas proportionally
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setScale(rect.width / 1920);
      }
    };
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(updateScale);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Clock and countdown timer update
  const [countdownNow, setCountdownNow] = useState(() => Date.now());
  useEffect(() => {
    if (!layers?.clockOverlayEnabled && !stageTimer?.showOnOutput) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setCountdownNow(now);
      setClockText(
        new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    }, 1000);
    return () => clearInterval(id);
  }, [layers?.clockOverlayEnabled, stageTimer?.showOnOutput]);

  const effectiveStyle: TextStyleConfig = useMemo(
    () => ({
      ...globalTextStyle,
      ...(template.defaultStyle ?? {}),
      ...(slide?.styleOverride ?? {}),
    }),
    [globalTextStyle, template.defaultStyle, slide?.styleOverride]
  );

  const rawText = slide?.text ?? '';
  const casedText = applyTextCase(rawText, effectiveStyle.textCase);
  const revealCfg = slide?.reveal;
  const totalUnits = useMemo(
    () => (revealCfg ? countRevealUnits(casedText, revealCfg.mode) : 1),
    [casedText, revealCfg]
  );

  const [autoRevealed, setAutoRevealed] = useState(999);

  useEffect(() => {
    if (!revealCfg || revealCfg.mode === 'all') {
      setAutoRevealed(999);
      return;
    }
    if (revealCfg.clickToAdvance) {
      return;
    }
    if (!animateBackground) {
      setAutoRevealed(999);
      return;
    }
    setAutoRevealed(1);
    const interval = window.setInterval(() => {
      setAutoRevealed((prev) => {
        if (prev >= totalUnits) {
          window.clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, Math.max(40, revealCfg.stepMs || 150));
    return () => clearInterval(interval);
  }, [slide?.id, revealCfg?.mode, revealCfg?.stepMs, revealCfg?.clickToAdvance, totalUnits, animateBackground]);

  const effectiveRevealedCount = useMemo(() => {
    if (!revealCfg || revealCfg.mode === 'all') return 999;
    if (revealCfg.clickToAdvance) {
      return liveRevealedCount ?? revealCfg.revealedCount ?? 1;
    }
    return autoRevealed;
  }, [revealCfg, liveRevealedCount, autoRevealed]);

  const tokens = useMemo(() => {
    if (!revealCfg || revealCfg.mode === 'all') {
      return [{ text: casedText, unitIndex: 0, visible: true }];
    }
    return tokenizeForReveal(casedText, revealCfg.mode, effectiveRevealedCount);
  }, [casedText, revealCfg, effectiveRevealedCount]);

  const computedFontSize = useMemo(() => {
    if (!effectiveStyle.autoFit) return effectiveStyle.fontSize;
    return computeAutoFitFontSize(
      effectiveStyle.fontSize,
      casedText,
      template.mainBox.width,
      template.mainBox.height
    );
  }, [
    effectiveStyle.autoFit,
    effectiveStyle.fontSize,
    casedText,
    template.mainBox.width,
    template.mainBox.height,
  ]);

  const isBlackout = clearState.clearAll;
  const showBg = !isBlackout && !clearState.clearBackground && background !== null;
  const showText =
    !isBlackout &&
    !clearState.clearText &&
    !clearState.blankText &&
    slide !== null &&
    slide.kind !== 'blank';
  const showMedia = !isBlackout && !clearState.clearMedia;

  const transitionCss =
    transition.type === 'none'
      ? 'none'
      : `opacity ${transition.durationMs}ms cubic-bezier(0.16, 1, 0.3, 1), transform ${transition.durationMs}ms cubic-bezier(0.16, 1, 0.3, 1)`;

  const videoMaskActive = Boolean(slide?.mask?.videoTextFill);

  const maskFillBackground = useMemo(() => {
    const src = slide?.mask?.fillSource ?? 'motion-aurora';
    if (src === 'custom-image' && slide?.mask?.customFillUrl) {
      return `url("${slide.mask.customFillUrl}") center / cover no-repeat`;
    }
    if (src === 'motion-water') {
      return 'linear-gradient(120deg, #67E8F9 0%, #5B8CFF 30%, #A76BFF 65%, #38BDF8 100%)';
    }
    if (src === 'motion-ember') {
      return 'linear-gradient(120deg, #FDE68A 0%, #F59E0B 35%, #E154C7 70%, #FBBF24 100%)';
    }
    return 'linear-gradient(120deg, #EEF0FF 0%, #5B8CFF 28%, #E154C7 58%, #A76BFF 85%, #EEF0FF 100%)';
  }, [slide?.mask?.fillSource, slide?.mask?.customFillUrl]);

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      className={`relative w-full aspect-video overflow-hidden bg-black select-none ${className}`}
    >
      {/* Fixed 1920x1080 virtual coordinate stage scaled via CSS transform */}
      <div
        style={{
          width: 1920,
          height: 1080,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
        className="absolute top-0 left-0 overflow-hidden bg-[#05060D]"
      >
        {/* LAYER 1: Background */}
        {showBg && background && (
          <div
            className="absolute inset-0"
            style={{
              filter: background.blur > 0 ? `blur(${background.blur}px)` : undefined,
              transform: background.blur > 0 ? 'scale(1.06)' : undefined,
              transition: transitionCss,
            }}
          >
            {background.type === 'motion' && (
              <MotionBackdropCanvas background={background} animate={animateBackground} />
            )}

            {background.type === 'solid' && (
              <div className="w-full h-full" style={{ backgroundColor: background.colorA }} />
            )}

            {background.type === 'gradient' && (
              <div
                className="w-full h-full"
                style={{
                  background: `linear-gradient(135deg, ${background.colorA} 0%, ${background.colorB} 60%, ${
                    background.colorC ?? background.colorB
                  } 100%)`,
                }}
              />
            )}

            {background.type === 'image' && showMedia && background.imageUrl && (
              <img
                src={background.imageUrl}
                alt={background.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}

            {background.type === 'video' && showMedia && background.videoUrl && (
              <video
                src={background.videoUrl}
                autoPlay={animateBackground}
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            )}

            {/* Color Overlay */}
            {background.overlayOpacity > 0 && (
              <div
                className="absolute inset-0"
                style={{
                  backgroundColor: background.overlayColor,
                  opacity: background.overlayOpacity,
                }}
              />
            )}

            {/* Dimming scrim */}
            {background.dim > 0 && (
              <div
                className="absolute inset-0 bg-black"
                style={{ opacity: background.dim }}
              />
            )}

            {/* Vignette */}
            {background.vignette > 0 && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,${background.vignette}) 100%)`,
                }}
              />
            )}
          </div>
        )}

        {/* Safe Area Guides (for layout designer / preview overlay when enabled) */}
        {showSafeGuides && (
          <div className="absolute inset-0 pointer-events-none z-30">
            <div
              className="absolute border border-dashed border-[#5B8CFF]/45"
              style={{ left: '5%', top: '5%', width: '90%', height: '90%' }}
            />
            <div
              className="absolute border border-dashed border-[#A76BFF]/45"
              style={{ left: '10%', top: '10%', width: '80%', height: '80%' }}
            />
          </div>
        )}

        {/* LAYER 2: Main Slide Text */}
        {showText && template.mainBox.visible && (
          <div
            key={slide?.id ?? 'empty'}
            style={{
              left: `${template.mainBox.x}%`,
              top: `${template.mainBox.y}%`,
              width: `${template.mainBox.width}%`,
              height: `${template.mainBox.height}%`,
              transform: `rotate(${template.mainBox.rotation}deg)`,
              transition: transitionCss,
            }}
            className="absolute z-10 flex flex-col justify-center px-8"
          >
            <div
              style={{
                backgroundColor: effectiveStyle.backdropStrip
                  ? `rgba(10, 12, 26, ${effectiveStyle.backdropOpacity})`
                  : 'transparent',
                backdropFilter: effectiveStyle.backdropStrip
                  ? `blur(${effectiveStyle.backdropBlur}px)`
                  : undefined,
                borderRadius: effectiveStyle.backdropStrip ? 20 : 0,
                padding: effectiveStyle.backdropStrip ? '28px 44px' : '8px 12px',
              }}
            >
              <div
                className="whitespace-pre-line"
                style={{
                  fontFamily: `"${effectiveStyle.fontFamily}", sans-serif`,
                  fontSize: `${computedFontSize}px`,
                  fontWeight: effectiveStyle.fontWeight,
                  fontStyle: effectiveStyle.italic ? 'italic' : 'normal',
                  lineHeight: effectiveStyle.lineHeight,
                  letterSpacing: `${effectiveStyle.letterSpacing}em`,
                  textAlign: effectiveStyle.align,
                  opacity: effectiveStyle.opacity,
                  color: videoMaskActive
                    ? 'transparent'
                    : effectiveStyle.useGradientFill
                      ? 'transparent'
                      : effectiveStyle.color,
                  backgroundImage: videoMaskActive
                    ? maskFillBackground
                    : effectiveStyle.useGradientFill
                      ? `linear-gradient(180deg, ${effectiveStyle.gradientFrom}, ${effectiveStyle.gradientTo})`
                      : undefined,
                  backgroundSize: videoMaskActive ? '240% 240%' : undefined,
                  backgroundClip:
                    videoMaskActive || effectiveStyle.useGradientFill ? 'text' : undefined,
                  WebkitBackgroundClip:
                    videoMaskActive || effectiveStyle.useGradientFill ? 'text' : undefined,
                  WebkitTextStroke:
                    effectiveStyle.outlineWidth > 0
                      ? `${effectiveStyle.outlineWidth}px ${effectiveStyle.outlineColor}`
                      : undefined,
                  textShadow:
                    !videoMaskActive && !effectiveStyle.useGradientFill
                      ? [
                          effectiveStyle.shadowBlur > 0
                            ? `0 6px ${effectiveStyle.shadowBlur}px rgba(0,0,0,${effectiveStyle.shadowOpacity})`
                            : '',
                          effectiveStyle.glowBlur > 0
                            ? `0 0 ${effectiveStyle.glowBlur}px ${effectiveStyle.glowColor}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(', ') || undefined
                      : undefined,
                  filter:
                    videoMaskActive && effectiveStyle.shadowBlur > 0
                      ? `drop-shadow(0 6px ${Math.round(effectiveStyle.shadowBlur * 0.6)}px rgba(0,0,0,${
                          effectiveStyle.shadowOpacity
                        }))`
                      : undefined,
                  animation:
                    videoMaskActive && animateBackground
                      ? 'pp-gradient-flow 9s ease infinite'
                      : undefined,
                }}
              >
                {tokens.map((tok, idx) => {
                  if (tok.isBreak) {
                    return <br key={`br-${idx}`} />;
                  }
                  const revealStyleType = revealCfg?.style ?? 'fade';
                  const hiddenTransform =
                    revealStyleType === 'wipe'
                      ? 'translateY(14px)'
                      : revealStyleType === 'gradient-sweep'
                        ? 'translateX(-12px)'
                        : 'none';
                  return (
                    <span
                      key={`tok-${idx}`}
                      style={{
                        opacity: tok.visible ? 1 : 0,
                        transform: tok.visible ? 'translate(0, 0)' : hiddenTransform,
                        display: tok.unitIndex >= 0 && revealCfg?.mode === 'line' ? 'inline-block' : 'inline',
                        transition:
                          revealCfg && revealCfg.mode !== 'all'
                            ? 'opacity 260ms ease, transform 260ms ease'
                            : undefined,
                      }}
                    >
                      {tok.text}
                    </span>
                  );
                })}
              </div>

              {/* Dual Translation Secondary Text (e.g. WEB alongside KJV) */}
              {slide?.secondaryText && (
                <div
                  style={{
                    marginTop: `${effectiveStyle.paragraphGap + 8}px`,
                    fontFamily: `"${effectiveStyle.fontFamily}", sans-serif`,
                    fontSize: `${Math.max(22, Math.round(computedFontSize * 0.54))}px`,
                    fontWeight: 400,
                    lineHeight: 1.4,
                    textAlign: effectiveStyle.align,
                    color: '#D5D8F5',
                    opacity: 0.92,
                    textShadow: '0 3px 12px rgba(0,0,0,0.65)',
                  }}
                >
                  {slide.secondaryText}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Reference / Attribution Box */}
        {showText && slide?.reference && template.referenceBox.visible && (
          <div
            style={{
              left: `${template.referenceBox.x}%`,
              top: `${template.referenceBox.y}%`,
              width: `${template.referenceBox.width}%`,
              height: `${template.referenceBox.height}%`,
              transform: `rotate(${template.referenceBox.rotation}deg)`,
              transition: transitionCss,
            }}
            className="absolute z-10 flex items-center justify-center px-8"
          >
            <div
              style={{
                width: '100%',
                fontFamily: `"${effectiveStyle.fontFamily}", sans-serif`,
                fontSize: `${effectiveStyle.referenceFontSize}px`,
                fontWeight: 600,
                textAlign: effectiveStyle.align,
                color: effectiveStyle.referenceColor,
                letterSpacing: '0.04em',
                textShadow:
                  effectiveStyle.shadowBlur > 0
                    ? `0 4px 14px rgba(0,0,0,${effectiveStyle.shadowOpacity})`
                    : undefined,
              }}
            >
              {slide.reference}
            </div>
          </div>
        )}

        {/* LAYER 3: Lower Third Banner */}
        {!isBlackout && layers?.lowerThirdEnabled && (
          <div
            className="absolute left-[6%] bottom-[7%] z-20 px-10 py-6 rounded-2xl border border-[#7C6CFF]/45 bg-[#121429]/88 backdrop-blur-md shadow-2xl"
            style={{ maxWidth: '58%' }}
          >
            <div className="text-[36px] font-bold text-[#EEF0FF] leading-tight">
              {layers.lowerThirdTitle}
            </div>
            {layers.lowerThirdSubtitle && (
              <div className="text-[24px] text-[#E8C56D] mt-1 font-medium">
                {layers.lowerThirdSubtitle}
              </div>
            )}
          </div>
        )}

        {/* LAYER 4: Announcements / Sanctuary Alert */}
        {!isBlackout && layers?.announcementEnabled && layers.announcementText && (
          <div className="absolute top-0 inset-x-0 z-20 bg-[#181A32]/92 border-b border-[#5B8CFF]/40 px-12 py-5 backdrop-blur-md flex items-center justify-center">
            <div className="text-[28px] font-semibold text-[#EEF0FF] tracking-wide text-center">
              {layers.announcementText}
            </div>
          </div>
        )}

        {/* LAYER 5a: Logo Overlay */}
        {!isBlackout && showMedia && layers?.logoOverlayEnabled && template.logoBox.visible && (
          <div
            style={{
              left: `${template.logoBox.x}%`,
              top: `${template.logoBox.y}%`,
              width: `${template.logoBox.width}%`,
              height: `${template.logoBox.height}%`,
              transform: `rotate(${template.logoBox.rotation}deg)`,
            }}
            className="absolute z-20 flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0F1020]/55 border border-[#2F3363]/70 backdrop-blur-sm"
          >
            {layers.logoImageUrl ? (
              <img
                src={layers.logoImageUrl}
                alt={layers.logoText || 'Church Logo'}
                referrerPolicy="no-referrer"
                className="h-full max-h-[54px] w-auto object-contain"
              />
            ) : null}
            {layers.logoText && (
              <span className="text-[24px] font-semibold text-[#EEF0FF] truncate">
                {layers.logoText}
              </span>
            )}
          </div>
        )}

        {/* LAYER 5b: Clock Overlay */}
        {!isBlackout && showMedia && layers?.clockOverlayEnabled && template.clockBox.visible && (
          <div
            style={{
              left: `${template.clockBox.x}%`,
              top: `${template.clockBox.y}%`,
              width: `${template.clockBox.width}%`,
              height: `${template.clockBox.height}%`,
              transform: `rotate(${template.clockBox.rotation}deg)`,
            }}
            className="absolute z-20 flex items-center justify-center rounded-xl bg-[#0F1020]/55 border border-[#2F3363]/70 backdrop-blur-sm"
          >
            <span className="font-mono-tabular text-[30px] font-semibold text-[#EEF0FF]">
              {clockText}
            </span>
          </div>
        )}

        {/* LAYER 5c: Pre-Service Countdown Overlay */}
        {!isBlackout && stageTimer?.showOnOutput && (
          <div className="absolute bottom-[7%] right-[5%] z-20 px-8 py-4 rounded-2xl bg-[#0F1020]/82 border border-[#7C6CFF]/60 backdrop-blur-md text-right shadow-2xl">
            <div className="text-[22px] font-medium text-[#9A9DC8]">
              {stageTimer.label}
            </div>
            <div className="font-mono-tabular text-[56px] font-bold text-[#E8C56D] leading-none mt-1">
              {formatCountdown(computeRemainingSeconds(stageTimer, countdownNow))}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes pp-gradient-flow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>
    </div>
  );
}
