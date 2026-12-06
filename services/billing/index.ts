import { analyticsService } from '../analytics';
import { economyService } from '../economy';

export interface PurchasableProduct {
  id: string;
  name: string;
  description: string;
  priceUSD: number;
  type: 'coins' | 'gems' | 'bundle' | 'decoration' | 'membership' | 'pass';
  rewards: {
    coins?: number;
    gems?: number;
    materials?: number;
    vip?: boolean;
    pass?: boolean;
  };
}

export const PRODUCT_CATALOG: PurchasableProduct[] = [
  {
    id: 'coins_pack_small',
    name: 'Küçük Altın Paketi',
    description: 'İnşaatlar için hızlı bir nakit desteği alın',
    priceUSD: 0.99,
    type: 'coins',
    rewards: { coins: 2000 }
  },
  {
    id: 'coins_pack_medium',
    name: 'Orta Altın Paketi',
    description: 'Sağlam bir hazine temeli oluşturun',
    priceUSD: 4.99,
    type: 'coins',
    rewards: { coins: 12000 }
  },
  {
    id: 'coins_pack_large',
    name: 'Büyük Altın Paketi',
    description: 'İmparatorluğunuz için devasa bir altın kasası',
    priceUSD: 9.99,
    type: 'coins',
    rewards: { coins: 30000 }
  },
  {
    id: 'gems_pack_small',
    name: 'Küçük Mücevher Paketi',
    description: 'Parlak premium mücevherlerden oluşan küçük bir kese',
    priceUSD: 1.99,
    type: 'gems',
    rewards: { gems: 150 }
  },
  {
    id: 'gems_pack_large',
    name: 'Büyük Mücevher Paketi',
    description: 'Mücevherlerle dolu parlayan bir sandık',
    priceUSD: 19.99,
    type: 'gems',
    rewards: { gems: 2000 }
  },
  {
    id: 'starter_bundle',
    name: 'Başlangıç Paketi',
    description: 'Yeni belediye başkanları için harika değer paketi',
    priceUSD: 2.99,
    type: 'bundle',
    rewards: { coins: 5000, gems: 250 }
  },
  {
    id: 'builder_bundle',
    name: 'İnşaatçı Paketi',
    description: 'Ekstra malzemelerle inşaatları hızlandırın',
    priceUSD: 5.99,
    type: 'bundle',
    rewards: { coins: 10000, gems: 500, materials: 100 }
  },
  {
    id: 'mayor_bundle',
    name: 'Başkan Paketi',
    description: 'Şehrinizi hızla büyütmek için üst düzey güç paketi',
    priceUSD: 14.99,
    type: 'bundle',
    rewards: { coins: 35000, gems: 1500, materials: 250, vip: true }
  },
  {
    id: 'premium_decoration_pack',
    name: 'Premium Dekorasyon Paketi',
    description: 'Altın heykeller ve özel park süslemelerini açın',
    priceUSD: 3.99,
    type: 'decoration',
    rewards: { gems: 100 }
  },
  {
    id: 'legendary_building_pack',
    name: 'Efsanevi Bina Paketi',
    description: 'Fütüristik Füzyon Enerji Merkezinin kilidini açar',
    priceUSD: 7.99,
    type: 'decoration',
    rewards: { coins: 15000, gems: 500 }
  },
  {
    id: 'vip_membership',
    name: 'VIP Üyelik (Aylık)',
    description: 'Sürekli güçlendirmeler, 2x günlük ödüller ve VIP rozeti kazanın',
    priceUSD: 4.99,
    type: 'membership',
    rewards: { vip: true }
  },
  {
    id: 'season_pass',
    name: 'AUTHERION Sezon Bileti',
    description: 'Etkinliklerde ikincil kademe ödüllerini ve güçlendirmeleri açar',
    priceUSD: 9.99,
    type: 'pass',
    rewards: { pass: true, gems: 300 }
  }
];

interface DigitalGoodsService {
  getDetails: (itemIds: string[]) => Promise<{ itemId: string; title: string; price: { value: string; currency: string } }[]>;
  consume?: (purchaseToken: string) => Promise<void>;
}

