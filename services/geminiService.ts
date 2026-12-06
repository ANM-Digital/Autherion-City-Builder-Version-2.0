/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { AIGoal, BuildingType, CityStats, Grid, NewsItem, UnlockStatus } from "../types";
import {
  getLevelObjectives,
  getUnlockStatus,
  getUnlockedBuildingTypes,
  hasLockedFeatureReference,
} from "../constants";
import { getLanguage, Language } from "./i18n";

const isGoalCompatibleWithUnlocks = (
  goal: AIGoal,
  cityLevel: number,
  unlocks: UnlockStatus
): boolean => {
  if (!goal || typeof goal.description !== "string") return false;
  if (goal.targetType === "building_count") {
    if (!goal.buildingType || goal.buildingType === BuildingType.None) return false;
    if (goal.buildingType === BuildingType.Industrial && !unlocks.industrial) return false;
    if (goal.buildingType === BuildingType.Defense && !unlocks.defense) return false;
  }
  if (hasLockedFeatureReference(goal.description, cityLevel, unlocks)) {
    return false;
  }
  return true;
};

let lastGeminiError: string | null = null;
let geminiAuthBlockedUntil = 0;

export const getLastGeminiError = (): string | null => lastGeminiError;

export const resetGeminiErrorCooldown = (): void => {
  geminiAuthBlockedUntil = 0;
  lastGeminiError = null;
};

// --- Goal Generation ---

export const generateCityGoal = async (
  stats: CityStats,
  grid: Grid,
  cityLevel: number = 1,
  unlocks?: UnlockStatus,
  lang: Language = getLanguage()
): Promise<AIGoal | null> => {
  const effectiveUnlocks = unlocks ?? getUnlockStatus(cityLevel, stats.population, stats.day);
  const unlockedBuildings = getUnlockedBuildingTypes(effectiveUnlocks);

  if (Date.now() < geminiAuthBlockedUntil) {
    return generateLocalFallbackGoal(stats, grid, cityLevel, effectiveUnlocks, lang);
  }

  try {
    const response = await fetch("/api/gemini/goal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stats,
        grid,
        cityLevel,
        unlockedBuildings,
        unlocks: effectiveUnlocks,
        language: lang,
      }),
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
      };
      const message =
        errorData.error ||
        (lang === "tr"
          ? `İstek ${response.status} durum koduyla başarısız oldu`
          : `Request failed with status ${response.status}`);
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 503 ||
        errorData.code === "GEMINI_API_KEY_INVALID" ||
        errorData.code === "GEMINI_API_KEY_MISSING"
      ) {
        lastGeminiError = message;
        geminiAuthBlockedUntil = Date.now() + 5 * 60 * 1000;
      } else {
        lastGeminiError = message;
      }
      throw new Error(message);
    }

    const goalData = (await response.json()) as AIGoal;
    lastGeminiError = null;
    geminiAuthBlockedUntil = 0;
    const candidate: AIGoal = { ...goalData, completed: false };
    if (isGoalCompatibleWithUnlocks(candidate, cityLevel, effectiveUnlocks)) {
      return candidate;
    }
  } catch (error) {
    console.warn("Gemini API unavailable for goal generation, using local city goal:", error);
  }
  return generateLocalFallbackGoal(stats, grid, cityLevel, effectiveUnlocks, lang);
};

