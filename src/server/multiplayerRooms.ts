import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

interface RoomMember {
  socket: WebSocket;
  slot: 'near' | 'far';
  name: string;
}

interface Room {
  code: string;
  members: Map<string, RoomMember>; // key: clientId
  createdAt: number;
  lastActivity: number;
  matchSets: 1 | 3 | 5;
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode(existing: Map<string, Room>): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return 'SW19';
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export class MultiplayerRoomManager {
  private rooms = new Map<string, Room>();
  private wss: WebSocketServer | null = null;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  attach(httpServer: HttpServer): void {
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    this.wss.on('connection', (socket) => {
      let currentCode: string | null = null;
      let currentClientId = `p_${Math.random().toString(36).slice(2, 10)}`;

      safeSend(socket, { type: 'connected', clientId: currentClientId });

      socket.on('message', (raw) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(raw)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type ?? '');

        if (type === 'ping') {
          safeSend(socket, { type: 'pong', ts: msg.ts });
          return;
        }

        if (type === 'create_room') {
          const name = String(msg.name ?? 'Player 1').slice(0, 24);
          const matchSets = msg.matchSets === 1 || msg.matchSets === 5 ? msg.matchSets : 3;
          const code = generateCode(this.rooms);

          const room: Room = {
            code,
            members: new Map(),
            createdAt: Date.now(),
            lastActivity: Date.now(),
            matchSets,
          };
          room.members.set(currentClientId, { socket, slot: 'near', name });
          this.rooms.set(code, room);
          currentCode = code;

          safeSend(socket, {
            type: 'room_joined',
            code,
            slot: 'near',
            matchSets,
            players: [{ slot: 'near', name }],
            opponentConnected: false,
          });
          return;
        }

        if (type === 'join_room') {
          const code = String(msg.code ?? '').trim().toUpperCase().slice(0, 6);
          const name = String(msg.name ?? 'Player 2').slice(0, 24);
          const room = this.rooms.get(code);

          if (!room) {
            safeSend(socket, { type: 'room_error', error: `Court room "${code}" not found.` });
            return;
          }

          if (room.members.size >= 2) {
            safeSend(socket, { type: 'room_error', error: `Court room "${code}" is already full.` });
            return;
          }

          const usedSlots = new Set(Array.from(room.members.values()).map((m) => m.slot));
          const slot: 'near' | 'far' = usedSlots.has('near') ? 'far' : 'near';
          room.members.set(currentClientId, { socket, slot, name });
          room.lastActivity = Date.now();
          currentCode = code;

          const players = Array.from(room.members.values()).map((m) => ({
            slot: m.slot,
            name: m.name,
          }));

          for (const member of room.members.values()) {
            safeSend(member.socket, {
              type: 'room_joined',
              code,
              slot: member.slot,
              matchSets: room.matchSets,
              players,
              opponentConnected: room.members.size === 2,
            });
          }

          if (room.members.size === 2) {
            for (const member of room.members.values()) {
              safeSend(member.socket, {
                type: 'match_ready',
                code,
                players,
                matchSets: room.matchSets,
              });
            }
          }
          return;
        }

        if (type === 'leave_room' && currentCode) {
          this.removeClient(currentCode, currentClientId);
          currentCode = null;
          return;
        }

        // Relay gameplay state events within room (server checks membership)
        if (!currentCode) return;
        const room = this.rooms.get(currentCode);
        if (!room) return;
        room.lastActivity = Date.now();

        const sender = room.members.get(currentClientId);
        if (!sender) return;

        if (
          type === 'player_state' ||
          type === 'ball_hit' ||
          type === 'serve_hit' ||
          type === 'point_awarded' ||
          type === 'rematch'
        ) {
          const relayed = { ...msg, senderSlot: sender.slot, serverTs: Date.now() };
          for (const [id, member] of room.members.entries()) {
            if (id !== currentClientId) {
              safeSend(member.socket, relayed);
            }
          }
        }
      });

      socket.on('close', () => {
        if (currentCode) {
          this.removeClient(currentCode, currentClientId);
        }
      });
    });

    this.cleanupTimer = setInterval(() => {
      const cutoff = Date.now() - 30 * 60 * 1000;
      for (const [code, room] of this.rooms.entries()) {
        if (room.members.size === 0 || room.lastActivity < cutoff) {
          this.rooms.delete(code);
        }
      }
    }, 60_000);
  }

  private removeClient(code: string, clientId: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    const leaving = room.members.get(clientId);
    room.members.delete(clientId);

    if (room.members.size === 0) {
      this.rooms.delete(code);
      return;
    }

    for (const member of room.members.values()) {
      safeSend(member.socket, {
        type: 'opponent_left',
        leftSlot: leaving?.slot ?? null,
        players: Array.from(room.members.values()).map((m) => ({
          slot: m.slot,
          name: m.name,
        })),
      });
    }
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getPublicRooms(): Array<{ code: string; playerCount: number; matchSets: number }> {
    return Array.from(this.rooms.values()).map((r) => ({
      code: r.code,
      playerCount: r.members.size,
      matchSets: r.matchSets,
    }));
  }

  dispose(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.wss?.close();
  }
}
