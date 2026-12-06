/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import {
  AgeTechConfig,
  BuildingConfig,
  BuildingType,
  CityEventDilemma,
  ElectionCandidate,
  LandmarkConfig,
  LevelModifiers,
  LevelObjectives,
  NeighborCity,
  UnlockStatus,
  WeatherType,
} from './types';
import { getLanguage, Language } from './services/i18n';

// Map Settings
export const GRID_SIZE = 15;
export const TOTAL_MAP_TILES = GRID_SIZE * GRID_SIZE; // 225 tiles

// Game Settings
export const TICK_RATE_MS = 4500;
export const INITIAL_MONEY = 1000;
export const ELECTION_TERM_DAYS = 600;
export const INITIAL_DILEMMA_DELAY_DAYS = 200;
export const DILEMMA_MIN_INTERVAL_DAYS = 300;
export const DILEMMA_JITTER_DAYS = 120;

export const getAgeBonuses = (level: number, lang: Language = getLanguage()) => {
  const safeLevel = Math.max(1, Math.floor(level));
  const trSummary =
    safeLevel === 1
      ? 'Ahşap Karakol ve Başlangıç Kasabası'
      : safeLevel === 2
        ? 'Ticaret Limanı İskelesi, Ahşap Çitler ve Gelişmiş Evler'
        : safeLevel === 3
          ? 'İmparatorluk Taş Surları, Köşe Burçları ve Kale Garnizonları'
          : safeLevel === 4
            ? 'Lonca Saat Kuleleri, Çift Bacalı Dökümhaneler ve Mermer Kuleler'
            : 'Altın Hükümdarlık Anıt Kulesi, Neon Ufuk Hattı ve Hisar Surları';

  const enSummary =
    safeLevel === 1
      ? 'Timber Outpost & Frontier Town'
      : safeLevel === 2
        ? 'Harbor Trading Pier, Timber Palisades & Upgraded Houses'
        : safeLevel === 3
          ? 'Imperial Stone Walls, Corner Bastions & Castle Garrisons'
          : safeLevel === 4
            ? 'Guild Clocktowers, Twin-Stack Foundries & Marble Spires'
            : 'Golden Sovereign Monument Tower, Neon Skyline & Citadel Walls';

  return {
    level: safeLevel,
    incomeMultiplier: Number((1 + (safeLevel - 1) * 0.12).toFixed(2)),
    houseCapacity: 50 + (safeLevel - 1) * 15,
    fortificationDefense: (safeLevel - 1) * 10,
    visualUpgradeSummary: lang === 'tr' ? trSummary : enSummary,
  };
};

export const AGE_TECHNOLOGIES: AgeTechConfig[] = [
  {
    id: 'civic_masonry',
    name: 'Ahşap ve Taş Duvarcılığı',
    requiredLevel: 1,
    cost: 250,
    effectSummary: '-%10 İnşaat Maliyeti',
    description: 'Kasaba marangozluğunu ve taş işçiliğini standartlaştırarak tüm bina maliyetlerini düşürür.',
  },
  {
    id: 'guild_charter',
    name: 'Tüccar Loncası Beratı',
    requiredLevel: 2,
    cost: 450,
    effectSummary: '+%20 Mağaza ve Ticaret Geliri',
    description: 'Pazar ölçülerini ve liman gümrüklerini düzenleyerek perakende ve kervan kârlarını artırır.',
  },
  {
    id: 'granary_expansion',
    name: 'Tahıl Ambarı ve Hıfzıssıhha',
    requiredLevel: 2,
    cost: 400,
    effectSummary: '+2 Nüfus/gün ve +20 Nüfus/Ev',
    description: 'Daha hızlı şehir büyümesi için belediye gıda depolarını ve temiz su ağını genişletir.',
  },
  {
    id: 'iron_fortifications',
    name: 'Burç Tahkimatı',
    requiredLevel: 3,
    cost: 650,
    effectSummary: '+25 Şehir Savunması',
    description: 'Çevre taş surlarını, gözetleme kulelerini ve garnizon cephaneliklerini güçlendirir.',
  },
  {
    id: 'steam_automation',
    name: 'Lonca Dökümhaneleri',
    requiredLevel: 4,
    cost: 900,
    effectSummary: '+%25 Fabrika Geliri',
    description: 'Daha yüksek sanayi üretimi için fabrika fırınlarını ve mekanik tezgahları yükseltir.',
  },
  {
    id: 'imperial_monument',
    name: 'Hükümdarlık Şehir Anıtı',
    requiredLevel: 5,
    cost: 1400,
    effectSummary: '+%20 Şehir Geliri ve +%10 Memnuniyet',
    description: 'Şehir ufkunu görkemli bir anıtla taçlandırarak halk gururunu ve hazine gelirini yükseltir.',
  },
];

const AGE_TECHNOLOGIES_EN: AgeTechConfig[] = [
  {
    id: 'civic_masonry',
    name: 'Timber & Stone Masonry',
    requiredLevel: 1,
    cost: 250,
    effectSummary: '-10% Construction Cost',
    description: 'Standardizes town carpentry and stone masonry to lower all building costs.',
  },
  {
    id: 'guild_charter',
    name: 'Merchant Guild Charter',
    requiredLevel: 2,
    cost: 450,
    effectSummary: '+20% Shop & Trade Income',
    description: 'Establishes market weights and harbor customs to boost retail and caravan profits.',
  },
  {
    id: 'granary_expansion',
    name: 'Granary & Sanitation',
    requiredLevel: 2,
    cost: 400,
    effectSummary: '+2 Pop/day & +20 Pop/House',
    description: 'Expands civic food stores and clean water supply for faster city growth.',
  },
  {
    id: 'iron_fortifications',
    name: 'Bastion Fortifications',
    requiredLevel: 3,
    cost: 650,
    effectSummary: '+25 City Defense',
    description: 'Reinforces perimeter stone walls, watchtowers, and garrison armories.',
  },
  {
    id: 'steam_automation',
    name: 'Guild Foundries',
    requiredLevel: 4,
    cost: 900,
    effectSummary: '+25% Factory Income',
    description: 'Upgrades factory furnaces and mechanical looms for higher industrial output.',
  },
  {
    id: 'imperial_monument',
    name: 'Sovereign Civic Monument',
    requiredLevel: 5,
    cost: 1400,
    effectSummary: '+20% City Income & +10% Approval',
    description: 'Crowns the skyline with a grand civic monument, lifting citizen pride and treasury revenue.',
  },
];

export const getAgeTechnologies = (lang: Language = getLanguage()): AgeTechConfig[] =>
  lang === 'tr' ? AGE_TECHNOLOGIES : AGE_TECHNOLOGIES_EN;

