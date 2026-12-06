/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AdMobConfig {
  accountEmail: string;
  packageName: string;
  publisherId: string;
  appId: string;
  rewardedAdUnitId: string;
  interstitialAdUnitId: string;
  bannerAdUnitId: string;
}

// Official Google AdMob Android Test IDs (safe for development & review builds)
export const GOOGLE_TEST_ADMOB_IDS = {
  appId: 'ca-app-pub-3940256099942544~3347511713',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  banner: 'ca-app-pub-3940256099942544/6300978111',
} as const;

const STORAGE_KEY = 'autherion_admob_config';

export function getDefaultAdMobConfig(): AdMobConfig {
  return {
    accountEmail:
      import.meta.env.VITE_ADMOB_ACCOUNT_EMAIL || 'yogaproductstop@gmail.com',
    packageName:
      import.meta.env.VITE_PLAY_PACKAGE_NAME || 'com.autherion.citybuilder',
    publisherId: import.meta.env.VITE_ADMOB_PUBLISHER_ID || '',
    appId: import.meta.env.VITE_ADMOB_APP_ID || GOOGLE_TEST_ADMOB_IDS.appId,
    rewardedAdUnitId:
      import.meta.env.VITE_ADMOB_REWARDED_ID || GOOGLE_TEST_ADMOB_IDS.rewarded,
    interstitialAdUnitId:
      import.meta.env.VITE_ADMOB_INTERSTITIAL_ID ||
      GOOGLE_TEST_ADMOB_IDS.interstitial,
    bannerAdUnitId:
      import.meta.env.VITE_ADMOB_BANNER_ID || GOOGLE_TEST_ADMOB_IDS.banner,
  };
}

export function loadAdMobConfig(): AdMobConfig {
  const defaults = getDefaultAdMobConfig();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AdMobConfig>;
    return {
      accountEmail: parsed.accountEmail?.trim() || defaults.accountEmail,
      packageName: parsed.packageName?.trim() || defaults.packageName,
      publisherId: parsed.publisherId?.trim() || defaults.publisherId,
      appId: parsed.appId?.trim() || defaults.appId,
      rewardedAdUnitId:
        parsed.rewardedAdUnitId?.trim() || defaults.rewardedAdUnitId,
      interstitialAdUnitId:
        parsed.interstitialAdUnitId?.trim() || defaults.interstitialAdUnitId,
      bannerAdUnitId: parsed.bannerAdUnitId?.trim() || defaults.bannerAdUnitId,
    };
  } catch {
    return defaults;
  }
}

export function saveAdMobConfig(partial: Partial<AdMobConfig>): AdMobConfig {
  const current = loadAdMobConfig();
  const next: AdMobConfig = {
    ...current,
    ...partial,
    accountEmail:
      (partial.accountEmail ?? current.accountEmail).trim() ||
      'yogaproductstop@gmail.com',
    packageName:
      (partial.packageName ?? current.packageName).trim() ||
      'com.autherion.citybuilder',
    appId: (partial.appId ?? current.appId).trim() || GOOGLE_TEST_ADMOB_IDS.appId,
    rewardedAdUnitId:
      (partial.rewardedAdUnitId ?? current.rewardedAdUnitId).trim() ||
      GOOGLE_TEST_ADMOB_IDS.rewarded,
    interstitialAdUnitId:
      (partial.interstitialAdUnitId ?? current.interstitialAdUnitId).trim() ||
      GOOGLE_TEST_ADMOB_IDS.interstitial,
    bannerAdUnitId:
      (partial.bannerAdUnitId ?? current.bannerAdUnitId).trim() ||
      GOOGLE_TEST_ADMOB_IDS.banner,
  };
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function isUsingTestAdIds(config: AdMobConfig = loadAdMobConfig()): boolean {
  return (
    config.appId === GOOGLE_TEST_ADMOB_IDS.appId ||
    config.rewardedAdUnitId === GOOGLE_TEST_ADMOB_IDS.rewarded
  );
}
