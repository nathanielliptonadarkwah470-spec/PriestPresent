import { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  BookOpen,
  Upload,
  Wifi,
  Monitor,
  Download,
  Share2,
} from 'lucide-react';
import type {
  BibleDataMap,
  BibleTranslation,
  RoomPresence,
  ServiceItem,
} from '../types/presentation';
import { QrCodeBox } from './QrCodeBox';

interface BibleCatalogEntry {
  id: string;
  code: string;
  name: string;
  cached: boolean;
}

interface BibleSetupModalProps {
  roomId: string;
  serviceTitle: string;
  serviceItems: ServiceItem[];
  presence: RoomPresence[];
  translations: BibleTranslation[];
  apiConfig: { provider: 'none' | 'esv' | 'apibible'; apiKey: string; bibleId: string };
  onChangeRoomId: (newRoomId: string) => void;
  onImportTranslation: (translation: BibleTranslation) => void;
  onRemoveTranslation: (id: string) => void;
  onSaveApiConfig: (cfg: {
    provider: 'none' | 'esv' | 'apibible';
    apiKey: string;
    bibleId: string;
  }) => void;
  onClose: () => void;
}

export function BibleSetupModal({
  roomId,
  serviceTitle,
  serviceItems,
  presence,
  translations,
  apiConfig,
  onChangeRoomId,
  onImportTranslation,
  onRemoveTranslation,
  onSaveApiConfig,
  onClose,
}: BibleSetupModalProps) {
  const [roomInput, setRoomInput] = useState(roomId);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');
  const [provider, setProvider] = useState(apiConfig.provider);
  const [apiKey, setApiKey] = useState(apiConfig.apiKey);
  const [bibleId, setBibleId] = useState(apiConfig.bibleId);

  const [catalog, setCatalog] = useState<BibleCatalogEntry[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    fetch('/api/bible/catalog')
      .then((r) => r.json())
      .then((d: { catalog?: BibleCatalogEntry[] }) => {
        if (Array.isArray(d.catalog)) setCatalog(d.catalog);
      })
      .catch(() => {
        // offline fallback
      });
  }, []);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const outputUrl = `${origin}/?view=output&room=${encodeURIComponent(roomId)}`;
  const stageUrl = `${origin}/?view=stage&room=${encodeURIComponent(roomId)}`;
  const remoteUrl = `${origin}/?view=remote&room=${encodeURIComponent(roomId)}`;
  const streamUrl = `${origin}/?view=stream&room=${encodeURIComponent(roomId)}`;

  const copyUrl = async (which: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(which);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadPublicBible = async (entry: BibleCatalogEntry) => {
    setImportError('');
    setImportSuccess('');
    setDownloadingId(entry.id);
    try {
      const res = await fetch('/api/bible/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalogId: entry.id }),
      });
      const data = (await res.json()) as {
        code?: string;
        name?: string;
        books?: BibleDataMap;
        error?: string;
      };
      if (!res.ok || !data.books) {
        setImportError(data.error || 'Download failed');
        return;
      }
      onImportTranslation({
        id: data.code || entry.code,
        name: data.name || entry.name,
        source: 'imported',
        books: data.books,
      });
      setImportSuccess(
        `Saved ${data.code || entry.code} (${Object.keys(data.books).length} books) offline.`
      );
    } catch {
      setImportError('Unable to download Bible right now.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCreateShareLink = async () => {
    setSharing(true);
    try {
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceTitle, serviceItems }),
      });
      const data = (await res.json()) as { shareId?: string };
      if (res.ok && data.shareId) {
        setShareUrl(`${origin}/?clone=${data.shareId}&room=${encodeURIComponent(roomId)}`);
      }
    } catch {
      // ignore
    } finally {
      setSharing(false);
    }
  };

  const handleBibleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    setImportSuccess('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const rawBooks = (
        parsed.books && typeof parsed.books === 'object' ? parsed.books : parsed
      ) as BibleDataMap;
      const bookNames = Object.keys(rawBooks);
      if (bookNames.length === 0) {
        setImportError('No Bible books found in JSON file.');
        return;
      }
      const code = file.name.replace(/\.json$/i, '').toUpperCase().slice(0, 10) || 'CUSTOM';
      onImportTranslation({
        id: code,
        name: `${code} (Imported Offline)`,
        source: 'imported',
        books: rawBooks,
      });
      setImportSuccess(`Imported ${code} (${bookNames.length} books) offline.`);
    } catch {
      setImportError('Invalid JSON format. Expecting { Book: { Chapter: { Verse: Text } } }.');
    }
  };

  const deviceLinks = [
    { key: 'output', title: 'Projector Output', desc: 'Sanctuary main screen', url: outputUrl },
    { key: 'stage', title: 'Stage Confidence', desc: 'Band & pastor monitor', url: stageUrl },
    { key: 'remote', title: 'Phone Remote', desc: 'Mobile clicker (QR)', url: remoteUrl },
    { key: 'stream', title: 'OBS Live Stream', desc: 'Lower-thirds / Chroma', url: streamUrl },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sync, Pairing and Scripture Setup"
      className="fixed inset-0 z-50 bg-[#070812]/85 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#181A32] border border-[#2F3363] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2F3363] bg-[#0F1020]">
          <h2 className="text-base font-semibold text-[#EEF0FF]">
            Multi-Device QR Pairing, Service Sharing & Offline Bibles
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Setup"
            className="p-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6 text-sm">
          {/* Multi-device Real-time Sync Room & QR Pairing */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#EEF0FF] flex items-center gap-2">
                <Wifi className="w-4 h-4 text-[#5B8CFF]" />
                <span>Real-Time Multi-Screen & Phone Pairing</span>
              </h3>
              <span className="text-xs text-[#9A9DC8] font-mono-tabular">
                {presence.length} active device{presence.length === 1 ? '' : 's'} in room
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                aria-label="Room ID"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="main-sanctuary"
                className="flex-1 min-w-[180px] bg-[#0F1020] border border-[#2F3363] rounded-lg px-3 py-2 text-xs text-[#EEF0FF]"
              />
              <button
                type="button"
                onClick={() => onChangeRoomId(roomInput)}
                className="px-4 py-2 rounded-lg bg-[#7C6CFF] hover:bg-[#6A59F0] text-white text-xs font-semibold whitespace-nowrap"
              >
                Switch Sync Room
              </button>
              <button
                type="button"
                onClick={handleCreateShareLink}
                disabled={sharing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-xs font-semibold text-[#EEF0FF] whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 text-[#E154C7]" />
                <span>{sharing ? 'Creating...' : 'Create Clone Link'}</span>
              </button>
            </div>

            {shareUrl && (
              <div className="p-3 rounded-xl bg-[#0F1020] border border-[#E154C7]/60 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9A9DC8] shrink-0">1-Click Clone URL:</span>
                <code className="flex-1 truncate text-[#E154C7] font-mono-tabular">
                  {shareUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyUrl('share', shareUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22254A] text-[#EEF0FF]"
                >
                  {copiedKey === 'share' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {deviceLinks.map((item) => (
                <div
                  key={item.key}
                  className="p-3 rounded-xl bg-[#0F1020] border border-[#2F3363] flex items-center gap-3"
                >
                  <QrCodeBox value={item.url} label={item.title} size={76} />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="font-semibold text-[#EEF0FF]">{item.title}</div>
                    <div className="text-[#9A9DC8]">{item.desc}</div>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => copyUrl(item.key, item.url)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
                      >
                        {copiedKey === item.key ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>Copy</span>
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded bg-[#5B8CFF]/20 hover:bg-[#5B8CFF]/35 text-[#EEF0FF]"
                      >
                        Open
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {presence.length > 0 && (
              <div className="flex flex-wrap gap-3 text-xs text-[#9A9DC8] pt-1">
                {presence.map((p) => (
                  <span key={p.clientId} className="inline-flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-[#5B8CFF]" />
                    <span>{p.deviceLabel}</span>
                    <span>·</span>
                    <span className={p.role === 'output' ? 'text-[#E154C7]' : 'text-[#EEF0FF]'}>
                      {p.role}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Offline & Full 66-Book Public Domain Bibles */}
          <section className="border-t border-[#2F3363] pt-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-semibold text-[#EEF0FF] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#E8C56D]" />
                <span>Offline Bibles & Full 66-Book Downloads</span>
              </h3>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-xs text-[#EEF0FF] cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>Import Bible JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleBibleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {catalog.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {catalog.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#0F1020] border border-[#2F3363]"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-[#EEF0FF] truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-[#9A9DC8]">
                        Public Domain · Saved locally for offline services
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingId === item.id}
                      onClick={() => handleDownloadPublicBible(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] disabled:opacity-50 text-white font-semibold shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingId === item.id ? 'Saving...' : 'Download'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {importError && <p className="text-xs text-[#E154C7]">{importError}</p>}
            {importSuccess && <p className="text-xs text-[#5B8CFF]">{importSuccess}</p>}

            <div className="space-y-2">
              {translations.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#0F1020] border border-[#2F3363] text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#EEF0FF]">{t.id}</span>
                    <span className="mx-2 text-[#9A9DC8]">·</span>
                    <span className="text-[#9A9DC8]">{t.name}</span>
                    <span className="mx-2 text-[#9A9DC8]">·</span>
                    <span className="text-[#5B8CFF] font-mono-tabular">
                      {Object.keys(t.books).length} books
                    </span>
                  </div>
                  {t.source !== 'builtin' && (
                    <button
                      type="button"
                      onClick={() => onRemoveTranslation(t.id)}
                      className="text-[#9A9DC8] hover:text-[#E154C7] text-xs"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Optional Licensed Bible API */}
          <section className="border-t border-[#2F3363] pt-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#EEF0FF]">
              Optional Licensed Bible API (ESV / API.Bible)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#9A9DC8]">Provider</span>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as 'none' | 'esv' | 'apibible')}
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-2 text-[#EEF0FF]"
                >
                  <option value="none">Offline Only (KJV / WEB)</option>
                  <option value="esv">ESV API (api.esv.org)</option>
                  <option value="apibible">API.Bible</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#9A9DC8]">API Key</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste API key"
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-2 text-[#EEF0FF]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9A9DC8]">Bible ID (API.Bible only)</span>
                <input
                  type="text"
                  value={bibleId}
                  onChange={(e) => setBibleId(e.target.value)}
                  placeholder="de4e12af7f28f599-02"
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-2 text-[#EEF0FF]"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onSaveApiConfig({ provider, apiKey, bibleId });
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] text-white text-xs font-semibold"
              >
                Save Settings
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
