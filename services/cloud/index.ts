import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { firebaseService, OperationType } from '../firebase';
import { analyticsService } from '../analytics';
import { BuildingType, Grid, TileData } from '../../types';
import { GRID_SIZE } from '../../constants';

export interface FlattenedTile {
  x: number;
  y: number;
  buildingType: BuildingType;
  blocked: boolean;
  variant?: number;
}

export interface CloudSavePayload {
  uid: string;
  grid?: Grid;
  gridSize?: number;
  gridTiles?: FlattenedTile[];
  stats: any;
  economy: any;
  purchases: string[];
  history: any[];
  achievements: any[];
  currentGoal?: any;
  aiEnabled?: boolean;
  newsFeed?: any[];
  cityLevel?: number;
  researchedTechs?: string[];
  purchasedAcres?: number;
  extraLandTiles?: TileData[];
  landmarks?: string[];
  daysUntilElection?: number;
  activePolicy?: any;
  lastElectionResult?: any;
  neighbors?: any[];
  militiaBonus?: number;
  dilemmaApprovalMod?: number;
  warsWon?: number;
  savedAt: number;
  updatedAt?: any;
}

export function flattenGrid(grid: Grid): { gridSize: number; gridTiles: FlattenedTile[] } {
  const gridSize = Array.isArray(grid) && grid.length > 0 ? grid.length : GRID_SIZE;
  const gridTiles: FlattenedTile[] = [];
  for (const row of grid) {
    for (const tile of row) {
      if (tile.buildingType !== BuildingType.None || tile.blocked) {
        const entry: FlattenedTile = {
          x: tile.x,
          y: tile.y,
          buildingType: tile.buildingType,
          blocked: Boolean(tile.blocked),
        };
        if (typeof tile.variant === 'number') {
          entry.variant = tile.variant;
        }
        gridTiles.push(entry);
      }
    }
  }
  return { gridSize, gridTiles };
}

export function unflattenGrid(gridSize: number, gridTiles: FlattenedTile[]): Grid {
  const size = Math.max(1, Math.min(50, gridSize || GRID_SIZE));
  const grid: Grid = [];
  for (let y = 0; y < size; y++) {
    const row: TileData[] = [];
    for (let x = 0; x < size; x++) {
      row.push({ x, y, buildingType: BuildingType.None, blocked: false });
    }
    grid.push(row);
  }
  for (const tile of gridTiles) {
    if (
      typeof tile.y === 'number' &&
      typeof tile.x === 'number' &&
      tile.y >= 0 &&
      tile.y < size &&
      tile.x >= 0 &&
      tile.x < size
    ) {
      grid[tile.y][tile.x] = {
        x: tile.x,
        y: tile.y,
        buildingType: tile.buildingType || BuildingType.None,
        blocked: Boolean(tile.blocked),
        ...(typeof tile.variant === 'number' ? { variant: tile.variant } : {}),
      };
    }
  }
  return grid;
}

export class CloudService {
  private static instance: CloudService;
  private isSyncing: boolean = false;
  private lastSyncTime: number = 0;
  private syncCount: number = 0;

  private constructor() {}

  public static getInstance(): CloudService {
    if (!CloudService.instance) {
      CloudService.instance = new CloudService();
    }
    return CloudService.instance;
  }

  public getSyncStats() {
    return {
      isSyncing: this.isSyncing,
      lastSyncTime: this.lastSyncTime,
      syncCount: this.syncCount,
    };
  }

