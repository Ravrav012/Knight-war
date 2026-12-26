// Shared game model + pure formulas used by both the server actions and the client UI.
export type ClassId = "werewolf" | "warrior" | "wizard" | "elf";
export type Slot = "weapon" | "shield" | "armor" | "helmet" | "gloves" | "legguards" | "shoes" | "ring";
export type StatId = "attack" | "defense" | "fitness" | "luck" | "speed" | "attackMastery" | "defenseMastery";
export type ElementId = "fire" | "ice" | "poison" | "lightning";
// Item sets: the four elemental sets (8 pieces each) plus four newer
// 4-piece sets (royal lion, shadow wolf, phoenix, ice diamond). A set's
// element drives its items' elemental damage and the full-set bonus.
export type SetId = ElementId | "lion" | "shadowWolf" | "phoenix" | "iceDiamond";
export type ItemSource = "merchant" | "quest" | "gift" | "special" | "auction";
export type ClanRole = "leader" | "deputy" | "member";
export type SpellId = "invisible" | "discount" | "royalSpear";
export type MessageCategory = "attack" | "defense" | "quest" | "clan" | "system" | "player";

export const CLASSES: Record<ClassId, { name: string; bonus: string }> = {
  werewolf: { name: "איש זאב", bonus: "+10% התקפה" },
  warrior: { name: "לוחם", bonus: "+10% הגנה" },
  wizard: { name: "מכשף", bonus: "+10% זהב במשימות וקרבות" },
  elf: { name: "אלף", bonus: "10% הנחה בסוחר ובשדרוגים" },
};
export const SLOTS: Slot[] = ["weapon", "shield", "armor", "helmet", "gloves", "legguards", "shoes", "ring"];
export const SLOT_NAMES: Record<Slot, string> = {
  weapon: "נשק", shield: "מגן", armor: "שיריון", helmet: "קסדה",
  gloves: "כפפות", legguards: "מגני רגליים", shoes: "נעליים", ring: "טבעת",
};
export const STAT_NAMES: Record<StatId, string> = {
  attack: "התקפה", defense: "הגנה", fitness: "כושר", luck: "מזל", speed: "מהירות",
  attackMastery: "אומנות התקפה", defenseMastery: "אומנות הגנה",
};
export const ELEMENT_NAMES: Record<ElementId, string> = { fire: "אש", ice: "קרח", poison: "רעל", lightning: "ברקים" };
export const SOURCE_NAMES: Record<ItemSource, string> = {
  merchant: "סוחר", quest: "משימה", gift: "מתנת מערכת", special: "חפץ מיוחד", auction: "מכירה פומבית",
};
export const WEAPON_TYPES = ["גרזן", "פיגיון", "חרב", "כידון", "כוכבי נינג'ה", "מורג", "חץ וקשת", "פטיש"];
export const BOT_NAMES = [
  "Cola Boy", "Ninja", "וויזארד", "Sus Gadol", "The Killer", "X Man", "כוכב על", "בובספוג",
  "Zman Tov", "Fadicha", "פופקורן", "טיטינסקי", "Yes I can", "El El Israel", "Kofiko", "דה בסט",
  "חתול במגפיים", "FaceBox", "Smart Boy", "Don't worry", "The King", "Winner", "צלף",
  "Made in Israel", "Boss", "Freak Control", "בננה לוטי", "Next Champ", "אנקונדה", "Golden Shark",
];
export const MEDAL_THRESHOLDS = [50, 200, 800, 2000, 5000, 20000, 60000, 200000];
export const POTIONS = [
  { id: "p50", hp: 50, price: 200, minLevel: 1 },
  { id: "p100", hp: 100, price: 300, minLevel: 1 },
  { id: "p200", hp: 200, price: 500, minLevel: 1 },
  { id: "p500", hp: 500, price: 800, minLevel: 7 },
  { id: "p1000", hp: 1000, price: 1200, minLevel: 10 },
];
export const SPELLS: Record<SpellId, { name: string; mana: number; desc: string }> = {
  invisible: { name: "בלתי נראה", mana: 300, desc: "24 שעות אי אפשר לתקוף אותך — וגם אתה לא תוקף." },
  discount: { name: "הנחה אצל הסוחר", mana: 500, desc: "20% הנחה אצל הסוחר למשך 24 שעות." },
  royalSpear: { name: "כידון מלכותי", mana: 1000, desc: "300% התקפה במכה הראשונה בקרב רגיל ובמשימה, למשך 24 שעות. לא משפיע במלחמת מסדר." },
};
// Quest maps (Raviv's maps, 2026-12-18): the starting island, the level-15
// expedition map (barbarians, eagle, lake crocodile, caveman) and the
// level-30 expedition map (desert sphinx, ice cave, ghost castle, lava
// dragon). Expedition maps unlock when that expedition is completed; locked
// maps stay visible as a preview to motivate leveling. Within each map the
// places run easiest to hardest, and the gap between difficulty grades is
// matched by a wider gap in loot: `difficulty` scales the creature's
// strength, `loot` scales gold/mana/item quality and extra rubies, so a
// harder place is clearly worth more. Later maps pay more overall.
export interface QuestSite {
  id: string; name: string; desc: string; difficulty: number; loot: number;
  difficultyLabel: string; enemies: string[];
}
export interface QuestMap {
  id: string; name: string; expedition: 0 | 15 | 30; sites: QuestSite[];
}
export const QUEST_MAPS: QuestMap[] = [
  {
    id: "island", name: "האי האבוד", expedition: 0,
    sites: [
      { id: "pirate", name: "חוף הפיראטים", desc: "תוכי ענק, רב חובל ופיראט שיכור שומרים על החוף עם שלל טרי.", difficulty: 0.85, loot: 0.7, difficultyLabel: "קל", enemies: ["התוכי הענק", "רב החובל", "הפיראט השיכור"] },
      { id: "jungle", name: "ג'ונגל השבט", desc: "נמר הג'ונגל, שאמאן השבט ולוחמי השבט מסתתרים בין העצים.", difficulty: 1.0, loot: 1.0, difficultyLabel: "רגיל", enemies: ["נמר הג'ונגל", "שאמאן השבט", "לוחמי השבט"] },
      { id: "dragon", name: "הרי הקרח של הדרקון", desc: "דרקון שומר על אוצר עתיק בין פסגות הקרח.", difficulty: 1.3, loot: 1.7, difficultyLabel: "קשה", enemies: ["דרקון הקרח", "דרקון צעיר", "שומר האוצר"] },
      { id: "octopus", name: "ים התמנון, הכריש ודג הפנס", desc: "תמנון ענק, כריש רעב ודג פנס מאיים שומרים על המעמקים.", difficulty: 1.6, loot: 2.6, difficultyLabel: "מסוכן", enemies: ["התמנון", "הכריש", "דג הפנס"] },
    ],
  },
  {
    id: "expedition15", name: "מפת מסע רמה 15", expedition: 15,
    sites: [
      { id: "barbarian", name: "מחנה הברברים", desc: "ברברים עם גרזנים שומרים על מחנה הלפידים ביער.", difficulty: 0.88, loot: 0.8, difficultyLabel: "קל", enemies: ["חבורת הברברים", "מנהיג הברברים", "ברברי עם גרזן כפול"] },
      { id: "eagle", name: "קן הנשר", desc: "נשר ענק מגן על הקן שלו בראש העץ הגדול.", difficulty: 1.02, loot: 1.1, difficultyLabel: "רגיל", enemies: ["הנשר הענק", "נשר הצוקים", "מלך השמיים"] },
      { id: "crocodile", name: "אגם הג'ונגל", desc: "באגם ובג'ונגל שמסביבו חיים תנין עצום, זיקית ענקית, אורנג אוטן, פנתר שחור, צמח טורף ענק, נחש אנקונדה ענק וצפרדע ענקית רעילה.", difficulty: 1.3, loot: 1.85, difficultyLabel: "קשה", enemies: ["תנין האגם", "התנין העתיק", "הזיקית הענקית", "זיקית הצבעים", "האורנג אוטן", "אורנג אוטן הג'ונגל", "הפנתר השחור", "פנתר הג'ונגל", "הצמח הטורף הענק", "צמח הטורף הדו־ראשי", "נחש האנקונדה הענק", "אנקונדת האגם", "הצפרדע הענקית הרעילה", "צפרדע הרעל של האגם"] },
      { id: "caveman", name: "מערת איש המערות, הממותה והטרול", desc: "איש מערות עם אלה מאבן, ממותה ענקית וטרול אבן גרים במערה בהרים.", difficulty: 1.58, loot: 2.8, difficultyLabel: "מסוכן", enemies: ["איש המערות", "הממותה", "הטרול"] },
    ],
  },
  {
    id: "expedition30", name: "מפת מסע רמה 30", expedition: 30,
    sites: [
      { id: "sphinx", name: "ספינקס המדבר", desc: "ספינקס אבן עתיק, עקרב חול ענק ונחש קוברה מלכותי שומרים על מקדש החולות.", difficulty: 0.95, loot: 1.0, difficultyLabel: "קל", enemies: ["ספינקס המדבר", "הספינקס העתיק", "עקרב החול הענק", "עקרב הפירמידות", "נחש הקוברה המלכותי", "קוברת הפרעונים"] },
      { id: "icecave", name: "מערת הקרח", desc: "יטי קרח ענק, ינשוף סופות קפוא ודוב קוטב משוריין קרח גרים במערת גבישי הקרח הכחולים.", difficulty: 1.15, loot: 1.6, difficultyLabel: "רגיל", enemies: ["יטי הקרח", "ענק מערת הקרח", "ינשוף הסופות הקפוא", "ינשוף הקרח", "דוב הקוטב משוריין הקרח", "דוב הקרח"] },
      { id: "ghostcastle", name: "טירת הרוחות", desc: "אביר רוח, דחליל דלעת מקולל וגרגויל אבן מכונף רודפים את טירת הרוחות הסגולה.", difficulty: 1.4, loot: 2.5, difficultyLabel: "קשה", enemies: ["אביר הרוח", "מלך הרוחות", "דחליל דלעת מקולל", "דחליל דלעת מקולל", "גרגויל האבן המכונף", "גרגויל הטירה"] },
      { id: "lavadragon", name: "הר הגעש של דרקון הלבה", desc: "דרקון לבה אדום, גולם לבה וסלעים וסלמנדרת אש ענקית שוכנים על הר הגעש הבוער.", difficulty: 1.7, loot: 3.6, difficultyLabel: "מסוכן", enemies: ["דרקון הלבה", "דרקון הר הגעש", "גולם הלבה והסלעים", "גולם הר הגעש", "סלמנדרת האש הענקית", "סלמנדרת הר הגעש"] },
    ],
  },
];
// Every place across all maps, with its map attached, for server lookups.
export const QUEST_SITES = QUEST_MAPS.flatMap((map) =>
  map.sites.map((site) => ({ ...site, mapId: map.id, expedition: map.expedition })));
