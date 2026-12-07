import { useMemo, useState } from 'react';
import {
  BookOpen,
  Music,
  Image as ImageIcon,
  Type,
  Layers,
  Search,
  Plus,
  Upload,
  Download,
  Sparkles,
  Trash2,
  ArrowUp,
  ArrowDown,
  Edit3,
  Check,
  FolderOpen,
} from 'lucide-react';
import type {
  BackgroundConfig,
  BibleTranslation,
  CustomFont,
  LayerState,
  MaskConfig,
  PresentationRoomState,
  RevealConfig,
  RevealMode,
  RevealStyle,
  ServiceItem,
  Slide,
  Song,
  SongSection,
  StageTimerState,
  TextAlign,
  TextCase,
  TextStyleConfig,
  TransitionConfig,
  TransitionType,
} from '../types/presentation';
import { BUNDLED_FONTS } from '../data/defaultData';
import { buildScriptureSlides, lookupVerses } from '../utils/bibleEngine';
import { buildSlidesFromSong, parseLyricsToSections } from '../utils/songParser';
import { importSongFromText } from '../utils/songImporters';
import { computeRemainingSeconds, formatCountdown } from '../utils/timerUtils';

export type LibraryTab = 'scripture' | 'songs' | 'media' | 'text' | 'layers';

interface LibraryInspectorPanelProps {
  roomState: PresentationRoomState;
  activeTab: LibraryTab;
  onChangeTab: (tab: LibraryTab) => void;
  translations: BibleTranslation[];
  apiConfig: { provider: 'none' | 'esv' | 'apibible'; apiKey: string; bibleId: string };
  previewSlide: Slide | null;
  previewItem: ServiceItem | null;
  previewBackground: BackgroundConfig | null;
  onAddServiceItem: (item: ServiceItem, goLiveImmediately?: boolean) => void;
  onPreviewTransientSlide: (slide: Slide, bg?: BackgroundConfig, goLive?: boolean) => void;
  onUpdateSongs: (songs: Song[]) => void;
  onImportSongs: (songs: Song[]) => void;
  onUpdatePreviewSlide: (
    updated: Partial<Slide>,
    scope: 'slide' | 'item' | 'type'
  ) => void;
  onUpdateTextStyle: (
    patch: Partial<TextStyleConfig>,
    scope: 'slide' | 'item' | 'type' | 'global'
  ) => void;
  onBumpFontSize: (delta: number, scope: 'slide' | 'item' | 'type') => void;
  onUpdateBackground: (
    bg: BackgroundConfig,
    scope: 'slide' | 'item' | 'default'
  ) => void;
  onAddCustomBackground: (bg: BackgroundConfig) => void;
  onAddCustomFont: (font: CustomFont) => void;
  onUpdateLayers: (patch: Partial<LayerState>) => void;
  onUpdateStageTimer: (timer: StageTimerState) => void;
  onUpdateStageMessage: (msg: string) => void;
  onUpdateTransition: (transition: TransitionConfig) => void;
  onOpenBibleSetup: () => void;
  onOpenGoogleDrive: (filter: 'all' | 'services' | 'songs' | 'media') => void;
}

