export type SlideKind = 'lyrics' | 'scripture' | 'announcement' | 'blank' | 'media';

export type TransitionType = 'fade' | 'slide' | 'zoom' | 'none';

export type BackgroundType = 'motion' | 'gradient' | 'solid' | 'image' | 'video';

export type MotionPresetId =
  | 'sanctuary-ripples'
  | 'indigo-aurora'
  | 'golden-ember'
  | 'cathedral-rays'
  | 'velvet-waves';

export interface BackgroundConfig {
  id: string;
  name: string;
  type: BackgroundType;
  motionPreset?: MotionPresetId;
  colorA: string;
  colorB: string;
  colorC?: string;
  imageUrl?: string;
  videoUrl?: string;
  blur: number; // 0-24 px
  dim: number; // 0-0.9 opacity
  overlayColor: string;
  overlayOpacity: number; // 0-0.8
  vignette: number; // 0-0.9
}

export type TextCase = 'none' | 'uppercase' | 'lowercase';
export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export type RevealMode = 'all' | 'line' | 'word' | 'letter';
export type RevealStyle = 'fade' | 'wipe' | 'gradient-sweep';

export interface RevealConfig {
  mode: RevealMode;
  style: RevealStyle;
  stepMs: number; // auto timing per unit when auto-advancing
  clickToAdvance: boolean;
  revealedCount: number; // used for live click-to-advance or synced progress
}

export interface MaskConfig {
  videoTextFill: boolean; // Fill letters with video/motion/image
  fillSource: 'inherit-bg' | 'motion-aurora' | 'motion-water' | 'motion-ember' | 'custom-image';
  customFillUrl?: string;
  featherEdge: number; // 0-20
}

export interface TextStyleConfig {
  fontFamily: string;
  fontSize: number; // px relative to 1920x1080 base canvas (e.g. 56-96)
  referenceFontSize: number;
  fontWeight: number; // 300-900
  italic: boolean;
  autoFit: boolean;
  lineHeight: number;
  letterSpacing: number; // em
  paragraphGap: number; // px
  align: TextAlign;
  textCase: TextCase;
  color: string;
  opacity: number; // 0-1
  useGradientFill: boolean;
  gradientFrom: string;
  gradientTo: string;
  referenceColor: string;
  shadowBlur: number;
  shadowOpacity: number;
  outlineWidth: number;
  outlineColor: string;
  glowBlur: number;
  glowColor: string;
  backdropStrip: boolean;
  backdropOpacity: number;
  backdropBlur: number;
}

export interface LayoutBox {
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  width: number; // percentage 5-100
  height: number; // percentage 5-100
  rotation: number; // degrees -45 to 45
  visible: boolean;
}

export interface SlideTemplate {
  id: string;
  name: string;
  kind: SlideKind;
  showSafeGuides?: boolean;
  mainBox: LayoutBox;
  referenceBox: LayoutBox;
  logoBox: LayoutBox;
  clockBox: LayoutBox;
  defaultStyle: Partial<TextStyleConfig>;
}

export interface Slide {
  id: string;
  label: string; // e.g., "Verse 1", "Chorus", "John 3:16"
  kind: SlideKind;
  text: string;
  secondaryText?: string; // e.g. side-by-side translation
  stageText?: string; // chords & worship cues shown on Stage Display only
  reference?: string;
  templateId: string;
  backgroundOverride?: BackgroundConfig;
  styleOverride?: Partial<TextStyleConfig>;
  mask?: MaskConfig;
  reveal?: RevealConfig;
  notes?: string;
}

export interface SongSection {
  id: string;
  label: string; // "Verse 1", "Chorus", "Bridge"
  lyrics: string;
  stageChords?: string; // lyrics with inline chords for Stage Display
}

export interface Song {
  id: string;
  title: string;
  author: string;
  tags: string[];
  ccli?: string;
  sections: SongSection[];
  arrangement: string[]; // array of section IDs
  defaultBackgroundId?: string;
  defaultTemplateId?: string;
  updatedAt: number;
}

export interface ServiceItem {
  id: string;
  title: string;
  kind: SlideKind;
  sourceSongId?: string;
  slides: Slide[];
  background?: BackgroundConfig;
  templateId: string;
}

export interface ServiceTemplate {
  id: string;
  name: string;
  items: ServiceItem[];
  createdAt: number;
}

export interface ClearState {
  clearText: boolean;
  clearBackground: boolean;
  clearMedia: boolean;
  clearAll: boolean;
  blankText: boolean;
}

export interface LayerState {
  lowerThirdEnabled: boolean;
  lowerThirdTitle: string;
  lowerThirdSubtitle: string;
  announcementEnabled: boolean;
  announcementText: string;
  logoOverlayEnabled: boolean;
  logoText: string;
  logoImageUrl?: string;
  clockOverlayEnabled: boolean;
}

export interface StageTimerState {
  label: string;
  durationSeconds: number;
  remainingAtPause: number;
  running: boolean;
  startedAt: number | null;
  showOnOutput: boolean;
}

export interface TransitionConfig {
  type: TransitionType;
  durationMs: number;
}

export interface ThemePreset {
  id: 'analogous' | 'classic' | 'modern' | 'light';
  name: string;
  bg: string;
  panel: string;
  raised: string;
  border: string;
  previewAccent: string;
  selectedAccent: string;
  buttonAccent: string;
  liveAccent: string;
  text: string;
  muted: string;
}

export interface BibleVerse {
  book: string;
  chapter: number;
  verse: number;
  text: string;
}

export type BibleDataMap = Record<string, Record<string, Record<string, string>>>;

export interface BibleTranslation {
  id: string; // e.g., 'KJV', 'WEB'
  name: string;
  source: 'builtin' | 'imported' | 'api';
  books: BibleDataMap;
}

export interface CustomFont {
  id: string;
  name: string;
  dataUrl: string;
}

export type PanelId = 'service' | 'stages' | 'library';

export interface WorkspaceLayout {
  order: PanelId[];
  visible: Record<PanelId, boolean>;
  widths: Record<PanelId, number>; // percentages summing to ~100 for visible panels
}

export interface LivePointer {
  itemId: string | null;
  slideId: string | null;
}

export interface PresentationRoomState {
  roomId: string;
  version: number;
  updatedAt: number;
  serviceTitle: string;
  serviceItems: ServiceItem[];
  songs: Song[];
  templates: SlideTemplate[];
  backgrounds: BackgroundConfig[];
  defaultBackgroundId: string;
  globalTextStyle: TextStyleConfig;
  preview: LivePointer;
  live: LivePointer;
  liveSlideSnapshot: Slide | null;
  liveBackgroundSnapshot: BackgroundConfig | null;
  liveRevealedCount: number;
  clearState: ClearState;
  layers: LayerState;
  stageTimer: StageTimerState;
  stageMessage: string;
  volunteerLocked: boolean;
  transition: TransitionConfig;
  customFonts: CustomFont[];
}

export type ClientRole = 'control' | 'output' | 'stage' | 'remote' | 'stream';

export interface RoomPresence {
  clientId: string;
  role: ClientRole;
  deviceLabel: string;
  connectedAt: number;
}