// How many win/lose scene variants each place has; the server picks one at
// random per quest result and the client maps it to the scene images.
export const QUEST_IMAGE_VARIANTS: Record<string, { win: number; lose: number }> = {
  pirate: { win: 6, lose: 6 },
  jungle: { win: 6, lose: 6 },
  dragon: { win: 1, lose: 2 },
  octopus: { win: 6, lose: 6 },
  barbarian: { win: 2, lose: 2 },
  eagle: { win: 2, lose: 2 },
  crocodile: { win: 14, lose: 14 },
  caveman: { win: 6, lose: 6 },
  sphinx: { win: 6, lose: 6 },
  icecave: { win: 6, lose: 6 },
  ghostcastle: { win: 6, lose: 6 },
  lavadragon: { win: 6, lose: 6 },
};

export interface Enchant {
  id: string;
  kind: "element" | "stat" | "card";
  key: ElementId | StatId;
  value: number;
  // Defense cards only: how many times the card was moved from one item
  // to another. After the 2nd transfer the card is locked on its item —
  // it can no longer be removed or moved, only sold together with it.
  transfers?: number;
  purchasedAt?: number;
}

// Defense cards at the merchant: 20 rubies, +15% defense against one element,
// up to 5 cards per element (75% max), attached to items like enchants.
export const CARD_UNLOCK_LEVEL = 6;
export const CARD_PRICE_RUBIES = 20;
export const CARD_DEFENSE_PCT = 15;
export const CARD_MAX_PER_ELEMENT = 5;
// Selling an item back pays rubies for what is attached to it: 8 rubies
// for a defense card, 4 for any other enchant (on top of the item gold).
export const CARD_SELL_RUBIES = 8;
export const ENCHANT_SELL_RUBIES = 4;
export const attachedSellRubies = (enchants: Enchant[]) =>
  enchants.reduce((sum, e) => sum + (e.kind === "card" ? CARD_SELL_RUBIES : ENCHANT_SELL_RUBIES), 0);