// Land Expansion & Civic Landmark Charter Constants
export const LANDMARK_POPULATION_THRESHOLD = 1000;
export const NEW_LAND_MIN_LEVEL = 5;
export const NEW_LAND_MIN_POPULATION = 1000;
export const ACRES_PER_HOUSE_AREA = 10;
export const MIN_PURCHASABLE_ACRES = 10;
export const MAX_PURCHASABLE_ACRES = 100;
export const COST_PER_10_ACRES = 100000;

export const NEW_LAND_PLOT_COORDS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 15, y: 7 },
  { x: 15, y: 6 },
  { x: 15, y: 8 },
  { x: 15, y: 5 },
  { x: 15, y: 9 },
  { x: 16, y: 7 },
  { x: 16, y: 6 },
  { x: 16, y: 8 },
  { x: 16, y: 5 },
  { x: 16, y: 9 },
];

export const LANDMARK_CATALOG: LandmarkConfig[] = [
  {
    id: 'grand_conservatory',
    name: 'Büyük Cam Sera',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 2500,
    effectSummary: '+%8 Memnuniyet ve +10 Nüfus/Ev',
    description: 'Vatandaş mutluluğunu ve konut cazibesini artıran görkemli botanik kubbe.',
  },
  {
    id: 'triumphal_arch',
    name: 'Hükümdarlık Zafer Takı',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 4000,
    effectSummary: '+20 Şehir Savunması ve +%8 Ticaret',
    description: 'Şehrin refahını simgeleyen ve sınırları güçlendiren anıtsal taş kemer.',
  },
  {
    id: 'royal_observatory',
    name: 'Kraliyet Gök Gözlemevi',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 6000,
    effectSummary: '+%12 Şehir Geliri',
    description: 'Bilginleri ve yüksek değerli ticareti çeken altın kubbeli gözlem merkezi.',
  },
  {
    id: 'imperial_amphitheater',
    name: 'İmparatorluk Şehir Amfitiyatrosu',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 8500,
    effectSummary: '+%10 Memnuniyet ve +15 Nüfus/Ev',
    description: 'Metropol genelinde festivallere ve halk meclislerine ev sahipliği yapan mermer arena.',
  },
];

const LANDMARK_CATALOG_EN: LandmarkConfig[] = [
  {
    id: 'grand_conservatory',
    name: 'Grand Glass Conservatory',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 2500,
    effectSummary: '+8% Approval & +10 Pop/House',
    description: 'Lush botanical glass dome elevating citizen happiness and residential appeal.',
  },
  {
    id: 'triumphal_arch',
    name: 'Sovereign Triumphal Arch',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 4000,
    effectSummary: '+20 City Defense & +8% Trade',
    description: 'Monumental stone arch symbolizing civic prosperity and fortified borders.',
  },
  {
    id: 'royal_observatory',
    name: 'Royal Sky Observatory',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 6000,
    effectSummary: '+12% City Income',
    description: 'Gilded celestial dome attracting scholars and high-value commerce.',
  },
  {
    id: 'imperial_amphitheater',
    name: 'Imperial Civic Amphitheater',
    requiredPopulation: LANDMARK_POPULATION_THRESHOLD,
    cost: 8500,
    effectSummary: '+10% Approval & +15 Pop/House',
    description: 'Grand marble arena hosting metropolis-wide festivals and public assemblies.',
  },
];

export const getLandmarkCatalog = (lang: Language = getLanguage()): LandmarkConfig[] =>
  lang === 'tr' ? LANDMARK_CATALOG : LANDMARK_CATALOG_EN;

