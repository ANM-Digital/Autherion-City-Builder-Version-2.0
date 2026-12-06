/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ActivePolicy,
  AgeTechId,
  AIGoal,
  BuildingType,
  CityEventChoice,
  CityEventDilemma,
  CityNotification,
  CityStats,
  ElectionFactionId,
  ElectionResult,
  Grid,
  HistoryRecord,
  LandmarkId,
  MultiplayerChatMessage,
  MultiplayerMode,
  MultiplayerRoomSnapshot,
  MultiplayerVisibility,
  NeighborCity,
  NewsItem,
  NotificationEnvironment,
  TileData,
  WeatherType,
  WorldCitySummary,
} from './types';
import {
  ACRES_PER_HOUSE_AREA,
  BUILDINGS,
  COST_PER_10_ACRES,
  DILEMMA_JITTER_DAYS,
  DILEMMA_MIN_INTERVAL_DAYS,
  ELECTION_TERM_DAYS,
  GRID_SIZE,
  INITIAL_DILEMMA_DELAY_DAYS,
  LANDMARK_POPULATION_THRESHOLD,
  MAX_PURCHASABLE_ACRES,
  MIN_PURCHASABLE_ACRES,
  NEW_LAND_MIN_LEVEL,
  NEW_LAND_MIN_POPULATION,
  NEW_LAND_PLOT_COORDS,
  TICK_RATE_MS,
  createInitialNeighbors,
  getAgeBonuses,
  getAgeTechnologies,
  getBuildings,
  getCityDilemmas,
  getElectionCandidates,
  getLandmarkCatalog,
  getLevelModifiers,
  getLevelObjectives,
  getScaledBuildingCost,
  getUnlockStatus,
  getWeathers,
  hasLockedFeatureReference,
  localizeNeighborDisplay,
} from './constants';
import {
  computeCitizenApproval,
  computeCityDefense,
  computeDailyEconomy,
  countBuiltTiles,
  createInitialGrid,
  getAdjacentTiles,
  getAllCityTiles,
  getEffectiveHouseCapacity,
} from './shared/cityEngine';
import IsoMap from './components/IsoMap';
import UIOverlay from './components/UIOverlay';
import StartScreen from './components/StartScreen';
import { CityAnalytics } from './components/CityAnalytics';
import { WorldModal } from './components/WorldModal';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import {
  ConnectionStatus,
  RemoteCursorState,
  getOrCreatePlayerToken,
  multiplayerClient,
} from './services/multiplayer';
import {
  generateCityGoal,
  generateNewsEvent,
  getLastGeminiError,
  resetGeminiErrorCooldown,
} from './services/geminiService';
import { soundManager } from './services/soundManager';

import { analyticsService } from './services/analytics';
import { economyService } from './services/economy';
import { billingService } from './services/billing';
import { storageService } from './services/storage';
import { adService, AdPresentationRequest } from './services/ads';
import { Language, pickLang, useLanguage } from './services/i18n';

import { GameStore } from './components/GameStore';
import { AdMobOverlayModal } from './components/AdMobOverlayModal';
import { OfflineIndicator } from './components/PWAInstallButton';

// Shared simulation functions are imported from ./shared/cityEngine

const computeProjectedSupport = (
  grid: Grid,
  approval: number,
  extraLandTiles: TileData[] = []
): Record<ElectionFactionId, number> => {
  let parks = 0;
  let com = 0;
  let ind = 0;
  let def = 0;

  for (const tile of getAllCityTiles(grid, extraLandTiles)) {
    if (tile.buildingType === BuildingType.Park) parks++;
    else if (tile.buildingType === BuildingType.Commercial) com++;
    else if (tile.buildingType === BuildingType.Industrial) ind++;
    else if (tile.buildingType === BuildingType.Defense) def++;
  }

  const greenRaw = 25 + parks * 6 + Math.max(0, approval - 50) * 0.25;
  const commerceRaw = 25 + com * 6;
  const industryRaw = 25 + (ind + def * 2) * 5;
  const total = greenRaw + commerceRaw + industryRaw;

  const green = Math.round((greenRaw / total) * 100);
  const commerce = Math.round((commerceRaw / total) * 100);
  const industry = Math.max(0, 100 - green - commerce);

  return { green, commerce, industry };
};

