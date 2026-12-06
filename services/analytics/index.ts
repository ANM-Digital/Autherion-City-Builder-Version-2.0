import { AnalyticsEvent, CrashEvent, AnalyticsProvider, EventName } from '@/types/analytics';
import { MockAnalyticsProvider, GoogleAnalyticsProvider } from './providers';

export type { AnalyticsEvent, CrashEvent };

export class AnalyticsService {
  private static instance: AnalyticsService;
  private eventHistory: AnalyticsEvent[] = [];
  private crashHistory: CrashEvent[] = [];
  private isGAEnabled: boolean = true;
  private isCrashlyticsEnabled: boolean = true;
  private maxHistorySize: number = 50;
  private providers: AnalyticsProvider[] = [];
  private sessionStartTime: number;

  private constructor() {
    this.sessionStartTime = Date.now();

    // 1. Instantiate the active providers
    this.providers = [
      new MockAnalyticsProvider(),
      new GoogleAnalyticsProvider()
    ];

    // 2. Initialize all providers
    this.initializeAll();

    // 3. Track initial session parameters
    this.trackEvent('app_open', { platform: 'web', timestamp: Date.now() });
    this.trackEvent('session_start', { 
      session_id: 'session_' + Math.random().toString(36).substring(2, 11),
      start_time: this.sessionStartTime
    });

    // 4. Handle session end when leaving the app
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        this.trackEvent('session_end', { 
          session_duration_ms: Date.now() - this.sessionStartTime 
        });
      });
    }
  }

  private async initializeAll() {
    for (const provider of this.providers) {
      try {
        await provider.initialize();
      } catch (e) {
        console.error(`[AnalyticsService] Failed to initialize provider ${provider.name}:`, e);
      }
    }
  }

  public static getInstance(): AnalyticsService {
    if (!AnalyticsService.instance) {
      AnalyticsService.instance = new AnalyticsService();
    }
    return AnalyticsService.instance;
  }

  public setGAEnabled(enabled: boolean) {
    this.isGAEnabled = enabled;
    console.log(`[AnalyticsService] Google Analytics integration ${enabled ? 'enabled' : 'disabled'}.`);
  }

  public getGAEnabled(): boolean {
    return this.isGAEnabled;
  }

  public setCrashlyticsEnabled(enabled: boolean) {
    this.isCrashlyticsEnabled = enabled;
    console.log(`[AnalyticsService] Crashlytics reporting ${enabled ? 'enabled' : 'disabled'}.`);
  }

  public getCrashlyticsEnabled(): boolean {
    return this.isCrashlyticsEnabled;
  }

  /**
   * Set user identification across all compatible providers
   */
  public setUserId(userId: string) {
    for (const provider of this.providers) {
      if (provider.setUserId) {
        try {
          provider.setUserId(userId);
        } catch (e) {
          console.error(`[AnalyticsService] Error setting user ID for ${provider.name}:`, e);
        }
      }
    }
  }

  /**
   * Set user traits/properties across compatible providers
   */
  public setUserProperties(properties: Record<string, any>) {
    for (const provider of this.providers) {
      if (provider.setUserProperties) {
        try {
          provider.setUserProperties(properties);
        } catch (e) {
          console.error(`[AnalyticsService] Error setting user properties for ${provider.name}:`, e);
        }
      }
    }
  }

  /**
   * Tracks an event across all active providers, and maintains local audit trails
   */
  public trackEvent(name: EventName | string, params?: Record<string, any>) {
    const event: AnalyticsEvent = {
      id: Math.random().toString(36).substring(2, 9),
      name,
      timestamp: Date.now(),
      params,
    };

    // Buffer history for Developer Settings & Admin Dashboards
    this.eventHistory.unshift(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.pop();
    }

    // Direct event dispatching to providers
    for (const provider of this.providers) {
      // Respect the toggle flags for GA provider
      if (provider instanceof GoogleAnalyticsProvider && !this.isGAEnabled) {
        continue;
      }
      try {
        provider.trackEvent(name, params);
      } catch (e) {
        console.error(`[AnalyticsService] Failed to track event on provider ${provider.name}:`, e);
      }
    }
  }

  /**
   * Log caught crashes or application issues, reporting as an 'error' event as well
   */
  public logCrash(type: CrashEvent['type'], message: string, stack?: string) {
    const crash: CrashEvent = {
      id: 'crash_' + Math.random().toString(36).substring(2, 9),
      type,
      message,
      stack,
      timestamp: Date.now(),
    };

    console.error(`[AnalyticsService] Logging ${type} error: "${message}"`, stack || '');

    this.crashHistory.unshift(crash);
    if (this.crashHistory.length > this.maxHistorySize) {
      this.crashHistory.pop();
    }

    // Always track as a general error event
    this.trackEvent('error', { 
      error_type: type, 
      message, 
      stack_trace: stack ? stack.substring(0, 200) : undefined 
    });

    if (this.isCrashlyticsEnabled) {
      // Send simulation analytics event indicating report delivery
      this.trackEvent('crashlytics_error_reported', { type, message });
    }
  }

  public getEventHistory(): AnalyticsEvent[] {
    return this.eventHistory;
  }

  public getCrashHistory(): CrashEvent[] {
    return this.crashHistory;
  }

  public clearHistory() {
    this.eventHistory = [];
    this.crashHistory = [];
    console.log('[AnalyticsService] History cleared.');
  }
}

export const analyticsService = AnalyticsService.getInstance();
