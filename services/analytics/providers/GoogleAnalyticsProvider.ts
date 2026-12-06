import { AnalyticsProvider } from '@/types/analytics';

declare global {
  interface Window {
    dataLayer: any[];
    gtag: (...args: any[]) => void;
  }
}

export class GoogleAnalyticsProvider implements AnalyticsProvider {
  public name = 'Google Analytics 4';
  private measurementId: string;
  private initialized = false;

  constructor(measurementId?: string) {
    this.measurementId = measurementId || (import.meta.env.VITE_GA_MEASUREMENT_ID as string) || 'G-XXXXXXXXXX';
  }

  public async initialize(): Promise<void> {
    if (this.initialized) return;

    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function (...args: any[]) {
        window.dataLayer.push(args);
      };

      const scriptId = 'google-analytics-gtag';
      if (!document.getElementById(scriptId) && this.measurementId && this.measurementId !== 'G-XXXXXXXXXX') {
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${this.measurementId}`;
        document.head.appendChild(script);
      }

      window.gtag('js', new Date());
      window.gtag('config', this.measurementId, {
        send_page_view: true,
        cookie_flags: 'SameSite=None;Secure'
      });

      this.initialized = true;
      console.log(`[GA4] Initialized with Measurement ID: ${this.measurementId}`);
    } catch (error) {
      console.error('[GA4] Failed to initialize Google Analytics:', error);
    }
  }

  public trackEvent(name: string, params?: Record<string, any>): void {
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', name, params);
      console.log(`[GA4] Tracked Event: "${name}"`, params || '');
    } else {
      console.warn(`[GA4] Cannot track event "${name}" - GA4 not initialized or gtag not available.`);
    }
  }

  public setUserId(userId: string): void {
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('config', this.measurementId, {
        'user_id': userId
      });
      console.log(`[GA4] User ID set to: ${userId}`);
    }
  }

  public setUserProperties(properties: Record<string, any>): void {
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('set', 'user_properties', properties);
      console.log('[GA4] User Properties set:', properties);
    }
  }
}
