import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { createInitialRoomState } from './data/defaultData';
import { BUILTIN_TRANSLATIONS } from './data/offlineBibles';
import type {
  BibleTranslation,
  ClientRole,
  CustomFont,
  PresentationRoomState,
  ServiceItem,
} from './types/presentation';
import {
  loadLocalRoomBackup,
  registerCustomFontInDom,
  RoomSyncClient,
  type SyncConnectionStatus,
} from './utils/syncEngine';
import { initAuth } from './utils/googleAuth';
import { ControlConsole } from './components/ControlConsole';
import { OutputView } from './components/OutputView';
import { StageView } from './components/StageView';
import { RemoteView } from './components/RemoteView';
import { StreamOutputView } from './components/StreamOutputView';

const IMPORTED_BIBLES_KEY = 'priestpresent_imported_bibles';
const API_BIBLE_CONFIG_KEY = 'priestpresent_api_bible_cfg';

function getUrlParams() {
  if (typeof window === 'undefined') {
    return { view: 'control' as ClientRole, roomId: 'main-sanctuary', cloneId: null as string | null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view') || '';
  let view: ClientRole = 'control';
  if (rawView === 'output' || window.location.pathname === '/output') view = 'output';
  else if (rawView === 'stage' || window.location.pathname === '/stage') view = 'stage';
  else if (rawView === 'remote' || window.location.pathname === '/remote') view = 'remote';
  else if (rawView === 'stream' || window.location.pathname === '/stream') view = 'stream';

  const rawRoom = params.get('room') || 'main-sanctuary';
  const roomId =
    rawRoom.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 48) ||
    'main-sanctuary';
  const cloneId = params.get('clone');
  return { view, roomId, cloneId };
}

export default function App() {
  const initialParams = getUrlParams();
  const [viewMode, setViewMode] = useState<ClientRole>(initialParams.view);
  const [roomId, setRoomId] = useState<string>(initialParams.roomId);
  const [pendingClone, setPendingClone] = useState<{
    serviceTitle: string;
    serviceItems: ServiceItem[];
  } | null>(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleNeedsAuth, setGoogleNeedsAuth] = useState(true);

  const [roomState, setRoomState] = useState<PresentationRoomState>(() => {
    const defaults = createInitialRoomState(initialParams.roomId);
    const local = loadLocalRoomBackup(initialParams.roomId);
    return local ? { ...defaults, ...local } : defaults;
  });

  const [syncStatus, setSyncStatus] = useState<SyncConnectionStatus>({
    connected: false,
    reconnecting: false,
    clientId: null,
    presence: [],
  });

  const [translations, setTranslations] = useState<BibleTranslation[]>(() => {
    try {
      const saved = localStorage.getItem(IMPORTED_BIBLES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as BibleTranslation[];
        return [...BUILTIN_TRANSLATIONS, ...parsed];
      }
    } catch {
      // ignore
    }
    return BUILTIN_TRANSLATIONS;
  });

  const [apiConfig, setApiConfig] = useState<{
    provider: 'none' | 'esv' | 'apibible';
    apiKey: string;
    bibleId: string;
  }>(() => {
    try {
      const saved = localStorage.getItem(API_BIBLE_CONFIG_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { provider: 'none', apiKey: '', bibleId: 'de4e12af7f28f599-02' };
  });

  const syncClientRef = useRef<RoomSyncClient | null>(null);

  useEffect(() => {
    if (!initialParams.cloneId) return;
    fetch(`/api/share/${encodeURIComponent(initialParams.cloneId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { serviceTitle?: string; serviceItems?: ServiceItem[] } | null) => {
        if (data?.serviceItems && Array.isArray(data.serviceItems)) {
          setPendingClone({
            serviceTitle: data.serviceTitle || 'Cloned Service',
            serviceItems: data.serviceItems,
          });
        }
      })
      .catch(() => {
        // ignore
      });
  }, [initialParams.cloneId]);

  useEffect(() => {
    roomState.customFonts.forEach((f) => {
      void registerCustomFontInDom(f);
    });
  }, [roomState.customFonts]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser(user);
        setGoogleNeedsAuth(false);
      },
      (user) => {
        setGoogleUser(user);
        setGoogleNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const labelMap: Record<ClientRole, string> = {
      control: `Operator (${navigator.platform || 'Console'})`,
      output: `Projector (${navigator.platform || 'Display'})`,
      stage: `Stage (${navigator.platform || 'Monitor'})`,
      remote: `Remote (${navigator.platform || 'Mobile'})`,
      stream: `OBS Stream`,
    };

    const client = new RoomSyncClient({
      roomId,
      role: viewMode,
      deviceLabel: labelMap[viewMode],
      onState: (incoming) => {
        const defaults = createInitialRoomState(incoming.roomId);
        setRoomState({
          ...defaults,
          ...incoming,
          stageTimer: incoming.stageTimer ?? defaults.stageTimer,
          stageMessage: incoming.stageMessage ?? '',
          volunteerLocked: Boolean(incoming.volunteerLocked),
        });
      },
      onStatus: (status) => {
        setSyncStatus(status);
      },
    });
    syncClientRef.current = client;

    return () => {
      client.destroy();
      syncClientRef.current = null;
    };
  }, [roomId, viewMode]);

  const handlePatchRoom = useCallback(
    (patch: Partial<PresentationRoomState>) => {
      setRoomState((prev) => {
        const next: PresentationRoomState = {
          ...prev,
          ...patch,
          version: prev.version + 1,
          updatedAt: Date.now(),
        };
        syncClientRef.current?.sendPatch(patch, next);
        return next;
      });
    },
    []
  );

  const handleChangeRoomId = (rawNext: string) => {
    const clean =
      rawNext.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 48) ||
      'main-sanctuary';
    setRoomId(clean);
    const url = new URL(window.location.href);
    url.searchParams.set('room', clean);
    window.history.replaceState({}, '', url.toString());
  };

  const handleImportTranslation = (t: BibleTranslation) => {
    setTranslations((prev) => {
      const filtered = prev.filter((item) => item.id !== t.id);
      const next = [...filtered, t];
      try {
        localStorage.setItem(
          IMPORTED_BIBLES_KEY,
          JSON.stringify(next.filter((x) => x.source !== 'builtin'))
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleRemoveTranslation = (id: string) => {
    setTranslations((prev) => {
      const next = prev.filter((t) => t.id !== id || t.source === 'builtin');
      try {
        localStorage.setItem(
          IMPORTED_BIBLES_KEY,
          JSON.stringify(next.filter((x) => x.source !== 'builtin'))
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSaveApiConfig = (cfg: {
    provider: 'none' | 'esv' | 'apibible';
    apiKey: string;
    bibleId: string;
  }) => {
    setApiConfig(cfg);
    try {
      localStorage.setItem(API_BIBLE_CONFIG_KEY, JSON.stringify(cfg));
    } catch {
      // ignore
    }
  };

  const handleOpenOutput = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'output');
    url.searchParams.set('room', roomId);
    setViewMode('output');
    window.history.pushState({}, '', url.toString());
  };

  const handleExitToControl = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    url.searchParams.set('room', roomId);
    setViewMode('control');
    window.history.pushState({}, '', url.toString());
  };

  const handleAddCustomFont = (font: CustomFont) => {
    void registerCustomFontInDom(font);
    handlePatchRoom({
      customFonts: [...roomState.customFonts.filter((f) => f.name !== font.name), font],
    });
  };

  if (viewMode === 'output') {
    return (
      <OutputView
        roomState={roomState}
        syncStatus={syncStatus}
        onExitOutput={handleExitToControl}
      />
    );
  }

  if (viewMode === 'stage') {
    return (
      <StageView
        roomState={roomState}
        syncStatus={syncStatus}
        onExit={handleExitToControl}
      />
    );
  }

  if (viewMode === 'remote') {
    return (
      <RemoteView
        roomState={roomState}
        syncStatus={syncStatus}
        onPatchRoom={handlePatchRoom}
        onExit={handleExitToControl}
      />
    );
  }

  if (viewMode === 'stream') {
    return (
      <StreamOutputView
        roomState={roomState}
        onExit={handleExitToControl}
      />
    );
  }

  return (
    <>
      {pendingClone && (
        <div className="bg-[#7C6CFF] text-white px-5 py-2 text-xs flex items-center justify-between gap-4">
          <span>
            Shared service ready to clone: <strong>{pendingClone.serviceTitle}</strong> (
            {pendingClone.serviceItems.length} items)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handlePatchRoom({
                  serviceTitle: pendingClone.serviceTitle,
                  serviceItems: pendingClone.serviceItems,
                });
                setPendingClone(null);
              }}
              className="px-3 py-1 rounded bg-[#0F1020] text-[#EEF0FF] font-semibold"
            >
              Clone Into Room
            </button>
            <button
              type="button"
              onClick={() => setPendingClone(null)}
              className="px-2 py-1 rounded bg-white/15"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      <ControlConsole
        roomState={roomState}
        syncStatus={syncStatus}
        translations={translations}
        apiConfig={apiConfig}
        googleUser={googleUser}
        googleNeedsAuth={googleNeedsAuth}
        onGoogleAuthChange={(user, needsAuth) => {
          setGoogleUser(user);
          setGoogleNeedsAuth(needsAuth);
        }}
        onPatchRoom={handlePatchRoom}
        onChangeRoomId={handleChangeRoomId}
        onImportTranslation={handleImportTranslation}
        onRemoveTranslation={handleRemoveTranslation}
        onSaveApiConfig={handleSaveApiConfig}
        onOpenOutputInTab={handleOpenOutput}
        onAddCustomFont={handleAddCustomFont}
      />
    </>
  );
}