export const getLevelObjectives = (
  level: number,
  lang: Language = getLanguage()
): LevelObjectives => {
  const safeLevel = Math.max(1, Math.floor(level));
  if (lang === 'en') {
    if (safeLevel === 1) {
      return {
        level: 1,
        eraName: 'Settlement Age',
        purpose: 'Establish a thriving starter township with Roads, Houses, Shops, and Parks.',
        targetTiles: 35,
        targetPopulation: 80,
        instructions: [
          'Pick a building below and tap any empty green tile to place it (drag to pan, pinch to zoom).',
          'Place Shops next to Roads (+30% coins) and Parks next to Houses (+2 Pop/day & higher approval).',
          'Reach 45 Citizens to unlock Factory, then build 35 tiles & 80 Citizens to advance to the Civic & Trade Age.',
        ],
        unlockedFeatures: [
          'Roads, Houses, Shops & Parks',
          'Timber & Stone Masonry Tech',
          'Factory (unlocks at 45 Citizens)',
        ],
        nextUnlockSummary:
          'Level 2 upgrades your existing city with a Harbor Trading Pier, Timber Palisades, Garrison Defense, World Diplomacy & +12% Income.',
      };
    }
    if (safeLevel === 2) {
      return {
        level: 2,
        eraName: 'Civic & Trade Age',
        purpose: 'Upgrade your city with Trade Diplomacy, Garrison Defense, Palisades, and Guild technologies.',
        targetTiles: 65,
        targetPopulation: 220,
        instructions: [
          'Keep expanding your city—all Level 1 buildings stay intact and visually evolve with the new Age.',
          'Open Menu -> World to sign Trade Pacts with friendly islands (+daily coins & pop) and build Garrisons beside Roads (+5 Defense).',
          'Research Age Technologies in Levels and reach 65 built tiles & 220 Citizens to enter the Imperial Frontier.',
        ],
        unlockedFeatures: [
          'Harbor Trading Pier & Palisades (+10 Base Defense)',
          '65 Citizens/House & +12% Age Income',
          'Garrison Defense, World Diplomacy & Civic Council',
        ],
        nextUnlockSummary:
          'Level 3 fortifies your city with Imperial Stone Walls, Corner Bastions, Castle Garrisons & Rival Wars.',
      };
    }
    if (safeLevel === 3) {
      return {
        level: 3,
        eraName: 'Imperial Frontier',
        purpose: 'Fortify your city with Stone Walls & Corner Bastions, command raids, and grow Guild commerce.',
        targetTiles: 95,
        targetPopulation: 420,
        instructions: [
          'Your city now gains Stone Perimeter Walls and Castle-tier Garrisons; build more Garrisons to deter raids.',
          'Open Menu -> World to Mobilize Militia, Declare War, or Launch Raids for rival treasury loot.',
          'Research Bastion Fortifications and grow your city to 95 built tiles & 420 Citizens.',
        ],
        unlockedFeatures: [
          'Stone Perimeter Walls & Corner Bastions (+20 Base Defense)',
          '80 Citizens/House & +24% Age Income',
          'Imperial Wars & Rival Raids',
        ],
        nextUnlockSummary:
          'Level 4 advances your city into the Enlightenment & Guild Age with Clocktowers, Guild Foundries & +36% Age Income.',
      };
    }
    if (safeLevel === 4) {
      return {
        level: 4,
        eraName: 'Enlightenment & Guild Age',
        purpose: 'Modernize your skyline with Marble Spires, Guild Foundries, and high-density districts.',
        targetTiles: 125,
        targetPopulation: 650,
        instructions: [
          'Existing buildings gain grand civic spires and twin-stack industrial architecture without resetting your layout.',
          'Research Guild Foundries in Levels to supercharge Factory treasury output and offset daily upkeep.',
          'Reach 125 built tiles & 650 Citizens to unlock the Sovereign Metropolis Age.',
        ],
        unlockedFeatures: [
          'Enlightenment Architecture & Gilded Plaza Trim (+30 Base Defense)',
          '95 Citizens/House & +36% Age Income',
          'Guild Foundries Technology Unlocked',
        ],
        nextUnlockSummary:
          'Level 5 crowns your city with the Sovereign Monument Tower, +48% Age Income & 110 Citizens/House.',
      };
    }

    const targetTiles = Math.min(200, 125 + (safeLevel - 4) * 15);
    const targetPopulation = 650 + (safeLevel - 4) * 250;
    const electionsActive = safeLevel >= 15;
    const bonus = getAgeBonuses(safeLevel, lang);
    const bonusPct = Math.round((bonus.incomeMultiplier - 1) * 100);

    return {
      level: safeLevel,
      eraName: electionsActive ? 'Constitutional Age' : 'Sovereign Metropolis',
      purpose: electionsActive
        ? `Govern your Sovereign Metropolis with Mayoral Elections, Monument architecture, and +${bonusPct}% Age Income.`
        : `Elevate your existing city with Golden Monument upgrades, +${bonusPct}% Age Income & ${bonus.houseCapacity} Citizens/House.`,
      targetTiles,
      targetPopulation,
      instructions: [
        `Your city retains all buildings while gaining +${bonusPct}% Age Economy income and ${bonus.houseCapacity} Citizens capacity per House.`,
        electionsActive
          ? 'Open Elections from the top bar when polls open; combine Trade Pacts, Age Techs & Factories to cover upkeep.'
          : 'Research remaining Age Technologies in Levels and expand Trade, Industry & Defense synergy.',
        `Reach ${targetTiles} built tiles and ${targetPopulation.toLocaleString()} Citizens to advance to Level ${safeLevel + 1}.`,
      ],
      unlockedFeatures: electionsActive
        ? [
            `Sovereign Monument & +${bonus.fortificationDefense} Wall Defense`,
            `${bonus.houseCapacity} Pop/House & +${bonusPct}% Age Income`,
            'Land Expansion (10–100 Acres) & Civic Landmarks (1,000 Pop)',
            'Mayoral Elections & Policy Decrees',
          ]
        : [
            `Sovereign Monument & +${bonus.fortificationDefense} Wall Defense`,
            `${bonus.houseCapacity} Pop/House & +${bonusPct}% Age Income`,
            'Land Expansion (10–100 Acres) & Civic Landmarks (1,000 Pop)',
          ],
      nextUnlockSummary:
        safeLevel === 14
          ? 'Level 15 elevates your city to the Constitutional Age, unlocking Mayoral Elections & Policy Decrees.'
          : `Level ${safeLevel + 1} empowers your city with higher House capacity (${bonus.houseCapacity + 15}), +12% additional Age Income & +10 Citadel Defense${safeLevel < 14 ? ' (Elections unlock at Level 15)' : ''}.`,
    };
  }

  if (safeLevel === 1) {
    return {
      level: 1,
      eraName: 'Kuruluş Çağı',
      purpose: 'Yollar, Evler, Mağazalar ve Parklar ile gelişen bir başlangıç kasabası kurun.',
      targetTiles: 35,
      targetPopulation: 80,
      instructions: [
        'Aşağıdan bir yapı seçin ve yerleştirmek için boş bir yeşil kareye dokunun (kaydırmak için sürükleyin, yakınlaştırmak için iki parmakla kıstırın).',
        'Mağazaları Yolların yanına (+%30 altın) ve Parkları Evlerin yanına (+2 Nüfus/gün ve daha yüksek memnuniyet) yerleştirin.',
        'Fabrika kilidini açmak için 45 Vatandaşa ulaşın, ardından Ticaret ve Şehir Çağına geçmek için 35 yapı karesine ve 80 Vatandaşa ulaşın.',
      ],
      unlockedFeatures: [
        'Yollar, Evler, Mağazalar ve Parklar',
        'Ahşap ve Taş Duvarcılığı Teknolojisi',
        'Fabrika (45 Vatandaşta açılır)',
      ],
      nextUnlockSummary:
        'Seviye 2 mevcut şehrinizi Ticaret Limanı İskelesi, Ahşap Çitler, Garnizon Savunması, Dünya Diplomasisi ve +%12 Gelir ile geliştirir.',
    };
  }
  if (safeLevel === 2) {
    return {
      level: 2,
      eraName: 'Ticaret ve Şehir Çağı',
      purpose: 'Şehrinizi Ticaret Diplomasisi, Garnizon Savunması, Çit tahkimatı ve Lonca teknolojileri ile yükseltin.',
      targetTiles: 65,
      targetPopulation: 220,
      instructions: [
        'Şehrinizi geliştirmeye devam edin—Seviye 1 binalarınızın tümü korunur ve yeni Çağ ile görsel olarak gelişir.',
        'Dost adalarla Ticaret Paktları imzalamak için Menü → Dünya bölümünü açın (+günlük altın ve nüfus) ve Yolların yanına Garnizonlar kurun (+5 Savunma).',
        'Seviyeler panelinde Şehir Teknolojilerini araştırın ve İmparatorluk Sınırına ulaşmak için 65 yapı karesi ile 220 Vatandaşa ulaşın.',
      ],
      unlockedFeatures: [
        'Ticaret Limanı İskelesi ve Çit (+10 Temel Savunma)',
        'Ev Başına 65 Vatandaş ve +%12 Çağ Geliri',
        'Garnizon Savunması, Dünya Diplomasisi ve Sosyal Konsey',
      ],
      nextUnlockSummary:
        'Seviye 3 şehrinizi İmparatorluk Taş Surları, Köşe Burçları, Kale Garnizonları ve Rakip Savaşları ile güçlendirir.',
    };
  }
  if (safeLevel === 3) {
    return {
      level: 3,
      eraName: 'İmparatorluk Sınırı',
      purpose: 'Şehrinizi Taş Surlar ve Köşe Burçları ile tahkim edin, askeri akınlar yönetin ve Lonca ticaretini büyütün.',
      targetTiles: 95,
      targetPopulation: 420,
      instructions: [
        'Şehriniz artık Taş Çevre Surlarına ve Kale düzeyinde Garnizonlara sahip; baskınları caydırmak için daha fazla Garnizon inşa edin.',
        'Milis Seferber Etmek, Savaş İlan Etmek veya rakip hazine ganimeti için Akın Düzenlemek üzere Menü → Dünya bölümünü açın.',
        'Burç Tahkimatını araştırın ve şehrinizi 95 yapı karesine ve 420 Vatandaşa büyütün.',
      ],
      unlockedFeatures: [
        'Taş Çevre Surları ve Köşe Burç Kuleleri (+20 Temel Savunma)',
        'Ev Başına 80 Vatandaş ve +%24 Çağ Geliri',
        'İmparatorluk Savaşları ve Rakip Akınları',
      ],
      nextUnlockSummary:
        'Seviye 4 şehrinizi Saat Kuleleri, Lonca Dökümhaneleri ve +%36 Çağ Geliri ile Aydınlanma ve Lonca Çağına taşır.',
    };
  }
  if (safeLevel === 4) {
    return {
      level: 4,
      eraName: 'Aydınlanma ve Lonca Çağı',
      purpose: 'Ufuk hattınızı Mermer Kuleler, Lonca Dökümhaneleri ve yüksek yoğunluklu mahallelerle modernleştirin.',
      targetTiles: 125,
      targetPopulation: 650,
      instructions: [
        'Mevcut binalarınız düzeniniz sıfırlanmadan görkemli şehir kuleleri ve çift bacalı sanayi mimarisi kazanır.',
        'Sanayi hazine gelirini artırmak ve günlük bakım giderlerini dengelemek için Seviyeler bölümünde Lonca Dökümhanelerini araştırın.',
        'Hükümdarlık Metropolü Çağının kilidini açmak için 125 yapı karesine ve 650 Vatandaşa ulaşın.',
      ],
      unlockedFeatures: [
        'Aydınlanma Mimarisi ve Altın Meydan Süslemeleri (+30 Temel Savunma)',
        'Ev Başına 95 Vatandaş ve +%36 Çağ Geliri',
        'Lonca Dökümhaneleri Teknolojisi Açıldı',
      ],
      nextUnlockSummary:
        'Seviye 5 şehrinizi Hükümdarlık Anıt Kulesi, +%48 Çağ Geliri ve Ev başına 110 Vatandaş ile taçlandırır.',
    };
  }

  const targetTiles = Math.min(200, 125 + (safeLevel - 4) * 15);
  const targetPopulation = 650 + (safeLevel - 4) * 250;
  const electionsActive = safeLevel >= 15;
  const bonus = getAgeBonuses(safeLevel, lang);
  const bonusPct = Math.round((bonus.incomeMultiplier - 1) * 100);

  return {
    level: safeLevel,
    eraName: electionsActive ? 'Anayasal Çağ' : 'Hükümdarlık Metropolü',
    purpose: electionsActive
      ? `Hükümdarlık Metropolünüzü Belediye Başkanlığı Seçimleri, Anıt mimarisi ve +%${bonusPct} Çağ Geliri ile yönetin.`
      : `Mevcut şehrinizi Altın Anıt geliştirmeleri, +%${bonusPct} Çağ Geliri ve Ev başına ${bonus.houseCapacity} Vatandaş ile yüceltin.`,
    targetTiles,
    targetPopulation,
    instructions: [
      `Şehriniz tüm binalarını korur ve +%${bonusPct} Çağ Ekonomisi geliri ile Ev başına ${bonus.houseCapacity} Vatandaş kapasitesi kazanır.`,
      electionsActive
        ? 'Sandıklar açıldığında üst çubuktan Seçimleri açın; bakım giderlerini karşılamak için Ticaret Paktları, Çağ Teknolojileri ve Fabrikaları birleştirin.'
        : 'Seviyeler panelinde kalan Çağ Teknolojilerini araştırın ve Ticaret, Sanayi ve Savunma sinerjisini büyütün.',
      `Seviye ${safeLevel + 1} aşamasına geçmek için ${targetTiles} yapı karesine ve ${targetPopulation.toLocaleString()} Vatandaşa ulaşın.`,
    ],
    unlockedFeatures: electionsActive
      ? [
          `Hükümdarlık Anıtı ve +${bonus.fortificationDefense} Sur Savunması`,
          `Ev Başına ${bonus.houseCapacity} Nüfus ve +%${bonusPct} Çağ Geliri`,
          'Arazi Genişletme (10–100 Akre) ve Şehir Anıtları (1.000 Nüfus)',
          'Belediye Başkanlığı Seçimleri ve Politika Kararnameleri',
        ]
      : [
          `Hükümdarlık Anıtı ve +${bonus.fortificationDefense} Sur Savunması`,
          `Ev Başına ${bonus.houseCapacity} Nüfus ve +%${bonusPct} Çağ Geliri`,
          'Arazi Genişletme (10–100 Akre) ve Şehir Anıtları (1.000 Nüfus)',
        ],
    nextUnlockSummary:
      safeLevel === 14
        ? 'Seviye 15 şehrinizi Anayasal Çağa yükseltir ve Belediye Başkanlığı Seçimleri ile Politika Kararnamelerini açar.'
        : `Seviye ${safeLevel + 1} mevcut şehrinizi daha yüksek Ev kapasitesi (${bonus.houseCapacity + 15}), +%12 ek Çağ Geliri ve +10 Hisar Savunması ile güçlendirir${safeLevel < 14 ? ' (Seçimler Seviye 15’te açılır)' : ''}.`,
  };
};

