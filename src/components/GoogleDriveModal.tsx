import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  X,
  FolderOpen,
  Search,
  RefreshCw,
  UploadCloud,
  Download,
  Music,
  Image as ImageIcon,
  FileJson,
  Trash2,
  LogOut,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type {
  BackgroundConfig,
  PresentationRoomState,
  ServiceItem,
  Song,
} from '../types/presentation';
import {
  clearCachedAccessToken,
  getAccessToken,
  googleSignIn,
  logout,
} from '../utils/googleAuth';
import {
  categorizeDriveFile,
  downloadDriveMediaBlob,
  downloadDriveTextFile,
  DriveUnauthorizedError,
  ensurePriestPresentFolder,
  listDriveFiles,
  trashDriveFile,
  uploadJsonToDrive,
  type DriveCategoryFilter,
  type DriveFileItem,
} from '../utils/googleDrive';
import { importSongFromText } from '../utils/songImporters';

interface ConfirmActionState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

interface GoogleDriveModalProps {
  roomState: PresentationRoomState;
  user: User | null;
  needsAuth: boolean;
  initialFilter?: DriveCategoryFilter;
  onAuthChange: (user: User | null, needsAuth: boolean) => void;
  onLoadServiceSnapshot: (patch: Partial<PresentationRoomState>) => void;
  onImportSongs: (songs: Song[]) => void;
  onAddCustomBackground: (bg: BackgroundConfig) => void;
  onClose: () => void;
}

