import { CityStats } from '../../types';

export interface RemoteConfigValues {
  rewardAmounts: {
    coinsAd: number;
    coinsDaily: number;
    gemsDaily: number;
  };
  buildingPrices: Record<string, number>;
  constructionTimeSec: Record<string, number>;
  adCooldownSec: number;
  eventAvailability: {
    doubleIncomeEnabled: boolean;
    seasonEventActive: boolean;
    specialPromotionActive: boolean;
  };
  specialPromotions: {
    discountPct: number;
    bundleMultiplier: number;
  };
  seasonEvent: {
    name: string;
    multiplier: number;
  };
}

const DEFAULT_CONFIGS: RemoteConfigValues = {
  rewardAmounts: {
    coinsAd: 500,
    coinsDaily: 1000,
    gemsDaily: 10,
  },
  buildingPrices: {
    Road: 100,
    Residential: 500,
    Commercial: 1200,
    Industrial: 2000,
    Park: 800,
  },
  constructionTimeSec: {
    Road: 0,
    Residential: 10,
    Commercial: 30,
    Industrial: 45,
    Park: 15,
  },
  adCooldownSec: 120, // 2 minutes cooldown
  eventAvailability: {
    doubleIncomeEnabled: true,
    seasonEventActive: true,
    specialPromotionActive: false,
  },
  specialPromotions: {
    discountPct: 20,
    bundleMultiplier: 1.5,
  },
  seasonEvent: {
    name: "Yaz Gündönümü Şehir Festivali",
    multiplier: 1.2,
  },
};

export class ConfigService {
  private static instance: ConfigService;
  private currentConfigs: RemoteConfigValues = { ...DEFAULT_CONFIGS };
  private isLoaded: boolean = false;
  private mockMode: boolean = true;

  private constructor() {
    this.loadFromCache();
  }

  public static getInstance(): ConfigService {
    if (!ConfigService.instance) {
      ConfigService.instance = new ConfigService();
    }
    return ConfigService.instance;
  }

  private loadFromCache() {
    try {
      const cached = localStorage.getItem('autherion_remote_config');
      if (cached) {
        this.currentConfigs = JSON.parse(cached);
        this.isLoaded = true;
      }
    } catch (e) {
      console.warn("Failed to load config from cache", e);
    }
  }

  public setMockMode(mock: boolean) {
    this.mockMode = mock;
  }

  public getMockMode(): boolean {
    return this.mockMode;
  }

  public async fetchAndActivate(): Promise<RemoteConfigValues> {
    if (this.mockMode) {
      // Simulate network latency
      await new Promise(resolve => setTimeout(resolve, 400));
      this.isLoaded = true;
      return this.currentConfigs;
    }

    try {
      // Real Remote Config integrations would load via Firebase SDK
      // Here we load and combine with fallbacks
      const response = await fetch('/api/remote-config-simulation').catch(() => null);
      if (response && response.ok) {
        const remoteData = await response.json();
        this.currentConfigs = { ...DEFAULT_CONFIGS, ...remoteData };
      }
      this.isLoaded = true;
      localStorage.setItem('autherion_remote_config', JSON.stringify(this.currentConfigs));
    } catch (e) {
      console.error("Firebase Remote Config fetch failed, falling back to defaults", e);
    }
    return this.currentConfigs;
  }

  public getAll(): RemoteConfigValues {
    return this.currentConfigs;
  }

  public getValue<K extends keyof RemoteConfigValues>(key: K): RemoteConfigValues[K] {
    return this.currentConfigs[key];
  }

  public updateConfigValue<K extends keyof RemoteConfigValues>(key: K, val: RemoteConfigValues[K]) {
    this.currentConfigs[key] = val;
    localStorage.setItem('autherion_remote_config', JSON.stringify(this.currentConfigs));
  }

  public resetToDefaults() {
    this.currentConfigs = JSON.parse(JSON.stringify(DEFAULT_CONFIGS));
    localStorage.setItem('autherion_remote_config', JSON.stringify(this.currentConfigs));
  }
}

export const configService = ConfigService.getInstance();
