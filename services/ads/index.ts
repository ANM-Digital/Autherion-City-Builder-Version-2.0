import { analyticsService } from '../analytics';
import {
  AdMobConfig,
  isUsingTestAdIds,
  loadAdMobConfig,
  saveAdMobConfig,
} from './admobConfig';

export type AdRewardType =
  | 'COINS_500'
  | 'FINISH_BUILDING'
  | 'DOUBLE_INCOME'
  | 'MYSTERY_CHEST'
  | 'PREMIUM_DECORATION';

export interface AdPresentationRequest {
  rewardType: AdRewardType;
  adUnitId: string;
  accountEmail: string;
  isTestMode: boolean;
  resolve: (completed: boolean) => void;
}

type WebAdPresenter = (req: AdPresentationRequest) => void;

interface CapacitorAdMobPlugin {
  initialize?: (opts?: Record<string, unknown>) => Promise<void>;
  prepareRewardVideoAd?: (opts: { adId: string; isTesting?: boolean }) => Promise<void>;
  showRewardVideoAd?: () => Promise<{ type?: string; amount?: number } | boolean>;
  prepareInterstitial?: (opts: { adId: string; isTesting?: boolean }) => Promise<void>;
  showInterstitial?: () => Promise<void>;
}

interface AndroidAdMobBridge {
  showRewardedAd?: (adUnitId: string) => Promise<boolean> | boolean;
  showInterstitialAd?: (adUnitId: string) => Promise<boolean> | boolean;
}

interface CapacitorGlobal {
  getPlatform?: () => string;
  isNativePlatform?: () => boolean;
  Plugins?: {
    AdMob?: CapacitorAdMobPlugin;
  };
}

declare global {
  interface Window {
    Capacitor?: CapacitorGlobal;
    AndroidAdMob?: AndroidAdMobBridge;
  }
}

async function resolveNativeCapacitorAdMob(): Promise<CapacitorAdMobPlugin | null> {
  if (typeof window === 'undefined') return null;
  if (window.Capacitor?.Plugins?.AdMob) {
    return window.Capacitor.Plugins.AdMob;
  }
  if (window.Capacitor?.isNativePlatform?.()) {
    try {
      const mod = await import('@capacitor-community/admob');
      return mod.AdMob as unknown as CapacitorAdMobPlugin;
    } catch {
      return null;
    }
  }
  return null;
}

export interface AdProvider {
  name: string;
  initialize(): Promise<void>;
  isAdReady(): boolean;
  showRewardedAd(rewardType?: AdRewardType): Promise<boolean>; // Returns true if watched fully
}

// 1. Mock Ad Provider
export class MockAdProvider implements AdProvider {
  public name = 'Mock Ads SDK';
  private ready = true;

  public async initialize(): Promise<void> {
    this.ready = true;
  }

  public isAdReady(): boolean {
    return this.ready;
  }

  public async showRewardedAd(): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return true;
  }
}

// 2. Google AdMob Provider (Capacitor Native AdMob + Android WebView Bridge + Web Interactive Preview)
export class AdMobProvider implements AdProvider {
  public name = 'Google AdMob';
  private initialized = false;
  private webPresenter: WebAdPresenter | null = null;
  private config: AdMobConfig = loadAdMobConfig();

  public setWebPresenter(presenter: WebAdPresenter | null) {
    this.webPresenter = presenter;
  }

  public refreshConfig(): AdMobConfig {
    this.config = loadAdMobConfig();
    return this.config;
  }

  public getRuntimeMode(): 'capacitor-native' | 'android-bridge' | 'web-preview' {
    if (typeof window !== 'undefined') {
      if (
        window.Capacitor?.Plugins?.AdMob ||
        window.Capacitor?.isNativePlatform?.()
      ) {
        return 'capacitor-native';
      }
      if (window.AndroidAdMob?.showRewardedAd) return 'android-bridge';
    }
    return 'web-preview';
  }