export interface Item {
  id: string;
  name: string;
  slot: Slot;
  level: number;
  tier: number;
  source: ItemSource;
  weaponType?: string;
  stats: Partial<Record<StatId, number>>;
  elemental: Partial<Record<ElementId, number>>;
  priceGold: number;
  priceRubies?: number;
  auctionEndedAt?: number;
  purchasedAt: number;
  enchantSlots: number;
  enchants: Enchant[];
  setId?: SetId;
  imageKey?: string;
}
export interface BattleRound { actor: string; base: number; elemental: number; targetHp: number; royal?: boolean; tiger?: boolean }
export interface BattleLog {
  attackerName: string;
  defenderName: string;
  rounds: BattleRound[];
  winnerName: string;
  surrender: string | null;
  goldDelta: number;
  defenderOnExpedition?: boolean;
  // Quest results only: which map place, which scene variant was picked,
  // and the HP bars to draw (enemy at 0 on a win, full on a loss).
  questSiteId?: string;
  questImageVariant?: number;
  attackerHp?: number;
  attackerMaxHp?: number;
  defenderHp?: number;
  defenderMaxHp?: number;
}
export interface PurchaseRecord { id: string; itemId: string | null; label: string; gold: number; rubies: number; at: number; kind: "item" | "potion" | "enchant" | "deal" }
export interface SaleRecord {
  id: string; item: Item; gold: number; rubies: number; at: number;
  // Set when the sale was a full (100%) merchant refund inside the hour, so
  // undoing the sale gives the full-refund slot back.
  merchantFullRefundPurchasedAt?: number;
}
// Cancelling a merchant item purchase (2026-12-24): within an hour of
// buying, only 2 items can be cancelled/sold back for a full 100% refund.
// The 3rd item and onward refund only 50% of the gold and 40% of the
// rubies paid. The count is over full refunds of items bought in the last
// hour, so buying 3 items in an hour means at most 2 of them come back at
// 100% and the rest at 50% gold / 40% rubies. Shared by server and client
// so the amounts shown before confirming are exactly what is refunded.
export const MERCHANT_FULL_REFUND_LIMIT = 2;
export const MERCHANT_REFUND_WINDOW_MS = 3600_000;
export const MERCHANT_PARTIAL_GOLD_PCT = 50;
export const MERCHANT_PARTIAL_RUBY_PCT = 40;
export interface MerchantFullRefund { refundAt: number; purchasedAt: number }
export function merchantFullRefundsUsed(
  player: { merchantFullRefunds?: MerchantFullRefund[] }, now: number,
): number {
  return (player.merchantFullRefunds ?? [])
    .filter((r) => now - r.purchasedAt < MERCHANT_REFUND_WINDOW_MS).length;
}
export function merchantRefundQuote(
  player: { merchantFullRefunds?: MerchantFullRefund[] },
  priceGold: number, priceRubies: number, now: number,
): { gold: number; rubies: number; full: boolean } {
  if (merchantFullRefundsUsed(player, now) < MERCHANT_FULL_REFUND_LIMIT) {
    return { gold: priceGold, rubies: priceRubies, full: true };
  }
  return {
    gold: Math.round(priceGold * MERCHANT_PARTIAL_GOLD_PCT / 100),
    rubies: Math.round(priceRubies * MERCHANT_PARTIAL_RUBY_PCT / 100),
    full: false,
  };
}
export interface PlayerSettings {
  shabbat: boolean;
  shabbatEnd: "19:30" | "20:00";
  messageRetentionDays: 2 | 30;
  outsideContact: boolean;
}
// Undoing a mistaken parameter upgrade (2026-12-24): within 5 minutes of
// upgrading, the player can cancel that upgrade — the parameter drops back
// and the full gold paid returns. After 5 minutes the upgrade is final.
export const STAT_UPGRADE_UNDO_MS = 5 * 60_000;
export type UpgradeableStat = Exclude<StatId, "speed"> | "maxHp";
export interface StatUpgradeUndo { cost: number; at: number; countAfter: number }
export interface Player {
  id: string;
  name: string;
  classId: ClassId;
  isBot: boolean;
  level: number;
  xp: number;
  gold: number;
  // Bank (2026-12-24): gold kept in the bank is protected — battle loot is
  // taken only from `gold`, never from the bank. Depositing moves 50% of
  // the gold on hand, minus a 20% tax on the deposit, once per 12 hours;
  // withdrawing is free and unlimited.
  bankGold: number;
  bankLastDepositAt: number;
  rubies: number;
  mana: number;
  questPoints: number;
  hp: number;
  maxHp: number;
  baseStats: Record<StatId, number>;
  upgradeCounts: Record<StatId, number>;
  hpUpgrades: number;
  // Parameter upgrades still inside the 5-minute undo window, per
  // parameter (a stack: cancelling pops the latest upgrade of that
  // parameter; older entries expire with the window).
  statUpgradeUndo: Partial<Record<UpgradeableStat, StatUpgradeUndo[]>>;
  equipment: Record<Slot, string | null>;
  inventory: Item[];
  looseEnchants: Enchant[];
  potions: Record<string, number>;
  wins: number;
  losses: number;
  attackWins: number;
  defenseWins: number;
  goldEarned: number;
  goldLost: number;
  questsDone: number;
  questsWon: number;
  questsToday: number;
  questDayKey: string;
  createdAt: number;
  lastAccrualAt: number;
  nextGiftAt: number;
  premiumUntil: number;
  premiumTokens: number;
  spells: Record<SpellId, { until: number; cooldownUntil: number }>;
  potionCooldownUntil: number;
  purchases: PurchaseRecord[];
  sales: SaleRecord[];
  // Full (100%) refunds already given for merchant items, pruned once the
  // purchase leaves the last hour; drives the 2-per-hour full-refund limit.
  merchantFullRefunds: MerchantFullRefund[];
  lastBuyAtByKey: Record<string, number>;
  clanId: string | null;
  clanRole: ClanRole | null;
  clanJoinedAt: number;
  clanProtectedUntil: number;
  clanBanUntil: number;
  deputyCooldownUntil: number;
  weeklyPaid: number;
  weeklyDebt: number;
  warnings: number;
  duesDueAt: number;
  activeQuest: { siteId: string; siteName: string; enemyName: string; difficulty: number; loot?: number; endsAt: number } | null;
  settings: PlayerSettings;
  shabbatReturnedKey: string;
  seasonMerchantDiscountUntil: number;
  seasonMerchantDiscountPct: number;
  seasonQuestGoldBonusUntil: number;
  seasonGiftHours: number;
  seasonMerchantHours: number;
  expedition15DoneAt: number;
  expedition30DoneAt: number;
  activeExpedition: { level: 15 | 30; endsAt: number; costGold: number; costRubies: number } | null;
  botAuctionLevelGranted: number;
  botLastHpUpgradeDay: string;
  botLastAttackAt: number;
  botNextAttackAt: number;
  email: string;
  passwordHash?: string;
  amigoUntil: number;
  amigoQuestAt: number;
  // Auto-quests done since the last amigo potion check (0..2); every
  // AMIGO_POTION_EVERY_QUESTS-th auto-quest triggers the HP check.
  amigoQuestCount: number;
  // Last potion actually taken (manual use or amigo auto-fill); drives
  // the wait between potions for the amigo potion rule.
  lastPotionAt: number;
  // Amigo potion owed: HP fell to 50% or less (attacked, or after every
  // 3 auto-quests) but the wait since the last potion has not ended yet
  // (10 minutes with premium, 30 without), or no potion was affordable.
  // While pending and HP is below 50% the amigo does no auto-quests.
  amigoPotionPending: boolean;
  amigoPotionDueAt: number;
  // Manual quest starts while amigo is active (timestamps, pruned to the
  // last hour), kept only so the 4th manual quest in an hour can show
  // the amigo rule note. Manual quests never reduce or skip the
  // amigo's auto-quests. amigoSkipFrom/Until are legacy fields from the
  // old skip rule (cancelled 2026-12-25), kept for save compatibility
  // and cleared on load.
  manualQuestLog: number[];
  amigoSkipFrom: number;
  amigoSkipUntil: number;
  tigerUntil: number;
  lastAttackAt: number;
  lastAttackedAt: number;
  // Recent PvP attacks this player initiated ({targetId, at}), pruned to
  // the last 12 hours; drives the attack limits below.
  attackLog: { targetId: string; at: number }[];
  formerClanId: string | null;
  formerClanUntil: number;
  weeklyGiftAt: number;
  merchantDealAt: { questPoints: number; mana: number };
  clanRequestAt: number;
  clanRequestRejections: Record<string, number>;
  clanRequestBanUntil: Record<string, number>;
  clanInviteRejections: Record<string, number>;
  clanInviteBanUntil: Record<string, number>;
  lastClanCreatedAt: number;
  expeditionDiscountUntil: number;
  botGoldReservePct: number;
  botDayKey: string;
  botDuesDayKey: string;
  botEntryDuesAt: number;
  botGoldEarnedToday: number;
  botAttacksToday: number;
  botAttackedIdsToday: string[];
  botLastHumanAttackAt: number;
}
export interface TreasuryEntry { playerId: string; playerName: string; type: "deposit" | "withdraw" | "entry" | "dues" | "war"; amount: number; at: number }
export interface ClanChatMessage { id: string; playerId: string; playerName: string; text: string; at: number; reported: boolean }
export interface Clan {
  id: string;
  name: string;
  leaderId: string;
  deputyId: string | null;
  memberIds: string[];
  treasury: number;
  slots: number;
  helpPercent: number;
  entryFee: number;
  createdAt: number;
  chat: ClanChatMessage[];
  treasuryLog: TreasuryEntry[];
  invites: string[];
  joinRequests: { playerId: string; playerName: string; level: number; at: number }[];
  warId: string | null;
  lastWarAgainst: Record<string, number>;
}
export interface ClanWar {
  id: string;
  clanA: string;
  clanB: string;
  declaredAt: number;
  battleStartsAt: number;
  endsAt: number;
  damage: Record<string, number>;
  lastBattleAt: Record<string, number>;
  tickleUntil: Record<string, number>;
  lastTickleAt: Record<string, number>;
  finished: boolean;
  winnerClanId: string | null;
  mvpPlayerId: string | null;
}
export interface GameMessage {
  id: string;
  category: MessageCategory;
  title: string;
  body: string;
  at: number;
  read: boolean;
  battle?: BattleLog;
}
export interface HallEntry { season: number; place: number; playerName: string; classId: ClassId; power: number; prize: string; at: number }
export interface AdminTicket { id: string; category: string; text: string; at: number }
export interface AuctionLot {
  id: string;
  item: Item;
  bidGold: number;
  bidRubies: number;
  leaderId: string | null;
  leaderName: string | null;
}
export interface GameState {
  version: number;
  createdAt: number;
  season: number;
  seasonStartedAt: number;
  seasonEndsAt: number;
  humanId: string | null;
  players: Player[];
  clans: Clan[];
  wars: ClanWar[];
  messages: GameMessage[];
  merchant: { refreshAt: number; seed: number; masteryAttackBonus: number; masteryDefenseBonus: number };
  auction: { endsAt: number; seed: number; lots: AuctionLot[] };
  nextBotClanMoveAt: number;
  hallOfFame: HallEntry[];
  adminTickets: AdminTicket[];
  lastBotTickAt: number;
  deletedAccountsV2?: boolean;
  botsResetV2?: boolean;
  manaRefundV2?: boolean;
  balanceV3?: boolean;
  tigerAmigoV4?: boolean;
  xpLinearV5?: boolean;
  luckFitnessV6?: boolean;
  botShoppingBeforeAttacksV7?: boolean;
  setNamesV8?: boolean;
  rubySetsV9?: boolean;
  passwordResets?: { playerId: string; email: string; tokenHash: string; expiresAt: number; used: boolean; attempts?: number }[];
}

// ---------- pure formulas ----------
// Bank: deposit 50% of the gold on hand, the system takes 20% of the
// deposit as tax, the rest enters the bank (80,000 gold -> deposit 40,000,
// tax 8,000, 32,000 enters the bank, 40,000 stays with the player).
// One deposit per 12 hours; withdrawals are free, any amount, any time.
export const BANK_DEPOSIT_COOLDOWN_MS = 12 * 3600_000;
export function bankDepositQuote(gold: number): { deposit: number; tax: number; credited: number; remaining: number } {
  const deposit = Math.floor(Math.max(0, gold) / 2);
  const tax = Math.floor(deposit * 0.2);
  return { deposit, tax, credited: deposit - tax, remaining: Math.max(0, gold) - deposit };
}
export const avgQuestGold = (level: number) => Math.round(100 * Math.pow(1.5, level - 1));
// XP needed to go from `level` to the next: 200 to reach level 2, 350 to
// reach level 3, then +150 more every level (200, 350, 500, 650, ...).
// No multiplier (Raviv, 2026-12-18). Quest XP stays fixed 8-23 (avg 15)
// and bots quest once an hour (24/day): level 10 takes 7,200 XP total
// (~480 quests, ~20 days for a bot), level 20 takes 29,450 (~1,963
// quests, ~82 days), level 30 takes 66,700 (~4,447 quests, ~185 days
// for a bot, ~62 days with amigo auto-quests at up to 3/hour) — reachable within a
// 180-day season without the old x1.2 wall.
export const xpForLevel = (level: number) => 200 + 150 * (level - 1);
// One-time attack opening (Raviv, 2026-12-18 18:05 Israel time): PvP attacks
// open at 19:05 Israel time that day, so the bots first buy items with the
// gold they accumulated. Beginner protection is only 3 successful quests —
// there is no 24-hour no-attack window anymore.
export const ATTACKS_OPEN_AT = 1797613500000; // 2026-12-18 19:05 Asia/Jerusalem
// Attack limits (Raviv, 2026-12-24): a player may attack at most 2
// players per hour, and the same player only once per 12 hours. These
// sit on top of the 5-minute post-attack timer and all protections.
export const ATTACK_LIMIT_PER_HOUR = 2;
export const ATTACK_SAME_TARGET_COOLDOWN_MS = 12 * 3600_000;
/** Why `player` may not attack `targetId` at `now` under the attack
 *  limits, and until when; null when the attack is allowed. */
