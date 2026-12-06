import { cloudService } from '../cloud';
import { economyService } from '../economy';
import { billingService } from '../billing';
import { analyticsService } from '../analytics';
import { Grid, CityStats, HistoryRecord, AIGoal, NewsItem } from '../../types';

export class StorageService {
  private static instance: StorageService;
  private autoSyncInterval: any = null;
  private lastAutoSyncTime: number = 0;

  private constructor() {}

  public static getInstance(): StorageService {
    if (!StorageService.instance) {
      StorageService.instance = new StorageService();
    }
    return StorageService.instance;
  }

  /**
   * Save game data to both LocalStorage and trigger Cloud Save Sync
   */
  public async saveGame(
    grid: Grid,
    stats: CityStats,
    history: HistoryRecord[],
    currentGoal: AIGoal | null,
    aiEnabled: boolean,
    newsFeed: NewsItem[],
    extraData?: Record<string, any>
  ): Promise<boolean> {
    try {
      // 1. Local Storage Save
      const saveData = {
        grid,
        stats,
        currentGoal,
        aiEnabled,
        newsFeed,
        history,
        ...(extraData || {}),
        savedAt: Date.now()
      };
      localStorage.setItem("autherion_save", JSON.stringify(saveData));

      // 2. Queue Firestore Sync in background
      const ecoState = economyService.getState();
      const purchases = billingService.getPurchasedIds();
      
      const syncSuccess = await cloudService.saveCityToCloud({
        grid,
        stats,
        economy: ecoState,
        purchases,
        history,
        achievements: [],
        ...(extraData || {}),
      });

      return syncSuccess;
    } catch (e: any) {
      analyticsService.logCrash('loading', `Save game flow crashed: ${e.message}`);
      return false;
    }
  }

  /**
   * Start background auto-save sync loop every 2 minutes
   */
  public startAutoSyncLoop(
    getSaveDataCallback: () => {
      grid: Grid;
      stats: CityStats;
      history: HistoryRecord[];
      currentGoal: AIGoal | null;
      aiEnabled: boolean;
      newsFeed: NewsItem[];
      extraData?: Record<string, any>;
    }
  ) {
    if (this.autoSyncInterval) return;

    console.log("[StorageService] Initiating Cloud Auto-Sync daemon...");
    this.autoSyncInterval = setInterval(async () => {
      const now = Date.now();
      // Only sync if 30 seconds have passed since last manual/auto sync
      if (now - this.lastAutoSyncTime < 30000) return;

      try {
        const data = getSaveDataCallback();
        if (data && data.grid && data.stats) {
          console.log("[StorageService] Triggering background Cloud Save Sync...");
          await this.saveGame(
            data.grid,
            data.stats,
            data.history,
            data.currentGoal,
            data.aiEnabled,
            data.newsFeed,
            data.extraData
          );
          this.lastAutoSyncTime = Date.now();
        }
      } catch (e: any) {
        console.warn("[StorageService] Auto-sync attempt skipped: " + e.message);
      }
    }, 120000); // Sync every 2 minutes
  }

  public stopAutoSyncLoop() {
    if (this.autoSyncInterval) {
      clearInterval(this.autoSyncInterval);
      this.autoSyncInterval = null;
    }
  }
}

export const storageService = StorageService.getInstance();
