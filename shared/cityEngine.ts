/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import {
  ActivePolicy,
  AgeTechId,
  BuildingType,
  Grid,
  LandmarkId,
  NeighborCity,
  TileData,
  WeatherType,
} from '../types';
import {
  BUILDINGS,
  GRID_SIZE,
  WEATHERS,
  getAgeBonuses,
  getLevelModifiers,
} from '../constants';

export const PLAYER_TRADE_DAILY_COINS = 45;
export const PLAYER_TRADE_DAILY_POP = 2;

export const createInitialGrid = (level: number = 1): Grid => {
  const grid: Grid = [];

  for (let y = 0; y < GRID_SIZE; y++) {
    const row: TileData[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      row.push({ x, y, buildingType: BuildingType.None, blocked: false });
    }
    grid.push(row);
  }

  if (level <= 1) {
    for (let x = 5; x <= 9; x++) {
      grid[7][x].buildingType = BuildingType.Road;
    }
    for (let y = 5; y <= 9; y++) {
      grid[y][7].buildingType = BuildingType.Road;
    }

    grid[6][6].buildingType = BuildingType.Residential;
    grid[6][8].buildingType = BuildingType.Residential;
    grid[8][6].buildingType = BuildingType.Residential;
    grid[8][8].buildingType = BuildingType.Commercial;
    grid[9][8].buildingType = BuildingType.Commercial;
    grid[5][6].buildingType = BuildingType.Park;
  } else {
    grid[14][0].buildingType = BuildingType.Road;
    grid[14][1].buildingType = BuildingType.Road;
  }

  const obstacleTarget = getLevelModifiers(level).obstacleCount;
  if (obstacleTarget > 0) {
    const emptyCoords: { x: number; y: number }[] = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (grid[y][x].buildingType === BuildingType.None) {
          emptyCoords.push({ x, y });
        }
      }
    }
    for (let i = emptyCoords.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [emptyCoords[i], emptyCoords[j]] = [emptyCoords[j], emptyCoords[i]];
    }
    for (let i = 0; i < Math.min(obstacleTarget, emptyCoords.length); i++) {
      const { x, y } = emptyCoords[i];
      grid[y][x].blocked = true;
    }
  }

  return grid;
};

export const getAllCityTiles = (grid: Grid, extraLandTiles: TileData[] = []): TileData[] => [
  ...grid.flat(),
  ...extraLandTiles,
];

export const getTileAt = (
  grid: Grid,
  extraLandTiles: TileData[],
  x: number,
  y: number
): TileData | undefined => {
  if (y >= 0 && y < grid.length && x >= 0 && x < grid[y].length) {
    return grid[y][x];
  }
  return extraLandTiles.find((t) => t.x === x && t.y === y);
};

export const countBuiltTiles = (grid: Grid, extraLandTiles: TileData[] = []): number => {
  let count = 0;
  for (const tile of getAllCityTiles(grid, extraLandTiles)) {
    if (tile.buildingType !== BuildingType.None && !tile.blocked) {
      count++;
    }
  }
  return count;
};

export const getAdjacentTiles = (
  grid: Grid,
  x: number,
  y: number,
  extraLandTiles: TileData[] = []
): TileData[] => {
  const dirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  const result: TileData[] = [];
  for (const [dx, dy] of dirs) {
    const found = getTileAt(grid, extraLandTiles, x + dx, y + dy);
    if (found) result.push(found);
  }
  return result;
};

export const getEffectiveHouseCapacity = (
  cityLevel: number,
  researchedTechs: AgeTechId[] = [],
  requestedLandmarks: LandmarkId[] = []
): number => {
  let cap = getAgeBonuses(cityLevel).houseCapacity;
  if (researchedTechs.includes('granary_expansion')) cap += 20;
  if (requestedLandmarks.includes('grand_conservatory')) cap += 10;
  if (requestedLandmarks.includes('imperial_amphitheater')) cap += 15;
  return cap;
};

