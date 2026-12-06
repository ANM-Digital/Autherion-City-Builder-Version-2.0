import { AnalyticsProvider } from '@/types/analytics';

export class MockAnalyticsProvider implements AnalyticsProvider {
  public name = 'Mock Analytics Provider';

  public async initialize(): Promise<void> {
    console.log('[MockAnalytics] Initialized.');
  }

  public trackEvent(name: string, params?: Record<string, any>): void {
    console.log(`[MockAnalytics] Event: "${name}"`, params || '');
  }

  public setUserId(userId: string): void {
    console.log(`[MockAnalytics] Set User ID: "${userId}"`);
  }

  public setUserProperties(properties: Record<string, any>): void {
    console.log('[MockAnalytics] Set User Properties:', properties);
  }
}
