import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { createInitialRoomState } from './src/data/defaultData';
import type {
  BibleDataMap,
  ClientRole,
  PresentationRoomState,
  RoomPresence,
  ServiceItem,
} from './src/types/presentation';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), '.data');
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');
const SHARES_FILE = path.join(DATA_DIR, 'shares.json');
const BIBLES_DIR = path.join(DATA_DIR, 'bibles');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BIBLES_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const rooms = new Map<string, PresentationRoomState>();
const roomClients = new Map<string, Set<{ ws: WebSocket; presence: RoomPresence }>>();

function sanitizeRoomId(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
  return cleaned.slice(0, 48) || 'main-sanctuary';
}

function loadRoomsFromDisk() {
  try {
    if (!fs.existsSync(ROOMS_FILE)) return;
    const raw = fs.readFileSync(ROOMS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, PresentationRoomState>;
    for (const [id, state] of Object.entries(parsed)) {
      if (state && typeof state === 'object' && state.roomId) {
        const defaults = createInitialRoomState(sanitizeRoomId(id));
        rooms.set(sanitizeRoomId(id), {
          ...defaults,
          ...state,
          stageTimer: state.stageTimer ?? defaults.stageTimer,
          stageMessage: state.stageMessage ?? '',
          volunteerLocked: Boolean(state.volunteerLocked),
        });
      }
    }
  } catch (err) {
    console.warn('Could not load persisted rooms:', err);
  }
}

interface SharedServiceRecord {
  shareId: string;
  serviceTitle: string;
  serviceItems: ServiceItem[];
  createdAt: number;
}

const shares = new Map<string, SharedServiceRecord>();
try {
  if (fs.existsSync(SHARES_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(SHARES_FILE, 'utf-8')) as Record<
      string,
      SharedServiceRecord
    >;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && v.shareId) shares.set(k, v);
    }
  }
} catch {
  // ignore
}

function saveSharesToDisk() {
  try {
    const obj: Record<string, SharedServiceRecord> = {};
    for (const [k, v] of shares.entries()) obj[k] = v;
    fs.writeFileSync(SHARES_FILE, JSON.stringify(obj), 'utf-8');
  } catch {
    // ignore
  }
}

const PUBLIC_BIBLE_CATALOG: Array<{
  id: string;
  code: string;
  name: string;
  url: string;
}> = [
  {
    id: 'kjv-full',
    code: 'KJV',
    name: 'King James Version (Full 66 Books)',
    url: 'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_kjv.json',
  },
  {
    id: 'bbe-full',
    code: 'BBE',
    name: 'Bible in Basic English (Full 66 Books)',
    url: 'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_bbe.json',
  },
];

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSaveRooms() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const obj: Record<string, PresentationRoomState> = {};
      for (const [id, state] of rooms.entries()) {
        obj[id] = state;
      }
      fs.writeFileSync(ROOMS_FILE, JSON.stringify(obj), 'utf-8');
    } catch (err) {
      console.warn('Failed to save rooms:', err);
    }
  }, 400);
}

function getOrCreateRoom(rawRoomId: string): PresentationRoomState {
  const roomId = sanitizeRoomId(rawRoomId);
  let room = rooms.get(roomId);
  if (!room) {
    room = createInitialRoomState(roomId);
    rooms.set(roomId, room);
    scheduleSaveRooms();
  }
  return room;
}