export const computeCityDefense = (
  grid: Grid,
  cityLevel: number,
  activePolicy: ActivePolicy | null,
  militiaBonus: number,
  researchedTechs: AgeTechId[],
  extraLandTiles: TileData[] = [],
  requestedLandmarks: LandmarkId[] = []
): number => {
  const ageDef = getAgeBonuses(cityLevel).fortificationDefense;
  const techDef = researchedTechs.includes('iron_fortifications') ? 25 : 0;
  const landmarkDef = requestedLandmarks.includes('triumphal_arch') ? 20 : 0;
  let defense = 10 + ageDef + techDef + landmarkDef + militiaBonus;
  const industryBonus = activePolicy?.factionId === 'industry';

  for (const tile of getAllCityTiles(grid, extraLandTiles)) {
    const baseDef = BUILDINGS[tile.buildingType]?.defenseGen ?? 0;
    if (baseDef > 0) {
      let tileDef =
        tile.buildingType === BuildingType.Defense && industryBonus
          ? Math.round(baseDef * 1.4)
          : baseDef;
      if (tile.buildingType === BuildingType.Defense) {
        const adj = getAdjacentTiles(grid, tile.x, tile.y, extraLandTiles);
        if (adj.some((t) => t.buildingType === BuildingType.Road)) {
          tileDef += 5;
        }
      }
      defense += tileDef;
    }
  }
  return defense;
};

export const computeCitizenApproval = (
  grid: Grid,
  weather: WeatherType,
  neighbors: NeighborCity[],
  activePolicy: ActivePolicy | null,
  dilemmaApprovalMod: number = 0,
  researchedTechs: AgeTechId[] = [],
  extraLandTiles: TileData[] = [],
  requestedLandmarks: LandmarkId[] = [],
  activePlayerTradesCount: number = 0
): number => {
  let res = 0;
  let com = 0;
  let ind = 0;
  let parks = 0;
  let adjBonus = 0;

  for (const tile of getAllCityTiles(grid, extraLandTiles)) {
    if (tile.buildingType === BuildingType.Residential) {
      res++;
      const adj = getAdjacentTiles(grid, tile.x, tile.y, extraLandTiles);
      const hasPark = adj.some((t) => t.buildingType === BuildingType.Park);
      const hasFactory = adj.some((t) => t.buildingType === BuildingType.Industrial);
      if (hasPark) adjBonus += 3;
      if (hasFactory && !hasPark) adjBonus -= 3;
    } else if (tile.buildingType === BuildingType.Commercial) com++;
    else if (tile.buildingType === BuildingType.Industrial) ind++;
    else if (tile.buildingType === BuildingType.Park) parks++;
  }

  let score = 68 + adjBonus + dilemmaApprovalMod;
  score += Math.min(20, parks * 4);
  if (researchedTechs.includes('imperial_monument')) score += 10;
  if (requestedLandmarks.includes('grand_conservatory')) score += 8;
  if (requestedLandmarks.includes('imperial_amphitheater')) score += 10;
  const jobRatio = res > 0 ? (com + ind) / res : 1;
  if (jobRatio >= 0.7) score += 8;
  else if (jobRatio < 0.45) score -= 12;

  const activeTrades = neighbors.filter((n) => n.tradeActive && !n.atWar).length + activePlayerTradesCount;
  const activeWars = neighbors.filter((n) => n.atWar).length;
  score += activeTrades * 4;
  score -= activeWars * 8;

  if (weather === WeatherType.Stormy) score -= 6;
  if (activePolicy?.factionId === 'green') score += 6;

  return Math.max(10, Math.min(100, Math.round(score)));
};

