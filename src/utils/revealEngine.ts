import type { RevealMode, TextCase } from '../types/presentation';

export function applyTextCase(text: string, textCase: TextCase): string {
  if (textCase === 'uppercase') return text.toUpperCase();
  if (textCase === 'lowercase') return text.toLowerCase();
  return text;
}

/**
 * Counts total revealable units (lines, words, or characters) in text.
 */
export function countRevealUnits(text: string, mode: RevealMode): number {
  const clean = text.trim();
  if (!clean) return 0;
  if (mode === 'all') return 1;
  if (mode === 'line') {
    return clean.split('\n').filter((l) => l.trim().length > 0).length;
  }
  if (mode === 'word') {
    return clean.split(/\s+/).filter((w) => w.length > 0).length;
  }
  return Array.from(clean.replace(/\n/g, '')).length;
}

/**
 * Splits text into renderable reveal tokens preserving line breaks.
 */
export interface RevealToken {
  text: string;
  isBreak?: boolean;
  unitIndex: number; // -1 for breaks/spaces
  visible: boolean;
}

export function tokenizeForReveal(
  text: string,
  mode: RevealMode,
  revealedCount: number
): RevealToken[] {
  if (mode === 'all') {
    return [{ text, unitIndex: 0, visible: revealedCount > 0 }];
  }

  const lines = text.split('\n');
  const tokens: RevealToken[] = [];
  let unitIdx = 0;

  if (mode === 'line') {
    lines.forEach((line, lIdx) => {
      if (lIdx > 0) tokens.push({ text: '\n', isBreak: true, unitIndex: -1, visible: true });
      const idx = unitIdx++;
      tokens.push({
        text: line,
        unitIndex: idx,
        visible: idx < revealedCount,
      });
    });
    return tokens;
  }

  if (mode === 'word') {
    lines.forEach((line, lIdx) => {
      if (lIdx > 0) tokens.push({ text: '\n', isBreak: true, unitIndex: -1, visible: true });
      const parts = line.split(/(\s+)/);
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          tokens.push({ text: part, unitIndex: -1, visible: true });
        } else {
          const idx = unitIdx++;
          tokens.push({
            text: part,
            unitIndex: idx,
            visible: idx < revealedCount,
          });
        }
      });
    });
    return tokens;
  }

  // letter mode
  lines.forEach((line, lIdx) => {
    if (lIdx > 0) tokens.push({ text: '\n', isBreak: true, unitIndex: -1, visible: true });
    for (const ch of Array.from(line)) {
      const idx = unitIdx++;
      tokens.push({
        text: ch,
        unitIndex: idx,
        visible: idx < revealedCount,
      });
    }
  });
  return tokens;
}

/**
 * Computes an auto-fit font size multiplier based on character/line density inside a box.
 */
export function computeAutoFitFontSize(
  baseFontSize: number,
  text: string,
  boxWidthPct: number,
  boxHeightPct: number
): number {
  const clean = text.trim();
  if (!clean) return baseFontSize;

  const lines = clean.split('\n');
  const lineCount = lines.length;
  const maxLineLen = Math.max(...lines.map((l) => l.length), 1);

  const areaFactor = (boxWidthPct / 84) * (boxHeightPct / 64);
  const effectiveChars = maxLineLen * Math.max(1, lineCount * 0.72);
  const threshold = 95 * Math.max(0.4, areaFactor);

  if (effectiveChars <= threshold) {
    return baseFontSize;
  }

  const ratio = Math.sqrt(threshold / effectiveChars);
  return Math.max(24, Math.round(baseFontSize * Math.max(0.45, Math.min(1, ratio))));
}