export const getUnlockStatus = (
  level: number,
  population: number,
  day: number
): UnlockStatus => ({
  industrial: level >= 2 || population >= 45 || day >= 10,
  elections: level >= 15,
  worldTrade: level >= 2,
  defense: level >= 2,
  worldWar: level >= 3,
});

export const getUnlockedBuildingTypes = (unlocks: UnlockStatus): BuildingType[] => {
  const allowed: BuildingType[] = [
    BuildingType.Road,
    BuildingType.Residential,
    BuildingType.Commercial,
    BuildingType.Park,
  ];
  if (unlocks.industrial) allowed.push(BuildingType.Industrial);
  if (unlocks.defense) allowed.push(BuildingType.Defense);
  return allowed;
};

export const hasLockedFeatureReference = (
  text: string,
  cityLevel: number,
  unlocks: UnlockStatus
): boolean => {
  const lower = text.toLocaleLowerCase('tr-TR');
  if (
    !unlocks.industrial &&
    /(factory|factories|industrial|manufacturing|smokestack|assembly line|fabrika|fabrikalar|sanayi|endüstri|baca)/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    !unlocks.defense &&
    /(garrison|garrisons|defense|fortification|fortifications|battlement|watchtower|militia|garnizon|savunma|tahkimat|gözetleme kulesi|milis)/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    !unlocks.elections &&
    /(election|elections|council decree|ballot|vote|campaign|seçim|seçimler|oy|oylama|sandık|kampanya)/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    !unlocks.worldTrade &&
    /(trade pact|trade pacts|diplomacy|diplomatic|aurelia|ironpeak|verdant vale|obsidian spire|neighboring scouts|ticaret pakt|diplomasi|komşu)/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    !unlocks.worldWar &&
    /(rival raid|rival raids|raids|raid|declare war|at war|enemy scout|akın|baskın|savaş ilan|düşman)/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    cityLevel < 2 &&
    /(rocky obstacle|rocky terrain|kayalık engel|kayalık arazi)/i.test(lower)
  ) {
    return true;
  }
  return false;
};

