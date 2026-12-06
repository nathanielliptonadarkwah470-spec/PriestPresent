import { useEffect, useRef } from 'react';
import type { BackgroundConfig, MotionPresetId } from '../types/presentation';

interface MotionBackdropCanvasProps {
  background: BackgroundConfig;
  animate?: boolean;
  className?: string;
}

export function MotionBackdropCanvas({
  background,
  animate = true,
  className = '',
}: MotionBackdropCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startTime = performance.now();
    let lastDraw = 0;

    const drawFrame = (now: number) => {
      if (animate && now - lastDraw < 42) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      lastDraw = now;
      const t = (now - startTime) * 0.0006;
      const w = canvas.width;
      const h = canvas.height;
      const preset: MotionPresetId = background.motionPreset ?? 'sanctuary-ripples';

      // Base gradient
      const baseGrad = ctx.createLinearGradient(0, 0, w, h);
      baseGrad.addColorStop(0, background.colorA);
      baseGrad.addColorStop(0.55, background.colorB);
      baseGrad.addColorStop(1, background.colorC ?? background.colorA);
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      if (preset === 'sanctuary-ripples') {
        for (let i = 0; i < 4; i++) {
          const cx = w * (0.25 + 0.5 * Math.sin(t * 0.4 + i * 1.4));
          const cy = h * (0.35 + 0.3 * Math.cos(t * 0.35 + i * 1.1));
          const r = w * (0.35 + 0.12 * Math.sin(t + i));
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          g.addColorStop(0, i % 2 === 0 ? 'rgba(91, 140, 255, 0.24)' : 'rgba(167, 107, 255, 0.16)');
          g.addColorStop(1, 'rgba(15, 16, 32, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      } else if (preset === 'indigo-aurora') {
        ctx.save();
        for (let band = 0; band < 3; band++) {
          ctx.beginPath();
          const yBase = h * (0.28 + band * 0.22);
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 20) {
            const y =
              yBase +
              Math.sin(x * 0.014 + t * (0.8 + band * 0.2) + band) * 18 +
              Math.cos(x * 0.025 - t * 0.6) * 10;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          const g = ctx.createLinearGradient(0, yBase - 40, 0, h);
          g.addColorStop(
            0,
            band === 0
              ? 'rgba(124, 108, 255, 0.22)'
              : band === 1
                ? 'rgba(225, 84, 199, 0.14)'
                : 'rgba(91, 140, 255, 0.18)'
          );
          g.addColorStop(1, 'rgba(15, 16, 32, 0)');
          ctx.fillStyle = g;
          ctx.fill();
        }
        ctx.restore();
      } else if (preset === 'golden-ember') {
        for (let i = 0; i < 12; i++) {
          const px = ((i * 41 + t * 14 * ((i % 3) + 1)) % (w + 40)) - 20;
          const py = h - ((i * 33 + t * 24 * ((i % 2) + 0.7)) % (h + 40));
          const rad = 10 + (i % 5) * 8;
          const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
          g.addColorStop(0, 'rgba(232, 197, 109, 0.26)');
          g.addColorStop(1, 'rgba(232, 197, 109, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (preset === 'cathedral-rays') {
        ctx.save();
        for (let r = 0; r < 5; r++) {
          const angle = 0.25 + r * 0.16 + Math.sin(t * 0.35 + r) * 0.04;
          ctx.beginPath();
          ctx.moveTo(w * 0.5 + (r - 2) * 24, -12);
          ctx.lineTo(w * 0.5 + Math.tan(angle) * h * 1.1 - 40, h + 12);
          ctx.lineTo(w * 0.5 + Math.tan(angle) * h * 1.1 + 50, h + 12);
          ctx.closePath();
          const g = ctx.createLinearGradient(w * 0.5, 0, w * 0.5, h);
          g.addColorStop(0, 'rgba(238, 240, 255, 0.16)');
          g.addColorStop(1, 'rgba(91, 140, 255, 0)');
          ctx.fillStyle = g;
          ctx.fill();
        }
        ctx.restore();
      } else {
        for (let i = 0; i < 3; i++) {
          const cx = w * (0.5 + 0.35 * Math.cos(t * 0.45 + i * 2.1));
          const cy = h * (0.5 + 0.25 * Math.sin(t * 0.55 + i * 1.7));
          const rad = w * 0.48;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          g.addColorStop(0, i === 1 ? 'rgba(225, 84, 199, 0.18)' : 'rgba(124, 108, 255, 0.22)');
          g.addColorStop(1, 'rgba(15, 16, 32, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      }

      if (animate) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(startTime);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [background.colorA, background.colorB, background.colorC, background.motionPreset, animate]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={180}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