function App() {
  const { lang } = useLanguage();
  const langRef = useRef<Language>(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  // --- Game State ---
  const [gameStarted, setGameStarted] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiError, setAiError] = useState<string | null>(null);

  const [cityLevel, setCityLevel] = useState<number>(1);
  const [grid, setGrid] = useState<Grid>(() => createInitialGrid(1));
  const [researchedTechs, setResearchedTechs] = useState<AgeTechId[]>([]);
  const [purchasedAcres, setPurchasedAcres] = useState<number>(0);
  const [extraLandTiles, setExtraLandTiles] = useState<TileData[]>([]);
  const [requestedLandmarks, setRequestedLandmarks] = useState<LandmarkId[]>([]);
  const [stats, setStats] = useState<CityStats>({
    money: economyService.getState().coins,
    population: 20,
    day: 1,
    weather: WeatherType.Sunny,
  });
  const [selectedTool, setSelectedTool] = useState<BuildingType>(BuildingType.Road);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [showAnalytics, setShowAnalytics] = useState(false);

  // --- Elections, Trade/War & Level States ---
  const [daysUntilElection, setDaysUntilElection] = useState<number>(ELECTION_TERM_DAYS);
  const [activePolicy, setActivePolicy] = useState<ActivePolicy | null>(null);
  const [lastElectionResult, setLastElectionResult] = useState<ElectionResult | null>(null);
  const [isElectionDay, setIsElectionDay] = useState<boolean>(false);

  const [neighbors, setNeighbors] = useState<NeighborCity[]>(() => createInitialNeighbors(1));
  const [militiaBonus, setMilitiaBonus] = useState<number>(0);
  const [warsWon, setWarsWon] = useState<number>(0);
  const [showWorld, setShowWorld] = useState<boolean>(false);

  const [levelCompletedReady, setLevelCompletedReady] = useState<boolean>(false);

  // Speed, Audio, Dilemmas & Top-Bar Notifications Board
  const [gameSpeed, setGameSpeed] = useState<0 | 1 | 2 | 3>(1);
  const [isMuted, setIsMuted] = useState<boolean>(() => soundManager.isMuted());
  const [activeDilemma, setActiveDilemma] = useState<CityEventDilemma | null>(null);
  const [dilemmaApprovalMod, setDilemmaApprovalMod] = useState<number>(0);
  const [cityNotifications, setCityNotifications] = useState<CityNotification[]>([]);
  const [notificationsPausedUntil, setNotificationsPausedUntil] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem('autherion_notifications_paused_until');
      if (!raw) return null;
      const parsed = Number(raw);
      if (parsed === -1) return -1;
      if (Number.isFinite(parsed) && parsed > Date.now()) return parsed;
      localStorage.removeItem('autherion_notifications_paused_until');
      return null;
    } catch {
      return null;
    }
  });

  // Store & Ad Presentation states (Developer & Editorial tools are locked in shared mode)
  const [showStore, setShowStore] = useState(false);
  const [pendingAdRequest, setPendingAdRequest] =
    useState<AdPresentationRequest | null>(null);
  const [stateNonce, setStateNonce] = useState(0);

  useEffect(() => {
    adService.registerWebAdPresenter((req) => {
      setPendingAdRequest(req);
    });
    return () => {
      adService.registerWebAdPresenter(null);
    };
  }, []);

  const triggerStateNonce = useCallback(() => {
    setStateNonce((prev) => prev + 1);
    setStats((prev) => ({
      ...prev,
      money: economyService.getState().coins,
    }));
  }, []);

  // --- Multiplayer State (Global World & Co-op Rooms) ---
  const [multiplayerMode, setMultiplayerMode] = useState<MultiplayerMode>('none');
  const [showMultiplayerLobby, setShowMultiplayerLobby] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(new URLSearchParams(window.location.search).get('room'));
  });
  const [initialInviteRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('room');
    return raw ? raw.trim().toUpperCase() : null;
  });
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [mpLobbyError, setMpLobbyError] = useState<string | null>(null);
  const [isMpConnecting, setIsMpConnecting] = useState(false);
  const [coopRoomSnapshot, setCoopRoomSnapshot] = useState<MultiplayerRoomSnapshot | null>(null);
  const [coopPlayerId, setCoopPlayerId] = useState<string | null>(null);
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursorState[]>([]);
  const [worldMe, setWorldMe] = useState<WorldCitySummary | null>(null);
  const [worldCities, setWorldCities] = useState<WorldCitySummary[]>([]);
  const [mpChat, setMpChat] = useState<MultiplayerChatMessage[]>([]);
  const [hasWorldSave, setHasWorldSave] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return Boolean(localStorage.getItem('autherion_world_save'));
    } catch {
      return false;
    }
  });

  // --- Local Save State ---
  const [hasSave, setHasSave] = useState(false);
  const lastSavedDayRef = useRef<number>(0);

  // --- AI State ---
  const [currentGoal, setCurrentGoal] = useState<AIGoal | null>(null);
  const [isGeneratingGoal, setIsGeneratingGoal] = useState(false);
  const [newsFeed, setNewsFeed] = useState<NewsItem[]>([]);

  // Derived gameplay metrics & progressive Age unlocks
  const levelObjectives = useMemo(() => getLevelObjectives(cityLevel, lang), [cityLevel, lang]);
  const builtTileCount = useMemo(
    () => countBuiltTiles(grid, extraLandTiles),
    [grid, extraLandTiles]
  );
  const hasIndustrialTile = useMemo(
    () =>
      getAllCityTiles(grid, extraLandTiles).some(
        (t) => t.buildingType === BuildingType.Industrial
      ),
    [grid, extraLandTiles]
  );
  const unlocks = useMemo(() => {
    const base = getUnlockStatus(cityLevel, stats.population, stats.day);
    return {
      ...base,
      industrial: base.industrial || hasIndustrialTile,
    };
  }, [cityLevel, stats.population, stats.day, hasIndustrialTile]);

  const activePlayerTradesCount = useMemo(
    () =>
      multiplayerMode === 'world'
        ? worldCities.filter((c) => c.relationWithMe.status === 'trade_active').length
        : 0,
    [multiplayerMode, worldCities]
  );
  const activePlayerWarsCount = useMemo(
    () =>
      multiplayerMode === 'world'
        ? worldCities.filter((c) => c.relationWithMe.status === 'war').length
        : 0,
    [multiplayerMode, worldCities]
  );

  const cityDefense = useMemo(
    () =>
      computeCityDefense(
        grid,
        cityLevel,
        activePolicy,
        militiaBonus,
        researchedTechs,
        extraLandTiles,
        requestedLandmarks
      ),
    [
      grid,
      cityLevel,
      activePolicy,
      militiaBonus,
      researchedTechs,
      extraLandTiles,
      requestedLandmarks,
    ]
  );
  const approval = useMemo(
    () =>
      computeCitizenApproval(
        grid,
        stats.weather,
        neighbors,
        activePolicy,
        dilemmaApprovalMod,
        researchedTechs,
        extraLandTiles,
        requestedLandmarks,
        activePlayerTradesCount
      ),
    [
      grid,
      stats.weather,
      neighbors,
      activePolicy,
      dilemmaApprovalMod,
      researchedTechs,
      extraLandTiles,
      requestedLandmarks,
      activePlayerTradesCount,
    ]
  );
  const projectedSupport = useMemo(
    () => computeProjectedSupport(grid, approval, extraLandTiles),
    [grid, approval, extraLandTiles]
  );
  const dailyEconomy = useMemo(
    () =>
      computeDailyEconomy(
        grid,
        cityLevel,
        stats.weather,
        neighbors,
        activePolicy,
        researchedTechs,
        extraLandTiles,
        requestedLandmarks,
        multiplayerMode === 'coop' ? 1 : economyService.getIncomeMultiplier(),
        activePlayerTradesCount
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      grid,
      cityLevel,
      stats.weather,
      neighbors,
      activePolicy,
      researchedTechs,
      extraLandTiles,
      requestedLandmarks,
      activePlayerTradesCount,
      multiplayerMode,
      stateNonce,
    ]
  );
  const activeWarsCount = useMemo(
    () => neighbors.filter((n) => n.atWar).length + activePlayerWarsCount,
    [neighbors, activePlayerWarsCount]
  );
  const activeTradeCount = useMemo(
    () => neighbors.filter((n) => n.tradeActive && !n.atWar).length + activePlayerTradesCount,
    [neighbors, activePlayerTradesCount]
  );

  // Refs for intervals
  const gridRef = useRef(grid);
  const researchedTechsRef = useRef(researchedTechs);
  const purchasedAcresRef = useRef(purchasedAcres);
  const extraLandTilesRef = useRef(extraLandTiles);
  const requestedLandmarksRef = useRef(requestedLandmarks);
  const statsRef = useRef(stats);
  const goalRef = useRef(currentGoal);
  const aiEnabledRef = useRef(aiEnabled);
  const historyRef = useRef(history);
  const newsFeedRef = useRef(newsFeed);
  const cityLevelRef = useRef(cityLevel);
  const activePolicyRef = useRef(activePolicy);
  const neighborsRef = useRef(neighbors);
  const militiaBonusRef = useRef(militiaBonus);
  const daysUntilElectionRef = useRef(daysUntilElection);
  const dilemmaApprovalModRef = useRef(dilemmaApprovalMod);
  const isElectionDayRef = useRef(isElectionDay);
  const activeDilemmaRef = useRef(activeDilemma);
  const levelCompletedReadyRef = useRef(levelCompletedReady);
  const nextDilemmaDayRef = useRef<number>(INITIAL_DILEMMA_DELAY_DAYS);
  const nextNewsDayRef = useRef<number>(12);
  const lastDilemmaIdRef = useRef<string | null>(null);
  const lastNoticeDedupeRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const isPausedRef = useRef(false);
  const prevUnlocksRef = useRef(unlocks);
  const shownHintsRef = useRef<Set<string>>(new Set());

  useEffect(() => { gridRef.current = grid; }, [grid]);
  useEffect(() => { researchedTechsRef.current = researchedTechs; }, [researchedTechs]);
  useEffect(() => { purchasedAcresRef.current = purchasedAcres; }, [purchasedAcres]);
  useEffect(() => { extraLandTilesRef.current = extraLandTiles; }, [extraLandTiles]);
  useEffect(() => { requestedLandmarksRef.current = requestedLandmarks; }, [requestedLandmarks]);
  useEffect(() => { statsRef.current = stats; }, [stats]);
  useEffect(() => { goalRef.current = currentGoal; }, [currentGoal]);
  useEffect(() => { aiEnabledRef.current = aiEnabled; }, [aiEnabled]);
  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => { newsFeedRef.current = newsFeed; }, [newsFeed]);
  useEffect(() => { cityLevelRef.current = cityLevel; }, [cityLevel]);
  useEffect(() => { activePolicyRef.current = activePolicy; }, [activePolicy]);
  useEffect(() => { neighborsRef.current = neighbors; }, [neighbors]);
  useEffect(() => { militiaBonusRef.current = militiaBonus; }, [militiaBonus]);
  useEffect(() => { daysUntilElectionRef.current = daysUntilElection; }, [daysUntilElection]);
  useEffect(() => { dilemmaApprovalModRef.current = dilemmaApprovalMod; }, [dilemmaApprovalMod]);
  useEffect(() => { isElectionDayRef.current = isElectionDay; }, [isElectionDay]);
  useEffect(() => { activeDilemmaRef.current = activeDilemma; }, [activeDilemma]);
  useEffect(() => { levelCompletedReadyRef.current = levelCompletedReady; }, [levelCompletedReady]);
  useEffect(() => {
    isPausedRef.current = gameSpeed === 0;
  }, [gameSpeed]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('autherion_save');
      if (saved) setHasSave(true);
    } catch (e) {
      console.error('Failed to check localStorage:', e);
    }
  }, []);

  const prevGoalCompletedRef = useRef(false);
  const notificationsPausedUntilRef = useRef<number | null>(notificationsPausedUntil);

  useEffect(() => {
    notificationsPausedUntilRef.current = notificationsPausedUntil;
    try {
      if (notificationsPausedUntil === null) {
        localStorage.removeItem('autherion_notifications_paused_until');
      } else {
        localStorage.setItem(
          'autherion_notifications_paused_until',
          String(notificationsPausedUntil)
        );
      }
    } catch {
      // Ignore storage errors
    }
  }, [notificationsPausedUntil]);

  useEffect(() => {
    if (notificationsPausedUntil === null || notificationsPausedUntil === -1) return;
    const remaining = notificationsPausedUntil - Date.now();
    if (remaining <= 0) {
      setNotificationsPausedUntil(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setNotificationsPausedUntil(null);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [notificationsPausedUntil]);

  const handlePauseNotifications = useCallback((durationMs: number | null | 'indefinite') => {
    if (durationMs === null) {
      setNotificationsPausedUntil(null);
      return;
    }
    if (durationMs === 'indefinite') {
      setNotificationsPausedUntil(-1);
      return;
    }
    setNotificationsPausedUntil(Date.now() + durationMs);
  }, []);

  const addNewsItem = useCallback((item: NewsItem) => {
    setNewsFeed((prev) => [...prev.slice(-14), item]);
  }, []);

  const pushNotification = useCallback(
    (
      text: string,
      type: 'positive' | 'negative' | 'neutral' = 'positive',
      options?: {
        category?: NotificationEnvironment;
        title?: string;
      }
    ) => {
      const now = Date.now();
      const pausedUntil = notificationsPausedUntilRef.current;
      if (pausedUntil === -1 || (pausedUntil !== null && now < pausedUntil)) {
        return;
      }

      if (
        lastNoticeDedupeRef.current.text === text &&
        now - lastNoticeDedupeRef.current.at < 4000
      ) {
        return;
      }
      lastNoticeDedupeRef.current = { text, at: now };

      const curLang = langRef.current;
      const category: NotificationEnvironment = options?.category ?? 'city';
      const defaultTitles: Record<NotificationEnvironment, string> = {
        elections: pickLang(curLang, 'Seçim Güncellemesi', 'Election Update'),
        war: pickLang(curLang, 'Savaş ve Savunma', 'War & Defense'),
        council: pickLang(curLang, 'Sosyal Konu', 'Council Issue'),
        advisor: pickLang(curLang, 'YZ Danışmanı', 'AI Advisor'),
        level: pickLang(curLang, 'Seviye İlerlemesi', 'Level Progress'),
        city:
          type === 'negative'
            ? pickLang(curLang, 'Şehir Uyarısı', 'City Alert')
            : pickLang(curLang, 'Şehir Bildirimi', 'City Notice'),
      };
      const title = options?.title ?? defaultTitles[category];

      const entry: CityNotification = {
        id: 'notif-' + now + '-' + Math.random().toString(36).slice(2, 6),
        category,
        title,
        text,
        type,
        day: statsRef.current.day,
        read: false,
      };

      setCityNotifications((prev) => [entry, ...prev].slice(0, 40));
    },
    []
  );

  useEffect(() => {
    const isCompleted = Boolean(currentGoal?.completed);
    if (isCompleted && !prevGoalCompletedRef.current && currentGoal) {
      soundManager.playGoalComplete();
      const curLang = langRef.current;
      pushNotification(
        pickLang(
          curLang,
          `Görev tamamlandı: "${currentGoal.description}". +$${currentGoal.reward} ödülünü almak için Danışmanı açın.`,
          `Goal complete: "${currentGoal.description}". Open Advisor to claim +$${currentGoal.reward}.`
        ),
        'positive',
        { category: 'advisor', title: pickLang(curLang, 'Danışman Ödülü Hazır', 'Advisor Reward Ready') }
      );
    }
    prevGoalCompletedRef.current = isCompleted;
  }, [currentGoal, pushNotification]);

  const handleMarkEnvironmentRead = useCallback((env: NotificationEnvironment) => {
    setCityNotifications((prev) =>
      prev.some((n) => n.category === env && !n.read)
        ? prev.map((n) => (n.category === env ? { ...n, read: true } : n))
        : prev
    );
  }, []);

  const handleDismissNotification = useCallback((id: string) => {
    setCityNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const handleClearNotifications = useCallback((env?: NotificationEnvironment) => {
    if (!env) {
      setCityNotifications([]);
      return;
    }
    setCityNotifications((prev) => prev.filter((n) => n.category !== env));
  }, []);

  // Progressive unlock celebrations & need-driven hints -> sent quietly to top-bar Notification Banner
  useEffect(() => {
    if (!gameStarted) {
      prevUnlocksRef.current = unlocks;
      return;
    }

    if (!prevUnlocksRef.current.industrial && unlocks.industrial && cityLevel === 1) {
      soundManager.playGoalComplete();
      const curLang = langRef.current;
      pushNotification(
        pickLang(
          curLang,
          'Fabrika açıldı (+$40/gün)! Hava kirliliğini önlemek için Fabrikaları Evlerden uzağa yerleştirin.',
          'Factory unlocked (+$40/day)! Place Factories away from Houses to prevent pollution.'
        ),
        'positive',
        { category: 'level', title: pickLang(curLang, 'Yeni Bina Açıldı', 'New Building Unlocked') }
      );
      addNewsItem({
        id: 'unlock-factory-' + Date.now(),
        text: pickLang(
          curLang,
          'Yeni Özellik Açıldı: Fabrika (+$40/gün) artık İnşa Çubuğunda aktif!',
          'Unlocked: Factory (+$40/day) is now active in the Build Dock!'
        ),
        type: 'positive',
      });
    }
    prevUnlocksRef.current = unlocks;
  }, [gameStarted, unlocks, cityLevel, pushNotification, addNewsItem]);

  useEffect(() => {
    if (!gameStarted || levelCompletedReady) return;
    const curLang = langRef.current;

    if (!unlocks.industrial && !shownHintsRef.current.has('need-income')) {
      const resCount = grid.flat().filter((t) => t.buildingType === BuildingType.Residential).length;
      if (stats.money < 150 || resCount >= 5) {
        shownHintsRef.current.add('need-income');
        pushNotification(
          pickLang(
            curLang,
            `Daha fazla gelir mi lazım? Mağazaları Yolların yanına kurun (+%30 gelir) veya Fabrikayı açmak için 45 Vatandaşa ulaşın (${stats.population}/45).`,
            `Need more income? Build Shops next to Roads (+30% income) or reach 45 Citizens (${stats.population}/45) to unlock Factories.`
          ),
          'neutral',
          { category: 'level', title: pickLang(curLang, 'Büyüme İpucu', 'Growth Tip') }
        );
      }
    }

    const popHintKey = `need-pop-${cityLevel}`;
    if (
      builtTileCount >= levelObjectives.targetTiles &&
      stats.population < levelObjectives.targetPopulation &&
      !shownHintsRef.current.has(popHintKey)
    ) {
      shownHintsRef.current.add(popHintKey);
      pushNotification(
        pickLang(
          curLang,
          `Karo hedefine ulaşıldı! Seviye ${cityLevel} hedefini bitirmek için nüfusu ${levelObjectives.targetPopulation} Vatandaşa çıkarın (Parkların yakınına Ev kurun).`,
          `Tile goal reached! Grow population to ${levelObjectives.targetPopulation} Citizens to finish Level ${cityLevel} (build Houses near Parks).`
        ),
        'neutral',
        { category: 'level', title: pickLang(curLang, `Seviye ${cityLevel} Hedefi`, `Level ${cityLevel} Goal`) }
      );
    }
  }, [
    gameStarted,
    levelCompletedReady,
    unlocks.industrial,
    stats.money,
    stats.population,
    builtTileCount,
    cityLevel,
    levelObjectives,
    grid,
    pushNotification,
  ]);

  const fetchNewGoal = useCallback(async () => {
    if (isGeneratingGoal || !aiEnabledRef.current) return;
    setIsGeneratingGoal(true);
    await new Promise((r) => setTimeout(r, 500));

    const curLang = langRef.current;
    const curStats = statsRef.current;
    const curLevel = cityLevelRef.current;
    const curGrid = gridRef.current;
    const curExtraTiles = extraLandTilesRef.current;
    const curTechs = researchedTechsRef.current;
    const curLandmarks = requestedLandmarksRef.current;
    const baseUnlocks = getUnlockStatus(curLevel, curStats.population, curStats.day);
    const hasFactoryOnMap = getAllCityTiles(curGrid, curExtraTiles).some(
      (t) => t.buildingType === BuildingType.Industrial
    );
    const curUnlocks = {
      ...baseUnlocks,
      industrial: baseUnlocks.industrial || hasFactoryOnMap,
    };

    const newGoal = await generateCityGoal(curStats, curGrid, curLevel, curUnlocks, curLang);
    const errAfterGoal = getLastGeminiError();
    setAiError(errAfterGoal);
    if (newGoal) {
      const counts: Record<string, number> = {};
      getAllCityTiles(curGrid, curExtraTiles).forEach((tile) => {
        counts[tile.buildingType] = (counts[tile.buildingType] || 0) + 1;
      });
      const houseCap = getEffectiveHouseCapacity(curLevel, curTechs, curLandmarks);
      const resCap = (counts[BuildingType.Residential] || 0) * houseCap;
      const levelTargetPop = getLevelObjectives(curLevel, curLang).targetPopulation;

      const sanitizedGoal = { ...newGoal, completed: false };
      if (sanitizedGoal.targetType === 'money' && sanitizedGoal.targetValue <= curStats.money + 250) {
        sanitizedGoal.targetValue = curStats.money + Math.max(400, curLevel * 600);
      } else if (sanitizedGoal.targetType === 'population') {
        const minTarget = Math.min(levelTargetPop, Math.max(curStats.population + 15, resCap + 10));
        if (sanitizedGoal.targetValue < minTarget) {
          sanitizedGoal.targetValue = minTarget;
        }
      } else if (sanitizedGoal.targetType === 'building_count' && sanitizedGoal.buildingType) {
        const curCount = counts[sanitizedGoal.buildingType] || 0;
        if (sanitizedGoal.targetValue <= curCount) {
          sanitizedGoal.targetValue = curCount + 1;
        }
      }

      setCurrentGoal(sanitizedGoal);
    } else if (aiEnabledRef.current && !errAfterGoal) {
      setTimeout(fetchNewGoal, 5000);
    }
    setIsGeneratingGoal(false);
  }, [isGeneratingGoal]);

  const handleRetryAi = useCallback(() => {
    resetGeminiErrorCooldown();
    setAiError(null);
    fetchNewGoal();
  }, [fetchNewGoal]);

  const fetchNews = useCallback(async () => {
    const curStats = statsRef.current;
    if (!aiEnabledRef.current || curStats.day < nextNewsDayRef.current) return;
    nextNewsDayRef.current = curStats.day + 14 + Math.floor(Math.random() * 7);
    const curLevel = cityLevelRef.current;
    const curUnlocks = getUnlockStatus(curLevel, curStats.population, curStats.day);
    const news = await generateNewsEvent(curStats, null, curLevel, curUnlocks, langRef.current);
    setAiError(getLastGeminiError());
    if (news) addNewsItem(news);
  }, [addNewsItem]);

  const multiplayerModeRef = useRef<MultiplayerMode>(multiplayerMode);
  const activePlayerTradesRef = useRef<number>(activePlayerTradesCount);
  const cityDefenseRef = useRef<number>(cityDefense);
  const approvalRef = useRef<number>(approval);
  const builtTileCountRef = useRef<number>(builtTileCount);
  const coopPlayerIdRef = useRef<string | null>(coopPlayerId);
  useEffect(() => { multiplayerModeRef.current = multiplayerMode; }, [multiplayerMode]);
  useEffect(() => { activePlayerTradesRef.current = activePlayerTradesCount; }, [activePlayerTradesCount]);
  useEffect(() => { cityDefenseRef.current = cityDefense; }, [cityDefense]);
  useEffect(() => { approvalRef.current = approval; }, [approval]);
  useEffect(() => { builtTileCountRef.current = builtTileCount; }, [builtTileCount]);
  useEffect(() => { coopPlayerIdRef.current = coopPlayerId; }, [coopPlayerId]);

  const applyCoopSnapshot = useCallback((snap: MultiplayerRoomSnapshot, myId?: string | null) => {
    setCoopRoomSnapshot(snap);
    gridRef.current = snap.grid;
    setGrid(snap.grid);
    researchedTechsRef.current = snap.researchedTechs;
    setResearchedTechs(snap.researchedTechs);
    purchasedAcresRef.current = snap.purchasedAcres;
    setPurchasedAcres(snap.purchasedAcres);
    extraLandTilesRef.current = snap.extraLandTiles;
    setExtraLandTiles(snap.extraLandTiles);
    requestedLandmarksRef.current = snap.landmarks;
    setRequestedLandmarks(snap.landmarks);
    cityLevelRef.current = snap.cityLevel;
    setCityLevel(snap.cityLevel);
    statsRef.current = snap.stats;
    setStats(snap.stats);
    historyRef.current = snap.history;
    setHistory(snap.history);
    daysUntilElectionRef.current = snap.daysUntilElection;
    setDaysUntilElection(snap.daysUntilElection);
    isElectionDayRef.current = snap.isElectionDay;
    setIsElectionDay(snap.isElectionDay);
    activePolicyRef.current = snap.activePolicy;
    setActivePolicy(snap.activePolicy);
    setLastElectionResult(snap.lastElectionResult);
    neighborsRef.current = snap.neighbors;
    setNeighbors(snap.neighbors);
    militiaBonusRef.current = snap.militiaBonus;
    setMilitiaBonus(snap.militiaBonus);
    dilemmaApprovalModRef.current = snap.dilemmaApprovalMod;
    setDilemmaApprovalMod(snap.dilemmaApprovalMod);
    setWarsWon(snap.warsWon);
    activeDilemmaRef.current = snap.activeDilemma;
    setActiveDilemma(snap.activeDilemma);
    levelCompletedReadyRef.current = snap.levelCompletedReady;
    setLevelCompletedReady(snap.levelCompletedReady);
    newsFeedRef.current = snap.newsFeed;
    setNewsFeed(snap.newsFeed);
    setGameSpeed(snap.gameSpeed);
    setMpChat(snap.chat);

    const activeMyId = myId !== undefined ? myId : coopPlayerIdRef.current;
    setRemoteCursors(
      snap.players
        .filter((p) => p.connected && p.id !== activeMyId && p.cursor !== null)
        .map((p) => ({
          playerId: p.id,
          name: p.name,
          color: p.color,
          cursor: p.cursor,
        }))
    );
  }, []);

  useEffect(() => {
    multiplayerClient.setEvents({
      onStatus: (status) => {
        setConnectionStatus(status);
      },
      onWorldJoined: (data) => {
        setIsMpConnecting(false);
        setMpLobbyError(null);
        setShowMultiplayerLobby(false);
        setMultiplayerMode('world');
        setWorldMe(data.me);
        setWorldCities(data.cities);
        setMpChat(data.chat);

        if (data.pendingTreasuryDelta > 0) {
          economyService.addCoins(data.pendingTreasuryDelta, 'world_offline_gain');
        } else if (data.pendingTreasuryDelta < 0) {
          const avail = economyService.getState().coins;
          if (avail > 0) {
            economyService.spendCoins(
              Math.min(avail, Math.abs(data.pendingTreasuryDelta)),
              'world_offline_loss'
            );
          }
        }
        setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

        const curLang = langRef.current;
        for (const rep of data.pendingReports) {
          const text = pickLang(curLang, rep.summaryTr, rep.summaryEn);
          addNewsItem({
            id: rep.id,
            text,
            type:
              rep.type === 'raid_loss' || rep.type === 'war_declared' ? 'negative' : 'positive',
          });
          pushNotification(
            text,
            rep.type === 'raid_loss' || rep.type === 'war_declared' ? 'negative' : 'positive',
            {
              category:
                rep.type === 'war_declared' || rep.type === 'raid_loss' || rep.type === 'raid_win'
                  ? 'war'
                  : 'city',
            }
          );
        }

        setGameStarted(true);
        soundManager.startMusic();
      },
      onWorldDirectory: (data) => {
        setWorldMe(data.me);
        setWorldCities(data.cities);
      },
      onWorldEvent: (data) => {
        const curLang = langRef.current;
        if (data.delta > 0) {
          economyService.addCoins(data.delta, data.reason);
          soundManager.playCash();
        } else if (data.delta < 0) {
          const avail = economyService.getState().coins;
          if (avail > 0) {
            economyService.spendCoins(Math.min(avail, Math.abs(data.delta)), data.reason);
          }
          soundManager.playAlert();
        }
        setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

        const text = pickLang(curLang, data.report.summaryTr, data.report.summaryEn);
        const isNegative =
          data.report.type === 'raid_loss' || data.report.type === 'war_declared';
        addNewsItem({
          id: data.report.id,
          text,
          type: isNegative ? 'negative' : 'positive',
        });
        pushNotification(text, isNegative ? 'negative' : 'positive', {
          category:
            data.report.type === 'war_declared' ||
            data.report.type === 'raid_loss' ||
            data.report.type === 'raid_win' ||
            data.report.type === 'peace_signed'
              ? 'war'
              : 'city',
          title:
            data.report.type === 'trade_offer'
              ? pickLang(curLang, 'Ticaret Teklifi Geldi', 'Incoming Trade Offer')
              : undefined,
        });
      },
      onWorldChatMessage: (msg) => {
        setMpChat((prev) => [...prev.slice(-59), msg]);
      },
      onWorldError: (err) => {
        setIsMpConnecting(false);
        const text = pickLang(langRef.current, err.messageTr, err.messageEn);
        setMpLobbyError(text);
        pushNotification(text, 'negative', { category: 'war' });
      },
      onRoomJoined: ({ playerId, snapshot }) => {
        setIsMpConnecting(false);
        setMpLobbyError(null);
        setShowMultiplayerLobby(false);
        setCoopPlayerId(playerId);
        coopPlayerIdRef.current = playerId;
        setMultiplayerMode('coop');
        applyCoopSnapshot(snapshot, playerId);
        setAiEnabled(false);
        setCurrentGoal(null);
        setGameStarted(true);
        soundManager.startMusic();
      },
      onRoomState: (snapshot) => {
        applyCoopSnapshot(snapshot);
      },
      onCursorUpdated: (cursorData) => {
        if (cursorData.playerId === coopPlayerIdRef.current) return;
        setRemoteCursors((prev) => {
          const filtered = prev.filter((c) => c.playerId !== cursorData.playerId);
          return cursorData.cursor ? [...filtered, cursorData] : filtered;
        });
      },
      onRoomChatMessage: (msg) => {
        setMpChat((prev) => [...prev.slice(-59), msg]);
      },
      onRoomError: (err) => {
        setIsMpConnecting(false);
        const text = pickLang(langRef.current, err.messageTr, err.messageEn);
        setMpLobbyError(text);
        pushNotification(text, 'negative', { category: 'city' });
      },
    });
  }, [addNewsItem, pushNotification, applyCoopSnapshot]);

  // Sync Global World stats periodically while active
  useEffect(() => {
    if (!gameStarted || multiplayerMode !== 'world') return;
    multiplayerClient.syncWorldCity({
      cityLevel,
      population: stats.population,
      money: stats.money,
      day: stats.day,
      defense: cityDefense,
      approval,
      builtTiles: builtTileCount,
    });
  }, [
    gameStarted,
    multiplayerMode,
    cityLevel,
    stats.population,
    stats.money,
    stats.day,
    cityDefense,
    approval,
    builtTileCount,
  ]);

  useEffect(() => {
    if (!gameStarted || multiplayerMode === 'coop') return;
    if (aiEnabled && !goalRef.current) {
      fetchNewGoal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStarted, multiplayerMode]);

  // --- Game Loop (Local & Global World; Co-op ticks run server-authoritatively) ---
  useEffect(() => {
    if (!gameStarted || gameSpeed === 0 || multiplayerMode === 'coop') return;

    const tickDelay = Math.max(500, Math.round(TICK_RATE_MS / gameSpeed));
    const intervalId = setInterval(() => {
      if (isPausedRef.current) return;

      const currentStats = statsRef.current;
      const currentLevel = cityLevelRef.current;
      const levelMods = getLevelModifiers(currentLevel);
      const policy = activePolicyRef.current;
      const currentNeighbors = neighborsRef.current;
      const nextDay = currentStats.day + 1;
      let nextWeather = currentStats.weather;

      if (nextDay > 1 && (nextDay - 1) % 45 === 0) {
        const curLang = langRef.current;
        const adverseChoices = [WeatherType.Rainy, WeatherType.Snowy, WeatherType.Stormy].filter(
          (w) => w !== currentStats.weather
        );
        if (
          currentStats.weather !== WeatherType.Sunny &&
          Math.random() > levelMods.adverseWeatherWeight
        ) {
          nextWeather = WeatherType.Sunny;
        } else {
          nextWeather = adverseChoices[Math.floor(Math.random() * adverseChoices.length)];
        }

        const weatherConfig = getWeathers(curLang)[nextWeather];
        const weatherTone =
          nextWeather === WeatherType.Sunny
            ? 'positive'
            : nextWeather === WeatherType.Stormy
              ? 'negative'
              : 'neutral';
        addNewsItem({
          id: Date.now().toString() + Math.random(),
          text: pickLang(
            curLang,
            `HAVA DURUMU BÜLTENİ: ${weatherConfig.icon} Hava artık ${weatherConfig.name}! ${weatherConfig.description}`,
            `WEATHER BULLETIN: ${weatherConfig.icon} Weather is now ${weatherConfig.name}! ${weatherConfig.description}`
          ),
          type: weatherTone,
        });
        pushNotification(
          `${weatherConfig.name}: ${weatherConfig.description}`,
          weatherTone,
          {
            category: 'city',
            title: pickLang(curLang, 'Hava Durumu Güncellemesi', 'Weather Update'),
          }
        );
      }

      // 1. Income, upkeep & pop gen (including Age bonuses, Age techs & adjacency synergies)
      const curGrid = gridRef.current;
      const curExtraTiles = extraLandTilesRef.current;
      const curTechs = researchedTechsRef.current;
      const curLandmarks = requestedLandmarksRef.current;
      const { netDailyIncome, dailyPopGrowth, buildingCounts } = computeDailyEconomy(
        curGrid,
        currentLevel,
        nextWeather,
        currentNeighbors,
        policy,
        curTechs,
        curExtraTiles,
        curLandmarks,
        multiplayerModeRef.current === 'coop' ? 1 : economyService.getIncomeMultiplier(),
        activePlayerTradesRef.current
      );

      if (policy && policy.taxPenaltyDays > 0) {
        setActivePolicy((prev) =>
          prev ? { ...prev, taxPenaltyDays: Math.max(0, prev.taxPenaltyDays - 1) } : null
        );
      }

      if (netDailyIncome > 0) {
        economyService.addCoins(netDailyIncome, 'daily_taxes');
      } else if (netDailyIncome < 0) {
        const deficit = Math.abs(netDailyIncome);
        const available = economyService.getState().coins;
        if (available > 0) {
          economyService.spendCoins(Math.min(available, deficit), 'city_upkeep');
        }
      }

      // 2. Process Neighbor Raids & Relations (War & Raids unlock at Level 3)
      const currentDefense = computeCityDefense(
        curGrid,
        currentLevel,
        policy,
        militiaBonusRef.current,
        curTechs,
        curExtraTiles,
        curLandmarks
      );
      const currentUnlocks = getUnlockStatus(
        currentLevel,
        currentStats.population,
        currentStats.day
      );
      let raidDamagedTile: { x: number; y: number } | null = null;
      const raidNews: NewsItem[] = [];
      const curLang = langRef.current;

      const updatedNeighbors = currentNeighbors.map((n) => {
        const localized = localizeNeighborDisplay(n, curLang);
        if (currentUnlocks.worldTrade && n.tradeActive && !n.atWar && nextDay % 5 === 0) {
          return { ...n, relation: Math.min(100, n.relation + 1) };
        }

        if ((currentUnlocks.worldWar || n.atWar) && (n.atWar || n.relation < 22)) {
          const nextCooldown = n.raidCooldown - 1;
          if (nextCooldown <= 0) {
            const resetCooldown = Math.max(5, 11 - currentLevel);
            if (currentDefense >= n.militaryPower * 0.9) {
              const repelledBonus = 120 * currentLevel;
              economyService.addCoins(repelledBonus, 'raid_repelled');
              raidNews.push({
                id: 'raid-win-' + Date.now() + Math.random(),
                text: pickLang(
                  curLang,
                  `🛡️ ${localized.name} akını püskürtüldü! +$${repelledBonus} ikmal ele geçirildi.`,
                  `🛡️ ${localized.name} raid repelled! Captured +$${repelledBonus} in supplies.`
                ),
                type: 'positive',
              });
              return { ...n, raidCooldown: resetCooldown };
            } else {
              const loot = Math.min(economyService.getState().coins, 110 * currentLevel);
              if (loot > 0) {
                economyService.spendCoins(loot, 'enemy_raid');
              }
              const destructible: { x: number; y: number }[] = [];
              curGrid.forEach((row) =>
                row.forEach((t) => {
                  if (
                    t.buildingType !== BuildingType.None &&
                    t.buildingType !== BuildingType.Road
                  ) {
                    destructible.push({ x: t.x, y: t.y });
                  }
                })
              );
              if (destructible.length > 0 && !raidDamagedTile) {
                raidDamagedTile = destructible[Math.floor(Math.random() * destructible.length)];
              }
              raidNews.push({
                id: 'raid-loss-' + Date.now() + Math.random(),
                text: pickLang(
                  curLang,
                  `⚔️ ${localized.name} adaya akın düzenledi! $${loot} kaybedildi${raidDamagedTile ? ' ve bir bina yıkıldı' : ''}. Garnizon kurun!`,
                  `⚔️ ${localized.name} raided the island! Lost $${loot}${raidDamagedTile ? ' and a building was destroyed' : ''}. Build Garrisons!`
                ),
                type: 'negative',
              });
              return { ...n, raidCooldown: resetCooldown };
            }
          }
          return { ...n, raidCooldown: nextCooldown };
        }

        return n;
      });

      setNeighbors(updatedNeighbors);
      if (raidNews.length > 0) {
        raidNews.forEach((item) => {
          addNewsItem(item);
          pushNotification(item.text, item.type, {
            category: 'war',
            title:
              item.type === 'positive'
                ? pickLang(curLang, 'Akın Püskürtüldü', 'Raid Repelled')
                : pickLang(curLang, 'Düşman Akını', 'Enemy Raid'),
          });
        });
      }
      if (raidDamagedTile) {
        const target = raidDamagedTile;
        setGrid((prev) =>
          prev.map((row, ry) =>
            row.map((tile, rx) =>
              rx === target.x && ry === target.y
                ? { ...tile, buildingType: BuildingType.None }
                : tile
            )
          )
        );
      }

      // 3. Population & Stats Update (Age + Landmarks increase House citizen capacity)
      const resCount = buildingCounts[BuildingType.Residential] || 0;
      const houseCap = getEffectiveHouseCapacity(currentLevel, curTechs, curLandmarks);
      const maxPop = resCount * houseCap;
      let finalPop = 0;
      let finalMoney = 0;

      setStats((prev) => {
        let newPop = prev.population + dailyPopGrowth;
        if (newPop > maxPop) newPop = maxPop;
        if (resCount === 0 && prev.population > 0) newPop = Math.max(0, prev.population - 5);

        const popDiff = newPop - prev.population;
        if (popDiff > 0) {
          analyticsService.trackEvent('population_growth', {
            amount: popDiff,
            current_population: newPop,
          });
        }

        const newStats = {
          money: economyService.getState().coins,
          population: newPop,
          day: nextDay,
          weather: nextWeather,
        };

        finalPop = newStats.population;
        finalMoney = newStats.money;

        const popMilestones = [100, 250, 500, 1000, 2500, 5000];
        for (const milestone of popMilestones) {
          if (prev.population < milestone && finalPop >= milestone) {
            addNewsItem({
              id: `pop-milestone-${milestone}-${nextDay}`,
              text: pickLang(
                curLang,
                `Dönüm noktasına ulaşıldı: AUTHERION nüfusu ${milestone.toLocaleString()} vatandaşı aştı!`,
                `Milestone reached: AUTHERION population surpassed ${milestone.toLocaleString()} citizens!`
              ),
              type: 'positive',
            });
            if (milestone === LANDMARK_POPULATION_THRESHOLD) {
              pushNotification(
                pickLang(
                  curLang,
                  currentLevel >= NEW_LAND_MIN_LEVEL
                    ? '1.000 Vatandaşa ulaşıldı! Yeni Anıt Talep Et ve Yeni Arazi (10–100 dönüm) artık Seviyeler bölümünde açık.'
                    : '1.000 Vatandaşa ulaşıldı! Yeni Anıt Talep Et artık Seviyeler bölümünde açık (Yeni Arazi genişlemesi için Seviye 5’e ulaşın).',
                  currentLevel >= NEW_LAND_MIN_LEVEL
                    ? '1,000 Citizens reached! Request New Landmark and New Land (10–100 acres) are now unlocked in Levels.'
                    : '1,000 Citizens reached! Request New Landmark is now unlocked in Levels (reach Level 5 for New Land).'
                ),
                'positive',
                {
                  category: 'level',
                  title: pickLang(curLang, '1.000 Vatandaş Kilidi Açıldı', '1,000 Citizens Unlocked'),
                }
              );
            }
            break;
          }
        }

        const goal = goalRef.current;
        if (aiEnabledRef.current && goal && !goal.completed) {
          let isMet = false;
          if (goal.targetType === 'money' && newStats.money >= goal.targetValue) isMet = true;
          if (goal.targetType === 'population' && newStats.population >= goal.targetValue)
            isMet = true;
          if (goal.targetType === 'building_count' && goal.buildingType) {
            if ((buildingCounts[goal.buildingType] || 0) >= goal.targetValue) isMet = true;
          }
          if (isMet) {
            setCurrentGoal({ ...goal, completed: true });
          }
        }

        return newStats;
      });

      setHistory((prev) => {
        const newRecord: HistoryRecord = {
          day: nextDay,
          money: finalMoney,
          population: finalPop,
        };
        return [...prev.slice(-29), newRecord];
      });

      // Check whether tile + population targets for this Age are now satisfied
      const currentObjectives = getLevelObjectives(currentLevel, curLang);
      if (
        !levelCompletedReadyRef.current &&
        countBuiltTiles(gridRef.current, extraLandTilesRef.current) >= currentObjectives.targetTiles &&
        finalPop >= currentObjectives.targetPopulation
      ) {
        levelCompletedReadyRef.current = true;
        soundManager.playGoalComplete();
        setLevelCompletedReady(true);
        pushNotification(
          pickLang(
            curLang,
            `Seviye ${currentLevel} (${currentObjectives.eraName}) tamamlandı! Ödülleri toplamak ve ilerlemek için üst çubuktan Seviyeler bölümünü açın.`,
            `Level ${currentLevel} (${currentObjectives.eraName}) complete! Open Levels in the top bar to claim rewards and advance.`
          ),
          'positive',
          {
            category: 'level',
            title: pickLang(curLang, `Seviye ${currentLevel} Tamamlandı`, `Level ${currentLevel} Complete`),
          }
        );
      }

      // 4. Mayor Election Countdown (Unlocks at Level 15+) & Social Issues (Level 2+)
      let willBeElectionDay = false;
      if (currentUnlocks.elections && !isElectionDayRef.current) {
        willBeElectionDay = daysUntilElectionRef.current <= 1;
        setDaysUntilElection((prev) => {
          if (prev <= 1) {
            isElectionDayRef.current = true;
            setIsElectionDay(true);
            pushNotification(
              pickLang(
                curLang,
                'Belediye Başkanlığı Seçim sandıkları açıldı! Oyunuzu kullanmak için üst çubuktan Seçimler’e tıklayın.',
                'Mayor Election polls are open! Click Elections in the top bar to cast your vote.'
              ),
              'neutral',
              { category: 'elections', title: pickLang(curLang, 'Belediye Seçimi Açık', 'Mayor Election Open') }
            );
            return 0;
          }
          return prev - 1;
        });
      }

      const dilemmaPool = getCityDilemmas(curLang);
      if (
        currentUnlocks.worldTrade &&
        !willBeElectionDay &&
        !activeDilemmaRef.current &&
        nextDay >= nextDilemmaDayRef.current &&
        dilemmaPool.length > 0
      ) {
        const candidates = dilemmaPool.filter((d) => d.id !== lastDilemmaIdRef.current);
        const pool = candidates.length > 0 ? candidates : dilemmaPool;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        lastDilemmaIdRef.current = picked.id;
        nextDilemmaDayRef.current =
          nextDay + DILEMMA_MIN_INTERVAL_DAYS + Math.floor(Math.random() * DILEMMA_JITTER_DAYS);
        activeDilemmaRef.current = picked;
        soundManager.playAlert();
        setActiveDilemma(picked);
        pushNotification(
          `${picked.title}: ${picked.description}`,
          'neutral',
          { category: 'council', title: pickLang(curLang, 'Bekleyen Sosyal Konu', 'Pending Council Issue') }
        );
      }

      // 5. News
      fetchNews();
    }, tickDelay);

    return () => clearInterval(intervalId);
  }, [fetchNews, gameStarted, gameSpeed, addNewsItem, pushNotification]);

  // --- Interaction Logic ---
  const handleTileClick = useCallback(
    (x: number, y: number) => {
      if (!gameStarted) return;

      const currentGrid = gridRef.current;
      const currentExtraTiles = extraLandTilesRef.current;
      const currentStats = statsRef.current;
      const currentLevel = cityLevelRef.current;
      const levelMods = getLevelModifiers(currentLevel);
      const tool = selectedTool;

      const isMainTile = x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
      const extraIndex = isMainTile
        ? -1
        : currentExtraTiles.findIndex((t) => t.x === x && t.y === y);
      if (!isMainTile && extraIndex === -1) return;

      if (multiplayerModeRef.current === 'coop') {
        multiplayerClient.sendRoomTileAction(x, y, tool);
        soundManager.playPlace();
        return;
      }

      const currentTile = isMainTile ? currentGrid[y][x] : currentExtraTiles[extraIndex];
      const curLang = langRef.current;
      const buildingConfig = getBuildings(curLang)[tool];

      const applyTileUpdate = (
        nextBuildingType: BuildingType,
        nextBlocked?: boolean
      ): { nextGrid: Grid; nextExtra: TileData[] } => {
        if (isMainTile) {
          const newGrid = currentGrid.map((row) => [...row]);
          newGrid[y][x] = {
            ...currentTile,
            buildingType: nextBuildingType,
            ...(typeof nextBlocked === 'boolean' ? { blocked: nextBlocked } : {}),
          };
          gridRef.current = newGrid;
          setGrid(newGrid);
          return { nextGrid: newGrid, nextExtra: currentExtraTiles };
        }
        const newExtra = currentExtraTiles.map((t, idx) =>
          idx === extraIndex
            ? {
                ...t,
                buildingType: nextBuildingType,
                ...(typeof nextBlocked === 'boolean' ? { blocked: nextBlocked } : {}),
              }
            : t
        );
        extraLandTilesRef.current = newExtra;
        setExtraLandTiles(newExtra);
        return { nextGrid: currentGrid, nextExtra: newExtra };
      };

      // Bulldoze / Clear Rock logic
      if (tool === BuildingType.None) {
        if (currentTile.blocked) {
          const rockCost = levelMods.clearRockCost;
          if (economyService.getState().coins >= rockCost) {
            economyService.spendCoins(rockCost, 'clear_obstacle');
            applyTileUpdate(BuildingType.None, false);
            setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
            soundManager.playDemolish();
            pushNotification(
              pickLang(
                curLang,
                `Kayalık arazi $${rockCost} karşılığında temizlendi.`,
                `Cleared rocky terrain for $${rockCost}.`
              ),
              'neutral',
              {
                category: 'city',
                title: pickLang(curLang, 'Arazi Temizlendi', 'Terrain Cleared'),
              }
            );
          } else {
            pushNotification(
              pickLang(
                curLang,
                `Kayalık engeli temizlemek için $${rockCost} gerekli.`,
                `Need $${rockCost} to clear rocky terrain.`
              ),
              'negative',
              {
                category: 'city',
                title: pickLang(curLang, 'Yetersiz Bakiye', 'Insufficient Funds'),
              }
            );
          }
          return;
        }

        if (currentTile.buildingType !== BuildingType.None) {
          const demolishCost = Math.round(5 * levelMods.costMultiplier);
          if (economyService.getState().coins >= demolishCost) {
            economyService.spendCoins(demolishCost, 'demolish_building');
            applyTileUpdate(BuildingType.None);
            setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
            soundManager.playDemolish();
            analyticsService.trackEvent('building_demolished', { level: currentLevel, x, y });
          } else {
            pushNotification(
              pickLang(
                curLang,
                'Yıkım maliyeti için bakiye yetersiz.',
                'Insufficient funds for demolition.'
              ),
              'negative',
              {
                category: 'city',
                title: pickLang(curLang, 'Yetersiz Bakiye', 'Insufficient Funds'),
              }
            );
          }
        }
        return;
      }

      // Cannot build directly on rocky obstacle
      if (currentTile.blocked) {
        pushNotification(
          pickLang(
            curLang,
            `Önce kayalık araziyi temizlemek için Yıkım ($${levelMods.clearRockCost}) aracını kullanın.`,
            `Use Bulldoze ($${levelMods.clearRockCost}) to clear rocky terrain first.`
          ),
          'negative',
          { category: 'city', title: pickLang(curLang, 'Kayalık Karo', 'Rocky Tile') }
        );
        return;
      }

      // Placement Logic
      if (currentTile.buildingType === BuildingType.None) {
        let effectiveCost = getScaledBuildingCost(tool, currentLevel);
        if (researchedTechsRef.current.includes('civic_masonry')) {
          effectiveCost = Math.round(effectiveCost * 0.9);
        }
        if (tool === BuildingType.Park && activePolicyRef.current?.factionId === 'green') {
          effectiveCost = Math.round(effectiveCost * 0.75);
        }

        if (economyService.getState().coins >= effectiveCost) {
          economyService.spendCoins(effectiveCost, 'build_' + tool);
          setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

          const { nextGrid, nextExtra } = applyTileUpdate(tool);
          soundManager.playPlace();

          // Check adjacency synergies and record calmly in top-bar environment notifications
          const adj = getAdjacentTiles(nextGrid, x, y, nextExtra);
          if (tool === BuildingType.Residential) {
            const hasPark = adj.some((t) => t.buildingType === BuildingType.Park);
            const hasFactory = adj.some((t) => t.buildingType === BuildingType.Industrial);
            if (hasPark) {
              pushNotification(
                pickLang(
                  curLang,
                  'Park Manzarası Bonusu: +2 Nüfus/gün ve +%3 Memnuniyet.',
                  'Park View Bonus: +2 Citizens/day & +3% Approval.'
                ),
                'positive',
                {
                  category: 'city',
                  title: pickLang(curLang, 'Bölge Sinerjisi', 'District Synergy'),
                }
              );
            } else if (hasFactory) {
              pushNotification(
                pickLang(
                  curLang,
                  'Kirlilik Uyarısı: -%3 Memnuniyet kaybını dengelemek için yakına Park yapın.',
                  'Pollution Alert: Build a Park nearby to offset -3% Approval.'
                ),
                'negative',
                {
                  category: 'city',
                  title: pickLang(curLang, 'Kirlilik Uyarısı', 'Pollution Alert'),
                }
              );
            }
          } else if (tool === BuildingType.Commercial) {
            if (
              adj.some(
                (t) =>
                  t.buildingType === BuildingType.Road ||
                  t.buildingType === BuildingType.Residential
              )
            ) {
              pushNotification(
                pickLang(
                  curLang,
                  'Yüksek Yaya Trafiği: +%30 Mağaza geliri.',
                  'High Foot Traffic: +30% Shop income.'
                ),
                'positive',
                {
                  category: 'city',
                  title: pickLang(curLang, 'Bölge Sinerjisi', 'District Synergy'),
                }
              );
            }
          } else if (tool === BuildingType.Industrial) {
            if (adj.some((t) => t.buildingType === BuildingType.Residential)) {
              pushNotification(
                pickLang(
                  curLang,
                  'Evlerin yanındaki Fabrika hava kirliliği şikayetine yol açar (-%3 Memnuniyet).',
                  'Factory next to Houses causes air pollution (-3% Approval).'
                ),
                'negative',
                {
                  category: 'city',
                  title: pickLang(curLang, 'Kirlilik Uyarısı', 'Pollution Alert'),
                }
              );
            }
          } else if (tool === BuildingType.Defense) {
            if (adj.some((t) => t.buildingType === BuildingType.Road)) {
              pushNotification(
                pickLang(
                  curLang,
                  'Yol Bağlantılı Garnizon: +5 ek Savunma.',
                  'Road-Linked Garrison: +5 bonus Defense.'
                ),
                'positive',
                {
                  category: 'war',
                  title: pickLang(curLang, 'Savunma Sinerjisi', 'Defense Synergy'),
                }
              );
            }
          } else if (tool === BuildingType.Park) {
            if (adj.some((t) => t.buildingType === BuildingType.Residential)) {
              pushNotification(
                pickLang(
                  curLang,
                  'Yeşil Kuşak: Yakındaki Evler +2 Nüfus/gün ve +%3 Memnuniyet kazanır.',
                  'Greenbelt Bonus: Nearby Houses gain +2 Citizens/day & +3% Approval.'
                ),
                'positive',
                {
                  category: 'city',
                  title: pickLang(curLang, 'Bölge Sinerjisi', 'District Synergy'),
                }
              );
            }
          }

          analyticsService.trackEvent('building_placed', {
            building_type: tool,
            level: currentLevel,
            x,
            y,
            cost: effectiveCost,
          });

          const objectives = getLevelObjectives(currentLevel, curLang);
          if (
            !levelCompletedReadyRef.current &&
            countBuiltTiles(nextGrid, nextExtra) >= objectives.targetTiles &&
            currentStats.population >= objectives.targetPopulation
          ) {
            levelCompletedReadyRef.current = true;
            soundManager.playGoalComplete();
            setLevelCompletedReady(true);
            pushNotification(
              pickLang(
                curLang,
                `Seviye ${currentLevel} (${objectives.eraName}) tamamlandı! Şehrinizi bir sonraki Çağa yükseltmek için üst çubuktan Seviyeler bölümünü açın.`,
                `Level ${currentLevel} (${objectives.eraName}) complete! Open Levels in the top bar to advance your city.`
              ),
              'positive',
              {
                category: 'level',
                title: pickLang(curLang, `Seviye ${currentLevel} Tamamlandı`, `Level ${currentLevel} Complete`),
              }
            );
          }
        } else {
          pushNotification(
            pickLang(
              curLang,
              `${buildingConfig.name} ($${effectiveCost}) için hazine yetersiz.`,
              `Insufficient treasury for ${buildingConfig.name} ($${effectiveCost}).`
            ),
            'negative',
            {
              category: 'city',
              title: pickLang(curLang, 'Yetersiz Bakiye', 'Insufficient Funds'),
            }
          );
          analyticsService.trackEvent('building_placement_failed', {
            reason: 'insufficient_funds',
            cost: effectiveCost,
          });
        }
      }
    },
    [selectedTool, pushNotification, gameStarted]
  );

  // --- Election Handlers ---
  const handleCastVote = (endorsedId: ElectionFactionId, campaignBoost: boolean) => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomCastVote(endorsedId, campaignBoost);
      return;
    }
    const campaignCost = 150;
    if (campaignBoost && economyService.getState().coins >= campaignCost) {
      economyService.spendCoins(campaignCost, 'election_campaign');
    }

    const base = { ...projectedSupport };
    const scores: Record<ElectionFactionId, number> = {
      green: base.green + Math.floor(Math.random() * 8),
      commerce: base.commerce + Math.floor(Math.random() * 8),
      industry: base.industry + Math.floor(Math.random() * 8),
    };
    if (campaignBoost) {
      scores[endorsedId] += 18;
    }

    const total = scores.green + scores.commerce + scores.industry;
    const votes: Record<ElectionFactionId, number> = {
      green: Math.round((scores.green / total) * 100),
      commerce: Math.round((scores.commerce / total) * 100),
      industry: 0,
    };
    votes.industry = Math.max(0, 100 - votes.green - votes.commerce);

    let winnerId: ElectionFactionId = 'green';
    if (votes.commerce > votes[winnerId]) winnerId = 'commerce';
    if (votes.industry > votes[winnerId]) winnerId = 'industry';

    const curLang = langRef.current;
    const candidates = getElectionCandidates(curLang);
    const winner = candidates.find((c) => c.id === winnerId) ?? candidates[0];
    const protestPenalty = approval < 35;

    setActivePolicy({
      factionId: winner.id,
      party: winner.party,
      bonusSummary: winner.bonusSummary,
      taxPenaltyDays: protestPenalty ? 5 : 0,
    });
    setLastElectionResult({
      winnerId: winner.id,
      winnerName: winner.name,
      winnerParty: winner.party,
      votes,
      protestPenalty,
    });
    setDaysUntilElection(ELECTION_TERM_DAYS);
    isElectionDayRef.current = false;
    setIsElectionDay(false);
    setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

    const electionSummary = pickLang(
      curLang,
      `${winner.name} (${winner.party}) %${votes[winner.id]} oyla kazandı.${protestPenalty ? ' Düşük memnuniyet 5 günlük vergi protestosuna yol açtı.' : ''}`,
      `${winner.name} (${winner.party}) won with ${votes[winner.id]}% of the vote.${protestPenalty ? ' Low approval triggered a 5-day tax protest.' : ''}`
    );
    addNewsItem({
      id: 'election-' + Date.now(),
      text: pickLang(curLang, `Seçim Onaylandı: ${electionSummary}`, `Election Certified: ${electionSummary}`),
      type: protestPenalty ? 'negative' : 'positive',
    });
    pushNotification(electionSummary, protestPenalty ? 'negative' : 'positive', {
      category: 'elections',
      title: pickLang(curLang, 'Seçim Sonucu Onaylandı', 'Election Result Certified'),
    });
  };

  // --- Trade & War Handlers ---
  const handleToggleTrade = (neighborId: string) => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomNeighborAction('trade', neighborId);
      return;
    }
    const curLang = langRef.current;
    setNeighbors((prev) =>
      prev.map((n) => {
        if (n.id !== neighborId || n.atWar) return n;
        if (!n.tradeActive && n.relation < 35) return n;
        const localized = localizeNeighborDisplay(n, curLang);
        const nextActive = !n.tradeActive;
        addNewsItem({
          id: 'trade-' + Date.now(),
          text: nextActive
            ? pickLang(
                curLang,
                `🤝 ${localized.name} ile ticaret anlaşması imzalandı (+$${n.tradeDailyCoins}/gün).`,
                `🤝 Trade pact signed with ${localized.name} (+$${n.tradeDailyCoins}/day).`
              )
            : pickLang(
                curLang,
                `${localized.name} ile ticaret anlaşması sonlandırıldı.`,
                `Ended trade pact with ${localized.name}.`
              ),
          type: nextActive ? 'positive' : 'neutral',
        });
        if (nextActive) {
          pushNotification(
            pickLang(
              curLang,
              `${localized.name} ile ticaret anlaşması imzalandı (+$${n.tradeDailyCoins}/gün).`,
              `Trade pact signed with ${localized.name} (+$${n.tradeDailyCoins}/day).`
            ),
            'positive',
            { category: 'city', title: pickLang(curLang, 'Ticaret Anlaşması İmzalandı', 'Trade Pact Signed') }
          );
        }
        return {
          ...n,
          tradeActive: nextActive,
          relation: nextActive ? Math.min(100, n.relation + 6) : n.relation,
        };
      })
    );
  };

  const handleSendGift = (neighborId: string) => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomNeighborAction('gift', neighborId);
      return;
    }
    const giftCost = 250;
    if (!economyService.spendCoins(giftCost, 'diplomatic_gift')) return;
    const curLang = langRef.current;
    setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
    setNeighbors((prev) =>
      prev.map((n) => {
        if (n.id !== neighborId) return n;
        const localized = localizeNeighborDisplay(n, curLang);
        const nextRel = Math.min(100, n.relation + 18);
        addNewsItem({
          id: 'gift-' + Date.now(),
          text: pickLang(
            curLang,
            `🎁 ${localized.name} şehrine diplomatik hediye konvoyu ($${giftCost}) gönderildi. İlişkiler ${nextRel}/100 düzeyine çıktı.`,
            `🎁 Sent diplomatic gift convoy ($${giftCost}) to ${localized.name}. Relations rose to ${nextRel}/100.`
          ),
          type: 'positive',
        });
        return { ...n, relation: nextRel };
      })
    );
  };

  const handleDeclareWar = (neighborId: string) => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomNeighborAction('war', neighborId);
      return;
    }
    const curLang = langRef.current;
    setNeighbors((prev) =>
      prev.map((n) => {
        if (n.id !== neighborId) return n;
        const localized = localizeNeighborDisplay(n, curLang);
        addNewsItem({
          id: 'war-' + Date.now(),
          text: pickLang(
            curLang,
            `⚔️ ${localized.name} şehrine savaş ilan edildi! Ticaret durdu — Garnizonlarınızı hazırlayın.`,
            `⚔️ War declared on ${localized.name}! Trade halted — ready your Garrisons.`
          ),
          type: 'negative',
        });
        pushNotification(
          pickLang(
            curLang,
            `${localized.name} şehrine savaş ilan edildi! Garnizonlar kurun ve Savaş ve Savunma uyarılarını takip edin.`,
            `War declared on ${localized.name}! Build Garrisons and watch War & Defense alerts.`
          ),
          'negative',
          { category: 'war', title: pickLang(curLang, 'Savaş İlan Edildi', 'War Declared') }
        );
        return {
          ...n,
          atWar: true,
          tradeActive: false,
          relation: 0,
          raidCooldown: 4,
        };
      })
    );
  };

  const handleLaunchRaid = (neighborId: string) => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomNeighborAction('raid', neighborId);
      return;
    }
    const target = neighbors.find((n) => n.id === neighborId);
    if (!target || !target.atWar) return;
    const curLang = langRef.current;
    const localized = localizeNeighborDisplay(target, curLang);

    const roll = Math.floor(Math.random() * 14) - 5;
    const attackStrength = cityDefense + roll;

    if (attackStrength >= target.militaryPower) {
      const loot = Math.min(target.treasury, Math.round(350 * cityLevel + target.treasury * 0.4));
      if (loot > 0) {
        economyService.addCoins(loot, 'war_victory_loot');
      }
      setWarsWon((prev) => prev + 1);
      setMilitiaBonus((prev) => Math.max(0, prev - 5));
      setNeighbors((prev) =>
        prev.map((n) =>
          n.id === neighborId
            ? {
                ...n,
                treasury: Math.max(200, n.treasury - loot),
                militaryPower: Math.max(12, Math.round(n.militaryPower * 0.78)),
              }
            : n
        )
      );
      setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
      addNewsItem({
        id: 'raid-victory-' + Date.now(),
        text: pickLang(
          curLang,
          `🏆 ${localized.name} karşısında zafer! Hazineden +$${loot} ganimet ele geçirildi.`,
          `🏆 Victory over ${localized.name}! Seized +$${loot} from their treasury.`
        ),
        type: 'positive',
      });
      pushNotification(
        pickLang(
          curLang,
          `${localized.name} karşısında zafer! Hazineden +$${loot} ele geçirildi.`,
          `Victory over ${localized.name}! Captured +$${loot} in war spoils.`
        ),
        'positive',
        { category: 'war', title: pickLang(curLang, 'Taarruz Zaferi', 'Raid Victory') }
      );
    } else {
      const loss = Math.min(economyService.getState().coins, 180 * cityLevel);
      if (loss > 0) economyService.spendCoins(loss, 'raid_defeat');
      setMilitiaBonus((prev) => Math.max(0, prev - 5));
      setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
      addNewsItem({
        id: 'raid-defeat-' + Date.now(),
        text: pickLang(
          curLang,
          `💥 ${localized.name} taarruzu başarısız oldu (${cityDefense} savunma / ${target.militaryPower} ordu). $${loss} kaybedildi.`,
          `💥 Raid on ${localized.name} failed (${cityDefense} defense vs ${target.militaryPower} power). Lost $${loss}.`
        ),
        type: 'negative',
      });
      pushNotification(
        pickLang(
          curLang,
          `${localized.name} taarruzu başarısız oldu (${cityDefense} Savunma / ${target.militaryPower} Askeri Güç). $${loss} kaybedildi.`,
          `Raid on ${localized.name} failed (${cityDefense} Defense vs ${target.militaryPower} Military Power). Lost $${loss}.`
        ),
        'negative',
        { category: 'war', title: pickLang(curLang, 'Taarruz Püskürtüldü', 'Raid Repulsed') }
      );
    }
  };

  const handleNegotiatePeace = (neighborId: string) => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomNeighborAction('peace', neighborId);
      return;
    }
    const peaceCost = 300 * cityLevel;
    if (!economyService.spendCoins(peaceCost, 'peace_treaty')) return;
    const curLang = langRef.current;
    setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
    setNeighbors((prev) =>
      prev.map((n) => {
        if (n.id !== neighborId) return n;
        const localized = localizeNeighborDisplay(n, curLang);
        addNewsItem({
          id: 'peace-' + Date.now(),
          text: pickLang(
            curLang,
            `🕊️ ${localized.name} ile $${peaceCost} karşılığında barış antlaşması imzalandı.`,
            `🕊️ Peace treaty signed with ${localized.name} for $${peaceCost}.`
          ),
          type: 'neutral',
        });
        pushNotification(
          pickLang(
            curLang,
            `${localized.name} ile $${peaceCost} karşılığında barış antlaşması imzalandı.`,
            `Peace treaty signed with ${localized.name} for $${peaceCost}.`
          ),
          'neutral',
          { category: 'war', title: pickLang(curLang, 'Barış Antlaşması İmzalandı', 'Peace Treaty Signed') }
        );
        return {
          ...n,
          atWar: false,
          relation: 40,
          raidCooldown: 8,
        };
      })
    );
  };

  const handleMobilizeMilitia = () => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomNeighborAction('militia');
      return;
    }
    const militiaCost = 200;
    if (!economyService.spendCoins(militiaCost, 'mobilize_militia')) return;
    const curLang = langRef.current;
    setMilitiaBonus((prev) => prev + 10);
    setStats((prev) => ({ ...prev, money: economyService.getState().coins }));
    addNewsItem({
      id: 'militia-' + Date.now(),
      text: pickLang(
        curLang,
        '🛡️ Şehir milisleri seferber edildi (+10 Savunma).',
        '🛡️ City militia mobilized (+10 Defense).'
      ),
      type: 'positive',
    });
  };

  // --- Age Technologies (Age of Empires style city research) ---
  const handleResearchTech = useCallback(
    (techId: AgeTechId) => {
      if (multiplayerModeRef.current === 'coop') {
        multiplayerClient.sendRoomResearchTech(techId);
        return;
      }
      const curLang = langRef.current;
      const tech = getAgeTechnologies(curLang).find((t) => t.id === techId);
      if (!tech) return;
      if (cityLevelRef.current < tech.requiredLevel) {
        pushNotification(
          pickLang(
            curLang,
            `${tech.name}, Seviye ${tech.requiredLevel} ile açılır.`,
            `${tech.name} unlocks at Level ${tech.requiredLevel}.`
          ),
          'neutral',
          { category: 'level', title: pickLang(curLang, 'Teknoloji Kilitli', 'Tech Locked') }
        );
        return;
      }
      if (researchedTechsRef.current.includes(techId)) return;

      if (!economyService.spendCoins(tech.cost, `age_tech_${techId}`)) {
        pushNotification(
          pickLang(
            curLang,
            `${tech.name} araştırması için $${tech.cost.toLocaleString()} gerekli.`,
            `Need $${tech.cost.toLocaleString()} to research ${tech.name}.`
          ),
          'negative',
          { category: 'level', title: pickLang(curLang, 'Yetersiz Bakiye', 'Insufficient Funds') }
        );
        return;
      }

      const nextTechs = [...researchedTechsRef.current, techId];
      researchedTechsRef.current = nextTechs;
      setResearchedTechs(nextTechs);
      soundManager.playGoalComplete();
      setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

      addNewsItem({
        id: `tech-${techId}-${Date.now()}`,
        text: pickLang(
          curLang,
          `🏛️ Şehir Teknolojisi Araştırıldı: ${tech.name} (${tech.effectSummary})!`,
          `🏛️ City Tech Researched: ${tech.name} (${tech.effectSummary})!`
        ),
        type: 'positive',
      });
      pushNotification(
        pickLang(
          curLang,
          `${tech.name} artık tüm şehirde aktif: ${tech.effectSummary}.`,
          `${tech.name} is now active city-wide: ${tech.effectSummary}.`
        ),
        'positive',
        { category: 'level', title: pickLang(curLang, 'Teknoloji Araştırıldı', 'Tech Researched') }
      );
    },
    [addNewsItem, pushNotification]
  );

  // --- Request New Land (Unlocks at Level 5 & 1,000 Pop: 10–100 acres, $100,000 per 10 acres) ---
  const handleBuyNewLand = useCallback(
    (acres: number) => {
      if (multiplayerModeRef.current === 'coop') {
        multiplayerClient.sendRoomBuyLand(acres);
        return;
      }
      const curLang = langRef.current;
      const currentLevel = cityLevelRef.current;
      const currentPop = statsRef.current.population;
      const ownedAcres = purchasedAcresRef.current;

      if (currentLevel < NEW_LAND_MIN_LEVEL || currentPop < NEW_LAND_MIN_POPULATION) {
        pushNotification(
          pickLang(
            curLang,
            `Yeni arazi talep etmek için Seviye ${NEW_LAND_MIN_LEVEL} ve ${NEW_LAND_MIN_POPULATION.toLocaleString()} Vatandaş gerekir (mevcut: Seviye ${currentLevel}, ${currentPop.toLocaleString()} Vatandaş).`,
            `Level ${NEW_LAND_MIN_LEVEL} and ${NEW_LAND_MIN_POPULATION.toLocaleString()} Citizens required to buy land (current: Level ${currentLevel}, ${currentPop.toLocaleString()} Citizens).`
          ),
          'neutral',
          { category: 'level', title: pickLang(curLang, 'Yeni Arazi Kilitli', 'New Land Locked') }
        );
        return;
      }

      const normalizedAcres = Math.floor(acres);
      if (
        normalizedAcres < MIN_PURCHASABLE_ACRES ||
        normalizedAcres % ACRES_PER_HOUSE_AREA !== 0 ||
        ownedAcres + normalizedAcres > MAX_PURCHASABLE_ACRES
      ) {
        pushNotification(
          pickLang(
            curLang,
            `${ACRES_PER_HOUSE_AREA} dönüm katları halinde ${MIN_PURCHASABLE_ACRES} ile kalan ${MAX_PURCHASABLE_ACRES - ownedAcres} dönüm arasında alım yapabilirsiniz.`,
            `Purchase between ${MIN_PURCHASABLE_ACRES} and ${MAX_PURCHASABLE_ACRES - ownedAcres} acres in steps of ${ACRES_PER_HOUSE_AREA}.`
          ),
          'negative',
          { category: 'level', title: pickLang(curLang, 'Geçersiz Arazi Talebi', 'Invalid Land Request') }
        );
        return;
      }

      const plotsToAdd = normalizedAcres / ACRES_PER_HOUSE_AREA;
      const cost = plotsToAdd * COST_PER_10_ACRES;

      if (!economyService.spendCoins(cost, `buy_land_${normalizedAcres}_acres`)) {
        pushNotification(
          pickLang(
            curLang,
            `${normalizedAcres} dönüm (${plotsToAdd} konut alanı) satın almak için $${cost.toLocaleString()} gerekli.`,
            `Need $${cost.toLocaleString()} to purchase ${normalizedAcres} acres (${plotsToAdd} house plots).`
          ),
          'negative',
          { category: 'level', title: pickLang(curLang, 'Yetersiz Bakiye', 'Insufficient Funds') }
        );
        return;
      }

      const startIdx = extraLandTilesRef.current.length;
      const coordsToUnlock = NEW_LAND_PLOT_COORDS.slice(startIdx, startIdx + plotsToAdd);
      const addedTiles: TileData[] = coordsToUnlock.map(({ x, y }) => ({
        x,
        y,
        buildingType: BuildingType.None,
        blocked: false,
      }));

      const nextAcres = ownedAcres + addedTiles.length * ACRES_PER_HOUSE_AREA;
      const nextExtraTiles = [...extraLandTilesRef.current, ...addedTiles];
      purchasedAcresRef.current = nextAcres;
      extraLandTilesRef.current = nextExtraTiles;
      setPurchasedAcres(nextAcres);
      setExtraLandTiles(nextExtraTiles);

      soundManager.playGoalComplete();
      setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

      addNewsItem({
        id: `land-${Date.now()}`,
        text: pickLang(
          curLang,
          `Arazi Fermanı Onaylandı: +${normalizedAcres} dönüm (${plotsToAdd} konut alanı) $${cost.toLocaleString()} karşılığında şehre katıldı!`,
          `Land Charter Approved: +${normalizedAcres} acres (${plotsToAdd} house plots) annexed for $${cost.toLocaleString()}!`
        ),
        type: 'positive',
      });
      pushNotification(
        pickLang(
          curLang,
          `Doğu kıyısına $${cost.toLocaleString()} karşılığında +${normalizedAcres} dönüm (${plotsToAdd} inşa edilebilir konut alanı) eklendi. Toplam: ${nextAcres}/${MAX_PURCHASABLE_ACRES} dönüm.`,
          `Added +${normalizedAcres} acres (${plotsToAdd} buildable house plots) on the eastern shore for $${cost.toLocaleString()}. Total: ${nextAcres}/${MAX_PURCHASABLE_ACRES} acres.`
        ),
        'positive',
        { category: 'level', title: pickLang(curLang, 'Yeni Arazi Satın Alındı', 'New Land Purchased') }
      );
    },
    [addNewsItem, pushNotification]
  );

  // --- Request New Landmark (Unlocks at 1,000 Population) ---
  const handleRequestLandmark = useCallback(
    (landmarkId: LandmarkId) => {
      if (multiplayerModeRef.current === 'coop') {
        multiplayerClient.sendRoomLandmark(landmarkId);
        return;
      }
      const curLang = langRef.current;
      const landmark = getLandmarkCatalog(curLang).find((l) => l.id === landmarkId);
      if (!landmark) return;

      const currentPop = statsRef.current.population;
      if (currentPop < landmark.requiredPopulation) {
        pushNotification(
          pickLang(
            curLang,
            `${landmark.name} talebi için ${landmark.requiredPopulation.toLocaleString()} Vatandaş gerekir (mevcut: ${currentPop.toLocaleString()}).`,
            `${landmark.requiredPopulation.toLocaleString()} Citizens required to commission ${landmark.name} (current: ${currentPop.toLocaleString()}).`
          ),
          'neutral',
          { category: 'level', title: pickLang(curLang, 'Anıt Kilitli', 'Landmark Locked') }
        );
        return;
      }
      if (requestedLandmarksRef.current.includes(landmarkId)) return;

      if (!economyService.spendCoins(landmark.cost, `landmark_${landmarkId}`)) {
        pushNotification(
          pickLang(
            curLang,
            `${landmark.name} inşası için $${landmark.cost.toLocaleString()} gerekli.`,
            `Need $${landmark.cost.toLocaleString()} to build ${landmark.name}.`
          ),
          'negative',
          { category: 'level', title: pickLang(curLang, 'Yetersiz Bakiye', 'Insufficient Funds') }
        );
        return;
      }

      const nextLandmarks = [...requestedLandmarksRef.current, landmarkId];
      requestedLandmarksRef.current = nextLandmarks;
      setRequestedLandmarks(nextLandmarks);
      soundManager.playGoalComplete();
      setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

      addNewsItem({
        id: `landmark-${landmarkId}-${Date.now()}`,
        text: pickLang(
          curLang,
          `Şehir Anıtı İnşa Edildi: ${landmark.name} (${landmark.effectSummary}) artık AUTHERION’da yükseliyor!`,
          `City Landmark Built: ${landmark.name} (${landmark.effectSummary}) now stands in AUTHERION!`
        ),
        type: 'positive',
      });
      pushNotification(
        pickLang(
          curLang,
          `${landmark.name} tamamlandı! Aktif bonus: ${landmark.effectSummary}.`,
          `${landmark.name} completed! Active bonus: ${landmark.effectSummary}.`
        ),
        'positive',
        { category: 'level', title: pickLang(curLang, 'Yeni Anıt İnşa Edildi', 'New Landmark Built') }
      );
    },
    [addNewsItem, pushNotification]
  );

  // --- Level / Age Advancement (Upgrades the existing city with new architecture, capacity, defense & features) ---
  const handleAdvanceLevel = () => {
    if (multiplayerModeRef.current === 'coop') {
      multiplayerClient.sendRoomAdvanceLevel();
      return;
    }
    const curLang = langRef.current;
    const nextLevel = cityLevel + 1;
    const coinsReward = 1000 + cityLevel * 500;
    const gemsReward = 25 * cityLevel;

    economyService.addCoins(coinsReward, 'level_map_complete');
    economyService.addGems(gemsReward, 'level_map_complete');

    shownHintsRef.current.clear();
    setCityLevel(nextLevel);
    cityLevelRef.current = nextLevel;

    levelCompletedReadyRef.current = false;
    setLevelCompletedReady(false);

    const updatedCoins = economyService.getState().coins;
    setStats((prev) => ({
      ...prev,
      money: updatedCoins,
    }));

    const nextObjectives = getLevelObjectives(nextLevel, curLang);
    const nextBonuses = getAgeBonuses(nextLevel, curLang);
    addNewsItem({
      id: 'next-level-' + Date.now(),
      text: pickLang(
        curLang,
        `Çağ Atlandı! Şehir Seviye ${nextLevel} (${nextObjectives.eraName}) düzeyine yükseldi: ${nextBonuses.visualUpgradeSummary}!`,
        `Age Advanced! City upgraded to Level ${nextLevel} (${nextObjectives.eraName}): ${nextBonuses.visualUpgradeSummary}!`
      ),
      type: 'positive',
    });
    pushNotification(
      pickLang(
        curLang,
        `Seviye ${nextLevel} (${nextObjectives.eraName}) dönemine hoş geldiniz! Şehriniz ${nextBonuses.visualUpgradeSummary}, Ev başına ${nextBonuses.houseCapacity} Vatandaş, +%${Math.round((nextBonuses.incomeMultiplier - 1) * 100)} Gelir ve +${nextBonuses.fortificationDefense} Sur Savunması ile gelişti. Ödüller: +$${coinsReward.toLocaleString()} Altın ve +${gemsReward} Mücevher.`,
        `Welcome to Level ${nextLevel} (${nextObjectives.eraName})! Your city gained ${nextBonuses.visualUpgradeSummary}, ${nextBonuses.houseCapacity} Citizens/House, +${Math.round((nextBonuses.incomeMultiplier - 1) * 100)}% Income, and +${nextBonuses.fortificationDefense} Wall Defense. Rewards: +$${coinsReward.toLocaleString()} Coins & +${gemsReward} Gems.`
      ),
      'positive',
      {
        category: 'level',
        title: pickLang(curLang, `Çağ Atlandı · Seviye ${nextLevel}`, `Age Advanced · Level ${nextLevel}`),
      }
    );

    if (aiEnabled) {
      setTimeout(() => fetchNewGoal(), 400);
    }

    if (!billingService.isVIP()) {
      void adService.showInterstitialIfReady();
    }
  };

  const handleToggleMute = useCallback(() => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
  }, []);

  const handleResolveDilemma = useCallback(
    (choice: CityEventChoice) => {
      if (multiplayerModeRef.current === 'coop') {
        const idx = activeDilemmaRef.current
          ? activeDilemmaRef.current.choices.indexOf(choice)
          : 0;
        multiplayerClient.sendRoomResolveDilemma(Math.max(0, idx));
        return;
      }
      const curLang = langRef.current;
      if (choice.coinsDelta && choice.coinsDelta > 0) {
        economyService.addCoins(choice.coinsDelta, 'city_dilemma');
        soundManager.playCash();
      } else if (choice.coinsDelta && choice.coinsDelta < 0) {
        const spend = Math.min(economyService.getState().coins, Math.abs(choice.coinsDelta));
        if (spend > 0) economyService.spendCoins(spend, 'city_dilemma');
        soundManager.playPlace();
      } else {
        soundManager.playPlace();
      }

      if (choice.approvalDelta) {
        setDilemmaApprovalMod((prev) => Math.max(-35, Math.min(35, prev + choice.approvalDelta!)));
      }
      if (choice.defenseDelta) {
        setMilitiaBonus((prev) => Math.max(0, prev + choice.defenseDelta!));
      }
      if (choice.relationDelta) {
        setNeighbors((prev) =>
          prev.map((n) => ({
            ...n,
            relation: Math.max(0, Math.min(100, n.relation + choice.relationDelta!)),
          }))
        );
      }

      const updatedCoins = economyService.getState().coins;
      setStats((prev) => {
        const nextPop = Math.max(0, prev.population + (choice.popDelta ?? 0));
        return { ...prev, money: updatedCoins, population: nextPop };
      });

      addNewsItem({
        id: 'dilemma-' + Date.now(),
        text: pickLang(
          curLang,
          `Şehir Kararı: ${choice.outcomeText}`,
          `City Decree: ${choice.outcomeText}`
        ),
        type: (choice.approvalDelta ?? 0) < 0 ? 'neutral' : 'positive',
      });
      pushNotification(
        choice.outcomeText,
        (choice.approvalDelta ?? 0) < 0 ? 'negative' : 'positive',
        { category: 'council', title: choice.label }
      );
      activeDilemmaRef.current = null;
      setActiveDilemma(null);
    },
    [addNewsItem, pushNotification]
  );

  const handleClaimReward = () => {
    if (currentGoal && currentGoal.completed) {
      const curLang = langRef.current;
      economyService.addCoins(currentGoal.reward, 'goal_completion');
      soundManager.playCash();
      setStats((prev) => ({ ...prev, money: economyService.getState().coins }));

      addNewsItem({
        id: Date.now().toString(),
        text: pickLang(
          curLang,
          `Hedef tamamlandı! +$${currentGoal.reward} hazineye aktarıldı.`,
          `Goal completed! +$${currentGoal.reward} added to treasury.`
        ),
        type: 'positive',
      });
      analyticsService.trackEvent('achievement_unlocked', {
        description: currentGoal.description,
        reward: currentGoal.reward,
      });

      setCurrentGoal(null);
      fetchNewGoal();
    }
  };

  const saveGame = useCallback(
    (
      currentGrid: Grid,
      currentStats: CityStats,
      goal: AIGoal | null,
      currentAi: boolean,
      currentNews: NewsItem[]
    ) => {
      if (multiplayerModeRef.current === 'coop') return;
      try {
        const saveData = {
          grid: currentGrid,
          stats: currentStats,
          economy: economyService.getState(),
          currentGoal: goal,
          aiEnabled: currentAi,
          newsFeed: currentNews,
          history: historyRef.current,
          cityLevel: cityLevelRef.current,
          researchedTechs: researchedTechsRef.current,
          purchasedAcres: purchasedAcresRef.current,
          extraLandTiles: extraLandTilesRef.current,
          landmarks: requestedLandmarksRef.current,
          daysUntilElection,
          activePolicy: activePolicyRef.current,
          lastElectionResult,
          neighbors: neighborsRef.current,
          militiaBonus: militiaBonusRef.current,
          dilemmaApprovalMod: dilemmaApprovalModRef.current,
          warsWon,
          savedAt: Date.now(),
        };
        if (multiplayerModeRef.current === 'world') {
          localStorage.setItem('autherion_world_save', JSON.stringify(saveData));
          setHasWorldSave(true);
        } else {
          localStorage.setItem('autherion_save', JSON.stringify(saveData));
          setHasSave(true);
        }
      } catch (err) {
        console.error('Failed to save city:', err);
      }
    },
    [daysUntilElection, lastElectionResult, warsWon]
  );

  // --- Auto-Save Every 10 Days (Local & Global World only) ---
  useEffect(() => {
    if (!gameStarted || multiplayerMode === 'coop') return;

    if (stats.day > 1 && stats.day % 10 === 0 && lastSavedDayRef.current !== stats.day) {
      lastSavedDayRef.current = stats.day;
      saveGame(grid, stats, currentGoal, aiEnabled, newsFeed);
      if (stats.day % 30 === 0) {
        addNewsItem({
          id: 'autosave-' + Date.now() + Math.random(),
          text: pickLang(
            langRef.current,
            `Şehir ilerlemesi ${stats.day}. günde otomatik kaydedildi.`,
            `City progress auto-saved on day ${stats.day}.`
          ),
          type: 'positive',
        });
      }
    }
  }, [stats, grid, currentGoal, aiEnabled, newsFeed, gameStarted, multiplayerMode, addNewsItem, saveGame]);

  const handleStart = (enabled: boolean) => {
    const curLang = langRef.current;
    setMultiplayerMode('none');
    multiplayerModeRef.current = 'none';
    try {
      localStorage.removeItem('autherion_local_economy_backup');
    } catch {
      // ignore
    }
    economyService.resetAllProgress();
    shownHintsRef.current.clear();
    setSelectedTool(BuildingType.Road);
    setCityLevel(1);
    cityLevelRef.current = 1;
    const initialGrid = createInitialGrid(1);
    gridRef.current = initialGrid;
    setGrid(initialGrid);
    researchedTechsRef.current = [];
    setResearchedTechs([]);
    purchasedAcresRef.current = 0;
    setPurchasedAcres(0);
    extraLandTilesRef.current = [];
    setExtraLandTiles([]);
    requestedLandmarksRef.current = [];
    setRequestedLandmarks([]);
    setNeighbors(createInitialNeighbors(1, curLang));
    setDaysUntilElection(ELECTION_TERM_DAYS);
    setActivePolicy(null);
    setLastElectionResult(null);
    isElectionDayRef.current = false;
    setIsElectionDay(false);
    setShowWorld(false);
    levelCompletedReadyRef.current = false;
    setLevelCompletedReady(false);
    setMilitiaBonus(0);
    setWarsWon(0);
    setDilemmaApprovalMod(0);
    activeDilemmaRef.current = null;
    setActiveDilemma(null);
    setGameSpeed(1);
    nextDilemmaDayRef.current = INITIAL_DILEMMA_DELAY_DAYS;
    nextNewsDayRef.current = 12;

    const startingCoins = economyService.getState().coins;
    setStats({ money: startingCoins, population: 20, day: 1, weather: WeatherType.Sunny });
    setHistory([{ day: 1, money: startingCoins, population: 20 }]);
    setCurrentGoal(null);
    const lv1 = getLevelObjectives(1, curLang);
    setNewsFeed([
      {
        id: Date.now().toString() + Math.random(),
        text: pickLang(
          curLang,
          `AUTHERION’a Hoş Geldiniz (${lv1.eraName})! Şehrinizi bir sonraki Çağa yükseltmek için ${lv1.targetTiles} karo inşa edin ve ${lv1.targetPopulation} Vatandaşa ulaşın.`,
          `Welcome to AUTHERION (${lv1.eraName})! Build ${lv1.targetTiles} tiles and reach ${lv1.targetPopulation} Citizens to advance your city.`
        ),
        type: 'positive',
      },
    ]);
    setCityNotifications([
      {
        id: 'welcome-notif-' + Date.now(),
        category: 'city',
        title: pickLang(curLang, `Seviye 1 · ${lv1.eraName}`, `Level 1 · ${lv1.eraName}`),
        text: pickLang(
          curLang,
          `${lv1.targetTiles} karo inşa edin ve ${lv1.targetPopulation} Vatandaşa ulaşın. Çağ yükseltmeleri için istediğiniz zaman Menüyü veya Rehberi açın.`,
          `Build ${lv1.targetTiles} tiles and reach ${lv1.targetPopulation} Citizens. Open Menu or Guide anytime for Age upgrades.`
        ),
        type: 'neutral',
        day: 1,
        read: false,
      },
    ]);
    setAiEnabled(enabled);
    setGameStarted(true);
    soundManager.startMusic();

    analyticsService.trackEvent('new_player_start', { ai_enabled: enabled });
    analyticsService.trackEvent('new_player', { ai_enabled: enabled });
    analyticsService.trackEvent('city_created', { name: 'AUTHERION', ai_enabled: enabled });

    storageService.startAutoSyncLoop(() => ({
      grid: gridRef.current,
      stats: statsRef.current,
      history: historyRef.current,
      currentGoal: goalRef.current,
      aiEnabled: aiEnabledRef.current,
      newsFeed: newsFeedRef.current || [],
      extraData: {
        cityLevel: cityLevelRef.current,
        researchedTechs: researchedTechsRef.current,
        purchasedAcres: purchasedAcresRef.current,
        extraLandTiles: extraLandTilesRef.current,
        landmarks: requestedLandmarksRef.current,
        activePolicy: activePolicyRef.current,
        neighbors: neighborsRef.current,
        militiaBonus: militiaBonusRef.current,
        dilemmaApprovalMod: dilemmaApprovalModRef.current,
      },
    }));
  };

  const handleResume = async () => {
    try {
      setMultiplayerMode('none');
      multiplayerModeRef.current = 'none';
      const curLang = langRef.current;
      const saved = localStorage.getItem('autherion_save');

      if (saved) {
        const parsed = JSON.parse(saved);
        const {
          grid: savedGrid,
          citySections: savedCitySections,
          stats: savedStats,
          currentGoal: savedGoal,
          aiEnabled: savedAi,
          newsFeed: savedNews,
          history: savedHistory,
          economy: savedEco,
          purchases: savedPurchases,
          cityLevel: savedLevel,
          researchedTechs: savedTechs,
          purchasedAcres: savedAcres,
          extraLandTiles: savedExtraLandTiles,
          landmarks: savedLandmarks,
          daysUntilElection: savedElectionDays,
          activePolicy: savedPolicy,
          lastElectionResult: savedElectionResult,
          neighbors: savedNeighbors,
          militiaBonus: savedMilitia,
          dilemmaApprovalMod: savedDilemmaApproval,
          warsWon: savedWarsWon,
        } = parsed;

        const loadedLevel = typeof savedLevel === 'number' ? savedLevel : 1;
        let restoredGrid: Grid | null = Array.isArray(savedGrid) ? savedGrid : null;
        if (!restoredGrid && Array.isArray(savedCitySections) && savedCitySections.length > 0) {
          // Migrate legacy multi-section saves back to the richest single city grid
          const sorted = [...savedCitySections].sort(
            (a, b) =>
              (Array.isArray(b?.grid) ? countBuiltTiles(b.grid) : 0) -
              (Array.isArray(a?.grid) ? countBuiltTiles(a.grid) : 0)
          );
          if (Array.isArray(sorted[0]?.grid)) {
            restoredGrid = sorted[0].grid;
          }
        }
        const finalGrid = restoredGrid ?? createInitialGrid(1);
        gridRef.current = finalGrid;
        setGrid(finalGrid);

        const loadedTechs: AgeTechId[] = Array.isArray(savedTechs)
          ? (savedTechs as AgeTechId[])
          : [];
        researchedTechsRef.current = loadedTechs;
        setResearchedTechs(loadedTechs);

        const loadedAcres =
          typeof savedAcres === 'number'
            ? Math.max(0, Math.min(MAX_PURCHASABLE_ACRES, Math.floor(savedAcres / ACRES_PER_HOUSE_AREA) * ACRES_PER_HOUSE_AREA))
            : 0;
        const expectedExtraCount = loadedAcres / ACRES_PER_HOUSE_AREA;
        const rawExtraTiles = Array.isArray(savedExtraLandTiles) ? savedExtraLandTiles : [];
        const restoredExtraTiles: TileData[] = NEW_LAND_PLOT_COORDS.slice(0, expectedExtraCount).map(
          ({ x, y }) => {
            const match = rawExtraTiles.find(
              (t: TileData) => t && t.x === x && t.y === y
            );
            return {
              x,
              y,
              buildingType: match?.buildingType || BuildingType.None,
              blocked: Boolean(match?.blocked),
            };
          }
        );
        purchasedAcresRef.current = loadedAcres;
        setPurchasedAcres(loadedAcres);
        extraLandTilesRef.current = restoredExtraTiles;
        setExtraLandTiles(restoredExtraTiles);

        const loadedLandmarks: LandmarkId[] = Array.isArray(savedLandmarks)
          ? (savedLandmarks as LandmarkId[])
          : [];
        requestedLandmarksRef.current = loadedLandmarks;
        setRequestedLandmarks(loadedLandmarks);

        if (savedEco) {
          economyService.setState(savedEco);
        } else {
          try {
            const ecoBackup = localStorage.getItem('autherion_local_economy_backup');
            if (ecoBackup) economyService.setState(JSON.parse(ecoBackup));
          } catch {
            // ignore
          }
        }
        if (savedPurchases) billingService.resetPurchases();

        setCityLevel(loadedLevel);
        cityLevelRef.current = loadedLevel;
        const rawElectionDays =
          typeof savedElectionDays === 'number' ? savedElectionDays : ELECTION_TERM_DAYS;
        const loadedUnlocksForElection = getUnlockStatus(
          loadedLevel,
          savedStats?.population || 20,
          savedStats?.day || 1
        );
        const loadedElectionDays =
          !loadedUnlocksForElection.elections && rawElectionDays <= 60
            ? ELECTION_TERM_DAYS
            : rawElectionDays;
        setDaysUntilElection(loadedElectionDays);
        const electionReady = loadedUnlocksForElection.elections && loadedElectionDays <= 0;
        isElectionDayRef.current = electionReady;
        setIsElectionDay(electionReady);
        setActivePolicy(savedPolicy ?? null);
        setLastElectionResult(savedElectionResult ?? null);
        setNeighbors(
          Array.isArray(savedNeighbors) ? savedNeighbors : createInitialNeighbors(loadedLevel, curLang)
        );
        setMilitiaBonus(typeof savedMilitia === 'number' ? savedMilitia : 0);
        setDilemmaApprovalMod(typeof savedDilemmaApproval === 'number' ? savedDilemmaApproval : 0);
        setWarsWon(typeof savedWarsWon === 'number' ? savedWarsWon : 0);
        activeDilemmaRef.current = null;
        setActiveDilemma(null);
        setGameSpeed(1);

        const currentCoins = economyService.getState().coins;
        const finalStats = {
          ...savedStats,
          money: currentCoins,
        };
        setStats(finalStats);
        nextDilemmaDayRef.current = (finalStats.day || 1) + 250;
        nextNewsDayRef.current = (finalStats.day || 1) + 12;

        const loadedObjs = getLevelObjectives(loadedLevel, curLang);
        const loadedBuiltCount = countBuiltTiles(finalGrid, restoredExtraTiles);
        const isLoadedLevelComplete =
          loadedBuiltCount >= loadedObjs.targetTiles &&
          (finalStats.population || 0) >= loadedObjs.targetPopulation;
        levelCompletedReadyRef.current = isLoadedLevelComplete;
        setLevelCompletedReady(isLoadedLevelComplete);
        setCityNotifications(
          isLoadedLevelComplete
            ? [
                {
                  id: 'resume-lvl-complete-' + Date.now(),
                  category: 'level',
                  title: pickLang(curLang, `Seviye ${loadedLevel} Tamamlandı`, `Level ${loadedLevel} Complete`),
                  text: pickLang(
                    curLang,
                    `Hedeflere ulaşıldı! Bir sonraki Çağa yükseltmeye hazır olduğunuzda üst çubuktan Seviyeler bölümünü açın.`,
                    `Targets reached! Open Levels in the top bar whenever you are ready to advance.`
                  ),
                  type: 'positive',
                  day: finalStats.day || 1,
                  read: false,
                },
              ]
            : []
        );

        if (savedHistory) setHistory(savedHistory);
        else
          setHistory([
            { day: finalStats.day || 1, money: currentCoins, population: finalStats.population },
          ]);
        const loadedUnlocks = getUnlockStatus(
          loadedLevel,
          finalStats.population || 20,
          finalStats.day || 1
        );
        if (savedGoal !== undefined) {
          const isSavedGoalValid =
            savedGoal &&
            typeof savedGoal.description === 'string' &&
            !(
              savedGoal.targetType === 'building_count' &&
              ((savedGoal.buildingType === BuildingType.Industrial && !loadedUnlocks.industrial) ||
                (savedGoal.buildingType === BuildingType.Defense && !loadedUnlocks.defense))
            ) &&
            !hasLockedFeatureReference(savedGoal.description, loadedLevel, loadedUnlocks);
          setCurrentGoal(isSavedGoalValid ? savedGoal : null);
        }
        if (savedAi !== undefined) setAiEnabled(savedAi);
        const legacySillyNewsRegex =
          /\b(whiskers|raccoon|raccoons|ufo|donuts|optional tuesday|ice cubes|squirrels|hydrant|espresso|leaf boats|snowball|cinnamon rolls|seagulls|spilled coffees)\b/i;
        if (Array.isArray(savedNews)) {
          setNewsFeed(
            savedNews.filter(
              (item: NewsItem) =>
                item &&
                typeof item.text === 'string' &&
                !hasLockedFeatureReference(item.text, loadedLevel, loadedUnlocks) &&
                !legacySillyNewsRegex.test(item.text)
            )
          );
        }

        lastSavedDayRef.current = finalStats.day || 0;
        setGameStarted(true);
        soundManager.startMusic();

        analyticsService.trackEvent('returning_player_resume', { day: finalStats.day });
        analyticsService.trackEvent('returning_player', { day: finalStats.day });

        storageService.startAutoSyncLoop(() => ({
          grid: gridRef.current,
          stats: statsRef.current,
          history: historyRef.current,
          currentGoal: goalRef.current,
          aiEnabled: aiEnabledRef.current,
          newsFeed: newsFeedRef.current || [],
          extraData: {
            cityLevel: cityLevelRef.current,
            researchedTechs: researchedTechsRef.current,
            purchasedAcres: purchasedAcresRef.current,
            extraLandTiles: extraLandTilesRef.current,
            landmarks: requestedLandmarksRef.current,
            activePolicy: activePolicyRef.current,
            neighbors: neighborsRef.current,
            militiaBonus: militiaBonusRef.current,
            dilemmaApprovalMod: dilemmaApprovalModRef.current,
          },
        }));

        setTimeout(() => {
          addNewsItem({
            id: 'resume-' + Date.now() + Math.random(),
            text: pickLang(
              curLang,
              `💾 Tekrar hoş geldiniz! Seviye ${loadedLevel} oyununa ${finalStats.day || 1}. günden devam edildi.`,
              `💾 Welcome back! Resumed Level ${loadedLevel} on day ${finalStats.day || 1}.`
            ),
            type: 'positive',
          });
        }, 200);
      }
    } catch (err) {
      console.error('Failed to resume game:', err);
    }
  };

  const handleManualSave = useCallback(async () => {
    if (multiplayerModeRef.current === 'coop') return;
    const curLang = langRef.current;
    saveGame(grid, stats, currentGoal, aiEnabled, newsFeed);
    if (multiplayerModeRef.current === 'world') {
      addNewsItem({
        id: 'world-save-' + Date.now() + Math.random(),
        text: pickLang(
          curLang,
          `💾 Dünya şehriniz ${stats.day}. günde kaydedildi!`,
          `💾 Global World city saved on day ${stats.day}!`
        ),
        type: 'positive',
      });
      return;
    }
    await storageService.saveGame(
      grid,
      stats,
      history,
      currentGoal,
      aiEnabled,
      newsFeed,
      {
        cityLevel,
        researchedTechs,
        purchasedAcres,
        extraLandTiles,
        landmarks: requestedLandmarks,
        daysUntilElection,
        activePolicy,
        lastElectionResult,
        neighbors,
        militiaBonus,
        dilemmaApprovalMod,
        warsWon,
      }
    );
    setHasSave(true);
    addNewsItem({
      id: 'manual-save-' + Date.now() + Math.random(),
      text: pickLang(
        curLang,
        `💾 Oyun ${stats.day}. günde yerele kaydedildi!`,
        `💾 Game saved locally on day ${stats.day}!`
      ),
      type: 'positive',
    });
  }, [
    grid,
    stats,
    history,
    currentGoal,
    aiEnabled,
    newsFeed,
    addNewsItem,
    saveGame,
    cityLevel,
    researchedTechs,
    purchasedAcres,
    extraLandTiles,
    requestedLandmarks,
    daysUntilElection,
    activePolicy,
    lastElectionResult,
    neighbors,
    militiaBonus,
    dilemmaApprovalMod,
    warsWon,
  ]);

  const handleWipeSave = useCallback(() => {
    try {
      localStorage.removeItem('autherion_save');
      localStorage.removeItem('autherion_economy');
      localStorage.removeItem('autherion_local_economy_backup');
      localStorage.removeItem('autherion_purchases');
      economyService.resetAllProgress();
      billingService.resetPurchases();
      setHasSave(false);
      addNewsItem({
        id: 'wipe-save-' + Date.now() + Math.random(),
        text: pickLang(
          langRef.current,
          '🗑️ Kayıtlı oyun yerel depolamadan silindi.',
          '🗑️ Saved game deleted from local storage.'
        ),
        type: 'negative',
      });
    } catch (err) {
      console.error('Failed to delete save:', err);
    }
  }, [addNewsItem]);

  // --- Multiplayer Lobby & Session Handlers ---
  const backupLocalEconomyIfNeeded = useCallback(() => {
    try {
      const localSaveRaw = localStorage.getItem('autherion_save');
      if (localSaveRaw) {
        const parsed = JSON.parse(localSaveRaw);
        if (!parsed?.economy && !localStorage.getItem('autherion_local_economy_backup')) {
          const ecoRaw = localStorage.getItem('autherion_economy');
          if (ecoRaw) localStorage.setItem('autherion_local_economy_backup', ecoRaw);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const handleJoinGlobalWorld = useCallback(
    ({
      mayorName,
      cityName,
      resumeExisting,
    }: {
      mayorName: string;
      cityName: string;
      resumeExisting: boolean;
    }) => {
      const curLang = langRef.current;
      storageService.stopAutoSyncLoop();
      backupLocalEconomyIfNeeded();
      setMpLobbyError(null);
      setIsMpConnecting(true);

      let joinLevel = 1;
      let joinPop = 20;
      let joinMoney = 2500;
      let joinDay = 1;
      let joinDefense = 0;
      let joinApproval = 70;
      let joinBuiltTiles = 0;
      let joinWarsWon = 0;

      let loadedWorld = false;
      if (resumeExisting) {
        try {
          const raw = localStorage.getItem('autherion_world_save');
          if (raw) {
            const parsed = JSON.parse(raw);
            const loadedGrid: Grid = Array.isArray(parsed.grid)
              ? parsed.grid
              : createInitialGrid(1);
            const loadedLevel = typeof parsed.cityLevel === 'number' ? parsed.cityLevel : 1;
            const loadedTechs: AgeTechId[] = Array.isArray(parsed.researchedTechs)
              ? parsed.researchedTechs
              : [];
            const loadedAcres =
              typeof parsed.purchasedAcres === 'number'
                ? Math.max(
                    0,
                    Math.min(
                      MAX_PURCHASABLE_ACRES,
                      Math.floor(parsed.purchasedAcres / ACRES_PER_HOUSE_AREA) *
                        ACRES_PER_HOUSE_AREA
                    )
                  )
                : 0;
            const expectedExtraCount = loadedAcres / ACRES_PER_HOUSE_AREA;
            const rawExtraTiles = Array.isArray(parsed.extraLandTiles)
              ? parsed.extraLandTiles
              : [];
            const restoredExtra: TileData[] = NEW_LAND_PLOT_COORDS.slice(0, expectedExtraCount).map(
              ({ x, y }) => {
                const match = rawExtraTiles.find((t: TileData) => t && t.x === x && t.y === y);
                return {
                  x,
                  y,
                  buildingType: match?.buildingType || BuildingType.None,
                  blocked: Boolean(match?.blocked),
                };
              }
            );
            const loadedLandmarks: LandmarkId[] = Array.isArray(parsed.landmarks)
              ? parsed.landmarks
              : [];
            const loadedNeighbors: NeighborCity[] = Array.isArray(parsed.neighbors)
              ? parsed.neighbors
              : createInitialNeighbors(loadedLevel, curLang);
            const loadedPolicy: ActivePolicy | null = parsed.activePolicy ?? null;
            const loadedMilitia = typeof parsed.militiaBonus === 'number' ? parsed.militiaBonus : 0;
            const loadedDilemmaApp =
              typeof parsed.dilemmaApprovalMod === 'number' ? parsed.dilemmaApprovalMod : 0;
            const loadedWars = typeof parsed.warsWon === 'number' ? parsed.warsWon : 0;
            const loadedStats: CityStats = parsed.stats || {
              money: 2500,
              population: 20,
              day: 1,
              weather: WeatherType.Sunny,
            };

            if (parsed.economy) {
              economyService.setState(parsed.economy);
            } else {
              economyService.setState({
                ...economyService.getState(),
                coins: typeof loadedStats.money === 'number' ? loadedStats.money : 2500,
              });
            }
            const currentCoins = economyService.getState().coins;

            gridRef.current = loadedGrid;
            setGrid(loadedGrid);
            researchedTechsRef.current = loadedTechs;
            setResearchedTechs(loadedTechs);
            purchasedAcresRef.current = loadedAcres;
            setPurchasedAcres(loadedAcres);
            extraLandTilesRef.current = restoredExtra;
            setExtraLandTiles(restoredExtra);
            requestedLandmarksRef.current = loadedLandmarks;
            setRequestedLandmarks(loadedLandmarks);
            cityLevelRef.current = loadedLevel;
            setCityLevel(loadedLevel);
            setNeighbors(loadedNeighbors);
            setActivePolicy(loadedPolicy);
            setLastElectionResult(parsed.lastElectionResult ?? null);
            setMilitiaBonus(loadedMilitia);
            setDilemmaApprovalMod(loadedDilemmaApp);
            setWarsWon(loadedWars);
            const finalStats = { ...loadedStats, money: currentCoins };
            setStats(finalStats);
            setHistory(
              Array.isArray(parsed.history)
                ? parsed.history
                : [{ day: finalStats.day, money: currentCoins, population: finalStats.population }]
            );
            setNewsFeed(Array.isArray(parsed.newsFeed) ? parsed.newsFeed : []);
            setAiEnabled(parsed.aiEnabled ?? true);
            setCurrentGoal(parsed.currentGoal ?? null);
            setGameSpeed(1);
            lastSavedDayRef.current = finalStats.day || 0;

            joinLevel = loadedLevel;
            joinPop = finalStats.population;
            joinMoney = currentCoins;
            joinDay = finalStats.day;
            joinDefense = computeCityDefense(
              loadedGrid,
              loadedLevel,
              loadedPolicy,
              loadedMilitia,
              loadedTechs,
              restoredExtra,
              loadedLandmarks
            );
            joinApproval = computeCitizenApproval(
              loadedGrid,
              finalStats.weather,
              loadedNeighbors,
              loadedPolicy,
              loadedDilemmaApp,
              loadedTechs,
              restoredExtra,
              loadedLandmarks,
              0
            );
            joinBuiltTiles = countBuiltTiles(loadedGrid, restoredExtra);
            joinWarsWon = loadedWars;
            loadedWorld = true;
          }
        } catch {
          loadedWorld = false;
        }
      }

      if (!loadedWorld) {
        economyService.resetAllProgress();
        shownHintsRef.current.clear();
        setSelectedTool(BuildingType.Road);
        setCityLevel(1);
        cityLevelRef.current = 1;
        const freshGrid = createInitialGrid(1);
        gridRef.current = freshGrid;
        setGrid(freshGrid);
        researchedTechsRef.current = [];
        setResearchedTechs([]);
        purchasedAcresRef.current = 0;
        setPurchasedAcres(0);
        extraLandTilesRef.current = [];
        setExtraLandTiles([]);
        requestedLandmarksRef.current = [];
        setRequestedLandmarks([]);
        const initNeighbors = createInitialNeighbors(1, curLang);
        setNeighbors(initNeighbors);
        setDaysUntilElection(ELECTION_TERM_DAYS);
        setActivePolicy(null);
        setLastElectionResult(null);
        isElectionDayRef.current = false;
        setIsElectionDay(false);
        setShowWorld(false);
        levelCompletedReadyRef.current = false;
        setLevelCompletedReady(false);
        setMilitiaBonus(0);
        setWarsWon(0);
        setDilemmaApprovalMod(0);
        activeDilemmaRef.current = null;
        setActiveDilemma(null);
        setGameSpeed(1);
        nextDilemmaDayRef.current = INITIAL_DILEMMA_DELAY_DAYS;
        nextNewsDayRef.current = 12;

        const startingCoins = economyService.getState().coins;
        setStats({ money: startingCoins, population: 20, day: 1, weather: WeatherType.Sunny });
        setHistory([{ day: 1, money: startingCoins, population: 20 }]);
        setCurrentGoal(null);
        setAiEnabled(true);
        setNewsFeed([
          {
            id: 'world-welcome-' + Date.now(),
            text: pickLang(
              curLang,
              `🌍 ${cityName} Küresel Dünya arenasına katıldı! Dünya sıralaması, ticaret ve savaşlar için Dünya panelini açın.`,
              `🌍 ${cityName} entered the Global World arena! Open the World panel for rankings, trade & warfare.`
            ),
            type: 'positive',
          },
        ]);
        setCityNotifications([]);
        lastSavedDayRef.current = 1;

        joinMoney = startingCoins;
        joinDefense = computeCityDefense(freshGrid, 1, null, 0, [], [], []);
        joinApproval = computeCitizenApproval(
          freshGrid,
          WeatherType.Sunny,
          initNeighbors,
          null,
          0,
          [],
          [],
          [],
          0
        );
        joinBuiltTiles = countBuiltTiles(freshGrid, []);
      }

      multiplayerClient.joinGlobalWorld({
        playerToken: getOrCreatePlayerToken(),
        mayorName,
        cityName,
        cityLevel: joinLevel,
        population: joinPop,
        money: joinMoney,
        day: joinDay,
        defense: joinDefense,
        approval: joinApproval,
        builtTiles: joinBuiltTiles,
        warsWon: joinWarsWon,
      });
    },
    [backupLocalEconomyIfNeeded]
  );

  const handleCreateCoopRoom = useCallback(
    ({
      mayorName,
      roomName,
      visibility,
    }: {
      mayorName: string;
      roomName: string;
      visibility: MultiplayerVisibility;
    }) => {
      storageService.stopAutoSyncLoop();
      setMpLobbyError(null);
      setIsMpConnecting(true);
      multiplayerClient.createCoopRoom({ mayorName, roomName, visibility });
    },
    []
  );

  const handleJoinCoopRoom = useCallback(
    ({ mayorName, roomCode }: { mayorName: string; roomCode: string }) => {
      storageService.stopAutoSyncLoop();
      setMpLobbyError(null);
      setIsMpConnecting(true);
      multiplayerClient.joinCoopRoom({ mayorName, roomCode });
    },
    []
  );

  const handleLeaveMultiplayer = useCallback(() => {
    if (multiplayerModeRef.current === 'world') {
      saveGame(gridRef.current, statsRef.current, goalRef.current, aiEnabledRef.current, newsFeedRef.current);
    }
    multiplayerClient.disconnect();
    storageService.stopAutoSyncLoop();
    setMultiplayerMode('none');
    multiplayerModeRef.current = 'none';
    setCoopRoomSnapshot(null);
    setCoopPlayerId(null);
    coopPlayerIdRef.current = null;
    setRemoteCursors([]);
    setWorldMe(null);
    setWorldCities([]);
    setMpChat([]);
    setShowWorld(false);
    setGameStarted(false);
    setIsMpConnecting(false);
    setMpLobbyError(null);
    if (typeof window !== 'undefined' && window.location.search.includes('room=')) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [saveGame]);

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden selection:bg-transparent selection:text-transparent bg-sky-900">
      {/* 3D Rendering Layer (Single evolving city + annexed acres + commissioned landmarks) */}
      <IsoMap
        grid={grid}
        extraLandTiles={extraLandTiles}
        cityLevel={cityLevel}
        researchedTechs={researchedTechs}
        landmarks={requestedLandmarks}
        onTileClick={handleTileClick}
        hoveredTool={selectedTool}
        population={stats.population}
        weather={stats.weather}
        remoteCursors={multiplayerMode === 'coop' ? remoteCursors : []}
        onTileHoverChange={
          multiplayerMode === 'coop'
            ? (coords) => multiplayerClient.sendCursor(coords?.x ?? null, coords?.y ?? null)
            : undefined
        }
      />

      {/* Start Screen Overlay (Local-Only + Multiplayer button disabled for now) */}
      {!gameStarted && (
        <StartScreen
          onStart={handleStart}
          onResume={handleResume}
          onOpenMultiplayer={() => {
            setMpLobbyError(null);
            setShowMultiplayerLobby(true);
          }}
          multiplayerDisabled
          hasSave={hasSave}
        />
      )}

      {/* UI Layer (Player release: developer & editorial tools locked) */}
      {gameStarted && (
        <UIOverlay
          stats={stats}
          selectedTool={selectedTool}
          onSelectTool={setSelectedTool}
          currentGoal={currentGoal}
          newsFeed={newsFeed}
          onClaimReward={handleClaimReward}
          isGeneratingGoal={isGeneratingGoal}
          aiEnabled={aiEnabled}
          aiError={aiError}
          onRetryAi={handleRetryAi}
          cityLevel={cityLevel}
          researchedTechs={researchedTechs}
          onResearchTech={handleResearchTech}
          purchasedAcres={purchasedAcres}
          onBuyNewLand={handleBuyNewLand}
          requestedLandmarks={requestedLandmarks}
          onRequestLandmark={handleRequestLandmark}
          levelObjectives={levelObjectives}
          nextLevelObjectives={getLevelObjectives(cityLevel + 1, lang)}
          nextLevelModifiers={getLevelModifiers(cityLevel + 1)}
          unlocks={unlocks}
          builtTileCount={builtTileCount}
          approval={approval}
          cityDefense={cityDefense}
          daysUntilElection={daysUntilElection}
          activePolicy={activePolicy}
          activeWarsCount={activeWarsCount}
          activeTradeCount={activeTradeCount}
          netDailyIncome={dailyEconomy.netDailyIncome}
          dailyPopDelta={dailyEconomy.dailyPopGrowth}
          gameSpeed={gameSpeed}
          onSetGameSpeed={(speed) => {
            if (multiplayerMode === 'coop') {
              multiplayerClient.sendRoomSpeed(speed);
            } else {
              setGameSpeed(speed);
            }
          }}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          neighbors={neighbors}
          notifications={cityNotifications}
          notificationsPausedUntil={notificationsPausedUntil}
          onPauseNotifications={handlePauseNotifications}
          onMarkEnvironmentRead={handleMarkEnvironmentRead}
          onDismissNotification={handleDismissNotification}
          onClearNotifications={handleClearNotifications}
          onShowUnlockHint={(msg, category = 'level') =>
            pushNotification(msg, 'neutral', {
              category,
              title: pickLang(lang, 'Nasıl Açılır', 'How to Unlock'),
            })
          }
          activeDilemma={activeDilemma}
          onResolveDilemma={handleResolveDilemma}
          levelReadyToAdvance={levelCompletedReady}
          warsWon={warsWon}
          levelCompleteCoinsReward={1000 + cityLevel * 500}
          levelCompleteGemsReward={25 * cityLevel}
          onAdvanceLevel={handleAdvanceLevel}
          isElectionDay={isElectionDay}
          projectedSupport={projectedSupport}
          lastElectionResult={lastElectionResult}
          onCastVote={handleCastVote}
          onManualSave={multiplayerMode === 'coop' ? undefined : handleManualSave}
          onWipeSave={multiplayerMode === 'none' ? handleWipeSave : undefined}
          hasSave={hasSave}
          onToggleAnalytics={() => setShowAnalytics(true)}
          onToggleStore={() => setShowStore(true)}
          onToggleWorld={() => setShowWorld(true)}
          multiplayerMode={multiplayerMode}
          connectionStatus={connectionStatus}
          coopRoomSnapshot={coopRoomSnapshot}
          coopPlayerId={coopPlayerId}
          worldMe={worldMe}
          worldCities={worldCities}
          mpChat={mpChat}
          onSendMpChat={(text) => {
            if (multiplayerMode === 'world') multiplayerClient.sendWorldChat(text);
            else if (multiplayerMode === 'coop') multiplayerClient.sendCoopChat(text);
          }}
          onLeaveMultiplayer={handleLeaveMultiplayer}
        />
      )}

      <OfflineIndicator />

      {showMultiplayerLobby && (
        <MultiplayerLobbyModal
          initialRoomCode={initialInviteRoomCode}
          hasWorldSave={hasWorldSave}
          errorMsg={mpLobbyError}
          isConnecting={isMpConnecting}
          onJoinGlobalWorld={handleJoinGlobalWorld}
          onCreateCoopRoom={handleCreateCoopRoom}
          onJoinCoopRoom={handleJoinCoopRoom}
          onClose={() => {
            setShowMultiplayerLobby(false);
            setIsMpConnecting(false);
            setMpLobbyError(null);
          }}
        />
      )}

      {showWorld && (
        <WorldModal
          neighbors={neighbors}
          cityDefense={cityDefense}
          militiaBonus={militiaBonus}
          money={stats.money}
          warsWon={warsWon}
          level={cityLevel}
          warUnlocked={unlocks.worldWar}
          onLockedAction={(msg) =>
            pushNotification(msg, 'neutral', {
              category: 'war',
              title: pickLang(lang, 'Savaş Seviye 3’te Açılır', 'War Unlocks at Level 3'),
            })
          }
          onToggleTrade={handleToggleTrade}
          onSendGift={handleSendGift}
          onDeclareWar={handleDeclareWar}
          onLaunchRaid={handleLaunchRaid}
          onNegotiatePeace={handleNegotiatePeace}
          onMobilizeMilitia={handleMobilizeMilitia}
          onClose={() => setShowWorld(false)}
          multiplayerMode={multiplayerMode}
          worldMe={worldMe}
          worldCities={worldCities}
          onWorldProposeTrade={(cityId) => multiplayerClient.worldProposeTrade(cityId)}
          onWorldAcceptTrade={(cityId) => multiplayerClient.worldAcceptTrade(cityId)}
          onWorldDeclineTrade={(cityId) => multiplayerClient.worldDeclineTrade(cityId)}
          onWorldEndTrade={(cityId) => multiplayerClient.worldEndTrade(cityId)}
          onWorldSendGift={(cityId) => multiplayerClient.worldSendGift(cityId)}
          onWorldDeclareWar={(cityId) => multiplayerClient.worldDeclareWar(cityId)}
          onWorldLaunchRaid={(cityId) => multiplayerClient.worldLaunchRaid(cityId)}
          onWorldNegotiatePeace={(cityId) => multiplayerClient.worldNegotiatePeace(cityId)}
        />
      )}

      {showAnalytics && (
        <CityAnalytics history={history} onClose={() => setShowAnalytics(false)} />
      )}

      {showStore && (
        <GameStore
          onClose={() => setShowStore(false)}
          onStateChangeTrigger={triggerStateNonce}
        />
      )}

      {pendingAdRequest && (
        <AdMobOverlayModal
          request={pendingAdRequest}
          onComplete={(completed) => {
            const req = pendingAdRequest;
            setPendingAdRequest(null);
            req.resolve(completed);
          }}
        />
      )}

      {/* CSS for animations and utility */}
      <style>{`
        @keyframes fade-in { from { opacity: 0; transform: translateX(-10px); } to { opacity: 1; transform: translateX(0); } }
        .animate-fade-in { animation: fade-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        
        .mask-image-b { -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 15%); mask-image: linear-gradient(to bottom, transparent 0%, black 15%); }
        
        .writing-mode-vertical { writing-mode: vertical-rl; text-orientation: mixed; }
        
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: rgba(0,0,0,0.2); }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 2px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.3); }
      `}</style>
    </div>
  );
}

export default App;