export const BUILDINGS: Record<BuildingType, BuildingConfig> = {
  [BuildingType.None]: {
    type: BuildingType.None,
    cost: 0,
    name: 'Yıkım',
    description: 'Kareyi veya kayayı temizle',
    color: '#ef4444',
    popGen: 0,
    incomeGen: 0,
  },
  [BuildingType.Road]: {
    type: BuildingType.Road,
    cost: 10,
    name: 'Yol',
    description: 'Binaları birbirine bağlar.',
    color: '#374151',
    popGen: 0,
    incomeGen: 0,
  },
  [BuildingType.Residential]: {
    type: BuildingType.Residential,
    cost: 100,
    name: 'Ev',
    description: '+5 Nüfus/gün',
    color: '#f87171',
    popGen: 5,
    incomeGen: 0,
  },
  [BuildingType.Commercial]: {
    type: BuildingType.Commercial,
    cost: 200,
    name: 'Mağaza',
    description: '+$15/gün',
    color: '#60a5fa',
    popGen: 0,
    incomeGen: 15,
  },
  [BuildingType.Industrial]: {
    type: BuildingType.Industrial,
    cost: 400,
    name: 'Fabrika',
    description: '+$40/gün, +3 Sav',
    color: '#facc15',
    popGen: 0,
    incomeGen: 40,
    defenseGen: 3,
  },
  [BuildingType.Park]: {
    type: BuildingType.Park,
    cost: 50,
    name: 'Park',
    description: '+1 Nüfus/gün, memnuniyet artırır',
    color: '#4ade80',
    popGen: 1,
    incomeGen: 0,
  },
  [BuildingType.Defense]: {
    type: BuildingType.Defense,
    cost: 350,
    name: 'Garnizon',
    description: 'Savaşlar için +15 Savunma',
    color: '#818cf8',
    popGen: 0,
    incomeGen: 0,
    defenseGen: 15,
  },
};

const BUILDINGS_EN: Record<BuildingType, BuildingConfig> = {
  [BuildingType.None]: { ...BUILDINGS[BuildingType.None], name: 'Bulldoze', description: 'Clear tile or rock' },
  [BuildingType.Road]: { ...BUILDINGS[BuildingType.Road], name: 'Road', description: 'Connects buildings.' },
  [BuildingType.Residential]: { ...BUILDINGS[BuildingType.Residential], name: 'House', description: '+5 Pop/day' },
  [BuildingType.Commercial]: { ...BUILDINGS[BuildingType.Commercial], name: 'Shop', description: '+$15/day' },
  [BuildingType.Industrial]: { ...BUILDINGS[BuildingType.Industrial], name: 'Factory', description: '+$40/day, +3 Def' },
  [BuildingType.Park]: { ...BUILDINGS[BuildingType.Park], name: 'Park', description: '+1 Pop/day, boosts mood' },
  [BuildingType.Defense]: { ...BUILDINGS[BuildingType.Defense], name: 'Garrison', description: '+15 Defense for Wars' },
};

export const getBuildings = (lang: Language = getLanguage()): Record<BuildingType, BuildingConfig> =>
  lang === 'tr' ? BUILDINGS : BUILDINGS_EN;

export interface WeatherConfig {
  type: WeatherType;
  name: string;
  description: string;
  incomeMultiplier: number;
  color: string;
  icon: string;
  buildingModifiers: Partial<Record<BuildingType, number>>;
}

export const WEATHERS: Record<WeatherType, WeatherConfig> = {
  [WeatherType.Sunny]: {
    type: WeatherType.Sunny,
    name: 'Açık ve Güneşli',
    description: 'Kusursuz gökyüzü adası havası! Ticari gelirler arttı.',
    incomeMultiplier: 1.0,
    color: 'bg-amber-500 border-amber-400 text-amber-950 shadow-amber-500/20',
    icon: '☀️',
    buildingModifiers: {
      [BuildingType.Commercial]: 1.15,
    },
  },
  [WeatherType.Rainy]: {
    type: WeatherType.Rainy,
    name: 'Hafif Sağanak',
    description: 'Yağmur adayı besler. Parklar daha hızlı büyür ancak mağaza satışları düşer.',
    incomeMultiplier: 0.95,
    color: 'bg-blue-600 border-blue-500 text-blue-50 shadow-blue-500/20',
    icon: '🌧️',
    buildingModifiers: {
      [BuildingType.Commercial]: 0.80,
      [BuildingType.Industrial]: 1.05,
      [BuildingType.Park]: 2.0,
    },
  },
  [WeatherType.Snowy]: {
    type: WeatherType.Snowy,
    name: 'Kış Kar Yağışı',
    description: 'Kar haritayı kapladı! Isınma giderleri ve soğuk hava geliri düşürür.',
    incomeMultiplier: 0.85,
    color: 'bg-cyan-100 border-cyan-300 text-cyan-900 shadow-cyan-300/25',
    icon: '❄️',
    buildingModifiers: {
      [BuildingType.Residential]: 0.90,
      [BuildingType.Commercial]: 0.80,
      [BuildingType.Industrial]: 0.85,
    },
  },
  [WeatherType.Stormy]: {
    type: WeatherType.Stormy,
    name: 'Şiddetli Fırtına',
    description: 'Şiddetli şimşekler ve rüzgarlar faaliyetleri aksatarak geliri düşürür.',
    incomeMultiplier: 0.75,
    color: 'bg-indigo-900 border-indigo-700 text-indigo-200 animate-pulse shadow-indigo-900/40',
    icon: '⛈️',
    buildingModifiers: {
      [BuildingType.Commercial]: 0.60,
      [BuildingType.Industrial]: 0.80,
    },
  },
};