  public async initialize(): Promise<void> {
    this.config = loadAdMobConfig();
    const capAdMob = await resolveNativeCapacitorAdMob();
    if (capAdMob?.initialize) {
      await capAdMob.initialize({
        initializeForTesting: isUsingTestAdIds(this.config),
      });
    }
    this.initialized = true;
  }

  public isAdReady(): boolean {
    return this.initialized;
  }

  public async showRewardedAd(rewardType: AdRewardType = 'COINS_500'): Promise<boolean> {
    if (!this.initialized) {
      await this.initialize();
    }
    this.config = loadAdMobConfig();
    const isTest = isUsingTestAdIds(this.config);

    // 1. Native Capacitor Android (@capacitor-community/admob)
    const capAdMob = await resolveNativeCapacitorAdMob();
    if (capAdMob?.prepareRewardVideoAd && capAdMob?.showRewardVideoAd) {
      await capAdMob.prepareRewardVideoAd({
        adId: this.config.rewardedAdUnitId,
        isTesting: isTest,
      });
      const result = await capAdMob.showRewardVideoAd();
      return Boolean(result);
    }

    // 2. Native Android WebView JS Bridge (MainActivity.kt)
    if (typeof window !== 'undefined' && window.AndroidAdMob?.showRewardedAd) {
      const result = await window.AndroidAdMob.showRewardedAd(
        this.config.rewardedAdUnitId
      );
      return Boolean(result);
    }

    // 3. Web / PWA Interactive Rewarded Preview Overlay
    if (this.webPresenter) {
      return new Promise<boolean>((resolve) => {
        this.webPresenter!({
          rewardType,
          adUnitId: this.config.rewardedAdUnitId,
          accountEmail: this.config.accountEmail,
          isTestMode: isTest,
          resolve,
        });
      });
    }

    // Fallback timed completion if no UI presenter mounted
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return true;
  }

  public async showInterstitial(): Promise<void> {
    this.config = loadAdMobConfig();
    const isTest = isUsingTestAdIds(this.config);
    const capAdMob = await resolveNativeCapacitorAdMob();
    if (capAdMob?.prepareInterstitial && capAdMob?.showInterstitial) {
      await capAdMob.prepareInterstitial({
        adId: this.config.interstitialAdUnitId,
        isTesting: isTest,
      });
      await capAdMob.showInterstitial();
      return;
    }
    if (typeof window !== 'undefined' && window.AndroidAdMob?.showInterstitialAd) {
      await window.AndroidAdMob.showInterstitialAd(this.config.interstitialAdUnitId);
    }
  }
}

// 3. Unity Ads Provider
export class UnityAdsProvider implements AdProvider {
  public name = 'Unity Ads';
  private initialized = false;

  public async initialize(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 400));
    this.initialized = true;
  }

  public isAdReady(): boolean {
    return this.initialized;
  }

  public async showRewardedAd(): Promise<boolean> {
    if (!this.initialized) throw new Error('Unity Ads SDK not initialized');
    await new Promise((resolve) => setTimeout(resolve, 1800));
    return true;
  }
}

// 4. AppLovin MAX Provider
export class AppLovinMaxProvider implements AdProvider {
  public name = 'AppLovin MAX';
  private initialized = false;

  public async initialize(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    this.initialized = true;
  }

  public isAdReady(): boolean {
    return this.initialized;
  }

  public async showRewardedAd(): Promise<boolean> {
    if (!this.initialized) throw new Error('AppLovin MAX SDK not initialized');
    await new Promise((resolve) => setTimeout(resolve, 1600));
    return true;
  }
}

export class AdService {
  private static instance: AdService;
  private admobProvider: AdMobProvider;
  private currentProvider: AdProvider;
  private adsEnabled: boolean = true;
  private watchedCount: number = 0;
  private lastWatchedTime: number = 0;

  private constructor() {
    this.admobProvider = new AdMobProvider();
    this.currentProvider = this.admobProvider;
    void this.currentProvider.initialize();
  }

