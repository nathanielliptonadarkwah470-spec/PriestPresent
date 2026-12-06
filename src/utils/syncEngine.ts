import type { ClientRole, CustomFont, PresentationRoomState, RoomPresence } from '../types/presentation';

const STORAGE_PREFIX = 'priestpresent_room_';

export interface SyncConnectionStatus {
  connected: boolean;
  reconnecting: boolean;
  clientId: string | null;
  presence: RoomPresence[];
}

export function loadLocalRoomBackup(roomId: string): PresentationRoomState | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${roomId}`);
    if (!raw) return null;
    return JSON.parse(raw) as PresentationRoomState;
  } catch {
    return null;
  }
}

export function saveLocalRoomBackup(state: PresentationRoomState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${state.roomId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function registerCustomFontInDom(font: CustomFont): Promise<void> {
  try {
    if (typeof document === 'undefined' || typeof FontFace === 'undefined') return;
    const existing = Array.from(document.fonts).some((f) => f.family === font.name);
    if (existing) return;
    const face = new FontFace(font.name, `url(${font.dataUrl})`);
    await face.load();
    document.fonts.add(face);
  } catch (err) {
    console.warn('Could not register custom font:', font.name, err);
  }
}

export class RoomSyncClient {
  private roomId: string;
  private role: ClientRole;
  private deviceLabel: string;
  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;
  private pendingPatches: Array<Partial<PresentationRoomState>> = [];
  private onState: (state: PresentationRoomState) => void;
  private onStatus: (status: SyncConnectionStatus) => void;
  private status: SyncConnectionStatus = {
    connected: false,
    reconnecting: false,
    clientId: null,
    presence: [],
  };

  constructor(options: {
    roomId: string;
    role: ClientRole;
    deviceLabel: string;
    onState: (state: PresentationRoomState) => void;
    onStatus: (status: SyncConnectionStatus) => void;
  }) {
    this.roomId = options.roomId;
    this.role = options.role;
    this.deviceLabel = options.deviceLabel;
    this.onState = options.onState;
    this.onStatus = options.onStatus;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`priestpresent_${this.roomId}`);
      this.channel.onmessage = (evt) => {
        const data = evt.data as { type?: string; state?: PresentationRoomState };
        if (data?.type === 'local:state' && data.state) {
          this.onState(data.state);
        }
      };
    }

    this.connect();
  }

  private emitStatus(partial: Partial<SyncConnectionStatus>) {
    this.status = { ...this.status, ...partial };
    this.onStatus(this.status);
  }

  private connect() {
    if (this.destroyed || typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws?room=${encodeURIComponent(
      this.roomId
    )}&role=${this.role}&device=${encodeURIComponent(this.deviceLabel)}`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.emitStatus({ connected: true, reconnecting: false });
        if (this.pendingPatches.length > 0) {
          const queued = [...this.pendingPatches];
          this.pendingPatches = [];
          queued.forEach((p) => this.sendPatch(p));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as {
            type: string;
            state?: PresentationRoomState;
            presence?: RoomPresence[];
            clientId?: string;
          };
          if (msg.type === 'room:init' && msg.state) {
            saveLocalRoomBackup(msg.state);
            this.onState(msg.state);
            this.emitStatus({
              clientId: msg.clientId ?? null,
              presence: msg.presence ?? [],
            });
          } else if (msg.type === 'room:state' && msg.state) {
            saveLocalRoomBackup(msg.state);
            this.onState(msg.state);
          } else if (msg.type === 'room:presence') {
            this.emitStatus({ presence: msg.presence ?? [] });
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (!this.destroyed) {
          this.emitStatus({ connected: false, reconnecting: true });
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.emitStatus({ connected: false, reconnecting: true });
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.destroyed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 1500);
  }

  public sendPatch(patch: Partial<PresentationRoomState>, optimisticFullState?: PresentationRoomState) {
    if (optimisticFullState) {
      saveLocalRoomBackup(optimisticFullState);
      try {
        this.channel?.postMessage({ type: 'local:state', state: optimisticFullState });
      } catch {
        // ignore channel error
      }
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'room:patch',
          roomId: this.roomId,
          patch,
        })
      );
    } else {
      this.pendingPatches.push(patch);
    }
  }

  public destroy() {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}