const WEATHERS_EN: Record<WeatherType, WeatherConfig> = {
  [WeatherType.Sunny]: {
    ...WEATHERS[WeatherType.Sunny],
    name: 'Clear & Sunny',
    description: 'Perfect sky-island weather! Commercial revenue is boosted.',
  },
  [WeatherType.Rainy]: {
    ...WEATHERS[WeatherType.Rainy],
    name: 'Light Showers',
    description: 'Rain nourishes the island. Parks thrive faster, though shop sales dip.',
  },
  [WeatherType.Snowy]: {
    ...WEATHERS[WeatherType.Snowy],
    name: 'Winter Snowfall',
    description: 'Snow blankets the skyline! Heating costs and cold weather dampen income.',
  },
  [WeatherType.Stormy]: {
    ...WEATHERS[WeatherType.Stormy],
    name: 'Severe Storm',
    description: 'Heavy lightning and gales disrupt operations and reduce revenue.',
  },
};

export const getWeathers = (lang: Language = getLanguage()): Record<WeatherType, WeatherConfig> =>
  lang === 'tr' ? WEATHERS : WEATHERS_EN;

export const getLevelModifiers = (level: number): LevelModifiers => {
  const safeLevel = Math.max(1, Math.floor(level));
  return {
    level: safeLevel,
    costMultiplier: Number((1 + (safeLevel - 1) * 0.2).toFixed(2)),
    upkeepPerBuilding: (safeLevel - 1) * 2,
    obstacleCount: Math.min(24, (safeLevel - 1) * 4),
    adverseWeatherWeight: Math.min(0.75, 0.25 + (safeLevel - 1) * 0.1),
    neighborPowerScale: Number((1 + (safeLevel - 1) * 0.35).toFixed(2)),
    clearRockCost: 40 * safeLevel,
  };
};

export const getScaledBuildingCost = (type: BuildingType, level: number): number => {
  const base = BUILDINGS[type].cost;
  if (base === 0) return 0;
  return Math.round(base * getLevelModifiers(level).costMultiplier);
};

export const ELECTION_CANDIDATES: ElectionCandidate[] = [
  {
    id: 'green',
    name: 'Elena Vance',
    party: 'Yeşil Şehir Koalisyonu',
    platform: 'Şehir parklarını, temiz havayı ve konut mutluluğunu büyütür.',
    bonusSummary: '+%50 Park büyümesi · -%25 Park maliyeti · +6 Memnuniyet',
  },
  {
    id: 'commerce',
    name: 'Marcus Sterling',
    party: 'Serbest Piyasa Loncası',
    platform: 'Perakende koridorlarını serbestleştirir ve şehirler arası ticareti artırır.',
    bonusSummary: '+%30 Mağaza geliri · +%35 Ticaret paktı kazancı',
  },
  {
    id: 'industry',
    name: 'General Kira Sato',
    party: 'Demir İşleri ve Savunma',
    platform: 'Ağır sanayi üretimine ve ada tahkimatlarına öncelik verir.',
    bonusSummary: '+%30 Fabrika geliri · +%40 Garnizon savunması',
  },
];

const ELECTION_CANDIDATES_EN: ElectionCandidate[] = [
  {
    id: 'green',
    name: 'Elena Vance',
    party: 'Green Civic Coalition',
    platform: 'Expands urban parks, clean air, and residential happiness.',
    bonusSummary: '+50% Park growth · -25% Park cost · +6 Approval',
  },
  {
    id: 'commerce',
    name: 'Marcus Sterling',
    party: 'Free Market Guild',
    platform: 'Deregulates retail corridors and boosts inter-city trade.',
    bonusSummary: '+30% Shop income · +35% Trade pact earnings',
  },
  {
    id: 'industry',
    name: 'General Kira Sato',
    party: 'Ironworks & Defense',
    platform: 'Prioritizes heavy manufacturing output and island fortifications.',
    bonusSummary: '+30% Factory income · +40% Garrison defense',
  },
];

export const getElectionCandidates = (lang: Language = getLanguage()): ElectionCandidate[] =>
  lang === 'tr' ? ELECTION_CANDIDATES : ELECTION_CANDIDATES_EN;

export const createInitialNeighbors = (
  level: number,
  lang: Language = getLanguage()
): NeighborCity[] => {
  const scale = getLevelModifiers(level).neighborPowerScale;
  if (lang === 'en') {
    return [
      {
        id: 'aurelia',
        name: 'Port Aurelia',
        leader: 'Consul Helena Vane',
        specialty: 'Commerce',
        description: 'Wealthy maritime port city eager to import manufactured goods and luxury crafts.',
        relation: 65,
        militaryPower: Math.round(28 * scale),
        treasury: Math.round(1400 * scale),
        tradeActive: false,
        tradeDailyCoins: Math.round(35 * scale),
        tradeDailyPop: 1,
        atWar: false,
        raidCooldown: 0,
      },
      {
        id: 'ironpeak',
        name: 'Ironpeak Citadel',
        leader: 'Warlord Draven Holt',
        specialty: 'Military',
        description: 'Fortified highland stronghold that respects strength and raids undefended neighbors.',
        relation: 32,
        militaryPower: Math.round(52 * scale),
        treasury: Math.round(1800 * scale),
        tradeActive: false,
        tradeDailyCoins: Math.round(25 * scale),
        tradeDailyPop: 0,
        atWar: false,
        raidCooldown: 6,
      },
      {
        id: 'verdant',
        name: 'Verdant Vale',
        leader: 'Elder Rowan Mire',
        specialty: 'Agriculture',
        description: 'Peaceful agrarian valley exporting fresh food to growing islands.',
        relation: 74,
        militaryPower: Math.round(22 * scale),
        treasury: Math.round(950 * scale),
        tradeActive: false,
        tradeDailyCoins: Math.round(18 * scale),
        tradeDailyPop: 3,
        atWar: false,
        raidCooldown: 0,
      },
      {
        id: 'obsidian',
        name: 'Obsidian Spire',
        leader: 'Director Cassian Nyx',
        specialty: 'Industry',
        description: 'High-output refinery district offering lucrative yet volatile alliances.',
        relation: 46,
        militaryPower: Math.round(42 * scale),
        treasury: Math.round(2200 * scale),
        tradeActive: false,
        tradeDailyCoins: Math.round(48 * scale),
        tradeDailyPop: 0,
        atWar: false,
        raidCooldown: 8,
      },
    ];
  }

  return [
    {
      id: 'aurelia',
      name: 'Aurelia Limanı',
      leader: 'Konsül Helena Vane',
      specialty: 'Ticaret',
      description: 'Sanayi ürünleri ve lüks zanaatlar ithal etmeye istekli zengin liman devleti.',
      relation: 65,
      militaryPower: Math.round(28 * scale),
      treasury: Math.round(1400 * scale),
      tradeActive: false,
      tradeDailyCoins: Math.round(35 * scale),
      tradeDailyPop: 1,
      atWar: false,
      raidCooldown: 0,
    },
    {
      id: 'ironpeak',
      name: 'Demirtepe Kalesi',
      leader: 'Savaş Lordu Draven Holt',
      specialty: 'Askerî',
      description: 'Güce saygı duyan ve savunmasız komşulara akınlar düzenleyen müstahkem dağ şehri.',
      relation: 32,
      militaryPower: Math.round(52 * scale),
      treasury: Math.round(1800 * scale),
      tradeActive: false,
      tradeDailyCoins: Math.round(25 * scale),
      tradeDailyPop: 0,
      atWar: false,
      raidCooldown: 6,
    },
    {
      id: 'verdant',
      name: 'Yeşil Vadi',
      leader: 'Bilge Rowan Mire',
      specialty: 'Tarım',
      description: 'Büyüyen adalara taze gıda ihraç eden barışçıl tarım vadisi.',
      relation: 74,
      militaryPower: Math.round(22 * scale),
      treasury: Math.round(950 * scale),
      tradeActive: false,
      tradeDailyCoins: Math.round(18 * scale),
      tradeDailyPop: 3,
      atWar: false,
      raidCooldown: 0,
    },
    {
      id: 'obsidian',
      name: 'Obsidiyen Kule',
      leader: 'Direktör Cassian Nyx',
      specialty: 'Sanayi',
      description: 'Kazançlı ancak değişken ittifaklar sunan yüksek üretimli rafineri bölgesi.',
      relation: 46,
      militaryPower: Math.round(42 * scale),
      treasury: Math.round(2200 * scale),
      tradeActive: false,
      tradeDailyCoins: Math.round(48 * scale),
      tradeDailyPop: 0,
      atWar: false,
      raidCooldown: 8,
    },
  ];
};

