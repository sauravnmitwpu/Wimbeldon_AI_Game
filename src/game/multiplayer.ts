import type { MatchSets, PlayerSide, ShotType, Vec3 } from './constants';

export interface MpPlayerInfo {
  slot: PlayerSide;
  name: string;
}

export type MpServerEvent =
  | { type: 'connected'; clientId: string }
  | {
      type: 'room_joined';
      code: string;
      slot: PlayerSide;
      matchSets: MatchSets;
      players: MpPlayerInfo[];
      opponentConnected: boolean;
    }
  | { type: 'match_ready'; code: string; players: MpPlayerInfo[]; matchSets: MatchSets }
  | { type: 'opponent_left'; leftSlot: PlayerSide | null; players: MpPlayerInfo[] }
  | { type: 'room_error'; error: string }
  | { type: 'pong'; ts: number }
  | { type: 'player_state'; senderSlot: PlayerSide; x: number; z: number; swingKind?: ShotType | null; swingSeq?: number }
  | {
      type: 'ball_hit';
      senderSlot: PlayerSide;
      pos: Vec3;
      vel: Vec3;
      spin: Vec3;
      shotType: ShotType;
      isServe: boolean;
      serveTargetSide?: 'deuce' | 'ad';
    }
  | {
      type: 'point_awarded';
      senderSlot: PlayerSide;
      winner: PlayerSide;
      reason: string;
      isAce?: boolean;
      isDoubleFault?: boolean;
      isWinner?: boolean;
    }
  | { type: 'rematch'; senderSlot: PlayerSide };

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(ev: MpServerEvent) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  public latencyMs = 0;

  onEvent(cb: (ev: MpServerEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(ev: MpServerEvent): void {
    for (const cb of this.listeners) cb(ev);
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws`;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
          this.send({ type: 'ping', ts: Date.now() });
        }, 4000);
        resolve();
      };

      socket.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data)) as MpServerEvent;
          if (data.type === 'pong' && typeof data.ts === 'number') {
            this.latencyMs = Math.max(1, Date.now() - data.ts);
          }
          this.emit(data);
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onerror = () => {
        reject(new Error('Could not connect to multiplayer server.'));
      };

      socket.onclose = () => {
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
      };
    });
  }

  send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  createRoom(name: string, matchSets: MatchSets): void {
    this.send({ type: 'create_room', name, matchSets });
  }

  joinRoom(code: string, name: string): void {
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), name });
  }

  leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  disconnect(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