// --- Local Goal Fallback Generator ---
const generateLocalFallbackGoal = (
  stats: CityStats,
  grid: Grid,
  cityLevel: number = 1,
  unlocks?: UnlockStatus,
  lang: Language = getLanguage()
): AIGoal => {
  const effectiveUnlocks = unlocks ?? getUnlockStatus(cityLevel, stats.population, stats.day);
  const objectives = getLevelObjectives(cityLevel, lang);

  const counts: Record<string, number> = {};
  grid.flat().forEach((tile) => {
    counts[tile.buildingType] = (counts[tile.buildingType] || 0) + 1;
  });

  const residentialCount = counts[BuildingType.Residential] || 0;
  const commercialCount = counts[BuildingType.Commercial] || 0;
  const industrialCount = counts[BuildingType.Industrial] || 0;
  const parkCount = counts[BuildingType.Park] || 0;
  const roadCount = counts[BuildingType.Road] || 0;
  const defenseCount = counts[BuildingType.Defense] || 0;

  const candidateGoals: Omit<AIGoal, "completed">[] = [];
  const isTr = lang === "tr";

  if (stats.weather === "Stormy") {
    candidateGoals.push({
      description: isTr
        ? "Fırtına rüzgarları yaklaşıyor! Acil durum rotaları oluşturmak için 2 yeni Yol daha döşeyin."
        : "Storm gales approaching! Lay 2 more Roads to keep emergency routes clear.",
      targetType: "building_count",
      targetValue: roadCount + 2,
      buildingType: BuildingType.Road,
      reward: 300,
    });
    if (effectiveUnlocks.industrial) {
      candidateGoals.push({
        description: isTr
          ? "Fırtına uyarısı! Yedek şehir üretimini güçlendirmek için 1 Fabrika inşa edin."
          : "Storm alert! Build 1 Factory to reinforce backup city production.",
        targetType: "building_count",
        targetValue: industrialCount + 1,
        buildingType: BuildingType.Industrial,
        reward: 450,
      });
    } else if (effectiveUnlocks.defense) {
      candidateGoals.push({
        description: isTr
          ? "Şiddetli rüzgar! Gözetleme kulelerini sağlamlaştırmak için 1 Garnizon inşa edin."
          : "High winds! Construct 1 Garrison to fortify perimeter watchtowers.",
        targetType: "building_count",
        targetValue: defenseCount + 1,
        buildingType: BuildingType.Defense,
        reward: 420,
      });
    } else {
      candidateGoals.push({
        description: isTr
          ? "Şiddetli yağış kapıda! Yağmur suyunu emmek ve halkı rahatlatmak için 1 Park yerleştirin."
          : "Heavy rain ahead! Place 1 Park to absorb runoff and steady citizen morale.",
        targetType: "building_count",
        targetValue: parkCount + 1,
        buildingType: BuildingType.Park,
        reward: 250,
      });
    }
  } else if (stats.weather === "Rainy") {
    candidateGoals.push({
      description: isTr
        ? "Sürekli yağış aileleri içeride tutuyor. İstikrarlı satış için Yol yanına 1 Mağaza inşa edin."
        : "Steady rain keeps families indoors. Build 1 Shop beside a Road for steady sales.",
      targetType: "building_count",
      targetValue: commercialCount + 1,
      buildingType: BuildingType.Commercial,
      reward: 350,
    });
    candidateGoals.push({
      description: isTr
        ? "Yağmur yeşilliği besliyor! Nüfus artışını hızlandırmak için Evlerin yanına 1 Park yerleştirin."
        : "Rain nourishes greenery! Place 1 Park next to Houses to speed population growth.",
      targetType: "building_count",
      targetValue: parkCount + 1,
      buildingType: BuildingType.Park,
      reward: 250,
    });
  } else if (stats.weather === "Snowy") {
    candidateGoals.push({
      description: isTr
        ? "Adayı kar kapladı. Kış yürüyüşleri ve mahalle moralini artırmak için 1 Park yerleştirin!"
        : "Snow blankets the island. Place 1 Park to boost winter walks and neighborhood morale!",
      targetType: "building_count",
      targetValue: parkCount + 1,
      buildingType: BuildingType.Park,
      reward: 320,
    });
  }

  const nextPopTarget = Math.max(
    stats.population + 15,
    Math.min(
      objectives.targetPopulation,
      stats.population + Math.max(20, Math.round((objectives.targetPopulation - stats.population) * 0.5))
    )
  );
  candidateGoals.push({
    description: isTr
      ? `Kasaba genişliyor! Ada nüfusunuzu ${nextPopTarget.toLocaleString()} vatandaşa çıkarın.`
      : `The township is expanding! Grow your island population to ${nextPopTarget.toLocaleString()} citizens.`,
    targetType: "population",
    targetValue: nextPopTarget,
    reward: 350 + cityLevel * 100,
  });
  candidateGoals.push({
    description: isTr
      ? "Yeni vatandaşların yerleşebilmesi için bir Park yakınına 1 yeni Ev inşa edin."
      : "Build 1 new House near a Park so incoming citizens can settle.",
    targetType: "building_count",
    targetValue: residentialCount + 1,
    buildingType: BuildingType.Residential,
    reward: 280,
  });

  if (commercialCount <= Math.ceil(residentialCount / 2)) {
    candidateGoals.push({
      description: isTr
        ? "Yerel talep artıyor. Günlük +%30 ek gelir için Yol yanına 1 Mağaza ekleyin."
        : "Local demand is rising. Add 1 Shop beside a Road for +30% daily income.",
      targetType: "building_count",
      targetValue: commercialCount + 1,
      buildingType: BuildingType.Commercial,
      reward: 350,
    });
  }

  if (effectiveUnlocks.industrial && industrialCount < Math.max(1, Math.floor(residentialCount / 3))) {
    candidateGoals.push({
      description: isTr
        ? "Ağır üretimi büyütün! Günlük hazine gelirini artırmak için Evlerden uzağa 1 Fabrika kurun."
        : "Expand heavy industry! Build 1 Factory away from Houses to boost daily treasury income.",
      targetType: "building_count",
      targetValue: industrialCount + 1,
      buildingType: BuildingType.Industrial,
      reward: 500,
    });
  }

  if (effectiveUnlocks.defense && defenseCount === 0) {
    candidateGoals.push({
      description: isTr
        ? "Adayı güçlendirin! Şehir Savunmasını artırmak için Yol yanına 1 Garnizon kurun."
        : "Fortify the island! Build 1 Garrison beside a Road to raise City Defense.",
      targetType: "building_count",
      targetValue: 1,
      buildingType: BuildingType.Defense,
      reward: 480,
    });
  }

  const moneyGain = Math.max(400, Math.min(2500, cityLevel * 600));
  candidateGoals.push({
    description: isTr
      ? `Hazine desteği: Gelecek inşaatlar için şehir fonlarını $${(stats.money + moneyGain).toLocaleString()} seviyesine çıkarın.`
      : `Treasury reserve: Grow city funds to $${(stats.money + moneyGain).toLocaleString()} for upcoming builds.`,
    targetType: "money",
    targetValue: stats.money + moneyGain,
    reward: 300 + cityLevel * 100,
  });

  const chosen = candidateGoals[Math.floor(Math.random() * candidateGoals.length)];
  return { ...chosen, completed: false };
};