export const computeDailyEconomy = (
  grid: Grid,
  cityLevel: number,
  weather: WeatherType,
  neighbors: NeighborCity[],
  policy: ActivePolicy | null,
  researchedTechs: AgeTechId[],
  extraLandTiles: TileData[] = [],
  requestedLandmarks: LandmarkId[] = [],
  storeIncomeMult: number = 1,
  activePlayerTradesCount: number = 0
): {
  netDailyIncome: number;
  dailyPopGrowth: number;
  buildingCounts: Record<string, number>;
} => {
  let dailyIncome = 0;
  let dailyPopGrowth = 0;
  let totalUpkeep = 0;
  const buildingCounts: Record<string, number> = {};
  const weatherConfig = WEATHERS[weather];
  const ageIncomeMult = getAgeBonuses(cityLevel).incomeMultiplier;
  const cityUpkeep = getLevelModifiers(cityLevel).upkeepPerBuilding;
  const hasGuildCharter = researchedTechs.includes('guild_charter');
  const hasGranary = researchedTechs.includes('granary_expansion');
  const hasSteam = researchedTechs.includes('steam_automation');
  const hasMonument = researchedTechs.includes('imperial_monument');
  const hasObservatory = requestedLandmarks.includes('royal_observatory');
  const hasArch = requestedLandmarks.includes('triumphal_arch');

  for (const tile of getAllCityTiles(grid, extraLandTiles)) {
    if (tile.buildingType === BuildingType.None) continue;

    const config = BUILDINGS[tile.buildingType];
    const buildingMod = weatherConfig.buildingModifiers[tile.buildingType] ?? 1.0;
    const isBusiness =
      tile.buildingType === BuildingType.Commercial ||
      tile.buildingType === BuildingType.Industrial;

    let income = Math.round(
      config.incomeGen *
        buildingMod *
        (isBusiness ? weatherConfig.incomeMultiplier : 1.0) *
        ageIncomeMult
    );

    if (tile.buildingType === BuildingType.Commercial) {
      const adj = getAdjacentTiles(grid, tile.x, tile.y, extraLandTiles);
      if (
        adj.some(
          (t) =>
            t.buildingType === BuildingType.Road ||
            t.buildingType === BuildingType.Residential
        )
      ) {
        income = Math.round(income * 1.3);
      }
      if (policy?.factionId === 'commerce') {
        income = Math.round(income * 1.3);
      }
      if (hasGuildCharter) {
        income = Math.round(income * 1.2);
      }
    }
    if (tile.buildingType === BuildingType.Industrial) {
      if (policy?.factionId === 'industry') {
        income = Math.round(income * 1.3);
      }
      if (hasSteam) {
        income = Math.round(income * 1.25);
      }
    }

    if (hasMonument) {
      income = Math.round(income * 1.2);
    }
    if (hasObservatory) {
      income = Math.round(income * 1.12);
    }

    income = Math.round(income * storeIncomeMult);

    let popGen = Math.round(
      config.popGen * (tile.buildingType === BuildingType.Park ? buildingMod : 1.0)
    );
    if (tile.buildingType === BuildingType.Residential) {
      const adj = getAdjacentTiles(grid, tile.x, tile.y, extraLandTiles);
      if (adj.some((t) => t.buildingType === BuildingType.Park)) {
        popGen += 2;
      }
      if (hasGranary) {
        popGen += 2;
      }
    }
    if (tile.buildingType === BuildingType.Park && policy?.factionId === 'green') {
      popGen = Math.max(1, Math.round(popGen * 1.5));
    }

    dailyIncome += income;
    dailyPopGrowth += popGen;
    buildingCounts[tile.buildingType] = (buildingCounts[tile.buildingType] || 0) + 1;

    if (tile.buildingType !== BuildingType.Road) {
      totalUpkeep += cityUpkeep;
    }
  }

  let tradeIncome = 0;
  let tradePop = 0;
  for (const n of neighbors) {
    if (n.tradeActive && !n.atWar) {
      tradeIncome += Math.round(n.tradeDailyCoins * ageIncomeMult);
      tradePop += n.tradeDailyPop;
    }
  }
  if (activePlayerTradesCount > 0) {
    tradeIncome += Math.round(activePlayerTradesCount * PLAYER_TRADE_DAILY_COINS * ageIncomeMult);
    tradePop += activePlayerTradesCount * PLAYER_TRADE_DAILY_POP;
  }
  if (policy?.factionId === 'commerce') {
    tradeIncome = Math.round(tradeIncome * 1.35);
  }
  if (hasGuildCharter) {
    tradeIncome = Math.round(tradeIncome * 1.2);
  }
  if (hasMonument) {
    tradeIncome = Math.round(tradeIncome * 1.2);
  }
  if (hasArch) {
    tradeIncome = Math.round(tradeIncome * 1.08);
  }
  if (hasObservatory) {
    tradeIncome = Math.round(tradeIncome * 1.12);
  }

  dailyIncome += tradeIncome;
  dailyPopGrowth += tradePop;

  if (policy && policy.taxPenaltyDays > 0) {
    dailyIncome = Math.round(dailyIncome * 0.85);
  }

  return {
    netDailyIncome: dailyIncome - totalUpkeep,
    dailyPopGrowth,
    buildingCounts,
  };
};

export const computeCityScore = (params: {
  cityLevel: number;
  population: number;
  money: number;
  defense: number;
  warsWon: number;
  builtTiles: number;
}): number => {
  return Math.round(
    params.cityLevel * 500 +
      params.population * 2 +
      Math.max(0, params.money) * 0.1 +
      params.defense * 15 +
      params.warsWon * 350 +
      params.builtTiles * 12
  );
};
