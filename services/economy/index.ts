import { analyticsService } from '../analytics';
import { configService } from '../config';

export interface EconomyState {
  coins: number;
  gems: number;
  xp: number;
  level: number;
  happiness: number; // 0 to 100
  resources: {
    materials: number;
    energy: number;
  };
  dailyStreak: number;
  lastDailyClaim: number; // timestamp
}

export class EconomyService {
  private static instance: EconomyService;
  private state: EconomyState = {
    coins: 2500,
    gems: 100,
    xp: 0,
    level: 1,
    happiness: 85,
    resources: {
      materials: 50,
      energy: 100,
    },
    dailyStreak: 0,
    lastDailyClaim: 0,
  };

  private doubleIncomeEndTime: number = 0; // timestamp

  private constructor() {
    this.loadState();
  }

  public static getInstance(): EconomyService {
    if (!EconomyService.instance) {
      EconomyService.instance = new EconomyService();
    }
    return EconomyService.instance;
  }

  private loadState() {
    try {
      const saved = localStorage.getItem('autherion_economy');
      if (saved) {
        this.state = JSON.parse(saved);
      }
    } catch (e) {
      console.warn("Failed to load economy state, using defaults", e);
    }
  }

  public saveState() {
    try {
      localStorage.setItem('autherion_economy', JSON.stringify(this.state));
    } catch (e) {
      console.error("Failed to save economy state", e);
    }
  }

  public getState(): EconomyState {
    return this.state;
  }

  public setState(newState: Partial<EconomyState>) {
    this.state = { ...this.state, ...newState };
    this.saveState();
  }

  // --- Coins ---
  public addCoins(amount: number, reason: string = 'gameplay') {
    if (amount <= 0) return;
    this.state.coins += amount;
    analyticsService.trackEvent('coins_earned', { amount, reason });
    this.addXP(Math.round(amount * 0.05)); // 5% of coins earned as XP
    this.saveState();
  }

  public spendCoins(amount: number, reason: string): boolean {
    if (amount <= 0) return true;
    if (this.state.coins < amount) {
      analyticsService.trackEvent('coins_spend_failed', { amount, reason, current_coins: this.state.coins });
      return false;
    }
    this.state.coins -= amount;
    analyticsService.trackEvent('coins_spent', { amount, reason });
    this.saveState();
    return true;
  }

  // --- Gems ---
  public addGems(amount: number, reason: string = 'reward') {
    if (amount <= 0) return;
    this.state.gems += amount;
    analyticsService.trackEvent('gems_earned', { amount, reason });
    this.saveState();
  }

  public spendGems(amount: number, reason: string): boolean {
    if (amount <= 0) return true;
    if (this.state.gems < amount) {
      return false;
    }
    this.state.gems -= amount;
    analyticsService.trackEvent('gems_spent', { amount, reason });
    this.saveState();
    return true;
  }

  // --- XP & Leveling ---
  public addXP(amount: number) {
    if (amount <= 0) return;
    const oldLevel = this.state.level;
    this.state.xp += amount;
    
    // Level formula: level rises every 1000 XP
    const newLevel = Math.floor(this.state.xp / 1000) + 1;
    if (newLevel > oldLevel) {
      this.state.level = newLevel;
      analyticsService.trackEvent('level_completed', { level: newLevel, reward: newLevel * 200 });
      // Level up reward
      this.addCoins(newLevel * 200, 'level_up_bonus');
      this.addGems(newLevel * 5, 'level_up_bonus');
    }
    this.saveState();
  }

  // --- Multipliers ---
  public activateDoubleIncome(minutes: number = 10) {
    this.doubleIncomeEndTime = Date.now() + minutes * 60 * 1000;
    analyticsService.trackEvent('booster_activated', { type: 'double_income', duration_min: minutes });
  }

  public getIncomeMultiplier(): number {
    let mult = 1.0;
    
    // Double Income booster check
    if (Date.now() < this.doubleIncomeEndTime) {
      mult *= 2.0;
    }

    // Remote config active season events
    const remoteConfigs = configService.getAll();
    if (remoteConfigs.eventAvailability.seasonEventActive) {
      mult *= remoteConfigs.seasonEvent.multiplier;
    }

    return mult;
  }

  public getDoubleIncomeRemainingSec(): number {
    const diff = this.doubleIncomeEndTime - Date.now();
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }

  // --- Daily Reward Claiming ---
  public getDailyRewardStatus() {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const timeSinceLastClaim = now - this.state.lastDailyClaim;

    let claimable = false;
    let streak = this.state.dailyStreak;

    if (timeSinceLastClaim >= oneDayMs) {
      claimable = true;
      // If we missed more than 48 hours, streak resets
      if (timeSinceLastClaim > oneDayMs * 2) {
        streak = 0;
      }
    }

    return {
      claimable,
      streak: streak + 1, // Preview of next claim streak
      lastClaim: this.state.lastDailyClaim,
      timeRemainingMs: claimable ? 0 : oneDayMs - timeSinceLastClaim,
    };
  }

  public claimDailyReward(): { coins: number; gems: number; streak: number } | null {
    const status = this.getDailyRewardStatus();
    if (!status.claimable) {
      return null;
    }

    const configs = configService.getAll();
    const streak = status.streak;
    
    // Streak scaling: 1x, 1.2x, 1.5x, 1.8x, 2x, etc.
    const multiplier = 1 + (streak - 1) * 0.2;
    const baseCoins = configs.rewardAmounts.coinsDaily;
    const baseGems = configs.rewardAmounts.gemsDaily;

    const coinsReward = Math.round(baseCoins * multiplier);
    const gemsReward = Math.round(baseGems * multiplier);

    this.state.dailyStreak = streak;
    this.state.lastDailyClaim = Date.now();
    
    this.addCoins(coinsReward, 'daily_reward');
    this.addGems(gemsReward, 'daily_reward');
    this.addXP(250);

    analyticsService.trackEvent('daily_reward_claimed', { streak, coins: coinsReward, gems: gemsReward });
    analyticsService.trackEvent('daily_reward', { streak, coins: coinsReward, gems: gemsReward });

    this.saveState();

    return { coins: coinsReward, gems: gemsReward, streak };
  }

  public resetAllProgress() {
    this.state = {
      coins: 2500,
      gems: 100,
      xp: 0,
      level: 1,
      happiness: 85,
      resources: {
        materials: 50,
        energy: 100,
      },
      dailyStreak: 0,
      lastDailyClaim: 0,
    };
    this.doubleIncomeEndTime = 0;
    this.saveState();
  }
}

export const economyService = EconomyService.getInstance();
