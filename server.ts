/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

type MultiplayerManagerApi = {
  listPublicRooms: () => unknown[];
  getWorldOverview: () => { onlineCount: number; totalCities: number };
};

async function loadMultiplayerSetup(): Promise<
  ((httpServer: http.Server) => MultiplayerManagerApi) | null
> {
  const bundlePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    'dist-server',
    'multiplayer.mjs'
  );
  if (process.env.NODE_ENV === 'production' && fs.existsSync(bundlePath)) {
    const mod = await import(bundlePath);
    return mod.setupMultiplayerServer;
  }
  try {
    const mod = await import('./server/multiplayer');
    return mod.setupMultiplayerServer;
  } catch {
    if (fs.existsSync(bundlePath)) {
      const mod = await import(bundlePath);
      return mod.setupMultiplayerServer;
    }
    return null;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-4-hydrogen';

const VALID_WEATHERS = new Set(['Sunny', 'Rainy', 'Snowy', 'Stormy']);
const VALID_BUILDINGS = new Set(['None', 'Road', 'Residential', 'Commercial', 'Industrial', 'Park', 'Defense']);
const BUILDING_STATS = [
  { type: 'Road', cost: 10, pop: 0, income: 0 },
  { type: 'Residential', cost: 100, pop: 5, income: 0 },
  { type: 'Commercial', cost: 200, pop: 0, income: 15 },
  { type: 'Industrial', cost: 400, pop: 0, income: 40 },
  { type: 'Park', cost: 50, pop: 1, income: 0 },
  { type: 'Defense', cost: 350, pop: 0, income: 0 },
];

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;
let authFailureCache: { apiKey: string; message: string; status: number; until: number } | null = null;
let lastAuthWarnAt = 0;

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (
    authFailureCache &&
    authFailureCache.apiKey === apiKey &&
    Date.now() < authFailureCache.until
  ) {
    const cachedErr = new Error(authFailureCache.message) as Error & {
      status?: number;
      code?: string;
    };
    cachedErr.status = authFailureCache.status;
    cachedErr.code = 'GEMINI_API_KEY_INVALID';
    throw cachedErr;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

const DEFAULT_UNLOCKED_BUILDINGS = ['Road', 'Residential', 'Commercial', 'Park'];
const PLACEABLE_BUILDINGS = new Set(['Road', 'Residential', 'Commercial', 'Park', 'Industrial', 'Defense']);

function buildGoalSchema(allowedBuildings: string[]) {
  return {
    type: Type.OBJECT,
    properties: {
      description: {
        type: Type.STRING,
        description:
          'A short, creative description of the goal from the perspective of city council or citizens.',
      },
      targetType: {
        type: Type.STRING,
        enum: ['population', 'money', 'building_count'],
        description: 'The metric to track.',
      },
      targetValue: {
        type: Type.INTEGER,
        description: 'The target numeric value to reach.',
      },
      buildingType: {
        type: Type.STRING,
        enum: allowedBuildings,
        description: 'Required if targetType is building_count.',
      },
      reward: {
        type: Type.INTEGER,
        description: 'Monetary reward for completion.',
      },
    },
    required: ['description', 'targetType', 'targetValue', 'reward'],
  };
}

const newsSchema = {
  type: Type.OBJECT,
  properties: {
    text: {
      type: Type.STRING,
      description: 'A one-sentence news headline representing life in the city.',
    },
    type: {
      type: Type.STRING,
      enum: ['positive', 'negative', 'neutral'],
    },
  },
  required: ['text', 'type'],
};

interface ValidatedStats {
  day: number;
  money: number;
  population: number;
  weather: string;
}

function validateStats(raw: unknown): ValidatedStats | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.day !== 'number' ||
    !Number.isFinite(candidate.day) ||
    typeof candidate.money !== 'number' ||
    !Number.isFinite(candidate.money) ||
    typeof candidate.population !== 'number' ||
    !Number.isFinite(candidate.population) ||
    typeof candidate.weather !== 'string' ||
    !VALID_WEATHERS.has(candidate.weather)
  ) {
    return null;
  }
  return {
    day: Math.max(0, Math.floor(candidate.day)),
    money: Math.round(candidate.money),
    population: Math.max(0, Math.round(candidate.population)),
    weather: candidate.weather,
  };
}

