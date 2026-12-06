/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
export enum BuildingType {
  None = 'None',
  Road = 'Road',
  Residential = 'Residential',
  Commercial = 'Commercial',
  Industrial = 'Industrial',
  Park = 'Park',
  Defense = 'Defense',
}

export enum WeatherType {
  Sunny = 'Sunny',
  Rainy = 'Rainy',
  Snowy = 'Snowy',
  Stormy = 'Stormy',
}

export interface BuildingConfig {
  type: BuildingType;
  cost: number;
  name: string;
  description: string;
  color: string; // Main color for 3D material
  popGen: number; // Population generation per tick
  incomeGen: number; // Money generation per tick
  defenseGen?: number; // Military defense contribution
}

export interface TileData {
  x: number;
  y: number;
  buildingType: BuildingType;
  variant?: number;
  blocked?: boolean; // Rocky obstacle on higher levels that must be cleared
}

export type Grid = TileData[][];

export type AgeTechId =
  | 'civic_masonry'
  | 'guild_charter'
  | 'granary_expansion'
  | 'iron_fortifications'
  | 'steam_automation'
  | 'imperial_monument';

export interface AgeTechConfig {
  id: AgeTechId;
  name: string;
  requiredLevel: number;
  cost: number;
  effectSummary: string;
  description: string;
}

export type LandmarkId =
  | 'grand_conservatory'
  | 'triumphal_arch'
  | 'royal_observatory'
  | 'imperial_amphitheater';

export interface LandmarkConfig {
  id: LandmarkId;
  name: string;
  requiredPopulation: number;
  cost: number;
  effectSummary: string;
  description: string;
}

export interface CityStats {
  money: number;
  population: number;
  day: number;
  weather: WeatherType;
}

export interface AIGoal {
  description: string;
  targetType: 'population' | 'money' | 'building_count';
  targetValue: number;
  buildingType?: BuildingType; // If target is building_count
  reward: number;
  completed: boolean;
}

export interface NewsItem {
  id: string;
  text: string;
  type: 'positive' | 'negative' | 'neutral';
}

export interface HistoryRecord {
  day: number;
  money: number;
  population: number;
}

export type ElectionFactionId = 'green' | 'commerce' | 'industry';

export interface ElectionCandidate {
  id: ElectionFactionId;
  name: string;
  party: string;
  platform: string;
  bonusSummary: string;
}

export interface ActivePolicy {
  factionId: ElectionFactionId;
  party: string;
  bonusSummary: string;
  taxPenaltyDays: number;
}

export interface ElectionResult {
  winnerId: ElectionFactionId;
  winnerName: string;
  winnerParty: string;
  votes: Record<ElectionFactionId, number>;
  protestPenalty: boolean;
}

export type NeighborSpecialty =
  | 'Ticaret'
  | 'Askerî'
  | 'Tarım'
  | 'Sanayi'
  | 'Commerce'
  | 'Military'
  | 'Agriculture'
  | 'Industry';

export interface NeighborCity {
  id: string;
  name: string;
  leader: string;
  specialty: NeighborSpecialty;
  description: string;
  relation: number; // 0-100
  militaryPower: number;
  treasury: number;
  tradeActive: boolean;
  tradeDailyCoins: number;
  tradeDailyPop: number;
  atWar: boolean;
  raidCooldown: number;
}

export interface LevelModifiers {
  level: number;
  costMultiplier: number;
  upkeepPerBuilding: number;
  obstacleCount: number;
  adverseWeatherWeight: number;
  neighborPowerScale: number;
  clearRockCost: number;
}

export interface CityEventChoice {
  label: string;
  effectHint: string;
  coinsDelta?: number;
  popDelta?: number;
  approvalDelta?: number;
  defenseDelta?: number;
  relationDelta?: number;
  outcomeText: string;
}

export interface CityEventDilemma {
  id: string;
  title: string;
  description: string;
  choices: CityEventChoice[];
}

export interface LevelObjectives {
  level: number;
  eraName: string;
  purpose: string;
  targetTiles: number;
  targetPopulation: number;
  instructions: string[];
  unlockedFeatures: string[];
  nextUnlockSummary: string;
}

export interface UnlockStatus {
  industrial: boolean;
  elections: boolean;
  worldTrade: boolean;
  defense: boolean;
  worldWar: boolean;
}

export type NotificationEnvironment =
  | 'elections'
  | 'war'
  | 'council'
  | 'advisor'
  | 'level'
  | 'city';

export interface CityNotification {
  id: string;
  category: NotificationEnvironment;
  title: string;
  text: string;
  type: 'positive' | 'negative' | 'neutral';
  day: number;
  read: boolean;
}

export type MultiplayerMode = 'none' | 'world' | 'coop';

export type MultiplayerVisibility = 'public' | 'private';

export interface MultiplayerPlayer {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  connected: boolean;
  cursor: { x: number; y: number } | null;
  contributions: number;
}

export interface MultiplayerChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  text: string;
  system?: boolean;
  timestamp: number;
}

export interface PublicRoomSummary {
  roomCode: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  cityLevel: number;
  population: number;
  day: number;
}

export type WorldRelationStatus =
  | 'neutral'
  | 'trade_pending_out'
  | 'trade_pending_in'
  | 'trade_active'
  | 'war';

export interface WorldRivalRelation {
  status: WorldRelationStatus;
  relation: number;
  lastRaidAt?: number;
}

export interface WorldCitySummary {
  cityId: string;
  mayorName: string;
  cityName: string;
  color: string;
  online: boolean;
  cityLevel: number;
  population: number;
  money: number;
  day: number;
  defense: number;
  approval: number;
  warsWon: number;
  builtTiles: number;
  score: number;
  relationWithMe: WorldRivalRelation;
}

export interface WorldBattleReport {
  id: string;
  type:
    | 'trade_offer'
    | 'trade_accepted'
    | 'trade_ended'
    | 'gift'
    | 'war_declared'
    | 'raid_win'
    | 'raid_loss'
    | 'peace_signed';
  fromCityId: string;
  fromCityName: string;
  fromMayorName: string;
  amount?: number;
  summaryTr: string;
  summaryEn: string;
  timestamp: number;
}

export interface CitySnapshotPayload {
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
  levelCompletedReady: boolean;
  newsFeed: NewsItem[];
}

export interface MultiplayerRoomSnapshot extends CitySnapshotPayload {
  roomCode: string;
  name: string;
  visibility: MultiplayerVisibility;
  maxPlayers: number;
  gameSpeed: 0 | 1 | 2 | 3;
  players: MultiplayerPlayer[];
  chat: MultiplayerChatMessage[];
}