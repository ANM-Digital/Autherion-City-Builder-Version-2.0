import { analyticsService } from '../analytics';

export interface NotificationPayload {
  id: string;
  title: string;
  body: string;
  category: 'daily_reward' | 'construction' | 'event' | 'store' | 'gift' | 'reminder';
  timestamp: number;
}

export class NotificationService {
  private static instance: NotificationService;
  private permission: NotificationPermission = 'default';
  private notificationsEnabled: boolean = true;
  private receivedLog: NotificationPayload[] = [];

  private constructor() {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      this.permission = Notification.permission;
    }
  }

  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  public setNotificationsEnabled(enabled: boolean) {
    this.notificationsEnabled = enabled;
  }

  public getNotificationsEnabled(): boolean {
    return this.notificationsEnabled;
  }

  public getPermissionStatus(): NotificationPermission {
    return this.permission;
  }

  /**
   * Requests permission for notifications
   */
  public async requestPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      console.warn("Notifications not supported in this environment");
      return false;
    }

    analyticsService.trackEvent('purchase_started', { item_type: 'push_permission_prompt' });

    try {
      const result = await Notification.requestPermission();
      this.permission = result;
      
      if (result === 'granted') {
        analyticsService.trackEvent('push_permission_granted');
        analyticsService.trackEvent('purchase_completed', { item_type: 'push_permission_prompt', result: 'granted' });
        
        // Show test greeting notification
        this.triggerLocalNotification(
          "AUTHERION Bildirimleri Aktif!",
          "Tamamlanan inşaatlar, günlük ödüller ve etkinlikler için sizi bilgilendireceğiz!",
          'gift'
        );
        return true;
      } else {
        analyticsService.trackEvent('push_permission_denied');
        analyticsService.trackEvent('purchase_failed', { item_type: 'push_permission_prompt', reason: 'user_denied' });
        return false;
      }
    } catch (e: any) {
      analyticsService.logCrash('non-fatal', `Permission request crashed: ${e.message}`);
      return false;
    }
  }

  /**
   * Triggers a live notification or simulated push on screen
   */
  public triggerLocalNotification(title: string, body: string, category: NotificationPayload['category']) {
    if (!this.notificationsEnabled) {
      console.warn("[NotificationService] Notifications are disabled in developer settings.");
      return;
    }

    const payload: NotificationPayload = {
      id: 'notif_' + Math.random().toString(36).substring(2, 9),
      title,
      body,
      category,
      timestamp: Date.now()
    };

    this.receivedLog.unshift(payload);
    if (this.receivedLog.length > 30) {
      this.receivedLog.pop();
    }

    analyticsService.trackEvent('notification_received', { title, category });

    // Try raising HTML5 native notification if granted
    if (this.permission === 'granted' && typeof window !== 'undefined' && 'Notification' in window) {
      try {
        new Notification(title, {
          body,
          icon: '/favicon.ico',
        });
      } catch (e) {
        console.warn("Native Notification raise failed. Displaying simulated alert in console.", e);
      }
    } else {
      console.log(`[Simulated Push Notification] [${category.toUpperCase()}] ${title}: ${body}`);
    }
  }

  /**
   * Helper push channels
   */
  public pushDailyRewardReady() {
    this.triggerLocalNotification(
      "🎁 Günlük Ödüller Seni Bekliyor!",
      "Seri altınlarını ve premium mücevherlerini almak için hemen giriş yap!",
      'daily_reward'
    );
  }

  public pushConstructionComplete(buildingName: string, buildingType?: string) {
    const body =
      buildingType === 'Residential'
        ? `Yeni ${buildingName} tamamlandı! Vatandaşlar taşınmaya başlıyor.`
        : buildingType === 'Road'
          ? `Yeni ${buildingName} döşendi ve şehir trafiğine açıldı.`
          : buildingType === 'Park'
            ? `Yeni ${buildingName} açıldı! Vatandaşlar yeşil alanın tadını çıkarıyor.`
            : `Yeni ${buildingName} tamamlandı ve AUTHERION’da aktif.`;
    this.triggerLocalNotification(
      "🏗️ İnşaat Tamamlandı!",
      body,
      'construction'
    );
  }

  public pushSeasonEventAlert(eventName: string) {
    this.triggerLocalNotification(
      "🎉 Yeni Sezon Etkinliği Yayında!",
      `"${eventName}" etkinliği başladı! İki kat gelir güçlendiricilerini görmek için dokunun.`,
      'event'
    );
  }

  public pushSpecialPromotion(promoName: string, discountPct: number) {
    this.triggerLocalNotification(
      "💎 Sınırlı İndirim Paketi!",
      `Sadece bugüne özel "${promoName}" paketinde %${discountPct} indirim fırsatını yakalayın!`,
      'store'
    );
  }

  public pushInactiveReminder() {
    this.triggerLocalNotification(
      "🏙️ Vatandaşların Seni Özledi!",
      "AUTHERION harika bir Belediye Başkanına ihtiyaç duyuyor. Gökyüzü imparatorluğunu büyütmek için geri dön!",
      'reminder'
    );
  }

  public getReceivedLogs(): NotificationPayload[] {
    return this.receivedLog;
  }

  public clearLogs() {
    this.receivedLog = [];
  }
}

export const notificationService = NotificationService.getInstance();