declare global {
  interface Window {
    getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
    AndroidBilling?: {
      purchase?: (productId: string) => Promise<boolean> | boolean;
    };
  }
}

export interface BillingProvider {
  name: string;
  initialize(): Promise<void>;
  purchase(productId: string): Promise<boolean>;
}

// 1. Stripe (Web Platform)
export class StripeWebProvider implements BillingProvider {
  public name = "Stripe Web Payments";

  public async initialize(): Promise<void> {
    console.log("[Stripe] Initializing stripe.js client libraries...");
  }

  public async purchase(productId: string): Promise<boolean> {
    console.log(`[Stripe] Creating checkout session for: ${productId}`);
    // Simulate payment loading
    await new Promise(resolve => setTimeout(resolve, 1500));
    console.log(`[Stripe] Checkout success for ${productId}!`);
    return true;
  }
}

// 2. Google Play Billing (Android App / TWA Digital Goods API)
export class PlayBillingProvider implements BillingProvider {
  public name = "Google Play Billing";
  private digitalGoodsService: DigitalGoodsService | null = null;

  public async initialize(): Promise<void> {
    if (typeof window !== 'undefined' && typeof window.getDigitalGoodsService === 'function') {
      try {
        this.digitalGoodsService = await window.getDigitalGoodsService('https://play.google.com/billing');
      } catch (e) {
        console.warn('[PlayBilling] Digital Goods API unavailable in current browser context:', e);
      }
    }
  }

  public async purchase(productId: string): Promise<boolean> {
    // 1. Native Android WebView / Capacitor Billing bridge
    if (typeof window !== 'undefined' && window.AndroidBilling?.purchase) {
      const ok = await window.AndroidBilling.purchase(productId);
      return Boolean(ok);
    }

    // 2. Google Play Trusted Web Activity (TWA) Digital Goods + PaymentRequest API
    if (this.digitalGoodsService && typeof window !== 'undefined' && typeof window.PaymentRequest === 'function') {
      try {
        const details = await this.digitalGoodsService.getDetails([productId]);
        if (!details || details.length === 0) {
          throw new Error(`SKU "${productId}" is not configured in Google Play Console.`);
        }
        const request = new PaymentRequest(
          [
            {
              supportedMethods: 'https://play.google.com/billing',
              data: { sku: productId },
            },
          ],
          {
            total: {
              label: details[0].title || productId,
              amount: {
                currency: details[0].price?.currency || 'USD',
                value: details[0].price?.value || '0.99',
              },
            },
          }
        );
        const paymentResponse = await request.show();
        const token = (paymentResponse.details as { purchaseToken?: string } | undefined)?.purchaseToken;
        if (token && this.digitalGoodsService.consume) {
          await this.digitalGoodsService.consume(token);
        }
        await paymentResponse.complete('success');
        return true;
      } catch (err) {
        console.error('[PlayBilling] PaymentRequest failed:', err);
        return false;
      }
    }

    // 3. Local test simulation fallback when outside Play Store TWA/APK
    await new Promise(resolve => setTimeout(resolve, 1000));
    return true;
  }
}

// 3. Apple StoreKit (iOS Platform)
export class StoreKitProvider implements BillingProvider {
  public name = "Apple StoreKit";

  public async initialize(): Promise<void> {
    console.log("[StoreKit] Checking Apple StoreKit payment queue status...");
  }

  public async purchase(productId: string): Promise<boolean> {
    console.log(`[StoreKit] Requesting payment queue transaction for: ${productId}`);
    await new Promise(resolve => setTimeout(resolve, 1400));
    return true;
  }
}

function isGooglePlayContext(): boolean {
  if (typeof window === 'undefined') return false;
  const fromPlayReferrer = typeof document !== 'undefined' && document.referrer.includes('android-app://');
  const hasDigitalGoods = typeof window.getDigitalGoodsService === 'function';
  const isCapacitorAndroid = window.Capacitor?.getPlatform?.() === 'android';
  const hasNativeBridge = Boolean(window.AndroidBilling);
  return fromPlayReferrer || hasDigitalGoods || isCapacitorAndroid || hasNativeBridge;
}