function sanitizeUnlockedBuildings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_UNLOCKED_BUILDINGS];
  const filtered = raw.filter(
    (item): item is string => typeof item === 'string' && PLACEABLE_BUILDINGS.has(item)
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : [...DEFAULT_UNLOCKED_BUILDINGS];
}

function getUpstreamErrorDetails(error: unknown): {
  status: number;
  message: string;
  code: string;
  isAuthError: boolean;
} {
  if (error instanceof Error) {
    const anyErr = error as Error & { status?: number; code?: string | number };
    let message = anyErr.message || 'Gemini API request failed.';
    let status =
      typeof anyErr.status === 'number' && anyErr.status >= 400 && anyErr.status < 600
        ? anyErr.status
        : 502;
    let code = typeof anyErr.code === 'string' ? anyErr.code : 'GEMINI_UPSTREAM_ERROR';

    if (message.includes('GEMINI_API_KEY is not configured')) {
      return {
        status: 503,
        message: 'Gemini API key is not configured. Please select a key in Settings > Secrets.',
        code: 'GEMINI_API_KEY_MISSING',
        isAuthError: true,
      };
    }

    if (message.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(message) as {
          error?: { code?: number; message?: string; status?: string };
        };
        if (parsed?.error) {
          if (typeof parsed.error.code === 'number') {
            status = parsed.error.code;
          }
          if (typeof parsed.error.message === 'string' && parsed.error.message) {
            message = parsed.error.message;
          }
          if (typeof parsed.error.status === 'string' && parsed.error.status) {
            code = parsed.error.status;
          }
        }
      } catch {
        // Keep original message if not JSON
      }
    }

    const isAuthError =
      status === 401 ||
      status === 403 ||
      code === 'UNAUTHENTICATED' ||
      code === 'PERMISSION_DENIED' ||
      code === 'GEMINI_API_KEY_INVALID' ||
      /API key not valid|ACCESS_TOKEN_TYPE_UNSUPPORTED|API_KEY_INVALID/i.test(anyErr.message);

    if (isAuthError) {
      const cleanAuthMsg =
        'Gemini API key is not valid or unauthorized. Please check your GEMINI_API_KEY in Settings > Secrets.';
      const currentKey = process.env.GEMINI_API_KEY?.trim() || '';
      if (currentKey && !authFailureCache) {
        authFailureCache = {
          apiKey: currentKey,
          message: cleanAuthMsg,
          status: status === 403 ? 403 : 401,
          until: Date.now() + 30000,
        };
      }
      return {
        status: status === 403 ? 403 : 401,
        message: cleanAuthMsg,
        code: 'GEMINI_API_KEY_INVALID',
        isAuthError: true,
      };
    }

    return { status, message, code, isAuthError: false };
  }
  return {
    status: 502,
    message: 'Unexpected error communicating with Gemini API.',
    code: 'GEMINI_UPSTREAM_ERROR',
    isAuthError: false,
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const setupMultiplayerServer = await loadMultiplayerSetup();
  const multiplayerManager = setupMultiplayerServer ? setupMultiplayerServer(httpServer) : null;
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/rooms', (_req: Request, res: Response) => {
    res.json({ rooms: multiplayerManager ? multiplayerManager.listPublicRooms() : [] });
  });

  app.get('/api/world', (_req: Request, res: Response) => {
    res.json(
      multiplayerManager ? multiplayerManager.getWorldOverview() : { onlineCount: 0, totalCities: 0 }
    );
  });

  app.post('/api/gemini/goal', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }

      const stats = validateStats(body.stats);
      if (!stats) {
        res.status(400).json({ error: 'Invalid city stats payload.' });
        return;
      }

      if (!Array.isArray(body.grid) || body.grid.length > 50) {
        res.status(400).json({ error: 'Invalid city grid payload.' });
        return;
      }

      const cityLevel =
        typeof body.cityLevel === 'number' && Number.isFinite(body.cityLevel)
          ? Math.max(1, Math.floor(body.cityLevel))
          : 1;
      const unlockedBuildings = sanitizeUnlockedBuildings(body.unlockedBuildings);
      const unlockedSet = new Set(unlockedBuildings);
      const filteredBuildingStats = BUILDING_STATS.filter((b) => unlockedSet.has(b.type));

      const counts: Record<string, number> = {};
      for (const row of body.grid) {
        if (!Array.isArray(row) || row.length > 50) {
          res.status(400).json({ error: 'Invalid city grid row.' });
          return;
        }
        for (const tile of row) {
          if (tile && typeof tile === 'object' && !Array.isArray(tile)) {
            const bType = (tile as Record<string, unknown>).buildingType;
            if (typeof bType === 'string' && VALID_BUILDINGS.has(bType)) {
              counts[bType] = (counts[bType] || 0) + 1;
            }
          }
        }
      }

      const language = body.language === 'en' ? 'en' : 'tr';
      const lockedNotes: string[] = [];
      if (!unlockedSet.has('Industrial')) lockedNotes.push('Factory / Industrial (locked)');
      if (!unlockedSet.has('Defense')) lockedNotes.push('Garrison / Defense (locked)');
      if (cityLevel < 2) lockedNotes.push('Elections, World Trade, and Rocky Obstacles (locked)');
      if (cityLevel < 3) lockedNotes.push('Wars and Rival Raids (locked)');

      const context = `
    City Level: ${cityLevel}
    Language: ${language === 'tr' ? 'Turkish' : 'English'}
    Current City Stats:
    Day: ${stats.day}
    Treasury: $${stats.money}
    Population: ${stats.population}
    Weather: ${stats.weather}
    Unlocked Buildings Only: ${unlockedBuildings.join(', ')}
    Locked Features (NEVER MENTION OR REQUEST): ${lockedNotes.join('; ') || 'None'}
    Buildings: ${JSON.stringify(counts)}
    Unlocked Building Stats: ${JSON.stringify(filteredBuildingStats)}
  `;

      const prompt =
        language === 'tr'
          ? `Sen aşamalı bir şehir kurma strateji oyununun Yapay Zeka Şehir Danışmanısın. SADECE açık olan binalara (${unlockedBuildings.join(', ')}) ve mevcut şehir istatistiklerine/hava durumuna (${stats.weather}) dayanarak oyuncu için gerçekçi, kısa vadeli bir görev oluştur. Kilitli bina veya kilitli özelliklerden asla bahsetme. description alanını tamamen doğal, ciddi, stratejik ve olgun bir TÜRKÇE ile yaz (şaka veya çocukça ifadeler olmasın). JSON döndür.`
          : `You are the AI City Advisor for a progressive city-building strategy game. Generate a realistic short-term mission based ONLY on unlocked buildings (${unlockedBuildings.join(', ')}) and current city stats/weather (${stats.weather}). Never mention locked buildings or locked features. Write description in clear, strategic, mature ENGLISH (no jokes or childish tropes). Return JSON.`;

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `${context}\n${prompt}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: buildGoalSchema(unlockedBuildings),
        },
      });

      if (!response.text) {
        res.status(502).json({ error: 'Gemini API boş yanıt döndürdü.' });
        return;
      }

      const goalData = JSON.parse(response.text);
      if (
        goalData.targetType === 'building_count' &&
        (!goalData.buildingType || !unlockedSet.has(goalData.buildingType))
      ) {
        res.status(422).json({ error: 'Oluşturulan görev kilitli bir binaya atıfta bulundu.' });
        return;
      }

      authFailureCache = null;
      res.json({ ...goalData, completed: false });
    } catch (error) {
      const { status, message, code, isAuthError } = getUpstreamErrorDetails(error);
      if (isAuthError) {
        if (Date.now() - lastAuthWarnAt > 30000) {
          lastAuthWarnAt = Date.now();
          console.warn('Gemini API auth notice (/api/gemini/goal):', message);
        }
      } else {
        console.error('Error in /api/gemini/goal:', error);
      }
      res.status(status).json({ error: message, code });
    }
  });

  app.post('/api/gemini/news', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Geçersiz istek gövdesi.' });
        return;
      }

      const stats = validateStats(body.stats);
      if (!stats) {
        res.status(400).json({ error: 'Geçersiz şehir istatistikleri.' });
        return;
      }

      let recentAction: string | null = null;
      if (body.recentAction !== undefined && body.recentAction !== null) {
        if (typeof body.recentAction !== 'string' || !VALID_BUILDINGS.has(body.recentAction)) {
          res.status(400).json({ error: 'Geçersiz recentAction verisi.' });
          return;
        }
        recentAction = body.recentAction;
      }

      const cityLevel =
        typeof body.cityLevel === 'number' && Number.isFinite(body.cityLevel)
          ? Math.max(1, Math.floor(body.cityLevel))
          : 1;
      const unlocksRaw =
        body.unlocks && typeof body.unlocks === 'object' && !Array.isArray(body.unlocks)
          ? (body.unlocks as Record<string, unknown>)
          : {};

      const language = body.language === 'en' ? 'en' : 'tr';
      const lockedFeatures: string[] = [];
      if (!unlocksRaw.industrial) lockedFeatures.push('Factories / Industry');
      if (!unlocksRaw.defense) lockedFeatures.push('Garrisons / Defense');
      if (!unlocksRaw.elections) lockedFeatures.push('Elections / Voting / Council Decrees');
      if (!unlocksRaw.worldTrade) lockedFeatures.push('World Trade Pacts / Neighbor Diplomacy');
      if (!unlocksRaw.worldWar) lockedFeatures.push('Wars / Rival Raids');

      const context = `City Level: ${cityLevel}. Stats - Population: ${stats.population}, Treasury: ${stats.money}, Day: ${stats.day}, Weather: ${stats.weather}. ${recentAction ? `Recent Action: ${recentAction}.` : ''} Locked features (NEVER MENTION): ${lockedFeatures.join(', ') || 'None'}.`;
      const prompt =
        language === 'tr'
          ? `Bu şehirde şu anda açık olan özelliklere (${stats.weather} hava durumu, Yol, Ev, Mağaza, Park${unlocksRaw.industrial ? ', Fabrika' : ''}${unlocksRaw.defense ? ', Garnizon' : ''}) dayanarak ciddi, gerçekçi ve kısa (en fazla 16 kelime) bir şehir haber bülteni yaz. text alanını tamamen doğal ve profesyonel TÜRKÇE olarak üret; şaka, çizgi film mizahı, hayvanlar veya çocukça ifadeler kullanma. Kilitli özelliklerden (${lockedFeatures.join(', ') || 'yok'}) ASLA bahsetme.`
          : `Write a serious, realistic, concise (max 16 words) civic news headline based ONLY on currently unlocked features (${stats.weather} weather, Road, House, Shop, Park${unlocksRaw.industrial ? ', Factory' : ''}${unlocksRaw.defense ? ', Garrison' : ''}). Write text in natural, professional ENGLISH with no jokes, animals, or childish tropes. NEVER mention locked features (${lockedFeatures.join(', ') || 'none'}).`;

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `${context}\n${prompt}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: newsSchema,
        },
      });

      if (!response.text) {
        res.status(502).json({ error: 'Gemini API boş yanıt döndürdü.' });
        return;
      }

      const data = JSON.parse(response.text);
      authFailureCache = null;
      res.json({
        id: Date.now().toString() + Math.random(),
        text: data.text,
        type: data.type,
      });
    } catch (error) {
      const { status, message, code, isAuthError } = getUpstreamErrorDetails(error);
      if (isAuthError) {
        if (Date.now() - lastAuthWarnAt > 30000) {
          lastAuthWarnAt = Date.now();
          console.warn('Gemini API auth notice (/api/gemini/news):', message);
        }
      } else {
        console.error('Error in /api/gemini/news:', error);
      }
      res.status(status).json({ error: message, code });
    }
  });

  // Google Play Digital Asset Links (TWA verification)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const packageName =
      process.env.PLAY_PACKAGE_NAME || 'com.autherion.citybuilder';
    const rawFingerprints = (process.env.PLAY_SHA256_FINGERPRINT || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints:
            rawFingerprints.length > 0
              ? rawFingerprints
              : ['REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT'],
        },
      },
    ]);
  });

  // AdMob authorized seller verification (app-ads.txt)
  app.get('/app-ads.txt', (_req: Request, res: Response) => {
    const rawPubId = (
      process.env.ADMOB_PUBLISHER_ID ||
      process.env.VITE_ADMOB_PUBLISHER_ID ||
      ''
    ).trim();
    const admobEmail =
      process.env.VITE_ADMOB_ACCOUNT_EMAIL || 'yogaproductstop@gmail.com';
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (rawPubId) {
      const normalized = rawPubId.startsWith('pub-') ? rawPubId : `pub-${rawPubId}`;
      res.send(`google.com, ${normalized}, DIRECT, f08c47fec0942fa0\n`);
    } else {
      res.send(
        `# AdMob app-ads.txt for ${admobEmail}\n# Set ADMOB_PUBLISHER_ID=pub-XXXXXXXXXXXXXXXX in your environment to activate.\n`
      );
    }
  });

  // Google Play Store required Privacy Policy URL
  app.get('/privacy-policy', (_req: Request, res: Response) => {
    const contactEmail =
      process.env.VITE_ADMOB_ACCOUNT_EMAIL || 'yogaproductstop@gmail.com';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AUTHERION Gizlilik Politikası</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; max-width: 720px; margin: 0 auto; padding: 32px 20px; line-height: 1.6; }
    h1, h2 { color: #38bdf8; }
    a { color: #7dd3fc; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin-top: 16px; }
  </style>
</head>
<body>
  <h1>AUTHERION Gizlilik Politikası</h1>
  <p>Son güncelleme: ${new Date().toISOString().slice(0, 10)}</p>
  <div class="card">
    <h2>1. Oyun Verileri ve Bulut Kayıtları</h2>
    <p>AUTHERION, şehir ilerlemenizi tarayıcı/uygulama depolamanızda yerel olarak saklar. Google ile giriş yapmayı seçerseniz, şehir kaydınız cihazlar arasında devam edebilmeniz için doğrulanmış hesap kimliğiniz altında Google Firebase Firestore ile güvenli bir şekilde eşitlenir.</p>
    <h2>2. Reklamlar (Google AdMob)</h2>
    <p>AUTHERION, isteğe bağlı ödüllü reklamlar (oyun içi altın ve geçici vergi güçlendiricileri için) ve ara sıra geçiş reklamları göstermek üzere Google AdMob kullanır. Google AdMob, Google Gizlilik Politikası uyarınca cihaz tanımlayıcıları ve tanılama verileri toplayabilir.</p>
    <h2>3. Uygulama İçi Satın Almalar (Google Play Faturalandırma)</h2>
    <p>Android üzerindeki isteğe bağlı uygulama içi altın ve paket satın alımları Google Play Faturalandırma tarafından güvenli bir şekilde işlenir. Ödeme kartı bilgilerinizi toplamıyoruz veya saklamıyoruz.</p>
    <h2>4. Yapay Zeka Şehir Etkinlikleri ve Haberler</h2>
    <p>Dinamik danışman hedefleri ve şehir haber bültenleri oluşturmak için oyun istatistikleri (şehir günü, nüfus ve hava durumu gibi) sunucumuza gönderilir. Yapay zeka istemlerine kişisel e-posta veya ödeme verisi dahil edilmez.</p>
    <h2>5. İletişim ve Veri Silme</h2>
    <p>Gizlilik soruları veya bulut kayıt silme talepleri için <a href="mailto:${contactEmail}">${contactEmail}</a> adresiyle iletişime geçin.</p>
  </div>
</body>
</html>`);
  });

  // Public Google Play & AdMob readiness metadata
  app.get('/api/publish-config', (_req: Request, res: Response) => {
    const pubId = (
      process.env.ADMOB_PUBLISHER_ID ||
      process.env.VITE_ADMOB_PUBLISHER_ID ||
      ''
    ).trim();
    const sha256 = (process.env.PLAY_SHA256_FINGERPRINT || '').trim();
    res.json({
      packageName: process.env.PLAY_PACKAGE_NAME || 'com.autherion.citybuilder',
      admobEmail:
        process.env.VITE_ADMOB_ACCOUNT_EMAIL || 'yogaproductstop@gmail.com',
      hasPublisherId: Boolean(pubId),
      hasSha256Fingerprint: Boolean(sha256),
      privacyPolicyPath: '/privacy-policy',
      assetLinksPath: '/.well-known/assetlinks.json',
      appAdsTxtPath: '/app-ads.txt',
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.join(distPath, 'index.html'));
      } else {
        next();
      }
    });
  } else {
    const viteNoHmrClient = `const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
const cspNonce = "document" in globalThis ? document.querySelector("meta[property=csp-nonce]")?.nonce : undefined;
let lastInsertedStyle;

export function updateStyle(id, content) {
  if (!("document" in globalThis)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) {
      style.setAttribute("nonce", cspNonce);
    }
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  if (!("document" in globalThis)) return;
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptDeps() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") {
    return url;
  }
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}

export class ErrorOverlay {
  constructor() {}
  close() {}
}
`;
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(viteNoHmrClient);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