  /**
   * Synchronizes city progress to Firestore (or local cache if user is playing as a guest)
   */
  public async saveCityToCloud(data: Omit<CloudSavePayload, 'uid' | 'savedAt'>): Promise<boolean> {
    this.isSyncing = true;

    const user = firebaseService.getCurrentUser();
    const canUseRealFirestore =
      firebaseService.getFirebaseEnabled() && Boolean(user && !user.isAnonymous && user.emailVerified);

    const { gridSize, gridTiles } = flattenGrid(data.grid || []);
    const now = Date.now();

    if (!canUseRealFirestore || !user) {
      const localPayload: CloudSavePayload = {
        uid: user ? user.uid : 'local-player-uid',
        ...data,
        gridSize,
        gridTiles,
        savedAt: now,
      };
      localStorage.setItem('autherion_mock_cloud_save', JSON.stringify(localPayload));
      this.lastSyncTime = now;
      this.syncCount++;
      this.isSyncing = false;
      analyticsService.trackEvent('city_saved_cloud', { mode: 'local' });
      return true;
    }

    const docPath = `users_cities/${user.uid}`;
    const firestorePayload: Record<string, unknown> = {
      uid: user.uid,
      gridSize,
      gridTiles: gridTiles.slice(0, 225),
      stats: data.stats,
      economy: data.economy,
      purchases: Array.isArray(data.purchases) ? data.purchases.slice(0, 50) : [],
      history: Array.isArray(data.history) ? data.history.slice(-50) : [],
      achievements: Array.isArray(data.achievements) ? data.achievements.slice(0, 50) : [],
      currentGoal: data.currentGoal ?? null,
      aiEnabled: typeof data.aiEnabled === 'boolean' ? data.aiEnabled : true,
      newsFeed: Array.isArray(data.newsFeed) ? data.newsFeed.slice(-25) : [],
      cityLevel: Math.max(1, Math.min(1000, Math.floor(data.cityLevel ?? 1))),
      researchedTechs: Array.isArray(data.researchedTechs)
        ? data.researchedTechs.filter((t): t is string => typeof t === 'string').slice(0, 20)
        : [],
      purchasedAcres: Math.max(0, Math.min(100, Math.floor(data.purchasedAcres ?? 0))),
      extraLandTiles: Array.isArray(data.extraLandTiles)
        ? data.extraLandTiles.slice(0, 10).map((t) => ({
            x: Number(t.x) || 0,
            y: Number(t.y) || 0,
            buildingType: t.buildingType || BuildingType.None,
            blocked: Boolean(t.blocked),
          }))
        : [],
      landmarks: Array.isArray(data.landmarks)
        ? data.landmarks.filter((l): l is string => typeof l === 'string').slice(0, 20)
        : [],
      daysUntilElection: Math.max(0, Math.min(1000, Math.floor(data.daysUntilElection ?? 600))),
      activePolicy: data.activePolicy ?? null,
      lastElectionResult: data.lastElectionResult ?? null,
      neighbors: Array.isArray(data.neighbors) ? data.neighbors.slice(0, 10) : [],
      militiaBonus: Math.max(0, Math.min(10000, Math.floor(data.militiaBonus ?? 0))),
      dilemmaApprovalMod: Math.max(-100, Math.min(100, Math.floor(data.dilemmaApprovalMod ?? 0))),
      warsWon: Math.max(0, Math.min(100000, Math.floor(data.warsWon ?? 0))),
      savedAt: now,
      updatedAt: serverTimestamp(),
    };

    try {
      const db = firebaseService.getFirestore();
      const userDocRef = doc(db, 'users_cities', user.uid);
      await setDoc(userDocRef, firestorePayload);

      this.lastSyncTime = now;
      this.syncCount++;
      this.isSyncing = false;
      analyticsService.trackEvent('city_saved_cloud', { mode: 'real' });
      return true;
    } catch (error: unknown) {
      this.isSyncing = false;
      const msg = error instanceof Error ? error.message : String(error);
      analyticsService.logCrash('network', `Firestore Cloud Save failed: ${msg}`);
      firebaseService.handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  /**
   * Retrieves city progress from Firestore (and reconstructs 2D grid from gridTiles)
   */
  public async loadCityFromCloud(): Promise<CloudSavePayload | null> {
    this.isSyncing = true;

    const user = firebaseService.getCurrentUser();
    const canUseRealFirestore =
      firebaseService.getFirebaseEnabled() && Boolean(user && !user.isAnonymous && user.emailVerified);

    if (!canUseRealFirestore || !user) {
      this.isSyncing = false;
      const cachedSave = localStorage.getItem('autherion_mock_cloud_save');
      if (cachedSave) {
        const parsed = JSON.parse(cachedSave) as CloudSavePayload;
        if (!parsed.grid && Array.isArray(parsed.gridTiles)) {
          parsed.grid = unflattenGrid(parsed.gridSize || GRID_SIZE, parsed.gridTiles);
        }
        analyticsService.trackEvent('city_loaded_cloud', { mode: 'local' });
        return parsed;
      }
      return null;
    }

    const docPath = `users_cities/${user.uid}`;
    try {
      const db = firebaseService.getFirestore();
      const userDocRef = doc(db, 'users_cities', user.uid);
      const docSnap = await getDoc(userDocRef);

      this.isSyncing = false;
      if (docSnap.exists()) {
        const payload = docSnap.data() as CloudSavePayload;
        if (!payload.grid && Array.isArray(payload.gridTiles)) {
          payload.grid = unflattenGrid(payload.gridSize || GRID_SIZE, payload.gridTiles);
        }
        analyticsService.trackEvent('city_loaded_cloud', { mode: 'real', uid: user.uid });
        return payload;
      }
      return null;
    } catch (error: unknown) {
      this.isSyncing = false;
      const msg = error instanceof Error ? error.message : String(error);
      analyticsService.logCrash('network', `Firestore Cloud Load failed: ${msg}`);
      firebaseService.handleFirestoreError(error, OperationType.GET, docPath);
    }
  }
}

export const cloudService = CloudService.getInstance();