function broadcastToRoom(
  roomId: string,
  payload: unknown,
  excludeWs?: WebSocket
) {
  const clients = roomClients.get(roomId);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws !== excludeWs && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function getPresenceList(roomId: string): RoomPresence[] {
  const clients = roomClients.get(roomId);
  if (!clients) return [];
  return Array.from(clients).map((c) => c.presence);
}

loadRoomsFromDisk();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  // Fetch room state
  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = sanitizeRoomId(req.params.roomId);
    const room = getOrCreateRoom(roomId);
    res.json({
      state: room,
      presence: getPresenceList(roomId),
    });
  });

  // Safe media upload (base64 dataUrl stored on disk for multi-device sync)
  app.post('/api/media', (req, res) => {
    try {
      const { name, mimeType, base64Data } = req.body ?? {};
      if (
        typeof name !== 'string' ||
        typeof mimeType !== 'string' ||
        typeof base64Data !== 'string'
      ) {
        return res.status(400).json({ error: 'Invalid media payload' });
      }

      const allowedMimes = [
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
        'video/mp4',
        'video/webm',
        'font/ttf',
        'font/otf',
        'font/woff',
        'font/woff2',
        'application/font-woff',
        'application/octet-stream',
      ];
      if (!allowedMimes.includes(mimeType)) {
        return res.status(400).json({ error: 'Unsupported media type' });
      }

      const buffer = Buffer.from(base64Data, 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        return res.status(413).json({ error: 'File exceeds 10 MB limit' });
      }

      const extMap: Record<string, string> = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/webp': '.webp',
        'image/gif': '.gif',
        'video/mp4': '.mp4',
        'video/webm': '.webm',
        'font/ttf': '.ttf',
        'font/otf': '.otf',
        'font/woff': '.woff',
        'font/woff2': '.woff2',
        'application/font-woff': '.woff',
        'application/octet-stream': '.bin',
      };
      const ext = extMap[mimeType] || '.bin';
      const fileId = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, fileId);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid file path' });
      }

      fs.writeFileSync(targetPath, buffer);
      res.json({ url: `/uploads/${fileId}`, name: name.slice(0, 80) });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Failed to store uploaded media' });
    }
  });

  // Safe external Bible lookup proxy (allowlisted hosts only: api.esv.org & api.scripture.api.bible)
  app.post('/api/bible/fetch', async (req, res) => {
    try {
      const { provider, apiKey, query, bibleId } = req.body ?? {};
      if (typeof query !== 'string' || typeof apiKey !== 'string' || !apiKey.trim()) {
        return res.status(400).json({ error: 'Missing query or API key' });
      }
      if (provider === 'esv') {
        const url = new URL('https://api.esv.org/v3/passage/text/');
        url.searchParams.set('q', query.trim().slice(0, 120));
        url.searchParams.set('include-headings', 'false');
        url.searchParams.set('include-footnotes', 'false');
        url.searchParams.set('include-verse-numbers', 'true');
        url.searchParams.set('include-short-copyright', 'false');

        const apiRes = await fetch(url.toString(), {
          headers: { Authorization: `Token ${apiKey.trim()}` },
        });
        if (!apiRes.ok) {
          return res.status(apiRes.status).json({ error: 'ESV API rejected request' });
        }
        const data = (await apiRes.json()) as {
          canonical?: string;
          passages?: string[];
        };
        return res.json({
          reference: data.canonical || query,
          text: (data.passages || []).join('\n').trim(),
          translation: 'ESV',
        });
      }

      if (provider === 'apibible') {
        const safeBibleId =
          typeof bibleId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(bibleId)
            ? bibleId
            : 'de4e12af7f28f599-02'; // KJV default ID on API.Bible
        const url = new URL(
          `https://api.scripture.api.bible/v1/bibles/${safeBibleId}/search`
        );
        url.searchParams.set('query', query.trim().slice(0, 120));
        const apiRes = await fetch(url.toString(), {
          headers: { 'api-key': apiKey.trim() },
        });
        if (!apiRes.ok) {
          return res.status(apiRes.status).json({ error: 'API.Bible rejected request' });
        }
        const data = (await apiRes.json()) as {
          data?: {
            passages?: Array<{ reference?: string; content?: string }>;
            verses?: Array<{ reference?: string; text?: string }>;
          };
        };
        const passage = data.data?.passages?.[0];
        if (passage) {
          const stripped = (passage.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          return res.json({
            reference: passage.reference || query,
            text: stripped,
            translation: 'API.Bible',
          });
        }
        const firstVerse = data.data?.verses?.[0];
        if (firstVerse) {
          return res.json({
            reference: firstVerse.reference || query,
            text: firstVerse.text || '',
            translation: 'API.Bible',
          });
        }
        return res.status(404).json({ error: 'Passage not found' });
      }

      return res.status(400).json({ error: 'Unsupported Bible provider' });
    } catch (err) {
      console.error('Bible proxy error:', err);
      res.status(500).json({ error: 'External scripture request failed' });
    }
  });

  // Shareable 1-click clone service links
  app.post('/api/share', (req, res) => {
    const { serviceTitle, serviceItems } = req.body ?? {};
    if (typeof serviceTitle !== 'string' || !Array.isArray(serviceItems)) {
      return res.status(400).json({ error: 'Invalid service payload' });
    }
    const shareId = crypto.randomBytes(4).toString('hex');
    const record: SharedServiceRecord = {
      shareId,
      serviceTitle: serviceTitle.slice(0, 120),
      serviceItems,
      createdAt: Date.now(),
    };
    shares.set(shareId, record);
    saveSharesToDisk();
    res.json({ shareId });
  });

  app.get('/api/share/:shareId', (req, res) => {
    const shareId = req.params.shareId.replace(/[^a-z0-9]/gi, '').slice(0, 16);
    const record = shares.get(shareId);
    if (!record) {
      return res.status(404).json({ error: 'Shared service not found' });
    }
    res.json(record);
  });

  // Public-domain full 66-book Bible catalog & downloader
  app.get('/api/bible/catalog', (_req, res) => {
    res.json({
      catalog: PUBLIC_BIBLE_CATALOG.map((item) => ({
        id: item.id,
        code: item.code,
        name: item.name,
        cached: fs.existsSync(path.join(BIBLES_DIR, `${item.id}.json`)),
      })),
    });
  });

  app.post('/api/bible/download', async (req, res) => {
    try {
      const { catalogId } = req.body ?? {};
      const entry = PUBLIC_BIBLE_CATALOG.find((c) => c.id === catalogId);
      if (!entry) {
        return res.status(400).json({ error: 'Unknown Bible catalog ID' });
      }
      const cachePath = path.resolve(BIBLES_DIR, `${entry.id}.json`);
      if (!cachePath.startsWith(BIBLES_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid cache path' });
      }

      if (fs.existsSync(cachePath)) {
        const cached = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as {
          code: string;
          name: string;
          books: BibleDataMap;
        };
        return res.json(cached);
      }

      const upstream = await fetch(entry.url);
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Failed to download public-domain Bible' });
      }
      const rawText = (await upstream.text()).replace(/^\uFEFF/, '');
      const rawArray = JSON.parse(rawText) as Array<{
        abbrev?: string;
        name?: string;
        chapters: string[][];
      }>;

      const books: BibleDataMap = {};
      for (const b of rawArray) {
        const bookName = (b.name || b.abbrev || '').trim();
        if (!bookName || !Array.isArray(b.chapters)) continue;
        books[bookName] = {};
        b.chapters.forEach((versesArr, chIdx) => {
          const chKey = String(chIdx + 1);
          books[bookName][chKey] = {};
          versesArr.forEach((verseText, vIdx) => {
            books[bookName][chKey][String(vIdx + 1)] = verseText;
          });
        });
      }

      const payload = { code: entry.code, name: entry.name, books };
      fs.writeFileSync(cachePath, JSON.stringify(payload), 'utf-8');
      res.json(payload);
    } catch (err) {
      console.error('Bible download failed:', err);
      res.status(500).json({ error: 'Bible download failed' });
    }
  });

  // Serve uploaded files safely
  app.use('/uploads', express.static(UPLOADS_DIR));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    let joinedRoomId = 'main-sanctuary';
    let clientRecord: { ws: WebSocket; presence: RoomPresence } | null = null;

    try {
      const reqUrl = new URL(req.url || '/ws', `http://localhost:${PORT}`);
      joinedRoomId = sanitizeRoomId(reqUrl.searchParams.get('room') || 'main-sanctuary');
      const rawRole = reqUrl.searchParams.get('role') || 'control';
      const validRoles: ClientRole[] = ['control', 'output', 'stage', 'remote', 'stream'];
      const role: ClientRole = validRoles.includes(rawRole as ClientRole)
        ? (rawRole as ClientRole)
        : 'control';
      const defaultLabels: Record<ClientRole, string> = {
        control: 'Operator Console',
        output: 'Projector Display',
        stage: 'Stage Monitor',
        remote: 'Phone Remote',
        stream: 'OBS Stream',
      };
      const deviceLabel = (
        reqUrl.searchParams.get('device') || defaultLabels[role]
      ).slice(0, 48);

      const presence: RoomPresence = {
        clientId: crypto.randomBytes(6).toString('hex'),
        role,
        deviceLabel,
        connectedAt: Date.now(),
      };
      clientRecord = { ws, presence };

      if (!roomClients.has(joinedRoomId)) {
        roomClients.set(joinedRoomId, new Set());
      }
      roomClients.get(joinedRoomId)!.add(clientRecord);

      const currentState = getOrCreateRoom(joinedRoomId);
      ws.send(
        JSON.stringify({
          type: 'room:init',
          state: currentState,
          presence: getPresenceList(joinedRoomId),
          clientId: presence.clientId,
        })
      );

      broadcastToRoom(
        joinedRoomId,
        { type: 'room:presence', presence: getPresenceList(joinedRoomId) },
        ws
      );
    } catch (err) {
      console.error('WS connection setup failed:', err);
    }

    ws.on('message', (rawMsg) => {
      try {
        const msg = JSON.parse(rawMsg.toString()) as {
          type: string;
          roomId?: string;
          patch?: Partial<PresentationRoomState>;
          state?: PresentationRoomState;
          baseVersion?: number;
        };

        const targetRoomId = sanitizeRoomId(msg.roomId || joinedRoomId);
        const current = getOrCreateRoom(targetRoomId);

        if (msg.type === 'room:patch' && msg.patch && typeof msg.patch === 'object') {
          const nextState: PresentationRoomState = {
            ...current,
            ...msg.patch,
            roomId: targetRoomId,
            version: current.version + 1,
            updatedAt: Date.now(),
          };
          rooms.set(targetRoomId, nextState);
          scheduleSaveRooms();
          broadcastToRoom(targetRoomId, {
            type: 'room:state',
            state: nextState,
          });
        } else if (msg.type === 'room:replace' && msg.state && typeof msg.state === 'object') {
          const nextState: PresentationRoomState = {
            ...msg.state,
            roomId: targetRoomId,
            version: current.version + 1,
            updatedAt: Date.now(),
          };
          rooms.set(targetRoomId, nextState);
          scheduleSaveRooms();
          broadcastToRoom(targetRoomId, {
            type: 'room:state',
            state: nextState,
          });
        } else if (msg.type === 'room:ping') {
          ws.send(JSON.stringify({ type: 'room:pong', ts: Date.now() }));
        }
      } catch (err) {
        console.warn('Invalid WS message:', err);
      }
    });

    ws.on('close', () => {
      if (clientRecord) {
        const set = roomClients.get(joinedRoomId);
        if (set) {
          set.delete(clientRecord);
          broadcastToRoom(joinedRoomId, {
            type: 'room:presence',
            presence: getPresenceList(joinedRoomId),
          });
        }
      }
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PriestPresent server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PriestPresent server:', err);
  process.exit(1);
});
