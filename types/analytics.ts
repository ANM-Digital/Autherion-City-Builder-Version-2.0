export interface AnalyticsEvent {
  id: string;
  name: string;
  timestamp: number;
  params?: Record<string, any>;
}

export interface CrashEvent {
  id: string;
  type: 'fatal' | 'non-fatal' | 'network' | 'rendering' | 'loading';
  message: string;
  stack?: string;
  timestamp: number;
}

export interface AnalyticsProvider {
  name: string;
  initialize(): Promise<void>;
  trackEvent(name: string, params?: Record<string, any>): void;
  setUserId?(userId: string): void;
  setUserProperties?(properties: Record<string, any>): void;
}

export type EventName =
  | 'app_open'
  | 'session_start'
  | 'session_end'
  | 'new_player'
  | 'returning_player'
  | 'city_created'
  | 'building_placed'
  | 'building_upgraded'
  | 'coins_earned'
  | 'coins_spent'
  | 'population_growth'
  | 'achievement_unlocked'
  | 'daily_reward'
  | 'rewarded_ad'
  | 'shop_opened'
  | 'purchase_started'
  | 'purchase_completed'
  | 'purchase_failed'
  | 'level_completed'
  | 'error';