  public static getInstance(): AdService {
    if (!AdService.instance) {
      AdService.instance = new AdService();
    }
    return AdService.instance;
  }

  public registerWebAdPresenter(presenter: WebAdPresenter | null) {
    this.admobProvider.setWebPresenter(presenter);
  }

  public getAdMobConfig(): AdMobConfig {
    return loadAdMobConfig();
  }

  public updateAdMobConfig(partial: Partial<AdMobConfig>): AdMobConfig {
    const updated = saveAdMobConfig(partial);
    this.admobProvider.refreshConfig();
    void this.admobProvider.initialize();
    return updated;
  }

  public getAdMobRuntimeMode() {
    return this.admobProvider.getRuntimeMode();
  }

  public isUsingTestIds(): boolean {
    return isUsingTestAdIds();
  }

  public setProvider(providerName: 'mock' | 'admob' | 'unity' | 'applovin') {
    let provider: AdProvider;
    switch (providerName) {
      case 'admob':
        provider = this.admobProvider;
        break;
      case 'unity':
        provider = new UnityAdsProvider();
        break;
      case 'applovin':
        provider = new AppLovinMaxProvider();
        break;
      case 'mock':
      default:
        provider = new MockAdProvider();
        break;
    }

    this.currentProvider = provider;
    provider
      .initialize()
      .then(() => {
        console.log(`[AdService] Active provider swapped to: ${provider.name}`);
      })
      .catch((err: Error) => {
        analyticsService.logCrash(
          'loading',
          `Failed to initialize ad provider ${providerName}: ${err.message}`
        );
      });
  }

  public getActiveProviderName(): string {
    return this.currentProvider.name;
  }

  public setAdsEnabled(enabled: boolean) {
    this.adsEnabled = enabled;
  }

  public getAdsEnabled(): boolean {
    return this.adsEnabled;
  }

  public isAdAvailable(): boolean {
    if (!this.adsEnabled) return false;
    return this.currentProvider.isAdReady();
  }

  public async watchRewardedAd(rewardType: AdRewardType): Promise<boolean> {
    if (!this.adsEnabled) {
      return false;
    }

    analyticsService.trackEvent('purchase_started', {
      item_type: 'rewarded_ad',
      reward_type: rewardType,
    });
    analyticsService.trackEvent('reward_ad_started', {
      provider: this.currentProvider.name,
      reward: rewardType,
    });

    try {
      const completed = await this.currentProvider.showRewardedAd(rewardType);
      if (completed) {
        this.watchedCount++;
        this.lastWatchedTime = Date.now();
        analyticsService.trackEvent('rewarded_ad_watched', {
          provider: this.currentProvider.name,
          reward_type: rewardType,
          total_watched: this.watchedCount,
        });
        analyticsService.trackEvent('rewarded_ad', {
          provider: this.currentProvider.name,
          reward_type: rewardType,
        });
        analyticsService.trackEvent('purchase_completed', {
          item_type: 'rewarded_ad',
          reward_type: rewardType,
        });
        return true;
      } else {
        analyticsService.trackEvent('purchase_failed', {
          item_type: 'rewarded_ad',
          reason: 'user_skipped',
        });
        return false;
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      analyticsService.logCrash('network', `Rewarded ad playback error: ${msg}`);
      analyticsService.trackEvent('purchase_failed', {
        item_type: 'rewarded_ad',
        reason: 'sdk_error',
        error: msg,
      });
      return false;
    }
  }

  public async showInterstitialIfReady(): Promise<void> {
    if (!this.adsEnabled) return;
    if (this.currentProvider === this.admobProvider) {
      try {
        await this.admobProvider.showInterstitial();
      } catch {
        // Non-blocking
      }
    }
  }

  public getStats() {
    return {
      watchedCount: this.watchedCount,
      lastWatchedTime: this.lastWatchedTime,
    };
  }
}

export const adService = AdService.getInstance();
