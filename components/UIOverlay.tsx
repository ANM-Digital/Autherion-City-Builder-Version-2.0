/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Globe,
  Hammer,
  Landmark,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Music,
  Newspaper,
  Pause,
  Play,
  Repeat,
  ScrollText,
  Send,
  Shield,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Vote,
  X,
} from 'lucide-react';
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
  LandmarkId,
  LevelModifiers,
  LevelObjectives,
  MultiplayerChatMessage,
  MultiplayerMode,
  MultiplayerRoomSnapshot,
  NeighborCity,
  NewsItem,
  NotificationEnvironment,
  UnlockStatus,
  WorldCitySummary,
} from '../types';
import type { ConnectionStatus } from '../services/multiplayer';
import {
  ACRES_PER_HOUSE_AREA,
  COST_PER_10_ACRES,
  LANDMARK_POPULATION_THRESHOLD,
  MAX_PURCHASABLE_ACRES,
  MIN_PURCHASABLE_ACRES,
  NEW_LAND_MIN_LEVEL,
  NEW_LAND_MIN_POPULATION,
  getAgeBonuses,
  getAgeTechnologies,
  getBuildings,
  getElectionCandidates,
  getLandmarkCatalog,
  getScaledBuildingCost,
  getWeathers,
  localizeNeighborDisplay,
} from '../constants';
import { PWAInstallButton } from './PWAInstallButton';
import { MUSIC_TRACKS, PlaybackMode, soundManager } from '../services/soundManager';
import { useLanguage } from '../services/i18n';

type TopDrawer = 'none' | 'feed' | 'music' | 'menu' | 'levelGuide' | 'multiplayer';

interface UIOverlayProps {
  stats: CityStats;
  selectedTool: BuildingType;
  onSelectTool: (type: BuildingType) => void;
  currentGoal: AIGoal | null;
  newsFeed: NewsItem[];
  onClaimReward: () => void;
  isGeneratingGoal: boolean;
  aiEnabled: boolean;
  aiError?: string | null;
  onRetryAi?: () => void;
  cityLevel: number;
  researchedTechs?: AgeTechId[];
  onResearchTech?: (techId: AgeTechId) => void;
  purchasedAcres?: number;
  onBuyNewLand?: (acres: number) => void;
  requestedLandmarks?: LandmarkId[];
  onRequestLandmark?: (landmarkId: LandmarkId) => void;
  levelObjectives: LevelObjectives;
  nextLevelObjectives: LevelObjectives;
  nextLevelModifiers: LevelModifiers;
  unlocks: UnlockStatus;
  builtTileCount: number;
  approval: number;
  cityDefense: number;
  daysUntilElection: number;
  activePolicy: ActivePolicy | null;
  activeWarsCount: number;
  activeTradeCount: number;
  netDailyIncome: number;
  dailyPopDelta: number;
  gameSpeed: 0 | 1 | 2 | 3;
  onSetGameSpeed: (speed: 0 | 1 | 2 | 3) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  neighbors?: NeighborCity[];
  notifications: CityNotification[];
  notificationsPausedUntil?: number | null;
  onPauseNotifications?: (durationMs: number | null | 'indefinite') => void;
  onMarkEnvironmentRead?: (env: NotificationEnvironment) => void;
  onDismissNotification?: (id: string) => void;
  onClearNotifications?: (env?: NotificationEnvironment) => void;
  onShowUnlockHint?: (message: string, category?: NotificationEnvironment) => void;
  activeDilemma?: CityEventDilemma | null;
  onResolveDilemma?: (choice: CityEventChoice) => void;
  levelReadyToAdvance?: boolean;
  warsWon?: number;
  levelCompleteCoinsReward?: number;
  levelCompleteGemsReward?: number;
  onAdvanceLevel?: () => void;
  isElectionDay?: boolean;
  projectedSupport?: Record<ElectionFactionId, number>;
  lastElectionResult?: ElectionResult | null;
  onCastVote?: (endorsedId: ElectionFactionId, campaignBoost: boolean) => void;
  onManualSave?: () => void;
  onWipeSave?: () => void;
  hasSave?: boolean;
  onToggleAnalytics?: () => void;
  onToggleStore?: () => void;
  onToggleWorld?: () => void;
  // Multiplayer props
  multiplayerMode?: MultiplayerMode;
  connectionStatus?: ConnectionStatus;
  coopRoomSnapshot?: MultiplayerRoomSnapshot | null;
  coopPlayerId?: string | null;
  worldMe?: WorldCitySummary | null;
  worldCities?: WorldCitySummary[];
  mpChat?: MultiplayerChatMessage[];
  onSendMpChat?: (text: string) => void;
  onLeaveMultiplayer?: () => void;
}

const tools = [
  BuildingType.None, // Bulldoze
  BuildingType.Road,
  BuildingType.Residential,
  BuildingType.Commercial,
  BuildingType.Industrial,
  BuildingType.Park,
  BuildingType.Defense,
];