export function attackLimitBlock(
  player: Pick<Player, "attackLog">, targetId: string, now: number,
): { kind: "hourly" | "sameTarget"; until: number } | null {
  const log = [...(player.attackLog ?? [])].sort((a, b) => b.at - a.at);
  const same = log.find((e) => e.targetId === targetId);
  if (same && now - same.at < ATTACK_SAME_TARGET_COOLDOWN_MS) {
    return { kind: "sameTarget", until: same.at + ATTACK_SAME_TARGET_COOLDOWN_MS };
  }
  const secondNewest = log[ATTACK_LIMIT_PER_HOUR - 1];
  if (secondNewest && now - secondNewest.at < 3600_000) {
    return { kind: "hourly", until: secondNewest.at + 3600_000 };
  }
  return null;
}
// Royal-hall accounts. Premium is public (golden name). Amigo and tiger
// are private: no other player can see them (stripped in sanitize).
// Amigo costs 4,000 rubies for 20 days (Raviv, 2026-12-25; was 2,000).
export const AMIGO_PRICE_RUBIES = 4000;
export const AMIGO_DAYS = 20;
// Amigo auto-quests up to 3 times an hour (Raviv, 2026-12-25; at most
// 72/day = 1,800 quest points/day), only while the player has at least
// 50% HP, and amigo gives 50 quest points/hour instead of the regular
// +15 (not on top of it), so hourly income is exactly 50 before premium
// and system/weekly gifts cover the rest. Manual quests never reduce
// or skip the auto-quests: even after 4 manual quests within one hour,
// the amigo still does its 3 auto-quests in the next hour — and never
// more than 3 in any hour, so auto-quests missed in an earlier hour
// are not made up or accumulated into a later hour. Activation needs
// at least 1,200 quest points, and while amigo is active the balance
// may never drop below 1,200.
export const AMIGO_QUEST_POINTS_FLOOR = 1200;
export const AMIGO_QUESTS_PER_HOUR = 3;
export const AMIGO_QUEST_POINTS_PER_HOUR = 50;
export const AMIGO_AUTO_QUEST_MIN_HP_PCT = 50;
export const AMIGO_MANUAL_QUESTS_PER_HOUR = 4;
// Amigo potion rule (Raviv, 2026-12-25): after every 3 auto-quests, and
// when the player is attacked, if HP is at 50% or less the system buys a
// potion sized to the player's level (the largest merchant potion
// available at that level) at its gold price and fills HP up to full or
// the potion size. Between potions there is a wait — 10 minutes with
// premium, 30 minutes without (the same wait as manual potion use): if
// a potion was already taken inside the wait, the fill happens as soon
// as the wait ends, as long as HP is still at 50% or less, and while
// waiting the amigo does no auto-quests until HP is at least 50%.
export const AMIGO_POTION_EVERY_QUESTS = 3;
export const AMIGO_POTION_HP_PCT = 50;
export const AMIGO_POTION_WAIT_PREMIUM_MS = 10 * 60_000;
export const AMIGO_POTION_WAIT_MS = 30 * 60_000;
/** Wait between potions for this player at `now` (premium shortens it). */
export function amigoPotionWaitMs(player: Pick<Player, "premiumUntil">, now: number): number {
  return player.premiumUntil > now ? AMIGO_POTION_WAIT_PREMIUM_MS : AMIGO_POTION_WAIT_MS;
}
export const QUEST_POINT_COST = 25;
// Tiger account: from level 25, 2,000 rubies for 10 days. In quests and
// PvP (attack and defense, never clan wars) the tiger adds up to 2 hits
// at 200% of the owner's power, immediately after the owner's 2nd and
// 4th hits, as long as neither fighter has surrendered.
export const TIGER_UNLOCK_LEVEL = 25;
export const TIGER_PRICE_RUBIES = 2000;
export const TIGER_DAYS = 10;
// Item power grows x1.35 per level (attack/defense) instead of x1.5, so
// the jump between levels is gentler; secondary stats (fitness/luck)
// grow x1.15. Speed never scales with level: it comes only from items,
// capped at 50 total, and every 10 speed is one extra hit (max +5).
export const ITEM_STAT_GROWTH = 1.35;
export const SECONDARY_STAT_GROWTH = 1.15;
export const MAX_SPEED = 50;
const SPEED_BONUS: Record<Slot, number[]> = {
  shoes: [2, 4, 6, 8, 10, 12],
  gloves: [0, 1, 2, 3, 4, 6],
  legguards: [0, 1, 2, 3, 4, 6],
  weapon: [0, 0, 1, 2, 3, 4],
  shield: [0, 0, 1, 2, 3, 4],
  armor: [0, 0, 1, 2, 3, 4],
  helmet: [0, 0, 1, 2, 3, 4],
  ring: [0, 0, 1, 2, 3, 4],
};
/** Speed an item of this slot/tier carries. Merchant tier-6 set = 44;
 *  auction items (stronger) can push the total to the 50 cap. */
export function itemSpeedBonus(slot: Slot, tier: number, powerFactor = 1): number {
  const base = SPEED_BONUS[slot][Math.min(5, Math.max(0, tier - 1))] ?? 0;
  return Math.round(base * powerFactor);
}
export const QUEST_XP_MIN = 8;
export const QUEST_XP_MAX = 23;
export const questXp = () => QUEST_XP_MIN + Math.floor(Math.random() * (QUEST_XP_MAX - QUEST_XP_MIN + 1));
// Enchants grow at level 15: elements 5 -> 8, parameters 8 -> 12.
export const enchantValue = (kind: "element" | "stat", level: number) =>
  kind === "element" ? (level >= 15 ? 8 : 5) : level >= 15 ? 12 : 8;
export const systemGift = (level: number) => ({
  gold: 400 + 100 * level,
  questPoints: level === 1 ? 300 : level === 2 ? 400 : level === 3 ? 500 : 600,
});
// Parameter upgrades grow x1.15 per upgrade (was x1.5, which made high
// upgrades cost more than an item). Reaching luck tier 3 (4x level) costs
// ~1.7 quests at level 8, ~5 at level 15 and ~23 at level 25.
export const statUpgradeCost = (count: number) => Math.max(5, Math.round(5 * Math.pow(1.15, count)));
export const hpUpgradeCost = (count: number) => Math.round(100 * Math.pow(1.15, count));

// Luck tiers (Raviv, 2026-12-18): only UPGRADED luck counts — the number
// of luck upgrades bought, never luck from items (or the starting 5).
// Upgraded luck 2x level = tier 1, 3x = tier 2, 4x = tier 3 (max).
// Each tier: +5% to auction item parameters (relevant from level 8,
// when the auction opens; max +15%) and +5% chance of an extra ruby
// on a quest win (max +15%). Leveling up raises the bar, so holding a
// tier means keeping investing in luck.
export function luckTierOf(player: Pick<Player, "level" | "upgradeCounts">): number {
  const upgraded = player.upgradeCounts.luck;
  if (upgraded >= 4 * player.level) return 3;
  if (upgraded >= 3 * player.level) return 2;
  if (upgraded >= 2 * player.level) return 1;
  return 0;
}
export const luckTierAuctionPct = (tier: number) => Math.min(3, Math.max(0, tier)) * 5;
export const luckTierRubyChance = (tier: number) => Math.min(3, Math.max(0, tier)) * 0.05;
/** Luck upgrades still needed for the next tier (0 at the top tier). */
export function luckUpgradesToNextTier(player: Pick<Player, "level" | "upgradeCounts">): number {
  const tier = luckTierOf(player);
  if (tier >= 3) return 0;
  return (tier + 2) * player.level - player.upgradeCounts.luck;
}
/**
 * An auction item as its winner receives it: positive parameters and
 * elemental damage scaled by the winner's luck tier (+5%/+10%/+15%).
 * Speed is never scaled (items only, cap 50) and negative parameters
 * (hammer speed, spear fitness) stay as they are.
 */
export function boostedAuctionItem(item: Item, tier: number): Item {
  const pct = luckTierAuctionPct(tier);
  if (pct <= 0) return item;
  const factor = 1 + pct / 100;
  const stats: Partial<Record<StatId, number>> = {};
  for (const [k, v] of Object.entries(item.stats) as [StatId, number][]) {
    stats[k] = k !== "speed" && v > 0 ? Math.round(v * factor) : v;
  }
  const elemental: Partial<Record<ElementId, number>> = {};
  for (const [k, v] of Object.entries(item.elemental) as [ElementId, number][]) {
    elemental[k] = v > 0 ? Math.round(v * factor) : v;
  }
  return { ...item, stats, elemental, enchants: [...item.enchants] };
}
// Fitness strengthens defense: every 2 fitness cuts 1 point from the
// attacker's base damage, capped at 30% of that base damage. Elemental
// (spell) damage is never touched.
export function fitnessDamageCut(fitness: number, baseDamage: number): number {
  if (fitness <= 0 || baseDamage <= 0) return 0;
  return Math.min(Math.floor(fitness / 2), Math.floor(baseDamage * 0.3));
}
export const weeklyDues = (level: number, role: ClanRole | null) => {
  if (role === "deputy" || role === "leader") return 20000 + Math.max(0, level - 4) * 5000;
  return 10000 + Math.max(0, level - 3) * 5000;
};
// Bots pay their clan dues daily: one seventh of the weekly amount for
// their level and rank, rounded up so seven daily payments always cover
// the full weekly obligation (Raviv, 2026-12-24).
export const dailyClanDues = (level: number, role: ClanRole | null) => Math.ceil(weeklyDues(level, role) / 7);
// Opening a clan costs 300 rubies (Raviv, 2026-12-24), on top of the
// existing rules: from level 4, no admin approval, one clan per 48 hours.
export const CLAN_CREATE_PRICE_RUBIES = 300;
export const clanHelpCost = (nextPercent: number) => (nextPercent === 2 ? 10000 : 15000 + (nextPercent - 3) * 5000);
export const clanSlotCost = (nextSlots: number) => (nextSlots === 5 ? 15000 : nextSlots === 10 ? 30000 : 50000);