export const localizeNeighborDisplay = (
  city: NeighborCity,
  lang: Language = getLanguage()
): NeighborCity => {
  const templates = createInitialNeighbors(1, lang);
  const match = templates.find((t) => t.id === city.id);
  if (!match) return city;
  return {
    ...city,
    name: match.name,
    leader: match.leader,
    specialty: match.specialty,
    description: match.description,
  };
};

export const CITY_DILEMMAS: CityEventDilemma[] = [
  {
    id: 'road_maintenance',
    title: 'Ana Cadde Altyapı Yenilemesi',
    description:
      'Yoğun yolcu ve ticari yük trafiği merkez bulvarı aşındırarak bölge genelindeki teslimatları yavaşlattı.',
    choices: [
      {
        label: 'Tam Asfalt Yenilemesini Finanse Et',
        effectHint: '-$180 · +%8 Memnuniyet',
        coinsDelta: -180,
        approvalDelta: 8,
        outcomeText: 'Merkez caddeler planlanandan önce yenilendi. Halk daha akıcı ulaşımdan memnun kaldı.',
      },
      {
        label: 'Trafik Yoğunluk Geçiş Ücreti Getir',
        effectHint: '+$220 · -%5 Memnuniyet',
        coinsDelta: 220,
        approvalDelta: -5,
        outcomeText: 'Geçiş ücretlerinden $220 toplandı ancak vatandaşlar daha hızlı bakım talep etti.',
      },
      {
        label: 'Güvenlik Kontrol Noktaları Kur',
        effectHint: '+4 Savunma · -8 İlişki',
        defenseDelta: 4,
        relationDelta: -8,
        outcomeText: 'Dış çevre devriyeleri artırıldı, ancak komşu elçiler gecikmelere itiraz etti.',
      },
    ],
  },
  {
    id: 'tax_audit',
    title: 'Belediye Gelir ve Denetim İncelemesi',
    description:
      'Hazine Dairesi, ada genelinde artan ticari faaliyetlere paralel olarak güncellenmiş bir bölge vergi incelemesi öneriyor.',
    choices: [
      {
        label: 'Küçük İşletme Vergi İndirimini Onayla',
        effectHint: '-$120 · +%7 Memnuniyet',
        coinsDelta: -120,
        approvalDelta: 7,
        outcomeText: 'Hedefli vergi indirimi esnaf güvenini ve vatandaş memnuniyetini yükseltti.',
      },
      {
        label: 'Kapsamlı Vergi Denetimi Uygula',
        effectHint: '+$280 · -%4 Memnuniyet',
        coinsDelta: 280,
        approvalDelta: -4,
        outcomeText: 'Hazine gecikmiş belediye tahakkuklarından $280 tahsil etti.',
      },
    ],
  },
  {
    id: 'port_congestion',
    title: 'Merkez Yük Koridoru Darboğazı',
    description:
      'Gelen ikmal vagonları merkez kavşakta birikerek mahalle mağazalarına yapılan teslimatları geciktirdi.',
    choices: [
      {
        label: 'Belediye Lojistik Ekibi Sevk Et',
        effectHint: '-$160 · +%6 Memnuniyet',
        coinsDelta: -160,
        approvalDelta: 6,
        outcomeText: 'Yük kuyrukları verimli şekilde açıldı ve perakende teslimatları zamanında başladı.',
      },
      {
        label: 'Açık Hava Liman Pazar Günü Düzenle',
        effectHint: '+$240 · +5 Vatandaş',
        coinsDelta: 240,
        popDelta: 5,
        outcomeText: 'Bölgesel tüccarlar pazar panayırında buluştu ve şehre yeni yerleşimciler getirdi.',
      },
    ],
  },
  {
    id: 'water_reservoir',
    title: 'Park Su Haznesi Arıtma İncelemesi',
    description:
      'Rutin belediye denetiminde ana park su havzasının yakınında yüksek mineral birikimi tespit edildi.',
    choices: [
      {
        label: 'Arıtma Havzasını Yükselt',
        effectHint: '-$150 · +%9 Memnuniyet',
        coinsDelta: -150,
        approvalDelta: 9,
        outcomeText: 'Tüm konut mahallelerinde su kalite standartları yeniden sağlandı.',
      },
      {
        label: 'Fazla Su Haklarını Kirala',
        effectHint: '+$340 · -%7 Memnuniyet',
        coinsDelta: 340,
        approvalDelta: -7,
        outcomeText: 'Ticari su kiralamaları rezervlere $340 ekledi ancak halk daha sıkı koruma istedi.',
      },
    ],
  },
  {
    id: 'civic_labor',
    title: 'Bayındırlık Vardiya Anlaşması',
    description:
      'Şehir bakım ve kamu güvenliği ekipleri, yenilenmiş ekipman ve gece vardiyası düzeni için teklif sundu.',
    choices: [
      {
        label: 'Bayındırlık Sözleşmesini İmzala',
        effectHint: '-$110 · +%8 Memnuniyet',
        coinsDelta: -110,
        approvalDelta: 8,
        outcomeText: 'Şehir bakım ekipleri güçlü halk desteğiyle güncel standartlara geçti.',
      },
      {
        label: 'Gece Devriyesi Hazırlığını Genişlet',
        effectHint: '-$170 · +8 Savunma',
        coinsDelta: -170,
        defenseDelta: 8,
        outcomeText: 'Gece güvenlik devriyeleri şehir çevresini güçlendirdi.',
      },
    ],
  },
  {
    id: 'border_posture',
    title: 'Demirtepe Sınır Sinyali',
    description:
      'Demirtepe Kalesi ticaret yollarınızın yakınında sınır tatbikatları yaptı ve resmi bir diplomatik yanıt talep etti.',
    choices: [
      {
        label: 'Diplomatik Elçi ve Yardım Gönder',
        effectHint: '-$140 · +10 İlişki',
        coinsDelta: -140,
        relationDelta: 10,
        outcomeText: 'Diplomatik girişim sınır ticaret hatlarını istikrara kavuşturdu ve gerilimi azalttı.',
      },
      {
        label: 'Garnizon Hazırlık Tatbikatı Yap',
        effectHint: '+7 Savunma · -6 İlişki',
        defenseDelta: 7,
        relationDelta: -6,
        outcomeText: 'Yüksek hazırlık tatbikatlarıyla şehir savunması keskinleşti.',
      },
    ],
  },
];

