/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import {
  AgeTechId,
  BuildingType,
  ElectionFactionId,
  LandmarkId,
  MultiplayerChatMessage,
  MultiplayerMode,
  MultiplayerRoomSnapshot,
  MultiplayerVisibility,
  PublicRoomSummary,
  WorldBattleReport,
  WorldCitySummary,
} from '../../types';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface RemoteCursorState {
  playerId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
}

export interface WorldJoinPayload {
  playerToken: string;
  mayorName: string;
  cityName: string;
  cityLevel: number;
  population: number;
  money: number;
  day: number;
  defense: number;
  approval: number;
  builtTiles: number;
  warsWon: number;
}

export interface WorldSyncPayload {
  cityLevel: number;
  population: number;
  money: number;
  day: number;
  defense: number;
  approval: number;
  builtTiles: number;
}

export interface MultiplayerEvents {
  onStatus?: (status: ConnectionStatus) => void;
  onWorldJoined?: (data: {
    cityId: string;
    me: WorldCitySummary;
    cities: WorldCitySummary[];
    chat: MultiplayerChatMessage[];
    pendingTreasuryDelta: number;
    pendingReports: WorldBattleReport[];
  }) => void;
  onWorldDirectory?: (data: { me: WorldCitySummary; cities: WorldCitySummary[] }) => void;
  onWorldEvent?: (data: { delta: number; reason: string; report: WorldBattleReport }) => void;
  onWorldChatMessage?: (msg: MultiplayerChatMessage) => void;
  onWorldError?: (err: { messageTr: string; messageEn: string }) => void;
  onRoomJoined?: (data: { playerId: string; snapshot: MultiplayerRoomSnapshot }) => void;
  onRoomState?: (snapshot: MultiplayerRoomSnapshot) => void;
  onCursorUpdated?: (data: RemoteCursorState) => void;
  onRoomChatMessage?: (msg: MultiplayerChatMessage) => void;
  onRoomError?: (err: { messageTr: string; messageEn: string }) => void;
}

const TOKEN_KEY = 'autherion_mp_token';
const MAYOR_KEY = 'autherion_mayor_name';
const CITY_NAME_KEY = 'autherion_world_city_name';

export function getOrCreatePlayerToken(): string {
  if (typeof window === 'undefined') return 'anon_server';
  try {
    let existing = localStorage.getItem(TOKEN_KEY);
    if (!existing || existing.length < 8) {
      existing = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(TOKEN_KEY, existing);
    }
    return existing;
  } catch {
    return `p_${Date.now().toString(36)}`;
  }
}

export function getSavedMayorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(MAYOR_KEY) || '';
  } catch {
    return '';
  }
}

export function saveMayorName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MAYOR_KEY, name);
  } catch {
    // ignore
  }
}

export function getSavedWorldCityName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(CITY_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveWorldCityName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CITY_NAME_KEY, name);
  } catch {
    // ignore
  }
}