const SHORT_SLOT: Record<Slot, string> = {
  weapon: "נשק", shield: "מגן", armor: "שיריון", helmet: "קסדה",
  gloves: "כפפות", legguards: "מגני רגל", shoes: "נעליים", ring: "טבעת",
};
// Item names must match what the picture shows. Set items carry a fixed
// proper name per picture — the motif in the artwork plus its element —
// so an ice armor is never called "burning". Non-set items draw from a
// neutral combinatorial pool with no element, color or animal words, so
// the name cannot contradict the artwork either.
// [masculine, feminine] forms so names agree with the item noun.
// [masculine, feminine, masculine plural, feminine plural]
const NAME_ADJECTIVES: [string, string, string, string][] = [
  ["עתיק", "עתיקה", "עתיקים", "עתיקות"], ["חד", "חדה", "חדים", "חדות"],
  ["כבד", "כבדה", "כבדים", "כבדות"], ["קל", "קלה", "קלים", "קלות"],
  ["מהיר", "מהירה", "מהירים", "מהירות"], ["שקט", "שקטה", "שקטים", "שקטות"],
  ["קדוש", "קדושה", "קדושים", "קדושות"], ["מקולל", "מקוללת", "מקוללים", "מקוללות"],
  ["נשכח", "נשכחת", "נשכחים", "נשכחות"], ["אבוד", "אבודה", "אבודים", "אבודות"],
  ["נסתר", "נסתרת", "נסתרים", "נסתרות"], ["גלוי", "גלויה", "גלויים", "גלויות"],
  ["פראי", "פראית", "פראיים", "פראיות"], ["עדין", "עדינה", "עדינים", "עדינות"],
  ["גס", "גסה", "גסים", "גסות"], ["חלק", "חלקה", "חלקים", "חלקות"],
  ["מחוספס", "מחוספסת", "מחוספסים", "מחוספסות"], ["מבריק", "מבריקה", "מבריקים", "מבריקות"],
  ["זוהר", "זוהרת", "זוהרים", "זוהרות"], ["נוצץ", "נוצצת", "נוצצים", "נוצצות"],
  ["מלוטש", "מלוטשת", "מלוטשים", "מלוטשות"], ["שלם", "שלמה", "שלמים", "שלמות"],
  ["כפול", "כפולה", "כפולים", "כפולות"], ["משולש", "משולשת", "משולשים", "משולשות"],
  ["בודד", "בודדה", "בודדים", "בודדות"], ["תאום", "תאומה", "תאומים", "תאומות"],
  ["ראשון", "ראשונה", "ראשונים", "ראשונות"], ["אחרון", "אחרונה", "אחרונים", "אחרונות"],
  ["נצחי", "נצחית", "נצחיים", "נצחיות"], ["חולף", "חולפת", "חולפים", "חולפות"],
  ["עמוק", "עמוקה", "עמוקים", "עמוקות"], ["גבוה", "גבוהה", "גבוהים", "גבוהות"],
  ["נמוך", "נמוכה", "נמוכים", "נמוכות"], ["רחב", "רחבה", "רחבים", "רחבות"],
  ["צר", "צרה", "צרים", "צרות"], ["ארוך", "ארוכה", "ארוכים", "ארוכות"],
  ["קצר", "קצרה", "קצרים", "קצרות"], ["עבה", "עבה", "עבים", "עבות"],
  ["דק", "דקה", "דקים", "דקות"], ["קשה", "קשה", "קשים", "קשות"],
  ["רך", "רכה", "רכים", "רכות"], ["גמיש", "גמישה", "גמישים", "גמישות"],
];
const NAME_EPITHETS = [
  "של הצללים", "של הירח", "של השמש", "של הכוכבים", "של התהום", "של ההר",
  "של היער", "של הים", "של המדבר", "של האביב", "של הסתיו", "של המלך",
  "של המלכה", "של האביר", "של המכשפה", "של הנביא", "של הגנב", "של הצייד",
  "של השומר", "של הנודד", "של החולם", "של האילם", "של העיוור",
];
const NAME_SHORT = ["צל", "רוח", "אבן", "ברזל"];
// Proper name of every set picture, matching its motif and element.
export const SET_ITEM_NAMES: Record<string, string> = {
  "fire-sword": "חרב דרקון האש",
  "ice-bow": "קשת קרח האוקיינוס",
  "lightning-spear": "כידון סופת הברקים",
  "poison-dagger": "פיגיון גולגולת הרעל",
  "fire-shield": "מגן להבת הפניקס",
  "ice-pearl-armor": "שיריון פנינת האוקיינוס",
  "ice-wolf-helmet": "קסדת זאב הקרח",
  "fire-lion-ring": "טבעת אריה הלהבה",
  "poison-snake-gloves": "כפפות נחש הרעל",
  "fire-bat-shoes": "נעלי עטלף האש",
  "lightning-moon-flail": "מורג ירח הסערה",
  "ice-shield": "מגן יהלום הקרח",
  "lightning-hammer": "פטיש סופת הברקים",
  "poison-shuriken": "כוכבי רעל הנחש",
  "ice-armor": "שיריון קרח האוקיינוס",
  "lightning-sun-helmet": "קסדת שמש הברקים",
  "fire-bat-axe": "גרזן עטלף האש",
  "poison-snake-shield": "מגן נחש הרעל",
  "lightning-armor": "שיריון ספיר הברקים",
  "fire-sun-gloves": "כפפות שמש הלהבה",
  "ice-amethyst-shoes": "נעלי אמטיסט הקרח",
  "fire-dragon-legguards": "מגני רגל דרקון האש",
  "ice-ring": "טבעת גביש הקרח",
  "fire-phoenix-helmet": "קסדת להבת הפניקס",
  "ice-spear": "כידון קרח האוקיינוס",
  "lightning-bow": "קשת סופת הברקים",
  "poison-skull-armor": "שיריון גולגולת הרעל",
  "lightning-eagle-shield": "מגן נשר הסערה",
  "lightning-moon-dagger": "פיגיון ירח הברק",
  "lightning-copper-hammer": "פטיש נחושת הסערה",
  "poison-snake-ring": "טבעת נחש הרעל",
  "fire-bat-armor": "שיריון עטלף האש",
  "ice-pearl-helmet": "קסדת פנינת האוקיינוס",
  "ice-pearl-gloves": "כפפות פנינת האוקיינוס",
  "ice-pearl-legguards": "מגני רגל האוקיינוס",
  "ice-pearl-ring": "טבעת פנינת האוקיינוס",
  "lightning-storm-armor": "שיריון סופת הברקים",
  "lightning-storm-shield": "מגן ענן הסערה",
  "lightning-storm-gloves": "כפפות סופת הברקים",
  "lightning-storm-shoes": "נעלי סופת הברקים",
  "poison-snake-helmet": "קסדת נחש הרעל",
  "poison-snake-armor": "שיריון נחש הרעל",
  "poison-snake-shoes": "נעלי נחש הרעל",
  "poison-emerald-ring": "טבעת אמרלד הנחש",
  "lightning-storm-legguards": "מגני רגל סופת הברקים",
  "lightning-storm-ring": "טבעת ספיר הברקים",
  "poison-snake-legguards": "מגני רגל נחש הרעל",
  // New 4-piece sets (Raviv's 4x4 sheet, 2026-12-18): royal lion,
  // shadow wolf, phoenix, ice diamond.
  "lion-helmet": "קסדת האריה המלכותי",
  "lion-armor": "שיריון האריה המלכותי",
  "lion-shield": "מגן האריה המלכותי",
  "lion-ring": "טבעת האריה המלכותי",
  "shadow-wolf-sword": "חרב זאב הצל",
  "shadow-wolf-gloves": "כפפות זאב הצל",
  "shadow-wolf-shoes": "נעלי זאב הצל",
  "shadow-wolf-legguards": "מגני רגל זאב הצל",
  "phoenix-bow": "קשת עוף החול",
  "phoenix-helmet": "קסדת עוף החול",
  "phoenix-gloves": "כפפות עוף החול",
  "phoenix-shoes": "נעלי עוף החול",
  "ice-diamond-axe": "גרזן יהלום הקרח",
  "ice-diamond-armor": "שיריון יהלום הקרח",
  "ice-diamond-legguards": "מגני רגל יהלום הקרח",
  "ice-diamond-ring": "טבעת יהלום הקרח",
};
const SET_NAME_FALLBACK: Record<SetId, [string, string]> = {
  fire: ["בוער", "בוערת"], ice: ["קפוא", "קפואה"],
  poison: ["מורעל", "מורעלת"], lightning: ["מחושמל", "מחושמלת"],
  lion: ["מלכותי", "מלכותית"], shadowWolf: ["של הצל", "של הצל"],
  phoenix: ["בוער", "בוערת"], iceDiamond: ["קפוא", "קפואה"],
};
/**
 * Item name matching its picture. Set items (imageKey/setId given) get the
 * proper name of their artwork; other items get a neutral combinatorial
 * name. `seedKey` identifies the batch (merchant seed + level + slot, or
 * the item id); within a batch the tier offsets the word choice so the 6
 * merchant items of a category never share a name.
 */