const ToolButton: React.FC<{
  type: BuildingType;
  isSelected: boolean;
  onClick: () => void;
  money: number;
  cost: number;
  lockedReason?: string;
  unlockTag?: string;
}> = ({ type, isSelected, onClick, money, cost, lockedReason, unlockTag }) => {
  const { lang } = useLanguage();
  const config = getBuildings(lang)[type];
  const isLocked = Boolean(lockedReason);
  const canAfford = money >= cost;
  const isBulldoze = type === BuildingType.None;
  const bgColor = config.color;

  return (
    <button
      onClick={onClick}
      disabled={!isLocked && !isBulldoze && !canAfford}
      className={`
        relative flex flex-col items-center justify-center rounded-xl border-2 transition-all shadow-lg backdrop-blur-sm flex-shrink-0
        w-16 h-16 md:w-[4.5rem] md:h-[4.5rem] select-none
        ${
          isLocked
            ? 'border-amber-500/45 bg-slate-950/92 hover:bg-slate-900 opacity-90 cursor-pointer active:scale-95'
            : isSelected
              ? 'border-white bg-white/25 scale-105 z-10'
              : 'border-slate-600 bg-slate-950/90 hover:bg-slate-800'
        }
        ${!isLocked && !isBulldoze && !canAfford ? 'opacity-55 cursor-not-allowed' : !isLocked ? 'cursor-pointer active:scale-95' : ''}
      `}
      title={lockedReason || config.description}
    >
      <div
        className="w-6 h-6 md:w-7 md:h-7 rounded mb-1 border border-black/30 shadow-inner flex items-center justify-center overflow-hidden relative"
        style={{ backgroundColor: isBulldoze ? 'transparent' : bgColor }}
      >
        {isBulldoze && (
          <div className="w-full h-full bg-red-600 text-white flex justify-center items-center font-bold text-sm md:text-base">
            ✕
          </div>
        )}
        {type === BuildingType.Road && (
          <div className="w-full h-2 bg-gray-800 transform -rotate-45"></div>
        )}
        {type === BuildingType.Defense && !isLocked && (
          <div className="w-3 h-3 rounded-sm border-2 border-indigo-100 bg-indigo-900/60"></div>
        )}
        {isLocked && (
          <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center">
            <Lock className="w-3.5 h-3.5 text-amber-300" />
          </div>
        )}
      </div>
      <span className="text-[10px] md:text-[11px] font-bold text-white tracking-wide drop-shadow-md leading-none whitespace-nowrap">
        {config.name}
      </span>
      {isLocked && unlockTag ? (
        <span className="text-[10px] md:text-[11px] font-mono font-bold text-amber-300 leading-none mt-1 whitespace-nowrap">
          {unlockTag}
        </span>
      ) : (
        cost > 0 && (
          <span
            className={`text-[10px] md:text-[11px] font-mono font-bold tabular-nums leading-none mt-1 ${
              canAfford ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            ${cost}
          </span>
        )
      )}
    </button>
  );
};

const UIOverlay: React.FC<UIOverlayProps> = ({
  stats,
  selectedTool,
  onSelectTool,
  currentGoal,
  newsFeed,
  onClaimReward,
  isGeneratingGoal,
  aiEnabled,
  aiError = null,
  onRetryAi,
  cityLevel,
  researchedTechs = [],
  onResearchTech,
  purchasedAcres = 0,
  onBuyNewLand,
  requestedLandmarks = [],
  onRequestLandmark,
  levelObjectives,
  nextLevelObjectives,
  nextLevelModifiers,
  unlocks,
  builtTileCount,
  approval,
  cityDefense,
  daysUntilElection,
  activePolicy,
  activeWarsCount,
  activeTradeCount,
  netDailyIncome,
  dailyPopDelta,
  gameSpeed,
  onSetGameSpeed,
  isMuted,
  onToggleMute,
  neighbors = [],
  notifications,
  notificationsPausedUntil = null,
  onPauseNotifications,
  onMarkEnvironmentRead,
  onDismissNotification,
  onClearNotifications,
  onShowUnlockHint,
  activeDilemma = null,
  onResolveDilemma,
  levelReadyToAdvance = false,
  warsWon = 0,
  levelCompleteCoinsReward = 1500,
  levelCompleteGemsReward = 25,
  onAdvanceLevel,
  isElectionDay = false,
  projectedSupport = { green: 34, commerce: 33, industry: 33 },
  lastElectionResult = null,
  onCastVote,
  onManualSave,
  onWipeSave,
  hasSave = false,
  onToggleAnalytics,
  onToggleStore,
  onToggleWorld,
  multiplayerMode = 'none',
  connectionStatus = 'disconnected',
  coopRoomSnapshot = null,
  coopPlayerId = null,
  worldMe = null,
  worldCities = [],
  mpChat = [],
  onSendMpChat,
  onLeaveMultiplayer,
}) => {
  const { lang, toggleLang, t } = useLanguage();
  const buildingsMap = getBuildings(lang);
  const weathersMap = getWeathers(lang);
  const ageTechnologies = getAgeTechnologies(lang);
  const landmarkCatalog = getLandmarkCatalog(lang);
  const electionCandidates = getElectionCandidates(lang);

  const ENVIRONMENT_BANNERS: Array<{
    id: NotificationEnvironment;
    label: string;
    title: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'elections', label: t('Seçimler', 'Elections'), title: t('Belediye Seçimleri ve Politika', 'Mayor Elections & Policy'), Icon: Vote },
    { id: 'war', label: t('Savaş', 'War'), title: t('Savaş, Akınlar ve Savunma', 'War, Raids & Defense'), Icon: Swords },
    { id: 'council', label: t('Sosyal Konular', 'Council'), title: t('Sosyal Konular ve Konsey', 'Social Issues & Council'), Icon: ScrollText },
    { id: 'advisor', label: t('Danışman', 'Advisor'), title: t('YZ Danışman Görevleri', 'AI Advisor Missions'), Icon: Sparkles },
    { id: 'level', label: t('Seviyeler', 'Levels'), title: t('Seviye İlerlemesi ve Kilitler', 'Level Progress & Unlocks'), Icon: Trophy },
    { id: 'city', label: t('Şehir ve Ticaret', 'City & Trade'), title: t('Şehir, Ticaret ve Hava Durumu', 'City, Trade & Weather'), Icon: Bell },
  ];

  const PAUSE_NOTIFICATION_OPTIONS: Array<{
    id: string;
    label: string;
    durationMs: number | 'indefinite';
  }> = [
    { id: '15m', label: t('15 dk', '15 min'), durationMs: 15 * 60 * 1000 },
    { id: '30m', label: t('30 dk', '30 min'), durationMs: 30 * 60 * 1000 },
    { id: '1h', label: t('1 saat', '1 hour'), durationMs: 60 * 60 * 1000 },
    { id: '2h', label: t('2 saat', '2 hours'), durationMs: 120 * 60 * 1000 },
    { id: 'indefinite', label: t('Ben devam ettirene kadar', 'Until I resume'), durationMs: 'indefinite' },
  ];

  const newsRef = useRef<HTMLDivElement>(null);
  const lastSeenNewsIdRef = useRef<string | null>(null);
  const pauseMenuRef = useRef<HTMLDivElement>(null);

  // Shared notification screen (hidden & half-transparent; opens only when player clicks a top banner button)
  const [selectedNotificationEnv, setSelectedNotificationEnv] =
    useState<NotificationEnvironment | null>(null);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [menuPauseOpen, setMenuPauseOpen] = useState(false);
  const [pauseNowMs, setPauseNowMs] = useState(() => Date.now());
  const [activeDrawer, setActiveDrawer] = useState<TopDrawer>('none');
  const [buildDockOpen, setBuildDockOpen] = useState(true);
  const [showBuildTip, setShowBuildTip] = useState(false);
  const [tickerVisible, setTickerVisible] = useState(true);
  const [tickerFlash, setTickerFlash] = useState(false);
  const [showWeatherDetails, setShowWeatherDetails] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [unreadNews, setUnreadNews] = useState(false);
  const [selectedFactionId, setSelectedFactionId] = useState<ElectionFactionId>(
    activePolicy?.factionId ?? 'green'
  );
  const [campaignBoost, setCampaignBoost] = useState(false);
  const [selectedAcresToBuy, setSelectedAcresToBuy] = useState<number>(MIN_PURCHASABLE_ACRES);
  const [, setAudioTick] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [unreadChat, setUnreadChat] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const lastSeenChatIdRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mpChat.length === 0) return;
    const last = mpChat[mpChat.length - 1];
    if (last.id !== lastSeenChatIdRef.current) {
      lastSeenChatIdRef.current = last.id;
      if (activeDrawer !== 'multiplayer') setUnreadChat(true);
    }
    if (activeDrawer === 'multiplayer' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [mpChat, activeDrawer]);

  const isNotificationsPaused =
    notificationsPausedUntil === -1 ||
    (notificationsPausedUntil !== null && notificationsPausedUntil > pauseNowMs);

  const pauseRemainingLabel = (() => {
    if (notificationsPausedUntil === -1) return t('Devam ettirene kadar', 'Until resumed');
    if (notificationsPausedUntil === null || notificationsPausedUntil <= pauseNowMs) return '';
    const mins = Math.max(1, Math.ceil((notificationsPausedUntil - pauseNowMs) / 60000));
    if (mins >= 60) {
      const hours = Math.floor(mins / 60);
      const remMins = mins % 60;
      const hUnit = t('sa', 'h');
      const mUnit = t('dk', 'm');
      return remMins > 0 ? `${hours} ${hUnit} ${remMins} ${mUnit}` : `${hours} ${hUnit}`;
    }
    return `${mins} ${t('dk', 'm')}`;
  })();

  useEffect(() => {
    setPauseNowMs(Date.now());
    if (notificationsPausedUntil === null || notificationsPausedUntil === -1) return;
    const interval = window.setInterval(() => {
      setPauseNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(interval);
  }, [notificationsPausedUntil]);

  useEffect(() => {
    if (!pauseMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (pauseMenuRef.current && !pauseMenuRef.current.contains(e.target as Node)) {
        setPauseMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPauseMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pauseMenuOpen]);

  const toggleDrawer = (drawer: Exclude<TopDrawer, 'none'>) => {
    setShowWeatherDetails(false);
    setPauseMenuOpen(false);
    setMenuPauseOpen(false);
    setSelectedNotificationEnv(null);
    setActiveDrawer((prev) => {
      const next = prev === drawer ? 'none' : drawer;
      if (next === 'feed') setUnreadNews(false);
      if (next === 'multiplayer') setUnreadChat(false);
      return next;
    });
  };

  const openNotificationEnv = (env: NotificationEnvironment) => {
    setShowWeatherDetails(false);
    setPauseMenuOpen(false);
    setMenuPauseOpen(false);
    setActiveDrawer('none');
    setSelectedNotificationEnv((prev) => {
      const next = prev === env ? null : env;
      if (next) onMarkEnvironmentRead?.(next);
      return next;
    });
  };

  // Mark newly arriving notifications in the currently open environment as read
  useEffect(() => {
    if (!selectedNotificationEnv) return;
    const hasUnreadInOpen = notifications.some(
      (n) => n.category === selectedNotificationEnv && !n.read
    );
    if (hasUnreadInOpen) {
      onMarkEnvironmentRead?.(selectedNotificationEnv);
    }
  }, [selectedNotificationEnv, notifications, onMarkEnvironmentRead]);

  useEffect(() => {
    if (activePolicy?.factionId) {
      setSelectedFactionId(activePolicy.factionId);
    }
  }, [activePolicy?.factionId]);

  useEffect(() => {
    return soundManager.subscribe(() => {
      setAudioTick((t) => (t + 1) % 100000);
    });
  }, []);

  const getEffectiveCost = (type: BuildingType) => {
    let scaled = getScaledBuildingCost(type, cityLevel);
    if (scaled > 0 && researchedTechs.includes('civic_masonry')) {
      scaled = Math.round(scaled * 0.9);
    }
    if (type === BuildingType.Park && activePolicy?.factionId === 'green') {
      return Math.round(scaled * 0.75);
    }
    return scaled;
  };

  // Highlight the top ticker briefly whenever a new bulletin arrives
  useEffect(() => {
    if (newsFeed.length === 0) return;
    const latest = newsFeed[newsFeed.length - 1];
    if (latest.id !== lastSeenNewsIdRef.current) {
      lastSeenNewsIdRef.current = latest.id;
      if (activeDrawer !== 'feed') setUnreadNews(true);
      setTickerFlash(true);

      const timer = window.setTimeout(() => {
        setTickerFlash(false);
      }, 1800);
      return () => window.clearTimeout(timer);
    }
  }, [newsFeed, activeDrawer]);

  useEffect(() => {
    if (activeDrawer === 'feed' && newsRef.current) {
      newsRef.current.scrollTop = newsRef.current.scrollHeight;
    }
  }, [newsFeed, activeDrawer]);

  useEffect(() => {
    if (!confirmWipe) return;
    const timer = window.setTimeout(() => setConfirmWipe(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmWipe]);

  const weatherConfig = weathersMap[stats.weather];
  const selectedToolConfig = buildingsMap[selectedTool];
  const selectedToolCost = getEffectiveCost(selectedTool);

  // Classify each ticker item so accomplishments & global events stand out clearly
  const getTickerCategory = (item: NewsItem): { label: string; colorClass: string } => {
    const lower = item.text.toLocaleLowerCase(lang === 'tr' ? 'tr-TR' : 'en-US');
    if (
      lower.includes('hedef tamamlandı') ||
      lower.includes('zafer') ||
      lower.includes('dönüm noktası') ||
      lower.includes('çağ atlandı') ||
      lower.includes('püskürtüldü') ||
      lower.includes('seçim onaylandı') ||
      lower.includes('anıt inşa') ||
      lower.includes('arazi fermanı') ||
      lower.includes('teknoloji araştırıldı') ||
      lower.includes('goal complete') ||
      lower.includes('victory') ||
      lower.includes('milestone') ||
      lower.includes('age advanced') ||
      lower.includes('repelled') ||
      lower.includes('election certified') ||
      lower.includes('landmark built') ||
      lower.includes('land charter') ||
      lower.includes('tech researched')
    ) {
      return { label: t('Başarı', 'Achievement'), colorClass: 'text-emerald-300' };
    }
    if (
      lower.includes('savaş') ||
      lower.includes('akın') ||
      lower.includes('taarruz') ||
      lower.includes('ticaret') ||
      lower.includes('barış') ||
      lower.includes('konvoy') ||
      lower.includes('hava durumu bülteni') ||
      lower.includes('şehir kararı') ||
      lower.includes('war') ||
      lower.includes('raid') ||
      lower.includes('trade') ||
      lower.includes('peace') ||
      lower.includes('convoy') ||
      lower.includes('weather bulletin') ||
      lower.includes('city decree')
    ) {
      return {
        label: t('Küresel', 'Global'),
        colorClass: item.type === 'negative' ? 'text-amber-300' : 'text-cyan-300',
      };
    }
    if (item.type === 'negative') {
      return { label: t('Uyarı', 'Alert'), colorClass: 'text-rose-300' };
    }
    if (item.type === 'positive') {
      return { label: t('Şehir Büyümesi', 'City Growth'), colorClass: 'text-emerald-300' };
    }
    return { label: t('Bülten', 'Bulletin'), colorClass: 'text-sky-300' };
  };

  // Order newest items first so fresh accomplishments & events lead the marquee
  const tickerItems: NewsItem[] =
    newsFeed.length > 0
      ? [...newsFeed].reverse().slice(0, 6)
      : [
          {
            id: 'live-status-default',
            text: t(
              `AUTHERION’da ${stats.day}. Gün · Nüfus ${stats.population.toLocaleString()} · Hava: ${weatherConfig.name}`,
              `Day ${stats.day} in AUTHERION · Pop ${stats.population.toLocaleString()} · Weather: ${weatherConfig.name}`
            ),
            type: 'neutral',
          },
        ];

  const totalTickerChars = tickerItems.reduce((sum, item) => sum + item.text.length + 28, 0);
  const tickerDurationSec = Math.max(120, Math.min(840, Math.round(totalTickerChars * 1.44)));

  const getToolDisplayDescription = (type: BuildingType): string => {
    if (type === BuildingType.Industrial && !unlocks.defense) {
      return t('+$40/gün', '+$40/day');
    }
    if (type === BuildingType.None && cityLevel < 2) {
      return t('Kurulu karoyu temizle', 'Clear built tile');
    }
    return buildingsMap[type].description;
  };

  const getToolTip = (type: BuildingType): string => {
    switch (type) {
      case BuildingType.Residential:
        return t(
          'İpucu: +2 ek Nüfus/gün ve daha yüksek Vatandaş Memnuniyeti için Evleri Parkların yanına kurun.',
          'Tip: Build Houses next to Parks for +2 bonus Citizens/day and higher Citizen Approval.'
        );
      case BuildingType.Commercial:
        return t(
          'İpucu: +%30 ek günlük gelir için Mağazaları Yolların veya Evlerin yanına kurun.',
          'Tip: Build Shops next to Roads or Houses for +30% extra daily income.'
        );
      case BuildingType.Industrial:
        return unlocks.defense
          ? t(
              'İpucu: Fabrikalar +$40/gün ve +3 Savunma sağlar. Evlerden uzak tutun veya yakına Park koyun.',
              'Tip: Factories generate +$40/day and +3 Defense. Keep away from Houses or place a Park nearby.'
            )
          : t(
              'İpucu: Fabrikalar +$40/gün kazandırır. Evlerden uzak tutun veya yakına Park koyun.',
              'Tip: Factories generate +$40/day. Keep away from Houses or place a Park nearby.'
            );
      case BuildingType.Park:
        return t(
          'İpucu: Parklar Memnuniyeti artırır ve bitişik her Eve +2 Nüfus/gün ekler.',
          'Tip: Parks boost Approval and add +2 Citizens/day to every adjacent House.'
        );
      case BuildingType.Defense:
        return t(
          'İpucu: Rakip akınlara karşı +5 ek Savunma için Garnizonları Yollara bağlayın.',
          'Tip: Connect Garrisons to Roads for +5 bonus Defense against rival raids.'
        );
      case BuildingType.Road:
        return unlocks.defense
          ? t(
              'İpucu: Yollar bitişik Mağazaları (+%30 gelir) ve Garnizonları (+5 Savunma) güçlendirir.',
              'Tip: Roads boost adjacent Shops (+30% income) and Garrisons (+5 Defense).'
            )
          : t(
              'İpucu: Yollar bitişik Mağazaları (+%30 ek günlük gelir) güçlendirir.',
              'Tip: Roads boost adjacent Shops (+30% bonus daily income).'
            );
      default:
        return cityLevel >= 2
          ? t(
              'İpucu: Kurulu yapıları veya kayalık engelleri temizlemek için Yıkım aracını kullanın.',
              'Tip: Use Bulldoze to clear existing buildings or rocky obstacles.'
            )
          : t(
              'İpucu: Kurulu yapıları kaldırmak için Yıkım aracını kullanın.',
              'Tip: Use Bulldoze to remove existing buildings.'
            );
    }
  };

  const selectedToolDescription = getToolDisplayDescription(selectedTool);

  const getEnvAlertCount = (id: NotificationEnvironment): number => {
    const unreadCount = notifications.filter((n) => n.category === id && !n.read).length;
    const actionCount =
      id === 'elections'
        ? unlocks.elections && isElectionDay
          ? 1
          : 0
        : id === 'war'
          ? activeWarsCount
          : id === 'council'
            ? activeDilemma
              ? 1
              : 0
            : id === 'advisor'
              ? currentGoal?.completed
                ? 1
                : 0
              : id === 'level'
                ? levelReadyToAdvance
                  ? 1
                  : 0
                : 0;
    return unreadCount + actionCount;
  };

  const dayUnit = t('g', 'd');

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-4 font-sans z-10">
      {/* TOP BAR: Ultra-compact live strip + Menu/Advisor/Feed triggers + Real-Time Scrolling News Ticker */}
      <div className="flex flex-col gap-1.5 w-full max-w-full relative">
        <div className="flex items-start justify-between gap-2 w-full">
          {/* Compact Stats + Speed + Weather */}
          <div className="pointer-events-auto flex-1 min-w-0 bg-slate-950/92 text-white px-3 py-2 md:px-3.5 md:py-2 rounded-2xl border border-slate-700/90 shadow-xl backdrop-blur-md flex items-center gap-3 md:gap-4 overflow-x-auto no-scrollbar">
            <div className="flex flex-col shrink-0">
              <span className="text-[10px] md:text-[11px] text-slate-300 font-bold tracking-wide leading-none">
                {t('Hazine', 'Treasury')}
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-sm md:text-base font-black text-emerald-300 font-mono tabular-nums">
                  ${stats.money.toLocaleString()}
                </span>
                <span
                  className={`text-[11px] md:text-xs font-mono font-bold tabular-nums ${
                    netDailyIncome >= 0 ? 'text-emerald-400' : 'text-rose-300'
                  }`}
                >
                  {netDailyIncome >= 0 ? '+' : '-'}${Math.abs(netDailyIncome)}/{dayUnit}
                </span>
              </div>
            </div>

            <div className="w-px h-6 bg-slate-700 shrink-0" />

            <div className="flex flex-col shrink-0">
              <span className="text-[10px] md:text-[11px] text-slate-300 font-bold tracking-wide leading-none">
                {t('Vatandaş', 'Citizens')}
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-sm md:text-base font-bold text-sky-200 font-mono tabular-nums">
                  {stats.population.toLocaleString()}
                </span>
                <span className="text-[11px] md:text-xs font-mono font-bold text-sky-400 tabular-nums">
                  +{dailyPopDelta}/{dayUnit}
                </span>
              </div>
            </div>

            <div className="w-px h-6 bg-slate-700 shrink-0" />

            <div className="flex flex-col shrink-0">
              <span className="text-[10px] md:text-[11px] text-emerald-300 font-bold tracking-wide leading-none">
                {t('Svy', 'Lvl')} {cityLevel}
              </span>
              <span className="text-sm md:text-base font-bold text-white font-mono tabular-nums mt-0.5">
                {builtTileCount}/{levelObjectives.targetTiles}
              </span>
            </div>

            <div className="w-px h-6 bg-slate-700 shrink-0" />

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex flex-col">
                <span className="text-[10px] md:text-[11px] text-slate-300 font-bold tracking-wide leading-none">
                  {t('Gün', 'Day')}
                </span>
                <span className="text-sm md:text-base font-bold text-white font-mono tabular-nums mt-0.5">
                  {stats.day}
                </span>
              </div>

              <div
                className="flex items-center bg-slate-950/80 border border-slate-700 rounded-lg p-0.5 gap-0.5"
                role="group"
                aria-label={t('Simülasyon hızı', 'Simulation speed')}
              >
                <button
                  onClick={() => onSetGameSpeed(0)}
                  aria-label={t('Simülasyonu duraklat', 'Pause simulation')}
                  title={t('Duraklat', 'Pause')}
                  className={`min-w-[26px] min-h-[26px] flex items-center justify-center rounded transition-colors cursor-pointer ${
                    gameSpeed === 0
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Pause className="w-3 h-3" />
                </button>
                {([1, 2, 3] as const).map((spd) => (
                  <button
                    key={spd}
                    onClick={() => onSetGameSpeed(spd)}
                    aria-label={t(`${spd}x simülasyon hızı`, `${spd}x simulation speed`)}
                    className={`min-w-[26px] min-h-[26px] px-1 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-0.5 ${
                      gameSpeed === spd
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                    title={t(`${spd}x Hız`, `${spd}x Speed`)}
                  >
                    {spd === 1 && <Play className="w-2.5 h-2.5" />}
                    <span>{spd}x</span>
                  </button>
                ))}
              </div>

              <button
                onClick={onToggleMute}
                aria-label={
                  isMuted
                    ? t('Ses efektlerini aç', 'Unmute sound effects')
                    : t('Ses efektlerini kapat', 'Mute sound effects')
                }
                title={isMuted ? t('Sesi Aç', 'Unmute') : t('Sesi Kapat', 'Mute')}
                className={`min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  isMuted
                    ? 'bg-red-950/50 border-red-700/60 text-red-300'
                    : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('music')}
                aria-label={t('Müzik Çaları Aç/Kapat', 'Toggle Music Player')}
                title={`${t('Müzik', 'Music')}: ${soundManager.getCurrentTrack().title}`}
                className={`min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  activeDrawer === 'music'
                    ? 'bg-cyan-700 border-cyan-400 text-white'
                    : soundManager.isMusicPlaying()
                      ? 'bg-emerald-950/60 border-emerald-600/70 text-emerald-300 hover:bg-emerald-900/60'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowWeatherDetails((v) => !v)}
              aria-label={`${t('Hava Durumu', 'Weather')}: ${weatherConfig.name}`}
              className={`min-w-[28px] min-h-[28px] flex items-center justify-center px-1.5 py-1 rounded-lg border text-xs font-bold shrink-0 cursor-pointer ${weatherConfig.color}`}
              title={weatherConfig.name}
            >
              <span aria-hidden="true">{weatherConfig.icon}</span>
            </button>
          </div>

          {/* Top-Right Icon-Only Controls: Guide + Next Lvl + City Feed + Menu */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">

            <button
              type="button"
              onClick={() => toggleDrawer('levelGuide')}
              aria-label={t(`Seviye ${cityLevel} Rehberi`, `Level ${cityLevel} Guide`)}
              title={t(
                `Seviye ${cityLevel} Görev ve Rehberini Aç (${levelObjectives.eraName})`,
                `Open Level ${cityLevel} Mission & Guide (${levelObjectives.eraName})`
              )}
              className={`relative min-h-[38px] min-w-[38px] p-2 rounded-xl border flex items-center justify-center backdrop-blur-md shadow-lg transition-colors cursor-pointer ${
                activeDrawer === 'levelGuide'
                  ? 'bg-emerald-700 border-emerald-300 text-white'
                  : 'bg-gray-900/90 border-gray-700 text-emerald-300 hover:bg-gray-800'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => openNotificationEnv('level')}
              aria-label={t(
                `Seviye ${nextLevelModifiers.level} için kalanlar`,
                `Remaining for Level ${nextLevelModifiers.level}`
              )}
              title={t(
                `Seviye ${nextLevelModifiers.level} (${nextLevelObjectives.eraName}) için kalan hedefler`,
                `Remaining targets for Level ${nextLevelModifiers.level} (${nextLevelObjectives.eraName})`
              )}
              className={`relative min-h-[38px] min-w-[38px] p-2 rounded-xl border text-xs font-bold flex items-center justify-center backdrop-blur-md shadow-lg transition-colors cursor-pointer ${
                selectedNotificationEnv === 'level'
                  ? 'bg-emerald-600 border-emerald-300 text-white'
                  : !isNotificationsPaused && levelReadyToAdvance
                    ? 'bg-red-600 border-red-300 text-white hover:bg-red-500'
                    : 'bg-gray-900/90 border-gray-700 text-emerald-200 hover:bg-gray-800'
              }`}
            >
              <Target className="w-4 h-4 shrink-0" />
              {!isNotificationsPaused && levelReadyToAdvance && selectedNotificationEnv !== 'level' && (
                <span className="font-mono text-[10px] font-black leading-none ml-0.5">!</span>
              )}
            </button>

            {multiplayerMode !== 'none' && (
              <>
                {multiplayerMode === 'world' && onToggleWorld && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer('none');
                      onToggleWorld();
                    }}
                    aria-label={t('Küresel Dünya Sıralaması, Ticaret ve Savaş', 'Global World Rankings, Trade & War')}
                    title={t('Küresel Dünya: Sıralama, Ticaret ve Savaş', 'Global World: Rankings, Trade & War')}
                    className={`relative min-h-[38px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 backdrop-blur-md shadow-lg transition-colors cursor-pointer whitespace-nowrap ${
                      activeWarsCount > 0
                        ? 'bg-red-600/95 border-red-300 text-white hover:bg-red-500'
                        : 'bg-indigo-950/90 border-indigo-400/60 text-indigo-100 hover:bg-indigo-900'
                    }`}
                  >
                    <Swords className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline font-mono tabular-nums">
                      {worldCities.filter((c) => c.online).length + 1}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleDrawer('multiplayer')}
                  aria-label={t('Çok Oyunculu ve Sohbet', 'Multiplayer & Chat')}
                  title={
                    multiplayerMode === 'coop' && coopRoomSnapshot
                      ? `${t('Ortak Oda', 'Co-op Room')} #${coopRoomSnapshot.roomCode}`
                      : t('Dünya Sohbeti ve Bağlantı', 'World Chat & Connection')
                  }
                  className={`relative min-h-[38px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 backdrop-blur-md shadow-lg transition-colors cursor-pointer whitespace-nowrap ${
                    activeDrawer === 'multiplayer'
                      ? 'bg-cyan-700 border-cyan-300 text-white'
                      : 'bg-gray-900/90 border-cyan-600/60 text-cyan-200 hover:bg-gray-800'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      connectionStatus === 'connected'
                        ? 'bg-emerald-400'
                        : connectionStatus === 'reconnecting' || connectionStatus === 'connecting'
                          ? 'bg-amber-400 animate-pulse'
                          : 'bg-rose-400'
                    }`}
                  />
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  {multiplayerMode === 'coop' && coopRoomSnapshot && (
                    <span className="hidden md:inline font-mono text-[11px] text-white">
                      #{coopRoomSnapshot.roomCode}
                    </span>
                  )}
                  {unreadChat && activeDrawer !== 'multiplayer' && (
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  )}
                </button>
              </>
            )}

            {/* City Feed */}
            <button
              type="button"
              onClick={() => toggleDrawer('feed')}
              aria-label={t('Şehir Haberlerini Aç/Kapat', 'Toggle City Feed')}
              title={t('Şehir Haberleri', 'City Feed')}
              className={`relative min-h-[38px] min-w-[38px] p-2 rounded-xl border text-xs font-bold flex items-center justify-center backdrop-blur-md shadow-lg transition-colors cursor-pointer ${
                activeDrawer === 'feed'
                  ? 'bg-cyan-700 border-cyan-400 text-white'
                  : 'bg-gray-900/90 border-gray-700 text-slate-200 hover:bg-gray-800'
              }`}
            >
              <Newspaper className="w-4 h-4 shrink-0" />
              {unreadNews && activeDrawer !== 'feed' && (
                <span className="font-mono text-[10px] font-black text-cyan-300 leading-none ml-0.5">
                  1
                </span>
              )}
            </button>

            {/* Menu */}
            <button
              type="button"
              onClick={() => toggleDrawer('menu')}
              aria-label={t('Şehir Menüsü', 'City Menu')}
              title={t('Şehir Kontrolleri ve Menü', 'City Controls & Menu')}
              className={`relative min-h-[38px] min-w-[38px] p-2 rounded-xl border text-xs font-bold flex items-center justify-center backdrop-blur-md shadow-lg transition-colors cursor-pointer ${
                activeDrawer === 'menu'
                  ? 'bg-slate-700 border-slate-400 text-white'
                  : !isNotificationsPaused && activeWarsCount > 0
                    ? 'bg-red-600/95 border-red-300 text-white hover:bg-red-500'
                    : 'bg-gray-900/90 border-gray-700 text-slate-100 hover:bg-gray-800'
              }`}
            >
              {activeDrawer === 'menu' ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              {!isNotificationsPaused && activeWarsCount > 0 && activeDrawer !== 'menu' && (
                <span className="font-mono text-[10px] font-black leading-none tabular-nums ml-0.5">
                  {activeWarsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* TOP ENVIRONMENT NOTIFICATION BANNER: Icon-only triggers turning red when attention is needed + icon-only Pause Notifications dropdown */}
        <div
          className="pointer-events-auto relative z-30 w-full rounded-xl bg-slate-950/60 border border-white/15 backdrop-blur-md px-2 py-1.5 flex items-center justify-between gap-1.5 shadow-lg"
          role="toolbar"
          aria-label={t('Bildirim alanları', 'Notification channels')}
        >
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ENVIRONMENT_BANNERS.map(({ id, label, title, Icon }) => {
              const totalRequired = getEnvAlertCount(id);
              const isRequired = !isNotificationsPaused && totalRequired > 0;
              const isActive = selectedNotificationEnv === id;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => openNotificationEnv(id)}
                  aria-label={`${label}${isRequired ? ` (${totalRequired} ${t('bekliyor', 'pending')})` : ''}`}
                  title={`${title}${isRequired ? ` (${totalRequired} ${t('bekleyen bildirim', 'pending notifications')})` : ''}`}
                  className={`min-h-[36px] min-w-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    isRequired
                      ? 'bg-red-600/95 hover:bg-red-500 border-red-300 text-white shadow-md'
                      : isActive
                        ? 'bg-slate-800/85 border-white/60 text-white'
                        : 'bg-slate-900/55 hover:bg-slate-800/80 border-white/15 text-slate-200 hover:text-white'
                  } ${isActive ? 'ring-2 ring-white/85' : ''}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {isRequired && (
                    <span className="font-mono text-[10px] font-black text-white/95 leading-none">
                      {totalRequired}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {onPauseNotifications && (
            <div ref={pauseMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setPauseMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={pauseMenuOpen}
                aria-label={
                  isNotificationsPaused
                    ? `${t('Bildirimler duraklatıldı', 'Notifications paused')} (${pauseRemainingLabel})`
                    : t('Bildirimleri duraklat', 'Pause notifications')
                }
                title={
                  isNotificationsPaused
                    ? `${t('Bildirimler duraklatıldı', 'Notifications paused')} (${pauseRemainingLabel})`
                    : t('Bildirimleri duraklat', 'Pause notifications')
                }
                className={`min-h-[36px] min-w-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isNotificationsPaused
                    ? 'bg-amber-600/95 hover:bg-amber-500 border-amber-300 text-white shadow-md'
                    : pauseMenuOpen
                      ? 'bg-slate-800/90 border-white/50 text-white'
                      : 'bg-slate-900/55 hover:bg-slate-800/80 border-white/15 text-slate-200 hover:text-white'
                }`}
              >
                <BellOff className="w-4 h-4 shrink-0" />
              </button>

              {pauseMenuOpen && (
                <div
                  role="menu"
                  aria-label={t('Bildirim duraklatma süresi', 'Notification pause duration')}
                  className="absolute right-0 top-full mt-1.5 z-50 w-52 rounded-xl bg-slate-950/90 backdrop-blur-md border border-white/25 shadow-2xl p-1.5 flex flex-col gap-0.5 text-white animate-fade-in"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-slate-300 border-b border-white/10 mb-0.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      {isNotificationsPaused
                        ? `${t('Duraklatıldı', 'Paused')} (${pauseRemainingLabel})`
                        : t('Bildirimleri duraklat:', 'Pause notifications:')}
                    </span>
                  </div>

                  {isNotificationsPaused && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onPauseNotifications(null);
                        setPauseMenuOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-bold text-emerald-200 hover:text-white bg-emerald-950/60 hover:bg-emerald-700/70 border border-emerald-400/35 flex items-center gap-2 transition-colors cursor-pointer mb-0.5"
                    >
                      <Bell className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>{t('Bildirimleri devam ettir', 'Resume notifications')}</span>
                    </button>
                  )}

                  {PAUSE_NOTIFICATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onPauseNotifications(opt.durationMs);
                        setPauseMenuOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Real-Time Dynamic Scrolling News Ticker */}
        {tickerVisible ? (
          <div
            className={`pointer-events-auto w-full rounded-xl border backdrop-blur-md shadow-lg overflow-hidden flex items-center h-9 md:h-10 transition-colors duration-300 ${
              tickerFlash
                ? 'bg-slate-950/95 border-cyan-400/80'
                : 'bg-slate-950/92 border-slate-700/80'
            }`}
          >
            <button
              type="button"
              onClick={() => toggleDrawer('feed')}
              aria-label={t('Haber bandından Şehir Haberlerini aç', 'Open City Feed from ticker')}
              title={t('Tam Şehir Haberlerini açmak için dokunun', 'Tap to open full City Feed')}
              className="px-3 h-full flex items-center gap-1.5 bg-slate-900 border-r border-slate-700/80 text-xs font-bold tracking-wide text-sky-300 hover:text-white shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Newspaper className="w-3.5 h-3.5 shrink-0" />
              <span>{t('Şehir Hattı', 'City Wire')}</span>
            </button>

            <div
              className="autherion-ticker-wrap flex-1 h-full overflow-hidden flex items-center"
              aria-label={t('Canlı şehir haber bandı', 'Live city news ticker')}
            >
              <div
                className="autherion-ticker-track items-center"
                style={
                  {
                    '--ticker-duration': `${tickerDurationSec}s`,
                  } as React.CSSProperties
                }
              >
                {[0, 1].map((dupIdx) => (
                  <div
                    key={dupIdx}
                    aria-hidden={dupIdx === 1}
                    className="flex items-center gap-6 pr-6 text-xs md:text-sm font-semibold text-white whitespace-nowrap"
                  >
                    {tickerItems.map((item) => {
                      const cat = getTickerCategory(item);
                      return (
                        <button
                          key={`${dupIdx}-${item.id}`}
                          type="button"
                          onClick={() => {
                            setSelectedNotificationEnv(null);
                            setActiveDrawer('feed');
                            setUnreadNews(false);
                          }}
                          title={t('Şehir Haberlerini açmak için dokunun', 'Tap to open City Feed')}
                          className="inline-flex items-center gap-1.5 hover:underline decoration-sky-400 underline-offset-4 cursor-pointer py-1 focus:outline-none"
                        >
                          <span className={`font-bold text-xs ${cat.colorClass}`}>
                            {cat.label}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-white">{item.text}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTickerVisible(false)}
              aria-label={t('Haber bandını gizle', 'Hide ticker')}
              title={t('Haber bandını küçült', 'Minimize ticker')}
              className="px-2.5 h-full flex items-center justify-center text-slate-300 hover:text-white border-l border-slate-800 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto self-start">
            <button
              type="button"
              onClick={() => setTickerVisible(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-950/92 hover:bg-slate-900 border border-slate-700 text-xs font-semibold text-sky-300 flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
            >
              <Newspaper className="w-3.5 h-3.5" />
              <span>{t('Şehir Hattını Göster', 'Show City Wire')}</span>
            </button>
          </div>
        )}

        {/* Dynamic Briefing Card: Readable Mission & Progress */}
        {activeDrawer === 'levelGuide' && (() => {
          const tilePct = Math.min(
            100,
            Math.round((builtTileCount / levelObjectives.targetTiles) * 100)
          );
          const popPct = Math.min(
            100,
            Math.round((stats.population / levelObjectives.targetPopulation) * 100)
          );
          const tilesDone = builtTileCount >= levelObjectives.targetTiles;
          const popDone = stats.population >= levelObjectives.targetPopulation;

          return (
            <div className="pointer-events-auto self-start w-full sm:w-[27rem] max-h-[60dvh] overflow-y-auto bg-slate-950/95 border border-emerald-500/55 rounded-2xl shadow-2xl backdrop-blur-xl text-white animate-fade-in">
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 z-10">
                <div className="flex items-center gap-2 min-w-0">
                  <Target className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-emerald-300 tracking-wide truncate">
                      {t('Seviye', 'Level')} {cityLevel} · {levelObjectives.eraName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label={t('Seviye Rehberini Gizle', 'Hide Level Guide')}
                  className="text-slate-300 hover:text-white px-2 py-1 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0 font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 space-y-3.5 text-sm">
                <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800">
                  <p className="text-sm sm:text-[15px] text-white leading-relaxed font-medium">
                    {levelObjectives.purpose}
                  </p>
                </div>

                {/* Live Completion Progress */}
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5 tabular-nums">
                  <div>
                    <div className="flex items-center justify-between text-xs sm:text-sm mb-1">
                      <span className="text-slate-100 font-semibold flex items-center gap-1.5">
                        {tilesDone && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        {t('İnşa Edilen Karo Hedefi', 'Built Tiles Goal')}
                      </span>
                      <span className="font-mono font-bold text-emerald-300">
                        {builtTileCount} / {levelObjectives.targetTiles}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${tilePct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs sm:text-sm mb-1">
                      <span className="text-slate-100 font-semibold flex items-center gap-1.5">
                        {popDone && (
                          <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
                        )}
                        {t('Vatandaş Hedefi', 'Citizens Goal')}
                      </span>
                      <span className="font-mono font-bold text-sky-300">
                        {stats.population.toLocaleString()} /{' '}
                        {levelObjectives.targetPopulation.toLocaleString()}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-all duration-300"
                        style={{ width: `${popPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Clear Play & Completion Instructions */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    {t(
                      `Nasıl Oynanır ve Seviye ${cityLevel} Nasıl Tamamlanır`,
                      `How to Play & Complete Level ${cityLevel}`
                    )}
                  </div>
                  <ol className="space-y-2">
                    {levelObjectives.instructions.map((step, i) => (
                      <li
                        key={i}
                        className="w-full text-left p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-start gap-2.5 text-sm text-slate-100 leading-relaxed"
                      >
                        <span className="font-mono font-bold text-emerald-400 shrink-0">
                          {i + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Active & Next Age Unlocks */}
                <div className="pt-2.5 border-t border-slate-800 space-y-1.5">
                  <div className="text-xs sm:text-sm text-indigo-200 font-semibold leading-snug">
                    {t('Aktif Özellikler:', 'Active Features:')} {levelObjectives.unlockedFeatures.join(' · ')}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-300 leading-snug">
                    {levelObjectives.nextUnlockSummary}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  {t('İnşaya Başla', 'Start Building')}
                </button>
              </div>
            </div>
          );
        })()}

        {/* Dynamic Popover: Weather Breakdown */}
        {showWeatherDetails && (
          <div className="pointer-events-auto self-start bg-slate-950/95 border border-slate-600 text-white rounded-2xl p-4 shadow-2xl w-72 sm:w-80 text-sm leading-relaxed">
            <div className="font-bold text-amber-300 mb-1.5 flex items-center justify-between gap-2">
              <span>
                {weatherConfig.icon} {weatherConfig.name}
              </span>
              <button
                type="button"
                onClick={() => setShowWeatherDetails(false)}
                className="text-slate-300 hover:text-white cursor-pointer px-1.5 py-0.5"
              >
                ✕
              </button>
            </div>
            <p className="text-slate-100 leading-relaxed">{weatherConfig.description}</p>
            <div className="mt-2.5 pt-2 border-t border-slate-800 font-mono text-xs text-slate-200">
              {Object.entries(weatherConfig.buildingModifiers)
                .filter(([bld]) => bld !== BuildingType.Industrial || unlocks.industrial)
                .map(([bld, val]) => (
                  <div key={bld} className="flex justify-between mt-1">
                    <span>{buildingsMap[bld as BuildingType]?.name ?? bld}:</span>
                    <span className={val > 1.0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                      {val > 1.0 ? '+' : ''}
                      {Math.round((val - 1.0) * 100)}%
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Dynamic Drawer: City Menu (Player-only controls; Developer & Publishing tools locked) */}
        {activeDrawer === 'menu' && (
          <div className="pointer-events-auto self-end w-full sm:w-96 max-h-[68dvh] overflow-y-auto bg-slate-900/95 border border-slate-700 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl space-y-3 animate-fade-in">
            <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-2 tabular-nums">
              <div>
                <span className="text-slate-400">{t('Memnuniyet:', 'Approval:')} </span>
                <span
                  className={`font-mono font-bold ${
                    approval >= 60 ? 'text-cyan-300' : approval >= 35 ? 'text-amber-300' : 'text-red-400'
                  }`}
                >
                  {approval}%
                </span>
              </div>
              {unlocks.defense && (
                <div>
                  <span className="text-slate-400">{t('Savunma:', 'Defense:')} </span>
                  <span className="font-mono font-bold text-indigo-300">{cityDefense}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="text-slate-400 hover:text-white px-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {t('Bildirimler ve Hızlı Görünümler', 'Notifications & Quick Views')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ENVIRONMENT_BANNERS.map(({ id, label, Icon }) => {
                  const totalRequired = getEnvAlertCount(id);
                  const isRequired = !isNotificationsPaused && totalRequired > 0;
                  return (
                    <button
                      key={`menu-env-${id}`}
                      type="button"
                      onClick={() => openNotificationEnv(id)}
                      className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer text-left flex items-center justify-between gap-1.5 tabular-nums ${
                        isRequired
                          ? 'bg-red-600/95 hover:bg-red-500 border-red-300 text-white'
                          : 'bg-slate-800/85 hover:bg-slate-700 border-slate-600 text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                      </span>
                      {isRequired && (
                        <span className="font-mono text-[11px] font-black shrink-0">
                          {totalRequired}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => toggleDrawer('levelGuide')}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-emerald-200 hover:text-white bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-700/60 rounded-xl transition-colors cursor-pointer text-left flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t(`Svy ${cityLevel} Rehberi`, `Lvl ${cityLevel} Guide`)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openNotificationEnv('level')}
                  className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer text-left flex items-center justify-between gap-1.5 ${
                    !isNotificationsPaused && levelReadyToAdvance
                      ? 'bg-red-600/95 hover:bg-red-500 border-red-300 text-white'
                      : 'text-emerald-200 hover:text-white bg-slate-800/85 hover:bg-slate-700 border-slate-600'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Target className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {t(`Sonraki Svy (${nextLevelModifiers.level})`, `Next Lvl (${nextLevelModifiers.level})`)}
                    </span>
                  </span>
                  {!isNotificationsPaused && levelReadyToAdvance && (
                    <span className="font-mono text-[11px] font-black shrink-0">!</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => openNotificationEnv('level')}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-amber-200 hover:text-white bg-slate-800/85 hover:bg-slate-700 border border-slate-600 rounded-xl transition-colors cursor-pointer text-left flex items-center gap-1.5"
                >
                  <Landmark className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t('Arazi ve Anıtlar', 'Land & Landmarks')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('feed')}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-cyan-200 hover:text-white bg-slate-800/85 hover:bg-slate-700 border border-slate-600 rounded-xl transition-colors cursor-pointer text-left flex items-center justify-between gap-1.5"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Newspaper className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('Şehir Haberleri', 'City Feed')}</span>
                  </span>
                  {unreadNews && (
                    <span className="font-mono text-[11px] font-black text-cyan-300 shrink-0">
                      1
                    </span>
                  )}
                </button>

                {onPauseNotifications && (
                  <button
                    type="button"
                    onClick={() => setMenuPauseOpen((v) => !v)}
                    className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer text-left flex items-center justify-between gap-1.5 ${
                      isNotificationsPaused
                        ? 'bg-amber-600/95 hover:bg-amber-500 border-amber-300 text-white'
                        : 'text-slate-100 bg-slate-800/85 hover:bg-slate-700 border-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <BellOff className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isNotificationsPaused
                          ? notificationsPausedUntil === -1
                            ? t('Bildirimler Sessiz', 'Notifications Muted')
                            : `${t('Sessiz', 'Muted')} · ${pauseRemainingLabel}`
                          : t('Bildirimleri Sustur', 'Mute Alerts')}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        menuPauseOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>

              {onPauseNotifications && menuPauseOpen && (
                <div className="rounded-xl bg-slate-950/90 border border-slate-700 p-2 space-y-1">
                  {isNotificationsPaused && (
                    <button
                      type="button"
                      onClick={() => {
                        onPauseNotifications(null);
                        setMenuPauseOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold text-emerald-200 hover:text-white bg-emerald-950/60 hover:bg-emerald-700/70 border border-emerald-400/35 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>{t('Bildirimleri devam ettir', 'Resume notifications')}</span>
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-1">
                    {PAUSE_NOTIFICATION_OPTIONS.map((opt) => (
                      <button
                        key={`menu-pause-${opt.id}`}
                        type="button"
                        onClick={() => {
                          onPauseNotifications(opt.durationMs);
                          setMenuPauseOpen(false);
                        }}
                        className="text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-100 hover:text-white bg-slate-900/80 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {t('Şehir Sistemleri ve Yerel Kayıt', 'City Systems & Local Save')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    if (!unlocks.elections) {
                      setActiveDrawer('none');
                      onShowUnlockHint?.(
                        t(
                          'Belediye Başkanlığı Seçimleri Seviye 15’te açılır. Şehir genelinde oylama ve politika bonusları için seviyelerde ilerleyin!',
                          'Mayor Elections unlock at Level 15. Advance through Levels for city-wide voting and policy bonuses!'
                        ),
                        'elections'
                      );
                      return;
                    }
                    openNotificationEnv('elections');
                  }}
                  className={`min-h-[40px] px-3 py-2 text-xs font-semibold border rounded-xl transition-colors cursor-pointer tabular-nums text-left flex items-center gap-1.5 ${
                    unlocks.elections
                      ? 'text-indigo-200 hover:text-white bg-indigo-950/60 hover:bg-indigo-900/70 border-indigo-700/60'
                      : 'text-slate-300 bg-slate-800/75 hover:bg-slate-800 border-amber-500/40'
                  }`}
                >
                  {!unlocks.elections && (
                    <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  )}
                  <span className="truncate">
                    {unlocks.elections
                      ? `${t('Oy', 'Vote')} (${daysUntilElection}${dayUnit})`
                      : t('Oy · Svy 15', 'Vote · Lvl 15')}
                  </span>
                </button>

                {onToggleWorld && (
                  <button
                    onClick={() => {
                      setActiveDrawer('none');
                      if (multiplayerMode !== 'world' && !unlocks.worldTrade) {
                        onShowUnlockHint?.(
                          t(
                            `Dünya Diplomasisi ve Ticaret Anlaşmaları Seviye 2’de (Sivil ve Ticaret Çağı) açılır. ${levelObjectives.targetTiles} karo inşa edin ve ${levelObjectives.targetPopulation} Vatandaşa ulaşın!`,
                            `World Diplomacy & Trade Pacts unlock at Level 2 (Civic & Trade Age). Build ${levelObjectives.targetTiles} tiles and reach ${levelObjectives.targetPopulation} Citizens!`
                          ),
                          'city'
                        );
                        return;
                      }
                      onToggleWorld();
                    }}
                    className={`min-h-[40px] px-3 py-2 text-xs font-semibold border rounded-xl transition-colors cursor-pointer tabular-nums text-left flex items-center gap-1.5 ${
                      multiplayerMode !== 'world' && !unlocks.worldTrade
                        ? 'text-slate-300 bg-slate-800/75 hover:bg-slate-800 border-amber-500/40'
                        : activeWarsCount > 0
                          ? 'text-red-200 bg-red-950/60 hover:bg-red-900/70 border-red-600/70'
                          : 'text-cyan-200 bg-cyan-950/50 hover:bg-cyan-900/60 border-cyan-700/60'
                    }`}
                  >
                    {multiplayerMode !== 'world' && !unlocks.worldTrade && (
                      <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    )}
                    <span className="truncate">
                      {multiplayerMode === 'world'
                        ? t('Küresel Dünya ve Savaş/Ticaret', 'Global World (Trade & War)')
                        : !unlocks.worldTrade
                          ? t('Dünya · Svy 2', 'World · Lvl 2')
                          : activeWarsCount > 0
                            ? `${t('Dünya', 'World')} (${activeWarsCount} ${t('Savaş', 'War')})`
                            : activeTradeCount > 0
                              ? `${t('Dünya', 'World')} (${activeTradeCount} ${t('Ticaret', 'Trade')})`
                              : unlocks.worldWar
                                ? t('Dünya ve Savaşlar', 'World & Wars')
                                : t('Dünya ve Ticaret', 'World & Trade')}
                    </span>
                  </button>
                )}

                {onToggleAnalytics && (
                  <button
                    onClick={() => {
                      setActiveDrawer('none');
                      onToggleAnalytics();
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-700 hover:border-slate-500 bg-slate-800/80 hover:bg-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer text-left"
                  >
                    {t('Grafikler', 'Analytics')}
                  </button>
                )}

                {onToggleStore && (
                  <button
                    onClick={() => {
                      setActiveDrawer('none');
                      onToggleStore();
                    }}
                    className="min-h-[40px] px-3 py-2 text-xs font-semibold text-yellow-200 hover:text-white bg-yellow-950/40 hover:bg-yellow-900/50 border border-yellow-800/60 rounded-xl transition-colors cursor-pointer text-left"
                  >
                    {t('Mağaza ve Hediyeler', 'Store & Gifts')}
                  </button>
                )}

                {onManualSave && (
                  <button
                    onClick={() => {
                      onManualSave();
                      setActiveDrawer('none');
                    }}
                    className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl transition-colors cursor-pointer text-left"
                  >
                    {t('Şehri Kaydet', 'Save City')}
                  </button>
                )}

                {hasSave && onWipeSave && (
                  <button
                    onClick={() => {
                      if (!confirmWipe) {
                        setConfirmWipe(true);
                      } else {
                        setConfirmWipe(false);
                        setActiveDrawer('none');
                        onWipeSave();
                      }
                    }}
                    className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer text-left ${
                      confirmWipe
                        ? 'text-white bg-red-600 border-red-400'
                        : 'text-red-300 bg-red-950/25 hover:bg-red-950/50 border-red-900/50'
                    }`}
                  >
                    {confirmWipe ? t('Silmek için Dokun!', 'Tap to Delete!') : t('Kaydı Sil', 'Delete Save')}
                  </button>
                )}

                <PWAInstallButton compact />

                <button
                  type="button"
                  onClick={() => setActiveDrawer('music')}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-cyan-200 hover:text-white bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-700/60 rounded-xl transition-colors cursor-pointer text-left"
                >
                  {t(`Müzikler (${MUSIC_TRACKS.length})`, `Music (${MUSIC_TRACKS.length})`)}
                </button>

                <button
                  type="button"
                  onClick={toggleLang}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-100 hover:text-white bg-slate-800/85 hover:bg-slate-700 border border-slate-600 rounded-xl transition-colors cursor-pointer text-left flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="truncate">{lang === 'tr' ? 'Dil: Türkçe' : 'Lang: English'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Drawer: Multiplayer Presence, Invite Link & Live Chat */}
        {activeDrawer === 'multiplayer' && multiplayerMode !== 'none' && (() => {
          const shareUrl =
            multiplayerMode === 'coop' && coopRoomSnapshot
              ? `${window.location.origin}/?room=${coopRoomSnapshot.roomCode}`
              : window.location.origin;

          const handleCopyLink = () => {
            if (navigator.clipboard) {
              void navigator.clipboard.writeText(shareUrl);
            }
            setCopiedInvite(true);
            window.setTimeout(() => setCopiedInvite(false), 2000);
          };

          const handleSubmitChat = (e: React.FormEvent) => {
            e.preventDefault();
            const clean = chatInput.trim();
            if (!clean) return;
            onSendMpChat?.(clean);
            setChatInput('');
          };

          const statusLabel =
            connectionStatus === 'connected'
              ? t('Çevrimiçi Bağlı', 'Connected Live')
              : connectionStatus === 'reconnecting'
                ? t('Yeniden Bağlanıyor...', 'Reconnecting...')
                : connectionStatus === 'connecting'
                  ? t('Bağlanıyor...', 'Connecting...')
                  : t('Bağlantı Kesildi', 'Disconnected');

          return (
            <div className="pointer-events-auto self-end w-full sm:w-96 max-h-[62dvh] bg-slate-900/95 text-white rounded-2xl border border-cyan-500/45 shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden animate-fade-in">
              <div className="bg-slate-950/90 px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="w-4 h-4 text-cyan-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {multiplayerMode === 'coop' && coopRoomSnapshot
                        ? `${coopRoomSnapshot.name} (#${coopRoomSnapshot.roomCode})`
                        : worldMe
                          ? `${worldMe.cityName} · ${t('Küresel Dünya', 'Global World')}`
                          : t('Küresel Dünya', 'Global World')}
                    </div>
                    <div className="text-[10px] text-slate-300 flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          connectionStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      />
                      <span>{statusLabel}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label={t('Paneli kapat', 'Close drawer')}
                  className="text-slate-400 hover:text-white cursor-pointer px-1.5 py-0.5 rounded-lg hover:bg-slate-800 font-bold"
                >
                  ✕
                </button>
              </div>

              {/* Action Strip: Copy Link, World Modal (if world), Leave */}
              <div className="px-3 py-2 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-cyan-950/70 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedInvite
                      ? t('Bağlantı Kopyalandı!', 'Link Copied!')
                      : multiplayerMode === 'coop'
                        ? t('Oda Davet Linki', 'Copy Invite Link')
                        : t('Oyun Linkini Paylaş', 'Share Game Link')}
                  </span>
                </button>

                {multiplayerMode === 'world' && onToggleWorld && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer('none');
                      onToggleWorld();
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{t('Savaş & Ticaret', 'War & Trade')}</span>
                  </button>
                )}

                {onLeaveMultiplayer && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer('none');
                      onLeaveMultiplayer();
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-700/50 text-red-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    title={t('Ana menüye dön', 'Return to main menu')}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t('Ayrıl', 'Leave')}</span>
                  </button>
                )}
              </div>

              {/* Players / Leaderboard Mini List */}
              {multiplayerMode === 'coop' && coopRoomSnapshot && (
                <div className="px-3 py-2 border-b border-slate-800/80 flex flex-wrap gap-1.5 shrink-0 max-h-20 overflow-y-auto">
                  {coopRoomSnapshot.players
                    .filter((p) => p.connected)
                    .map((p) => (
                      <span
                        key={p.id}
                        className="px-2 py-0.5 rounded-lg bg-slate-800/90 border border-slate-700 text-[11px] font-semibold flex items-center gap-1.5"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span>
                          {p.name}
                          {p.id === coopPlayerId ? ` (${t('Sen', 'You')})` : ''}
                        </span>
                      </span>
                    ))}
                </div>
              )}

              {/* Chat Messages */}
              <div
                ref={chatScrollRef}
                className="flex-1 min-h-[140px] max-h-56 overflow-y-auto p-3 space-y-2 text-xs"
              >
                {mpChat.length === 0 ? (
                  <div className="text-slate-400 text-center py-4">
                    {t(
                      'Dünyadaki diğer başkanlarla sohbet başlatın!',
                      'Start chatting with mayors around the world!'
                    )}
                  </div>
                ) : (
                  mpChat.map((m) => (
                    <div
                      key={m.id}
                      className={`leading-relaxed ${
                        m.system ? 'text-slate-300 italic text-[11px]' : 'text-white'
                      }`}
                    >
                      {!m.system && (
                        <span
                          className="font-bold mr-1.5"
                          style={{ color: m.playerColor }}
                        >
                          {m.playerName}:
                        </span>
                      )}
                      <span>{m.text}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Chat Input */}
              <form
                onSubmit={handleSubmitChat}
                className="p-2.5 bg-slate-950/80 border-t border-slate-800 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  maxLength={240}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t('Mesaj yazın...', 'Type a message...')}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none text-xs text-white"
                />
                <button
                  type="submit"
                  aria-label={t('Gönder', 'Send')}
                  className="p-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          );
        })()}

        {/* Dynamic Drawer: AUTHERION Soundtrack Player */}
        {activeDrawer === 'music' && (() => {
          const currentTrack = soundManager.getCurrentTrack();
          const isPlayingMusic = soundManager.isMusicPlaying();
          const mode = soundManager.getPlaybackMode();
          const volume = soundManager.getMusicVolume();
          const { currentTime, duration } = soundManager.getMusicProgress();
          const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
          const fmt = (sec: number) => {
            if (!Number.isFinite(sec) || sec <= 0) return '0:00';
            const m = Math.floor(sec / 60);
            const s = Math.floor(sec % 60);
            return `${m}:${s < 10 ? '0' : ''}${s}`;
          };
          const cycleMode = () => {
            const order: PlaybackMode[] = ['sequential', 'shuffle', 'loop'];
            const next = order[(order.indexOf(mode) + 1) % order.length];
            soundManager.setPlaybackMode(next);
          };
          const modeLabel =
            mode === 'sequential'
              ? t('Sıralı', 'Sequential')
              : mode === 'shuffle'
                ? t('Karışık', 'Shuffle')
                : t('Tekrar', 'Repeat');

          return (
            <div className="pointer-events-auto self-end w-full sm:w-80 bg-slate-900/95 text-white rounded-2xl border border-cyan-500/40 shadow-2xl backdrop-blur-xl overflow-hidden animate-fade-in">
              <div className="bg-slate-950/80 px-3.5 py-2 flex justify-between items-center border-b border-slate-800">
                <span className="font-bold uppercase text-[11px] tracking-widest text-cyan-300 flex items-center gap-2">
                  <Music className="w-3.5 h-3.5" />
                  {t(`Müzikler (${MUSIC_TRACKS.length} Parça)`, `Music (${MUSIC_TRACKS.length} Tracks)`)}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  aria-label={t('Müzik çaları kapat', 'Close music player')}
                >
                  ✕
                </button>
              </div>

              <div className="p-3.5 space-y-3">
                <div>
                  <div className="text-xs font-bold text-white truncate">{currentTrack.title}</div>
                  <div className="text-[11px] text-slate-400">{currentTrack.mood}</div>
                </div>

                {/* Seekable Progress Bar */}
                <div className="space-y-1">
                  <div
                    onClick={(e) => {
                      if (duration <= 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      soundManager.seekMusic(ratio * duration);
                    }}
                    className="w-full h-2 bg-slate-800 rounded-full overflow-hidden cursor-pointer"
                  >
                    <div
                      className="h-full bg-cyan-400 transition-all duration-150"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
                    <span>{fmt(currentTime)}</span>
                    <span>{fmt(duration)}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={cycleMode}
                    title={`${t('Mod', 'Mode')}: ${modeLabel}`}
                    className={`min-h-[36px] min-w-[36px] px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                      mode === 'sequential'
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-cyan-950/70 border-cyan-500/60 text-cyan-200'
                    }`}
                  >
                    {mode === 'shuffle' ? (
                      <Shuffle className="w-3.5 h-3.5" />
                    ) : (
                      <Repeat className="w-3.5 h-3.5" />
                    )}
                    <span>{modeLabel}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => soundManager.prevTrack()}
                      aria-label={t('Önceki parça', 'Previous track')}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => soundManager.toggleMusic()}
                      aria-label={isPlayingMusic ? t('Müziği duraklat', 'Pause music') : t('Müziği oynat', 'Play music')}
                      className="min-h-[38px] min-w-[44px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white flex items-center justify-center cursor-pointer"
                    >
                      {isPlayingMusic ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => soundManager.nextTrack()}
                      aria-label={t('Sonraki parça', 'Next track')}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Volume Slider */}
                <label className="flex items-center gap-2.5 text-[11px] text-slate-300">
                  <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volume * 100)}
                    onChange={(e) => soundManager.setMusicVolume(Number(e.target.value) / 100)}
                    className="flex-1 accent-cyan-400 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums w-8 text-right">
                    {Math.round(volume * 100)}%
                  </span>
                </label>

                {/* Scrollable Track List */}
                <div className="max-h-36 overflow-y-auto space-y-1 border-t border-slate-800 pt-2">
                  {MUSIC_TRACKS.map((track, idx) => {
                    const active = track.id === currentTrack.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => soundManager.playTrackById(track.id)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-cyan-900/50 border border-cyan-500/50 text-cyan-100 font-semibold'
                            : 'hover:bg-slate-800/80 text-slate-300'
                        }`}
                      >
                        <span className="truncate">
                          {idx + 1}. {track.title}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">{track.mood}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* SHARED HALF-TRANSPARENT NOTIFICATION SCREEN: Hidden by default; opens only when player clicks an environment banner button */}
        {selectedNotificationEnv !== null && (() => {
          const currentBanner =
            ENVIRONMENT_BANNERS.find((b) => b.id === selectedNotificationEnv) ??
            ENVIRONMENT_BANNERS[0];
          const BannerIcon = currentBanner.Icon;
          const envNotifications = notifications.filter(
            (n) => n.category === selectedNotificationEnv
          );

          const tilesLeft = Math.max(0, levelObjectives.targetTiles - builtTileCount);
          const popLeft = Math.max(0, levelObjectives.targetPopulation - stats.population);
          const tilePct = Math.min(
            100,
            Math.round((builtTileCount / Math.max(1, levelObjectives.targetTiles)) * 100)
          );
          const popPct = Math.min(
            100,
            Math.round((stats.population / Math.max(1, levelObjectives.targetPopulation)) * 100)
          );
          const remainingSteps: string[] = [];
          if (tilesLeft > 0) {
            remainingSteps.push(
              t(
                `Boş karolara ${tilesLeft} yapı veya yol daha inşa edin.`,
                `Build ${tilesLeft} more building or road tiles on empty ground.`
              )
            );
          }
          if (popLeft > 0) {
            remainingSteps.push(
              t(
                `Parkların yanına Evler kurarak ${popLeft.toLocaleString()} vatandaş daha kazanın.`,
                `Attract ${popLeft.toLocaleString()} more citizens by building Houses near Parks.`
              )
            );
          }
          if (cityLevel === 1 && !unlocks.industrial) {
            remainingSteps.push(
              t(
                `Fabrikaları açmak için 45 Vatandaşa (${stats.population}/45) veya 10. Güne ulaşın.`,
                `Reach 45 Citizens (${stats.population}/45) or Day 10 to unlock Factories.`
              )
            );
          }

          const hostileNeighbors = neighbors
            .filter((n) => n.atWar || n.relation < 22)
            .map((n) => localizeNeighborDisplay(n, lang));

          return (
            <div
              role="region"
              aria-label={currentBanner.title}
              className="pointer-events-auto self-center w-full max-w-2xl max-h-[60dvh] flex flex-col bg-slate-950/55 backdrop-blur-md rounded-2xl border border-white/25 text-white shadow-2xl overflow-hidden animate-fade-in"
            >
              {/* Shared Screen Header */}
              <div className="px-4 py-2.5 bg-slate-950/60 border-b border-white/15 flex items-center justify-between gap-2 shrink-0">
                <span className="font-bold uppercase text-xs tracking-wider flex items-center gap-2 text-white">
                  <BannerIcon className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>{currentBanner.title}</span>
                </span>
                <div className="flex items-center gap-2">
                  {envNotifications.length > 0 && onClearNotifications && (
                    <button
                      type="button"
                      onClick={() => onClearNotifications(selectedNotificationEnv)}
                      className="text-xs font-semibold text-slate-200 hover:text-white px-2.5 py-1 rounded-lg bg-slate-900/70 hover:bg-slate-800/80 border border-white/20 cursor-pointer"
                    >
                      {t('Temizle', 'Clear')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedNotificationEnv(null)}
                    aria-label={t('Paylaşılan bildirim ekranını gizle', 'Hide notification panel')}
                    className="text-slate-200 hover:text-white cursor-pointer px-2 py-1 rounded-lg hover:bg-white/10 font-bold"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Shared Screen Scrollable Body */}
              <div className="p-4 space-y-4 overflow-y-auto tabular-nums">
                {isNotificationsPaused && onPauseNotifications && (
                  <div className="px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-400/40 flex items-center justify-between gap-2 text-xs text-amber-100">
                    <span className="flex items-center gap-1.5">
                      <BellOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>
                        {t(
                          `Bildirimler duraklatıldı (${pauseRemainingLabel})`,
                          `Notifications paused (${pauseRemainingLabel})`
                        )}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onPauseNotifications(null)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {t('Devam Et', 'Resume')}
                    </button>
                  </div>
                )}

                {/* 1. ELECTIONS ENVIRONMENT */}
                {selectedNotificationEnv === 'elections' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-100 bg-slate-950/50 border border-white/15 rounded-xl px-3 py-2">
                      <span>
                        {t('Vatandaş Memnuniyeti:', 'Citizen Approval:')}{' '}
                        <strong className="font-mono text-white">
                          {lang === 'tr' ? `%${approval}` : `${approval}%`}
                        </strong>
                      </span>
                      <span className="font-semibold text-indigo-200">
                        {!unlocks.elections
                          ? t('Seviye 15’te açılır', 'Unlocks at Level 15')
                          : isElectionDay
                            ? t('Oylama Açık', 'Voting Open')
                            : t(
                                `Sonraki oylama: ${daysUntilElection}g`,
                                `Next vote: ${daysUntilElection}d`
                              )}
                      </span>
                    </div>

                    {!unlocks.elections ? (
                      <div className="p-3 rounded-xl bg-slate-950/50 border border-amber-400/35 text-sm text-amber-100 leading-relaxed">
                        {t(
                          'Belediye Başkanlığı Seçimleri Seviye 15’te açılır. Şehir genelinde oylama ve politika bonusları için her seviyede ilerleyin.',
                          'Mayoral Elections unlock at Level 15. Advance through each level to unlock city-wide voting and policy bonuses.'
                        )}
                      </div>
                    ) : (
                      <>
                        {activePolicy && (
                          <div className="p-2.5 rounded-xl bg-slate-950/50 border border-white/15 text-xs">
                            <div className="font-semibold text-white">{activePolicy.party}</div>
                            <div className="text-cyan-300 mt-0.5">{activePolicy.bonusSummary}</div>
                          </div>
                        )}

                        {lastElectionResult && !isElectionDay && (
                          <div className="p-2.5 rounded-xl bg-slate-950/45 border border-white/15 text-xs text-slate-200">
                            {t('Son Kazanan:', 'Last Winner:')}{' '}
                            <strong className="text-white">{lastElectionResult.winnerName}</strong> (
                            {lastElectionResult.winnerParty})
                          </div>
                        )}

                        {approval < 35 && (
                          <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-400/50 text-xs text-amber-100 flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                            <span>
                              {t(
                                '%35’in altındaki memnuniyet oylama sonrası 5 günlük vergi protestosu riski doğurur. Desteği artırmak için Parklar kurun.',
                                'Approval below 35% risks a 5-day tax protest after voting. Build Parks to raise public support.'
                              )}
                            </span>
                          </div>
                        )}

                        <div className="space-y-2">
                          {electionCandidates.map((candidate) => {
                            const isSelected = selectedFactionId === candidate.id;
                            const supportPct = projectedSupport[candidate.id] ?? 33;
                            return (
                              <button
                                key={candidate.id}
                                type="button"
                                disabled={!isElectionDay}
                                onClick={() => isElectionDay && setSelectedFactionId(candidate.id)}
                                className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                                  isElectionDay ? 'cursor-pointer' : 'cursor-default'
                                } ${
                                  isSelected && isElectionDay
                                    ? 'bg-indigo-950/75 border-indigo-400'
                                    : 'bg-slate-950/55 border-white/15 hover:border-white/30'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="text-sm font-bold text-white">{candidate.name}</div>
                                    <div className="text-[11px] text-slate-300">{candidate.party}</div>
                                    <div className="text-xs text-emerald-300 mt-1">{candidate.bonusSummary}</div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-sm font-mono font-bold text-white tabular-nums">
                                      {lang === 'tr' ? `%${supportPct}` : `${supportPct}%`}
                                    </div>
                                    {isElectionDay && isSelected && (
                                      <CheckCircle2 className="w-4 h-4 text-indigo-300 ml-auto mt-1" />
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {isElectionDay && onCastVote && (
                          <>
                            <label
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border border-white/15 bg-slate-950/55 text-xs ${
                                stats.money >= 150 ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                              }`}
                            >
                              <span className="text-slate-100">
                                {t(
                                  'Kampanyayı Destekle (+%18 oy oranı · $150)',
                                  'Back Campaign (+18% vote share · $150)'
                                )}
                              </span>
                              <input
                                type="checkbox"
                                checked={campaignBoost && stats.money >= 150}
                                disabled={stats.money < 150}
                                onChange={(e) => setCampaignBoost(e.target.checked)}
                                className="w-4 h-4 accent-indigo-500 cursor-pointer"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                onCastVote(selectedFactionId, campaignBoost && stats.money >= 150);
                                setCampaignBoost(false);
                              }}
                              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition-colors cursor-pointer"
                            >
                              {t('Seçim Sonuçlarını Onayla', 'Certify Election Results')}
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* 2. WAR & DEFENSE ENVIRONMENT */}
                {selectedNotificationEnv === 'war' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-xl bg-slate-950/55 border border-white/15">
                        <div className="text-[11px] text-slate-300 flex items-center justify-center gap-1">
                          <Shield className="w-3.5 h-3.5 text-indigo-300" />
                          <span>{t('Savunma', 'Defense')}</span>
                        </div>
                        <div className="text-base font-mono font-bold text-indigo-300 mt-0.5">
                          {cityDefense}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/55 border border-white/15">
                        <div className="text-[11px] text-slate-300">{t('Aktif Savaşlar', 'Active Wars')}</div>
                        <div
                          className={`text-base font-mono font-bold mt-0.5 ${
                            activeWarsCount > 0 ? 'text-red-300' : 'text-emerald-300'
                          }`}
                        >
                          {activeWarsCount}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/55 border border-white/15">
                        <div className="text-[11px] text-slate-300">{t('Kazanılan Savaş', 'Wars Won')}</div>
                        <div className="text-base font-mono font-bold text-amber-300 mt-0.5">
                          {warsWon}
                        </div>
                      </div>
                    </div>

                    {!unlocks.defense && (
                      <div className="p-3 rounded-xl bg-slate-950/50 border border-amber-400/35 text-xs sm:text-sm text-amber-100 leading-relaxed">
                        {t(
                          'Garnizonlar Seviye 2’de, Rakip Sınır Savaşları ise Seviye 3’te açılır. Savunmayı güçlendirmek için Garnizonları Yollara bağlayın.',
                          'Garrisons unlock at Level 2 and Rival Border Wars unlock at Level 3. Connect Garrisons to Roads to fortify Defense.'
                        )}
                      </div>
                    )}

                    {hostileNeighbors.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-rose-200">
                          {t('Düşman Rakipler ve Aktif Cepheler', 'Hostile Rivals & Active Fronts')}
                        </div>
                        {hostileNeighbors.map((neighbor) => (
                          <div
                            key={neighbor.id}
                            className="p-2.5 rounded-xl bg-red-950/45 border border-red-400/40 flex items-center justify-between gap-2 text-xs sm:text-sm"
                          >
                            <div>
                              <div className="font-bold text-white">{neighbor.name}</div>
                              <div className="text-xs text-slate-300">
                                {neighbor.specialty} · {t('Güç', 'Power')} {neighbor.militaryPower}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-red-200 shrink-0">
                              {neighbor.atWar
                                ? t('SAVAŞTA', 'AT WAR')
                                : t(`İlişki ${neighbor.relation}`, `Relation ${neighbor.relation}`)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {onToggleWorld && unlocks.worldTrade && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedNotificationEnv(null);
                          onToggleWorld();
                        }}
                        className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-rose-700/85 hover:bg-rose-600 border border-rose-400/50 text-white font-bold text-sm transition-colors cursor-pointer"
                      >
                        {t('Dünya Diplomasisi ve Savaş Haritasını Aç', 'Open World Diplomacy & War Map')}
                      </button>
                    )}
                  </div>
                )}

                {/* 3. SOCIAL ISSUES & COUNCIL ENVIRONMENT */}
                {selectedNotificationEnv === 'council' && (
                  <div className="space-y-3">
                    {activeDilemma && onResolveDilemma ? (
                      <div className="p-3.5 rounded-xl bg-amber-950/45 border border-amber-400/45 space-y-3">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                            {t('Bekleyen Konsey Kararı', 'Pending Council Decision')}
                          </div>
                          <div className="text-base font-bold text-white leading-snug mt-0.5">
                            {activeDilemma.title}
                          </div>
                          <p className="text-sm text-slate-100 leading-relaxed mt-1.5">
                            {activeDilemma.description}
                          </p>
                        </div>

                        <div className="space-y-2">
                          {activeDilemma.choices.map((choice, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onResolveDilemma(choice)}
                              className="w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/20 hover:border-amber-400/70 transition-colors flex flex-col gap-0.5 cursor-pointer"
                            >
                              <span className="text-sm font-semibold text-white">
                                {choice.label}
                              </span>
                              <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                                {choice.effectHint}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-950/45 border border-white/15 text-sm text-slate-200">
                        {t(
                          'Konsey kararı bekleyen sosyal bir konu bulunmuyor.',
                          'There are no social issues awaiting a council decision.'
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. AI ADVISOR ENVIRONMENT */}
                {selectedNotificationEnv === 'advisor' && (
                  <div className="space-y-3">
                    {aiEnabled && aiError && (
                      <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-400/50 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                          <span>{aiError}</span>
                        </div>
                        {onRetryAi && (
                          <button
                            type="button"
                            onClick={onRetryAi}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                          >
                            {t('Tekrar Dene', 'Retry')}
                          </button>
                        )}
                      </div>
                    )}
                    {aiEnabled ? (
                      currentGoal ? (
                        <div className="p-3.5 rounded-xl bg-indigo-950/45 border border-indigo-400/40 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                              {t('Aktif Şehir Görevi', 'Active City Mission')}
                            </span>
                            {isGeneratingGoal && (
                              <span className="text-xs text-amber-300 font-mono">
                                {t('Düşünüyor...', 'Thinking...')}
                              </span>
                            )}
                          </div>
                          <p className="text-sm sm:text-base font-medium text-white leading-relaxed">
                            "{currentGoal.description}"
                          </p>
                          <div className="flex justify-between items-center bg-slate-950/55 p-2.5 rounded-xl border border-indigo-400/35">
                            <div className="text-xs sm:text-sm text-slate-100 font-medium">
                              {t('Hedef:', 'Target:')}{' '}
                              <span className="font-mono font-bold text-white">
                                {currentGoal.targetType === 'building_count'
                                  ? buildingsMap[currentGoal.buildingType!].name
                                  : currentGoal.targetType === 'money'
                                    ? '$'
                                    : t('Nüfus', 'Pop')}{' '}
                                {currentGoal.targetValue}
                              </span>
                            </div>
                            <div className="text-xs sm:text-sm text-amber-300 font-bold font-mono bg-amber-950/70 px-2.5 py-0.5 rounded border border-amber-500/50">
                              +${currentGoal.reward}
                            </div>
                          </div>

                          {currentGoal.completed && (
                            <button
                              type="button"
                              onClick={onClaimReward}
                              className="w-full min-h-[44px] bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl text-sm uppercase tracking-wide border border-green-400/50 cursor-pointer"
                            >
                              {t(
                                `Ödülü Topla (+$${currentGoal.reward})`,
                                `Claim Reward (+$${currentGoal.reward})`
                              )}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-950/45 border border-white/15 text-sm text-indigo-100">
                          {t('Şehir verileri analiz ediliyor...', 'Analyzing city telemetry...')}
                        </div>
                      )
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-950/45 border border-white/15 text-sm text-indigo-100">
                        {t(
                          'Serbest mod aktif — danışman görevleri olmadan serbest inşa açık.',
                          'Sandbox mode active — free building without advisor missions.'
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 5. LEVELS, AGE UPGRADES, LAND EXPANSION & LANDMARKS ENVIRONMENT */}
                {selectedNotificationEnv === 'level' && (() => {
                  const ageBonuses = getAgeBonuses(cityLevel, lang);
                  const nextAgeBonuses = getAgeBonuses(nextLevelModifiers.level, lang);
                  const incomeBonusPct = Math.round((ageBonuses.incomeMultiplier - 1) * 100);
                  const nextIncomeBonusPct = Math.round((nextAgeBonuses.incomeMultiplier - 1) * 100);
                  const effectiveHouseCap =
                    ageBonuses.houseCapacity +
                    (researchedTechs.includes('granary_expansion') ? 20 : 0) +
                    (requestedLandmarks.includes('grand_conservatory') ? 10 : 0) +
                    (requestedLandmarks.includes('imperial_amphitheater') ? 15 : 0);

                  const remainingAcres = Math.max(0, MAX_PURCHASABLE_ACRES - purchasedAcres);
                  const clampedAcres =
                    remainingAcres > 0
                      ? Math.min(
                          remainingAcres,
                          Math.max(MIN_PURCHASABLE_ACRES, selectedAcresToBuy)
                        )
                      : 0;
                  const plotsForSelection = clampedAcres / ACRES_PER_HOUSE_AREA;
                  const landPurchaseCost = plotsForSelection * COST_PER_10_ACRES;
                  const landRequirementsMet =
                    cityLevel >= NEW_LAND_MIN_LEVEL &&
                    stats.population >= NEW_LAND_MIN_POPULATION;
                  const canAffordLand = landPurchaseCost > 0 && stats.money >= landPurchaseCost;
                  const landmarkPopulationMet =
                    stats.population >= LANDMARK_POPULATION_THRESHOLD;

                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                            {t(
                              `Mevcut: Seviye ${cityLevel} · ${levelObjectives.eraName}`,
                              `Current: Level ${cityLevel} · ${levelObjectives.eraName}`
                            )}
                          </div>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {t(
                              `Sonraki Çağ: Seviye ${nextLevelModifiers.level} · ${nextLevelObjectives.eraName}`,
                              `Next Age: Level ${nextLevelModifiers.level} · ${nextLevelObjectives.eraName}`
                            )}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-white/20 font-mono text-xs font-bold text-amber-300 shrink-0">
                          +${levelCompleteCoinsReward.toLocaleString()} · +{levelCompleteGemsReward}
                          {t('m', 'g')}
                        </span>
                      </div>

                      {/* Active City Age Bonuses */}
                      <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                        <div className="p-2 rounded-xl bg-slate-950/55 border border-white/15">
                          <div className="text-[10px] text-slate-300 uppercase font-semibold">
                            {t('Ev Kap.', 'House Cap')}
                          </div>
                          <div className="text-xs sm:text-sm font-mono font-bold text-sky-300 mt-0.5">
                            {effectiveHouseCap} {t('Nüf', 'Pop')}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-slate-950/55 border border-white/15">
                          <div className="text-[10px] text-slate-300 uppercase font-semibold">
                            {t('Çağ Geliri', 'Age Income')}
                          </div>
                          <div className="text-xs sm:text-sm font-mono font-bold text-emerald-300 mt-0.5">
                            {lang === 'tr' ? `+%${incomeBonusPct}` : `+${incomeBonusPct}%`}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-slate-950/55 border border-white/15">
                          <div className="text-[10px] text-slate-300 uppercase font-semibold">
                            {t('Sur Sav.', 'Wall Def')}
                          </div>
                          <div className="text-xs sm:text-sm font-mono font-bold text-indigo-300 mt-0.5">
                            +{ageBonuses.fortificationDefense}
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-950/55 border border-white/15 space-y-3">
                        <div>
                          <div className="flex items-center justify-between text-xs sm:text-sm mb-1">
                            <span className="font-semibold text-slate-100 flex items-center gap-1.5">
                              {tilesLeft === 0 && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              )}
                              {t('İnşa Edilen Karo', 'Tiles Built')}
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                tilesLeft === 0 ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {tilesLeft === 0
                                ? t('Tamamlandı', 'Complete')
                                : t(`${tilesLeft} kaldı`, `${tilesLeft} left`)}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-800/80 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 transition-all duration-300"
                              style={{ width: `${tilePct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] font-mono text-slate-300 mt-1">
                            <span>
                              {builtTileCount} / {levelObjectives.targetTiles} {t('inşa edildi', 'built')}
                            </span>
                            <span>{lang === 'tr' ? `%${tilePct}` : `${tilePct}%`}</span>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs sm:text-sm mb-1">
                            <span className="font-semibold text-slate-100 flex items-center gap-1.5">
                              {popLeft === 0 && (
                                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
                              )}
                              {t('Vatandaşlar', 'Citizens')}
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                popLeft === 0 ? 'text-sky-300' : 'text-amber-300'
                              }`}
                            >
                              {popLeft === 0
                                ? t('Tamamlandı', 'Complete')
                                : t(`${popLeft.toLocaleString()} kaldı`, `${popLeft.toLocaleString()} left`)}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-800/80 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-sky-400 transition-all duration-300"
                              style={{ width: `${popPct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] font-mono text-slate-300 mt-1">
                            <span>
                              {stats.population.toLocaleString()} /{' '}
                              {levelObjectives.targetPopulation.toLocaleString()}{' '}
                              {t('vatandaş', 'citizens')}
                            </span>
                            <span>{lang === 'tr' ? `%${popPct}` : `${popPct}%`}</span>
                          </div>
                        </div>
                      </div>

                      {levelReadyToAdvance && onAdvanceLevel ? (
                        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-400/60 space-y-2.5">
                          <div className="text-xs sm:text-sm font-semibold text-emerald-100">
                            {t(
                              `Tüm Seviye ${cityLevel} hedefleri tamamlandı! Şehrinizi Seviye ${nextLevelModifiers.level} (${nextLevelObjectives.eraName}) düzeyine yükseltin: ${nextAgeBonuses.visualUpgradeSummary}, Ev başına ${nextAgeBonuses.houseCapacity} Nüfus, +%${nextIncomeBonusPct} Gelir ve +${nextAgeBonuses.fortificationDefense} Sur Savunması (+$${levelCompleteCoinsReward.toLocaleString()} Altın ve +${levelCompleteGemsReward} Mücevher).`,
                              `All Level ${cityLevel} goals met! Upgrade your city to Level ${nextLevelModifiers.level} (${nextLevelObjectives.eraName}): ${nextAgeBonuses.visualUpgradeSummary}, ${nextAgeBonuses.houseCapacity} Pop/House, +${nextIncomeBonusPct}% Income & +${nextAgeBonuses.fortificationDefense} Wall Defense (+$${levelCompleteCoinsReward.toLocaleString()} Coins & +${levelCompleteGemsReward} Gems).`
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={onAdvanceLevel}
                            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                          >
                            <span>
                              {t(
                                `Şehri Seviye ${nextLevelModifiers.level} Düzeyine Yükselt`,
                                `Upgrade City to Level ${nextLevelModifiers.level}`
                              )}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                            {t('Sıradaki Adımlar', 'Remaining Steps')}
                          </div>
                          <ul className="space-y-1.5">
                            {remainingSteps.map((step, i) => (
                              <li
                                key={i}
                                className="p-2.5 rounded-xl bg-slate-950/55 border border-white/15 text-xs sm:text-sm text-slate-100 leading-relaxed flex items-start gap-2"
                              >
                                <span className="font-mono font-bold text-emerald-400 shrink-0">
                                  {i + 1}.
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Age of Empires Style City Technologies */}
                      {onResearchTech && (
                        <div className="p-3 rounded-xl bg-slate-950/50 border border-white/15 space-y-2">
                          <div className="text-xs font-bold text-amber-200 flex items-center justify-between gap-2">
                            <span>{t('Şehir Çağ Teknolojileri', 'City Age Technologies')}</span>
                            <span className="font-mono text-[11px] text-slate-300">
                              {researchedTechs.length}/{ageTechnologies.length} {t('Aktif', 'Active')}
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {ageTechnologies.map((tech) => {
                              const isResearched = researchedTechs.includes(tech.id);
                              const isUnlocked = cityLevel >= tech.requiredLevel;
                              const canAfford = stats.money >= tech.cost;
                              return (
                                <div
                                  key={tech.id}
                                  className={`p-2 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                                    isResearched
                                      ? 'bg-emerald-950/45 border-emerald-500/40'
                                      : isUnlocked
                                        ? 'bg-slate-900/75 border-white/15'
                                        : 'bg-slate-950/45 border-white/10 opacity-75'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-white truncate">
                                      {tech.name}
                                    </div>
                                    <div className="text-[11px] text-sky-300 font-semibold">
                                      {tech.effectSummary}
                                    </div>
                                    <div className="text-[11px] text-slate-300 leading-snug">
                                      {tech.description}
                                    </div>
                                  </div>
                                  {isResearched ? (
                                    <span className="px-2 py-1 rounded-md bg-emerald-700/60 border border-emerald-400/50 text-emerald-100 font-bold text-[11px] shrink-0">
                                      {t('Aktif', 'Active')}
                                    </span>
                                  ) : !isUnlocked ? (
                                    <span className="px-2 py-1 rounded-md bg-slate-800 border border-slate-600 text-amber-300 font-semibold text-[11px] shrink-0 whitespace-nowrap">
                                      {t('Svy', 'Lvl')} {tech.requiredLevel}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canAfford}
                                      onClick={() => onResearchTech(tech.id)}
                                      className={`px-2.5 py-1.5 rounded-lg font-mono font-bold text-[11px] shrink-0 whitespace-nowrap border transition-colors ${
                                        canAfford
                                          ? 'bg-amber-600 hover:bg-amber-500 border-amber-300 text-white cursor-pointer'
                                          : 'bg-slate-800 border-slate-600 text-slate-400 cursor-not-allowed'
                                      }`}
                                    >
                                      ${tech.cost.toLocaleString()}
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Request New Land (Level 5+ & 1,000+ Population: 10-100 Acres, $100,000 per 10 Acres) */}
                      {onBuyNewLand && (
                        <div className="p-3 rounded-xl bg-slate-950/55 border border-emerald-400/30 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                              <span>{t('Yeni Arazi Talep Et', 'Request New Land')}</span>
                            </div>
                            <span className="font-mono text-[11px] font-bold text-slate-200">
                              {purchasedAcres}/{MAX_PURCHASABLE_ACRES} {t('Dönüm', 'Acres')} ({purchasedAcres / ACRES_PER_HOUSE_AREA}/{MAX_PURCHASABLE_ACRES / ACRES_PER_HOUSE_AREA}{' '}
                              {t('Konut Alanı', 'House Areas')})
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-300 leading-snug">
                            {t(
                              `10 dönüm = 1 konut alanı · Her 10 dönüm $${COST_PER_10_ACRES.toLocaleString()} · En fazla ${MAX_PURCHASABLE_ACRES} dönüm.`,
                              `10 acres = 1 house area · $${COST_PER_10_ACRES.toLocaleString()} per 10 acres · Max ${MAX_PURCHASABLE_ACRES} acres.`
                            )}
                          </div>

                          {!landRequirementsMet && (
                            <div className="p-2 rounded-lg bg-amber-950/55 border border-amber-400/40 text-[11px] text-amber-100 flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                <span>
                                  {t(
                                    `Seviye ${NEW_LAND_MIN_LEVEL} ve ${NEW_LAND_MIN_POPULATION.toLocaleString()} Vatandaş Gerekir`,
                                    `Requires Level ${NEW_LAND_MIN_LEVEL} & ${NEW_LAND_MIN_POPULATION.toLocaleString()} Citizens`
                                  )}
                                </span>
                              </span>
                              <span className="font-mono font-bold text-amber-300 shrink-0">
                                {t('Svy', 'Lvl')} {cityLevel}/{NEW_LAND_MIN_LEVEL} ·{' '}
                                {stats.population.toLocaleString()}/{NEW_LAND_MIN_POPULATION.toLocaleString()}
                              </span>
                            </div>
                          )}

                          {remainingAcres === 0 ? (
                            <div className="p-2 rounded-lg bg-emerald-950/55 border border-emerald-500/40 text-xs font-bold text-emerald-200 text-center">
                              {t(
                                `Tüm ${MAX_PURCHASABLE_ACRES} Dönüm (10 Konut Alanı) Satın Alındı`,
                                `All ${MAX_PURCHASABLE_ACRES} Acres (10 House Areas) Purchased`
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={clampedAcres <= MIN_PURCHASABLE_ACRES}
                                    onClick={() =>
                                      setSelectedAcresToBuy(
                                        Math.max(MIN_PURCHASABLE_ACRES, clampedAcres - ACRES_PER_HOUSE_AREA)
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-600 text-xs font-mono font-bold text-white cursor-pointer"
                                  >
                                    -{ACRES_PER_HOUSE_AREA}
                                  </button>
                                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/15 font-mono text-xs font-bold text-emerald-300 tabular-nums">
                                    {clampedAcres} {t('dönüm', 'acres')} ({plotsForSelection}{' '}
                                    {t('alan', plotsForSelection === 1 ? 'area' : 'areas')})
                                  </span>
                                  <button
                                    type="button"
                                    disabled={clampedAcres >= remainingAcres}
                                    onClick={() =>
                                      setSelectedAcresToBuy(
                                        Math.min(remainingAcres, clampedAcres + ACRES_PER_HOUSE_AREA)
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-600 text-xs font-mono font-bold text-white cursor-pointer"
                                  >
                                    +{ACRES_PER_HOUSE_AREA}
                                  </button>
                                </div>

                                <div className="flex items-center gap-1">
                                  {[10, 50, remainingAcres]
                                    .filter((v, idx, arr) => v >= MIN_PURCHASABLE_ACRES && v <= remainingAcres && arr.indexOf(v) === idx)
                                    .map((preset) => (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setSelectedAcresToBuy(preset)}
                                        className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                                          clampedAcres === preset
                                            ? 'bg-emerald-700/80 border-emerald-400 text-white'
                                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                        }`}
                                      >
                                        {preset === remainingAcres && preset > 50
                                          ? `${t('Maks', 'Max')} (${preset})`
                                          : `${preset}${t('d', 'a')}`}
                                      </button>
                                    ))}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={!landRequirementsMet || !canAffordLand}
                                onClick={() => onBuyNewLand(clampedAcres)}
                                className={`w-full min-h-[40px] py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-colors ${
                                  landRequirementsMet && canAffordLand
                                    ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white cursor-pointer'
                                    : 'bg-slate-800/80 border-slate-600 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {!landRequirementsMet && <Lock className="w-3.5 h-3.5 shrink-0" />}
                                <span>
                                  {t(
                                    `${clampedAcres} Dönüm Satın Al (${plotsForSelection} Konut Alanı) · $${landPurchaseCost.toLocaleString()}`,
                                    `Buy ${clampedAcres} Acres (${plotsForSelection} House ${plotsForSelection === 1 ? 'Area' : 'Areas'}) · $${landPurchaseCost.toLocaleString()}`
                                  )}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Request New Landmark (Unlocks at 1,000+ Population) */}
                      {onRequestLandmark && (
                        <div className="p-3 rounded-xl bg-slate-950/55 border border-indigo-400/30 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                              <Landmark className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              <span>{t('Yeni Anıt Talep Et', 'Request New Landmark')}</span>
                            </div>
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                landmarkPopulationMet ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {landmarkPopulationMet
                                ? `${requestedLandmarks.length}/${landmarkCatalog.length} ${t('İnşa Edildi', 'Built')}`
                                : `${stats.population.toLocaleString()}/${LANDMARK_POPULATION_THRESHOLD.toLocaleString()} ${t('Nüfus', 'Pop')}`}
                            </span>
                          </div>

                          {!landmarkPopulationMet && (
                            <div className="p-2 rounded-lg bg-amber-950/55 border border-amber-400/40 text-[11px] text-amber-100 flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              <span>
                                {t(
                                  `Yeni Şehir Anıtları talep etmek için ${LANDMARK_POPULATION_THRESHOLD.toLocaleString()} Vatandaşa ulaşın.`,
                                  `Reach ${LANDMARK_POPULATION_THRESHOLD.toLocaleString()} Citizens to request new Civic Landmarks.`
                                )}
                              </span>
                            </div>
                          )}

                          <div className="space-y-1.5">
                            {landmarkCatalog.map((lm) => {
                              const isBuilt = requestedLandmarks.includes(lm.id);
                              const canAfford = stats.money >= lm.cost;
                              const unlocked = stats.population >= lm.requiredPopulation;
                              return (
                                <div
                                  key={lm.id}
                                  className={`p-2 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                                    isBuilt
                                      ? 'bg-emerald-950/45 border-emerald-500/40'
                                      : unlocked
                                        ? 'bg-slate-900/75 border-white/15'
                                        : 'bg-slate-950/45 border-white/10 opacity-75'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-white truncate">{lm.name}</div>
                                    <div className="text-[11px] text-amber-300 font-semibold">
                                      {lm.effectSummary}
                                    </div>
                                    <div className="text-[11px] text-slate-300 leading-snug">
                                      {lm.description}
                                    </div>
                                  </div>
                                  {isBuilt ? (
                                    <span className="px-2 py-1 rounded-md bg-emerald-700/60 border border-emerald-400/50 text-emerald-100 font-bold text-[11px] shrink-0">
                                      {t('İnşa Edildi', 'Built')}
                                    </span>
                                  ) : !unlocked ? (
                                    <span className="px-2 py-1 rounded-md bg-slate-800 border border-slate-600 text-amber-300 font-semibold text-[11px] shrink-0 whitespace-nowrap">
                                      {t('1.000 Nüfus', '1,000 Pop')}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canAfford}
                                      onClick={() => onRequestLandmark(lm.id)}
                                      className={`px-2.5 py-1.5 rounded-lg font-mono font-bold text-[11px] shrink-0 whitespace-nowrap border transition-colors ${
                                        canAfford
                                          ? 'bg-indigo-600 hover:bg-indigo-500 border-indigo-300 text-white cursor-pointer'
                                          : 'bg-slate-800 border-slate-600 text-slate-400 cursor-not-allowed'
                                      }`}
                                    >
                                      ${lm.cost.toLocaleString()}
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-slate-950/50 border border-white/15 space-y-1">
                        <div className="text-xs font-bold text-indigo-200">
                          {t(
                            `Seviye ${nextLevelModifiers.level} (${nextLevelObjectives.eraName}) Yükseltmeleri`,
                            `Level ${nextLevelModifiers.level} (${nextLevelObjectives.eraName}) Upgrades`
                          )}
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {nextLevelObjectives.purpose}
                        </p>
                        <div className="text-[11px] text-emerald-300 font-semibold pt-0.5">
                          {nextLevelObjectives.unlockedFeatures.join(' · ')}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleDrawer('levelGuide')}
                        className="w-full min-h-[38px] py-2 px-3 rounded-xl bg-slate-950/65 hover:bg-slate-900 border border-white/20 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-emerald-300" />
                        <span>
                          {t(
                            `Seviye ${cityLevel} Görev Rehberini Aç`,
                            `Open Level ${cityLevel} Mission Guide`
                          )}
                        </span>
                      </button>
                    </div>
                  );
                })()}

                {/* 6. CITY, TRADE & WEATHER ENVIRONMENT */}
                {selectedNotificationEnv === 'city' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-xl bg-slate-950/55 border border-white/15">
                        <div className="text-[11px] text-slate-300">{t('Hava Durumu', 'Weather')}</div>
                        <div className="text-sm font-bold text-amber-200 mt-0.5">
                          {weatherConfig.icon} {weatherConfig.name}
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-snug">
                          {weatherConfig.description}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/55 border border-white/15 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] text-slate-300">
                            {t('Aktif Ticaret Anlaşmaları', 'Active Trade Pacts')}
                          </div>
                          <div className="text-base font-mono font-bold text-cyan-300 mt-0.5">
                            {activeTradeCount}
                          </div>
                        </div>
                        {onToggleWorld && unlocks.worldTrade && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedNotificationEnv(null);
                              onToggleWorld();
                            }}
                            className="mt-2 py-1.5 px-2.5 rounded-lg bg-cyan-800/75 hover:bg-cyan-700 border border-cyan-400/40 text-xs font-semibold text-white cursor-pointer"
                          >
                            {t('Dünya ve Ticareti Aç', 'Open World & Trade')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Filtered Notifications Feed for This Environment */}
                <div className="space-y-2 pt-2 border-t border-white/15">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    {t(
                      `${currentBanner.label} Bildirimleri (${envNotifications.length})`,
                      `${currentBanner.label} Notifications (${envNotifications.length})`
                    )}
                  </div>
                  {envNotifications.length === 0 ? (
                    <div className="text-xs sm:text-sm text-slate-300 py-3 px-3 rounded-xl bg-slate-950/45 border border-white/10">
                      {t(
                        `${currentBanner.label} alanında aktif bildirim yok. Yeni uyarılar oyunu bölmeden otomatik olarak burada görünür.`,
                        `No active notifications in ${currentBanner.label}. New alerts appear here automatically without interrupting play.`
                      )}
                    </div>
                  ) : (
                    envNotifications.map((note) => (
                      <div
                        key={note.id}
                        className={`rounded-xl border p-3 ${
                          note.type === 'positive'
                            ? 'border-emerald-400/40 bg-emerald-950/45'
                            : note.type === 'negative'
                              ? 'border-amber-400/45 bg-amber-950/45'
                              : 'border-white/20 bg-slate-950/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-[11px] font-bold tracking-wide text-slate-300">
                              <span
                                className={
                                  note.type === 'positive'
                                    ? 'text-emerald-300'
                                    : note.type === 'negative'
                                      ? 'text-amber-300'
                                      : 'text-sky-300'
                                }
                              >
                                {note.title}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{t(`${note.day}. Gün`, `Day ${note.day}`)}</span>
                            </div>
                            <p className="text-sm text-white leading-relaxed mt-1">
                              {note.text}
                            </p>
                          </div>

                          {onDismissNotification && (
                            <button
                              type="button"
                              onClick={() => onDismissNotification(note.id)}
                              aria-label={t('Bildirimi kapat', 'Dismiss notification')}
                              className="text-slate-300 hover:text-white px-1.5 py-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0 text-xs"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Dynamic Drawer: City Feed History */}
        {activeDrawer === 'feed' && (
          <div className="pointer-events-auto self-end w-full sm:w-96 h-60 bg-slate-950/95 text-white rounded-2xl border border-slate-600 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden animate-fade-in">
            <div className="bg-slate-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 border-b border-slate-800 flex justify-between items-center">
              <span>{t('Şehir Haberleri', 'City Feed')}</span>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="text-slate-300 hover:text-white cursor-pointer px-1.5"
              >
                ✕
              </button>
            </div>
            <div
              ref={newsRef}
              className="flex-1 overflow-y-auto p-3 space-y-2 scroll-smooth"
            >
              {newsFeed.length === 0 && (
                <div className="text-slate-400 text-sm text-center mt-10">
                  {t('Henüz haber yok.', 'No bulletins yet.')}
                </div>
              )}
              {newsFeed.map((news) => (
                <div
                  key={news.id}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border text-sm leading-relaxed ${
                    news.type === 'positive'
                      ? 'border-emerald-500/45 text-emerald-100 bg-emerald-950/40'
                      : news.type === 'negative'
                        ? 'border-rose-500/45 text-rose-100 bg-rose-950/40'
                        : 'border-sky-500/40 text-slate-100 bg-slate-900/90'
                  }`}
                >
                  {news.text}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM AREA: Collapsible Build Dock only (all notifications reside cleanly in the top bar) */}
      <div className="flex flex-col gap-2 mt-auto w-full max-w-full">

        {/* Collapsible Build Dock */}
        <div className="pointer-events-auto flex flex-col gap-1.5 items-start w-full md:w-auto">
          {showBuildTip && (
            <div className="px-3 py-2 rounded-xl bg-slate-950/80 border border-white/20 backdrop-blur-md text-xs text-slate-100 max-w-md flex items-start justify-between gap-2 shadow-lg">
              <span>{getToolTip(selectedTool)}</span>
              <button
                type="button"
                onClick={() => setShowBuildTip(false)}
                className="text-slate-300 hover:text-white cursor-pointer shrink-0 font-bold"
              >
                ✕
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowBuildTip((v) => !v)}
              title={t('İnşa ipucunu göster/gizle', 'Show/hide build tip')}
              className="px-3 py-1.5 rounded-xl bg-slate-950/92 hover:bg-slate-900 border border-slate-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 backdrop-blur-md shadow cursor-pointer"
            >
              <Hammer className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span>
                {selectedToolConfig.name}
                {selectedToolCost > 0 ? ` ($${selectedToolCost})` : ''}
              </span>
              <span className="text-slate-200 hidden sm:inline">· {selectedToolDescription}</span>
            </button>

            <button
              type="button"
              onClick={() => setBuildDockOpen((v) => !v)}
              aria-label={
                buildDockOpen
                  ? t('İnşa çubuğunu gizle', 'Hide build bar')
                  : t('İnşa çubuğunu göster', 'Show build bar')
              }
              className="px-2.5 py-1.5 rounded-xl bg-slate-950/92 hover:bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 backdrop-blur-md shadow cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{buildDockOpen ? t('Gizle', 'Hide') : t('Araçlar', 'Tools')}</span>
              {buildDockOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {buildDockOpen && (
            <div className="flex gap-1.5 md:gap-2 bg-slate-950/90 p-2 rounded-2xl border border-slate-700/70 backdrop-blur-xl shadow-2xl w-full md:w-auto overflow-x-auto no-scrollbar touch-pan-x animate-fade-in">
              <div className="flex gap-1.5 md:gap-2 min-w-max px-0.5">
                {tools.map((type) => {
                  const isFactoryLocked =
                    type === BuildingType.Industrial && !unlocks.industrial;
                  const isDefenseLocked =
                    type === BuildingType.Defense && !unlocks.defense;
                  const lockedReason = isFactoryLocked
                    ? t(
                        `Fabrika (+$40/gün), 45 Vatandaş (${stats.population}/45) veya 10. Gün (${stats.day}/10) ile açılır. Büyümek için Parkların yanına Ev kurun!`,
                        `Factory (+$40/day) unlocks at 45 Citizens (${stats.population}/45) or Day 10 (${stats.day}/10). Build Houses near Parks to grow!`
                      )
                    : isDefenseLocked
                      ? t(
                          `Garnizon (+15 Savunma) Seviye 2’de (Sivil ve Ticaret Çağı) açılır. ${levelObjectives.targetTiles} karo inşa edin ve ${levelObjectives.targetPopulation} Vatandaşa ulaşın!`,
                          `Garrison (+15 Defense) unlocks at Level 2 (Civic & Trade Age). Build ${levelObjectives.targetTiles} tiles and reach ${levelObjectives.targetPopulation} Citizens!`
                        )
                      : undefined;
                  const unlockTag = isFactoryLocked
                    ? t('45 Nüfus', '45 Pop')
                    : isDefenseLocked
                      ? t('Svy 2', 'Lvl 2')
                      : undefined;

                  return (
                    <ToolButton
                      key={type}
                      type={type}
                      isSelected={selectedTool === type}
                      onClick={() => {
                        if (lockedReason) {
                          onShowUnlockHint?.(lockedReason, isDefenseLocked ? 'war' : 'level');
                          return;
                        }
                        onSelectTool(type);
                      }}
                      money={stats.money}
                      cost={getEffectiveCost(type)}
                      lockedReason={lockedReason}
                      unlockTag={unlockTag}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UIOverlay;