export async function fetchPublicRooms(): Promise<PublicRoomSummary[]> {
  try {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export async function fetchWorldOverview(): Promise<{ onlineCount: number; totalCities: number }> {
  try {
    const res = await fetch('/api/world', { cache: 'no-store' });
    if (!res.ok) return { onlineCount: 0, totalCities: 0 };
    const data = (await res.json()) as { onlineCount?: number; totalCities?: number };
    return {
      onlineCount: Number(data.onlineCount) || 0,
      totalCities: Number(data.totalCities) || 0,
    };
  } catch {
    return { onlineCount: 0, totalCities: 0 };
  }
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private events: MultiplayerEvents = {};
  private mode: MultiplayerMode = 'none';
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private intentionalClose = false;
  private pendingQueue: Array<{ type: string; payload?: unknown }> = [];

  // Session context for auto-reconnect
  private lastWorldJoinPayload: WorldJoinPayload | null = null;
  private lastCoopRoomCode: string | null = null;
  private lastCoopPlayerId: string | null = null;
  private lastCoopMayorName: string | null = null;
  private lastCursorSentAt = 0;
  private lastCursorKey = '';

  public setEvents(handlers: MultiplayerEvents): void {
    this.events = handlers;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getMode(): MultiplayerMode {
    return this.mode;
  }

  private setStatus(next: ConnectionStatus): void {
    this.status = next;
    this.events.onStatus?.(next);
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private ensureSocket(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.intentionalClose = false;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    const socket = new WebSocket(this.getWsUrl());
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus('connected');
      this.startHeartbeat();

      // Re-attach session on reconnect if needed
      if (this.pendingQueue.length === 0) {
        if (this.mode === 'world' && this.lastWorldJoinPayload) {
          socket.send(
            JSON.stringify({ type: 'world:join', payload: this.lastWorldJoinPayload })
          );
        } else if (this.mode === 'coop' && this.lastCoopRoomCode && this.lastCoopPlayerId) {
          socket.send(
            JSON.stringify({
              type: 'room:reconnect',
              payload: {
                roomCode: this.lastCoopRoomCode,
                playerId: this.lastCoopPlayerId,
                mayorName: this.lastCoopMayorName || 'Mayor',
              },
            })
          );
        }
      }

      const queued = [...this.pendingQueue];
      this.pendingQueue = [];
      for (const item of queued) {
        socket.send(JSON.stringify(item));
      }
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as { type?: string; payload?: any };
        if (!msg || !msg.type) return;
        this.handleServerMessage(msg.type, msg.payload);
      } catch {
        // Ignore malformed server frame
      }
    };

    socket.onclose = () => {
      this.stopHeartbeat();
      if (this.ws === socket) {
        this.ws = null;
      }
      if (this.intentionalClose || this.mode === 'none') {
        this.setStatus('disconnected');
        return;
      }
      this.scheduleReconnect();
    };

    socket.onerror = () => {
      // onclose handles retry
    };
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    this.setStatus('reconnecting');
    const delay = Math.min(10_000, 1000 * Math.pow(2, Math.min(3, this.reconnectAttempts - 1)));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalClose && this.mode !== 'none') {
        this.ensureSocket();
      }
    }, delay);
  }

  private send(type: string, payload?: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
      return;
    }
    this.pendingQueue.push({ type, payload });
    this.ensureSocket();
  }

  private handleServerMessage(type: string, payload: any): void {
    switch (type) {
      case 'world:joined':
        if (this.lastWorldJoinPayload && payload?.me) {
          this.lastWorldJoinPayload = {
            ...this.lastWorldJoinPayload,
            money: payload.me.money,
          };
        }
        this.events.onWorldJoined?.(payload);
        break;
      case 'world:directory':
        this.events.onWorldDirectory?.(payload);
        break;
      case 'world:event':
        this.events.onWorldEvent?.(payload);
        break;
      case 'world:chat_message':
        this.events.onWorldChatMessage?.(payload);
        break;
      case 'world:error':
        this.events.onWorldError?.(payload);
        break;
      case 'room:joined':
        this.lastCoopRoomCode = payload?.snapshot?.roomCode || this.lastCoopRoomCode;
        this.lastCoopPlayerId = payload?.playerId || this.lastCoopPlayerId;
        this.events.onRoomJoined?.(payload);
        break;
      case 'room:state':
        this.events.onRoomState?.(payload);
        break;
      case 'cursor:updated':
        this.events.onCursorUpdated?.(payload);
        break;
      case 'chat:message':
        this.events.onRoomChatMessage?.(payload);
        break;
      case 'room:error':
        this.events.onRoomError?.(payload);
        break;
    }
  }

  // ==================== PUBLIC API ====================

  public joinGlobalWorld(payload: WorldJoinPayload): void {
    this.mode = 'world';
    this.lastWorldJoinPayload = payload;
    this.lastCoopRoomCode = null;
    this.lastCoopPlayerId = null;
    this.pendingQueue = [];
    this.send('world:join', payload);
  }

  public syncWorldCity(payload: WorldSyncPayload): void {
    if (this.mode !== 'world') return;
    if (this.lastWorldJoinPayload) {
      this.lastWorldJoinPayload = {
        ...this.lastWorldJoinPayload,
        ...payload,
      };
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'world:sync_city', payload }));
    }
  }

  public sendWorldChat(text: string): void {
    if (this.mode !== 'world') return;
    this.send('world:chat', { text });
  }

  public worldProposeTrade(targetCityId: string): void {
    this.send('world:propose_trade', { targetCityId });
  }

  public worldAcceptTrade(targetCityId: string): void {
    this.send('world:accept_trade', { targetCityId });
  }

  public worldDeclineTrade(targetCityId: string): void {
    this.send('world:decline_trade', { targetCityId });
  }

  public worldEndTrade(targetCityId: string): void {
    this.send('world:end_trade', { targetCityId });
  }

  public worldSendGift(targetCityId: string): void {
    this.send('world:send_gift', { targetCityId });
  }

  public worldDeclareWar(targetCityId: string): void {
    this.send('world:declare_war', { targetCityId });
  }

  public worldLaunchRaid(targetCityId: string): void {
    this.send('world:launch_raid', { targetCityId });
  }

  public worldNegotiatePeace(targetCityId: string): void {
    this.send('world:negotiate_peace', { targetCityId });
  }

  public createCoopRoom(params: {
    mayorName: string;
    roomName: string;
    visibility: MultiplayerVisibility;
  }): void {
    this.mode = 'coop';
    this.lastCoopMayorName = params.mayorName;
    this.lastCoopRoomCode = null;
    this.lastCoopPlayerId = null;
    this.pendingQueue = [];
    this.send('room:create', params);
  }

  public joinCoopRoom(params: { roomCode: string; mayorName: string }): void {
    this.mode = 'coop';
    this.lastCoopMayorName = params.mayorName;
    this.lastCoopRoomCode = params.roomCode.toUpperCase();
    this.lastCoopPlayerId = null;
    this.pendingQueue = [];
    this.send('room:join', params);
  }

  public sendCursor(x: number | null, y: number | null): void {
    if (this.mode !== 'coop' || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const key = x !== null && y !== null ? `${x},${y}` : 'null';
    const now = Date.now();
    if (key === this.lastCursorKey && now - this.lastCursorSentAt < 600) return;
    if (now - this.lastCursorSentAt < 80 && key !== 'null') return;
    this.lastCursorSentAt = now;
    this.lastCursorKey = key;
    this.ws.send(JSON.stringify({ type: 'cursor:move', payload: { x, y } }));
  }

  public sendCoopChat(text: string): void {
    if (this.mode !== 'coop') return;
    this.send('chat:send', { text });
  }

  public sendRoomTileAction(x: number, y: number, tool: BuildingType): void {
    this.send('action:tile', { x, y, tool });
  }

  public sendRoomSpeed(speed: 0 | 1 | 2 | 3): void {
    this.send('action:speed', { speed });
  }

  public sendRoomResearchTech(techId: AgeTechId): void {
    this.send('action:tech', { techId });
  }

  public sendRoomBuyLand(acres: number): void {
    this.send('action:land', { acres });
  }

  public sendRoomLandmark(landmarkId: LandmarkId): void {
    this.send('action:landmark', { landmarkId });
  }

  public sendRoomAdvanceLevel(): void {
    this.send('action:advance_level', {});
  }

  public sendRoomResolveDilemma(choiceIndex: number): void {
    this.send('action:dilemma', { choiceIndex });
  }

  public sendRoomCastVote(endorsedId: ElectionFactionId, campaignBoost: boolean): void {
    this.send('action:vote', { endorsedId, campaignBoost });
  }

  public sendRoomNeighborAction(
    action: 'trade' | 'gift' | 'war' | 'raid' | 'peace' | 'militia',
    neighborId?: string
  ): void {
    this.send('action:world', { action, neighborId });
  }

  public disconnect(): void {
    this.intentionalClose = true;
    const prevMode = this.mode;
    this.mode = 'none';
    this.lastWorldJoinPayload = null;
    this.lastCoopRoomCode = null;
    this.lastCoopPlayerId = null;
    this.pendingQueue = [];
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN) {
        if (prevMode === 'coop') {
          this.ws.send(JSON.stringify({ type: 'room:leave' }));
        } else if (prevMode === 'world') {
          this.ws.send(JSON.stringify({ type: 'world:leave' }));
        }
      }
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }
}

export const multiplayerClient = new MultiplayerClient();