export function itemName(
  slot: Slot, tier: number, weaponType?: string, seedKey = "",
  setId?: SetId, imageKey?: string,
): string {
  const base = slot === "weapon" && weaponType ? weaponType : SHORT_SLOT[slot];
  const feminine = ["חרב", "קסדה", "טבעת", "כפפות", "נעליים", "חץ וקשת"].includes(base);
  const plural = ["כפפות", "נעליים", "מגני רגל"].includes(base);
  if (imageKey && SET_ITEM_NAMES[imageKey]) return SET_ITEM_NAMES[imageKey];
  if (setId) return `${base} ${SET_NAME_FALLBACK[setId][feminine ? 1 : 0]}`;
  const h = hashCode(`${seedKey}|${slot}|${base}`);
  const offset = Math.max(0, tier - 1);
  const fits = (word: string) => base.length + 1 + word.length <= 17;
  const form = plural ? (feminine ? 3 : 2) : (feminine ? 1 : 0);
  const adjectives = NAME_ADJECTIVES.map((forms) => forms[form] ?? forms[0]).filter(fits);
  const epithets = NAME_EPITHETS.filter(fits);
  const useEpithet = epithets.length >= 12 && (h + offset) % 3 === 2;
  if (useEpithet) {
    const word = epithets[(h + offset * 5) % epithets.length] ?? epithets[0] ?? "";
    return `${base} ${word}`;
  }
  if (adjectives.length >= 12) {
    const word = adjectives[(h + offset * 7) % adjectives.length] ?? adjectives[0] ?? "";
    return `${base} ${word}`;
  }
  const word = NAME_SHORT[(h + offset * 3) % NAME_SHORT.length] ?? "צל";
  return `${base} ${word}`;
}

// Level-1 merchant ladders exactly as specified; higher levels scale x1.5 per level.
const LADDERS: Record<Slot, Partial<Record<StatId, number>>[]> = {
  weapon: [4, 11, 18, 25, 32, 39].map((v) => ({ attack: v })),
  shield: [4, 11, 18, 25, 32, 39].map((v) => ({ defense: v })),
  armor: [3, 8, 13, 18, 23, 28].map((v) => ({ defense: v })),
  helmet: [3, 8, 13, 18, 23, 28].map((v) => ({ defense: v })),
  gloves: [5, 8, 11, 14, 17, 20].map((v) => ({ defense: v })),
  legguards: [[4, 2], [11, 5], [18, 8], [25, 11], [32, 14], [39, 17]].map(([d, f]) => ({ defense: d, fitness: f })),
  shoes: [[3, 2], [8, 4], [13, 6], [18, 8], [23, 10], [28, 12]].map(([l, s]) => ({ luck: l, speed: s })),
  ring: [[5, 2], [8, 5], [11, 8], [14, 11], [17, 14], [20, 17]].map(([a, l]) => ({ attack: a, luck: l })),
};
// Merchant prices in units of average quest gold. Top tier = 2.4 quests,
// i.e. 20% cheaper than an auction lot (~3 quests), and weaker. Most
// merchant items cost gold only (no rubies).
const TIER_PRICE_FACTOR = [0.35, 0.7, 1.1, 1.5, 1.95, 2.4, 3.0, 3.7, 4.5];