// --- News Feed Generation ---

export const generateNewsEvent = async (
  stats: CityStats,
  recentAction: string | null,
  cityLevel: number = 1,
  unlocks?: UnlockStatus,
  lang: Language = getLanguage()
): Promise<NewsItem | null> => {
  const effectiveUnlocks = unlocks ?? getUnlockStatus(cityLevel, stats.population, stats.day);

  if (Date.now() < geminiAuthBlockedUntil) {
    return generateLocalFallbackNews(stats, recentAction, cityLevel, effectiveUnlocks, lang);
  }

  try {
    const response = await fetch("/api/gemini/news", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stats,
        recentAction,
        cityLevel,
        unlocks: effectiveUnlocks,
        language: lang,
      }),
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
      };
      const message =
        errorData.error ||
        (lang === "tr"
          ? `İstek ${response.status} durum koduyla başarısız oldu`
          : `Request failed with status ${response.status}`);
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 503 ||
        errorData.code === "GEMINI_API_KEY_INVALID" ||
        errorData.code === "GEMINI_API_KEY_MISSING"
      ) {
        lastGeminiError = message;
        geminiAuthBlockedUntil = Date.now() + 5 * 60 * 1000;
      } else {
        lastGeminiError = message;
      }
      throw new Error(message);
    }

    const data = (await response.json()) as NewsItem;
    lastGeminiError = null;
    geminiAuthBlockedUntil = 0;
    const childishTropeRegex =
      /\b(cat|stray|raccoon|raccoons|ufo|donut|donuts|hydrant|cheese|kale|turnips|squirrel|squirrels|pigeon|pigeons|seagull|seagulls)\b/i;
    if (
      data &&
      typeof data.text === "string" &&
      !hasLockedFeatureReference(data.text, cityLevel, effectiveUnlocks) &&
      !childishTropeRegex.test(data.text)
    ) {
      return {
        id: data.id || Date.now().toString() + Math.random(),
        text: data.text,
        type: data.type,
      };
    }
  } catch (error) {
    console.warn("Gemini API unavailable for civic news, using local bulletin:", error);
  }
  return generateLocalFallbackNews(stats, recentAction, cityLevel, effectiveUnlocks, lang);
};