const CITY_DILEMMAS_EN: CityEventDilemma[] = [
  {
    id: 'road_maintenance',
    title: 'Main Avenue Infrastructure Resurfacing',
    description:
      'Heavy commuter and freight traffic has worn down the central avenue, slowing deliveries across districts.',
    choices: [
      {
        label: 'Fund Full Asphalt Resurfacing',
        effectHint: '-$180 · +8% Approval',
        coinsDelta: -180,
        approvalDelta: 8,
        outcomeText: 'Central avenues were repaved ahead of schedule. Citizens appreciated smoother travel.',
      },
      {
        label: 'Introduce Congestion Toll',
        effectHint: '+$220 · -5% Approval',
        coinsDelta: 220,
        approvalDelta: -5,
        outcomeText: 'Tolls collected $220, though residents demanded faster maintenance.',
      },
      {
        label: 'Deploy Security Checkpoints',
        effectHint: '+4 Defense · -8 Relation',
        defenseDelta: 4,
        relationDelta: -8,
        outcomeText: 'Perimeter patrols increased, though neighboring envoys objected to delays.',
      },
    ],
  },
  {
    id: 'tax_audit',
    title: 'Municipal Revenue & Audit Review',
    description:
      'The Treasury Office proposes an updated district tax review reflecting growing commercial activity across the island.',
    choices: [
      {
        label: 'Approve Small-Business Tax Credit',
        effectHint: '-$120 · +7% Approval',
        coinsDelta: -120,
        approvalDelta: 7,
        outcomeText: 'Targeted tax relief boosted merchant confidence and citizen approval.',
      },
      {
        label: 'Enforce Comprehensive Tax Audit',
        effectHint: '+$280 · -4% Approval',
        coinsDelta: 280,
        approvalDelta: -4,
        outcomeText: 'The treasury recovered $280 in overdue municipal assessments.',
      },
    ],
  },
  {
    id: 'port_congestion',
    title: 'Central Freight Corridor Bottleneck',
    description:
      'Incoming supply wagons have backed up at the central intersection, delaying stock deliveries to neighborhood shops.',
    choices: [
      {
        label: 'Dispatch Municipal Logistics Crew',
        effectHint: '-$160 · +6% Approval',
        coinsDelta: -160,
        approvalDelta: 6,
        outcomeText: 'Freight queues cleared efficiently and retail deliveries resumed on time.',
      },
      {
        label: 'Host Open-Air Harbor Market Day',
        effectHint: '+$240 · +5 Citizens',
        coinsDelta: 240,
        popDelta: 5,
        outcomeText: 'Regional traders gathered at the fair and brought new settlers to the city.',
      },
    ],
  },
  {
    id: 'water_reservoir',
    title: 'Park Reservoir Filtration Review',
    description:
      'Routine civic inspection detected elevated mineral buildup near the main park water basin.',
    choices: [
      {
        label: 'Upgrade Filtration Basin',
        effectHint: '-$150 · +9% Approval',
        coinsDelta: -150,
        approvalDelta: 9,
        outcomeText: 'Water quality standards were restored across every residential neighborhood.',
      },
      {
        label: 'Lease Surplus Water Rights',
        effectHint: '+$340 · -7% Approval',
        coinsDelta: 340,
        approvalDelta: -7,
        outcomeText: 'Commercial water leases added $340 to reserves, though citizens urged stricter conservation.',
      },
    ],
  },
  {
    id: 'civic_labor',
    title: 'Public Works Shift Accord',
    description:
      'City maintenance and public safety crews requested updated equipment and overnight shift scheduling.',
    choices: [
      {
        label: 'Sign Public Works Accord',
        effectHint: '-$110 · +8% Approval',
        coinsDelta: -110,
        approvalDelta: 8,
        outcomeText: 'City maintenance teams adopted updated standards with strong public support.',
      },
      {
        label: 'Expand Night Watch Readiness',
        effectHint: '-$170 · +8 Defense',
        coinsDelta: -170,
        defenseDelta: 8,
        outcomeText: 'Night security patrols reinforced the city perimeter.',
      },
    ],
  },
  {
    id: 'border_posture',
    title: 'Ironpeak Border Signal',
    description:
      'Ironpeak Citadel conducted border drills near your trade routes and requested a formal diplomatic response.',
    choices: [
      {
        label: 'Send Diplomatic Envoy & Aid',
        effectHint: '-$140 · +10 Relation',
        coinsDelta: -140,
        relationDelta: 10,
        outcomeText: 'Diplomatic outreach stabilized border trade lanes and eased tensions.',
      },
      {
        label: 'Conduct Garrison Readiness Drill',
        effectHint: '+7 Defense · -6 Relation',
        defenseDelta: 7,
        relationDelta: -6,
        outcomeText: 'City defenses sharpened through high-readiness drills.',
      },
    ],
  },
];

export const getCityDilemmas = (lang: Language = getLanguage()): CityEventDilemma[] =>
  lang === 'tr' ? CITY_DILEMMAS : CITY_DILEMMAS_EN;