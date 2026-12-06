/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import type http from 'http';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ActivePolicy,
  AgeTechId,
  BuildingType,
  CityEventChoice,
  CityEventDilemma,
  CityStats,
  ElectionFactionId,
  ElectionResult,
  Grid,
  HistoryRecord,
  LandmarkId,
  MultiplayerChatMessage,
  MultiplayerPlayer,
  MultiplayerRoomSnapshot,
  MultiplayerVisibility,
  NeighborCity,
  NewsItem,
  PublicRoomSummary,
  TileData,
  WeatherType,
  WorldBattleReport,
  WorldCitySummary,
  WorldRelationStatus,
  WorldRivalRelation,
} from '../types';
import {
  ACRES_PER_HOUSE_AREA,
  BUILDINGS,
  COST_PER_10_ACRES,
  DILEMMA_JITTER_DAYS,
  DILEMMA_MIN_INTERVAL_DAYS,
  ELECTION_TERM_DAYS,
  GRID_SIZE,
  INITIAL_DILEMMA_DELAY_DAYS,
  INITIAL_MONEY,
  MAX_PURCHASABLE_ACRES,
  MIN_PURCHASABLE_ACRES,
  NEW_LAND_MIN_LEVEL,
  NEW_LAND_MIN_POPULATION,
  NEW_LAND_PLOT_COORDS,
  TICK_RATE_MS,
  WEATHERS,
  createInitialNeighbors,
  getAgeBonuses,
  getAgeTechnologies,
  getCityDilemmas,
  getElectionCandidates,
  getLandmarkCatalog,
  getLevelModifiers,
  getLevelObjectives,
  getScaledBuildingCost,
  getUnlockStatus,
} from '../constants';
import {
  computeCitizenApproval,
  computeCityDefense,
  computeCityScore,
  computeDailyEconomy,
  countBuiltTiles,
  createInitialGrid,
  getAdjacentTiles,
  getEffectiveHouseCapacity,
} from '../shared/cityEngine';

const PLAYER_COLORS = [
  '#38bdf8',
  '#34d399',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#22d3ee',
  '#fb923c',
];

