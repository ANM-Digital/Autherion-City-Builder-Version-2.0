import { useCallback } from 'react';
import { analyticsService } from '@/services/analytics';
import { EventName } from '@/types/analytics';

export function useAnalytics() {
  const trackEvent = useCallback((name: EventName | string, params?: Record<string, any>) => {
    analyticsService.trackEvent(name, params);
  }, []);

  const logCrash = useCallback((type: 'fatal' | 'non-fatal' | 'network' | 'rendering' | 'loading', message: string, stack?: string) => {
    analyticsService.logCrash(type, message, stack);
  }, []);

  const setUserId = useCallback((userId: string) => {
    analyticsService.setUserId(userId);
  }, []);

  const setUserProperties = useCallback((properties: Record<string, any>) => {
    analyticsService.setUserProperties(properties);
  }, []);

  return {
    trackEvent,
    logCrash,
    setUserId,
    setUserProperties,
    getEventHistory: () => analyticsService.getEventHistory(),
    getCrashHistory: () => analyticsService.getCrashHistory(),
    clearHistory: () => analyticsService.clearHistory(),
    isGAEnabled: analyticsService.getGAEnabled(),
    isCrashlyticsEnabled: analyticsService.getCrashlyticsEnabled(),
    setGAEnabled: (enabled: boolean) => analyticsService.setGAEnabled(enabled),
    setCrashlyticsEnabled: (enabled: boolean) => analyticsService.setCrashlyticsEnabled(enabled),
  };
}