export function hashCode(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
export function enchantSlotsFor(seedKey: string): number {
  const r = (hashCode(seedKey) % 1000) / 1000;
  if (r >= 0.7) return 0;
  return r < 0.14 ? 2 : 1; // 70% can attach; of those 20% get 2 slots
}

// The enchant-slot counter shown to the player is used / total, where a
// built-in elemental bonus the item arrives with already occupies a
// slot (Raviv, 2026-12-25: an item with lightning +8 and one slot
// reads 1/1, not 0/1; no bonus with one slot reads 0/1; one bonus with
// two slots reads 1/2). This matches the server attach rule that the
// number of bonus types may not exceed the slots. The total is at
// least the used count, because owning the item raises its slots to
// cover its built-in bonus (fixEnchantSlots).
export function enchantSlotCounter(item: Pick<Item, "elemental" | "enchants" | "enchantSlots">): { used: number; total: number } {
  const types = new Set<string>();
  for (const [k, v] of Object.entries(item.elemental)) if (v) types.add(`el-${k}`);
  for (const e of item.enchants) types.add(`${e.kind}-${e.key}`);
  const used = Math.max(item.enchants.length, types.size);
  return { used, total: Math.max(item.enchantSlots, used) };
}

// Item sets (Raviv's two 4x4 sheets, 32 items, completed 2026-12-18 with a
// 4x3 sheet of 12 plus 3 extra pieces): four elemental sets covering all
// 8 equipment slots. A newer 4x4 sheet (2026-12-18) adds four 4-piece
// sets: royal lion, shadow wolf, phoenix and ice diamond. Equipping half
// a set gives +5% to those items' parameters; a full set gives +10% and
// extra elemental damage of the set's element. Set items appear at the
// merchant gradually: early on most offers are non-set items, and more
// pieces of the same (featured) set show up as the player levels.
export const SETS: Record<SetId, { name: string; element: ElementId; pieces: number }> = {
  fire: { name: "סט להבת הפניקס", element: "fire", pieces: 8 },
  ice: { name: "סט קרח האוקיינוס", element: "ice", pieces: 8 },
  lightning: { name: "סט סופת הברקים", element: "lightning", pieces: 8 },
  poison: { name: "סט רעל הנחש", element: "poison", pieces: 8 },
  lion: { name: "סט האריה המלכותי", element: "lightning", pieces: 4 },
  shadowWolf: { name: "סט זאב הצל", element: "poison", pieces: 4 },
  phoenix: { name: "סט עוף החול", element: "fire", pieces: 4 },
  iceDiamond: { name: "סט יהלום הקרח", element: "ice", pieces: 4 },
};
export const SET_IDS = Object.keys(SETS) as SetId[];
export interface SetCatalogEntry { imageKey: string; setId: SetId; slot: Slot; weaponType?: string }
export const SET_CATALOG: SetCatalogEntry[] = [
  { imageKey: "fire-sword", setId: "fire", slot: "weapon", weaponType: "חרב" },
  { imageKey: "ice-bow", setId: "ice", slot: "weapon", weaponType: "חץ וקשת" },
  { imageKey: "lightning-spear", setId: "lightning", slot: "weapon", weaponType: "כידון" },
  { imageKey: "poison-dagger", setId: "poison", slot: "weapon", weaponType: "פיגיון" },
  { imageKey: "fire-shield", setId: "fire", slot: "shield" },
  { imageKey: "ice-pearl-armor", setId: "ice", slot: "armor" },
  { imageKey: "ice-wolf-helmet", setId: "ice", slot: "helmet" },
  { imageKey: "fire-lion-ring", setId: "fire", slot: "ring" },
  { imageKey: "poison-snake-gloves", setId: "poison", slot: "gloves" },
  { imageKey: "fire-bat-shoes", setId: "fire", slot: "shoes" },
  { imageKey: "lightning-moon-flail", setId: "lightning", slot: "weapon", weaponType: "מורג" },
  { imageKey: "ice-shield", setId: "ice", slot: "shield" },
  { imageKey: "lightning-hammer", setId: "lightning", slot: "weapon", weaponType: "פטיש" },
  { imageKey: "poison-shuriken", setId: "poison", slot: "weapon", weaponType: "כוכבי נינג'ה" },
  { imageKey: "ice-armor", setId: "ice", slot: "armor" },
  { imageKey: "lightning-sun-helmet", setId: "lightning", slot: "helmet" },
  { imageKey: "fire-bat-axe", setId: "fire", slot: "weapon", weaponType: "גרזן" },
  { imageKey: "poison-snake-shield", setId: "poison", slot: "shield" },
  { imageKey: "lightning-armor", setId: "lightning", slot: "armor" },
  { imageKey: "fire-sun-gloves", setId: "fire", slot: "gloves" },
  { imageKey: "ice-amethyst-shoes", setId: "ice", slot: "shoes" },
  { imageKey: "fire-dragon-legguards", setId: "fire", slot: "legguards" },
  { imageKey: "ice-ring", setId: "ice", slot: "ring" },
  { imageKey: "fire-phoenix-helmet", setId: "fire", slot: "helmet" },
  { imageKey: "ice-spear", setId: "ice", slot: "weapon", weaponType: "כידון" },
  { imageKey: "lightning-bow", setId: "lightning", slot: "weapon", weaponType: "חץ וקשת" },
  { imageKey: "poison-skull-armor", setId: "poison", slot: "armor" },
  { imageKey: "lightning-eagle-shield", setId: "lightning", slot: "shield" },
  { imageKey: "lightning-moon-dagger", setId: "lightning", slot: "weapon", weaponType: "פיגיון" },
  { imageKey: "lightning-copper-hammer", setId: "lightning", slot: "weapon", weaponType: "פטיש" },
  { imageKey: "poison-snake-ring", setId: "poison", slot: "ring" },
  { imageKey: "fire-bat-armor", setId: "fire", slot: "armor" },
  // Completion sheet (4x3): ice helmet/gloves/legguards/ring,
  // lightning armor/shield/gloves/shoes, poison helmet/armor/shoes/ring.
  { imageKey: "ice-pearl-helmet", setId: "ice", slot: "helmet" },
  { imageKey: "ice-pearl-gloves", setId: "ice", slot: "gloves" },
  { imageKey: "ice-pearl-legguards", setId: "ice", slot: "legguards" },
  { imageKey: "ice-pearl-ring", setId: "ice", slot: "ring" },
  { imageKey: "lightning-storm-armor", setId: "lightning", slot: "armor" },
  { imageKey: "lightning-storm-shield", setId: "lightning", slot: "shield" },
  { imageKey: "lightning-storm-gloves", setId: "lightning", slot: "gloves" },
  { imageKey: "lightning-storm-shoes", setId: "lightning", slot: "shoes" },
  { imageKey: "poison-snake-helmet", setId: "poison", slot: "helmet" },
  { imageKey: "poison-snake-armor", setId: "poison", slot: "armor" },
  { imageKey: "poison-snake-shoes", setId: "poison", slot: "shoes" },
  { imageKey: "poison-emerald-ring", setId: "poison", slot: "ring" },
  // The completion sheet alone left lightning without legguards/ring and
  // poison without legguards; these three pieces close the last gaps so
  // all four sets cover the 8 slots and can reach the 8-piece bonus.
  { imageKey: "lightning-storm-legguards", setId: "lightning", slot: "legguards" },
  { imageKey: "lightning-storm-ring", setId: "lightning", slot: "ring" },
  { imageKey: "poison-snake-legguards", setId: "poison", slot: "legguards" },
  // New 4-piece sets (4x4 sheet, 2026-12-18): royal lion (helmet, armor,
  // shield, ring), shadow wolf (sword, gloves, shoes, legguards),
  // phoenix (bow, helmet, gloves, shoes), ice diamond (axe, armor,
  // legguards, ring).
  { imageKey: "lion-helmet", setId: "lion", slot: "helmet" },
  { imageKey: "lion-armor", setId: "lion", slot: "armor" },
  { imageKey: "lion-shield", setId: "lion", slot: "shield" },
  { imageKey: "lion-ring", setId: "lion", slot: "ring" },
  { imageKey: "shadow-wolf-sword", setId: "shadowWolf", slot: "weapon", weaponType: "חרב" },
  { imageKey: "shadow-wolf-gloves", setId: "shadowWolf", slot: "gloves" },
  { imageKey: "shadow-wolf-shoes", setId: "shadowWolf", slot: "shoes" },
  { imageKey: "shadow-wolf-legguards", setId: "shadowWolf", slot: "legguards" },
  { imageKey: "phoenix-bow", setId: "phoenix", slot: "weapon", weaponType: "חץ וקשת" },
  { imageKey: "phoenix-helmet", setId: "phoenix", slot: "helmet" },
  { imageKey: "phoenix-gloves", setId: "phoenix", slot: "gloves" },
  { imageKey: "phoenix-shoes", setId: "phoenix", slot: "shoes" },
  { imageKey: "ice-diamond-axe", setId: "iceDiamond", slot: "weapon", weaponType: "גרזן" },
  { imageKey: "ice-diamond-armor", setId: "iceDiamond", slot: "armor" },
  { imageKey: "ice-diamond-legguards", setId: "iceDiamond", slot: "legguards" },
  { imageKey: "ice-diamond-ring", setId: "iceDiamond", slot: "ring" },
];
export const setItemsForSlot = (slot: Slot) => SET_CATALOG.filter((e) => e.slot === slot);
/** Half a set equipped = +5% to its items; a full set = +10%. */
export function setBonusPct(equippedCount: number, setId?: SetId): number {
  const pieces = setId ? SETS[setId].pieces : 8;
  return equippedCount >= pieces ? 10 : equippedCount >= Math.ceil(pieces / 2) ? 5 : 0;
}
export const SET_ELEMENTAL_BONUS_8 = 16;
export function equippedSetCounts(player: Player): Record<SetId, number> {
  const counts = Object.fromEntries(SET_IDS.map((id) => [id, 0])) as Record<SetId, number>;
  for (const slot of SLOTS) {
    const item = player.inventory.find((i) => i.id === player.equipment[slot]);
    if (item?.setId) counts[item.setId] += 1;
  }
  return counts;
}

export interface MerchantOffer extends Item { offerKey: string }
/**
 * How many of the 6 merchant offers in a category are set items.
 * Early on most offers are varied non-set items (1 of 6 at level 1);
 * more set pieces appear gradually as the player levels, up to all 6
 * from level 11. Each merchant refresh features one set, so the set
 * pieces on offer across categories tend to belong to the same set and
 * collecting it becomes possible over time.
 */
export const merchantSetOfferCount = (level: number) =>
  Math.min(6, 1 + Math.floor((Math.max(1, level) - 1) / 2));
export function merchantSetPlan(level: number, slot: Slot, seed: number): (SetCatalogEntry | undefined)[] {
  const candidates = setItemsForSlot(slot);
  const featured = SET_IDS[hashCode(`featured-set-${seed}`) % SET_IDS.length];
  const ordered = [...candidates].sort((a, b) => {
    const fa = a.setId === featured ? 0 : 1;
    const fb = b.setId === featured ? 0 : 1;
    if (fa !== fb) return fa - fb;
    return hashCode(`setord-${seed}-${level}-${slot}-${a.imageKey}`)
      - hashCode(`setord-${seed}-${level}-${slot}-${b.imageKey}`);
  });
  // Distinct weapon types first, so the 6 weapons never repeat a type.
  const distinctFirst: SetCatalogEntry[] = [];
  for (const e of ordered) {
    if (!distinctFirst.some((d) => d.weaponType && d.weaponType === e.weaponType)) distinctFirst.push(e);
  }
  for (const e of ordered) if (!distinctFirst.includes(e)) distinctFirst.push(e);
  const setTierCount = Math.min(merchantSetOfferCount(level), candidates.length);
  const firstSetTier = hashCode(`set-${seed}-${level}-${slot}`) % 6;
  const plan: (SetCatalogEntry | undefined)[] = Array.from({ length: 6 }, () => undefined);
  for (let i = 0; i < setTierCount; i++) {
    plan[(firstSetTier + i) % 6] = distinctFirst[i];
  }
  return plan;
}
export function merchantOffer(
  level: number, slot: Slot, tier: number, seed: number,
  masteryAttackBonus: number, masteryDefenseBonus: number, luck: number,
): MerchantOffer {
  const scale = Math.pow(ITEM_STAT_GROWTH, level - 1);
  const secondaryScale = Math.pow(SECONDARY_STAT_GROWTH, level - 1);
  const ladder = LADDERS[slot][Math.min(5, tier - 1)] ?? {};
  const stats: Partial<Record<StatId, number>> = {};
  for (const [k, v] of Object.entries(ladder) as [StatId, number][]) {
    if (k === "speed") continue; // speed comes from the slot/tier table only
    let val = Math.round(v * (k === "fitness" || k === "luck" ? secondaryScale : scale));
    if (k === "attack") val += masteryAttackBonus;
    if (k === "defense") val += masteryDefenseBonus;
    stats[k] = val;
  }
  const speedBonus = itemSpeedBonus(slot, tier);
  if (speedBonus > 0) stats.speed = speedBonus;
  // The 6 weapons on offer are always 6 different weapon types, so no two
  // items in the category share a picture.
  if (slot === "ring" && level >= 15) stats.fitness = 2 + (tier - 1) * 2;
  // Set-item selection first, so the final weapon type drives the penalties.
  // Set pieces appear gradually with level (see merchantSetPlan); the rest
  // are varied non-set items. The 6 weapons always keep distinct types:
  // non-set weapons draw from the types the set pieces did not take.
  const plan = merchantSetPlan(level, slot, seed);
  const setEntry = plan[tier - 1];
  let weaponType: string | undefined;
  if (slot === "weapon") {
    if (setEntry?.weaponType) {
      weaponType = setEntry.weaponType;
    } else {
      const taken = new Set(plan.map((e) => e?.weaponType).filter(Boolean));
      const free = WEAPON_TYPES.filter((t) => !taken.has(t));
      const nonSetIndex = plan.slice(0, tier - 1).filter((e) => !e).length;
      const start = hashCode(`${seed}-${level}-weapon`) % Math.max(1, free.length);
      weaponType = free[(start + nonSetIndex) % Math.max(1, free.length)]
        ?? WEAPON_TYPES[(hashCode(`${seed}-${level}-weapon`) + (tier - 1) * 3) % WEAPON_TYPES.length];
    }
  }
  if (weaponType === "כידון") stats.fitness = (stats.fitness ?? 0) - Math.max(2, Math.round(3 * secondaryScale));
  if (weaponType === "פטיש") stats.speed = -(3 + tier); // hammer is always slow
  // Luck occasionally surfaces a stronger, pricier piece.
  const lucky = luck >= 10 && hashCode(`luck-${seed}-${level}-${slot}-${tier}`) % 17 === 0;
  if (lucky) {
    for (const k of Object.keys(stats) as StatId[]) {
      stats[k] = k === "speed"
        ? Math.min(15, Math.round((stats[k] ?? 0) * 1.35))
        : Math.round((stats[k] ?? 0) * 1.35);
    }
  }
  let priceGold = Math.round(avgQuestGold(level) * (TIER_PRICE_FACTOR[tier - 1] ?? 1) * (lucky ? 1.6 : 1));
  const offerKey = `m-${seed}-${level}-${slot}-${tier}`;
  // From level 25 merchant items are stronger: +5% stats, +5..10 elemental damage;
  // 30% of them also cost 5..30 rubies on top of gold, 70% gold only.
  let priceRubies = 0;
  const elemental: Partial<Record<ElementId, number>> = {};
  if (level >= 25) {
    for (const k of Object.keys(stats) as StatId[]) {
      if (k !== "speed") stats[k] = Math.round((stats[k] ?? 0) * 1.05);
    }
    const elements: ElementId[] = ["fire", "ice", "poison", "lightning"];
    const el = elements[hashCode(`el-${offerKey}`) % 4] ?? "fire";
    elemental[el] = 5 + (hashCode(`elv-${offerKey}`) % 6);
    if (hashCode(`ruby-${offerKey}`) % 100 < 30) {
      priceRubies = 5 + (hashCode(`rubyv-${offerKey}`) % 26);
    }
  }
  // Set pieces appear gradually with level (1 of 6 at level 1, all 6 from
  // level 11), mostly from one featured set per refresh, always with
  // different pictures — no duplicate image in a category, and weapons
  // keep distinct weapon types. Set items carry their set's elemental
  // damage.
  if (setEntry) {
    const el = SETS[setEntry.setId].element;
    elemental[el] = (elemental[el] ?? 0) + 2 + tier;
    priceGold = Math.round(priceGold * 1.15);
  }
  const finalWeaponType = weaponType;
  return {
    id: offerKey, offerKey,
    name: itemName(slot, tier, finalWeaponType, `${seed}-${level}-${slot}`, setEntry?.setId, setEntry?.imageKey),
    slot, level, tier, source: "merchant", weaponType: finalWeaponType,
    stats, elemental, priceGold, priceRubies, purchasedAt: 0,
    enchantSlots: enchantSlotsFor(offerKey), enchants: [],
    setId: setEntry?.setId, imageKey: setEntry?.imageKey,
  };
}

export function makeItem(
  id: string, slot: Slot, level: number, tier: number, source: ItemSource, now: number,
  powerFactor = 1,
): Item {
  const scale = Math.pow(ITEM_STAT_GROWTH, level - 1) * powerFactor;
  const secondaryScale = Math.pow(SECONDARY_STAT_GROWTH, level - 1) * powerFactor;
  const ladder = LADDERS[slot][Math.min(5, Math.max(0, tier - 1))] ?? {};
  const stats: Partial<Record<StatId, number>> = {};
  for (const [k, v] of Object.entries(ladder) as [StatId, number][]) {
    if (k === "speed") continue;
    stats[k] = Math.max(1, Math.round(v * (k === "fitness" || k === "luck" ? secondaryScale : scale)));
  }
  const speedBonus = itemSpeedBonus(slot, tier, powerFactor);
  if (speedBonus > 0) stats.speed = speedBonus;
  if (slot === "ring" && level >= 15) stats.fitness = Math.round((2 + (Math.min(6, tier) - 1) * 2) * powerFactor);
  const candidates = setItemsForSlot(slot);
  // Quest/gift/auction items are mostly non-set early on; the set chance
  // grows gradually with level (7% at level 1, up to 35% from level 15).
  const setChance = Math.min(35, 5 + level * 2);
  const setEntry = candidates.length && hashCode(`set-${id}`) % 100 < setChance
    ? candidates[hashCode(id) % candidates.length]
    : undefined;
  const weaponType = slot === "weapon"
    ? setEntry?.weaponType ?? WEAPON_TYPES[hashCode(id) % WEAPON_TYPES.length]
    : undefined;
  if (weaponType === "כידון") stats.fitness = (stats.fitness ?? 0) - Math.max(2, Math.round(3 * secondaryScale));
  if (weaponType === "פטיש") stats.speed = -Math.round((3 + tier) * powerFactor);
  const elemental: Partial<Record<ElementId, number>> = {};
  if (setEntry) elemental[SETS[setEntry.setId].element] = Math.round((2 + tier) * powerFactor);
  return {
    id, name: itemName(slot, tier, weaponType, id, setEntry?.setId, setEntry?.imageKey), slot, level, tier, source, weaponType,
    stats, elemental, setId: setEntry?.setId, imageKey: setEntry?.imageKey,
    priceGold: Math.round(avgQuestGold(level) * (TIER_PRICE_FACTOR[Math.min(8, tier - 1)] ?? 1) * powerFactor),
    purchasedAt: now, enchantSlots: enchantSlotsFor(id), enchants: [],
  };
}

export function itemStatTotal(item: Item): number {
  let total = 0;
  for (const v of Object.values(item.stats)) total += v ?? 0;
  for (const e of item.enchants) if (e.kind !== "card") total += e.value;
  for (const v of Object.values(item.elemental)) total += v ?? 0;
  return total;
}

export interface EffectiveStats {
  attack: number; defense: number; fitness: number; luck: number; speed: number;
  attackMastery: number; defenseMastery: number;
  elemental: Record<ElementId, number>; elementalTotal: number;
  cardDefense: Record<ElementId, number>;
  itemBonus: Record<StatId, number>;
  totalPower: number;
  setCounts: Record<SetId, number>;
}
export function effectiveStats(player: Player, clanHelpPercent = 0): EffectiveStats {
  const itemBonus: Record<StatId, number> = {
    attack: 0, defense: 0, fitness: 0, luck: 0, speed: 0, attackMastery: 0, defenseMastery: 0,
  };
  const elemental: Record<ElementId, number> = { fire: 0, ice: 0, poison: 0, lightning: 0 };
  const cardDefense: Record<ElementId, number> = { fire: 0, ice: 0, poison: 0, lightning: 0 };
  const setCounts = equippedSetCounts(player);
  for (const slot of SLOTS) {
    const itemId = player.equipment[slot];
    if (!itemId) continue;
    const item = player.inventory.find((i) => i.id === itemId);
    if (!item) continue;
    // Set bonus: half a set equipped +5% to those items' parameters,
    // a full set +10% (positive values only; enchants are not scaled).
    const pct = item.setId ? setBonusPct(setCounts[item.setId], item.setId) : 0;
    const scaled = (v: number) => (v > 0 && pct > 0 ? Math.round(v * (1 + pct / 100)) : v);
    for (const [k, v] of Object.entries(item.stats) as [StatId, number][]) itemBonus[k] += scaled(v);
    for (const [k, v] of Object.entries(item.elemental) as [ElementId, number][]) elemental[k] += scaled(v);
    for (const e of item.enchants) {
      if (e.kind === "element") elemental[e.key as ElementId] += e.value;
      else if (e.kind === "card") cardDefense[e.key as ElementId] += e.value;
      else if (e.key !== "speed") itemBonus[e.key as StatId] += e.value;
      // No speed enchant exists: speed comes only from the items themselves.
    }
  }
  let attack = player.baseStats.attack + itemBonus.attack;
  let defense = player.baseStats.defense + itemBonus.defense;
  if (player.classId === "werewolf") attack = Math.round(attack * 1.1);
  if (player.classId === "warrior") defense = Math.round(defense * 1.1);
  if (clanHelpPercent > 0) {
    attack = Math.round(attack * (1 + clanHelpPercent / 100));
    if (player.clanRole === "leader" || player.clanRole === "deputy") {
      defense = Math.round(defense * (1 + clanHelpPercent / 100));
    }
  }
  // Full set equipped: extra elemental damage of the set's element.
  for (const setId of SET_IDS) {
    if (setCounts[setId] >= SETS[setId].pieces) elemental[SETS[setId].element] += SET_ELEMENTAL_BONUS_8;
  }
  const speed = Math.min(MAX_SPEED, Math.max(0, itemBonus.speed)); // items only, cap 50
  const elementalTotal = elemental.fire + elemental.ice + elemental.poison + elemental.lightning;
  return {
    attack, defense,
    fitness: player.baseStats.fitness + itemBonus.fitness,
    luck: player.baseStats.luck + itemBonus.luck,
    speed,
    attackMastery: player.baseStats.attackMastery + itemBonus.attackMastery,
    defenseMastery: player.baseStats.defenseMastery + itemBonus.defenseMastery,
    elemental, elementalTotal,
    cardDefense: {
      fire: Math.min(75, cardDefense.fire), ice: Math.min(75, cardDefense.ice),
      poison: Math.min(75, cardDefense.poison), lightning: Math.min(75, cardDefense.lightning),
    },
    itemBonus,
    setCounts,
    totalPower: Math.round(attack + defense + elementalTotal / 2),
  };
}

/** Defense cards owned for one element: loose in the bag + attached to items. */
export function cardCount(player: Player, element: ElementId): number {
  let count = player.looseEnchants.filter((e) => e.kind === "card" && e.key === element).length;
  for (const item of player.inventory) {
    count += item.enchants.filter((e) => e.kind === "card" && e.key === element).length;
  }
  return count;
}

export function israelDayKey(now: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}
export function formatTime(at: number): string {
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(at));
}
export const fmt = (n: number) => Math.floor(n).toLocaleString("he-IL");