const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;
const WORLD_CITY_TTL_MS = 24 * 60 * 60 * 1000;
const RAID_COOLDOWN_MS = 8000;

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `AUT${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

function sanitizeText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function safeSend(ws: WebSocket | undefined | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore closed socket send races
  }
}

interface CoopRoom {
  roomCode: string;
  name: string;
  visibility: MultiplayerVisibility;
  maxPlayers: number;
  gameSpeed: 0 | 1 | 2 | 3;
  grid: Grid;
  stats: CityStats;
  history: HistoryRecord[];
  cityLevel: number;
  researchedTechs: AgeTechId[];
  purchasedAcres: number;
  extraLandTiles: TileData[];
  landmarks: LandmarkId[];
  daysUntilElection: number;
  isElectionDay: boolean;
  activePolicy: ActivePolicy | null;
  lastElectionResult: ElectionResult | null;
  neighbors: NeighborCity[];
  militiaBonus: number;
  dilemmaApprovalMod: number;
  warsWon: number;
  activeDilemma: CityEventDilemma | null;
  lastDilemmaId: string | null;
  nextDilemmaDay: number;
  levelCompletedReady: boolean;
  newsFeed: NewsItem[];
  players: Map<string, MultiplayerPlayer>;
  sockets: Map<string, WebSocket>;
  chat: MultiplayerChatMessage[];
  lastActivityAt: number;
  timer: ReturnType<typeof setInterval> | null;
}

interface PairRelationRecord {
  status: 'neutral' | 'trade_pending' | 'trade_active' | 'war';
  initiatorId?: string;
  relation: number;
  lastRaidAt: number;
}

interface WorldCityRecord {
  cityId: string;
  mayorName: string;
  cityName: string;
  color: string;
  online: boolean;
  socket: WebSocket | null;
  cityLevel: number;
  population: number;
  money: number;
  day: number;
  defense: number;
  approval: number;
  warsWon: number;
  builtTiles: number;
  score: number;
  lastSeenAt: number;
  pendingTreasuryDelta: number;
  pendingReports: WorldBattleReport[];
}

interface SocketSession {
  ws: WebSocket;
  kind: 'none' | 'coop' | 'world';
  roomCode?: string;
  playerId?: string;
  cityId?: string;
  mayorName: string;
}

export class MultiplayerServerManager {
  private wss: WebSocketServer;
  private coopRooms = new Map<string, CoopRoom>();
  private worldCities = new Map<string, WorldCityRecord>();
  private worldRelations = new Map<string, PairRelationRecord>();
  private worldChat: MultiplayerChatMessage[] = [];
  private sessions = new Map<WebSocket, SocketSession>();
  private worldDirectoryTimer: ReturnType<typeof setTimeout> | null = null;
  private cleanupTimer: ReturnType<typeof setInterval>;

  constructor(httpServer: http.Server) {
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    this.wss.on('connection', (ws) => {
      const session: SocketSession = {
        ws,
        kind: 'none',
        mayorName: 'Mayor',
      };
      this.sessions.set(ws, session);

      ws.on('message', (rawData) => {
        this.handleRawMessage(ws, rawData.toString());
      });

      ws.on('close', () => {
        this.handleDisconnect(ws);
      });

      ws.on('error', () => {
        this.handleDisconnect(ws);
      });
    });

    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [code, room] of this.coopRooms.entries()) {
        const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
        if (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
          if (room.timer) clearInterval(room.timer);
          this.coopRooms.delete(code);
        }
      }
      for (const [cityId, city] of this.worldCities.entries()) {
        if (!city.online && now - city.lastSeenAt > WORLD_CITY_TTL_MS) {
          this.worldCities.delete(cityId);
        }
      }
    }, 60_000);
  }

  public listPublicRooms(): PublicRoomSummary[] {
    const rooms: PublicRoomSummary[] = [];
    for (const room of this.coopRooms.values()) {
      if (room.visibility !== 'public') continue;
      const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
      if (connectedPlayers.length === 0) continue;
      const host = connectedPlayers.find((p) => p.isHost) || connectedPlayers[0];
      rooms.push({
        roomCode: room.roomCode,
        name: room.name,
        hostName: host?.name || 'Mayor',
        playerCount: connectedPlayers.length,
        maxPlayers: room.maxPlayers,
        cityLevel: room.cityLevel,
        population: room.stats.population,
        day: room.stats.day,
      });
    }
    return rooms.sort((a, b) => b.playerCount - a.playerCount || b.population - a.population);
  }

  public getWorldOverview(): { onlineCount: number; totalCities: number } {
    let onlineCount = 0;
    for (const c of this.worldCities.values()) {
      if (c.online) onlineCount++;
    }
    return {
      onlineCount,
      totalCities: this.worldCities.size,
    };
  }

  private pairKey(a: string, b: string): string {
    return a < b ? `${a}::${b}` : `${b}::${a}`;
  }

  private getPairRelation(a: string, b: string): PairRelationRecord {
    const key = this.pairKey(a, b);
    let rec = this.worldRelations.get(key);
    if (!rec) {
      rec = { status: 'neutral', relation: 55, lastRaidAt: 0 };
      this.worldRelations.set(key, rec);
    }
    return rec;
  }

  private toRelationForViewer(myId: string, otherId: string): WorldRivalRelation {
    const rec = this.getPairRelation(myId, otherId);
    let status: WorldRelationStatus = 'neutral';
    if (rec.status === 'war') status = 'war';
    else if (rec.status === 'trade_active') status = 'trade_active';
    else if (rec.status === 'trade_pending') {
      status = rec.initiatorId === myId ? 'trade_pending_out' : 'trade_pending_in';
    }
    return {
      status,
      relation: rec.relation,
      lastRaidAt: rec.lastRaidAt || undefined,
    };
  }

  private buildDirectoryFor(viewerCityId: string): WorldCitySummary[] {
    const list: WorldCitySummary[] = [];
    for (const city of this.worldCities.values()) {
      if (city.cityId === viewerCityId) continue;
      list.push({
        cityId: city.cityId,
        mayorName: city.mayorName,
        cityName: city.cityName,
        color: city.color,
        online: city.online,
        cityLevel: city.cityLevel,
        population: city.population,
        money: city.money,
        day: city.day,
        defense: city.defense,
        approval: city.approval,
        warsWon: city.warsWon,
        builtTiles: city.builtTiles,
        score: city.score,
        relationWithMe: this.toRelationForViewer(viewerCityId, city.cityId),
      });
    }
    return list.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.score - a.score;
    });
  }

  private scheduleWorldDirectoryBroadcast(): void {
    if (this.worldDirectoryTimer) return;
    this.worldDirectoryTimer = setTimeout(() => {
      this.worldDirectoryTimer = null;
      this.broadcastWorldDirectoryNow();
    }, 350);
  }

  private broadcastWorldDirectoryNow(): void {
    for (const city of this.worldCities.values()) {
      if (!city.online || !city.socket) continue;
      const myRecord = this.buildSingleCitySummary(city);
      safeSend(city.socket, {
        type: 'world:directory',
        payload: {
          me: myRecord,
          cities: this.buildDirectoryFor(city.cityId),
        },
      });
    }
  }

  private buildSingleCitySummary(city: WorldCityRecord): WorldCitySummary {
    return {
      cityId: city.cityId,
      mayorName: city.mayorName,
      cityName: city.cityName,
      color: city.color,
      online: city.online,
      cityLevel: city.cityLevel,
      population: city.population,
      money: city.money,
      day: city.day,
      defense: city.defense,
      approval: city.approval,
      warsWon: city.warsWon,
      builtTiles: city.builtTiles,
      score: city.score,
      relationWithMe: { status: 'neutral', relation: 100 },
    };
  }

  private pushWorldChatMessage(msg: MultiplayerChatMessage): void {
    this.worldChat = [...this.worldChat.slice(-59), msg];
    for (const city of this.worldCities.values()) {
      if (!city.online || !city.socket) continue;
      safeSend(city.socket, { type: 'world:chat_message', payload: msg });
    }
  }

  private deliverWorldTreasuryAndReport(
    targetCityId: string,
    delta: number,
    reason: string,
    report: WorldBattleReport
  ): void {
    const target = this.worldCities.get(targetCityId);
    if (!target) return;

    if (delta !== 0) {
      target.money = Math.max(0, Math.round(target.money + delta));
    }

    if (target.online && target.socket && target.socket.readyState === WebSocket.OPEN) {
      safeSend(target.socket, {
        type: 'world:event',
        payload: {
          delta,
          reason,
          report,
        },
      });
    } else {
      target.pendingTreasuryDelta += delta;
      target.pendingReports = [...target.pendingReports.slice(-19), report];
    }
  }

  private handleDisconnect(ws: WebSocket): void {
    const session = this.sessions.get(ws);
    if (!session) return;
    this.sessions.delete(ws);

    if (session.kind === 'coop' && session.roomCode && session.playerId) {
      this.leaveCoopRoom(session.roomCode, session.playerId, ws);
    } else if (session.kind === 'world' && session.cityId) {
      const city = this.worldCities.get(session.cityId);
      if (city && city.socket === ws) {
        city.online = false;
        city.socket = null;
        city.lastSeenAt = Date.now();
        this.scheduleWorldDirectoryBroadcast();
      }
    }
  }

  private handleRawMessage(ws: WebSocket, raw: string): void {
    let msg: { type?: string; payload?: any };
    try {
      msg = JSON.parse(raw);
    } catch {
      safeSend(ws, { type: 'error', payload: { message: 'Invalid JSON payload' } });
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    const payload = msg.payload && typeof msg.payload === 'object' ? msg.payload : {};

    if (msg.type === 'ping') {
      safeSend(ws, { type: 'pong', payload: { ts: Date.now() } });
      return;
    }

    // --- GLOBAL WORLD HANDLERS ---
    if (msg.type === 'world:join') {
      this.handleWorldJoin(ws, payload);
      return;
    }
    if (msg.type === 'world:leave') {
      this.handleDisconnect(ws);
      const sess = this.sessions.get(ws);
      if (sess) {
        sess.kind = 'none';
        sess.cityId = undefined;
      } else {
        this.sessions.set(ws, { ws, kind: 'none', mayorName: 'Mayor' });
      }
      return;
    }
    if (msg.type === 'world:sync_city') {
      this.handleWorldSyncCity(ws, payload);
      return;
    }
    if (msg.type === 'world:chat') {
      this.handleWorldChat(ws, payload);
      return;
    }
    if (
      msg.type === 'world:propose_trade' ||
      msg.type === 'world:accept_trade' ||
      msg.type === 'world:decline_trade' ||
      msg.type === 'world:end_trade' ||
      msg.type === 'world:send_gift' ||
      msg.type === 'world:declare_war' ||
      msg.type === 'world:launch_raid' ||
      msg.type === 'world:negotiate_peace'
    ) {
      this.handleWorldDiplomacyOrWar(ws, msg.type, payload);
      return;
    }

    // --- CO-OP ROOM HANDLERS ---
    if (msg.type === 'room:create') {
      this.handleCreateRoom(ws, payload);
      return;
    }
    if (msg.type === 'room:join' || msg.type === 'room:reconnect') {
      this.handleJoinRoom(ws, payload);
      return;
    }
    if (msg.type === 'room:leave') {
      const sess = this.sessions.get(ws);
      if (sess?.roomCode && sess.playerId) {
        this.leaveCoopRoom(sess.roomCode, sess.playerId, ws);
        sess.kind = 'none';
        sess.roomCode = undefined;
        sess.playerId = undefined;
      }
      return;
    }

    const session = this.sessions.get(ws);
    if (!session || session.kind !== 'coop' || !session.roomCode || !session.playerId) return;
    const room = this.coopRooms.get(session.roomCode);
    if (!room) return;
    const player = room.players.get(session.playerId);
    if (!player) return;

    room.lastActivityAt = Date.now();

    switch (msg.type) {
      case 'cursor:move': {
        const x = typeof payload.x === 'number' ? Math.floor(payload.x) : null;
        const y = typeof payload.y === 'number' ? Math.floor(payload.y) : null;
        player.cursor = x !== null && y !== null ? { x, y } : null;
        this.broadcastRoomExcept(room, player.id, {
          type: 'cursor:updated',
          payload: {
            playerId: player.id,
            name: player.name,
            color: player.color,
            cursor: player.cursor,
          },
        });
        break;
      }
      case 'chat:send': {
        const text = sanitizeText(payload.text, '', 240);
        if (!text) return;
        const chatMsg: MultiplayerChatMessage = {
          id: randomId('chat'),
          playerId: player.id,
          playerName: player.name,
          playerColor: player.color,
          text,
          timestamp: Date.now(),
        };
        room.chat = [...room.chat.slice(-49), chatMsg];
        this.broadcastRoom(room, { type: 'chat:message', payload: chatMsg });
        break;
      }
      case 'action:speed': {
        const spd = payload.speed;
        if (spd === 0 || spd === 1 || spd === 2 || spd === 3) {
          room.gameSpeed = spd;
          this.restartRoomTimer(room);
          this.broadcastRoomState(room);
        }
        break;
      }
      case 'action:tile': {
        this.handleRoomTileAction(room, player, payload);
        break;
      }
      case 'action:tech': {
        this.handleRoomTech(room, player, payload);
        break;
      }
      case 'action:land': {
        this.handleRoomBuyLand(room, player, payload);
        break;
      }
      case 'action:landmark': {
        this.handleRoomLandmark(room, player, payload);
        break;
      }
      case 'action:advance_level': {
        this.handleRoomAdvanceLevel(room, player);
        break;
      }
      case 'action:dilemma': {
        this.handleRoomDilemma(room, player, payload);
        break;
      }
      case 'action:vote': {
        this.handleRoomVote(room, player, payload);
        break;
      }
      case 'action:world': {
        this.handleRoomNeighborAction(room, player, payload);
        break;
      }
    }
  }

  // ==================== GLOBAL WORLD LOGIC ====================

  private handleWorldJoin(ws: WebSocket, payload: any): void {
    this.handleDisconnect(ws);

    const tokenRaw = sanitizeText(payload.playerToken, '', 64);
    const cityId = tokenRaw ? `city_${tokenRaw.replace(/[^a-zA-Z0-9_-]/g, '')}` : randomId('city');
    const mayorName = sanitizeText(payload.mayorName, 'Başkan', 24);
    const cityName = sanitizeText(payload.cityName, 'Autherion', 28);

    let city = this.worldCities.get(cityId);
    const color = city?.color || PLAYER_COLORS[this.worldCities.size % PLAYER_COLORS.length];

    const cityLevel =
      typeof payload.cityLevel === 'number' && Number.isFinite(payload.cityLevel)
        ? Math.max(1, Math.floor(payload.cityLevel))
        : city?.cityLevel ?? 1;
    const population =
      typeof payload.population === 'number' && Number.isFinite(payload.population)
        ? Math.max(0, Math.round(payload.population))
        : city?.population ?? 20;
    const money =
      typeof payload.money === 'number' && Number.isFinite(payload.money)
        ? Math.max(0, Math.round(payload.money))
        : city?.money ?? INITIAL_MONEY;
    const day =
      typeof payload.day === 'number' && Number.isFinite(payload.day)
        ? Math.max(1, Math.floor(payload.day))
        : city?.day ?? 1;
    const defense =
      typeof payload.defense === 'number' && Number.isFinite(payload.defense)
        ? Math.max(10, Math.round(payload.defense))
        : city?.defense ?? 10;
    const approval =
      typeof payload.approval === 'number' && Number.isFinite(payload.approval)
        ? Math.max(10, Math.min(100, Math.round(payload.approval)))
        : city?.approval ?? 72;
    const builtTiles =
      typeof payload.builtTiles === 'number' && Number.isFinite(payload.builtTiles)
        ? Math.max(0, Math.floor(payload.builtTiles))
        : city?.builtTiles ?? 10;
    const warsWon = city ? Math.max(city.warsWon, Number(payload.warsWon) || 0) : Number(payload.warsWon) || 0;

    if (!city) {
      city = {
        cityId,
        mayorName,
        cityName,
        color,
        online: true,
        socket: ws,
        cityLevel,
        population,
        money,
        day,
        defense,
        approval,
        warsWon,
        builtTiles,
        score: computeCityScore({ cityLevel, population, money, defense, warsWon, builtTiles }),
        lastSeenAt: Date.now(),
        pendingTreasuryDelta: 0,
        pendingReports: [],
      };
      this.worldCities.set(cityId, city);

      this.pushWorldChatMessage({
        id: randomId('wchat'),
        playerId: 'system',
        playerName: 'Dünya Ağı · World',
        playerColor: '#38bdf8',
        text: `${mayorName} (${cityName}) küresel dünyaya katıldı! / joined the Global World!`,
        system: true,
        timestamp: Date.now(),
      });
    } else {
      city.mayorName = mayorName;
      city.cityName = cityName;
      city.online = true;
      city.socket = ws;
      city.cityLevel = cityLevel;
      city.population = population;
      city.defense = defense;
      city.approval = approval;
      city.builtTiles = builtTiles;
      city.day = day;
      city.money = Math.max(0, Math.round(money + city.pendingTreasuryDelta));
      city.score = computeCityScore({
        cityLevel: city.cityLevel,
        population: city.population,
        money: city.money,
        defense: city.defense,
        warsWon: city.warsWon,
        builtTiles: city.builtTiles,
      });
      city.lastSeenAt = Date.now();
    }

    const sess: SocketSession = {
      ws,
      kind: 'world',
      cityId,
      mayorName,
    };
    this.sessions.set(ws, sess);

    const pendingDelta = city.pendingTreasuryDelta;
    const pendingReports = [...city.pendingReports];
    city.pendingTreasuryDelta = 0;
    city.pendingReports = [];

    safeSend(ws, {
      type: 'world:joined',
      payload: {
        cityId,
        me: this.buildSingleCitySummary(city),
        cities: this.buildDirectoryFor(cityId),
        chat: this.worldChat,
        pendingTreasuryDelta: pendingDelta,
        pendingReports,
      },
    });

    this.scheduleWorldDirectoryBroadcast();
  }

  private handleWorldSyncCity(ws: WebSocket, payload: any): void {
    const sess = this.sessions.get(ws);
    if (!sess || sess.kind !== 'world' || !sess.cityId) return;
    const city = this.worldCities.get(sess.cityId);
    if (!city) return;

    if (typeof payload.cityLevel === 'number' && Number.isFinite(payload.cityLevel)) {
      city.cityLevel = Math.max(1, Math.floor(payload.cityLevel));
    }
    if (typeof payload.population === 'number' && Number.isFinite(payload.population)) {
      city.population = Math.max(0, Math.round(payload.population));
    }
    if (typeof payload.money === 'number' && Number.isFinite(payload.money)) {
      city.money = Math.max(0, Math.round(payload.money));
    }
    if (typeof payload.day === 'number' && Number.isFinite(payload.day)) {
      city.day = Math.max(1, Math.floor(payload.day));
    }
    if (typeof payload.defense === 'number' && Number.isFinite(payload.defense)) {
      city.defense = Math.max(10, Math.round(payload.defense));
    }
    if (typeof payload.approval === 'number' && Number.isFinite(payload.approval)) {
      city.approval = Math.max(10, Math.min(100, Math.round(payload.approval)));
    }
    if (typeof payload.builtTiles === 'number' && Number.isFinite(payload.builtTiles)) {
      city.builtTiles = Math.max(0, Math.floor(payload.builtTiles));
    }
    city.score = computeCityScore({
      cityLevel: city.cityLevel,
      population: city.population,
      money: city.money,
      defense: city.defense,
      warsWon: city.warsWon,
      builtTiles: city.builtTiles,
    });
    city.lastSeenAt = Date.now();
    this.scheduleWorldDirectoryBroadcast();
  }

  private handleWorldChat(ws: WebSocket, payload: any): void {
    const sess = this.sessions.get(ws);
    if (!sess || sess.kind !== 'world' || !sess.cityId) return;
    const city = this.worldCities.get(sess.cityId);
    if (!city) return;

    const text = sanitizeText(payload.text, '', 240);
    if (!text) return;
    this.pushWorldChatMessage({
      id: randomId('wchat'),
      playerId: city.cityId,
      playerName: `${city.mayorName} (${city.cityName})`,
      playerColor: city.color,
      text,
      timestamp: Date.now(),
    });
  }

  private handleWorldDiplomacyOrWar(ws: WebSocket, actionType: string, payload: any): void {
    const sess = this.sessions.get(ws);
    if (!sess || sess.kind !== 'world' || !sess.cityId) return;
    const actor = this.worldCities.get(sess.cityId);
    const targetId = typeof payload.targetCityId === 'string' ? payload.targetCityId : '';
    const target = this.worldCities.get(targetId);
    if (!actor || !target || actor.cityId === target.cityId) return;

    const rel = this.getPairRelation(actor.cityId, target.cityId);
    const now = Date.now();

    if (actionType === 'world:propose_trade') {
      if (rel.status === 'war' || rel.status === 'trade_active') return;
      rel.status = 'trade_pending';
      rel.initiatorId = actor.cityId;
      rel.relation = Math.min(100, rel.relation + 5);

      const report: WorldBattleReport = {
        id: randomId('rep'),
        type: 'trade_offer',
        fromCityId: actor.cityId,
        fromCityName: actor.cityName,
        fromMayorName: actor.mayorName,
        summaryTr: `${actor.mayorName} (${actor.cityName}) size Ticaret Anlaşması teklif etti! Dünya panelinden onaylayabilirsiniz.`,
        summaryEn: `${actor.mayorName} (${actor.cityName}) offered you a Trade Pact! Accept in Diplomacy & World.`,
        timestamp: now,
      };
      this.deliverWorldTreasuryAndReport(target.cityId, 0, 'trade_offer', report);
      this.broadcastWorldDirectoryNow();
      return;
    }

    if (actionType === 'world:accept_trade') {
      if (rel.status !== 'trade_pending' || rel.initiatorId === actor.cityId) return;
      rel.status = 'trade_active';
      rel.initiatorId = undefined;
      rel.relation = Math.min(100, Math.max(75, rel.relation + 15));

      const report: WorldBattleReport = {
        id: randomId('rep'),
        type: 'trade_accepted',
        fromCityId: actor.cityId,
        fromCityName: actor.cityName,
        fromMayorName: actor.mayorName,
        summaryTr: `🤝 ${actor.mayorName} (${actor.cityName}) ticaret teklifinizi kabul etti! Günlük +$45/gün ticaret geliri aktif.`,
        summaryEn: `🤝 ${actor.mayorName} (${actor.cityName}) accepted your Trade Pact! Daily +$45/d trade income active.`,
        timestamp: now,
      };
      this.deliverWorldTreasuryAndReport(target.cityId, 0, 'trade_accepted', report);
      this.pushWorldChatMessage({
        id: randomId('wchat'),
        playerId: 'system',
        playerName: 'Dünya Diplomasisi · World',
        playerColor: '#34d399',
        text: `🤝 ${actor.cityName} & ${target.cityName} ticaret paktı imzaladı! / signed a Trade Pact!`,
        system: true,
        timestamp: now,
      });
      this.broadcastWorldDirectoryNow();
      return;
    }

    if (actionType === 'world:decline_trade' || actionType === 'world:end_trade') {
      if (rel.status !== 'trade_pending' && rel.status !== 'trade_active') return;
      const wasActive = rel.status === 'trade_active';
      rel.status = 'neutral';
      rel.initiatorId = undefined;
      if (wasActive) {
        const report: WorldBattleReport = {
          id: randomId('rep'),
          type: 'trade_ended',
          fromCityId: actor.cityId,
          fromCityName: actor.cityName,
          fromMayorName: actor.mayorName,
          summaryTr: `${actor.mayorName} (${actor.cityName}) ile ticaret anlaşması sonlandırıldı.`,
          summaryEn: `Trade pact with ${actor.mayorName} (${actor.cityName}) ended.`,
          timestamp: now,
        };
        this.deliverWorldTreasuryAndReport(target.cityId, 0, 'trade_ended', report);
      }
      this.broadcastWorldDirectoryNow();
      return;
    }

    if (actionType === 'world:send_gift') {
      const giftCost = 250;
      if (actor.money < giftCost) {
        safeSend(ws, {
          type: 'world:error',
          payload: {
            messageTr: `Hediye konvoyu için $${giftCost} gerekir.`,
            messageEn: `Need $${giftCost} to send a gift convoy.`,
          },
        });
        return;
      }

      rel.relation = Math.min(100, rel.relation + 20);
      const senderReport: WorldBattleReport = {
        id: randomId('rep'),
        type: 'gift',
        fromCityId: target.cityId,
        fromCityName: target.cityName,
        fromMayorName: target.mayorName,
        amount: -giftCost,
        summaryTr: `🎁 ${target.cityName} şehrine $${giftCost} değerinde diplomatik hediye gönderildi.`,
        summaryEn: `🎁 Sent $${giftCost} diplomatic gift to ${target.cityName}.`,
        timestamp: now,
      };
      const targetReport: WorldBattleReport = {
        id: randomId('rep'),
        type: 'gift',
        fromCityId: actor.cityId,
        fromCityName: actor.cityName,
        fromMayorName: actor.mayorName,
        amount: giftCost,
        summaryTr: `🎁 ${actor.mayorName} (${actor.cityName}) şehrinize +$${giftCost} hediye konvoyu gönderdi!`,
        summaryEn: `🎁 ${actor.mayorName} (${actor.cityName}) sent your city a +$${giftCost} gift convoy!`,
        timestamp: now,
      };

      this.deliverWorldTreasuryAndReport(actor.cityId, -giftCost, 'world_gift_sent', senderReport);
      this.deliverWorldTreasuryAndReport(target.cityId, giftCost, 'world_gift_received', targetReport);
      this.broadcastWorldDirectoryNow();
      return;
    }

    if (actionType === 'world:declare_war') {
      if (rel.status === 'war') return;
      rel.status = 'war';
      rel.initiatorId = actor.cityId;
      rel.relation = 0;

      const report: WorldBattleReport = {
        id: randomId('rep'),
        type: 'war_declared',
        fromCityId: actor.cityId,
        fromCityName: actor.cityName,
        fromMayorName: actor.mayorName,
        summaryTr: `⚔️ ${actor.mayorName} (${actor.cityName}) size SAVAŞ İLAN ETTİ! Garnizonlarınızı hazırlayın!`,
        summaryEn: `⚔️ ${actor.mayorName} (${actor.cityName}) DECLARED WAR on your city! Ready your Garrisons!`,
        timestamp: now,
      };
      this.deliverWorldTreasuryAndReport(target.cityId, 0, 'war_declared', report);
      this.pushWorldChatMessage({
        id: randomId('wchat'),
        playerId: 'system',
        playerName: 'Dünya Savaşı · World War',
        playerColor: '#f87171',
        text: `⚔️ ${actor.cityName}, ${target.cityName} şehrine savaş ilan etti! / declared war on ${target.cityName}!`,
        system: true,
        timestamp: now,
      });
      this.broadcastWorldDirectoryNow();
      return;
    }

    if (actionType === 'world:launch_raid') {
      if (rel.status !== 'war') return;
      if (now - rel.lastRaidAt < RAID_COOLDOWN_MS) {
        const waitSec = Math.ceil((RAID_COOLDOWN_MS - (now - rel.lastRaidAt)) / 1000);
        safeSend(ws, {
          type: 'world:error',
          payload: {
            messageTr: `Bir sonraki akın için ${waitSec} saniye bekleyin.`,
            messageEn: `Wait ${waitSec}s before launching the next raid.`,
          },
        });
        return;
      }

      rel.lastRaidAt = now;
      const tacticalRoll = Math.floor(Math.random() * 15) - 5; // -5..+9
      const attackPower = actor.defense + actor.cityLevel * 8 + tacticalRoll;
      const defendPower = target.defense + target.cityLevel * 8;

      if (attackPower >= defendPower) {
        const availableTargetLoot = Math.max(0, target.money - 100);
        const loot = Math.min(
          availableTargetLoot,
          Math.round(160 + target.cityLevel * 85 + target.money * 0.14)
        );
        actor.warsWon += 1;
        actor.score = computeCityScore({
          cityLevel: actor.cityLevel,
          population: actor.population,
          money: actor.money + loot,
          defense: actor.defense,
          warsWon: actor.warsWon,
          builtTiles: actor.builtTiles,
        });

        const winReport: WorldBattleReport = {
          id: randomId('rep'),
          type: 'raid_win',
          fromCityId: target.cityId,
          fromCityName: target.cityName,
          fromMayorName: target.mayorName,
          amount: loot,
          summaryTr: `🏆 ${target.cityName} akını başarılı! +$${loot.toLocaleString()} savaş ganimeti ele geçirildi.`,
          summaryEn: `🏆 Victory raiding ${target.cityName}! Seized +$${loot.toLocaleString()} war spoils.`,
          timestamp: now,
        };
        const lossReport: WorldBattleReport = {
          id: randomId('rep'),
          type: 'raid_loss',
          fromCityId: actor.cityId,
          fromCityName: actor.cityName,
          fromMayorName: actor.mayorName,
          amount: -loot,
          summaryTr: `💥 ${actor.mayorName} (${actor.cityName}) şehrinize akın düzenledi! Hazineden $${loot.toLocaleString()} kaybedildi.`,
          summaryEn: `💥 ${actor.mayorName} (${actor.cityName}) raided your city! Lost $${loot.toLocaleString()} from treasury.`,
          timestamp: now,
        };

        this.deliverWorldTreasuryAndReport(actor.cityId, loot, 'pvp_raid_victory', winReport);
        this.deliverWorldTreasuryAndReport(target.cityId, -loot, 'pvp_raid_defeat', lossReport);
        this.pushWorldChatMessage({
          id: randomId('wchat'),
          playerId: 'system',
          playerName: 'Savaş Raporu · Battle',
          playerColor: '#fbbf24',
          text: `🏆 ${actor.cityName}, ${target.cityName} baskınından $${loot.toLocaleString()} ganimet kazandı!`,
          system: true,
          timestamp: now,
        });
      } else {
        const availableAttackerLoss = Math.max(0, actor.money - 50);
        const repelLoss = Math.min(
          availableAttackerLoss,
          Math.round(110 + actor.cityLevel * 60)
        );
        target.warsWon += 1;
        target.score = computeCityScore({
          cityLevel: target.cityLevel,
          population: target.population,
          money: target.money + repelLoss,
          defense: target.defense,
          warsWon: target.warsWon,
          builtTiles: target.builtTiles,
        });

        const attackerLossReport: WorldBattleReport = {
          id: randomId('rep'),
          type: 'raid_loss',
          fromCityId: target.cityId,
          fromCityName: target.cityName,
          fromMayorName: target.mayorName,
          amount: -repelLoss,
          summaryTr: `💥 ${target.cityName} savunması akını püskürttü (${attackPower} vs ${defendPower})! $${repelLoss.toLocaleString()} kaybedildi.`,
          summaryEn: `💥 ${target.cityName} repelled your raid (${attackPower} vs ${defendPower})! Lost $${repelLoss.toLocaleString()}.`,
          timestamp: now,
        };
        const defenderWinReport: WorldBattleReport = {
          id: randomId('rep'),
          type: 'raid_win',
          fromCityId: actor.cityId,
          fromCityName: actor.cityName,
          fromMayorName: actor.mayorName,
          amount: repelLoss,
          summaryTr: `🛡️ ${actor.cityName} akını garnizonlarınızca püskürtüldü! +$${repelLoss.toLocaleString()} ikmal ele geçirildi.`,
          summaryEn: `🛡️ Your garrisons repelled ${actor.cityName}'s raid! Captured +$${repelLoss.toLocaleString()} supplies.`,
          timestamp: now,
        };

        this.deliverWorldTreasuryAndReport(actor.cityId, -repelLoss, 'pvp_raid_repelled_loss', attackerLossReport);
        this.deliverWorldTreasuryAndReport(target.cityId, repelLoss, 'pvp_raid_repelled_gain', defenderWinReport);
        this.pushWorldChatMessage({
          id: randomId('wchat'),
          playerId: 'system',
          playerName: 'Savunma Zaferi · Defense',
          playerColor: '#38bdf8',
          text: `🛡️ ${target.cityName}, ${actor.cityName} taarruzunu püskürttü! / repelled ${actor.cityName}'s raid!`,
          system: true,
          timestamp: now,
        });
      }

      this.broadcastWorldDirectoryNow();
      return;
    }

    if (actionType === 'world:negotiate_peace') {
      if (rel.status !== 'war') return;
      const peaceCost = Math.max(150, 200 * actor.cityLevel);
      if (actor.money < peaceCost) {
        safeSend(ws, {
          type: 'world:error',
          payload: {
            messageTr: `Barış antlaşması için $${peaceCost.toLocaleString()} gerekir.`,
            messageEn: `Need $${peaceCost.toLocaleString()} to sign peace treaty.`,
          },
        });
        return;
      }

      rel.status = 'neutral';
      rel.initiatorId = undefined;
      rel.relation = 45;

      const senderReport: WorldBattleReport = {
        id: randomId('rep'),
        type: 'peace_signed',
        fromCityId: target.cityId,
        fromCityName: target.cityName,
        fromMayorName: target.mayorName,
        amount: -peaceCost,
        summaryTr: `🕊️ ${target.cityName} ile $${peaceCost.toLocaleString()} karşılığında barış imzalandı.`,
        summaryEn: `🕊️ Signed peace treaty with ${target.cityName} for $${peaceCost.toLocaleString()}.`,
        timestamp: now,
      };
      const targetReport: WorldBattleReport = {
        id: randomId('rep'),
        type: 'peace_signed',
        fromCityId: actor.cityId,
        fromCityName: actor.cityName,
        fromMayorName: actor.mayorName,
        summaryTr: `🕊️ ${actor.mayorName} (${actor.cityName}) barış antlaşmasını imzaladı. Savaş sona erdi.`,
        summaryEn: `🕊️ ${actor.mayorName} (${actor.cityName}) signed a peace treaty. The war has ended.`,
        timestamp: now,
      };

      this.deliverWorldTreasuryAndReport(actor.cityId, -peaceCost, 'pvp_peace_treaty', senderReport);
      this.deliverWorldTreasuryAndReport(target.cityId, 0, 'pvp_peace_signed', targetReport);
      this.pushWorldChatMessage({
        id: randomId('wchat'),
        playerId: 'system',
        playerName: 'Dünya Barışı · Peace',
        playerColor: '#a78bfa',
        text: `🕊️ ${actor.cityName} & ${target.cityName} barış antlaşması imzaladı!`,
        system: true,
        timestamp: now,
      });
      this.broadcastWorldDirectoryNow();
    }
  }

  // ==================== CO-OP ROOM LOGIC ====================

  private handleCreateRoom(ws: WebSocket, payload: any): void {
    this.handleDisconnect(ws);

    const mayorName = sanitizeText(payload.mayorName, 'Başkan', 24);
    const roomName = sanitizeText(payload.roomName, `${mayorName}'s Autherion`, 32);
    const visibility: MultiplayerVisibility =
      payload.visibility === 'private' ? 'private' : 'public';
    const roomCode = generateRoomCode(new Set(this.coopRooms.keys()));
    const playerId = randomId('p');
    const color = PLAYER_COLORS[0];

    const lv1 = getLevelObjectives(1, 'tr');
    const initialGrid = createInitialGrid(1);
    const initialStats: CityStats = {
      money: INITIAL_MONEY,
      population: 20,
      day: 1,
      weather: WeatherType.Sunny,
    };

    const player: MultiplayerPlayer = {
      id: playerId,
      name: mayorName,
      color,
      isHost: true,
      connected: true,
      cursor: null,
      contributions: 0,
    };

    const room: CoopRoom = {
      roomCode,
      name: roomName,
      visibility,
      maxPlayers: 8,
      gameSpeed: 1,
      grid: initialGrid,
      stats: initialStats,
      history: [{ day: 1, money: INITIAL_MONEY, population: 20 }],
      cityLevel: 1,
      researchedTechs: [],
      purchasedAcres: 0,
      extraLandTiles: [],
      landmarks: [],
      daysUntilElection: ELECTION_TERM_DAYS,
      isElectionDay: false,
      activePolicy: null,
      lastElectionResult: null,
      neighbors: createInitialNeighbors(1, 'tr'),
      militiaBonus: 0,
      dilemmaApprovalMod: 0,
      warsWon: 0,
      activeDilemma: null,
      lastDilemmaId: null,
      nextDilemmaDay: INITIAL_DILEMMA_DELAY_DAYS,
      levelCompletedReady: false,
      newsFeed: [
        {
          id: randomId('news'),
          text: `${mayorName} ortak şehri kurdu (${lv1.eraName})! / founded the co-op city!`,
          type: 'positive',
        },
      ],
      players: new Map([[playerId, player]]),
      sockets: new Map([[playerId, ws]]),
      chat: [
        {
          id: randomId('chat'),
          playerId: 'system',
          playerName: 'AUTHERION',
          playerColor: '#38bdf8',
          text: `${mayorName} odayı oluşturdu (${roomCode}).`,
          system: true,
          timestamp: Date.now(),
        },
      ],
      lastActivityAt: Date.now(),
      timer: null,
    };

    this.coopRooms.set(roomCode, room);
    this.sessions.set(ws, {
      ws,
      kind: 'coop',
      roomCode,
      playerId,
      mayorName,
    });

    this.restartRoomTimer(room);

    safeSend(ws, {
      type: 'room:joined',
      payload: {
        playerId,
        snapshot: this.serializeRoom(room),
      },
    });
  }

  private handleJoinRoom(ws: WebSocket, payload: any): void {
    this.handleDisconnect(ws);

    const roomCode = sanitizeText(payload.roomCode, '', 12).toUpperCase();
    const room = this.coopRooms.get(roomCode);
    if (!room) {
      safeSend(ws, {
        type: 'room:error',
        payload: {
          messageTr: `"${roomCode}" kodlu şehir odası bulunamadı.`,
          messageEn: `City room "${roomCode}" not found.`,
        },
      });
      return;
    }

    const mayorName = sanitizeText(payload.mayorName, 'Başkan', 24);
    const requestedPlayerId =
      typeof payload.playerId === 'string' && room.players.has(payload.playerId)
        ? payload.playerId
        : null;

    let player: MultiplayerPlayer;
    if (requestedPlayerId) {
      player = room.players.get(requestedPlayerId)!;
      player.connected = true;
      player.name = mayorName || player.name;
      room.sockets.set(player.id, ws);
    } else {
      const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
      if (connectedCount >= room.maxPlayers) {
        safeSend(ws, {
          type: 'room:error',
          payload: {
            messageTr: 'Bu şehir odası maksimum kapasiteye ulaştı.',
            messageEn: 'This city room is full.',
          },
        });
        return;
      }
      const playerId = randomId('p');
      const color = PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
      player = {
        id: playerId,
        name: mayorName,
        color,
        isHost: connectedCount === 0,
        connected: true,
        cursor: null,
        contributions: 0,
      };
      room.players.set(playerId, player);
      room.sockets.set(playerId, ws);
    }

    room.lastActivityAt = Date.now();
    this.sessions.set(ws, {
      ws,
      kind: 'coop',
      roomCode,
      playerId: player.id,
      mayorName: player.name,
    });

    const joinChat: MultiplayerChatMessage = {
      id: randomId('chat'),
      playerId: 'system',
      playerName: 'AUTHERION',
      playerColor: player.color,
      text: `${player.name} şehre katıldı / joined the city.`,
      system: true,
      timestamp: Date.now(),
    };
    room.chat = [...room.chat.slice(-49), joinChat];

    safeSend(ws, {
      type: 'room:joined',
      payload: {
        playerId: player.id,
        snapshot: this.serializeRoom(room),
      },
    });

    this.broadcastRoomExcept(room, player.id, { type: 'chat:message', payload: joinChat });
    this.broadcastRoomExcept(room, player.id, {
      type: 'room:state',
      payload: this.serializeRoom(room),
    });
  }

  private leaveCoopRoom(roomCode: string, playerId: string, ws: WebSocket): void {
    const room = this.coopRooms.get(roomCode);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player) return;

    if (room.sockets.get(playerId) === ws) {
      room.sockets.delete(playerId);
    }
    player.connected = false;
    player.cursor = null;
    room.lastActivityAt = Date.now();

    if (player.isHost) {
      const nextHost = Array.from(room.players.values()).find((p) => p.connected);
      if (nextHost) {
        player.isHost = false;
        nextHost.isHost = true;
      }
    }

    const leaveChat: MultiplayerChatMessage = {
      id: randomId('chat'),
      playerId: 'system',
      playerName: 'AUTHERION',
      playerColor: player.color,
      text: `${player.name} ayrıldı / left the room.`,
      system: true,
      timestamp: Date.now(),
    };
    room.chat = [...room.chat.slice(-49), leaveChat];

    this.broadcastRoom(room, { type: 'chat:message', payload: leaveChat });
    this.broadcastRoom(room, { type: 'cursor:updated', payload: { playerId, cursor: null } });
    this.broadcastRoomState(room);
  }

  private restartRoomTimer(room: CoopRoom): void {
    if (room.timer) {
      clearInterval(room.timer);
      room.timer = null;
    }
    if (room.gameSpeed === 0) return;
    const delay =
      room.gameSpeed === 3
        ? Math.round(TICK_RATE_MS / 4.5)
        : room.gameSpeed === 2
          ? Math.round(TICK_RATE_MS / 2)
          : TICK_RATE_MS;
    room.timer = setInterval(() => {
      this.advanceRoomTick(room);
    }, delay);
  }

  private advanceRoomTick(room: CoopRoom): void {
    const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
    if (!anyConnected) return;

    const nextDay = room.stats.day + 1;
    let nextWeather = room.stats.weather;

    const weatherChangeProb =
      room.cityLevel >= 3 ? 0.1 : room.cityLevel === 2 ? 0.075 : 0.05;
    if (Math.random() < weatherChangeProb) {
      const adverseWeight = getLevelModifiers(room.cityLevel).adverseWeatherWeight;
      const isAdverse = Math.random() < adverseWeight;
      if (isAdverse) {
        const adversePool = [WeatherType.Rainy, WeatherType.Snowy, WeatherType.Stormy];
        const candidates = adversePool.filter((w) => w !== nextWeather);
        nextWeather = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        nextWeather = WeatherType.Sunny;
      }
    }

    const { netDailyIncome, dailyPopGrowth, buildingCounts } = computeDailyEconomy(
      room.grid,
      room.cityLevel,
      nextWeather,
      room.neighbors,
      room.activePolicy,
      room.researchedTechs,
      room.extraLandTiles,
      room.landmarks,
      1,
      0
    );

    if (room.activePolicy && room.activePolicy.taxPenaltyDays > 0) {
      room.activePolicy = {
        ...room.activePolicy,
        taxPenaltyDays: Math.max(0, room.activePolicy.taxPenaltyDays - 1),
      };
    }

    room.stats.money = Math.max(0, room.stats.money + netDailyIncome);

    // Neighbor raids & trade relations
    const currentDefense = computeCityDefense(
      room.grid,
      room.cityLevel,
      room.activePolicy,
      room.militiaBonus,
      room.researchedTechs,
      room.extraLandTiles,
      room.landmarks
    );
    const unlocks = getUnlockStatus(room.cityLevel, room.stats.population, nextDay);

    room.neighbors = room.neighbors.map((n) => {
      if (unlocks.worldTrade && n.tradeActive && !n.atWar && nextDay % 5 === 0) {
        return { ...n, relation: Math.min(100, n.relation + 1) };
      }
      if ((unlocks.worldWar || n.atWar) && (n.atWar || n.relation < 22)) {
        const nextCooldown = n.raidCooldown - 1;
        if (nextCooldown <= 0) {
          const resetCooldown = Math.max(5, 11 - room.cityLevel);
          if (currentDefense >= n.militaryPower * 0.9) {
            const repelledBonus = 120 * room.cityLevel;
            room.stats.money += repelledBonus;
            room.newsFeed = [
              ...room.newsFeed.slice(-19),
              {
                id: randomId('news'),
                text: `🛡️ ${n.name} akını püskürtüldü! +$${repelledBonus}`,
                type: 'positive',
              },
            ];
          } else {
            const loot = Math.min(room.stats.money, 110 * room.cityLevel);
            room.stats.money = Math.max(0, room.stats.money - loot);
            room.newsFeed = [
              ...room.newsFeed.slice(-19),
              {
                id: randomId('news'),
                text: `⚔️ ${n.name} adaya akın düzenledi! -$${loot}`,
                type: 'negative',
              },
            ];
          }
          return { ...n, raidCooldown: resetCooldown };
        }
        return { ...n, raidCooldown: nextCooldown };
      }
      return n;
    });

    // Population
    const resCount = buildingCounts[BuildingType.Residential] || 0;
    const houseCap = getEffectiveHouseCapacity(
      room.cityLevel,
      room.researchedTechs,
      room.landmarks
    );
    const maxPop = resCount * houseCap;
    let newPop = room.stats.population + dailyPopGrowth;
    if (newPop > maxPop) newPop = maxPop;
    if (resCount === 0 && room.stats.population > 0) {
      newPop = Math.max(0, room.stats.population - 5);
    }

    room.stats = {
      money: room.stats.money,
      population: newPop,
      day: nextDay,
      weather: nextWeather,
    };
    room.history = [
      ...room.history.slice(-29),
      { day: nextDay, money: room.stats.money, population: newPop },
    ];

    const objectives = getLevelObjectives(room.cityLevel, 'tr');
    if (
      !room.levelCompletedReady &&
      countBuiltTiles(room.grid, room.extraLandTiles) >= objectives.targetTiles &&
      newPop >= objectives.targetPopulation
    ) {
      room.levelCompletedReady = true;
    }

    if (unlocks.elections && !room.isElectionDay) {
      if (room.daysUntilElection <= 1) {
        room.daysUntilElection = 0;
        room.isElectionDay = true;
      } else {
        room.daysUntilElection -= 1;
      }
    }

    if (unlocks.worldTrade && !room.isElectionDay && !room.activeDilemma && nextDay >= room.nextDilemmaDay) {
      const pool = getCityDilemmas('tr');
      const filtered = pool.filter((d) => d.id !== room.lastDilemmaId);
      const picked = (filtered.length > 0 ? filtered : pool)[0];
      if (picked) {
        room.lastDilemmaId = picked.id;
        room.nextDilemmaDay =
          nextDay + DILEMMA_MIN_INTERVAL_DAYS + Math.floor(Math.random() * DILEMMA_JITTER_DAYS);
        room.activeDilemma = picked;
      }
    }

    this.broadcastRoomState(room);
  }

  private handleRoomTileAction(room: CoopRoom, player: MultiplayerPlayer, payload: any): void {
    const x = typeof payload.x === 'number' ? Math.floor(payload.x) : -999;
    const y = typeof payload.y === 'number' ? Math.floor(payload.y) : -999;
    const tool = payload.tool as BuildingType;
    if (!Object.values(BuildingType).includes(tool)) return;

    const isMain = x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
    const extraIdx = isMain
      ? -1
      : room.extraLandTiles.findIndex((t) => t.x === x && t.y === y);
    if (!isMain && extraIdx === -1) return;

    const tile = isMain ? room.grid[y][x] : room.extraLandTiles[extraIdx];
    const mods = getLevelModifiers(room.cityLevel);
    const unlocks = getUnlockStatus(room.cityLevel, room.stats.population, room.stats.day);

    if (tool === BuildingType.Industrial && !unlocks.industrial) return;
    if (tool === BuildingType.Defense && !unlocks.defense) return;

    if (tool === BuildingType.None) {
      if (tile.blocked) {
        if (room.stats.money < mods.clearRockCost) return;
        room.stats.money -= mods.clearRockCost;
        tile.blocked = false;
        tile.buildingType = BuildingType.None;
      } else if (tile.buildingType !== BuildingType.None) {
        const demolishCost = Math.round(5 * mods.costMultiplier);
        if (room.stats.money < demolishCost) return;
        room.stats.money -= demolishCost;
        tile.buildingType = BuildingType.None;
      } else {
        return;
      }
    } else {
      if (tile.blocked || tile.buildingType !== BuildingType.None) return;
      let cost = getScaledBuildingCost(tool, room.cityLevel);
      if (room.researchedTechs.includes('civic_masonry')) cost = Math.round(cost * 0.9);
      if (tool === BuildingType.Park && room.activePolicy?.factionId === 'green') {
        cost = Math.round(cost * 0.75);
      }
      if (room.stats.money < cost) return;
      room.stats.money -= cost;
      tile.buildingType = tool;
    }

    player.contributions += 1;
    const objectives = getLevelObjectives(room.cityLevel, 'tr');
    if (
      !room.levelCompletedReady &&
      countBuiltTiles(room.grid, room.extraLandTiles) >= objectives.targetTiles &&
      room.stats.population >= objectives.targetPopulation
    ) {
      room.levelCompletedReady = true;
    }

    this.broadcastRoomState(room);
  }

  private handleRoomTech(room: CoopRoom, player: MultiplayerPlayer, payload: any): void {
    const techId = payload.techId as AgeTechId;
    const tech = getAgeTechnologies('tr').find((t) => t.id === techId);
    if (!tech) return;
    if (room.cityLevel < tech.requiredLevel) return;
    if (room.researchedTechs.includes(techId)) return;
    if (room.stats.money < tech.cost) return;

    room.stats.money -= tech.cost;
    room.researchedTechs = [...room.researchedTechs, techId];
    player.contributions += 1;
    room.newsFeed = [
      ...room.newsFeed.slice(-19),
      {
        id: randomId('news'),
        text: `🏛️ ${player.name}: ${tech.name} araştırıldı!`,
        type: 'positive',
      },
    ];
    this.broadcastRoomState(room);
  }

  private handleRoomBuyLand(room: CoopRoom, player: MultiplayerPlayer, payload: any): void {
    const acres = typeof payload.acres === 'number' ? Math.floor(payload.acres) : 0;
    if (room.cityLevel < NEW_LAND_MIN_LEVEL || room.stats.population < NEW_LAND_MIN_POPULATION) {
      return;
    }
    if (
      acres < MIN_PURCHASABLE_ACRES ||
      acres % ACRES_PER_HOUSE_AREA !== 0 ||
      room.purchasedAcres + acres > MAX_PURCHASABLE_ACRES
    ) {
      return;
    }
    const plots = acres / ACRES_PER_HOUSE_AREA;
    const cost = plots * COST_PER_10_ACRES;
    if (room.stats.money < cost) return;

    room.stats.money -= cost;
    const startIdx = room.extraLandTiles.length;
    const added = NEW_LAND_PLOT_COORDS.slice(startIdx, startIdx + plots).map(({ x, y }) => ({
      x,
      y,
      buildingType: BuildingType.None,
      blocked: false,
    }));
    room.extraLandTiles = [...room.extraLandTiles, ...added];
    room.purchasedAcres += added.length * ACRES_PER_HOUSE_AREA;
    player.contributions += 1;
    room.newsFeed = [
      ...room.newsFeed.slice(-19),
      {
        id: randomId('news'),
        text: `🗺️ ${player.name} +${acres} dönüm yeni arazi satın aldı!`,
        type: 'positive',
      },
    ];
    this.broadcastRoomState(room);
  }

  private handleRoomLandmark(room: CoopRoom, player: MultiplayerPlayer, payload: any): void {
    const landmarkId = payload.landmarkId as LandmarkId;
    const landmark = getLandmarkCatalog('tr').find((l) => l.id === landmarkId);
    if (!landmark) return;
    if (room.stats.population < landmark.requiredPopulation) return;
    if (room.landmarks.includes(landmarkId)) return;
    if (room.stats.money < landmark.cost) return;

    room.stats.money -= landmark.cost;
    room.landmarks = [...room.landmarks, landmarkId];
    player.contributions += 1;
    room.newsFeed = [
      ...room.newsFeed.slice(-19),
      {
        id: randomId('news'),
        text: `🏛️ ${player.name} ${landmark.name} anıtını inşa etti!`,
        type: 'positive',
      },
    ];
    this.broadcastRoomState(room);
  }

  private handleRoomAdvanceLevel(room: CoopRoom, player: MultiplayerPlayer): void {
    const nextLevel = room.cityLevel + 1;
    const coinsReward = 1000 + room.cityLevel * 500;
    room.stats.money += coinsReward;
    room.cityLevel = nextLevel;
    room.levelCompletedReady = false;
    player.contributions += 1;

    const bonuses = getAgeBonuses(nextLevel, 'tr');
    room.newsFeed = [
      ...room.newsFeed.slice(-19),
      {
        id: randomId('news'),
        text: `🚀 ${player.name} ile Çağ Atlandı! Seviye ${nextLevel}: ${bonuses.visualUpgradeSummary}`,
        type: 'positive',
      },
    ];
    this.broadcastRoomState(room);
  }

  private handleRoomDilemma(room: CoopRoom, player: MultiplayerPlayer, payload: any): void {
    if (!room.activeDilemma) return;
    const choiceIndex = typeof payload.choiceIndex === 'number' ? payload.choiceIndex : 0;
    const choice: CityEventChoice | undefined = room.activeDilemma.choices[choiceIndex];
    if (!choice) return;

    if (choice.coinsDelta && choice.coinsDelta > 0) {
      room.stats.money += choice.coinsDelta;
    } else if (choice.coinsDelta && choice.coinsDelta < 0) {
      room.stats.money = Math.max(0, room.stats.money + choice.coinsDelta);
    }
    if (choice.approvalDelta) {
      room.dilemmaApprovalMod = Math.max(
        -35,
        Math.min(35, room.dilemmaApprovalMod + choice.approvalDelta)
      );
    }
    if (choice.defenseDelta) {
      room.militiaBonus = Math.max(0, room.militiaBonus + choice.defenseDelta);
    }
    if (choice.relationDelta) {
      room.neighbors = room.neighbors.map((n) => ({
        ...n,
        relation: Math.max(0, Math.min(100, n.relation + choice.relationDelta!)),
      }));
    }
    if (choice.popDelta) {
      room.stats.population = Math.max(0, room.stats.population + choice.popDelta);
    }

    room.activeDilemma = null;
    player.contributions += 1;
    room.newsFeed = [
      ...room.newsFeed.slice(-19),
      {
        id: randomId('news'),
        text: `⚖️ ${player.name}: ${choice.outcomeText}`,
        type: (choice.approvalDelta ?? 0) < 0 ? 'neutral' : 'positive',
      },
    ];
    this.broadcastRoomState(room);
  }

  private handleRoomVote(room: CoopRoom, player: MultiplayerPlayer, payload: any): void {
    if (!room.isElectionDay) return;
    const endorsedId = (payload.endorsedId as ElectionFactionId) || 'green';
    const campaignBoost = Boolean(payload.campaignBoost);
    const campaignCost = 150;
    if (campaignBoost && room.stats.money >= campaignCost) {
      room.stats.money -= campaignCost;
    }

    const candidates = getElectionCandidates('tr');
    const winner = candidates.find((c) => c.id === endorsedId) ?? candidates[0];
    const approval = computeCitizenApproval(
      room.grid,
      room.stats.weather,
      room.neighbors,
      room.activePolicy,
      room.dilemmaApprovalMod,
      room.researchedTechs,
      room.extraLandTiles,
      room.landmarks
    );
    const protestPenalty = approval < 35;

    room.activePolicy = {
      factionId: winner.id,
      party: winner.party,
      bonusSummary: winner.bonusSummary,
      taxPenaltyDays: protestPenalty ? 5 : 0,
    };
    room.lastElectionResult = {
      winnerId: winner.id,
      winnerName: winner.name,
      winnerParty: winner.party,
      votes: {
        green: winner.id === 'green' ? 52 : 24,
        commerce: winner.id === 'commerce' ? 52 : 24,
        industry: winner.id === 'industry' ? 52 : 24,
      },
      protestPenalty,
    };
    room.daysUntilElection = ELECTION_TERM_DAYS;
    room.isElectionDay = false;
    player.contributions += 1;
    this.broadcastRoomState(room);
  }

  private handleRoomNeighborAction(
    room: CoopRoom,
    player: MultiplayerPlayer,
    payload: any
  ): void {
    const action = payload.action as string;
    const neighborId = typeof payload.neighborId === 'string' ? payload.neighborId : '';

    if (action === 'militia') {
      if (room.stats.money < 200) return;
      room.stats.money -= 200;
      room.militiaBonus += 10;
      player.contributions += 1;
      this.broadcastRoomState(room);
      return;
    }

    const target = room.neighbors.find((n) => n.id === neighborId);
    if (!target) return;

    if (action === 'trade') {
      if (target.atWar || (!target.tradeActive && target.relation < 35)) return;
      room.neighbors = room.neighbors.map((n) =>
        n.id === neighborId
          ? {
              ...n,
              tradeActive: !n.tradeActive,
              relation: !n.tradeActive ? Math.min(100, n.relation + 6) : n.relation,
            }
          : n
      );
      player.contributions += 1;
      this.broadcastRoomState(room);
      return;
    }

    if (action === 'gift') {
      if (room.stats.money < 250) return;
      room.stats.money -= 250;
      room.neighbors = room.neighbors.map((n) =>
        n.id === neighborId ? { ...n, relation: Math.min(100, n.relation + 18) } : n
      );
      player.contributions += 1;
      this.broadcastRoomState(room);
      return;
    }

    if (action === 'war') {
      room.neighbors = room.neighbors.map((n) =>
        n.id === neighborId
          ? { ...n, atWar: true, tradeActive: false, relation: 0, raidCooldown: 4 }
          : n
      );
      player.contributions += 1;
      this.broadcastRoomState(room);
      return;
    }

    if (action === 'raid') {
      if (!target.atWar) return;
      const cityDefense = computeCityDefense(
        room.grid,
        room.cityLevel,
        room.activePolicy,
        room.militiaBonus,
        room.researchedTechs,
        room.extraLandTiles,
        room.landmarks
      );
      const roll = Math.floor(Math.random() * 14) - 5;
      if (cityDefense + roll >= target.militaryPower) {
        const loot = Math.min(
          target.treasury,
          Math.round(350 * room.cityLevel + target.treasury * 0.4)
        );
        room.stats.money += loot;
        room.warsWon += 1;
        room.militiaBonus = Math.max(0, room.militiaBonus - 5);
        room.neighbors = room.neighbors.map((n) =>
          n.id === neighborId
            ? {
                ...n,
                treasury: Math.max(200, n.treasury - loot),
                militaryPower: Math.max(12, Math.round(n.militaryPower * 0.78)),
              }
            : n
        );
      } else {
        const loss = Math.min(room.stats.money, 180 * room.cityLevel);
        room.stats.money = Math.max(0, room.stats.money - loss);
        room.militiaBonus = Math.max(0, room.militiaBonus - 5);
      }
      player.contributions += 1;
      this.broadcastRoomState(room);
      return;
    }

    if (action === 'peace') {
      const peaceCost = 300 * room.cityLevel;
      if (room.stats.money < peaceCost) return;
      room.stats.money -= peaceCost;
      room.neighbors = room.neighbors.map((n) =>
        n.id === neighborId ? { ...n, atWar: false, relation: 40, raidCooldown: 8 } : n
      );
      player.contributions += 1;
      this.broadcastRoomState(room);
    }
  }

  private serializeRoom(room: CoopRoom): MultiplayerRoomSnapshot {
    return {
      roomCode: room.roomCode,
      name: room.name,
      visibility: room.visibility,
      maxPlayers: room.maxPlayers,
      gameSpeed: room.gameSpeed,
      grid: room.grid,
      stats: room.stats,
      history: room.history,
      cityLevel: room.cityLevel,
      researchedTechs: room.researchedTechs,
      purchasedAcres: room.purchasedAcres,
      extraLandTiles: room.extraLandTiles,
      landmarks: room.landmarks,
      daysUntilElection: room.daysUntilElection,
      isElectionDay: room.isElectionDay,
      activePolicy: room.activePolicy,
      lastElectionResult: room.lastElectionResult,
      neighbors: room.neighbors,
      militiaBonus: room.militiaBonus,
      dilemmaApprovalMod: room.dilemmaApprovalMod,
      warsWon: room.warsWon,
      activeDilemma: room.activeDilemma,
      levelCompletedReady: room.levelCompletedReady,
      newsFeed: room.newsFeed,
      players: Array.from(room.players.values()),
      chat: room.chat,
    };
  }

  private broadcastRoom(room: CoopRoom, message: unknown): void {
    for (const sock of room.sockets.values()) {
      safeSend(sock, message);
    }
  }

  private broadcastRoomExcept(room: CoopRoom, excludePlayerId: string, message: unknown): void {
    for (const [pid, sock] of room.sockets.entries()) {
      if (pid === excludePlayerId) continue;
      safeSend(sock, message);
    }
  }

  private broadcastRoomState(room: CoopRoom): void {
    this.broadcastRoom(room, { type: 'room:state', payload: this.serializeRoom(room) });
  }
}

export function setupMultiplayerServer(httpServer: http.Server): MultiplayerServerManager {
  return new MultiplayerServerManager(httpServer);
}