export function LibraryInspectorPanel({
  roomState,
  activeTab,
  onChangeTab,
  translations,
  apiConfig,
  previewSlide,
  previewItem,
  previewBackground,
  onAddServiceItem,
  onPreviewTransientSlide,
  onUpdateSongs,
  onImportSongs,
  onUpdatePreviewSlide,
  onUpdateTextStyle,
  onBumpFontSize,
  onUpdateBackground,
  onAddCustomBackground,
  onAddCustomFont,
  onUpdateLayers,
  onUpdateStageTimer,
  onUpdateStageMessage,
  onUpdateTransition,
  onOpenBibleSetup,
  onOpenGoogleDrive,
}: LibraryInspectorPanelProps) {
  // Scripture state
  const [scrQuery, setScrQuery] = useState('John 3:16-17');
  const [primaryCode, setPrimaryCode] = useState('KJV');
  const [dualEnabled, setDualEnabled] = useState(true);
  const [secondaryCode, setSecondaryCode] = useState('WEB');
  const [versesPerSlide, setVersesPerSlide] = useState(1);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [apiFetchedSlide, setApiFetchedSlide] = useState<Slide | null>(null);

  // Songs state
  const [songSearch, setSongSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('All');
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [rawLyricsDraft, setRawLyricsDraft] = useState('');
  const [maxLinesPerSlide, setMaxLinesPerSlide] = useState(4);

  // Text / BG scope state
  const [styleScope, setStyleScope] = useState<'slide' | 'item' | 'type'>('slide');
  const [bgScope, setBgScope] = useState<'slide' | 'item' | 'default'>('item');
  const [uploadStatus, setUploadStatus] = useState('');

  const primaryTrans =
    translations.find((t) => t.id === primaryCode) ?? translations[0];
  const secondaryTrans = dualEnabled
    ? translations.find((t) => t.id === secondaryCode && t.id !== primaryCode) ?? null
    : null;

  const scriptureSlides = useMemo(() => {
    if (!primaryTrans) return [];
    const verses = lookupVerses(primaryTrans, scrQuery);
    return buildScriptureSlides(verses, primaryTrans.id, {
      secondaryTranslation: secondaryTrans,
      versesPerSlide,
    });
  }, [primaryTrans, secondaryTrans, scrQuery, versesPerSlide]);

  const handleApiFetch = async () => {
    if (apiConfig.provider === 'none' || !apiConfig.apiKey.trim()) {
      onOpenBibleSetup();
      return;
    }
    setApiLoading(true);
    setApiError('');
    try {
      const res = await fetch('/api/bible/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: apiConfig.provider,
          apiKey: apiConfig.apiKey,
          bibleId: apiConfig.bibleId,
          query: scrQuery,
        }),
      });
      const data = (await res.json()) as {
        reference?: string;
        text?: string;
        translation?: string;
        error?: string;
      };
      if (!res.ok || !data.text) {
        setApiError(data.error || 'Passage lookup failed');
      } else {
        setApiFetchedSlide({
          id: `scr-api-${Date.now()}`,
          label: data.reference || scrQuery,
          kind: 'scripture',
          text: data.text,
          reference: `${data.reference} (${data.translation})`,
          templateId: 'tpl-scripture-editorial',
        });
      }
    } catch {
      setApiError('Network error reaching Bible API');
    } finally {
      setApiLoading(false);
    }
  };

  // Songs derived
  const allTags = useMemo(() => {
    const set = new Set<string>(['All']);
    roomState.songs.forEach((s) => s.tags.forEach((t) => set.add(t)));
    return Array.from(set);
  }, [roomState.songs]);

  const filteredSongs = useMemo(() => {
    const q = songSearch.trim().toLowerCase();
    return roomState.songs.filter((s) => {
      const matchesTag = tagFilter === 'All' || s.tags.includes(tagFilter);
      const matchesText =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.author.toLowerCase().includes(q) ||
        s.sections.some((sec) => sec.lyrics.toLowerCase().includes(q));
      return matchesTag && matchesText;
    });
  }, [roomState.songs, songSearch, tagFilter]);

  const openNewSongEditor = () => {
    const draft: Song = {
      id: `song-${Date.now().toString(36)}`,
      title: 'New Worship Song',
      author: '',
      tags: ['Worship'],
      sections: [],
      arrangement: [],
      defaultTemplateId: 'tpl-lyrics-center',
      updatedAt: Date.now(),
    };
    setRawLyricsDraft(
      `[Verse 1]\nEnter verse lyrics here\nEach line becomes a lyric line\n\n[Chorus]\nEnter chorus lyrics here\nAuto-split divides long stanzas`
    );
    setEditingSong(draft);
  };

  const openEditSong = (song: Song) => {
    const text = song.sections
      .map((s) => `[${s.label}]\n${s.lyrics}`)
      .join('\n\n');
    setRawLyricsDraft(text);
    setEditingSong(structuredClone(song));
  };

  const handleAutoSplitAndSaveSong = () => {
    if (!editingSong || !editingSong.title.trim()) return;
    const parsedSections: SongSection[] = parseLyricsToSections(rawLyricsDraft);
    const arrangement =
      editingSong.arrangement.length > 0 &&
      editingSong.arrangement.every((id) => parsedSections.some((s) => s.id === id))
        ? editingSong.arrangement
        : parsedSections.map((s) => s.id);

    const saved: Song = {
      ...editingSong,
      sections: parsedSections,
      arrangement,
      updatedAt: Date.now(),
    };

    const exists = roomState.songs.some((s) => s.id === saved.id);
    const nextSongs = exists
      ? roomState.songs.map((s) => (s.id === saved.id ? saved : s))
      : [saved, ...roomState.songs];
    onUpdateSongs(nextSongs);
    setEditingSong(null);
  };

  const addSongToService = (song: Song) => {
    const slides = buildSlidesFromSong(song, {
      maxLinesPerSlide,
      templateId: song.defaultTemplateId ?? 'tpl-lyrics-center',
    });
    const bg =
      roomState.backgrounds.find((b) => b.id === song.defaultBackgroundId) ??
      roomState.backgrounds[0];
    onAddServiceItem({
      id: `item-${Date.now().toString(36)}`,
      title: song.title,
      kind: 'lyrics',
      sourceSongId: song.id,
      templateId: song.defaultTemplateId ?? 'tpl-lyrics-center',
      background: bg,
      slides,
    });
  };

  const exportSongLibrary = () => {
    const blob = new Blob([JSON.stringify(roomState.songs, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'priestpresent-songs-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importSongLibrary = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const importedSongs: Song[] = [];
    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(text) as Song[];
          if (Array.isArray(parsed)) {
            importedSongs.push(...parsed);
          }
        } else {
          importedSongs.push(importSongFromText(text, file.name));
        }
      } catch {
        // skip unreadable file
      }
    }
    if (importedSongs.length > 0) {
      onImportSongs(importedSongs);
    }
    e.target.value = '';
  };

  const handleUploadMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus('Uploading...');
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Data = btoa(binary);
      const res = await fetch('/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: file.name,
          mimeType: file.type || 'image/png',
          base64Data,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setUploadStatus(data.error || 'Upload failed');
        return;
      }
      const isVideo = file.type.startsWith('video/');
      const newBg: BackgroundConfig = {
        id: `bg-upload-${Date.now().toString(36)}`,
        name: file.name.replace(/\.[^/.]+$/, '').slice(0, 28),
        type: isVideo ? 'video' : 'image',
        colorA: '#0F1020',
        colorB: '#181A32',
        imageUrl: isVideo ? undefined : data.url,
        videoUrl: isVideo ? data.url : undefined,
        blur: 0,
        dim: 0.25,
        overlayColor: '#0F1020',
        overlayOpacity: 0.1,
        vignette: 0.35,
      };
      onAddCustomBackground(newBg);
      onUpdateBackground(newBg, bgScope);
      setUploadStatus('Uploaded & synced');
      window.setTimeout(() => setUploadStatus(''), 2500);
    } catch {
      setUploadStatus('Upload failed');
    }
  };

  const handleUploadFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 30);
        onAddCustomFont({
          id: `font-${Date.now().toString(36)}`,
          name: cleanName,
          dataUrl: reader.result,
        });
        onUpdateTextStyle({ fontFamily: cleanName }, styleScope);
      }
    };
    reader.readAsDataURL(file);
  };

  // Current effective text style & mask/reveal for inspector controls
  const activeTemplate =
    roomState.templates.find((t) => t.id === previewSlide?.templateId) ??
    roomState.templates[0];
  const effectiveStyle: TextStyleConfig = {
    ...roomState.globalTextStyle,
    ...(activeTemplate?.defaultStyle ?? {}),
    ...(previewSlide?.styleOverride ?? {}),
  };

  const currentMask: MaskConfig = previewSlide?.mask ?? {
    videoTextFill: false,
    fillSource: 'motion-aurora',
    featherEdge: 4,
  };

  const currentReveal: RevealConfig = previewSlide?.reveal ?? {
    mode: 'all',
    style: 'fade',
    stepMs: 140,
    clickToAdvance: false,
    revealedCount: 1,
  };

  const tabs: Array<{ id: LibraryTab; label: string; icon: typeof BookOpen }> = [
    { id: 'scripture', label: 'Scripture', icon: BookOpen },
    { id: 'songs', label: 'Songs', icon: Music },
    { id: 'media', label: 'Media', icon: ImageIcon },
    { id: 'text', label: 'Text & Mask', icon: Type },
    { id: 'layers', label: 'Layers', icon: Layers },
  ];

  const availableFonts = [
    ...BUNDLED_FONTS,
    ...roomState.customFonts.map((f) => f.name),
  ];

  return (
    <aside
      aria-label="Library and Inspector"
      className="flex flex-col h-full min-w-0 bg-[#181A32] border border-[#2F3363] rounded-xl overflow-hidden"
    >
      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Studio Tools"
        className="flex items-center gap-1 p-1.5 bg-[#0F1020] border-b border-[#2F3363] overflow-x-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeTab(tab.id)}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#22254A] text-[#EEF0FF] border border-[#7C6CFF]/60'
                  : 'text-[#9A9DC8] hover:text-[#EEF0FF] hover:bg-[#181A32]'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* ================= SCRIPTURE TAB ================= */}
        {activeTab === 'scripture' && (
          <div className="space-y-3.5">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#9A9DC8]">
                Scripture Reference or Keyword (Offline KJV & WEB)
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#9A9DC8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  aria-label="Scripture lookup"
                  value={scrQuery}
                  onChange={(e) => setScrQuery(e.target.value)}
                  placeholder="e.g. John 3:16-17, Psalm 23, shepherd"
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg pl-8 pr-3 py-2 text-xs text-[#EEF0FF] focus:outline-none focus:border-[#5B8CFF]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['John 3:16-17', 'Psalm 23:1-6', 'Romans 8:28', '1 Cor 13:4-7', 'Phil 4:6-7'].map(
                  (quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => setScrQuery(quick)}
                      className="px-2 py-1 rounded bg-[#22254A] hover:bg-[#2F3363] text-[11px] text-[#9A9DC8] hover:text-[#EEF0FF]"
                    >
                      {quick}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[#9A9DC8]">Primary</span>
                <select
                  aria-label="Primary translation"
                  value={primaryCode}
                  onChange={(e) => setPrimaryCode(e.target.value)}
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                >
                  {translations.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[#9A9DC8]">Verses / Slide</span>
                <select
                  aria-label="Verses per slide"
                  value={versesPerSlide}
                  onChange={(e) => setVersesPerSlide(Number(e.target.value))}
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                >
                  <option value={1}>1 verse (Auto-split)</option>
                  <option value={2}>2 verses</option>
                  <option value={3}>3 verses</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0F1020] border border-[#2F3363] text-xs">
              <label className="inline-flex items-center gap-2 text-[#EEF0FF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dualEnabled}
                  onChange={(e) => setDualEnabled(e.target.checked)}
                  className="accent-[#7C6CFF]"
                />
                <span>Side-by-side dual translation</span>
              </label>
              {dualEnabled && (
                <select
                  aria-label="Secondary translation"
                  value={secondaryCode}
                  onChange={(e) => setSecondaryCode(e.target.value)}
                  className="bg-[#22254A] border border-[#2F3363] rounded px-2 py-1 text-xs text-[#EEF0FF]"
                >
                  {translations
                    .filter((t) => t.id !== primaryCode)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id}
                      </option>
                    ))}
                </select>
              )}
            </div>

            {/* External API optional lookup button */}
            {apiConfig.provider !== 'none' && apiConfig.apiKey && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleApiFetch}
                  disabled={apiLoading}
                  className="w-full py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-xs text-[#EEF0FF]"
                >
                  {apiLoading
                    ? 'Fetching...'
                    : `Fetch "${scrQuery}" via ${apiConfig.provider.toUpperCase()}`}
                </button>
              </div>
            )}
            {apiError && <p className="text-xs text-[#E154C7]">{apiError}</p>}

            {apiFetchedSlide && (
              <div className="p-3 rounded-xl bg-[#0F1020] border border-[#7C6CFF]/60 space-y-2 text-xs">
                <div className="font-semibold text-[#E8C56D]">{apiFetchedSlide.reference}</div>
                <p className="text-[#EEF0FF] leading-relaxed">{apiFetchedSlide.text}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewTransientSlide(
                        apiFetchedSlide,
                        roomState.backgrounds[1] ?? roomState.backgrounds[0],
                        true
                      )
                    }
                    className="px-2.5 py-1 rounded bg-[#E154C7] text-white font-medium"
                  >
                    Go Live
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAddServiceItem({
                        id: `item-scr-${Date.now().toString(36)}`,
                        title: apiFetchedSlide.reference || 'Scripture',
                        kind: 'scripture',
                        templateId: 'tpl-scripture-editorial',
                        background: roomState.backgrounds[1] ?? roomState.backgrounds[0],
                        slides: [apiFetchedSlide],
                      })
                    }
                    className="px-2.5 py-1 rounded bg-[#22254A] text-[#EEF0FF]"
                  >
                    Add to Service
                  </button>
                </div>
              </div>
            )}

            {/* Offline Scripture Results */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#9A9DC8]">
                <span>
                  {scriptureSlides.length} slide{scriptureSlides.length === 1 ? '' : 's'} ready
                </span>
                {scriptureSlides.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onAddServiceItem({
                        id: `item-scr-${Date.now().toString(36)}`,
                        title: `Scripture · ${scrQuery}`,
                        kind: 'scripture',
                        templateId: 'tpl-scripture-editorial',
                        background: roomState.backgrounds[1] ?? roomState.backgrounds[0],
                        slides: scriptureSlides,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] text-white font-semibold whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add to Service</span>
                  </button>
                )}
              </div>

              {scriptureSlides.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#0F1020] border border-[#2F3363] text-xs text-[#9A9DC8] space-y-2">
                  <p>
                    No offline match for "{scrQuery}". Try e.g. John 3:16-17, Psalm 23, Romans 8:28, or import a full Bible JSON in Setup.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenBibleSetup}
                    className="text-[#5B8CFF] hover:underline"
                  >
                    Open Bible & Sync Setup
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {scriptureSlides.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] hover:border-[#5B8CFF]/60 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#E8C56D]">{s.reference}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewTransientSlide(
                                s,
                                roomState.backgrounds[1] ?? roomState.backgrounds[0],
                                false
                              )
                            }
                            className="px-2 py-1 rounded bg-[#5B8CFF]/20 hover:bg-[#5B8CFF]/35 text-[#EEF0FF]"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewTransientSlide(
                                s,
                                roomState.backgrounds[1] ?? roomState.backgrounds[0],
                                true
                              )
                            }
                            className="px-2 py-1 rounded bg-[#E154C7] hover:bg-[#CC42B3] text-white font-medium"
                          >
                            Go Live
                          </button>
                        </div>
                      </div>
                      <p className="text-[#F6EFE0] leading-relaxed">{s.text}</p>
                      {s.secondaryText && (
                        <p className="text-[#9A9DC8] leading-relaxed">{s.secondaryText}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SONGS TAB ================= */}
        {activeTab === 'songs' && (
          <div className="space-y-3">
            {editingSong ? (
              <div className="space-y-3 p-3 rounded-xl bg-[#0F1020] border border-[#7C6CFF]/60">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#EEF0FF]">
                    Edit Song & Auto-Split Lyrics
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingSong(null)}
                    className="text-xs text-[#9A9DC8] hover:text-[#EEF0FF]"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input
                    type="text"
                    aria-label="Song title"
                    value={editingSong.title}
                    onChange={(e) =>
                      setEditingSong({ ...editingSong, title: e.target.value })
                    }
                    placeholder="Song Title"
                    className="bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                  />
                  <input
                    type="text"
                    aria-label="Song author"
                    value={editingSong.author}
                    onChange={(e) =>
                      setEditingSong({ ...editingSong, author: e.target.value })
                    }
                    placeholder="Author / Credits"
                    className="bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input
                    type="text"
                    aria-label="Song tags"
                    value={editingSong.tags.join(', ')}
                    onChange={(e) =>
                      setEditingSong({
                        ...editingSong,
                        tags: e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Tags (comma-separated)"
                    className="bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                  />
                  <label className="flex items-center gap-2 bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#9A9DC8]">
                    <span>Lines/slide</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={maxLinesPerSlide}
                      onChange={(e) => setMaxLinesPerSlide(Number(e.target.value))}
                      className="w-12 bg-[#0F1020] rounded px-1.5 py-0.5 text-[#EEF0FF] font-mono-tabular"
                    />
                  </label>
                </div>
                <textarea
                  rows={8}
                  aria-label="Paste lyrics"
                  value={rawLyricsDraft}
                  onChange={(e) => setRawLyricsDraft(e.target.value)}
                  placeholder="[Verse 1]&#10;Line 1&#10;Line 2&#10;&#10;[Chorus]&#10;..."
                  className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg p-2.5 text-xs text-[#EEF0FF] font-mono-tabular leading-relaxed"
                />

                {/* Arrangement reordering if sections already exist */}
                {editingSong.sections.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[#9A9DC8]">
                      Section Arrangement Order
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {editingSong.arrangement.map((secId, idx) => {
                        const sec = editingSong.sections.find((s) => s.id === secId);
                        if (!sec) return null;
                        return (
                          <div
                            key={`${secId}-${idx}`}
                            className="inline-flex items-center gap-1 bg-[#22254A] rounded px-2 py-1 text-[11px] text-[#EEF0FF]"
                          >
                            <span>{sec.label}</span>
                            <button
                              type="button"
                              aria-label={`Move ${sec.label} up`}
                              onClick={() => {
                                if (idx === 0) return;
                                const next = [...editingSong.arrangement];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                setEditingSong({ ...editingSong, arrangement: next });
                              }}
                              className="text-[#9A9DC8] hover:text-[#EEF0FF]"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${sec.label} down`}
                              onClick={() => {
                                if (idx === editingSong.arrangement.length - 1) return;
                                const next = [...editingSong.arrangement];
                                [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                setEditingSong({ ...editingSong, arrangement: next });
                              }}
                              className="text-[#9A9DC8] hover:text-[#EEF0FF]"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAutoSplitAndSaveSong}
                  className="w-full py-2 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Auto-Split & Save Song</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#9A9DC8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search songs"
                      value={songSearch}
                      onChange={(e) => setSongSearch(e.target.value)}
                      placeholder="Search songs or lyrics..."
                      className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#EEF0FF]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={openNewSongEditor}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Song</span>
                  </button>
                </div>

                {/* Tag Filter Bar */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setTagFilter(tag)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                        tagFilter === tag
                          ? 'bg-[#7C6CFF] text-white'
                          : 'bg-[#0F1020] text-[#9A9DC8] hover:text-[#EEF0FF]'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                {/* Song List */}
                <div className="space-y-2">
                  {filteredSongs.map((song) => (
                    <div
                      key={song.id}
                      className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] hover:border-[#7C6CFF]/60 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#EEF0FF]">
                            {song.title}
                          </div>
                          <div className="text-[11px] text-[#9A9DC8]">
                            {song.author || 'Unknown'} · {song.sections.length} sections
                            {song.tags.length > 0 ? ` · ${song.tags.join(' / ')}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${song.title}`}
                            onClick={() => openEditSong(song)}
                            className="p-1.5 rounded bg-[#22254A] hover:bg-[#2F3363] text-[#9A9DC8] hover:text-[#EEF0FF]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${song.title}`}
                            onClick={() =>
                              onUpdateSongs(roomState.songs.filter((s) => s.id !== song.id))
                            }
                            className="p-1.5 rounded bg-[#22254A] hover:bg-[#E154C7]/20 text-[#9A9DC8] hover:text-[#E154C7]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[#9A9DC8]">
                          Auto-split ({maxLinesPerSlide} lines/slide)
                        </span>
                        <button
                          type="button"
                          onClick={() => addSongToService(song)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#5B8CFF]/20 hover:bg-[#5B8CFF]/35 text-[#EEF0FF] text-[11px] font-medium"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add to Service</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Backup & ChordPro / SongSelect / OpenLyrics / Drive Import */}
                <div className="flex flex-wrap items-center justify-between pt-2 border-t border-[#2F3363] text-xs gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={exportSongLibrary}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenGoogleDrive('songs')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#5B8CFF]"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Drive</span>
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import ChordPro / TXT / XML</span>
                    <input
                      type="file"
                      multiple
                      accept=".json,.cho,.chordpro,.chopro,.txt,.usr,.xml,application/json,text/plain"
                      onChange={importSongLibrary}
                      className="hidden"
                    />
                  </label>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= MEDIA & BACKGROUNDS TAB ================= */}
        {activeTab === 'media' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#9A9DC8] font-medium">Apply background to:</span>
              <div className="flex bg-[#0F1020] rounded-lg p-0.5 border border-[#2F3363]">
                {(['slide', 'item', 'default'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setBgScope(sc)}
                    className={`px-2.5 py-1 rounded-md capitalize ${
                      bgScope === sc
                        ? 'bg-[#7C6CFF] text-white font-medium'
                        : 'text-[#9A9DC8] hover:text-[#EEF0FF]'
                    }`}
                  >
                    {sc === 'default' ? 'Service Default' : sc}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-[#EEF0FF] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Image / Video</span>
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm"
                    onChange={handleUploadMediaFile}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onOpenGoogleDrive('media')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-[#5B8CFF]"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>From Google Drive</span>
                </button>
              </div>
              {uploadStatus && <span className="text-[#5B8CFF]">{uploadStatus}</span>}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {roomState.backgrounds.map((bg) => {
                const selected = previewBackground?.id === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onUpdateBackground(bg, bgScope)}
                    className={`group text-left rounded-xl overflow-hidden border transition-colors ${
                      selected
                        ? 'border-[#5B8CFF] ring-1 ring-[#5B8CFF]'
                        : 'border-[#2F3363] hover:border-[#7C6CFF]'
                    }`}
                  >
                    <div
                      className="h-16 w-full relative"
                      style={{
                        background:
                          bg.type === 'image' && bg.imageUrl
                            ? `url("${bg.imageUrl}") center/cover`
                            : `linear-gradient(135deg, ${bg.colorA}, ${bg.colorB}, ${
                                bg.colorC ?? bg.colorB
                              })`,
                      }}
                    >
                      <span className="absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-[#0F1020]/75 text-[10px] text-[#EEF0FF] uppercase">
                        {bg.type}
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 bg-[#0F1020] truncate font-medium text-[#EEF0FF]">
                      {bg.name}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Readability Sliders for active background */}
            {previewBackground && (
              <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-3">
                <div className="font-semibold text-[#EEF0FF]">
                  Readability Adjustments ({previewBackground.name})
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9A9DC8]">
                    <span>Blur</span>
                    <span className="font-mono-tabular">{previewBackground.blur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={previewBackground.blur}
                    onChange={(e) =>
                      onUpdateBackground(
                        { ...previewBackground, blur: Number(e.target.value) },
                        bgScope
                      )
                    }
                    className="w-full accent-[#5B8CFF]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9A9DC8]">
                    <span>Dim / Scrim</span>
                    <span className="font-mono-tabular">
                      {Math.round(previewBackground.dim * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.05}
                    value={previewBackground.dim}
                    onChange={(e) =>
                      onUpdateBackground(
                        { ...previewBackground, dim: Number(e.target.value) },
                        bgScope
                      )
                    }
                    className="w-full accent-[#5B8CFF]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9A9DC8]">
                    <span>Vignette Edge Mask</span>
                    <span className="font-mono-tabular">
                      {Math.round(previewBackground.vignette * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.9}
                    step={0.05}
                    value={previewBackground.vignette}
                    onChange={(e) =>
                      onUpdateBackground(
                        { ...previewBackground, vignette: Number(e.target.value) },
                        bgScope
                      )
                    }
                    className="w-full accent-[#A76BFF]"
                  />
                </label>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-[#9A9DC8]">
                    <span>Color Tint</span>
                    <input
                      type="color"
                      value={previewBackground.overlayColor}
                      onChange={(e) =>
                        onUpdateBackground(
                          { ...previewBackground, overlayColor: e.target.value },
                          bgScope
                        )
                      }
                      className="w-6 h-6 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <input
                    type="range"
                    aria-label="Color overlay opacity"
                    min={0}
                    max={0.75}
                    step={0.05}
                    value={previewBackground.overlayOpacity}
                    onChange={(e) =>
                      onUpdateBackground(
                        { ...previewBackground, overlayOpacity: Number(e.target.value) },
                        bgScope
                      )
                    }
                    className="flex-1 accent-[#7C6CFF]"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TEXT & MASKING TAB ================= */}
        {activeTab === 'text' && (
          <div className="space-y-4 text-xs">
            {/* Scope & Live A- / A+ */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[#9A9DC8] font-medium">Apply changes to:</span>
                <div className="flex bg-[#181A32] rounded-lg p-0.5 border border-[#2F3363]">
                  {(['slide', 'item', 'type'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setStyleScope(sc)}
                      className={`px-2 py-1 rounded text-[11px] capitalize ${
                        styleScope === sc
                          ? 'bg-[#7C6CFF] text-white font-medium'
                          : 'text-[#9A9DC8]'
                      }`}
                    >
                      {sc === 'type' ? 'All of Type' : sc}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#EEF0FF] font-medium">Quick Live Size</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onBumpFontSize(-4, styleScope)}
                    className="px-2.5 py-1 rounded bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] font-semibold"
                  >
                    A-
                  </button>
                  <span className="font-mono-tabular px-2 text-[#EEF0FF]">
                    {effectiveStyle.fontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() => onBumpFontSize(4, styleScope)}
                    className="px-2.5 py-1 rounded bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] font-semibold"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>

            {/* Font & Size */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[#9A9DC8] font-medium">Font Family</label>
                <label className="text-[#5B8CFF] hover:underline cursor-pointer">
                  + Upload Font
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    onChange={handleUploadFont}
                    className="hidden"
                  />
                </label>
              </div>
              <select
                aria-label="Font family"
                value={effectiveStyle.fontFamily}
                onChange={(e) =>
                  onUpdateTextStyle({ fontFamily: e.target.value }, styleScope)
                }
                className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-2 text-[#EEF0FF]"
              >
                {availableFonts.map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">Size (px)</span>
                  <input
                    type="number"
                    min={20}
                    max={140}
                    value={effectiveStyle.fontSize}
                    onChange={(e) =>
                      onUpdateTextStyle({ fontSize: Number(e.target.value) }, styleScope)
                    }
                    className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">Reference Size</span>
                  <input
                    type="number"
                    min={14}
                    max={72}
                    value={effectiveStyle.referenceFontSize}
                    onChange={(e) =>
                      onUpdateTextStyle(
                        { referenceFontSize: Number(e.target.value) },
                        styleScope
                      )
                    }
                    className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF] font-mono-tabular"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Font weight"
                  value={effectiveStyle.fontWeight}
                  onChange={(e) =>
                    onUpdateTextStyle({ fontWeight: Number(e.target.value) }, styleScope)
                  }
                  className="bg-[#0F1020] border border-[#2F3363] rounded-lg px-2 py-1.5 text-[#EEF0FF]"
                >
                  <option value={300}>Light</option>
                  <option value={400}>Regular</option>
                  <option value={600}>SemiBold</option>
                  <option value={700}>Bold</option>
                  <option value={900}>Black</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTextStyle({ italic: !effectiveStyle.italic }, styleScope)
                  }
                  className={`rounded-lg border px-2 py-1.5 italic ${
                    effectiveStyle.italic
                      ? 'bg-[#7C6CFF]/25 border-[#7C6CFF] text-[#EEF0FF]'
                      : 'bg-[#0F1020] border-[#2F3363] text-[#9A9DC8]'
                  }`}
                >
                  Italic
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTextStyle({ autoFit: !effectiveStyle.autoFit }, styleScope)
                  }
                  className={`rounded-lg border px-2 py-1.5 ${
                    effectiveStyle.autoFit
                      ? 'bg-[#5B8CFF]/25 border-[#5B8CFF] text-[#EEF0FF]'
                      : 'bg-[#0F1020] border-[#2F3363] text-[#9A9DC8]'
                  }`}
                >
                  Auto-Fit
                </button>
              </div>

              {/* Align & Case */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex bg-[#0F1020] rounded-lg p-0.5 border border-[#2F3363]">
                  {(['left', 'center', 'right', 'justify'] as TextAlign[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => onUpdateTextStyle({ align: a }, styleScope)}
                      className={`flex-1 py-1 rounded capitalize text-[11px] ${
                        effectiveStyle.align === a
                          ? 'bg-[#22254A] text-[#EEF0FF]'
                          : 'text-[#9A9DC8]'
                      }`}
                    >
                      {a[0].toUpperCase()}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Text case"
                  value={effectiveStyle.textCase}
                  onChange={(e) =>
                    onUpdateTextStyle({ textCase: e.target.value as TextCase }, styleScope)
                  }
                  className="bg-[#0F1020] border border-[#2F3363] rounded-lg px-2 py-1 text-[#EEF0FF]"
                >
                  <option value="none">As Typed</option>
                  <option value="uppercase">UPPERCASE</option>
                  <option value="lowercase">lowercase</option>
                </select>
              </div>

              {/* Colors & Backdrop */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9A9DC8]">Text Color</span>
                <div className="flex items-center gap-1.5">
                  {['#FFFFFF', '#F6EFE0', '#E8C56D', '#EEF0FF', '#1C1A2B'].map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      aria-label={`Color ${sw}`}
                      onClick={() =>
                        onUpdateTextStyle({ color: sw, useGradientFill: false }, styleScope)
                      }
                      style={{ backgroundColor: sw }}
                      className={`w-5 h-5 rounded-full border ${
                        effectiveStyle.color === sw
                          ? 'border-[#E154C7] scale-110'
                          : 'border-[#2F3363]'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom text color"
                    value={effectiveStyle.color}
                    onChange={(e) =>
                      onUpdateTextStyle(
                        { color: e.target.value, useGradientFill: false },
                        styleScope
                      )
                    }
                    className="w-6 h-6 bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">
                    Line Height ({effectiveStyle.lineHeight})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={2}
                    step={0.05}
                    value={effectiveStyle.lineHeight}
                    onChange={(e) =>
                      onUpdateTextStyle({ lineHeight: Number(e.target.value) }, styleScope)
                    }
                    className="w-full accent-[#5B8CFF]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">
                    Outline ({effectiveStyle.outlineWidth}px)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={0.5}
                    value={effectiveStyle.outlineWidth}
                    onChange={(e) =>
                      onUpdateTextStyle(
                        { outlineWidth: Number(e.target.value) },
                        styleScope
                      )
                    }
                    className="w-full accent-[#5B8CFF]"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#0F1020] border border-[#2F3363] cursor-pointer">
                <span className="text-[#EEF0FF]">Readable Backdrop Strip behind text</span>
                <input
                  type="checkbox"
                  checked={effectiveStyle.backdropStrip}
                  onChange={(e) =>
                    onUpdateTextStyle({ backdropStrip: e.target.checked }, styleScope)
                  }
                  className="accent-[#7C6CFF]"
                />
              </label>
            </div>

            {/* Masking Mode 1: Video / Motion Text Fill (§7.1) */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#EEF0FF] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#A76BFF]" />
                  <span>Video & Motion Text Fill Mask</span>
                </span>
                <input
                  type="checkbox"
                  aria-label="Enable video text fill mask"
                  checked={currentMask.videoTextFill}
                  onChange={(e) =>
                    onUpdatePreviewSlide(
                      { mask: { ...currentMask, videoTextFill: e.target.checked } },
                      styleScope
                    )
                  }
                  className="accent-[#A76BFF]"
                />
              </div>
              {currentMask.videoTextFill && (
                <select
                  aria-label="Mask fill source"
                  value={currentMask.fillSource}
                  onChange={(e) =>
                    onUpdatePreviewSlide(
                      {
                        mask: {
                          ...currentMask,
                          fillSource: e.target.value as MaskConfig['fillSource'],
                        },
                      },
                      styleScope
                    )
                  }
                  className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                >
                  <option value="motion-aurora">Aurora Motion Shimmer</option>
                  <option value="motion-water">Living Water Ripples</option>
                  <option value="motion-ember">Golden Ember Glow</option>
                </select>
              )}
            </div>

            {/* Masking Mode 2: Hiding & Revealing Words (§7.2) */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <div className="font-semibold text-[#EEF0FF]">
                Hiding & Revealing Words
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Reveal mode"
                  value={currentReveal.mode}
                  onChange={(e) =>
                    onUpdatePreviewSlide(
                      {
                        reveal: {
                          ...currentReveal,
                          mode: e.target.value as RevealMode,
                        },
                      },
                      styleScope
                    )
                  }
                  className="bg-[#181A32] border border-[#2F3363] rounded-lg px-2 py-1.5 text-[#EEF0FF]"
                >
                  <option value="all">Show All at Once</option>
                  <option value="line">Reveal by Line</option>
                  <option value="word">Reveal by Word</option>
                  <option value="letter">Reveal by Letter</option>
                </select>
                <select
                  aria-label="Reveal animation style"
                  value={currentReveal.style}
                  onChange={(e) =>
                    onUpdatePreviewSlide(
                      {
                        reveal: {
                          ...currentReveal,
                          style: e.target.value as RevealStyle,
                        },
                      },
                      styleScope
                    )
                  }
                  className="bg-[#181A32] border border-[#2F3363] rounded-lg px-2 py-1.5 text-[#EEF0FF]"
                >
                  <option value="fade">Soft Fade</option>
                  <option value="wipe">Upward Wipe</option>
                  <option value="gradient-sweep">Gradient Sweep</option>
                </select>
              </div>
              {currentReveal.mode !== 'all' && (
                <div className="space-y-2">
                  <label className="flex items-center justify-between text-[#9A9DC8] cursor-pointer">
                    <span>Click-to-Advance (Sermon Points)</span>
                    <input
                      type="checkbox"
                      checked={currentReveal.clickToAdvance}
                      onChange={(e) =>
                        onUpdatePreviewSlide(
                          {
                            reveal: {
                              ...currentReveal,
                              clickToAdvance: e.target.checked,
                              revealedCount: 1,
                            },
                          },
                          styleScope
                        )
                      }
                      className="accent-[#E154C7]"
                    />
                  </label>
                  {!currentReveal.clickToAdvance && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#9A9DC8]">
                        <span>Reveal Speed</span>
                        <span className="font-mono-tabular">{currentReveal.stepMs}ms</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={600}
                        step={20}
                        value={currentReveal.stepMs}
                        onChange={(e) =>
                          onUpdatePreviewSlide(
                            {
                              reveal: {
                                ...currentReveal,
                                stepMs: Number(e.target.value),
                              },
                            },
                            styleScope
                          )
                        }
                        className="w-full accent-[#5B8CFF]"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= LAYERS & TRANSITIONS TAB ================= */}
        {activeTab === 'layers' && (
          <div className="space-y-4 text-xs">
            {/* Lower Thirds */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <label className="flex items-center justify-between font-semibold text-[#EEF0FF] cursor-pointer">
                <span>Layer 3 · Lower Third Banner</span>
                <input
                  type="checkbox"
                  checked={roomState.layers.lowerThirdEnabled}
                  onChange={(e) =>
                    onUpdateLayers({ lowerThirdEnabled: e.target.checked })
                  }
                  className="accent-[#E154C7]"
                />
              </label>
              <input
                type="text"
                aria-label="Lower third title"
                value={roomState.layers.lowerThirdTitle}
                onChange={(e) => onUpdateLayers({ lowerThirdTitle: e.target.value })}
                placeholder="Speaker Name"
                className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
              />
              <input
                type="text"
                aria-label="Lower third subtitle"
                value={roomState.layers.lowerThirdSubtitle}
                onChange={(e) => onUpdateLayers({ lowerThirdSubtitle: e.target.value })}
                placeholder="Title / Message Series"
                className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
              />
            </div>

            {/* Announcement Ribbon */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <label className="flex items-center justify-between font-semibold text-[#EEF0FF] cursor-pointer">
                <span>Layer 4 · Sanctuary Announcement</span>
                <input
                  type="checkbox"
                  checked={roomState.layers.announcementEnabled}
                  onChange={(e) =>
                    onUpdateLayers({ announcementEnabled: e.target.checked })
                  }
                  className="accent-[#E154C7]"
                />
              </label>
              <textarea
                rows={2}
                aria-label="Announcement message"
                value={roomState.layers.announcementText}
                onChange={(e) => onUpdateLayers({ announcementText: e.target.value })}
                placeholder="Urgent parent alert or sanctuary notice..."
                className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
              />
            </div>

            {/* Overlays (Logo & Clock) */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <div className="font-semibold text-[#EEF0FF]">
                Layer 5 · Overlays (Logo & Clock)
              </div>
              <label className="flex items-center justify-between text-[#9A9DC8] cursor-pointer">
                <span>Show Church Logo / Wordmark</span>
                <input
                  type="checkbox"
                  checked={roomState.layers.logoOverlayEnabled}
                  onChange={(e) =>
                    onUpdateLayers({ logoOverlayEnabled: e.target.checked })
                  }
                  className="accent-[#5B8CFF]"
                />
              </label>
              <input
                type="text"
                aria-label="Logo overlay text"
                value={roomState.layers.logoText}
                onChange={(e) => onUpdateLayers({ logoText: e.target.value })}
                placeholder="Church Name"
                className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
              />
              <label className="flex items-center justify-between text-[#9A9DC8] cursor-pointer pt-1">
                <span>Show Live Clock Overlay</span>
                <input
                  type="checkbox"
                  checked={roomState.layers.clockOverlayEnabled}
                  onChange={(e) =>
                    onUpdateLayers({ clockOverlayEnabled: e.target.checked })
                  }
                  className="accent-[#5B8CFF]"
                />
              </label>
            </div>

            {/* Stage Confidence Timer & Band/Pastor Cue */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#EEF0FF]">
                  Service Countdown Timer
                </span>
                <span className="font-mono-tabular text-sm font-bold text-[#E8C56D]">
                  {formatCountdown(computeRemainingSeconds(roomState.stageTimer))}
                </span>
              </div>

              <input
                type="text"
                aria-label="Countdown label"
                value={roomState.stageTimer.label}
                onChange={(e) =>
                  onUpdateStageTimer({ ...roomState.stageTimer, label: e.target.value })
                }
                placeholder="Service Starts In"
                className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
              />

              <div className="flex items-center gap-1.5">
                {[180, 300, 600].map((secs) => (
                  <button
                    key={secs}
                    type="button"
                    onClick={() =>
                      onUpdateStageTimer({
                        ...roomState.stageTimer,
                        durationSeconds: secs,
                        remainingAtPause: secs,
                        running: false,
                        startedAt: null,
                      })
                    }
                    className="flex-1 py-1 rounded bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF] font-mono-tabular"
                  >
                    {secs / 60}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const t = roomState.stageTimer;
                    if (t.running) {
                      onUpdateStageTimer({
                        ...t,
                        remainingAtPause: computeRemainingSeconds(t),
                        running: false,
                        startedAt: null,
                      });
                    } else {
                      onUpdateStageTimer({
                        ...t,
                        running: true,
                        startedAt: Date.now(),
                      });
                    }
                  }}
                  className={`px-3 py-1 rounded font-semibold ${
                    roomState.stageTimer.running
                      ? 'bg-[#E154C7] text-white'
                      : 'bg-[#5B8CFF] text-[#0F1020]'
                  }`}
                >
                  {roomState.stageTimer.running ? 'Pause' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStageTimer({
                      ...roomState.stageTimer,
                      remainingAtPause: roomState.stageTimer.durationSeconds,
                      running: false,
                      startedAt: null,
                    })
                  }
                  className="px-2.5 py-1 rounded bg-[#22254A] hover:bg-[#2F3363] text-[#9A9DC8]"
                >
                  Reset
                </button>
              </div>

              <label className="flex items-center justify-between text-[#9A9DC8] cursor-pointer">
                <span>Show Countdown on Projector Output</span>
                <input
                  type="checkbox"
                  checked={roomState.stageTimer.showOnOutput}
                  onChange={(e) =>
                    onUpdateStageTimer({
                      ...roomState.stageTimer,
                      showOnOutput: e.target.checked,
                    })
                  }
                  className="accent-[#7C6CFF]"
                />
              </label>
            </div>

            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#EEF0FF]">
                  Stage Monitor Cue Message
                </span>
                {roomState.stageMessage && (
                  <button
                    type="button"
                    onClick={() => onUpdateStageMessage('')}
                    className="text-[11px] text-[#E154C7] hover:underline"
                  >
                    Clear Cue
                  </button>
                )}
              </div>
              <input
                type="text"
                aria-label="Stage monitor cue message"
                value={roomState.stageMessage}
                onChange={(e) => onUpdateStageMessage(e.target.value)}
                placeholder="e.g. Wrap up in 2 mins · Pastor on deck"
                className="w-full bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
              />
            </div>

            {/* Slide Transitions */}
            <div className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] space-y-2.5">
              <div className="font-semibold text-[#EEF0FF]">Slide Transition</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Transition type"
                  value={roomState.transition.type}
                  onChange={(e) =>
                    onUpdateTransition({
                      ...roomState.transition,
                      type: e.target.value as TransitionType,
                    })
                  }
                  className="bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                >
                  <option value="fade">Cross Fade</option>
                  <option value="slide">Smooth Slide</option>
                  <option value="zoom">Gentle Zoom</option>
                  <option value="none">Instant Cut</option>
                </select>
                <div className="flex items-center gap-1.5 bg-[#181A32] border border-[#2F3363] rounded-lg px-2.5 py-1.5">
                  <input
                    type="number"
                    aria-label="Transition duration ms"
                    min={0}
                    max={2000}
                    step={50}
                    value={roomState.transition.durationMs}
                    onChange={(e) =>
                      onUpdateTransition({
                        ...roomState.transition,
                        durationMs: Number(e.target.value),
                      })
                    }
                    className="w-full bg-transparent text-[#EEF0FF] font-mono-tabular focus:outline-none"
                  />
                  <span className="text-[#9A9DC8]">ms</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