// --- Local News Fallback Generator ---
const generateLocalFallbackNews = (
  stats: CityStats,
  recentAction: string | null,
  cityLevel: number = 1,
  unlocks?: UnlockStatus,
  lang: Language = getLanguage()
): NewsItem => {
  const effectiveUnlocks = unlocks ?? getUnlockStatus(cityLevel, stats.population, stats.day);
  const isTr = lang === "tr";

  const actionsNewsMap: Record<string, string[]> = isTr
    ? {
        Road: [
          "Yeni asfalt bulvar açıldı; yakındaki konut bloklarında trafik rahatladı.",
          "Bayındırlık ekipleri cadde asfaltlama çalışmalarını planlanandan önce tamamladı.",
          "Geliştirilen yol bağlantıları mahalleleri doğrudan yerel mağazalara bağlıyor.",
        ],
        Residential: [
          "Yeni konutlar tamamlandı ve aileler mahalleye yerleşmeye başladı.",
          "İskan kayıtları yeni şehir bloklarında istikrarlı büyümeye işaret ediyor.",
          "Konut bölgesi mahalle caddelerine doğrudan erişimle açıldı.",
        ],
        Commercial: [
          "Ana Cadde üzerinde yeni bir mağaza açıldı ve günlük vergi gelirini artırdı.",
          "Ticaret koridoru yakındaki evlerden gelen yoğun müşteri akışı bildiriyor.",
          "Yerel tüccarlar artan şehir talebini karşılamak için hizmetlerini genişletiyor.",
        ],
        ...(effectiveUnlocks.industrial
          ? {
              Industrial: [
                "Yeni fabrika faaliyete geçerek belediye üretimini güçlendirdi.",
                "Sanayi bölgesi günlük çıktıyı ve hazine kazancını artırdı.",
                "Atölye teslimatları büyüyen şehir mahallelerini beslemek için genişliyor.",
              ],
            }
          : {}),
        Park: [
          "Yeni halk parkı açılarak mahalle cazibesini ve vatandaş memnuniyetini yükseltti.",
          "Yeşil alan genişlemesi konutların yanına gölgeli yürüyüş yolları ekledi.",
          "Şehir plancıları sağlıklı nüfus artışını desteklemek için yeni park alanını tamamladı.",
        ],
        ...(effectiveUnlocks.defense
          ? {
              Defense: [
                "Yeni Garnizon faaliyete geçerek ada çevre güvenliğini pekiştirdi.",
                "Nöbet komutanları dış hatlar boyunca hazırlık seviyesinin yükseldiğini bildirdi.",
                "Müstahkem garnizon karakolu şehir yol koridorlarına bağlandı.",
              ],
            }
          : {}),
      }
    : {
        Road: [
          "A new paved avenue opened, easing traffic across nearby residential blocks.",
          "Public works crews finished street surfacing ahead of schedule.",
          "Improved road links connect neighborhoods directly to local shops.",
        ],
        Residential: [
          "New housing completed as families begin settling into the district.",
          "Housing registries indicate steady population growth in new city blocks.",
          "A new residential zone opened with direct access to neighborhood streets.",
        ],
        Commercial: [
          "A new Main Street shop opened, lifting daily municipal tax revenue.",
          "The commercial corridor reports brisk foot traffic from nearby homes.",
          "Local merchants are expanding services to meet growing city demand.",
        ],
        ...(effectiveUnlocks.industrial
          ? {
              Industrial: [
                "A new factory began operations, strengthening municipal output.",
                "The industrial district increased daily production and treasury returns.",
                "Workshop deliveries are scaling up to supply growing neighborhoods.",
              ],
            }
          : {}),
        Park: [
          "A new public park opened, lifting neighborhood appeal and citizen approval.",
          "Green space expansion added shaded walkways beside residential homes.",
          "City planners completed a new park plaza to support healthy growth.",
        ],
        ...(effectiveUnlocks.defense
          ? {
              Defense: [
                "A new Garrison entered active duty, reinforcing island perimeter security.",
                "Watch commanders report higher readiness along the outer walls.",
                "Fortified garrison outpost linked directly to city road corridors.",
              ],
            }
          : {}),
      };

  const weatherNewsMap: Record<string, string[]> = isTr
    ? {
        Sunny: [
          "Açık gökyüzü ve ılıman hava bugün ticari satışları destekliyor.",
          "Elverişli koşullar mağazalara ve halk parklarına canlı bir yaya trafiği getiriyor.",
          "Ada genelindeki açık görüş belediye ulaşımının sorunsuz işlemesini sağlıyor.",
        ],
        Rainy: [
          "Düzenli yağış şehir parklarını beslerken açık hava ticaretini yavaşlatıyor.",
          "Mevsimlik sağanaklar bölgeden geçiyor; drenaj kanalları açık tutuluyor.",
          "Konut blokları arasındaki halk parkları düzenli yağışla yeşeriyor.",
        ],
        Stormy: [
          "Şiddetli fırtına rüzgarları açık hava ticaretini aksatıp günlük mağaza gelirini düşürüyor.",
          "Belediye ekipleri ana ulaşım koridorlarında fırtına koşullarını takip ediyor.",
          "Olumsuz hava ada genelindeki ticari teslimatları geçici olarak yavaşlatıyor.",
        ],
        Snowy: [
          "Kış kar yağışı haritayı kapladı ve mevsimlik bakım ihtiyacını artırdı.",
          "Soğuk hava bugün sokak trafiğini ve ticari hareketliliği yavaşlatıyor.",
          "Bakım ekipleri kış kar yağışı sırasında merkez caddeleri açık tutuyor.",
        ],
      }
    : {
        Sunny: [
          "Clear skies and mild weather are boosting commercial sales today.",
          "Fair conditions bring lively foot traffic to shops and public parks.",
          "Clear visibility across the island keeps municipal transit running smoothly.",
        ],
        Rainy: [
          "Steady rainfall nourishes city parks while slowing outdoor retail.",
          "Seasonal showers pass over the district with drainage channels clear.",
          "Public parks between housing blocks flourish under steady rain.",
        ],
        Stormy: [
          "Severe storm gusts disrupt open-air trade and lower daily shop income.",
          "Municipal crews monitor storm conditions along primary transit corridors.",
          "Adverse weather temporarily slows commercial deliveries across the island.",
        ],
        Snowy: [
          "Winter snowfall blankets the map, raising seasonal upkeep demand.",
          "Cold weather slows street traffic and retail footfall today.",
          "Maintenance crews keep central avenues clear during winter snowfall.",
        ],
      };

  const generalNews: string[] = isTr
    ? [
        "Hazine incelemesi aktif bölgelerde dengeli günlük gelirleri doğruladı.",
        "Şehir plancıları evleri parklara ve hizmetlere yakın tutmak için imar planını gözden geçiriyor.",
        "Altyapı araştırması merkez caddeler boyunca güçlü yol erişimi olduğunu gösteriyor.",
        "Sakinler son mahalle gelişmelerinden duydukları istikrarlı memnuniyeti dile getiriyor.",
      ]
    : [
        "Treasury review confirms steady daily revenue across active districts.",
        "Urban planners review zoning to keep homes close to parks and services.",
        "Infrastructure survey shows strong road access along central avenues.",
        "Residents express steady satisfaction with recent neighborhood upgrades.",
      ];

  if (effectiveUnlocks.worldWar && effectiveUnlocks.elections) {
    generalNews.push(
      isTr
        ? "Şehir gözlemcileri istikrarlı yönetimi ve güçlü çevre savunma hazırlığını takdir ediyor."
        : "City observers note steady governance and strong perimeter defense readiness."
    );
  } else if (effectiveUnlocks.worldTrade) {
    generalNews.push(
      isTr
        ? "Tüccar konvoyları açık bölgesel ticaret yolları boyunca düzenli olarak ulaşıyor."
        : "Merchant convoys arrive regularly along open regional trade lanes."
    );
  }

  let selectedHeadline = "";
  let newsType: "positive" | "negative" | "neutral" = "neutral";

  const rand = Math.random();
  if (recentAction && actionsNewsMap[recentAction] && rand < 0.4) {
    const list = actionsNewsMap[recentAction];
    selectedHeadline = list[Math.floor(Math.random() * list.length)];
    newsType = "positive";
  } else if (weatherNewsMap[stats.weather] && rand < 0.8) {
    const list = weatherNewsMap[stats.weather];
    selectedHeadline = list[Math.floor(Math.random() * list.length)];
    newsType = stats.weather === "Stormy" ? "negative" : "neutral";
  } else {
    selectedHeadline = generalNews[Math.floor(Math.random() * generalNews.length)];
    newsType = "neutral";
  }

  return {
    id: Date.now().toString() + Math.random(),
    text: selectedHeadline,
    type: newsType,
  };
};