export function GoogleDriveModal({
  roomState,
  user,
  needsAuth,
  initialFilter = 'all',
  onAuthChange,
  onLoadServiceSnapshot,
  onImportSongs,
  onAddCustomBackground,
  onClose,
}: GoogleDriveModalProps) {
  const [filter, setFilter] = useState<DriveCategoryFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAppFolder, setOnlyAppFolder] = useState(false);
  const [appFolderId, setAppFolderId] = useState<string | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState<'service' | 'songs' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmActionState | null>(null);

  const handleUnauthorized = useCallback(() => {
    clearCachedAccessToken();
    onAuthChange(user, true);
    setErrorMsg('Please sign in with Google to access your Google Drive files.');
  }, [onAuthChange, user]);

  const loadFiles = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken ?? (await getAccessToken());
      if (!token) {
        onAuthChange(user, true);
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        let targetFolderId: string | null = null;
        if (onlyAppFolder) {
          if (appFolderId) {
            targetFolderId = appFolderId;
          } else {
            const folder = await ensurePriestPresentFolder(token);
            setAppFolderId(folder.id);
            targetFolderId = folder.id;
          }
        }
        const list = await listDriveFiles(token, {
          filter,
          searchQuery,
          folderId: targetFolderId,
        });
        setFiles(list);
      } catch (err) {
        if (err instanceof DriveUnauthorizedError) {
          handleUnauthorized();
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load Google Drive files.'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [appFolderId, filter, handleUnauthorized, onAuthChange, onlyAppFolder, searchQuery, user]
  );

  useEffect(() => {
    if (!needsAuth) {
      void loadFiles();
    }
  }, [needsAuth, filter, onlyAppFolder, loadFiles]);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setErrorMsg('');
    try {
      const res = await googleSignIn();
      onAuthChange(res.user, false);
      await loadFiles(res.accessToken);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setFiles([]);
    setAppFolderId(null);
    setStatusMsg('');
    onAuthChange(null, true);
  };

  const handleSaveServiceToDrive = async () => {
    const token = await getAccessToken();
    if (!token) {
      handleUnauthorized();
      return;
    }
    setSavingAction('service');
    setErrorMsg('');
    setStatusMsg('');
    try {
      const folder = await ensurePriestPresentFolder(token);
      setAppFolderId(folder.id);
      const safeName =
        (roomState.serviceTitle || 'Sunday Service')
          .replace(/[\\/:*?"<>|]/g, '')
          .trim() || 'Sunday Service';
      const fileName = `${safeName}.priestpresent.json`;
      const payload = {
        format: 'priestpresent-service-v1',
        exportedAt: new Date().toISOString(),
        serviceTitle: roomState.serviceTitle,
        serviceItems: roomState.serviceItems,
        songs: roomState.songs,
        defaultBackgroundId: roomState.defaultBackgroundId,
        layers: roomState.layers,
        transition: roomState.transition,
      };

      const existing = await listDriveFiles(token, {
        folderId: folder.id,
        searchQuery: fileName,
        pageSize: 10,
      });
      const exactMatch = existing.find((f) => f.name === fileName);

      if (exactMatch) {
        setSavingAction(null);
        setConfirmDialog({
          title: `Overwrite "${fileName}" in Google Drive?`,
          description:
            'A saved service with this name already exists in your "PriestPresent Services" Drive folder. Overwriting will replace its contents with your current service order.',
          confirmLabel: 'Overwrite File',
          onConfirm: async () => {
            const latestToken = await getAccessToken();
            if (!latestToken) {
              handleUnauthorized();
              return;
            }
            await uploadJsonToDrive(latestToken, {
              fileName,
              jsonData: payload,
              existingFileId: exactMatch.id,
            });
            setStatusMsg(`Updated "${fileName}" in Google Drive.`);
            await loadFiles(latestToken);
          },
        });
        return;
      }

      await uploadJsonToDrive(token, {
        fileName,
        jsonData: payload,
        folderId: folder.id,
      });
      setStatusMsg(`Saved "${fileName}" to Google Drive / PriestPresent Services.`);
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else setErrorMsg(err instanceof Error ? err.message : 'Failed to save service.');
    } finally {
      setSavingAction(null);
    }
  };

  const handleBackupSongsToDrive = async () => {
    const token = await getAccessToken();
    if (!token) {
      handleUnauthorized();
      return;
    }
    setSavingAction('songs');
    setErrorMsg('');
    setStatusMsg('');
    try {
      const folder = await ensurePriestPresentFolder(token);
      setAppFolderId(folder.id);
      const fileName = 'priestpresent-songs-backup.json';
      const existing = await listDriveFiles(token, {
        folderId: folder.id,
        searchQuery: fileName,
        pageSize: 10,
      });
      const exactMatch = existing.find((f) => f.name === fileName);

      if (exactMatch) {
        setSavingAction(null);
        setConfirmDialog({
          title: `Overwrite "${fileName}" in Google Drive?`,
          description: `Replace the existing song library backup in "PriestPresent Services" with your current ${roomState.songs.length} song(s)?`,
          confirmLabel: 'Overwrite Backup',
          onConfirm: async () => {
            const latestToken = await getAccessToken();
            if (!latestToken) {
              handleUnauthorized();
              return;
            }
            await uploadJsonToDrive(latestToken, {
              fileName,
              jsonData: roomState.songs,
              existingFileId: exactMatch.id,
            });
            setStatusMsg(`Updated "${fileName}" (${roomState.songs.length} songs).`);
            await loadFiles(latestToken);
          },
        });
        return;
      }

      await uploadJsonToDrive(token, {
        fileName,
        jsonData: roomState.songs,
        folderId: folder.id,
      });
      setStatusMsg(`Backed up ${roomState.songs.length} songs to Google Drive.`);
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else setErrorMsg(err instanceof Error ? err.message : 'Failed to back up songs.');
    } finally {
      setSavingAction(null);
    }
  };

  const handleImportDriveFile = async (file: DriveFileItem) => {
    const token = await getAccessToken();
    if (!token) {
      handleUnauthorized();
      return;
    }
    const kind = categorizeDriveFile(file);
    setBusyFileId(file.id);
    setErrorMsg('');
    setStatusMsg('');
    try {
      if (kind === 'media') {
        const blob = await downloadDriveMediaBlob(token, file.id);
        if (blob.size > 10 * 1024 * 1024) {
          setErrorMsg('Media file exceeds 10 MB room sync limit.');
          return;
        }
        const buf = await blob.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        }
        const base64Data = btoa(binary);
        const uploadRes = await fetch('/api/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: file.name,
            mimeType: blob.type || file.mimeType || 'image/png',
            base64Data,
          }),
        });
        const uploaded = (await uploadRes.json()) as { url?: string; error?: string };
        if (!uploadRes.ok || !uploaded.url) {
          setErrorMsg(uploaded.error || 'Could not sync media to room.');
          return;
        }
        const isVideo = (blob.type || file.mimeType).startsWith('video/');
        onAddCustomBackground({
          id: `bg-drive-${Date.now().toString(36)}`,
          name: file.name.replace(/\.[^/.]+$/, '').slice(0, 28),
          type: isVideo ? 'video' : 'image',
          colorA: '#0F1020',
          colorB: '#181A32',
          imageUrl: isVideo ? undefined : uploaded.url,
          videoUrl: isVideo ? uploaded.url : undefined,
          blur: 0,
          dim: 0.25,
          overlayColor: '#0F1020',
          overlayOpacity: 0.15,
          vignette: 0.35,
        });
        setStatusMsg(`Imported "${file.name}" into Media & Backgrounds.`);
        return;
      }

      const text = await downloadDriveTextFile(token, file);
      if (kind === 'service') {
        const parsed = JSON.parse(text) as
          | Song[]
          | {
              serviceTitle?: string;
              serviceItems?: ServiceItem[];
              songs?: Song[];
            };
        if (Array.isArray(parsed)) {
          onImportSongs(parsed);
          setStatusMsg(`Imported ${parsed.length} song(s) from "${file.name}".`);
        } else if (Array.isArray(parsed.serviceItems)) {
          const items = parsed.serviceItems;
          onLoadServiceSnapshot({
            serviceTitle: parsed.serviceTitle || file.name.replace(/\.json$/i, ''),
            serviceItems: items,
            ...(Array.isArray(parsed.songs) ? { songs: parsed.songs } : {}),
            ...(items[0]?.slides[0]
              ? { preview: { itemId: items[0].id, slideId: items[0].slides[0].id } }
              : {}),
          });
          setStatusMsg(`Loaded service "${parsed.serviceTitle || file.name}" into studio.`);
        } else {
          setErrorMsg('JSON file is not a PriestPresent service or song backup.');
        }
        return;
      }

      if (kind === 'song') {
        const song = importSongFromText(text, file.name);
        onImportSongs([song]);
        setStatusMsg(`Imported song "${song.title}" into Song Library.`);
        return;
      }

      setErrorMsg('Unsupported file type for PriestPresent import.');
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) handleUnauthorized();
      else setErrorMsg(err instanceof Error ? err.message : 'Failed to import file.');
    } finally {
      setBusyFileId(null);
    }
  };

  const requestTrashFile = (file: DriveFileItem) => {
    setConfirmDialog({
      title: `Move "${file.name}" to Google Drive Trash?`,
      description:
        'This will move the file to your Google Drive Trash. You can restore it from Google Drive Trash later if needed.',
      confirmLabel: 'Move to Trash',
      danger: true,
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          handleUnauthorized();
          return;
        }
        await trashDriveFile(token, file.id);
        setStatusMsg(`Moved "${file.name}" to Google Drive Trash.`);
        await loadFiles(token);
      },
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Google Drive Worship Media and Services"
      className="fixed inset-0 z-50 bg-[#070812]/85 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#181A32] border border-[#2F3363] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2F3363] bg-[#0F1020]">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-4 h-4 text-[#5B8CFF]" />
            <h2 className="text-base font-semibold text-[#EEF0FF]">
              Google Drive · Services, Songs & Media
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {user && !needsAuth && (
              <div className="flex items-center gap-2 text-xs text-[#9A9DC8]">
                <span className="hidden sm:inline truncate max-w-[200px]">
                  {user.email || user.displayName}
                </span>
                <button
                  type="button"
                  onClick={handleGoogleLogout}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Google Drive"
              className="p-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm flex-1">
          {needsAuth ? (
            <div className="py-10 px-6 rounded-2xl bg-[#0F1020] border border-[#2F3363] flex flex-col items-center text-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#22254A] border border-[#2F3363] flex items-center justify-center">
                <FolderOpen className="w-6 h-6 text-[#5B8CFF]" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="text-base font-semibold text-[#EEF0FF]">
                  Connect Your Google Drive
                </h3>
                <p className="text-xs text-[#9A9DC8] leading-relaxed">
                  Save Sunday services directly to Drive, import ChordPro/SongSelect lyrics
                  or Google Docs, and pull motion/image backgrounds onto the sanctuary screen.
                </p>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleLogin}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {signingIn ? 'Connecting...' : 'Sign in with Google'}
                  </span>
                  <span style={{ display: 'none' }}>Sign in with Google</span>
                </div>
              </button>

              {errorMsg && <p className="text-xs text-[#E154C7]">{errorMsg}</p>}
            </div>
          ) : (
            <>
              {/* Save / Backup Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0F1020] border border-[#2F3363]">
                <div className="text-xs">
                  <div className="font-semibold text-[#EEF0FF]">
                    Save Current Service or Song Library
                  </div>
                  <div className="text-[#9A9DC8]">
                    Stores cleanly inside your &ldquo;PriestPresent Services&rdquo; Drive folder.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={savingAction !== null}
                    onClick={handleSaveServiceToDrive}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C6CFF] hover:bg-[#6A59F0] disabled:opacity-50 text-white font-semibold"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>
                      {savingAction === 'service' ? 'Saving...' : 'Save Service to Drive'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={savingAction !== null}
                    onClick={handleBackupSongsToDrive}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-[#EEF0FF] font-medium"
                  >
                    <Download className="w-3.5 h-3.5 text-[#A76BFF]" />
                    <span>
                      {savingAction === 'songs' ? 'Saving...' : 'Backup Songs'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex bg-[#0F1020] rounded-lg p-0.5 border border-[#2F3363]">
                  {(
                    [
                      ['all', 'All Files'],
                      ['services', 'Services (.json)'],
                      ['songs', 'Songs / Docs'],
                      ['media', 'Images & Video'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`px-2.5 py-1.5 rounded-md font-medium ${
                        filter === id
                          ? 'bg-[#7C6CFF] text-white'
                          : 'text-[#9A9DC8] hover:text-[#EEF0FF]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadFiles();
                  }}
                  className="flex-1 min-w-[200px] flex items-center gap-1.5"
                >
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#9A9DC8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search Google Drive files"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search Drive file name..."
                      className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#EEF0FF]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] border border-[#2F3363] text-[#EEF0FF]"
                  >
                    Search
                  </button>
                </form>

                <label className="inline-flex items-center gap-1.5 text-[#9A9DC8] cursor-pointer px-2">
                  <input
                    type="checkbox"
                    checked={onlyAppFolder}
                    onChange={(e) => setOnlyAppFolder(e.target.checked)}
                    className="accent-[#5B8CFF]"
                  />
                  <span>PriestPresent folder</span>
                </label>

                <button
                  type="button"
                  onClick={() => void loadFiles()}
                  aria-label="Refresh Google Drive files"
                  className="p-2 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {errorMsg && <p className="text-xs text-[#E154C7]">{errorMsg}</p>}
              {statusMsg && (
                <div className="flex items-center gap-2 text-xs text-[#5B8CFF] bg-[#5B8CFF]/10 border border-[#5B8CFF]/30 px-3 py-2 rounded-lg">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {/* File List */}
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {loading && files.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#9A9DC8]">
                    Loading Google Drive files...
                  </div>
                ) : files.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#9A9DC8] rounded-xl bg-[#0F1020] border border-[#2F3363]">
                    No matching files found in Google Drive.
                  </div>
                ) : (
                  files.map((file) => {
                    const kind = categorizeDriveFile(file);
                    const isBusy = busyFileId === file.id;
                    const importLabel =
                      kind === 'service'
                        ? 'Load / Import'
                        : kind === 'song'
                          ? 'Import Song'
                          : kind === 'media'
                            ? 'Add Background'
                            : null;

                    return (
                      <div
                        key={file.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0F1020] border border-[#2F3363] text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {kind === 'service' ? (
                            <FileJson className="w-4 h-4 text-[#7C6CFF] shrink-0" />
                          ) : kind === 'song' ? (
                            <Music className="w-4 h-4 text-[#A76BFF] shrink-0" />
                          ) : kind === 'media' ? (
                            <ImageIcon className="w-4 h-4 text-[#5B8CFF] shrink-0" />
                          ) : (
                            <FolderOpen className="w-4 h-4 text-[#9A9DC8] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-[#EEF0FF] truncate">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-[#9A9DC8] truncate">
                              {file.modifiedTime
                                ? new Date(file.modifiedTime).toLocaleDateString()
                                : 'Google Drive'}
                              {file.size
                                ? ` · ${Math.max(1, Math.round(Number(file.size) / 1024))} KB`
                                : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {importLabel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleImportDriveFile(file)}
                              className="px-3 py-1.5 rounded-lg bg-[#5B8CFF]/20 hover:bg-[#5B8CFF]/35 text-[#EEF0FF] font-medium disabled:opacity-50"
                            >
                              {isBusy ? 'Importing...' : importLabel}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => requestTrashFile(file)}
                            aria-label={`Trash ${file.name}`}
                            className="p-1.5 rounded-lg bg-[#22254A] hover:bg-[#E154C7]/20 text-[#9A9DC8] hover:text-[#E154C7]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for Drive Overwrite / Trash */}
      {confirmDialog && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={confirmDialog.title}
          className="fixed inset-0 z-[60] bg-[#070812]/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#181A32] border border-[#2F3363] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  confirmDialog.danger ? 'text-[#E154C7]' : 'text-[#E8C56D]'
                }`}
              />
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#EEF0FF]">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs text-[#9A9DC8] leading-relaxed">
                  {confirmDialog.description}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await action();
                }}
                className={`px-4 py-2 rounded-lg font-semibold text-white ${
                  confirmDialog.danger
                    ? 'bg-[#E154C7] hover:bg-[#CC42B3]'
                    : 'bg-[#7C6CFF] hover:bg-[#6A59F0]'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