export class BillingService {
  private static instance: BillingService;
  private currentProvider: BillingProvider;
  private purchasedProductIds: string[] = [];

  private constructor() {
    this.currentProvider = isGooglePlayContext()
      ? new PlayBillingProvider()
      : new StripeWebProvider();
    void this.currentProvider.initialize();
    this.loadPurchases();
  }

  public static getInstance(): BillingService {
    if (!BillingService.instance) {
      BillingService.instance = new BillingService();
    }
    return BillingService.instance;
  }

  private loadPurchases() {
    try {
      const saved = localStorage.getItem('autherion_purchases');
      if (saved) {
        this.purchasedProductIds = JSON.parse(saved);
      }
    } catch (e) {
      console.warn("Failed to load purchases", e);
    }
  }

  private savePurchases() {
    localStorage.setItem('autherion_purchases', JSON.stringify(this.purchasedProductIds));
  }

  public setProvider(providerType: 'stripe' | 'googleplay' | 'storekit') {
    switch (providerType) {
      case 'googleplay':
        this.currentProvider = new PlayBillingProvider();
        break;
      case 'storekit':
        this.currentProvider = new StoreKitProvider();
        break;
      case 'stripe':
      default:
        this.currentProvider = new StripeWebProvider();
        break;
    }
    void this.currentProvider.initialize();
    console.log(`[BillingService] Active billing engine swapped to: ${this.currentProvider.name}`);
  }

  public getActiveProviderName(): string {
    return this.currentProvider.name;
  }

  public getPurchasedIds(): string[] {
    return this.purchasedProductIds;
  }

  public async buyProduct(productId: string): Promise<boolean> {
    const product = PRODUCT_CATALOG.find(p => p.id === productId);
    if (!product) {
      analyticsService.logCrash('loading', `Product not found in catalog: ${productId}`);
      return false;
    }

    analyticsService.trackEvent('purchase_started', { 
      product_id: productId, 
      price: product.priceUSD,
      provider: this.currentProvider.name 
    });

    try {
      const success = await this.currentProvider.purchase(productId);
      if (success) {
        // Award the items in our game economy!
        const r = product.rewards;
        if (r.coins) {
          economyService.addCoins(r.coins, 'iap_' + productId);
        }
        if (r.gems) {
          economyService.addGems(r.gems, 'iap_' + productId);
        }
        if (r.materials) {
          const currentEco = economyService.getState();
          economyService.setState({
            resources: {
              ...currentEco.resources,
              materials: currentEco.resources.materials + (r.materials || 0)
            }
          });
        }
        
        // Track permanent items
        if (product.type === 'decoration' || product.type === 'membership' || product.type === 'pass' || product.id.includes('bundle')) {
          if (!this.purchasedProductIds.includes(productId)) {
            this.purchasedProductIds.push(productId);
            this.savePurchases();
          }
        }

        analyticsService.trackEvent('purchase_completed', { 
          product_id: productId, 
          price: product.priceUSD, 
          type: product.type 
        });

        return true;
      } else {
        analyticsService.trackEvent('purchase_failed', { product_id: productId, reason: 'cancelled_by_user' });
        return false;
      }
    } catch (e: any) {
      analyticsService.logCrash('network', `Transaction purchase failed: ${e.message}`);
      analyticsService.trackEvent('purchase_failed', { product_id: productId, reason: 'error', error: e.message });
      return false;
    }
  }

  public isVIP(): boolean {
    return this.purchasedProductIds.includes('vip_membership') || this.purchasedProductIds.includes('mayor_bundle');
  }

  public isSeasonPassOwned(): boolean {
    return this.purchasedProductIds.includes('season_pass');
  }

  public resetPurchases() {
    this.purchasedProductIds = [];
    this.savePurchases();
  }
}

export const billingService = BillingService.getInstance();
