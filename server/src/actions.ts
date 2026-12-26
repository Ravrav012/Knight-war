import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import {
AMIGO_DAYS, AMIGO_PRICE_RUBIES, AMIGO_QUESTS_PER_HOUR, AMIGO_QUEST_POINTS_FLOOR,
AMIGO_QUEST_POINTS_PER_HOUR, AMIGO_AUTO_QUEST_MIN_HP_PCT, AMIGO_MANUAL_QUESTS_PER_HOUR, AMIGO_POTION_EVERY_QUESTS, AMIGO_POTION_HP_PCT, amigoPotionWaitMs, BOT_NAMES, CARD_DEFENSE_PCT, CARD_MAX_PER_ELEMENT, CARD_PRICE_RUBIES, CARD_UNLOCK_LEVEL, CLAN_CREATE_PRICE_RUBIES,
QUEST_POINT_COST, TIGER_DAYS, TIGER_PRICE_RUBIES, TIGER_UNLOCK_LEVEL,
CLASSES, ELEMENT_NAMES, POTIONS, QUEST_SITES, QUEST_IMAGE_VARIANTS, SLOTS, SLOT_NAMES, SPELLS, STAT_NAMES,
attachedSellRubies, avgQuestGold, boostedAuctionItem, cardCount, clanHelpCost, clanSlotCost, effectiveStats, enchantValue, fitnessDamageCut, fmt, israelDayKey, luckTierAuctionPct, luckTierOf, luckTierRubyChance, questXp,
itemName, itemStatTotal, makeItem, merchantOffer, statUpgradeCost, hpUpgradeCost, systemGift, weeklyDues, dailyClanDues,
xpForLevel, ATTACKS_OPEN_AT, attackLimitBlock, ATTACK_SAME_TARGET_COOLDOWN_MS,
BANK_DEPOSIT_COOLDOWN_MS, bankDepositQuote, STAT_UPGRADE_UNDO_MS,
MERCHANT_FULL_REFUND_LIMIT, MERCHANT_PARTIAL_GOLD_PCT, MERCHANT_PARTIAL_RUBY_PCT,
MERCHANT_REFUND_WINDOW_MS, merchantRefundQuote,
type BattleLog, type Clan, type ClassId, type ElementId, type Enchant,
type GameState, type Item, type MessageCategory, type Player,
type Slot, type SpellId, type StatId, type UpgradeableStat,
} from "./shared";

const HOUR = 3600_000;
const DAY = 24 * HOUR;
let uidCounter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++uidCounter).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));

// Bot attacks are scheduled once per Israel calendar day at a random time.
// The next day's random time is also constrained to be at least 12 hours
// after the bot's previous attack, so attacks never happen at fixed hours
// and never bunch up across midnight.
function israelMidnight(dayKey: string): number {
  const [year = 1970, month = 1, day = 1] = dayKey.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  let guess = targetUtc;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const zonedAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
    const nextGuess = targetUtc - (zonedAsUtc - guess);
    if (nextGuess === guess) break;
    guess = nextGuess;
  }
  return guess;
}
function nextIsraelMidnight(at: number): number {
  const dayStart = israelMidnight(israelDayKey(at));
  // +36h always lands on the next Israel calendar date, including DST days.
  return israelMidnight(israelDayKey(dayStart + 36 * HOUR));
}
function randomTimeBetween(start: number, end: number): number {
  if (end <= start) return start;
  return Math.floor(rand(start, end));
}
function initialBotAttackAt(now: number): number {
  const dayEnd = nextIsraelMidnight(now);
  const earliest = now + 15 * 60_000;
  if (dayEnd - earliest >= HOUR) return randomTimeBetween(earliest, dayEnd - 60_000);
  const tomorrowEnd = nextIsraelMidnight(dayEnd + 1);
  return randomTimeBetween(dayEnd, tomorrowEnd - 60_000);
}

const stateResponse = z.object({
  state: z.custom<GameState>((v) => typeof v === "object" && v !== null),
  serverNow: z.number(),
  notice: z.string().nullable(),
  battle: z.custom<BattleLog | null>((v) => v === null || typeof v === "object"),
});

function emptyEquipment(): Record<Slot, string | null> {
  return { weapon: null, shield: null, armor: null, helmet: null, gloves: null, legguards: null, shoes: null, ring: null };
}
function newPlayer(id: string, name: string, classId: ClassId, isBot: boolean, now: number): Player {
  return {
    id, name, classId, isBot, level: 1, xp: 0,
    gold: isBot ? randInt(300, 900) : 600, bankGold: 0, bankLastDepositAt: 0,
    rubies: isBot ? randInt(10, 60) : 30,
    mana: isBot ? randInt(50, 300) : 150, questPoints: isBot ? randInt(200, 700) : 400,
    hp: 100, maxHp: 100,
    baseStats: { attack: 10, defense: 10, fitness: 5, luck: 5, speed: 0, attackMastery: 0, defenseMastery: 0 }, // speed: items only
    upgradeCounts: { attack: 0, defense: 0, fitness: 0, luck: 0, speed: 0, attackMastery: 0, defenseMastery: 0 },
    hpUpgrades: 0, statUpgradeUndo: {}, equipment: emptyEquipment(), inventory: [], looseEnchants: [], potions: {},
    wins: 0, losses: 0, attackWins: 0, defenseWins: 0, goldEarned: 0, goldLost: 0,
    questsDone: 0, questsWon: 0, questsToday: 0, questDayKey: israelDayKey(now),
    createdAt: now, lastAccrualAt: now, nextGiftAt: now + 12 * HOUR,
    premiumUntil: 0, premiumTokens: 0,
    spells: {
      invisible: { until: 0, cooldownUntil: 0 },
      discount: { until: 0, cooldownUntil: 0 },
      royalSpear: { until: 0, cooldownUntil: 0 },
    },
    potionCooldownUntil: 0, purchases: [], sales: [], merchantFullRefunds: [], lastBuyAtByKey: {},
    clanId: null, clanRole: null, clanJoinedAt: 0, clanProtectedUntil: 0, clanBanUntil: 0,
    deputyCooldownUntil: 0, weeklyPaid: 0, weeklyDebt: 0, warnings: 0, duesDueAt: 0,
    activeQuest: null,
    settings: { shabbat: false, shabbatEnd: "20:00", messageRetentionDays: 30, outsideContact: false },
    shabbatReturnedKey: "", seasonMerchantDiscountUntil: 0, seasonMerchantDiscountPct: 0,
    seasonQuestGoldBonusUntil: 0, seasonGiftHours: 12, seasonMerchantHours: 24,
    expedition15DoneAt: 0, expedition30DoneAt: 0, activeExpedition: null,
    botAuctionLevelGranted: 1, botLastHpUpgradeDay: "",
    botLastAttackAt: 0, botNextAttackAt: isBot ? initialBotAttackAt(now) : 0,
    email: "", amigoUntil: 0, amigoQuestAt: 0, amigoQuestCount: 0, lastPotionAt: 0, amigoPotionPending: false, amigoPotionDueAt: 0, manualQuestLog: [], amigoSkipFrom: 0, amigoSkipUntil: 0, tigerUntil: 0, lastAttackAt: 0, lastAttackedAt: 0, attackLog: [],
    formerClanId: null, formerClanUntil: 0, weeklyGiftAt: now + 7 * DAY,
    merchantDealAt: { questPoints: 0, mana: 0 }, clanRequestAt: 0,
    clanRequestRejections: {}, clanRequestBanUntil: {},
    clanInviteRejections: {}, clanInviteBanUntil: {},
    lastClanCreatedAt: 0, expeditionDiscountUntil: 0,
    botGoldReservePct: isBot ? randInt(10, 30) : 0,
    botDayKey: israelDayKey(now), botDuesDayKey: "", botEntryDuesAt: 0, botGoldEarnedToday: 0,
    botAttacksToday: 0, botAttackedIdsToday: [], botLastHumanAttackAt: 0,
  };
}

function createWorld(now: number): GameState {
  const classCycle: ClassId[] = ["werewolf", "warrior", "wizard", "elf"];
  const players: Player[] = BOT_NAMES.map((name, i) => {
    const bot = newPlayer(`bot-${i + 1}`, name, classCycle[i % 4] ?? "warrior", true, now);
    bot.botNextAttackAt = initialBotAttackAt(now);
    return bot;
  });
  return {
    version: 1, createdAt: now, season: 1, seasonStartedAt: now, seasonEndsAt: now + 180 * DAY,
    humanId: null, players, clans: [], wars: [], messages: [],
    merchant: { refreshAt: now + DAY, seed: randInt(1, 999999), masteryAttackBonus: 0, masteryDefenseBonus: 0 },
    auction: { endsAt: now + 12 * HOUR, seed: randInt(1, 999999), lots: [] },
    nextBotClanMoveAt: now + 15 * HOUR,
    hallOfFame: [], adminTickets: [], lastBotTickAt: now,
    deletedAccountsV2: true, botsResetV2: true, manaRefundV2: true, balanceV3: true, tigerAmigoV4: true, xpLinearV5: true, luckFitnessV6: true, setNamesV8: true, rubySetsV9: true, passwordResets: [],
  };
}

async function loadState(ctx: Ctx): Promise<GameState> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.gameState).where(eq(schema.gameState.id, 1));
  const row = rows[0];
  if (row) {
    try {
      const parsed = JSON.parse(row.stateJson) as GameState;
      normalizeState(parsed);
      return parsed;
    } catch { /* fall through to fresh world */ }
  }
  const state = createWorld(Date.now());
  await saveState(ctx, state);
  return state;
}
async function saveState(ctx: Ctx, state: GameState) {
  const db = ctx.db<typeof schema>();
  const json = JSON.stringify(state);
  const existing = await db.select().from(schema.gameState).where(eq(schema.gameState.id, 1));
  if (existing[0]) {
    await db.update(schema.gameState).set({ stateJson: json, updatedAt: new Date() }).where(eq(schema.gameState.id, 1));
  } else {
    await db.insert(schema.gameState).values({ id: 1, stateJson: json, updatedAt: new Date() });
  }
}

const human = (state: GameState) => state.players.find((p) => p.id === state.humanId) ?? null;
const clanOf = (state: GameState, player: Player) => state.clans.find((c) => c.id === player.clanId) ?? null;
const clanHelpFor = (state: GameState, player: Player) => clanOf(state, player)?.helpPercent ?? 0;

function addMessage(state: GameState, category: MessageCategory, title: string, body: string, battle?: BattleLog) {
  state.messages.unshift({ id: uid("msg"), category, title, body, at: Date.now(), read: false, battle });
  if (state.messages.length > 400) state.messages.length = 400;
}

function gainXp(state: GameState, player: Player, xp: number) {
  player.xp += xp;
  while (player.xp >= xpForLevel(player.level)) {
    player.xp -= xpForLevel(player.level);
    player.level += 1;
    player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.3));
    if (!player.isBot) addMessage(state, "system", "עלית רמה!", `הגעת לרמה ${player.level}. פרס המערכת הבא יהיה גדול יותר.`);
  }
}

function grantGiftItem(player: Player, now: number): Item {
  const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "weapon";
  const tier = randInt(1, 3);
  const item = makeItem(uid("item"), slot, player.level, tier, "gift", now, 0.9);
  player.inventory.push(item);
  return item;
}


// ---------- auction, expeditions, bot clan life ----------
const BOT_CLAN_NAMES = ["Warriors", "Ice Cream", "גלדיאטורים", "דרקונים אפלים", "בננות בפיג'מות", "קובידוביות", "אווזי הבר", "הדרדסים", "האופנוברים ממאדים", "דרגון בולס", "ארץ הפלאות", "טזמניה", "קוואבנגה", "רוצה אני להיות גיבור", "הצבא של דולף"];
const ELEMENTS: ElementId[] = ["fire", "ice", "poison", "lightning"];

export function bonusTypeCount(item: Item): number {
  const types = new Set<string>();
  for (const [k, v] of Object.entries(item.elemental)) if (v) types.add(`el-${k}`);
  for (const e of item.enchants) types.add(`${e.kind}-${e.key}`);
  return types.size;
}
function fixEnchantSlots(state: GameState) {
  for (const player of state.players) {
    for (const item of player.inventory) {
      const needed = Math.max(item.enchants.length, bonusTypeCount(item));
      if (item.enchantSlots < needed) item.enchantSlots = needed;
    }
  }
}
function normalizeState(state: GameState) {
  const now = Date.now();
  if (!state.auction) state.auction = { endsAt: now + 12 * HOUR, seed: randInt(1, 999999), lots: [] };
  state.passwordResets ??= [];
  // One bot rotates clans every 15 hours; clamp any older, longer schedule
  // so the first rotation under the new rule happens within 15 hours.
  if (!state.nextBotClanMoveAt || state.nextBotClanMoveAt > now + 15 * HOUR) {
    state.nextBotClanMoveAt = now + 15 * HOUR;
  }
  for (const clan of state.clans) clan.joinRequests ??= [];
  // Sea/jungle creature renames (2026-12-24): the sea's creatures are the
  // octopus, shark and anglerfish, the jungle's are the tiger, shaman and
  // tribal warriors. Rewrite the old names wherever they were stored
  // (active quest, messages, battle logs) so they never show again.
  const renameCreature = (s: string) => s
    .replaceAll("מפלצת המעמקים", "דג הפנס")
    .replaceAll("התמנון הענק", "התמנון")
    .replaceAll("כריש מעמקים", "הכריש")
    .replaceAll("ים הכריש ודג הפנס", "ים התמנון, הכריש ודג הפנס")
    .replace(/ים התמנון(?!,\sהכריש)/g, "ים התמנון, הכריש ודג הפנס")
    .replaceAll("ציידי הג'ונגל", "לוחמי השבט");
  for (const player of state.players) {
    if (player.activeQuest) {
      player.activeQuest.enemyName = renameCreature(player.activeQuest.enemyName);
      player.activeQuest.siteName = renameCreature(player.activeQuest.siteName);
    }
  }
  for (const message of state.messages) {
    message.title = renameCreature(message.title);
    message.body = renameCreature(message.body);
    if (message.battle) {
      message.battle.attackerName = renameCreature(message.battle.attackerName);
      message.battle.defenderName = renameCreature(message.battle.defenderName);
      message.battle.winnerName = renameCreature(message.battle.winnerName);
      if (message.battle.surrender) message.battle.surrender = renameCreature(message.battle.surrender);
      for (const round of message.battle.rounds) round.actor = renameCreature(round.actor);
    }
  }
  for (const player of state.players) {
    player.expedition15DoneAt ??= 0;
    player.expedition30DoneAt ??= 0;
    player.activeExpedition ??= null;
    player.botAuctionLevelGranted ??= player.level;
    player.botLastHpUpgradeDay ??= "";
    player.botLastAttackAt ??= 0;
    player.botNextAttackAt ??= player.isBot ? initialBotAttackAt(now) : 0;
    if (player.isBot && !player.botNextAttackAt) player.botNextAttackAt = initialBotAttackAt(now);
    player.email ??= "";
    player.passwordHash ??= "";
    player.amigoUntil ??= 0;
    player.amigoQuestAt ??= 0;
    player.amigoQuestCount ??= 0;
    player.lastPotionAt ??= 0;
    player.amigoPotionPending ??= false;
    player.amigoPotionDueAt ??= 0;
    player.manualQuestLog = (player.manualQuestLog ?? []).filter((t) => typeof t === "number" && now - t < HOUR);
    // The amigo skip rule was cancelled (Raviv, 2026-12-25): clear any
    // skip window saved under the old rule so no pending skip remains.
    player.amigoSkipFrom = 0;
    player.amigoSkipUntil = 0;
    // Older saves only recorded the manual potion cooldown; infer when
    // the last potion was taken so the amigo wait is measured from it.
    if (!player.lastPotionAt && player.potionCooldownUntil > 0) {
      player.lastPotionAt = Math.max(0, player.potionCooldownUntil - amigoPotionWaitMs(player, now));
    }
    player.tigerUntil ??= 0;
    player.lastAttackAt ??= 0;
    player.lastAttackedAt ??= 0;
    player.attackLog = (player.attackLog ?? []).filter((e) => now - e.at < ATTACK_SAME_TARGET_COOLDOWN_MS);
    player.formerClanId ??= null;
    player.formerClanUntil ??= 0;
    player.weeklyGiftAt ??= now + 7 * DAY;
    player.merchantDealAt ??= { questPoints: 0, mana: 0 };
    player.clanRequestAt ??= 0;
    player.clanRequestRejections ??= {};
    player.clanRequestBanUntil ??= {};
    player.clanInviteRejections ??= {};
    player.clanInviteBanUntil ??= {};
    player.lastClanCreatedAt ??= 0;
    player.expeditionDiscountUntil ??= 0;
    player.botGoldReservePct ??= player.isBot ? randInt(10, 30) : 0;
    player.botDayKey ??= israelDayKey(now);
    player.botDuesDayKey ??= "";
    player.botEntryDuesAt ??= 0;
    player.botGoldEarnedToday ??= 0;
    player.botAttacksToday ??= 0;
    player.botAttackedIdsToday ??= [];
    player.botLastHumanAttackAt ??= 0;
    player.bankGold ??= 0;
    player.bankLastDepositAt ??= 0;
    // Merchant full-refund ledger: default for older saves, and drop
    // entries whose purchase has left the last hour (they no longer count
    // against the 2 full refunds per hour).
    player.merchantFullRefunds = (player.merchantFullRefunds ?? [])
      .filter((r) => now - r.purchasedAt < MERCHANT_REFUND_WINDOW_MS);
    // Parameter-upgrade undo records: default for older saves, and drop
    // entries whose 5-minute window has passed (they can no longer be
    // cancelled, in the UI or on the server).
    player.statUpgradeUndo ??= {};
    for (const key of Object.keys(player.statUpgradeUndo) as UpgradeableStat[]) {
      const kept = (player.statUpgradeUndo[key] ?? []).filter((e) => now - e.at <= STAT_UPGRADE_UNDO_MS);
      if (kept.length) player.statUpgradeUndo[key] = kept;
      else delete player.statUpgradeUndo[key];
    }
  }
  // One-time: delete the named accounts (Creepy Devil, נשר at level 1, דה בסט).
  // The flag makes it one-time only: a player who later opens an account with
  // one of these names is never deleted.
  if (!state.deletedAccountsV2) {
    state.deletedAccountsV2 = true;
    const doomed = state.players.filter((pl) =>
      pl.name === "Creepy Devil" || pl.name === "דה בסט" || (pl.name === "נשר" && pl.level === 1));
    for (const pl of doomed) removePlayerFromWorld(state, pl);
  }
  // One-time: restart all bots from level 1 under the rising XP threshold.
  if (!state.botsResetV2) {
    state.botsResetV2 = true;
    for (const bot of state.players.filter((pl) => pl.isBot)) {
      const fresh = newPlayer(bot.id, bot.name, bot.classId, true, now);
      Object.assign(bot, fresh);
      bot.botNextAttackAt = initialBotAttackAt(now);
    }
    // Bots leave every clan; a clan left with the human keeps the human as
    // leader, a clan left empty disappears, and wars of gone clans end.
    for (const clan of state.clans) {
      clan.memberIds = clan.memberIds.filter((id) => {
        const member = state.players.find((pl) => pl.id === id);
        return member !== undefined && !member.isBot;
      });
      clan.invites = clan.invites.filter((id) => state.players.some((pl) => pl.id === id && !pl.isBot));
      clan.joinRequests = clan.joinRequests.filter((r) => state.players.some((pl) => pl.id === r.playerId && !pl.isBot));
      if (clan.memberIds.length > 0 && !clan.memberIds.includes(clan.leaderId)) {
        clan.leaderId = clan.memberIds[0] ?? clan.leaderId;
        const leader = state.players.find((pl) => pl.id === clan.leaderId);
        if (leader) leader.clanRole = "leader";
      }
      if (clan.deputyId && !clan.memberIds.includes(clan.deputyId)) clan.deputyId = null;
    }
    const goneClanIds = new Set(state.clans.filter((c) => c.memberIds.length === 0).map((c) => c.id));
    state.clans = state.clans.filter((c) => c.memberIds.length > 0);
    for (const war of state.wars) {
      if (goneClanIds.has(war.clanA) || goneClanIds.has(war.clanB)) war.finished = true;
    }
    for (const clan of state.clans) {
      if (clan.warId && state.wars.find((w) => w.id === clan.warId)?.finished) clan.warId = null;
    }
    for (const lot of state.auction.lots) {
      const leader = state.players.find((pl) => pl.id === lot.leaderId);
      if (leader?.isBot) { lot.leaderId = null; lot.leaderName = null; }
    }
    addMessage(state, "system", "הבוטים התחילו מחדש מרמה 1",
      "נקודות הניסיון במשימה נשארות קבועות (8–23, ממוצע 15), אבל הניסיון הנדרש לרמה הבאה עולה מרמה לרמה, כך שקשה יותר לעלות רמות. כל הבוטים התחילו מחדש מרמה 1 עם ההגדרה הזאת.");
  }
  // One-time: refund mana that was deducted for a quest by mistake.
  if (!state.manaRefundV2) {
    state.manaRefundV2 = true;
    const me = human(state);
    if (me) {
      me.mana += 25;
      addMessage(state, "system", "החזר מאנה", "25 המאנה שירדו על משימה בטעות הוחזרו לך במלואן.");
    }
  }
  // One-time balance pass (2026-12-18): XP 400 x1.2 per level, auction lots
  // priced at ~3 quests, merchant ~20% cheaper and weaker, gentler item
  // growth, speed only from items (cap 50, no speed enchant/upgrade), and
  // "דה בסט" stays in the game as a bot.
  if (!state.balanceV3) {
    state.balanceV3 = true;
    // Restore דה בסט as a bot if the earlier deletion removed him and no
    // human player holds the name.
    if (!state.players.some((pl) => pl.name === "דה בסט")) {
      const classes: ClassId[] = ["werewolf", "warrior", "wizard", "elf"];
      const bot = newPlayer(uid("bot"), "דה בסט", classes[state.players.length % 4] ?? "warrior", true, now);
      bot.botNextAttackAt = initialBotAttackAt(now);
      state.players.push(bot);
    }
    for (const player of state.players) {
      player.baseStats.speed = 0;
      player.upgradeCounts.speed = 0;
      // Remove speed enchants (they no longer exist) and refund 10 rubies each.
      const stripSpeed = (enchants: Enchant[]) => {
        const kept = enchants.filter((e) => !(e.kind === "stat" && e.key === "speed"));
        player.rubies += (enchants.length - kept.length) * 10;
        return kept;
      };
      player.looseEnchants = stripSpeed(player.looseEnchants);
      for (const item of [...player.inventory, ...player.sales.map((sale) => sale.item)]) {
        item.enchants = item.enchants.filter((e) => !(e.kind === "stat" && e.key === "speed"));
        if (item.stats.speed !== undefined) {
          item.stats.speed = Math.max(-12, Math.min(15, item.stats.speed));
          if (item.stats.speed === 0) delete item.stats.speed;
        }
      }
    }
    // Regenerate the auction under the new pricing, refunding leaders.
    for (const lot of state.auction.lots) {
      const leader = state.players.find((pl) => pl.id === lot.leaderId);
      if (leader) { leader.gold += lot.bidGold; leader.rubies += lot.bidRubies; }
    }
    generateAuction(state, now);
    if (human(state)) {
      addMessage(state, "system", "איזון חדש במשחק ⚖️",
        "ניסיון לרמה הבאה: 400 לרמה 2, ועולה ×1.2 בכל רמה. חפץ במכירה פומבית עולה כ־3 משימות; אצל הסוחר כ־20% זול יותר אבל חלש יותר, ורוב החפצים בלי אבני אודם. מהירות מגיעה רק מחפצים, עד 50 (כל 10 = מכה נוספת, מקסימום 10 מכות בקרב) — אין יותר כישוף מהירות או שדרוג מהירות, וכשפי מהירות שהיו הוחזרו באבני אודם. הבוטים שומרים על לפחות 80% חיים עם שיקויים לפי הצורך. וגם: דה בסט נשאר במשחק.");
    }
  }
  // One-time (2026-12-18): bots quest once an hour, XP base 200 x1.2,
  // tiger account from level 25, amigo auto-quests with a 1,200
  // quest-point floor. Premium stays public (golden name); amigo and
  // tiger are invisible to other players.
  if (!state.tigerAmigoV4) {
    state.tigerAmigoV4 = true;
    if (human(state)) {
      addMessage(state, "system", "עדכון: נמר, אמיגו וקצב חדש 🐅",
        "הבוטים עושים עכשיו משימה אחת בשעה במקום 2. ניסיון לרמה הבאה מתחיל ב־200 לרמה 2 ועולה ×1.2 בכל רמה. בהיכל המלוכה נוסף חשבון נמר מרמה 25 (2,000 אבני אודם ל־10 ימים): הנמר מוסיף עד 2 מכות של 200% מכוחך במשימות ובקרבות, בהתקפה ובהגנה, אבל לא במלחמות מסדר. חשבון אמיגו עושה משימות אוטומטית פעמיים בשעה, מוסיף 15 נקודות משימה בשעה, ודורש לפחות 1,200 נקודות משימה — אי אפשר לרדת מתחת ל־1,200 כל עוד הוא פעיל. רק הפרימיום גלוי לשחקנים אחרים (שם זהוב); אמיגו ונמר נשארים סודיים.");
    }
  }
  // One-time (2026-12-18): XP curve is now linear — 200 to level 2, then
  // +150 per level (350, 500, 650, ...), no x1.2 multiplier. Apply any
  // level-ups already earned under the new thresholds and tell the player.
  if (!state.xpLinearV5) {
    state.xpLinearV5 = true;
    for (const player of state.players) gainXp(state, player, 0);
    if (human(state)) {
      addMessage(state, "system", "קצב עליית רמות חדש ⭐",
        "ניסיון לרמה הבאה: 200 לרמה 2, 350 לרמה 3, ועוד 150 בכל רמה נוספת — בלי הכפלה. ככה כל רמה לוקחת קצת יותר מהקודמת, אבל רמה 30 נגישה בתוך עונה: בערך 66,700 ניסיון במצטבר, כ־4,447 משימות בממוצע.");
    }
  }
  // One-time (2026-12-18): luck tiers + fitness defense. Parameter
  // upgrades now grow x1.15 instead of x1.5. Only upgraded luck counts
  // toward tiers (2x/3x/4x level = +5%/+10%/+15% auction parameters and
  // +5% extra-ruby chance per tier on quests, max +15% each). Fitness:
  // every 2 fitness cuts 1 from the attacker's base damage, capped at
  // 30% of the base damage, never touching elemental damage.
  if (!state.luckFitnessV6) {
    state.luckFitnessV6 = true;
    if (human(state)) {
      addMessage(state, "system", "מזל משודרג וכושר מגן 🍀",
        "עלות שדרוג פרמטרים עולה עכשיו ×1.15 בכל שדרוג במקום ×1.5. רק מזל משודרג נספר למדרגות המזל (לא מזל מחפצים): מזל משודרג פי 2 מהרמה נותן +5% לפרמטרים של חפצי מכירה פומבית, פי 3 נותן +10%, ופי 4 נותן +15% מקסימום (רלוונטי מרמה 8). כל מדרגת מזל מוסיפה גם +5% סיכוי לאבן אודם נוספת במשימה, מקסימום +15%. וכושר מחזק הגנה: כל 2 כושר מורידים 1 מנזק הבסיס של היריב כשהוא תוקף, עד תקרה של 30% מהנזק הבסיסי, בלי לגעת בנזק כשפים.");
    }
  }
  // The auction now offers 20 lots; regenerate an old 8-lot auction once,
  // refunding anyone who was leading a lot.
  if (state.auction.lots.length !== 20) {
    for (const lot of state.auction.lots) {
      const leader = state.players.find((pl) => pl.id === lot.leaderId);
      if (leader) { leader.gold += lot.bidGold; leader.rubies += lot.bidRubies; }
    }
    generateAuction(state, now);
  }
  fixEnchantSlots(state);
  renameLegacyItems(state);
  // One-time (2026-12-18): item names now match the picture — set items
  // carry the proper name of their artwork (motif + element, so an ice
  // armor is never "burning") and other items draw only neutral words.
  // Rename every existing item (bags, sales, auction lots) accordingly.
  // The four elemental sets were also completed to all 8 slots, so each
  // can now reach the 8-piece set bonus.
  if (!state.setNamesV8) {
    state.setNamesV8 = true;
    const rename = (item: Item) => {
      item.name = itemName(item.slot, item.tier, item.weaponType, item.id, item.setId, item.imageKey);
    };
    for (const player of state.players) {
      for (const item of player.inventory) rename(item);
      for (const sale of player.sales) rename(sale.item);
      for (const purchase of player.purchases) {
        const item = player.inventory.find((i) => i.id === purchase.itemId);
        if (item) purchase.label = item.name;
      }
    }
    for (const lot of state.auction.lots) rename(lot.item);
    if (human(state)) {
      addMessage(state, "system", "הסטים הושלמו ושמות החפצים תוקנו ✨",
        "כל ארבעת הסטים מכסים עכשיו את כל 8 המשבצות — סט להבת הפניקס, סט קרח האוקיינוס, סט סופת הברקים וסט רעל הנחש — כך שכל סט יכול להגיע לבונוס המלא: 4 חפצים מאותו סט = +5% לפרמטרים, ו־8 חפצים = +10% ועוד נזק אלמנט של הסט. וגם שמות החפצים מתאימים עכשיו לתמונה ולאלמנט: חפץ סט נקרא על שם המוטיב שבתמונה, למשל שיריון קרח האוקיינוס או מגן ענן הסערה, ושאר החפצים מקבלים שמות שלא סותרים את המראה שלהם.");
    }
  }
  // One-time (2026-12-18): four new 4-piece sets (royal lion, shadow
  // wolf, phoenix, ice diamond) join the game. Set pieces now appear at
  // the merchant gradually — mostly varied non-set items early on, more
  // pieces of the same set as you level. Enchants are bought with a
  // triple "כן, אני רוצה" confirm; enchants and defense cards can be
  // sold back within an hour for a full refund while unused; a defense
  // card can move between items twice, then it locks on its item and
  // selling the item pays 8 rubies for the card plus the item gold.
  if (!state.rubySetsV9) {
    state.rubySetsV9 = true;
    if (human(state)) {
      addMessage(state, "system", "סטים חדשים וכללי קלפים וכשפים ✨",
        "ארבעה סטים חדשים הצטרפו למשחק: סט האריה המלכותי, סט זאב הצל, סט עוף החול וסט יהלום הקרח (4 חפצים בכל סט: 2 חפצים = +5% לפרמטרים, סט מלא = +10% ועוד נזק אלמנט). חפצי סט מופיעים אצל הסוחר בהדרגה: בהתחלה רוב החפצים בלי סט, וככל שעולים רמות מופיעים עוד חפצים מאותו סט. כשפים קונים אחרי לחיצה על ״כן, אני רוצה״ 3 פעמים (או ״לא, אני מבטל״ פעם אחת). קלפי הגנה וכשפים אפשר למכור חזרה תוך שעה בהחזר מלא, כל עוד לא נעשה בהם שימוש על חפץ. קלף הגנה אפשר להעביר מחפץ לחפץ — אחרי ההעברה השנייה הוא נעול על החפץ ואי אפשר להוריד אותו, ובמכירת החפץ מקבלים 8 אבני אודם על הקלף ועוד הזהב של החפץ (50% אחרי שעה מהקנייה).");
    }
  }
}
function removePlayerFromWorld(state: GameState, player: Player) {
  for (const clan of state.clans) {
    clan.memberIds = clan.memberIds.filter((id) => id !== player.id);
    clan.invites = clan.invites.filter((id) => id !== player.id);
    clan.joinRequests = clan.joinRequests.filter((r) => r.playerId !== player.id);
    if (clan.deputyId === player.id) clan.deputyId = null;
    if (clan.leaderId === player.id) {
      const successorId = clan.memberIds[0];
      const successor = state.players.find((pl) => pl.id === successorId);
      if (successor) { clan.leaderId = successor.id; successor.clanRole = "leader"; }
    }
  }
  state.clans = state.clans.filter((c) => c.memberIds.length > 0);
  for (const lot of state.auction.lots) {
    if (lot.leaderId === player.id) { lot.leaderId = null; lot.leaderName = null; }
  }
  if (state.humanId === player.id) state.humanId = null;
  state.players = state.players.filter((pl) => pl.id !== player.id);
}
// Items created before the combinatorial name generator carry one of nine
// repeating style words (ברברי/לוחם/מכושף…). Rename them once, deterministically
// from their id, so the old style disappears from bags and purchase history.
const LEGACY_NAME_SUFFIXES = [
  "בסיסי", "ברברי", "לוחם", "טיטניום", "טיטניו", "טיטני", "הנחש", "מכושף", "מחשל", "אלים",
];
function renameLegacyItems(state: GameState) {
  const rename = (item: Item) => {
    if (LEGACY_NAME_SUFFIXES.some((s) => item.name.endsWith(` ${s}`))) {
      item.name = itemName(item.slot, item.tier, item.weaponType, item.id, item.setId, item.imageKey);
    }
  };
  for (const player of state.players) {
    for (const item of player.inventory) rename(item);
    for (const sale of player.sales) rename(sale.item);
    for (const purchase of player.purchases) {
      const item = player.inventory.find((i) => i.id === purchase.itemId);
      if (item) purchase.label = item.name;
    }
  }
  for (const lot of state.auction.lots) rename(lot.item);
}
function generateAuction(state: GameState, now: number) {
  const me = human(state);
  const level = me?.level ?? 3;
  state.auction.seed = randInt(1, 999999);
  state.auction.endsAt = now + 12 * HOUR;
  const lotSlots: Slot[] = [];
  while (lotSlots.length < 20) lotSlots.push(...SLOTS);
  lotSlots.length = 20;
  // Shuffle so the 20 lots mix all categories (weapons, shield, armor,
  // gloves, legguards, helmet, shoes, ring).
  for (let i = lotSlots.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    const tmp = lotSlots[i] as Slot;
    lotSlots[i] = lotSlots[j] as Slot;
    lotSlots[j] = tmp;
  }
  state.auction.lots = lotSlots.map((slot, i) => {
    const tier = i % 3 === 0 ? 6 : i % 3 === 1 ? 5 : 4;
    const item = makeItem(uid("auction"), slot, level, tier, "auction", now, 1.15);
    const el = ELEMENTS[randInt(0, 3)] ?? "fire";
    item.elemental[el] = Math.round((6 + tier * 2) * Math.pow(1.2, level - 1));
    item.enchantSlots = Math.max(item.enchantSlots, 1);
    // Opening price ~3 average quests at this level.
    let bidGold = Math.round(avgQuestGold(level) * rand(2.7, 3.3));
    let bidRubies = Math.random() < 0.45 ? randInt(3, 15) : 0;
    if (level >= 25) {
      // Auction from level 25: +3% stats; 40% gold-only at merchant price +20%,
      // the rest average ~30 rubies alongside gold.
      for (const k of Object.keys(item.stats) as StatId[]) {
        if (k !== "speed") item.stats[k] = Math.round((item.stats[k] ?? 0) * 1.03);
      }
      if (Math.random() < 0.4) {
        const offer = merchantOffer(level, slot, tier, state.merchant.seed, 0, 0, 0);
        bidGold = Math.round(offer.priceGold * 1.2);
        bidRubies = 0;
      } else {
        bidRubies = randInt(15, 45);
      }
    }
    item.priceGold = bidGold;
    item.priceRubies = bidRubies;
    return { id: uid("lot"), item, bidGold, bidRubies, leaderId: null, leaderName: null };
  });
}
function resolveAuction(state: GameState, now: number) {
  if (!state.auction.lots.length) { generateAuction(state, now); return; }
  // Bots occasionally bid, but never aggressively against the human.
  for (const lot of state.auction.lots) {
    if (Math.random() > 0.03) continue;
    const bots = state.players.filter((p) => p.isBot && p.level >= 8 && p.id !== lot.leaderId && p.gold > lot.bidGold * 1.6);
    const bot = bots[randInt(0, Math.max(0, bots.length - 1))];
    if (!bot) continue;
    const prevLeader = state.players.find((p) => p.id === lot.leaderId);
    if (prevLeader) { prevLeader.gold += lot.bidGold; prevLeader.rubies += lot.bidRubies; }
    const raise = Math.round(lot.bidGold * 0.1);
    bot.gold -= lot.bidGold + raise;
    bot.rubies = Math.max(0, bot.rubies - lot.bidRubies);
    lot.bidGold += raise;
    lot.leaderId = bot.id;
    lot.leaderName = bot.name;
    if (prevLeader && !prevLeader.isBot) {
      addMessage(state, "system", "מישהו אחר גנב את הפריט במכירה הפומבית - מהר! לפני שיעלם הפריט!", `${bot.name} שילם אחריך על ${lot.item.name}. הזהב והאודם שלך הוחזרו במלואם.`);
    }
  }
  if (now < state.auction.endsAt) return;
  const me = human(state);
  for (const lot of state.auction.lots) {
    const winner = state.players.find((p) => p.id === lot.leaderId);
    if (!winner) continue;
    // The winner's luck tier boosts the item's parameters (+5/10/15%).
    const tierPct = luckTierAuctionPct(luckTierOf(winner));
    const item: Item = { ...boostedAuctionItem(lot.item, luckTierOf(winner)), id: uid("item"), purchasedAt: now, auctionEndedAt: state.auction.endsAt, priceGold: lot.bidGold, priceRubies: lot.bidRubies };
    winner.inventory.push(item);
    if (me && winner.id === me.id) {
      addMessage(state, "system", "זכית במכירה הפומבית! 🏆", `${item.name} עבר לתיק שלך תמורת ${fmt(lot.bidGold)} זהב${lot.bidRubies ? ` ו־${lot.bidRubies} אבני אודם` : ""}.${tierPct ? ` מדרגת המזל שלך הוסיפה +${tierPct}% לפרמטרים של החפץ! 🍀` : ""}`);
    }
  }
  generateAuction(state, now);
}
function botDailyAndAuction(state: GameState, now: number) {
  const today = israelDayKey(now);
  for (const bot of state.players.filter((p) => p.isBot)) {
    // Every bot upgrades max HP once a day.
    if (bot.botLastHpUpgradeDay !== today) {
      bot.botLastHpUpgradeDay = today;
      const cost = Math.min(bot.gold, hpUpgradeCost(bot.hpUpgrades));
      bot.gold -= cost;
      bot.hpUpgrades += 1;
      bot.maxHp += 10;
      bot.hp = Math.min(bot.maxHp, bot.hp + 10);
    }
    // From level 8 (when the auction opens) each bot buys 2 elemental items at
    // auction per level and adds elemental enchants at 10 rubies each.
    while (bot.botAuctionLevelGranted < bot.level) {
      bot.botAuctionLevelGranted += 1;
      if (bot.botAuctionLevelGranted < 8) continue;
      for (let i = 0; i < 2; i++) {
        const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "weapon";
        const item = boostedAuctionItem(makeItem(uid("item"), slot, bot.level, 6, "auction", now, 1.15), luckTierOf(bot));
        const el = ELEMENTS[randInt(0, 3)] ?? "fire";
        item.elemental[el] = Math.round(10 * Math.pow(1.2, bot.level - 1));
        item.enchantSlots = Math.max(item.enchantSlots, 2);
        item.auctionEndedAt = now;
        item.priceRubies = randInt(5, 20);
        bot.gold = Math.max(0, bot.gold - Math.round(avgQuestGold(bot.level) * 3));
        bot.rubies = Math.max(0, bot.rubies - item.priceRubies);
        // elemental enchant from the shop: 10 rubies
        bot.rubies = Math.max(0, bot.rubies - 10);
        const enchEl = ELEMENTS[randInt(0, 3)] ?? "fire";
        item.enchants.push({ id: uid("ench"), kind: "element", key: enchEl, value: enchantValue("element", bot.level) });
        const current = bot.inventory.find((x) => x.id === bot.equipment[slot]);
        bot.inventory.push(item);
        if (!current || itemStatTotal(item) > itemStatTotal(current)) bot.equipment[slot] = item.id;
      }
    }
  }
}
function joinClanNow(_state: GameState, clan: Clan, player: Player, now: number, chargeEntryFee: boolean): boolean {
  if (player.clanId || clan.memberIds.length >= clan.slots) return false;
  if (chargeEntryFee) {
    if (player.gold < clan.entryFee) return false;
    player.gold -= clan.entryFee;
    clan.treasury += clan.entryFee;
    clan.treasuryLog.unshift({ playerId: player.id, playerName: player.name, type: "entry", amount: clan.entryFee, at: now });
  }
  clan.memberIds.push(player.id);
  clan.invites = clan.invites.filter((id) => id !== player.id);
  clan.joinRequests = clan.joinRequests.filter((r) => r.playerId !== player.id);
  player.clanId = clan.id;
  player.clanRole = "member";
  player.clanJoinedAt = now;
  player.clanProtectedUntil = now + DAY;
  player.duesDueAt = now + 7 * DAY;
  player.weeklyPaid = 0;
  player.warnings = 0;
  // A bot entering a clan also pays its daily gold contribution within
  // 5 hours of entry, on top of the regular daily payment.
  if (player.isBot) player.botEntryDuesAt = now + 5 * HOUR;
  return true;
}
function leaveClanNow(state: GameState, clan: Clan, player: Player, now: number) {
  clan.memberIds = clan.memberIds.filter((id) => id !== player.id);
  if (clan.deputyId === player.id) clan.deputyId = null;
  if (clan.leaderId === player.id) {
    const successorId = clan.deputyId ?? clan.memberIds[0];
    const successor = state.players.find((pl) => pl.id === successorId);
    if (successor) {
      clan.leaderId = successor.id;
      successor.clanRole = "leader";
      if (clan.deputyId === successor.id) clan.deputyId = null;
    }
  }
  if (clan.memberIds.length === 0) state.clans = state.clans.filter((c) => c.id !== clan.id);
  player.clanId = null;
  player.clanRole = null;
  player.formerClanId = clan.id;
  player.formerClanUntil = now + 10 * HOUR;
  player.clanProtectedUntil = now + 10 * HOUR;
}

function botClanLife(state: GameState, now: number) {
  const me = human(state);
  // Bot leaders/deputies answer join requests and invited bots decide.
  for (const clan of [...state.clans]) {
    const leader = state.players.find((pl) => pl.id === clan.leaderId);
    if (leader?.isBot && clan.joinRequests.length > 0) {
      for (const request of [...clan.joinRequests]) {
        const requester = state.players.find((pl) => pl.id === request.playerId);
        clan.joinRequests = clan.joinRequests.filter((r) => r.playerId !== request.playerId);
        if (!requester || requester.clanId) continue;
        const accept = clan.memberIds.length < clan.slots && Math.random() < 0.75 &&
          joinClanNow(state, clan, requester, now, true);
        if (accept) {
          if (!requester.isBot) {
            addMessage(state, "clan", `הבקשה אושרה! הצטרפת למסדר ${clan.name}`,
              `שילמת ${fmt(clan.entryFee)} זהב דמי כניסה. אי אפשר להוציא אותך במשך 24 שעות. עזרת המסדר: ${clan.helpPercent}%.`);
          }
        } else {
          const rejections = (requester.clanRequestRejections[clan.id] ?? 0) + 1;
          requester.clanRequestRejections[clan.id] = rejections;
          if (rejections >= 3) {
            requester.clanRequestRejections[clan.id] = 0;
            requester.clanRequestBanUntil[clan.id] = now + 30 * DAY;
          }
          if (!requester.isBot) {
            addMessage(state, "clan", `הבקשה למסדר ${clan.name} נדחתה`,
              rejections >= 3
                ? "זו הדחייה השלישית — אי אפשר לשלוח בקשה חדשה למסדר הזה במשך 30 יום."
                : `דחייה ${rejections} מתוך 3. אפשר לשלוח בקשה חדשה בעוד שעה.`);
          }
        }
      }
    }
    // Invited bots accept or decline; 3 declines = no invite from this clan
    // for 30 days.
    for (const inviteeId of [...clan.invites]) {
      const invitee = state.players.find((pl) => pl.id === inviteeId);
      if (!invitee?.isBot) continue;
      clan.invites = clan.invites.filter((id) => id !== inviteeId);
      if (invitee.clanId || invitee.level < 3) continue;
      if (clan.memberIds.length < clan.slots && Math.random() < 0.65) {
        joinClanNow(state, clan, invitee, now, false);
      } else {
        const rejections = (invitee.clanInviteRejections[clan.id] ?? 0) + 1;
        invitee.clanInviteRejections[clan.id] = rejections;
        if (rejections >= 3) {
          invitee.clanInviteRejections[clan.id] = 0;
          invitee.clanInviteBanUntil[clan.id] = now + 30 * DAY;
        }
      }
    }
  }
  // When a bot-led clan's treasury reaches the gold needed for an upgrade,
  // the bot leader buys it from the treasury at the regular prices
  // (Raviv, 2026-12-24). Priority: member slots first when the clan is
  // full or almost full, otherwise clan help — up to the existing caps
  // (15 members, 10% help). Repeats while the treasury can afford more.
  for (const clan of state.clans) {
    const leader = state.players.find((pl) => pl.id === clan.leaderId);
    if (!leader?.isBot || clan.warId) continue;
    for (;;) {
      const nextSlots = clan.slots === 3 ? 5 : clan.slots === 5 ? 10 : clan.slots === 10 ? 15 : 0;
      const nextHelp = clan.helpPercent === 0 ? 2 : clan.helpPercent + 1;
      const slotsCost = nextSlots ? clanSlotCost(nextSlots) : Infinity;
      const helpCost = nextHelp <= 10 ? clanHelpCost(nextHelp) : Infinity;
      const almostFull = clan.memberIds.length >= clan.slots - 1;
      // Priority decides when both upgrades are affordable: slots first
      // when the clan is full or almost full, otherwise help. If only
      // one of them is affordable, that one is bought.
      if (almostFull && nextSlots > 0 && clan.treasury >= slotsCost) {
        clan.treasury -= slotsCost;
        clan.slots = nextSlots;
      } else if (nextHelp <= 10 && clan.treasury >= helpCost) {
        clan.treasury -= helpCost;
        clan.helpPercent = nextHelp;
      } else if (nextSlots > 0 && clan.treasury >= slotsCost) {
        clan.treasury -= slotsCost;
        clan.slots = nextSlots;
      } else break;
    }
    // Leaders send invitations (joining/invites from level 3, clans up to 15).
    const clanlessBots = state.players.filter((pl) =>
      pl.isBot && !pl.clanId && pl.level >= 3 &&
      (pl.clanInviteBanUntil[clan.id] ?? 0) <= now && !clan.invites.includes(pl.id));
    if (clanlessBots.length && clan.memberIds.length < clan.slots && Math.random() < 0.7) {
      const invitee = clanlessBots[randInt(0, clanlessBots.length - 1)];
      if (invitee) clan.invites.push(invitee.id);
    }
    if (me && !me.clanId && me.level >= 3 && clan.memberIds.length < clan.slots &&
        !clan.invites.includes(me.id) && (me.clanInviteBanUntil[clan.id] ?? 0) <= now) {
      clan.invites.push(me.id);
      addMessage(state, "clan", `הזמנה למסדר ${clan.name}`, `${leader.name}, מנהיג המסדר, מזמין אותך להצטרף. דמי כניסה: ${fmt(clan.entryFee)} זהב. אפשר לאשר או לדחות בלשונית מסדר.`);
    }
    // Bot clans fight: an eligible bot clan may declare war.
    if (clan.memberIds.length >= 10 && clan.helpPercent >= 2 && Math.random() < 0.08) {
      const opponents = state.clans.filter((c) =>
        c.id !== clan.id && !c.warId && c.memberIds.length >= 10 && c.helpPercent >= 2 &&
        now - (clan.lastWarAgainst[c.id] ?? 0) >= 10 * DAY);
      const opponent = opponents[randInt(0, Math.max(0, opponents.length - 1))];
      if (opponent) {
        const war = {
          id: uid("war"), clanA: clan.id, clanB: opponent.id, declaredAt: now,
          battleStartsAt: now + DAY, endsAt: now + DAY + 3 * DAY,
          damage: {}, lastBattleAt: {}, tickleUntil: {}, lastTickleAt: {},
          finished: false, winnerClanId: null, mvpPlayerId: null,
        };
        state.wars.push(war);
        clan.warId = war.id;
        opponent.warId = war.id;
        if (me && (me.clanId === clan.id || me.clanId === opponent.id)) {
          addMessage(state, "clan", `מלחמה נפתחה: ${clan.name} נגד ${opponent.name}! ⚔️`,
            "טיימר הכנה של 24 שעות התחיל. אחריו 3 ימי קרבות בלשונית מסדר, תת־לשונית מלחמה.");
        }
      }
    }
  }
  // A clanless bot may open a new clan from level 4, one clan per 48 hours,
  // with one of the known names. No admin approval. Like a player, the bot
  // pays the 300-ruby opening price.
  const clanlessLeader = state.players.find((pl) =>
    pl.isBot && !pl.clanId && pl.level >= 4 && pl.rubies >= CLAN_CREATE_PRICE_RUBIES && now - pl.lastClanCreatedAt >= 48 * HOUR);
  const unusedName = BOT_CLAN_NAMES.find((n) => !state.clans.some((c) => c.name === n));
  if (clanlessLeader && unusedName && Math.random() < 0.5) {
    const clan: Clan = {
      id: uid("clan"), name: unusedName, leaderId: clanlessLeader.id, deputyId: null,
      memberIds: [clanlessLeader.id], treasury: 5000, slots: 3, helpPercent: 0,
      entryFee: 2000, createdAt: now, chat: [], treasuryLog: [], invites: [], joinRequests: [],
      warId: null, lastWarAgainst: {},
    };
    state.clans.push(clan);
    clanlessLeader.rubies -= CLAN_CREATE_PRICE_RUBIES;
    clanlessLeader.clanId = clan.id;
    clanlessLeader.clanRole = "leader";
    clanlessLeader.clanJoinedAt = now;
    clanlessLeader.duesDueAt = now + 7 * DAY;
    clanlessLeader.lastClanCreatedAt = now;
  }
  // Bots also ask to join clans. A leader who is the last member never leaves.
  if (Math.random() < 0.4) {
    const asker = state.players.find((pl) => pl.isBot && !pl.clanId && pl.level >= 3 && now - pl.clanRequestAt >= HOUR);
    const target = state.clans.find((c) => c.memberIds.length < c.slots && !c.warId &&
      (asker?.clanRequestBanUntil[c.id] ?? 0) <= now &&
      !c.joinRequests.some((r) => r.playerId === asker?.id));
    if (asker && target) {
      asker.clanRequestAt = now;
      target.joinRequests.push({ playerId: asker.id, playerName: asker.name, level: asker.level, at: now });
    }
  }
  // Clan rotation (Raviv, 2026-12-24): every 15 hours exactly one bot
  // moves to a different existing clan with a free slot — not all of them
  // at once. Existing protections stay: 10 hours of protection from the
  // former clan (leaveClanNow) and no kicking for 24 hours after entry.
  // The moved bot pays a daily contribution within 5 hours of entry
  // (joinClanNow schedules it), on top of its regular daily payment.
  if (now < state.nextBotClanMoveAt) return;
  state.nextBotClanMoveAt = now + 15 * HOUR;
  const candidates = state.players.filter((pl) => {
    if (!pl.isBot || !pl.clanId) return false;
    const from = state.clans.find((c) => c.id === pl.clanId);
    if (!from || from.warId) return false;
    if (pl.clanRole === "leader" && from.memberIds.length <= 1) return false;
    return state.clans.some((c) => c.id !== from.id && c.memberIds.length < c.slots && !c.warId &&
      (pl.clanRequestBanUntil[c.id] ?? 0) <= now && now >= pl.clanBanUntil);
  });
  const bot = candidates[randInt(0, Math.max(0, candidates.length - 1))];
  if (!bot?.clanId) return;
  const from = state.clans.find((c) => c.id === bot.clanId);
  if (!from) return;
  const targets = state.clans.filter((c) => c.id !== from.id && c.memberIds.length < c.slots && !c.warId &&
    (bot.clanRequestBanUntil[c.id] ?? 0) <= now);
  const target = targets[randInt(0, Math.max(0, targets.length - 1))];
  if (!target) return;
  leaveClanNow(state, from, bot, now);
  joinClanNow(state, target, bot, now, false);
}
function resolveExpeditions(state: GameState, now: number) {
  for (const player of state.players) {
    if (!player.activeExpedition || now < player.activeExpedition.endsAt) continue;
    const lvl = player.activeExpedition.level;
    player.activeExpedition = null;
    if (lvl === 15) player.expedition15DoneAt = now;
    else player.expedition30DoneAt = now;
    if (lvl === 15) player.expeditionDiscountUntil = now + 2 * HOUR;
    if (!player.isBot) {
      addMessage(state, "system", `המסע הושלם! 🧭`,
        lvl === 15
          ? "נפתחה לך מפת מסע רמה 15 בלשונית המשימות: מחנה הברברים, קן הנשר, אגם הג'ונגל ומערת איש המערות, הממותה והטרול — יצורים חזקים יותר עם יותר חיים, ויותר זהב ואבני אודם. קיבלת בונוס: 20% הנחה אצל הסוחר לשעתיים! הטיימר מופיע אצל הסוחר."
          : "נפתחה לך מפת מסע רמה 30 בלשונית המשימות: ספינקס המדבר, מערת הקרח, טירת הרוחות והר הגעש של דרקון הלבה — היצורים החזקים ביותר והשלל הגדול ביותר. זהב המשימות עלה בעוד 5% ביחס למסע 15.");
    }
  }
}

// ---------- time simulation ----------
function accrue(state: GameState, player: Player, now: number) {
  const elapsedMs = now - player.lastAccrualAt;
  if (elapsedMs <= 0) return;
  const hours = elapsedMs / HOUR;
  const premium = player.premiumUntil > now;
  const manaGain = 5 * hours * (premium ? 2 : 1);
  player.mana += manaGain;
  let rubiesPerHour = 5;
  // Daily activity bonus: from the 12th quest of the day, +5 rubies/hour
  // until 23:59 that day.
  if (!player.isBot && player.questDayKey === israelDayKey(now) && player.questsToday >= 12) rubiesPerHour += 5;
  const rubiesGain = rubiesPerHour * hours;
  player.rubies += rubiesGain;
  // Amigo gives +50 quest points/hour instead of the regular +15
  // (exactly 50/hour before premium, not 65), toward the up to 75
  // quest points/hour its auto-quests consume; gifts and the weekly
  // gift cover the rest.
  const amigo = player.amigoUntil > now;
  const questPointsGain = ((amigo ? AMIGO_QUEST_POINTS_PER_HOUR : 15) + (premium ? 30 : 0)) * hours;
  player.questPoints += questPointsGain;
  player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.2 * hours);
  player.lastAccrualAt = now;
  if (!player.isBot && elapsedMs >= HOUR) {
    addMessage(state, "system", "מתנת עדכון שעתית 🎁",
      `בזמן שלא היית מחובר הצטברו לך: ${fmt(questPointsGain)} נקודות משימה, ${fmt(rubiesGain)} אבני אודם, ${fmt(manaGain)} מאנה, והחיים התאוששו ב־20% לשעה עד 100%. הכל חיכה לך בכניסה.`);
  }
  // Every 7 days: +1,000 quest points gift.
  let weeklyGifts = 0;
  while (now >= player.weeklyGiftAt && weeklyGifts < 12) {
    player.questPoints += 1000;
    player.weeklyGiftAt += 7 * DAY;
    weeklyGifts += 1;
    if (!player.isBot) {
      addMessage(state, "system", "מתנה שבועית 🎁", "קיבלת 1,000 נקודות משימה מתנה (כל 7 ימים).");
    }
  }
  // 12-hour system gift (season prize can shorten to 6h)
  let gifts = 0;
  while (now >= player.nextGiftAt && gifts < 60) {
    const gift = systemGift(player.level);
    player.gold += gift.gold;
    player.questPoints += gift.questPoints;
    player.nextGiftAt += (player.seasonGiftHours || 12) * HOUR;
    gifts += 1;
    if (!player.isBot) {
      const item = grantGiftItem(player, now);
      addMessage(state, "system", "פרס מערכת 🎁",
        `קיבלת ${fmt(gift.gold)} זהב, ${fmt(gift.questPoints)} נקודות משימה וחפץ: ${item.name} (${SLOT_NAMES[item.slot]}, רמה ${item.level}).`);
    }
  }
  if (player.questDayKey !== israelDayKey(now)) {
    player.questDayKey = israelDayKey(now);
    player.questsToday = 0;
  }
}

// Bots keep at least 80% HP: whenever they fall below (quest, attacking or
// being attacked) they take a potion sized to the need, from the bag first
// and otherwise bought on the spot, until they are back at 80% or more.
function botHealTo80(bot: Player) {
  const target = Math.ceil(bot.maxHp * 0.8);
  for (let guard = 0; guard < 24 && bot.hp < target; guard++) {
    const deficit = target - bot.hp;
    const usable = POTIONS.filter((p) => bot.level >= p.minLevel);
    // Smallest potion that covers the deficit, else the largest available.
    const wanted = usable.find((p) => p.hp >= deficit) ?? usable[usable.length - 1];
    if (!wanted) return;
    if ((bot.potions[wanted.id] ?? 0) > 0) {
      bot.potions[wanted.id] = (bot.potions[wanted.id] ?? 1) - 1;
      bot.hp = Math.min(bot.maxHp, bot.hp + wanted.hp);
      continue;
    }
    if (bot.gold >= wanted.price) {
      bot.gold -= wanted.price;
      bot.hp = Math.min(bot.maxHp, bot.hp + wanted.hp);
      continue;
    }
    // Cannot afford the wanted size: take the biggest affordable one, or stop.
    const affordable = [...usable].reverse().find((p) => bot.gold >= p.price || (bot.potions[p.id] ?? 0) > 0);
    if (!affordable) return;
    if ((bot.potions[affordable.id] ?? 0) > 0) {
      bot.potions[affordable.id] = (bot.potions[affordable.id] ?? 1) - 1;
    } else {
      bot.gold -= affordable.price;
    }
    bot.hp = Math.min(bot.maxHp, bot.hp + affordable.hp);
  }
}

function botSpend(state: GameState, bot: Player, now: number) {
  // Bots buy strong items and enchants, but always leave 10%-30% of the gold
  // they earned today unspent — and enough to cover today's clan dues (and
  // a pending entry payment) so the treasury contribution comes first.
  const duesReserve = bot.clanId
    ? (bot.botDuesDayKey === israelDayKey(now) ? 0 : dailyClanDues(bot.level, bot.clanRole)) +
      (bot.botEntryDuesAt > 0 ? dailyClanDues(bot.level, bot.clanRole) : 0)
    : 0;
  const reserve = Math.max(
    Math.round(bot.botGoldEarnedToday * (bot.botGoldReservePct / 100)), duesReserve);
  const budget = () => Math.max(0, bot.gold - reserve);
  for (let i = 0; i < 3; i++) {
    const stats: StatId[] = ["attack", "defense", "fitness", "luck"]; // speed: items only
    const stat = stats[randInt(0, stats.length - 1)] ?? "attack";
    const cost = statUpgradeCost(bot.upgradeCounts[stat]);
    if (budget() > cost * 4) {
      bot.gold -= cost;
      bot.upgradeCounts[stat] += 1;
      bot.baseStats[stat] += 1;
    }
  }
  // Strong merchant item: the best tier the bot can afford within budget.
  if (Math.random() < 0.6) {
    const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "weapon";
    for (let tier = 6; tier >= 1; tier--) {
      const offer = merchantOffer(bot.level, slot, tier, state.merchant.seed, 0, 0, 0);
      if (budget() <= offer.priceGold) continue;
      bot.gold -= offer.priceGold;
      const item: Item = { ...offer, id: uid("item"), purchasedAt: now };
      delete (item as { offerKey?: string }).offerKey;
      const currentId = bot.equipment[slot];
      const current = bot.inventory.find((i) => i.id === currentId);
      bot.inventory.push(item);
      if (!current || itemStatTotal(item) > itemStatTotal(current)) bot.equipment[slot] = item.id;
      break;
    }
  }
  // Enchants for equipped items (10 rubies each, value grows at level 15).
  if (bot.rubies >= 10 && Math.random() < 0.5) {
    const equipped = SLOTS
      .map((slot) => bot.inventory.find((i) => i.id === bot.equipment[slot]))
      .filter((i): i is Item => Boolean(i) && (i?.enchants.length ?? 0) < (i?.enchantSlots ?? 0));
    const item = equipped[randInt(0, Math.max(0, equipped.length - 1))];
    if (item) {
      bot.rubies -= 10;
      if (Math.random() < 0.6) {
        const el = ELEMENTS[randInt(0, 3)] ?? "fire";
        item.enchants.push({ id: uid("ench"), kind: "element", key: el, value: enchantValue("element", bot.level) });
      } else {
        const statKeys: StatId[] = ["attack", "defense", "fitness", "luck"]; // no speed enchant
        const key = statKeys[randInt(0, statKeys.length - 1)] ?? "attack";
        item.enchants.push({ id: uid("ench"), kind: "stat", key, value: enchantValue("stat", bot.level) });
      }
    }
  }
  if (bot.inventory.length > 40) {
    const equipped = new Set(Object.values(bot.equipment).filter(Boolean));
    bot.inventory = bot.inventory.filter((i) => equipped.has(i.id)).concat(
      bot.inventory.filter((i) => !equipped.has(i.id)).slice(-12));
  }
}

function simulateBots(state: GameState, now: number) {
  const elapsedHours = Math.min(24 * 14, Math.floor((now - state.lastBotTickAt) / HOUR));
  if (elapsedHours <= 0) return;
  state.lastBotTickAt += elapsedHours * HOUR;
  for (const bot of state.players.filter((p) => p.isBot)) {
    if (bot.botDayKey !== israelDayKey(now)) {
      bot.botDayKey = israelDayKey(now);
      bot.botGoldEarnedToday = 0;
      bot.botAttacksToday = 0;
      bot.botAttackedIdsToday = [];
    }
    // Bots run 1 quest per hour. Quest XP is fixed 8-23 (avg 15) at every
    // level; the XP needed for the next level rises by +150 each level
    // (200 to level 2, 350 to level 3, ...), so leveling slows gradually.
    for (let h = 0; h < elapsedHours; h++) {
      botHealTo80(bot);
      for (let q = 0; q < 1; q++) {
        if (bot.questPoints < 25) break;
        bot.questPoints -= 25;
        bot.questsDone += 1;
        const eff = effectiveStats(bot, clanHelpFor(state, bot));
        const winChance = Math.min(0.92, Math.max(0.35, 0.55 + eff.totalPower / (100 * Math.pow(1.35, bot.level - 1) * 2.2)));
        if (Math.random() < winChance) {
          bot.questsWon += 1;
          let gold = Math.round(avgQuestGold(bot.level) * rand(0.7, 1.3));
          if (bot.classId === "wizard") gold = Math.round(gold * 1.1);
          bot.gold += gold;
          bot.goldEarned += gold;
          bot.botGoldEarnedToday += gold;
          bot.rubies += bot.level <= 3 ? randInt(3, 8) : randInt(0, 2);
          // Luck tier: +5% chance per tier of an extra ruby (max +15%).
          if (Math.random() < luckTierRubyChance(luckTierOf(bot))) bot.rubies += 1;
          bot.mana += randInt(5, 20);
          gainXp(state, bot, questXp());
          bot.hp = Math.max(1, bot.hp - Math.round(bot.maxHp * rand(0.08, 0.22)));
          if (Math.random() < 0.4) {
            const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "ring";
            bot.inventory.push(makeItem(uid("item"), slot, bot.level, randInt(1, 3), "quest", now, 0.7));
          }
        } else {
          // Quest loss refunds 10 quest points.
          bot.questPoints += 10;
          bot.hp = Math.max(1, bot.hp - Math.round(bot.maxHp * rand(0.2, 0.4)));
        }
      }
      // After questing the bot tops up with a potion as needed,
      // keeping at least 80% HP.
      botHealTo80(bot);
    }
    botSpend(state, bot, now);
  }
}

// Amigo potion rule (Raviv, 2026-12-25): after every 3 auto-quests, and
// when the player is attacked, if HP is at 50% or less the system buys a
// potion sized to the player's level — the largest merchant potion
// available at that level (or the largest one the player can afford) —
// at its gold price, and fills HP up to full or the potion size. Above
// 50% nothing is bought. Between potions there is a wait (10 minutes
// with premium, 30 without — the same wait as manual potion use): if a
// potion was already taken inside the wait, no potion is bought now;
// the fill is owed (amigoPotionPending) and happens as soon as the wait
// ends, as long as HP is still at 50% or less. While the fill is owed
// and HP is below 50%, the amigo does no auto-quests.
type AmigoPotionResult =
  | { kind: "bought"; hp: number; gold: number }
  | { kind: "waiting"; dueAt: number }
  | { kind: "unaffordable" };
const amigoHpThreshold = (player: Player) => (player.maxHp * AMIGO_POTION_HP_PCT) / 100;
/** When the owed amigo fill may happen. Activating premium after the
 *  fill was scheduled shortens the wait to 10 minutes from the last
 *  potion; premium expiring does not lengthen a wait already scheduled. */
function amigoPotionDueAt(player: Player, now: number): number {
  const fromLast = player.lastPotionAt
    ? player.lastPotionAt + amigoPotionWaitMs(player, now)
    : 0;
  if (player.amigoPotionPending && player.amigoPotionDueAt) {
    return player.premiumUntil > now && fromLast
      ? Math.min(player.amigoPotionDueAt, fromLast)
      : player.amigoPotionDueAt;
  }
  return fromLast;
}
function amigoPotionCheck(player: Player, now: number): AmigoPotionResult | null {
  if (player.isBot || player.amigoUntil <= now) return null;
  if (player.hp > amigoHpThreshold(player)) {
    player.amigoPotionPending = false;
    player.amigoPotionDueAt = 0;
    return null;
  }
  const dueAt = amigoPotionDueAt(player, now);
  if (now < dueAt) {
    player.amigoPotionPending = true;
    player.amigoPotionDueAt = dueAt;
    return { kind: "waiting", dueAt };
  }
  const usable = POTIONS.filter((p) => player.level >= p.minLevel);
  const wanted = [...usable].reverse().find((p) => player.gold >= discounted(player, p.price, now));
  if (!wanted) {
    // Owed but not affordable yet: retry on later ticks (gifts/accrual
    // may cover it), and auto-quests stay paused below 50% HP.
    player.amigoPotionPending = true;
    player.amigoPotionDueAt = now;
    return { kind: "unaffordable" };
  }
  const price = discounted(player, wanted.price, now);
  player.gold -= price;
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + wanted.hp);
  player.lastPotionAt = now;
  player.potionCooldownUntil = now + amigoPotionWaitMs(player, now);
  // A small potion may still leave HP at 50% or less: the next fill is
  // owed after the wait, and auto-quests pause below 50% until then.
  if (player.hp <= amigoHpThreshold(player)) {
    player.amigoPotionPending = true;
    player.amigoPotionDueAt = now + amigoPotionWaitMs(player, now);
  } else {
    player.amigoPotionPending = false;
    player.amigoPotionDueAt = 0;
  }
  return { kind: "bought", hp: player.hp - before, gold: price };
}
/** Fill HP owed to amigo players whose potion wait has ended (checked
 *  on every tick, so it lands within a poll of the wait ending, and on
 *  login after being offline). Reports the purchase in an amigo
 *  message. Returns true when a potion was bought for `player`. */
function processAmigoPendingPotion(state: GameState, player: Player, now: number): boolean {
  if (player.isBot || !player.amigoPotionPending) return false;
  if (player.amigoUntil <= now) {
    player.amigoPotionPending = false;
    player.amigoPotionDueAt = 0;
    return false;
  }
  if (player.hp > amigoHpThreshold(player)) {
    player.amigoPotionPending = false;
    player.amigoPotionDueAt = 0;
    return false;
  }
  if (now < amigoPotionDueAt(player, now)) return false;
  const potion = amigoPotionCheck(player, now);
  if (potion?.kind !== "bought") return false;
  addMessage(state, "quest", "אמיגו מילא לך חיים 🤝",
    `החיים היו ב־${AMIGO_POTION_HP_PCT}% או פחות וזמן ההמתנה מהשיקוי הקודם נגמר, אז המערכת קנתה שיקוי לפי הרמה שלך ב־${fmt(potion.gold)} זהב ומילאה +${fmt(potion.hp)} נקודות חיים. החיים עכשיו ${fmt(player.hp)}/${fmt(player.maxHp)}.`);
  return true;
}
function processAmigoPendingPotions(state: GameState, now: number) {
  for (const player of state.players) processAmigoPendingPotion(state, player, now);
}

// Amigo account: up to 3 auto-quests an hour while active (online or
// offline), 25 quest points each, never letting the balance drop below
// the 1,200 floor, and only while HP is at least 50% — below 50% the
// amigo does no auto-quests until HP is back to 50% or more (hourly
// regeneration, a potion, or the owed amigo fill below). Manual quests
// never reduce or skip these: after 4 manual quests within one hour
// the amigo still does its 3 auto-quests in the next hour, and each
// hour has at most 3 slots — slots missed in an earlier hour are not
// made up or accumulated into a later hour. Pauses on an
// expedition and during Shabbat mode. If a tiger account is also
// active, the tiger joins these quests until the tiger account ends
// (better win chance, less damage taken). HP is topped up only by the
// potion rule above (every 3 auto-quests and when attacked, at 50% HP
// or less, subject to the wait between potions) — no other automatic
// healing for amigo players.
function processAmigoQuests(state: GameState, now: number) {
  for (const player of state.players) {
    if (player.isBot || player.amigoUntil <= now) continue;
    if (!player.amigoQuestAt) { player.amigoQuestAt = now; continue; }
    const elapsedHours = Math.min(24 * AMIGO_DAYS, Math.floor((now - player.amigoQuestAt) / HOUR));
    if (elapsedHours <= 0) continue;
    // Simulated quest times inside a catch-up batch, so the potion wait
    // is measured between the quests themselves, not from login time.
    const batchStartAt = player.amigoQuestAt;
    player.amigoQuestAt += elapsedHours * HOUR;
    if (player.activeExpedition || shabbatLock(player, now).locked) continue;
    const tigerActive = player.tigerUntil > now;
    let quests = 0;
    let wins = 0;
    let goldEarned = 0;
    let rubiesEarned = 0;
    let tierRubies = 0;
    let xpEarned = 0;
    let itemsFound = 0;
    let potionsBought = 0;
    let potionGoldSpent = 0;
    let potionHpRestored = 0;
    outer: for (let h = 0; h < elapsedHours; h++) {
      for (let q = 0; q < AMIGO_QUESTS_PER_HOUR; q++) {
        const questAt = batchStartAt + h * HOUR + ((q + 1) * HOUR) / AMIGO_QUESTS_PER_HOUR;
        // Owed potion fill: once the wait has ended, fill before the
        // next quest; while waiting and below 50% HP, no auto-quest.
        if (player.amigoPotionPending) {
          if (player.hp > amigoHpThreshold(player)) {
            player.amigoPotionPending = false;
            player.amigoPotionDueAt = 0;
          } else if (questAt >= amigoPotionDueAt(player, questAt)) {
            const potion = amigoPotionCheck(player, questAt);
            if (potion?.kind === "bought") {
              potionsBought += 1;
              potionGoldSpent += potion.gold;
              potionHpRestored += potion.hp;
            }
          }
        }
        // At most 3 auto-quests an hour, and only with at least 50% HP:
        // below that this slot is skipped (a later slot in the batch can
        // still run once an owed potion fill lifts HP back to 50%+).
        if (player.hp < (player.maxHp * AMIGO_AUTO_QUEST_MIN_HP_PCT) / 100) continue;
        if (player.questPoints - QUEST_POINT_COST < AMIGO_QUEST_POINTS_FLOOR) break outer;
        player.questPoints -= QUEST_POINT_COST;
        player.questsDone += 1;
        if (player.questDayKey !== israelDayKey(now)) {
          player.questDayKey = israelDayKey(now);
          player.questsToday = 0;
        }
        player.questsToday += 1;
        quests += 1;
        const eff = effectiveStats(player, clanHelpFor(state, player));
        const winChance = Math.min(0.95, Math.max(0.35,
          0.55 + eff.totalPower / (100 * Math.pow(1.35, player.level - 1) * 2.2) + (tigerActive ? 0.12 : 0)));
        if (Math.random() < winChance) {
          wins += 1;
          player.questsWon += 1;
          let gold = Math.round(avgQuestGold(player.level) * rand(0.7, 1.3));
          if (player.classId === "wizard") gold = Math.round(gold * 1.1);
          if (player.seasonQuestGoldBonusUntil > now) gold = Math.round(gold * 1.5);
          if (player.expedition15DoneAt) gold = Math.round(gold * 1.05);
          if (player.expedition30DoneAt) gold = Math.round(gold * 1.05);
          let rubies = player.level <= 3 ? randInt(5, 8) : player.level <= 8 ? randInt(1, 3) : Math.random() < 0.45 ? 1 : 0;
          if (player.expedition15DoneAt) rubies += randInt(2, 5);
          // Luck tier: +5% chance per tier of an extra ruby (max +15%).
          if (Math.random() < luckTierRubyChance(luckTierOf(player))) { rubies += 1; tierRubies += 1; }
          const xp = questXp();
          player.gold += gold;
          player.goldEarned += gold;
          player.rubies += rubies;
          player.mana += randInt(10, 30);
          gainXp(state, player, xp);
          goldEarned += gold;
          rubiesEarned += rubies;
          xpEarned += xp;
          player.hp = Math.max(1, player.hp - Math.round(player.maxHp * rand(0.08, 0.22) * (tigerActive ? 0.7 : 1)));
          if (Math.random() < 0.25 && player.inventory.length < 80) {
            const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "ring";
            const item = makeItem(uid("item"), slot, player.level, randInt(1, 3), "quest", questAt, 0.55);
            item.priceGold = Math.round(avgQuestGold(player.level) * 0.3);
            player.inventory.push(item);
            itemsFound += 1;
          }
        } else {
          // Quest loss refunds 10 quest points (never below the floor:
          // the refund only raises the balance).
          player.questPoints += 10;
          player.hp = Math.max(1, player.hp - Math.round(player.maxHp * rand(0.2, 0.4) * (tigerActive ? 0.7 : 1)));
        }
        // Every 3rd auto-quest: at 50% HP or less the system buys a
        // level-sized potion and fills HP (see amigoPotionCheck),
        // subject to the wait since the last potion.
        player.amigoQuestCount += 1;
        if (player.amigoQuestCount >= AMIGO_POTION_EVERY_QUESTS) {
          player.amigoQuestCount = 0;
          const potion = amigoPotionCheck(player, questAt);
          if (potion?.kind === "bought") {
            potionsBought += 1;
            potionGoldSpent += potion.gold;
            potionHpRestored += potion.hp;
          }
        }
      }
    }
    if (quests > 0 && !player.isBot) {
      addMessage(state, "quest", "אמיגו עבד בשבילך 🤝",
        `האמיגו עשה ${quests} משימות (${wins} ניצחונות)${tigerActive ? " והנמר הצטרף אליו" : ""}: +${fmt(goldEarned)} זהב, +${rubiesEarned} אבני אודם${tierRubies ? ` (מתוכן ${tierRubies} ממדרגת המזל 🍀)` : ""}, +${xpEarned} נקודות ניסיון${itemsFound ? ` ו־${itemsFound} חפצים לתיק` : ""}.${potionsBought ? ` החיים ירדו ל־${AMIGO_POTION_HP_PCT}% או פחות, אז המערכת קנתה ${potionsBought === 1 ? "שיקוי" : `${potionsBought} שיקויים`} לפי הרמה שלך ב־${fmt(potionGoldSpent)} זהב ומילאה +${fmt(potionHpRestored)} נקודות חיים.` : ""}${player.amigoPotionPending && player.hp <= amigoHpThreshold(player) ? ` החיים ב־${AMIGO_POTION_HP_PCT}% או פחות וכבר קיבלת שיקוי לאחרונה, אז המערכת תמלא חיים עם שיקוי לפי הרמה שלך מיד כשזמן ההמתנה ייגמר (${player.premiumUntil > now ? "10 דקות עם פרימיום" : "30 דקות בלי פרימיום"} מהשיקוי הקודם), אם החיים עדיין יהיו ב־${AMIGO_POTION_HP_PCT}% או פחות. עד שיש לפחות ${AMIGO_POTION_HP_PCT}% נקודות חיים האמיגו לא עושה משימות.` : ""} נקודות המשימה לא ירדו מתחת ל־${fmt(AMIGO_QUEST_POINTS_FLOOR)}.`);
    }
  }
}

// Protections every attacker must respect: beginner protection, invisible,
// Shabbat, 2 hours of protection after a previous attack, same clan, and
// former clan members for 10 hours. A player on an expedition CAN be
// attacked, but cannot strike back until the expedition ends or is cancelled.
function attackBlockedReason(state: GameState, attacker: Player, target: Player, now: number): string | null {
  if (now < ATTACKS_OPEN_AT) {
    return `התקיפות נפתחות ב־19:05 שעון ישראל (נותרו ${Math.ceil((ATTACKS_OPEN_AT - now) / 60_000)} דקות) — עד אז הבוטים קונים חפצים בזהב שצברו`;
  }
  if (attacker.clanId && attacker.clanId === target.clanId) return "חבר מסדר";
  if (target.formerClanId && attacker.clanId === target.formerClanId && target.formerClanUntil > now) {
    return `חבר מסדר לשעבר (הגנת 10 שעות, נותרו כ־${Math.ceil((target.formerClanUntil - now) / HOUR)} שעות)`;
  }
  if (attacker.formerClanId && target.clanId === attacker.formerClanId && attacker.formerClanUntil > now) {
    return `חבר מסדר לשעבר (הגנת 10 שעות, נותרו כ־${Math.ceil((attacker.formerClanUntil - now) / HOUR)} שעות)`;
  }
  // Beginner protection is only 3 successful quests — no 24-hour window.
  // After 3 successful quests a player (bot or human) can be attacked.
  if (target.questsWon < 3) {
    return `הגנת מתחילים — אפשר לתקוף אחרי 3 משימות מוצלחות (עשה ${target.questsWon}/3)`;
  }
  if (target.spells.invisible.until > now) return "בלתי נראה";
  if (!target.isBot && shabbatLock(target, now).locked) return "שמירת שבת";
  if (target.lastAttackedAt && now - target.lastAttackedAt < 2 * HOUR) {
    return `הגנת שעתיים מתקיפה קודמת (נותרו ${Math.ceil((2 * HOUR - (now - target.lastAttackedAt)) / 60_000)} דקות)`;
  }
  void state;
  return null;
}

function processBotAttacks(state: GameState, now: number) {
  const today = israelDayKey(now);
  const dueBots = state.players
    .filter((p) => p.isBot && p.botNextAttackAt > 0 && p.botNextAttackAt <= now)
    .sort((a, b) => a.botNextAttackAt - b.botNextAttackAt);

  for (const attacker of dueBots) {
    if (attacker.botDayKey !== today) {
      attacker.botDayKey = today;
      attacker.botAttacksToday = 0;
      attacker.botAttackedIdsToday = [];
      attacker.botGoldEarnedToday = 0;
    }
    const defer = (until: number) => {
      attacker.botNextAttackAt = Math.max(now + 15 * 60_000, until);
    };
    const scheduleNext = () => {
      // Bots attack each other 5 times a day at non-fixed times.
      if (attacker.botAttacksToday >= 5) {
        const tomorrowStart = nextIsraelMidnight(now);
        attacker.botNextAttackAt = randomTimeBetween(tomorrowStart, tomorrowStart + 4 * HOUR);
      } else {
        attacker.botNextAttackAt = now + rand(1.5 * HOUR, 4 * HOUR);
      }
    };
    if (attacker.botAttacksToday >= 5) { scheduleNext(); continue; }
    // An invisible bot cannot attack, and a bot on an expedition cannot
    // initiate a fight until the expedition ends or is cancelled.
    if (attacker.spells.invisible.until > now) {
      defer(attacker.spells.invisible.until + rand(15 * 60_000, HOUR));
      continue;
    }
    if (attacker.activeExpedition && attacker.activeExpedition.endsAt > now) {
      defer(attacker.activeExpedition.endsAt + rand(15 * 60_000, HOUR));
      continue;
    }
    // Bots top up to at least 80% HP before attacking.
    botHealTo80(attacker);
    if (attacker.hp <= 1) {
      defer(now + rand(HOUR, 3 * HOUR));
      continue;
    }

    const me = human(state);
    // A bot within one level of the human (below / same / above) attacks the
    // human once per 72 hours, respecting every protection.
    let defender: Player | undefined;
    if (
      me && Math.abs(attacker.level - me.level) <= 1 &&
      now - attacker.botLastHumanAttackAt >= 72 * HOUR &&
      !attacker.botAttackedIdsToday.includes(me.id) &&
      !attackBlockedReason(state, attacker, me, now)
    ) {
      defender = me;
    } else {
      // Otherwise attack another bot: 5 times a day, never the same player
      // twice in one day, within 2 levels below to 5 levels above.
      const targets = state.players.filter((pl) =>
        pl.isBot && pl.id !== attacker.id &&
        pl.level >= attacker.level - 2 && pl.level <= attacker.level + 5 &&
        !attacker.botAttackedIdsToday.includes(pl.id) &&
        !attackBlockedReason(state, attacker, pl, now));
      defender = targets[randInt(0, Math.max(0, targets.length - 1))];
    }
    if (!defender) {
      defer(now + rand(HOUR, 3 * HOUR));
      continue;
    }

    const result = runBattle(state, attacker, defender, now, true, now);
    applyBattleOutcome(state, attacker, defender, result, now, true);
    // After fighting (attacking or being attacked) bots potion back to 80%.
    botHealTo80(attacker);
    if (defender.isBot) botHealTo80(defender);
    attacker.botLastAttackAt = now;
    attacker.lastAttackAt = now;
    defender.lastAttackedAt = now;
    attacker.botAttacksToday += 1;
    attacker.botAttackedIdsToday.push(defender.id);
    if (!defender.isBot) attacker.botLastHumanAttackAt = now;
    scheduleNext();
  }
}

function resolveWars(state: GameState, now: number) {
  for (const war of state.wars) {
    if (war.finished) continue;
    const clanA = state.clans.find((c) => c.id === war.clanA);
    const clanB = state.clans.find((c) => c.id === war.clanB);
    if (!clanA || !clanB) { war.finished = true; continue; }
    // Bot members fight during the battle phase.
    if (now >= war.battleStartsAt && now < war.endsAt) {
      for (const clan of [clanA, clanB]) {
        for (const memberId of clan.memberIds) {
          const member = state.players.find((p) => p.id === memberId);
          if (!member?.isBot) continue;
          if (now - (war.lastBattleAt[memberId] ?? 0) < 12 * HOUR) continue;
          if (Math.random() < 0.4) continue;
          war.lastBattleAt[memberId] = now;
          const eff = effectiveStats(member, clan.helpPercent);
          war.damage[memberId] = (war.damage[memberId] ?? 0) + Math.round(eff.attack * rand(2.5, 5));
        }
      }
    }
    if (now >= war.endsAt) {
      const total = (clan: Clan) => clan.memberIds.reduce((sum, id) => sum + (war.damage[id] ?? 0), 0);
      const totalA = total(clanA);
      const totalB = total(clanB);
      const winner = totalA >= totalB ? clanA : clanB;
      const loser = winner === clanA ? clanB : clanA;
      const loot = Math.round(loser.treasury * 0.2);
      loser.treasury -= loot;
      winner.treasury += loot;
      loser.helpPercent = Math.max(0, loser.helpPercent - 1);
      winner.lastWarAgainst[loser.id] = now;
      loser.lastWarAgainst[winner.id] = now;
      clanA.warId = null;
      clanB.warId = null;
      war.finished = true;
      war.winnerClanId = winner.id;
      const allMembers = [...clanA.memberIds, ...clanB.memberIds];
      war.mvpPlayerId = allMembers.sort((a, b) => (war.damage[b] ?? 0) - (war.damage[a] ?? 0))[0] ?? null;
      const mvp = state.players.find((p) => p.id === war.mvpPlayerId);
      if (mvp) {
        const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "weapon";
        const prize = makeItem(uid("item"), slot, mvp.level, 6, "special", now, 1.4);
        prize.priceGold = avgQuestGold(mvp.level) * 30;
        mvp.inventory.push(prize);
        if (!mvp.isBot) addMessage(state, "clan", "מצטיין מלחמת המסדר 🏆", `עשית הכי הרבה נזק במלחמה וקיבלת חפץ יקר: ${prize.name}.`);
      }
      const me = human(state);
      if (me && (me.clanId === clanA.id || me.clanId === clanB.id)) {
        addMessage(state, "clan", "מלחמת המסדר הסתיימה",
          `${winner.name} ניצח את ${loser.name} (${fmt(Math.max(totalA, totalB))} מול ${fmt(Math.min(totalA, totalB))} נזק) ולקח ${fmt(loot)} זהב מהאוצר.`);
      }
    }
  }
}

// Bots contribute gold to their clan treasury every day (Raviv,
// 2026-12-24): one seventh of their weekly dues for their level and clan
// rank. The payment is logged as a regular dues entry and counts toward
// weeklyPaid, so it covers the weekly obligation — bots never build up
// dues debt or get expelled for non-payment. A bot short on gold pays
// whatever it has and keeps earning from quests as usual. Days missed
// while nobody opened the game are caught up in one payment, capped at
// 14 days like the bot quest simulation.
function botDailyClanDues(state: GameState, now: number) {
  const today = israelDayKey(now);
  const dayNumber = (key: string) => {
    const [y = 1970, m = 1, d = 1] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / DAY;
  };
  for (const bot of state.players) {
    if (!bot.isBot || !bot.clanId) continue;
    const clan = clanOf(state, bot);
    if (!clan) continue;
    bot.weeklyDebt = 0;
    bot.warnings = 0;
    const pay = (owed: number) => {
      const amount = Math.min(Math.floor(bot.gold), owed);
      if (amount <= 0) return;
      bot.gold -= amount;
      clan.treasury += amount;
      bot.weeklyPaid += amount;
      clan.treasuryLog.unshift({ playerId: bot.id, playerName: bot.name, type: "dues", amount, at: now });
      if (clan.treasuryLog.length > 300) clan.treasuryLog.length = 300;
    };
    // Entry payment: a bot that entered this clan pays one daily
    // contribution within 5 hours of entry, in addition to the regular
    // daily payment below.
    if (bot.botEntryDuesAt > 0 && now >= bot.botEntryDuesAt) {
      bot.botEntryDuesAt = 0;
      pay(dailyClanDues(bot.level, bot.clanRole));
    }
    if (bot.botDuesDayKey === today) continue;
    const days = bot.botDuesDayKey
      ? Math.min(14, Math.max(0, dayNumber(today) - dayNumber(bot.botDuesDayKey)))
      : 1;
    bot.botDuesDayKey = today;
    if (days <= 0) continue;
    pay(dailyClanDues(bot.level, bot.clanRole) * days);
  }
}

function processDues(state: GameState, now: number) {
  for (const player of state.players) {
    if (!player.clanId || !player.duesDueAt || now < player.duesDueAt) continue;
    const clan = clanOf(state, player);
    const due = weeklyDues(player.level, player.clanRole);
    const missing = Math.max(0, due - player.weeklyPaid);
    // Bots pay daily (botDailyClanDues), so they never accrue dues debt,
    // warnings or expulsion — even when a day's payment was partial.
    if (missing > 0 && player.clanRole !== "leader" && !player.isBot) {
      player.weeklyDebt += Math.round(missing * 1.1);
      player.warnings += 1;
      if (!player.isBot) {
        addMessage(state, "clan", "אזהרת תשלום שבועי 🚩",
          `לא שילמת את מלוא התשלום השבועי למסדר. החוב גדל ב־10% ועומד על ${fmt(player.weeklyDebt)} זהב. אזהרות: ${player.warnings}/3.`);
      }
      if (player.warnings >= 3 && clan) {
        clan.memberIds = clan.memberIds.filter((id) => id !== player.id);
        if (clan.deputyId === player.id) clan.deputyId = null;
        player.clanId = null;
        player.clanRole = null;
        player.clanBanUntil = now + 30 * DAY;
        player.warnings = 0;
        if (!player.isBot) addMessage(state, "clan", "הוצאת מהמסדר", "אחרי 3 אזהרות אי־תשלום יצאת אוטומטית מהמסדר. אי אפשר לחזור אליו במשך 30 יום.");
      }
    }
    player.weeklyPaid = 0;
    player.duesDueAt = now + 7 * DAY;
  }
}

// Before attacks open at 19:05, every bot buys the strongest merchant item
// it can afford for each slot (keeping its daily gold reserve), so the gold
// bots accumulated is spent on gear before anyone can attack them. Runs
// once; if the first load is already after 19:05 it still runs before the
// first bot attacks in that tick.
function botShoppingBeforeAttacks(state: GameState, now: number) {
  if (state.botShoppingBeforeAttacksV7) return;
  state.botShoppingBeforeAttacksV7 = true;
  for (const bot of state.players.filter((pl) => pl.isBot)) {
    const reserve = Math.round(bot.botGoldEarnedToday * (bot.botGoldReservePct / 100));
    for (const slot of SLOTS) {
      const current = bot.inventory.find((i) => i.id === bot.equipment[slot]);
      const currentTotal = current ? itemStatTotal(current) : -Infinity;
      for (let tier = 6; tier >= 1; tier--) {
        const offer = merchantOffer(bot.level, slot, tier, state.merchant.seed, 0, 0, 0);
        if (offer.priceGold <= 0 || bot.gold - reserve <= offer.priceGold) continue;
        if (itemStatTotal(offer) <= currentTotal) continue;
        bot.gold -= offer.priceGold;
        const item: Item = { ...offer, id: uid("item"), purchasedAt: now };
        delete (item as { offerKey?: string }).offerKey;
        bot.inventory.push(item);
        bot.equipment[slot] = item.id;
        break;
      }
    }
    botSpend(state, bot, now);
    botHealTo80(bot);
  }
  if (human(state)) {
    addMessage(state, "system", "התקיפות נפתחות ב־19:05 ⚔️",
      "הבוטים קנו חפצים בזהב שצברו. מ־19:05 שעון ישראל אפשר לתקוף שחקן שעשה 3 משימות מוצלחות — אין יותר הגנת 24 שעות.");
  }
}

function tick(state: GameState, now: number) {
  normalizeState(state);
  for (const player of state.players) accrue(state, player, now);
  simulateBots(state, now);
  // Owed amigo potion fills land as soon as the wait ends, before the
  // amigo's auto-quests resume.
  processAmigoPendingPotions(state, now);
  processAmigoQuests(state, now);
  botDailyAndAuction(state, now);
  botClanLife(state, now);
  resolveAuction(state, now);
  // Before expedition resolution, so an attack scheduled during a target's
  // expedition still knows the target could not strike back at that time.
  botShoppingBeforeAttacks(state, now);
  processBotAttacks(state, now);
  resolveExpeditions(state, now);
  resolveWars(state, now);
  botDailyClanDues(state, now);
  processDues(state, now);
  if (now >= state.merchant.refreshAt) {
    const me = human(state);
    state.merchant.seed = randInt(1, 999999);
    state.merchant.masteryAttackBonus = me ? Math.floor(me.upgradeCounts.attackMastery / 2) : 0;
    state.merchant.masteryDefenseBonus = me ? Math.floor(me.upgradeCounts.defenseMastery / 2) : 0;
    state.merchant.refreshAt = now + (me?.seasonMerchantHours || 24) * HOUR;
  }
  const me = human(state);
  if (me) {
    const retentionMs = me.settings.messageRetentionDays * DAY;
    state.messages = state.messages.filter((m) => now - m.at < retentionMs);
  }
  if (now >= state.seasonEndsAt) endSeason(state, now);
}

function endSeason(state: GameState, now: number) {
  const ranked = [...state.players].sort(
    (a, b) => effectiveStats(b, clanHelpFor(state, b)).totalPower - effectiveStats(a, clanHelpFor(state, a)).totalPower);
  const prizes = [
    "10,000 אבני אודם + 2 חפצים מיוחדים + 3 פרימיום",
    "6,000 אבני אודם + חפץ מיוחד + פרימיום + 10% הנחה בסוחר לשבוע",
    "2,000 אבני אודם + 3,000 זהב + 30% הנחה בסוחר לשבוע",
    "+50% זהב במשימות לשבוע + 3 אודם נוסף במשימה + עדכון סוחר 12 שעות + פרס מערכת כל 6 שעות",
  ];
  ranked.slice(0, 4).forEach((player, idx) => {
    state.hallOfFame.unshift({
      season: state.season, place: idx + 1, playerName: player.name, classId: player.classId,
      power: effectiveStats(player, clanHelpFor(state, player)).totalPower,
      prize: prizes[idx] ?? "", at: now,
    });
    if (idx === 0) { player.rubies += 10000; player.premiumTokens += 3; }
    if (idx === 1) { player.rubies += 6000; player.premiumTokens += 1; player.seasonMerchantDiscountPct = 10; player.seasonMerchantDiscountUntil = now + 7 * DAY; }
    if (idx === 2) { player.rubies += 2000; player.gold += 3000; player.seasonMerchantDiscountPct = 30; player.seasonMerchantDiscountUntil = now + 7 * DAY; }
    if (idx === 3) { player.seasonQuestGoldBonusUntil = now + 7 * DAY; player.seasonMerchantHours = 12; player.seasonGiftHours = 6; }
    if (idx <= 1) {
      const count = idx === 0 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "weapon";
        player.inventory.push(makeItem(uid("item"), slot, 1, 6, "special", now, 1.5));
      }
    }
  });
  // New season: everyone restarts at level 1, names/classes/hall/settings survive.
  for (const player of state.players) {
    const keep = {
      premiumTokens: player.premiumTokens, settings: player.settings,
      email: player.email, premiumUntil: player.premiumUntil, amigoUntil: player.amigoUntil,
      tigerUntil: player.tigerUntil,
      rubies: player.rubies, inventory: player.inventory.filter((i) => i.source === "special"),
      seasonMerchantDiscountUntil: player.seasonMerchantDiscountUntil,
      seasonMerchantDiscountPct: player.seasonMerchantDiscountPct,
      seasonQuestGoldBonusUntil: player.seasonQuestGoldBonusUntil,
      seasonGiftHours: player.seasonGiftHours, seasonMerchantHours: player.seasonMerchantHours,
    };
    const fresh = newPlayer(player.id, player.name, player.classId, player.isBot, now);
    Object.assign(player, fresh, keep, { createdAt: player.createdAt });
  }
  state.clans = [];
  state.wars = [];
  state.season += 1;
  state.seasonStartedAt = now;
  state.seasonEndsAt = now + 180 * DAY;
  addMessage(state, "system", "עונה חדשה התחילה!", `עונה ${state.season} נפתחה. כולם מתחילים מרמה 1. ארבעת החזקים מהעונה הקודמת נכנסו להיכל התהילה.`);
}

// ---------- battle ----------
interface Combatant {
  name: string; hp: number; maxHp: number; attack: number; defense: number;
  fitness: number; speed: number;
  elemental: Record<ElementId, number>;
  cardDefense: Record<ElementId, number>;
  royalSpear: boolean;
  tiger?: boolean;
  canCounter?: boolean;
}
function combatant(state: GameState, player: Player, now: number, useSpells: boolean): Combatant {
  const eff = effectiveStats(player, clanHelpFor(state, player));
  return {
    name: player.name, hp: player.hp, maxHp: player.maxHp,
    attack: eff.attack, defense: eff.defense, fitness: eff.fitness,
    speed: eff.speed, elemental: eff.elemental, cardDefense: eff.cardDefense,
    royalSpear: useSpells && player.spells.royalSpear.until > now,
    // Tiger joins quests and PvP (attack + defense). Clan-war battles
    // pass useSpells=false, so the tiger never fights in clan wars.
    tiger: useSpells && player.tigerUntil > now,
  };
}
function runBattle(
  state: GameState, attackerP: Player, defenderP: Player, now: number,
  useSpells = true, eventAt = now,
): BattleLog & { attackerHp: number; defenderHp: number } {
  const defenderOnExpedition = Boolean(
    defenderP.activeExpedition && defenderP.activeExpedition.endsAt > eventAt,
  );
  const defender = combatant(state, defenderP, now, useSpells);
  if (defenderOnExpedition) {
    // A player on an expedition can be attacked, but cannot attack back
    // until the expedition ends or is cancelled.
    defender.canCounter = false;
    defender.royalSpear = false;
    defender.tiger = false;
  }
  return {
    ...fight(combatant(state, attackerP, now, useSpells), defender),
    defenderOnExpedition,
  };
}
function fight(a: Combatant, d: Combatant): BattleLog & { attackerHp: number; defenderHp: number } {
  const rounds: BattleLog["rounds"] = [];
  let aHp = a.hp;
  let dHp = d.hp;
  // Base 5 hits; every 10 speed (items only, cap 50) adds a hit, so at
  // most 5 extra hits — 10 hits each when both fighters are at 50 speed.
  const aHits = 5 + Math.floor(Math.min(50, Math.max(0, a.speed)) / 10);
  const dHits = d.canCounter === false ? 0 : 5 + Math.floor(Math.min(50, Math.max(0, d.speed)) / 10);
  const strike = (from: Combatant, to: Combatant, royal: boolean) => {
    let base = Math.max(1, Math.round(from.attack * rand(0.75, 1.25) - to.defense * 0.35));
    if (royal) base *= 3;
    // Fitness defense: every 2 fitness of the defender cuts 1 from the
    // attacker's base damage, capped at 30% of the base damage.
    // Elemental (spell) damage below is never touched.
    base = Math.max(1, base - fitnessDamageCut(to.fitness, base));
    // Defense cards cut elemental damage per element (15% per card, 75% max).
    const elemental = Math.round(
      (Object.keys(from.elemental) as ElementId[])
        .reduce((sum, el) => sum + from.elemental[el] * (1 - to.cardDefense[el] / 100), 0),
    );
    return { base, elemental, total: base + elemental };
  };
  // Defender with royal spear strikes first.
  let aLeft = aHits;
  let dLeft = dHits;
  let aFirstRoyal = a.royalSpear;
  let dFirstRoyal = d.royalSpear;
  let turn: "a" | "d" = d.royalSpear && !a.royalSpear ? "d" : "a";
  // Tiger: up to 2 extra hits at 200% of the owner's power, immediately
  // after the owner's 2nd and 4th regular hits (player, enemy, player,
  // tiger, enemy, ...), only while neither fighter has surrendered.
  let aDone = 0;
  let dDone = 0;
  let aTigerLeft = a.tiger ? 2 : 0;
  let dTigerLeft = d.tiger && d.canCounter !== false ? 2 : 0;
  const tigerStrike = (owner: Combatant, targetHp: number): number => {
    const damage = Math.max(1, Math.round(owner.attack * 2));
    const nextHp = Math.max(1, targetHp - damage);
    rounds.push({ actor: `הנמר של ${owner.name}`, base: damage, elemental: 0, targetHp: nextHp, tiger: true });
    return nextHp;
  };
  while ((aLeft > 0 || dLeft > 0) && aHp > 1 && dHp > 1) {
    if (turn === "a" && aLeft > 0) {
      const hit = strike(a, d, aFirstRoyal);
      aFirstRoyal = false;
      dHp = Math.max(1, dHp - hit.total);
      rounds.push({ actor: a.name, base: hit.base, elemental: hit.elemental, targetHp: dHp, royal: hit.base > a.attack * 1.6 });
      aLeft -= 1;
      aDone += 1;
      if (aTigerLeft > 0 && aDone % 2 === 0 && aHp > 1 && dHp > 1) {
        aTigerLeft -= 1;
        dHp = tigerStrike(a, dHp);
      }
      turn = "d";
    } else if (turn === "d" && dLeft > 0) {
      const hit = strike(d, a, dFirstRoyal);
      dFirstRoyal = false;
      aHp = Math.max(1, aHp - hit.total);
      rounds.push({ actor: d.name, base: hit.base, elemental: hit.elemental, targetHp: aHp, royal: hit.base > d.attack * 1.6 });
      dLeft -= 1;
      dDone += 1;
      if (dTigerLeft > 0 && dDone % 2 === 0 && aHp > 1 && dHp > 1) {
        dTigerLeft -= 1;
        aHp = tigerStrike(d, aHp);
      }
      turn = "a";
    } else {
      turn = turn === "a" ? "d" : "a";
      if (aLeft <= 0 && dLeft <= 0) break;
    }
  }
  let winner: string;
  let surrender: string | null = null;
  if (dHp <= 1 && aHp > 1) { winner = a.name; surrender = `${d.name} נכנע עקב פציעותיו`; }
  else if (aHp <= 1 && dHp > 1) { winner = d.name; surrender = `${a.name} נכנע עקב פציעותיו`; }
  else {
    const aDealt = d.hp - dHp;
    const dDealt = a.hp - aHp;
    winner = aDealt >= dDealt ? a.name : d.name;
    const loser = winner === a.name ? d : a;
    if ((winner === a.name ? dHp : aHp) <= 1) surrender = `${loser.name} נכנע עקב פציעותיו`;
  }
  return {
    attackerName: a.name, defenderName: d.name, rounds, winnerName: winner,
    surrender, goldDelta: 0, attackerHp: aHp, defenderHp: dHp,
  };
}
function applyBattleOutcome(
  state: GameState, attacker: Player, defender: Player,
  result: BattleLog & { attackerHp: number; defenderHp: number }, now: number, notifyHuman = true,
): number {
  attacker.hp = result.attackerHp;
  defender.hp = result.defenderHp;
  const attackerWon = result.winnerName === attacker.name;
  const winner = attackerWon ? attacker : defender;
  const loser = attackerWon ? defender : attacker;
  winner.wins += 1;
  loser.losses += 1;
  if (attackerWon) attacker.attackWins += 1; else defender.defenseWins += 1;
  let loot = Math.min(Math.floor(loser.gold * 0.1), Math.round(avgQuestGold(winner.level) * 1.2));
  if (loser.expedition15DoneAt) loot = Math.round(loot * 1.25);
  if (winner.classId === "wizard") loot = Math.round(loot * 1.1);
  loot = Math.max(0, Math.min(loot, Math.floor(loser.gold)));
  loser.gold -= loot;
  winner.gold += loot;
  winner.goldEarned += loot;
  loser.goldLost += loot;
  result.goldDelta = attackerWon ? loot : -loot;
  gainXp(state, winner, questXp());
  // Amigo potion on being attacked (Raviv, 2026-12-25): a defender with
  // amigo active whose HP fell to 50% or less is filled with a
  // level-sized potion the system buys, subject to the wait since the
  // last potion (10 minutes with premium, 30 without). Inside the wait
  // the fill is owed and lands when the wait ends; until HP is at
  // least 50% the amigo does no auto-quests.
  let amigoPotionNote = "";
  if (!defender.isBot && defender.amigoUntil > now && defender.hp <= amigoHpThreshold(defender)) {
    const potion = amigoPotionCheck(defender, now);
    if (potion?.kind === "bought") {
      amigoPotionNote = ` החיים ירדו ל־${AMIGO_POTION_HP_PCT}% או פחות, אז האמיגו קנה שיקוי לפי הרמה שלך ב־${fmt(potion.gold)} זהב ומילא +${fmt(potion.hp)} נקודות חיים. החיים עכשיו ${fmt(defender.hp)}/${fmt(defender.maxHp)}.`;
    } else if (potion?.kind === "waiting") {
      const mins = Math.max(1, Math.ceil((potion.dueAt - now) / 60_000));
      amigoPotionNote = ` החיים ירדו ל־${AMIGO_POTION_HP_PCT}% או פחות, אבל כבר קיבלת שיקוי לאחרונה — האמיגו ימלא חיים עם שיקוי לפי הרמה שלך בעוד ${mins} דקות, מיד כשזמן ההמתנה ייגמר (${defender.premiumUntil > now ? "10 דקות עם פרימיום" : "30 דקות בלי פרימיום"} מהשיקוי הקודם), אם החיים עדיין יהיו ב־${AMIGO_POTION_HP_PCT}% או פחות. עד שיש לפחות ${AMIGO_POTION_HP_PCT}% נקודות חיים האמיגו לא עושה משימות.`;
    } else if (potion?.kind === "unaffordable") {
      amigoPotionNote = ` החיים ירדו ל־${AMIGO_POTION_HP_PCT}% או פחות, אבל אין מספיק זהב לשיקוי לפי הרמה שלך — האמיגו יקנה וימלא חיים ברגע שיהיה מספיק זהב, ולא יעשה משימות עד שיש לפחות ${AMIGO_POTION_HP_PCT}% נקודות חיים.`;
    }
  }
  const me = human(state);
  if (notifyHuman && me && (me.id === attacker.id || me.id === defender.id)) {
    const iAttacked = me.id === attacker.id;
    const iWon = result.winnerName === me.name;
    const expeditionNote = result.defenderOnExpedition
      ? ` ${defender.name} במסע ולכן לא תקף בחזרה.`
      : "";
    addMessage(state, iAttacked ? "attack" : "defense",
      iAttacked ? `תקפת את ${defender.name} — ${iWon ? "ניצחת!" : "הפסדת"}` : `${attacker.name} תקף אותך — ${iWon ? "ניצחת בהגנה!" : "הפסדת"}`,
      `${iWon ? `הרווחת ${fmt(loot)} זהב.` : `הפסדת ${fmt(loot)} זהב.`}${expeditionNote}${iAttacked ? "" : amigoPotionNote}`, result);
  }
  return loot;
}

// ---------- Shabbat ----------
function israelParts(now: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jerusalem", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(now));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { weekday: get("weekday"), hour: Number(get("hour")) % 24, minute: Number(get("minute")) };
}
function shabbatLock(player: Player, now: number): { locked: boolean; canReturn: boolean; endsLabel: string } {
  if (!player.settings.shabbat) return { locked: false, canReturn: false, endsLabel: "" };
  const { weekday, hour, minute } = israelParts(now);
  const mins = hour * 60 + minute;
  const endMins = player.settings.shabbatEnd === "19:30" ? 19 * 60 + 30 : 20 * 60;
  const inWindow = (weekday === "Fri" && mins >= 14 * 60) || (weekday === "Sat" && mins < endMins);
  if (!inWindow) return { locked: false, canReturn: false, endsLabel: "" };
  if (player.shabbatReturnedKey === israelDayKey(now)) return { locked: false, canReturn: false, endsLabel: "" };
  const canReturn = weekday === "Sat" && mins >= 19 * 60 + 30;
  return { locked: true, canReturn, endsLabel: `שבת ${player.settings.shabbatEnd}` };
}

// ---------- actions ----------
const actRequest = z.object({
  type: z.string().min(1).max(40),
  name: z.string().max(40).optional(),
  classId: z.string().max(20).optional(),
  stat: z.string().max(30).optional(),
  slot: z.string().max(20).optional(),
  tier: z.number().int().min(1).max(9).optional(),
  level: z.number().int().min(1).max(60).optional(),
  itemId: z.string().max(80).optional(),
  targetId: z.string().max(80).optional(),
  clanId: z.string().max(80).optional(),
  amount: z.number().min(0).max(1e12).optional(),
  rubies: z.number().int().min(0).max(1e9).optional(),
  text: z.string().max(600).optional(),
  category: z.string().max(40).optional(),
  spell: z.string().max(30).optional(),
  potionId: z.string().max(20).optional(),
  enchantKind: z.string().max(20).optional(),
  enchantKey: z.string().max(30).optional(),
  enchantId: z.string().max(80).optional(),
  siteId: z.string().max(30).optional(),
  messageId: z.string().max(80).optional(),
  chatId: z.string().max(80).optional(),
  flag: z.boolean().optional(),
  value: z.string().max(40).optional(),
  email: z.string().max(120).optional(),
  password: z.string().max(80).optional(),
  token: z.string().max(80).optional(),
});
type ActArgs = z.infer<typeof actRequest>;
interface ActResult { notice: string; battle?: BattleLog }

function merchantDiscountPct(player: Player, now: number): number {
  let pct = 0;
  if (player.classId === "elf") pct += 10;
  if (player.spells.discount.until > now) pct += 20;
  if (player.expeditionDiscountUntil > now) pct += 20;
  if (player.seasonMerchantDiscountUntil > now) pct += player.seasonMerchantDiscountPct;
  return Math.min(60, pct);
}
function discounted(player: Player, price: number, now: number): number {
  return Math.max(1, Math.round(price * (1 - merchantDiscountPct(player, now) / 100)));
}
function checkBuyCooldown(player: Player, key: string, now: number) {
  const last = player.lastBuyAtByKey[key] ?? 0;
  if (now - last < 5 * 60_000) {
    const secs = Math.ceil((5 * 60_000 - (now - last)) / 1000);
    throw new Error(`אפשר לקנות את אותו חפץ שוב בעוד ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} דקות.`);
  }
}

function namesTooSimilar(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  const x = norm(a);
  const y = norm(b);
  if (x === y) return true;
  const maxLen = Math.max(x.length, y.length);
  if (!maxLen) return false;
  // Levenshtein similarity
  const dp: number[][] = Array.from({ length: x.length + 1 }, (_, i) =>
    Array.from({ length: y.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      const row = dp[i];
      const prev = dp[i - 1];
      if (!row || !prev) continue;
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
  }
  const levSimilarity = 1 - (dp[x.length]?.[y.length] ?? maxLen) / maxLen;
  // Shared-character ratio (e.g. עקרב vs עורב share 3 of 4 letters = 75%)
  const counts = new Map<string, number>();
  for (const ch of x) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let common = 0;
  for (const ch of y) {
    const c = counts.get(ch) ?? 0;
    if (c > 0) { common += 1; counts.set(ch, c - 1); }
  }
  const commonRatio = common / maxLen;
  return levSimilarity >= 0.75 || commonRatio >= 0.75;
}
// Iterated FNV-1a hash for stored passwords / reset tokens. The game never
// stores or sends a plaintext password; a reset uses a one-time link code.
function hashSecret(value: string): string {
  let h = 2166136261;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i) + round;
      h = Math.imul(h, 16777619);
    }
  }
  return (h >>> 0).toString(36);
}
function handleAct(state: GameState, args: ActArgs, now: number): ActResult {
  const me = human(state);
  if (args.type === "register") {
    if (me) throw new Error("כבר יש לך דמות במשחק.");
    const name = (args.name ?? "").trim();
    if (name.length < 2) throw new Error("שם הדמות חייב להכיל לפחות 2 תווים.");
    if (state.players.some((p) => namesTooSimilar(p.name, name))) {
      throw new Error("שם דומה מדי לשם שכבר תפוס - נסה שם אחר.");
    }
    const classId = (args.classId ?? "warrior") as ClassId;
    if (!CLASSES[classId]) throw new Error("בחר דמות.");
    const player = newPlayer(uid("player"), name, classId, false, now);
    const email = (args.email ?? "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("כתובת המייל לא תקינה.");
    player.email = email;
    const password = args.password ?? "";
    if (password && password.length < 6) throw new Error("הסיסמה חייבת להכיל לפחות 6 תווים.");
    if (password) player.passwordHash = hashSecret(`${player.id}:${password}`);
    state.players.push(player);
    state.humanId = player.id;
    addMessage(state, "system", `ברוך הבא ל־Knight Wars, ${name}!`,
      `בחרת בדמות ${CLASSES[classId].name} (${CLASSES[classId].bonus}). יש לך הגנת שחקן חדש עד 3 משימות מוצלחות — אחריהן אפשר לתקוף אותך. פרס מערכת יגיע כל 12 שעות. בהצלחה, אביר!`);
    return { notice: `ברוך הבא, ${name}! הדמות שלך נוצרה.` };
  }
  if (args.type === "forgotLogin") {
    const email = (args.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("הכנס את המייל הרשום במשחק.");
    const account = state.players.find((pl) => !pl.isBot && pl.email.toLowerCase() === email);
    if (account) {
      // One-time password-reset link code, valid 30 minutes. Only its hash
      // is stored for verification; the code itself goes only to the admin
      // panel for delivery to the registered email — never back to whoever
      // submitted the form, and the existing password is never sent.
      const tokenBytes = new Uint8Array(16);
      crypto.getRandomValues(tokenBytes);
      const token = [...tokenBytes].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      state.passwordResets = (state.passwordResets ?? []).filter((r) => !r.used && r.expiresAt > now);
      state.passwordResets.unshift({
        playerId: account.id, email, tokenHash: hashSecret(token),
        expiresAt: now + 30 * 60_000, used: false,
      });
      state.adminTickets.unshift({
        id: uid("ticket"), category: "קישור לאיפוס סיסמה",
        text: `לשליחה למייל הרשום בלבד (${email}): קוד איפוס סיסמה ${token} (חד־פעמי, תקף 30 דקות)`, at: now,
      });
    }
    // Generic response either way, so the form never reveals whether an
    // email is registered.
    return {
      notice: "הבקשה נרשמה אצל האדמין. אם המייל רשום במשחק, האדמין ישלח אליו קישור לאיפוס סיסמה — חד־פעמי ותקף 30 דקות מרגע הבקשה. הכנס את הקוד מהמייל למטה עם סיסמה חדשה.",
    };
  }
  if (args.type === "resetPassword") {
    const token = (args.token ?? "").trim().toUpperCase();
    const password = args.password ?? "";
    if (!token) throw new Error("הכנס את קוד האיפוס מהקישור.");
    if (password.length < 6) throw new Error("הסיסמה החדשה חייבת להכיל לפחות 6 תווים.");
    const reset = (state.passwordResets ?? []).find(
      (r) => !r.used && r.expiresAt > now && r.tokenHash === hashSecret(token));
    if (!reset) {
      // Rate limit: 5 failed attempts invalidate every active reset code.
      for (const r of state.passwordResets ?? []) {
        if (!r.used && r.expiresAt > now) {
          r.attempts = (r.attempts ?? 0) + 1;
          if (r.attempts >= 5) r.used = true;
        }
      }
      throw new Error("קוד האיפוס לא תקף או שפג תוקפו. בקש קישור חדש.");
    }
    const account = state.players.find((pl) => pl.id === reset.playerId);
    if (!account) throw new Error("החשבון לא נמצא.");
    account.passwordHash = hashSecret(`${account.id}:${password}`);
    reset.used = true;
    return { notice: `הסיסמה של ${account.name} אופסה בהצלחה. אפשר להיכנס עם הסיסמה החדשה.` };
  }
  if (args.type === "reset") {
    const fresh = createWorld(now);
    fresh.hallOfFame = state.hallOfFame;
    Object.assign(state, fresh);
    return { notice: "המשחק אופס. אפשר להירשם מחדש." };
  }
  if (!me) throw new Error("קודם צריך להירשם ולבחור דמות.");

  const lock = shabbatLock(me, now);
  const allowedDuringShabbat = ["shabbatReturn", "setShabbat"];
  if (lock.locked && !allowedDuringShabbat.includes(args.type)) {
    throw new Error("שמירת שבת פעילה. המשחק יחזור במוצאי שבת, והכל ממשיך להצטבר.");
  }

  switch (args.type) {
    case "setShabbat": {
      const { weekday, hour } = israelParts(now);
      if (args.flag === false && weekday === "Fri" && hour >= 14) throw new Error("אי אפשר לבטל שמירת שבת אחרי שישי 14:00.");
      if (args.flag === false && weekday === "Sat" && lock.locked) throw new Error("בשבת אפשר לחזור לשחק רק מ־19:30, בלחיצה משולשת.");
      me.settings.shabbat = Boolean(args.flag);
      if (args.value === "19:30" || args.value === "20:00") me.settings.shabbatEnd = args.value;
      return { notice: me.settings.shabbat ? `שמירת שבת פעילה: שישי 14:00 עד שבת ${me.settings.shabbatEnd} (שעון ישראל).` : "שמירת שבת בוטלה." };
    }
    case "shabbatReturn": {
      if (!lock.canReturn) throw new Error("אפשר לחזור לשחק הכי מוקדם בשבת 19:30.");
      me.shabbatReturnedKey = israelDayKey(now);
      return { notice: "שבוע טוב! חזרת לשחק. כל מה שהצטבר מחכה לך." };
    }
    case "setSettings": {
      if (args.value === "2" || args.value === "30") me.settings.messageRetentionDays = Number(args.value) as 2 | 30;
      if (typeof args.flag === "boolean") me.settings.outsideContact = args.flag;
      return { notice: "ההגדרות נשמרו." };
    }
    case "upgradeStat": {
      const stat = args.stat as StatId;
      if (!STAT_NAMES[stat]) throw new Error("פרמטר לא מוכר.");
      if (stat === "speed") throw new Error("מהירות מגיעה רק מחפצים, עד 50. אי אפשר לשדרג אותה.");
      let cost = statUpgradeCost(me.upgradeCounts[stat]);
      if (me.classId === "elf") cost = Math.round(cost * 0.9);
      if (me.gold < cost) throw new Error(`חסר זהב: השדרוג עולה ${fmt(cost)} זהב.`);
      const tierBefore = luckTierOf(me);
      me.gold -= cost;
      me.upgradeCounts[stat] += 1;
      me.baseStats[stat] += 1;
      // Remember the upgrade so it can be cancelled within 5 minutes
      // (full gold refund) if it was a mistake.
      (me.statUpgradeUndo[stat as Exclude<StatId, "speed">] ??= [])
        .push({ cost, at: now, countAfter: me.upgradeCounts[stat] });
      if (stat === "luck") {
        const tier = luckTierOf(me);
        const ratio = (me.upgradeCounts.luck / me.level).toFixed(1);
        const tierNote = tier > tierBefore
          ? ` עלית למדרגת מזל ${tier}! 🍀 +${luckTierAuctionPct(tier)}% לפרמטרים במכירה פומבית ו־+${luckTierAuctionPct(tier)}% סיכוי לאבן אודם נוספת במשימה.`
          : tier > 0
            ? ` מדרגת מזל ${tier}: +${luckTierAuctionPct(tier)}% במכירה פומבית, +${luckTierAuctionPct(tier)}% סיכוי לאבן נוספת במשימה.`
            : ` עוד ${2 * me.level - me.upgradeCounts.luck} שדרוגי מזל למדרגה 1 (+5%).`;
        return { notice: `מזל שודרג ל־${me.baseStats[stat]} תמורת ${fmt(cost)} זהב. מזל משודרג: ${me.upgradeCounts.luck} (פי ${ratio} מהרמה).${tierNote} שדרגת בטעות? אפשר לבטל תוך 5 דקות בכפתור "בטל שדרוג" ולקבל את הזהב בחזרה.` };
      }
      return { notice: `${STAT_NAMES[stat]} שודרג ל־${me.baseStats[stat]} תמורת ${fmt(cost)} זהב. שדרגת בטעות? אפשר לבטל תוך 5 דקות בכפתור "בטל שדרוג" ולקבל את הזהב בחזרה.` };
    }
    case "upgradeHp": {
      let cost = hpUpgradeCost(me.hpUpgrades);
      if (me.classId === "elf") cost = Math.round(cost * 0.9);
      if (me.gold < cost) throw new Error(`חסר זהב: שדרוג חיים עולה ${fmt(cost)} זהב.`);
      me.gold -= cost;
      me.hpUpgrades += 1;
      me.maxHp += 10;
      me.hp += 10;
      (me.statUpgradeUndo.maxHp ??= []).push({ cost, at: now, countAfter: me.hpUpgrades });
      return { notice: `מקסימום החיים עלה ל־${fmt(me.maxHp)} (+10 מיד). שדרגת בטעות? אפשר לבטל תוך 5 דקות בכפתור "בטל שדרוג" ולקבל את הזהב בחזרה.` };
    }
    case "undoStatUpgrade": {
      // Cancel the last upgrade of one parameter, only within 5 minutes
      // of that upgrade: the parameter drops back, the next upgrade price
      // returns to what it was, and the full gold paid is refunded.
      const key = args.stat as UpgradeableStat;
      const isHp = key === "maxHp";
      if (!isHp && (!STAT_NAMES[key as StatId] || (key as string) === "speed")) throw new Error("פרמטר לא מוכר.");
      const stack = me.statUpgradeUndo?.[key] ?? [];
      const last = stack[stack.length - 1];
      if (!last) throw new Error("אין שדרוג לביטול. אפשר לבטל שדרוג פרמטר רק תוך 5 דקות מהשדרוג.");
      if (now - last.at > STAT_UPGRADE_UNDO_MS) {
        throw new Error("עברו יותר מ־5 דקות מהשדרוג, אי אפשר לבטל אותו יותר.");
      }
      const currentCount = isHp ? me.hpUpgrades : me.upgradeCounts[key as StatId];
      if (currentCount !== last.countAfter || currentCount <= 0) {
        throw new Error("השדרוג הזה כבר לא ניתן לביטול.");
      }
      stack.pop();
      me.gold += last.cost;
      if (isHp) {
        me.hpUpgrades -= 1;
        me.maxHp -= 10;
        // Reverse the +10 current HP the upgrade granted, without
        // dropping the player below 1 HP.
        me.hp = Math.max(1, Math.min(me.maxHp, me.hp - 10));
        return { notice: `שדרוג מקסימום החיים בוטל: חזרת ל־${fmt(me.maxHp)} חיים, ו־${fmt(last.cost)} זהב חזרו אליך.` };
      }
      const stat = key as StatId;
      me.upgradeCounts[stat] -= 1;
      me.baseStats[stat] -= 1;
      return { notice: `שדרוג ${STAT_NAMES[stat]} בוטל: חזרת ל־${me.baseStats[stat]}, ו־${fmt(last.cost)} זהב חזרו אליך.` };
    }
    case "equip": {
      const item = me.inventory.find((i) => i.id === args.itemId);
      if (!item) throw new Error("החפץ לא נמצא בתיק.");
      me.equipment[item.slot] = item.id;
      return { notice: `${item.name} הולבש על הדמות.` };
    }
    case "unequip": {
      const slot = args.slot as Slot;
      const itemId = me.equipment[slot];
      if (!itemId) throw new Error("המשבצת כבר ריקה.");
      me.equipment[slot] = null;
      const item = me.inventory.find((i) => i.id === itemId);
      return { notice: `${item?.name ?? "החפץ"} הורד מהדמות לתיק.` };
    }
    case "buyItem": {
      const slot = args.slot as Slot;
      const tier = args.tier ?? 1;
      const level = args.level ?? me.level;
      if (!SLOTS.includes(slot)) throw new Error("קטגוריה לא מוכרת.");
      if (level > me.level) throw new Error("אפשר לראות חפצי רמות הבאות, אבל לקנות רק מהרמה שלך.");
      if (level < me.level) throw new Error("אצל הסוחר קונים חפצים מהרמה הנוכחית שלך.");
      const offer = merchantOffer(level, slot, tier, state.merchant.seed,
        state.merchant.masteryAttackBonus, state.merchant.masteryDefenseBonus, effectiveStats(me).luck);
      checkBuyCooldown(me, offer.offerKey, now);
      const price = discounted(me, offer.priceGold, now);
      const priceRubies = offer.priceRubies ?? 0;
      if (me.gold < price) throw new Error(`חסר זהב: החפץ עולה ${fmt(price)} זהב.`);
      if (me.rubies < priceRubies) throw new Error(`החפץ עולה גם ${priceRubies} אבני אודם בנוסף לזהב.`);
      me.gold -= price;
      me.rubies -= priceRubies;
      me.lastBuyAtByKey[offer.offerKey] = now;
      const item: Item = { ...offer, id: uid("item"), purchasedAt: now, priceGold: price, priceRubies };
      delete (item as { offerKey?: string }).offerKey;
      me.inventory.push(item);
      me.purchases.unshift({ id: uid("buy"), itemId: item.id, label: item.name, gold: price, rubies: priceRubies, at: now, kind: "item" });
      return { notice: `ברכות! קנית ${item.weaponType ?? SLOT_NAMES[item.slot]}! החפץ בתיק — לחיצה כפולה תלביש אותו.` };
    }
    case "cancelPurchase": {
      const purchase = me.purchases.find((p) => p.id === args.itemId);
      if (!purchase) throw new Error("הרכישה לא נמצאה.");
      if (now - purchase.at > HOUR) throw new Error("אפשר לבטל רכישה רק עד שעה מהקנייה.");
      if (purchase.kind === "item" && purchase.itemId) {
        const item = me.inventory.find((i) => i.id === purchase.itemId);
        if (!item) throw new Error("החפץ כבר לא בתיק.");
        if (me.equipment[item.slot] === item.id) me.equipment[item.slot] = null;
        me.inventory = me.inventory.filter((i) => i.id !== item.id);
      } else if (purchase.kind === "potion") {
        const potionId = purchase.label;
        if ((me.potions[potionId] ?? 0) <= 0) throw new Error("השיקוי כבר נוצל.");
        me.potions[potionId] = (me.potions[potionId] ?? 1) - 1;
      } else if (purchase.kind === "deal") {
        if (purchase.label.includes("נקודות")) {
          if (me.questPoints < 1000) throw new Error("נקודות המשימה כבר נוצלו.");
          if (me.amigoUntil > now && me.questPoints - 1000 < AMIGO_QUEST_POINTS_FLOOR) {
            throw new Error(`בזמן שחשבון אמיגו פעיל אי אפשר לרדת מתחת ל־${fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה.`);
          }
          me.questPoints -= 1000;
        } else {
          if (me.mana < 500) throw new Error("המאנה כבר נוצלה.");
          me.mana -= 500;
        }
      } else if (purchase.kind === "enchant") {
        // Enchants and defense cards sell back within an hour for a full
        // refund, as long as they were not used on an item.
        const idx = me.looseEnchants.findIndex((e) => e.id === purchase.itemId);
        if (idx < 0) throw new Error("כבר נעשה שימוש על חפץ — אי אפשר למכור חזרה.");
        me.looseEnchants.splice(idx, 1);
      }
      // Merchant items: only 2 cancellations at a full 100% refund per
      // hour of purchases; the 3rd item and onward refund 50% of the gold
      // and 40% of the rubies. Potions, deals, enchants and cards keep
      // their full refund within the hour.
      let refundGold = purchase.gold;
      let refundRubies = purchase.rubies;
      let partial = false;
      if (purchase.kind === "item") {
        const quote = merchantRefundQuote(me, purchase.gold, purchase.rubies, now);
        refundGold = quote.gold;
        refundRubies = quote.rubies;
        partial = !quote.full;
        if (quote.full) me.merchantFullRefunds.push({ refundAt: now, purchasedAt: purchase.at });
      }
      me.gold += refundGold;
      me.rubies += refundRubies;
      me.purchases = me.purchases.filter((p) => p.id !== purchase.id);
      const refundText = `${fmt(refundGold)} זהב${refundRubies ? ` ו־${fmt(refundRubies)} אבני אודם` : ""}`;
      return {
        notice: partial
          ? `הרכישה בוטלה. כבר ביטלת ${MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא בשעה האחרונה, לכן הוחזרו רק ${MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־${MERCHANT_PARTIAL_RUBY_PCT}% מאבני האודם: ${refundText}.`
          : `הרכישה בוטלה. הוחזרו ${refundText}.`,
      };
    }
    case "sellItem": {
      const item = me.inventory.find((i) => i.id === args.itemId);
      if (!item) throw new Error("החפץ לא נמצא בתיק.");
      // Selling from the bag: 50% of value after an hour. A merchant item
      // sold back within an hour of purchase follows the cancellation
      // rule: only 2 items at a full 100% refund, the 3rd and onward get
      // 50% of the gold and 40% of the rubies paid.
      // Auction items: 50% of the gold and only 20% of the rubies,
      // or 100% of both within an hour of the auction ending.
      // Attached defense cards pay 8 rubies each, other enchants 4 each,
      // on top of the item gold.
      let gold: number;
      let rubies: number;
      let partialMerchantRefund = false;
      let merchantFullRefundPurchasedAt: number | undefined;
      if (item.source === "auction") {
        const withinHour = now - (item.auctionEndedAt ?? item.purchasedAt) < HOUR;
        gold = withinHour ? item.priceGold : Math.round(item.priceGold / 2);
        rubies = withinHour ? (item.priceRubies ?? 0) : Math.round((item.priceRubies ?? 0) * 0.2);
        rubies += attachedSellRubies(item.enchants);
      } else if (item.source === "merchant" && now - item.purchasedAt < HOUR) {
        const quote = merchantRefundQuote(me, item.priceGold, item.priceRubies ?? 0, now);
        gold = quote.gold;
        rubies = quote.rubies + attachedSellRubies(item.enchants);
        partialMerchantRefund = !quote.full;
        if (quote.full) {
          me.merchantFullRefunds.push({ refundAt: now, purchasedAt: item.purchasedAt });
          merchantFullRefundPurchasedAt = item.purchasedAt;
        }
      } else {
        gold = Math.round(item.priceGold / 2);
        rubies = Math.round((item.priceRubies ?? 0) * 0.5) + attachedSellRubies(item.enchants);
      }
      if (me.equipment[item.slot] === item.id) me.equipment[item.slot] = null;
      me.inventory = me.inventory.filter((i) => i.id !== item.id);
      // The purchase can no longer be cancelled separately.
      me.purchases = me.purchases.filter((p) => p.itemId !== item.id);
      me.gold += gold;
      me.rubies += rubies;
      me.sales.unshift({ id: uid("sale"), item, gold, rubies, at: now, merchantFullRefundPurchasedAt });
      const saleText = `מכרת ${item.name} תמורת ${fmt(gold)} זהב${rubies ? ` ו־${rubies} אבני אודם` : ""}. אפשר לבטל מכירה תוך 24 שעות.`;
      return {
        notice: partialMerchantRefund
          ? `כבר ביטלת ${MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא בשעה האחרונה, לכן קיבלת רק ${MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־${MERCHANT_PARTIAL_RUBY_PCT}% מאבני האודם ששילמת. ${saleText}`
          : saleText,
      };
    }
    case "undoSale": {
      const sale = me.sales.find((s) => s.id === args.itemId);
      if (!sale) throw new Error("המכירה לא נמצאה.");
      if (now - sale.at > DAY) throw new Error("אפשר לבטל מכירה רק תוך 24 שעות.");
      if (me.gold < sale.gold || me.rubies < sale.rubies) throw new Error("אין לך מספיק זהב/אודם כדי לבטל את המכירה.");
      me.gold -= sale.gold;
      me.rubies -= sale.rubies;
      me.inventory.push(sale.item);
      me.sales = me.sales.filter((s) => s.id !== sale.id);
      // Undoing a full-refund merchant sale gives the full-refund slot back.
      if (sale.merchantFullRefundPurchasedAt != null) {
        const idx = me.merchantFullRefunds
          .map((r, i) => ({ r, i }))
          .filter(({ r }) => r.purchasedAt === sale.merchantFullRefundPurchasedAt)
          .pop()?.i;
        if (idx != null) me.merchantFullRefunds.splice(idx, 1);
      }
      return { notice: `המכירה בוטלה. ${sale.item.name} חזר לתיק.` };
    }
    case "buyEnchant": {
      const kind = args.enchantKind === "element" ? "element" : "stat";
      const key = args.enchantKey ?? "";
      const validElement = ["fire", "ice", "poison", "lightning"].includes(key);
      const validStat = ["attack", "defense", "fitness", "luck"].includes(key);
      if (kind === "element" && !validElement) throw new Error("יסוד לא מוכר.");
      if (kind === "stat" && key === "speed") throw new Error("אין כישוף מהירות אצל הסוחר. מהירות מגיעה רק מחפצים, עד 50.");
      if (kind === "stat" && !validStat) throw new Error("פרמטר לא מוכר.");
      checkBuyCooldown(me, `enchant-${kind}-${key}`, now);
      if (me.rubies < 10) throw new Error("כישוף עולה 10 אבני אודם.");
      me.rubies -= 10;
      me.lastBuyAtByKey[`enchant-${kind}-${key}`] = now;
      const enchant: Enchant = {
        id: uid("ench"), kind,
        key: key as ElementId | StatId,
        value: enchantValue(kind, me.level),
        purchasedAt: now,
      };
      me.looseEnchants.push(enchant);
      me.purchases.unshift({ id: uid("buy"), itemId: enchant.id, label: `כישוף ${kind === "element" ? ELEMENT_NAMES[key as ElementId] : STAT_NAMES[key as StatId]}`, gold: 0, rubies: 10, at: now, kind: "enchant" });
      return { notice: `ברכות! קנית קסם ${enchant.value} ${kind === "element" ? ELEMENT_NAMES[key as ElementId] : STAT_NAMES[key as StatId]}! הצמד אותו לחפץ מהתיק.` };
    }
    case "buyCard": {
      const element = (args.enchantKey ?? "") as ElementId;
      if (!(["fire", "ice", "poison", "lightning"] as string[]).includes(element)) {
        throw new Error("יסוד לא מוכר.");
      }
      if (me.level < CARD_UNLOCK_LEVEL) {
        throw new Error(`קלפי הגנה נפתחים ברמה ${CARD_UNLOCK_LEVEL}. אתה ברמה ${me.level}.`);
      }
      if (cardCount(me, element) >= CARD_MAX_PER_ELEMENT) {
        throw new Error(`אפשר להחזיק עד ${CARD_MAX_PER_ELEMENT} קלפי הגנה מ${ELEMENT_NAMES[element]} (75% הגנה).`);
      }
      checkBuyCooldown(me, `card-${element}`, now);
      if (me.rubies < CARD_PRICE_RUBIES) throw new Error(`קלף הגנה עולה ${CARD_PRICE_RUBIES} אבני אודם.`);
      me.rubies -= CARD_PRICE_RUBIES;
      me.lastBuyAtByKey[`card-${element}`] = now;
      const card: Enchant = { id: uid("card"), kind: "card", key: element, value: CARD_DEFENSE_PCT, transfers: 0, purchasedAt: now };
      me.looseEnchants.push(card);
      me.purchases.unshift({
        id: uid("buy"), itemId: card.id, label: `קלף הגנה מ${ELEMENT_NAMES[element]}`,
        gold: 0, rubies: CARD_PRICE_RUBIES, at: now, kind: "enchant",
      });
      return { notice: `ברכות! קנית קלף! קלף הגנה מ${ELEMENT_NAMES[element]} (${CARD_DEFENSE_PCT}% הגנה) — הצמד אותו לחפץ מהתיק בבסיס.` };
    }
    case "attachEnchant": {
      const item = me.inventory.find((i) => i.id === args.itemId);
      const enchant = me.looseEnchants.find((e) => e.id === args.enchantId);
      if (!item || !enchant) throw new Error("החפץ או הכישוף לא נמצאו.");
      if (enchant.kind === "stat" && enchant.key === "speed") throw new Error("אי אפשר להצמיד כישוף מהירות. מהירות מגיעה רק מחפצים, עד 50.");
      if (item.enchantSlots === 0) throw new Error("לחפץ הזה אי אפשר להצמיד כשפים.");
      if (item.enchants.length >= item.enchantSlots) throw new Error(`החפץ הזה מקבל עד ${item.enchantSlots} כשפים.`);
      // The number of bonus types on an item (damage / parameters / card)
      // may not exceed its enchant slots.
      const typesAfter = new Set<string>();
      for (const [k, v] of Object.entries(item.elemental)) if (v) typesAfter.add(`el-${k}`);
      for (const e of item.enchants) typesAfter.add(`${e.kind}-${e.key}`);
      typesAfter.add(`${enchant.kind}-${enchant.key}`);
      if (typesAfter.size > item.enchantSlots) {
        throw new Error(`לחפץ יש ${item.enchantSlots} מקומות קסם ו־${bonusTypeCount(item)} סוגי בונוס. אי אפשר להוסיף סוג בונוס נוסף.`);
      }
      item.enchants.push(enchant);
      me.looseEnchants = me.looseEnchants.filter((e) => e.id !== enchant.id);
      return { notice: enchant.kind === "card"
        ? `קלף ההגנה הוצמד ל־${item.name}. אפשר להעביר אותו לחפץ אחר פעמיים — אחרי ההעברה השנייה הוא נעול על החפץ.`
        : `הכישוף הוצמד ל־${item.name}.` };
    }
    case "transferCard": {
      // A defense card can move from one item to another twice; after the
      // 2nd transfer it is locked on its item and cannot be removed —
      // selling the item then pays 8 rubies for the card plus item gold.
      const from = me.inventory.find((i) => i.id === args.itemId);
      const target = me.inventory.find((i) => i.id === args.targetId);
      const card = from?.enchants.find((e) => e.id === args.enchantId && e.kind === "card");
      if (!from || !target || !card) throw new Error("החפץ, חפץ היעד או הקלף לא נמצאו.");
      if (target.id === from.id) throw new Error("הקלף כבר על החפץ הזה.");
      if ((card.transfers ?? 0) >= 2) {
        throw new Error("הקלף כבר הועבר פעמיים ונעול על החפץ — אי אפשר להוריד או להעביר אותו. במכירת החפץ תקבל 8 אבני אודם על הקלף.");
      }
      if (target.enchantSlots === 0) throw new Error("לחפץ היעד אי אפשר להצמיד קלפים.");
      if (target.enchants.length >= target.enchantSlots) throw new Error(`חפץ היעד מקבל עד ${target.enchantSlots} כשפים וקלפים.`);
      const typesAfter = new Set<string>();
      for (const [k, v] of Object.entries(target.elemental)) if (v) typesAfter.add(`el-${k}`);
      for (const e of target.enchants) typesAfter.add(`${e.kind}-${e.key}`);
      typesAfter.add(`${card.kind}-${card.key}`);
      if (typesAfter.size > target.enchantSlots) {
        throw new Error(`לחפץ היעד יש ${target.enchantSlots} מקומות קסם ו־${bonusTypeCount(target)} סוגי בונוס. אי אפשר להוסיף סוג בונוס נוסף.`);
      }
      from.enchants = from.enchants.filter((e) => e.id !== card.id);
      card.transfers = (card.transfers ?? 0) + 1;
      target.enchants.push(card);
      return { notice: card.transfers >= 2
        ? `קלף ההגנה הועבר ל־${target.name} (העברה 2 מתוך 2) — עכשיו הוא נעול על החפץ ואי אפשר להוריד אותו. במכירת החפץ תקבל 8 אבני אודם על הקלף ועוד הזהב של החפץ.`
        : `קלף ההגנה הועבר ל־${target.name} (העברה 1 מתוך 2) — אפשר להעביר אותו עוד פעם אחת.` };
    }
    case "buyPotion": {
      const potion = POTIONS.find((p) => p.id === args.potionId);
      if (!potion) throw new Error("שיקוי לא מוכר.");
      if (me.level < potion.minLevel) throw new Error(`השיקוי זמין מרמה ${potion.minLevel}.`);
      checkBuyCooldown(me, `potion-${potion.id}`, now);
      const price = discounted(me, potion.price, now);
      if (me.gold < price) throw new Error(`חסר זהב: השיקוי עולה ${fmt(price)} זהב.`);
      me.gold -= price;
      me.lastBuyAtByKey[`potion-${potion.id}`] = now;
      me.potions[potion.id] = (me.potions[potion.id] ?? 0) + 1;
      me.purchases.unshift({ id: uid("buy"), itemId: null, label: potion.id, gold: price, rubies: 0, at: now, kind: "potion" });
      return { notice: `ברכות! קנית שיקוי! השיקוי בתיק — הוא לא ממלא חיים מיד, משתמשים בו מהתיק בבסיס.` };
    }
    case "buyDeal": {
      const deal = args.category === "mana" ? "mana" : "questPoints";
      const lastAt = me.merchantDealAt[deal];
      if (now - lastAt < 72 * HOUR) {
        throw new Error(`אפשר לקנות שוב בעוד ${Math.ceil((72 * HOUR - (now - lastAt)) / HOUR)} שעות (פעם ב־72 שעות).`);
      }
      if (me.rubies < 50) throw new Error("המבצע עולה 50 אבני אודם.");
      me.rubies -= 50;
      me.merchantDealAt[deal] = now;
      if (deal === "questPoints") me.questPoints += 1000;
      else me.mana += 500;
      me.purchases.unshift({
        id: uid("buy"), itemId: null,
        label: deal === "questPoints" ? "1,000 נקודות משימה" : "500 מאנה",
        gold: 0, rubies: 50, at: now, kind: "deal",
      });
      return { notice: deal === "questPoints" ? "ברכות! קנית נקודות משימה! נוספו לך 1,000 נקודות משימה." : "ברכות! קנית מאנה! נוספו לך 500 מאנה." };
    }
    case "usePotion": {
      const potion = POTIONS.find((p) => p.id === args.potionId);
      if (!potion) throw new Error("שיקוי לא מוכר.");
      if ((me.potions[potion.id] ?? 0) <= 0) throw new Error("אין לך את השיקוי הזה בתיק.");
      if (now < me.potionCooldownUntil) {
        const mins = Math.ceil((me.potionCooldownUntil - now) / 60000);
        throw new Error(`אפשר להשתמש בשיקוי שוב בעוד ${mins} דקות.`);
      }
      if (me.hp >= me.maxHp) throw new Error("החיים כבר מלאים.");
      me.potions[potion.id] = (me.potions[potion.id] ?? 1) - 1;
      me.hp = Math.min(me.maxHp, me.hp + potion.hp);
      me.lastPotionAt = now;
      me.potionCooldownUntil = now + amigoPotionWaitMs(me, now);
      // An owed amigo fill is measured from this potion too; if this
      // potion already lifted HP above 50%, nothing is owed anymore.
      if (me.amigoPotionPending) {
        if (me.hp > amigoHpThreshold(me)) {
          me.amigoPotionPending = false;
          me.amigoPotionDueAt = 0;
        } else {
          me.amigoPotionDueAt = now + amigoPotionWaitMs(me, now);
        }
      }
      return { notice: `שתית שיקוי +${potion.hp} חיים. החיים עכשיו ${fmt(me.hp)}/${fmt(me.maxHp)}.` };
    }
    case "refreshMerchant": {
      if (me.rubies < 100) throw new Error("רענון הסוחר עולה 100 אבני אודם.");
      me.rubies -= 100;
      state.merchant.seed = randInt(1, 999999);
      state.merchant.masteryAttackBonus = Math.floor(me.upgradeCounts.attackMastery / 2);
      state.merchant.masteryDefenseBonus = Math.floor(me.upgradeCounts.defenseMastery / 2);
      state.merchant.refreshAt = now + (me.seasonMerchantHours || 24) * HOUR;
      return { notice: "הסחורה אצל הסוחר התחדשה. השעון התאפס." };
    }
    case "skipCooldown": {
      if (now - me.lastAttackAt >= 5 * 60_000) throw new Error("אין זמן המתנה פעיל.");
      if (me.rubies < 1) throw new Error("סיום זמן ההמתנה עולה 1 אבן אודם.");
      me.rubies -= 1;
      me.lastAttackAt = 0;
      return { notice: "זמן ההמתנה הסתיים תמורת 1 אבן אודם. אפשר לתקוף או לצאת למשימה." };
    }
    case "startQuest": {
      if (now - me.lastAttackAt < 5 * 60_000) {
        throw new Error(`אחרי תקיפת שחקן מחכים 5 דקות לפני משימה או תקיפה נוספת. נותרו ${Math.ceil((5 * 60_000 - (now - me.lastAttackAt)) / 1000)} שניות, או סיים את הזמן ב־1 אבן אודם.`);
      }
      if (me.activeExpedition) throw new Error("בזמן מסע אי אפשר לעשות משימות או להילחם.");
      if (me.activeQuest) throw new Error("כבר יש משימה פעילה. חכה שתסתיים.");
      if (me.questPoints < 25) throw new Error("משימה עולה 25 נקודות משימה.");
      if (me.amigoUntil > now && me.questPoints - QUEST_POINT_COST < AMIGO_QUEST_POINTS_FLOOR) {
        throw new Error(`בזמן שחשבון אמיגו פעיל אי אפשר לרדת מתחת ל־${fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה. יש לך ${fmt(me.questPoints)} — חכה שיצטברו עוד נקודות.`);
      }
      if (me.hp <= 1) throw new Error("אתה על נקודת חיים אחת! קח שיקוי או חכה להתאוששות לפני משימה.");
      const site = QUEST_SITES.find((s) => s.id === args.siteId) ?? QUEST_SITES[1];
      if (!site) throw new Error("אתר משימה לא מוכר.");
      if (site.expedition === 15 && !me.expedition15DoneAt) {
        throw new Error("מפת מסע רמה 15 נפתחת רק אחרי השלמת מסע רמה 15.");
      }
      if (site.expedition === 30 && !me.expedition30DoneAt) {
        throw new Error("מפת מסע רמה 30 נפתחת רק אחרי השלמת מסע רמה 30.");
      }
      me.questPoints -= 25;
      const list = site.enemies;
      me.activeQuest = {
        siteId: site.id, siteName: site.name,
        enemyName: list[randInt(0, list.length - 1)] ?? "יצור פרא",
        difficulty: site.difficulty, loot: site.loot, endsAt: now + 10 * 60_000,
      };
      // Amigo rule (Raviv, 2026-12-25): manual quests never reduce or
      // skip the amigo's auto-quests. The log is kept only to show the
      // rule note once, on the 4th manual quest within one hour.
      let amigoNote = "";
      if (me.amigoUntil > now) {
        me.manualQuestLog = [...(me.manualQuestLog ?? []).filter((t) => now - t < HOUR), now];
        if (me.manualQuestLog.length === AMIGO_MANUAL_QUESTS_PER_HOUR) {
          amigoNote = ` אם עשית ${AMIGO_MANUAL_QUESTS_PER_HOUR} משימות ידניות בתוך שעה אחת, האמיגו יעשה ${AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה הבאה, לא משלים מספר משימות מהשעה הקודמת.`;
        }
      }
      return { notice: `יצאת למשימה ב${site.name} נגד ${me.activeQuest.enemyName}. המשימה תסתיים בעוד 10 דקות.${amigoNote}` };
    }
    case "claimQuest": {
      if (!me.activeQuest) throw new Error("אין משימה פעילה.");
      if (now < me.activeQuest.endsAt) throw new Error("המשימה עדיין לא הסתיימה.");
      const quest = me.activeQuest;
      me.activeQuest = null;
      me.questsDone += 1;
      if (me.questDayKey !== israelDayKey(now)) { me.questDayKey = israelDayKey(now); me.questsToday = 0; }
      me.questsToday += 1;
      const eff = effectiveStats(me, clanHelpFor(state, me));
      const scale = Math.pow(1.35, me.level - 1);
      const questSite = QUEST_SITES.find((x) => x.id === quest.siteId);
      const isExpeditionQuest = Boolean(me.expedition15DoneAt);
      // Regular quest creatures hit for 30-50 damage; expedition-15 map
      // creatures 50-80, expedition-30 map creatures 65-95, all scaled by
      // the place's difficulty grade. Early levels scale down so a new
      // knight can survive.
      const desiredHit = questSite?.expedition === 30
        ? Math.min(95, 65 + Math.max(0, me.level - 30) * 2) * quest.difficulty
        : isExpeditionQuest
          ? Math.min(80, 50 + Math.max(0, me.level - 15) * 2) * quest.difficulty
          : Math.min(50, 9 + me.level * 2.4) * quest.difficulty;
      // Compensate defense and the fitness cut (2 fitness = -1 base
      // damage, capped at 30%) so the creature still hits for desiredHit.
      const fitnessCut = Math.min(Math.floor(eff.fitness / 2), Math.round(desiredHit * 3 / 7));
      const enemyAttack = Math.round(desiredHit + eff.defense * 0.35 + fitnessCut);
      const enemy: Parameters<typeof fight>[1] = {
        name: quest.enemyName,
        hp: Math.round((70 + me.level * 25) * quest.difficulty * Math.pow(1.18, me.level - 1)),
        maxHp: Math.round((70 + me.level * 25) * quest.difficulty * Math.pow(1.18, me.level - 1)),
        attack: enemyAttack,
        defense: Math.round((6 + me.level * 3) * quest.difficulty * scale * 0.5),
        fitness: me.level * 2, speed: Math.min(50, me.level),
        // Creature elemental damage is spread across the four elements, so
        // defense cards help in quests too.
        elemental: (() => {
          const each = Math.round(me.level * quest.difficulty) / 4;
          return { fire: each, ice: each, poison: each, lightning: each };
        })(),
        cardDefense: { fire: 0, ice: 0, poison: 0, lightning: 0 },
        royalSpear: false,
      };
      const result = fight(combatant(state, me, now, true), enemy);
      me.hp = result.attackerHp;
      const won = result.winnerName === me.name;
      // Result scene: sad/angry creature + enemy HP 0 on a win, celebrating
      // creature + full enemy HP on a loss; variant picked at random.
      const variants = QUEST_IMAGE_VARIANTS[quest.siteId] ?? { win: 1, lose: 1 };
      result.questSiteId = quest.siteId;
      result.questImageVariant = randInt(0, (won ? variants.win : variants.lose) - 1);
      result.attackerHp = me.hp;
      result.attackerMaxHp = me.maxHp;
      result.defenderHp = won ? 0 : enemy.maxHp;
      result.defenderMaxHp = enemy.maxHp;
      if (won) {
        me.questsWon += 1;
        const loot = quest.loot ?? QUEST_SITES.find((x) => x.id === quest.siteId)?.loot ?? 1;
        let gold = Math.round(avgQuestGold(me.level) * rand(0.7, 1.3) * loot);
        const luckyBonus = eff.luck > 0 && Math.random() < Math.min(0.2, eff.luck / 200);
        if (luckyBonus) gold = Math.round(gold * 1.3);
        if (me.classId === "wizard") gold = Math.round(gold * 1.1);
        if (me.seasonQuestGoldBonusUntil > now) gold = Math.round(gold * 1.5);
        if (me.expedition15DoneAt) gold = Math.round(gold * 1.05);
        if (me.expedition30DoneAt) gold = Math.round(gold * 1.05);
        let rubies = me.level <= 3 ? randInt(5, 8) : me.level <= 8 ? randInt(1, 3) : Math.random() < 0.45 ? 1 : 0;
        // Harder map places pay clearly more: extra rubies with the loot gap.
        if (loot > 1) rubies += Math.floor((loot - 1) * 2);
        if (me.expedition15DoneAt) rubies += randInt(2, 5);
        if (luckyBonus) rubies += 2;
        // Luck tier: +5% chance per tier of an extra ruby (max +15%).
        const tierRuby = Math.random() < luckTierRubyChance(luckTierOf(me));
        if (tierRuby) rubies += 1;
        const mana = Math.round(randInt(10, 30) * loot);
        const xp = questXp();
        me.gold += gold;
        me.goldEarned += gold;
        me.rubies += rubies;
        me.mana += mana;
        gainXp(state, me, xp);
        const slot = SLOTS[randInt(0, SLOTS.length - 1)] ?? "ring";
        const special = Math.random() < 0.01;
        const item = special
          ? makeItem(uid("item"), slot, me.level, 6, "special", now, 1.35)
          : makeItem(uid("item"), slot, me.level, loot >= 2 ? randInt(2, 4) : loot >= 1.4 ? randInt(1, 4) : randInt(1, 3), "quest", now, 0.55);
        item.priceGold = Math.round(avgQuestGold(me.level) * 0.3 * loot);
        me.inventory.push(item);
        result.goldDelta = gold;
        addMessage(state, "quest", `משימה ב${quest.siteName} — ניצחון!`,
          `הבסת את ${quest.enemyName}. קיבלת ${fmt(gold)} זהב, ${rubies} אבני אודם, ${mana} מאנה, ${xp} נקודות ניסיון וחפץ: ${item.name}.${special ? " התקבל מהמשימה חפץ מיוחד!" : ""}${luckyBonus ? " המזל שיחק לטובתך!" : ""}${tierRuby ? " מדרגת המזל נתנה אבן אודם נוספת! 🍀" : ""}`, result);
        return { notice: `ניצחת את ${quest.enemyName}! +${fmt(gold)} זהב, +${rubies} אודם${tierRuby ? " (כולל אבן נוספת ממדרגת המזל 🍀)" : ""}, חפץ: ${item.name}.`, battle: result };
      }
      me.questPoints += 10;
      result.goldDelta = 0;
      addMessage(state, "quest", `משימה ב${quest.siteName} — הפסד`,
        `${quest.enemyName} היה חזק מדי. קיבלת 10 נקודות משימה פיצוי. קח שיקוי ונסה שוב.`, result);
      return { notice: `הפסדת ל${quest.enemyName}. קיבלת 10 נקודות משימה פיצוי.`, battle: result };
    }
    case "attack": {
      const target = state.players.find((p) => p.id === args.targetId);
      if (!target || target.id === me.id) throw new Error("יריב לא נמצא.");
      if (me.activeExpedition) throw new Error("בזמן מסע אי אפשר לתקוף בחזרה עד סיום או ביטול המסע.");
      if (me.activeQuest) throw new Error("אי אפשר לתקוף בזמן משימה פעילה.");
      if (me.hp <= 1) throw new Error("אתה על נקודת חיים אחת! קח שיקוי לפני תקיפה.");
      if (target.level < me.level - 2 || target.level > me.level + 5) {
        throw new Error(`אפשר לתקוף מרמה ${Math.max(1, me.level - 2)} עד רמה ${me.level + 5}. ${target.name} ברמה ${target.level}.`);
      }
      // Attack limits: at most 2 players per hour, same player once per
      // 12 hours (on top of the 5-minute timer below).
      const limitBlock = attackLimitBlock(me, target.id, now);
      if (limitBlock) {
        const remainMs = limitBlock.until - now;
        const remain = remainMs >= HOUR
          ? `${Math.floor(remainMs / HOUR)} שעות ו־${Math.ceil((remainMs % HOUR) / 60_000)} דקות`
          : `${Math.ceil(remainMs / 60_000)} דקות`;
        throw new Error(limitBlock.kind === "sameTarget"
          ? `כבר תקפת את ${target.name} — אפשר לתקוף אותו שוב רק אחרי 12 שעות מהתקיפה האחרונה עליו. נותרו ${remain}.`
          : `אפשר לתקוף רק 2 שחקנים בשעה, וכבר תקפת 2. אפשר לתקוף שוב בעוד ${remain}.`);
      }
      if (now - me.lastAttackAt < 5 * 60_000) {
        throw new Error(`אחרי תקיפת שחקן מחכים 5 דקות לפני תקיפה נוספת או משימה. נותרו ${Math.ceil((5 * 60_000 - (now - me.lastAttackAt)) / 1000)} שניות, או סיים את הזמן ב־1 אבן אודם.`);
      }
      if (me.spells.invisible.until > now) throw new Error("אתה בלתי נראה — אי אפשר לתקוף בזמן הקסם.");
      const blocked = attackBlockedReason(state, me, target, now);
      if (blocked) throw new Error(`אי אפשר לתקוף את ${target.name}: ${blocked}.`);
      const result = runBattle(state, me, target, now, true);
      const loot = applyBattleOutcome(state, me, target, result, now, true);
      // A bot that was attacked potions back to at least 80% HP.
      if (target.isBot) botHealTo80(target);
      me.lastAttackAt = now;
      me.attackLog = [...(me.attackLog ?? []).filter((e) => now - e.at < ATTACK_SAME_TARGET_COOLDOWN_MS),
        { targetId: target.id, at: now }];
      target.lastAttackedAt = now;
      const won = result.winnerName === me.name;
      return {
        notice: `${won ? `ניצחת את ${target.name} ולקחת ${fmt(loot)} זהב!` : `${target.name} ניצח אותך. הפסדת ${fmt(loot)} זהב.`}${result.defenderOnExpedition ? ` ${target.name} במסע ולכן לא תקף בחזרה.` : ""}`,
        battle: result,
      };
    }
    case "castSpell": {
      const spell = args.spell as SpellId;
      if (!SPELLS[spell]) throw new Error("קסם לא מוכר.");
      if (me.spells[spell].until > now) throw new Error("הקסם כבר פעיל.");
      if (me.spells[spell].cooldownUntil > now) {
        const hours = Math.ceil((me.spells[spell].cooldownUntil - now) / HOUR);
        throw new Error(`אפשר להשתמש שוב בקסם בעוד ${hours} שעות (המתנה 48 שעות אחרי שימוש).`);
      }
      if (spell === "invisible" && me.amigoUntil > now) throw new Error("בזמן שחשבון אמיגו פעיל אי אפשר להפעיל את הקסם בלתי נראה.");
      if (me.mana < SPELLS[spell].mana) throw new Error(`הקסם עולה ${fmt(SPELLS[spell].mana)} מאנה. יש לך ${fmt(me.mana)}.`);
      me.mana -= SPELLS[spell].mana;
      me.spells[spell].until = now + DAY;
      me.spells[spell].cooldownUntil = now + DAY + 48 * HOUR;
      addMessage(state, "system", `הפעלת קסם: ${SPELLS[spell].name}`, `${SPELLS[spell].desc} עלות: ${fmt(SPELLS[spell].mana)} מאנה.`);
      return { notice: `הקסם ${SPELLS[spell].name} פעיל ל־24 שעות.` };
    }
    case "sendMessage": {
      const target = state.players.find((p) => p.id === args.targetId);
      const text = (args.text ?? "").trim();
      if (!target) throw new Error("הנמען לא נמצא.");
      if (!text) throw new Error("כתוב הודעה.");
      if (target.isBot) {
        addMessage(state, "player", `הודעה ל־${target.name}`, `שלחת: "${text}"`);
        return { notice: `ההודעה נשלחה ל־${target.name}.` };
      }
      return { notice: "ההודעה נשלחה." };
    }
    case "deleteMessage": {
      state.messages = state.messages.filter((m) => m.id !== args.messageId);
      return { notice: "ההודעה נמחקה." };
    }
    case "markMessagesRead": {
      for (const m of state.messages) m.read = true;
      return { notice: "כל ההודעות סומנו כנקראו." };
    }
    case "adminContact": {
      const text = (args.text ?? "").trim();
      if (!text) throw new Error("כתוב את הפנייה.");
      state.adminTickets.unshift({ id: uid("ticket"), category: args.category ?? "פנייה כללית", text, at: now });
      addMessage(state, "system", "הפנייה לאדמין נשלחה", `קטגוריה: ${args.category ?? "פנייה כללית"}. ההנהלה תבדוק ותטפל.`);
      return { notice: "הפנייה נשלחה לאדמין." };
    }
    case "activatePremium": {
      if (me.premiumTokens > 0) {
        me.premiumTokens -= 1;
      } else if (me.rubies >= 2000) {
        me.rubies -= 2000;
      } else {
        throw new Error("פרימיום ל־20 יום עולה 2,000 אבני אודם (או אסימון פרימיום מהיכל התהילה).");
      }
      me.premiumUntil = Math.max(now, me.premiumUntil) + 20 * DAY;
      // Premium shortens the wait since the last potion to 10 minutes,
      // including an amigo fill already owed.
      if (me.lastPotionAt && me.potionCooldownUntil > me.lastPotionAt + amigoPotionWaitMs(me, now)) {
        me.potionCooldownUntil = me.lastPotionAt + amigoPotionWaitMs(me, now);
      }
      processAmigoPendingPotion(state, me, now);
      addMessage(state, "system", "חשבון פרימיום הופעל 👑", "20 יום של פרימיום: +30 נקודות משימה בשעה, מאנה כפולה, שיקוי כל 10 דקות ושם זהוב זוהר.");
      return { notice: "פרימיום הופעל ל־20 יום!" };
    }
    case "activateAmigo": {
      if (me.questPoints < AMIGO_QUEST_POINTS_FLOOR) {
        throw new Error(`חשבון אמיגו אפשרי רק כשיש לפחות ${fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה. יש לך ${fmt(me.questPoints)}.`);
      }
      if (me.rubies < AMIGO_PRICE_RUBIES) throw new Error(`אמיגו ל־${AMIGO_DAYS} יום עולה ${fmt(AMIGO_PRICE_RUBIES)} אבני אודם.`);
      me.rubies -= AMIGO_PRICE_RUBIES;
      if (me.amigoUntil <= now) {
        me.amigoQuestAt = now;
        me.amigoQuestCount = 0;
        me.amigoPotionPending = false;
        me.amigoPotionDueAt = 0;
        me.manualQuestLog = [];
        me.amigoSkipFrom = 0;
        me.amigoSkipUntil = 0;
      }
      me.amigoUntil = Math.max(now, me.amigoUntil) + AMIGO_DAYS * DAY;
      addMessage(state, "system", "חשבון אמיגו הופעל 🤝",
        `${AMIGO_DAYS} יום של אמיגו: עד ${AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה (גם כשלא מחוברים), רק אם יש לך לפחות ${AMIGO_AUTO_QUEST_MIN_HP_PCT}% נקודות חיים. אמיגו נותן ${AMIGO_QUEST_POINTS_PER_HOUR} נקודות משימה בשעה, במקום +15 הרגיל, ואי אפשר לרדת מתחת ל־${fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה כל עוד האמיגו פעיל. אם עשית ${AMIGO_MANUAL_QUESTS_PER_HOUR} משימות ידניות בתוך שעה אחת, האמיגו יעשה ${AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה הבאה, לא משלים מספר משימות מהשעה הקודמת. אחרי כל ${AMIGO_POTION_EVERY_QUESTS} משימות אוטומטיות, וגם אם תותקף, אם אתה עם ${AMIGO_POTION_HP_PCT}% נקודות חיים או פחות, המערכת ממלאה לך נקודות חיים עם שיקוי שהמערכת קונה לפי הרמה שלך. בין שיקוי לשיקוי מחכים 10 דקות עם פרימיום ו־30 דקות בלי פרימיום: אם כבר קיבלת שיקוי בתוך זמן ההמתנה, המילוי יהיה מיד כשזמן ההמתנה ייגמר, אם החיים עדיין יהיו ב־${AMIGO_POTION_HP_PCT}% או פחות, ועד שיש לפחות ${AMIGO_AUTO_QUEST_MIN_HP_PCT}% נקודות חיים האמיגו לא עושה משימות. בזמן שאמיגו פעיל אי אפשר להפעיל את הקסם בלתי נראה. שחקנים אחרים לא רואים שיש לך אמיגו.`);
      return { notice: `אמיגו הופעל ל־${AMIGO_DAYS} יום!` };
    }
    case "activateTiger": {
      if (me.level < TIGER_UNLOCK_LEVEL) {
        throw new Error(`חשבון נמר אפשרי רק מרמה ${TIGER_UNLOCK_LEVEL}. אתה ברמה ${me.level}.`);
      }
      if (me.rubies < TIGER_PRICE_RUBIES) throw new Error(`נמר ל־${TIGER_DAYS} ימים עולה ${fmt(TIGER_PRICE_RUBIES)} אבני אודם.`);
      me.rubies -= TIGER_PRICE_RUBIES;
      me.tigerUntil = Math.max(now, me.tigerUntil) + TIGER_DAYS * DAY;
      addMessage(state, "system", "חשבון נמר הופעל 🐅",
        `${TIGER_DAYS} ימים של נמר: במשימות ובקרבות, בהתקפה ובהגנה (לא במלחמות מסדר), הנמר מוסיף עד 2 מכות של 200% מכוחך — מיד אחרי המכה השנייה והרביעית שלך, כל עוד אף אחד לא נכנע. אם יש גם חשבון אמיגו, הנמר מצטרף למשימות האוטומטיות עד סיום חשבון הנמר. שחקנים אחרים לא רואים שיש לך נמר.`);
      return { notice: `הנמר הצטרף אליך ל־${TIGER_DAYS} ימים! 🐅` };
    }
    case "bidAuction": {
      if (me.level < 8) throw new Error("המכירה הפומבית נפתחת רק מרמה 8.");
      const lot = state.auction.lots.find((l) => l.id === args.itemId);
      if (!lot) throw new Error("החפץ במכירה לא נמצא.");
      if (lot.leaderId === me.id) throw new Error("אתה כבר המוביל במכירה הזו.");
      const gold = Math.floor(args.amount ?? 0);
      const rubies = Math.floor(args.rubies ?? 0);
      const goldOk = gold > lot.bidGold;
      const rubyOk = lot.bidRubies > 0 && rubies > lot.bidRubies && gold >= lot.bidGold;
      if (!goldOk && !rubyOk) {
        throw new Error(`ההצעה חייבת לעבור את ההצעה הנוכחית: ${fmt(lot.bidGold)} זהב${lot.bidRubies ? ` ו־${lot.bidRubies} אודם` : ""}.`);
      }
      if (me.gold < gold) throw new Error("אין לך מספיק זהב להצעה.");
      if (me.rubies < rubies) throw new Error("אין לך מספיק אבני אודם להצעה.");
      const prevLeader = state.players.find((p) => p.id === lot.leaderId);
      if (prevLeader) { prevLeader.gold += lot.bidGold; prevLeader.rubies += lot.bidRubies; }
      me.gold -= gold;
      me.rubies -= rubies;
      lot.bidGold = gold;
      lot.bidRubies = rubies;
      lot.leaderId = me.id;
      lot.leaderName = me.name;
      return { notice: `ההצעה שלך על ${lot.item.name} מובילה: ${fmt(gold)} זהב${rubies ? ` ו־${rubies} אודם` : ""}. המכירה מסתיימת בעוד ${Math.max(0, Math.round((state.auction.endsAt - now) / HOUR))} שעות.` };
    }
    case "startExpedition": {
      const lvl = args.level === 30 ? 30 : 15;
      if (me.activeExpedition) throw new Error("כבר יש מסע פעיל.");
      if (me.activeQuest) throw new Error("אי אפשר לצאת למסע בזמן משימה פעילה.");
      if (me.level < lvl) throw new Error(`מסע רמה ${lvl} אפשרי מרמה ${lvl}.`);
      if (lvl === 15 && me.expedition15DoneAt) throw new Error("כבר השלמת את מסע רמה 15.");
      if (lvl === 30) {
        if (me.expedition30DoneAt) throw new Error("כבר השלמת את מסע רמה 30.");
        if (!me.expedition15DoneAt) throw new Error("מי שברמה 30 בלי מסע 15 חייב קודם להשלים מסע 15, ואז לחכות 24 שעות.");
        if (now - me.expedition15DoneAt < DAY) throw new Error("אחרי מסע 15 צריך לחכות 24 שעות לפני מסע 30.");
      }
      const costGold = lvl === 30 ? 30_000_000 : 30_000;
      const costRubies = lvl === 30 ? 3_000 : 50;
      if (me.gold < costGold || me.rubies < costRubies) {
        throw new Error(`מסע רמה ${lvl} עולה ${fmt(costGold)} זהב ו־${fmt(costRubies)} אבני אודם.`);
      }
      me.gold -= costGold;
      me.rubies -= costRubies;
      me.activeExpedition = { level: lvl, endsAt: now + (lvl === 30 ? 8 : 4) * HOUR, costGold, costRubies };
      addMessage(state, "system", `יצאת למסע רמה ${lvl} 🧭`,
        `המסע יימשך ${lvl === 30 ? 8 : 4} שעות. בזמן המסע אפשר לתקוף אותך, אבל אי אפשר לתקוף בחזרה או לעשות משימות עד סיום או ביטול המסע. ביטול מחזיר ${lvl === 30 ? "20,000,000 זהב ו־2,000 אודם" : "20,000 זהב ו־30 אודם"}. בסיום מסע 15 מקבלים בונוס שעתיים 20% הנחה אצל הסוחר.`);
      return { notice: `יצאת למסע רמה ${lvl}. חזרה בעוד ${lvl === 30 ? 8 : 4} שעות.` };
    }
    case "cancelExpedition": {
      if (!me.activeExpedition) throw new Error("אין מסע פעיל לביטול.");
      const exp = me.activeExpedition;
      const refundGold = exp.level === 30 ? 20_000_000 : 20_000;
      const refundRubies = exp.level === 30 ? 2_000 : 30;
      me.gold += refundGold;
      me.rubies += refundRubies;
      me.activeExpedition = null;
      addMessage(state, "system", "המסע הופסק", `חזרת מהמסע. הוחזרו ${fmt(refundGold)} זהב ו־${fmt(refundRubies)} אבני אודם.`);
      return { notice: `המסע הופסק. הוחזרו ${fmt(refundGold)} זהב ו־${fmt(refundRubies)} אודם.` };
    }
    case "bankDeposit": {
      // Bank (2026-12-24): deposit 50% of the gold on hand, 20% of the
      // deposit is taken as tax, the rest enters the bank. Once per
      // 12 hours. Bank gold is protected: battle loot comes only from
      // the gold on hand.
      const nextAt = (me.bankLastDepositAt ?? 0) + BANK_DEPOSIT_COOLDOWN_MS;
      if (now < nextAt) {
        const leftMins = Math.ceil((nextAt - now) / 60_000);
        const h = Math.floor(leftMins / 60);
        const m = leftMins % 60;
        throw new Error(`אפשר להפקיד לבנק פעם אחת ב־12 שעות. ההפקדה הבאה בעוד ${h > 0 && m > 0 ? `${h} שעות ו־${m} דקות` : h > 0 ? `${h} שעות` : `${m} דקות`}.`);
      }
      const quote = bankDepositQuote(me.gold);
      if (quote.deposit < 1) throw new Error("אין לך מספיק זהב להפקדה.");
      me.gold = quote.remaining;
      me.bankGold = (me.bankGold ?? 0) + quote.credited;
      me.bankLastDepositAt = now;
      return { notice: `הפקדת ${fmt(quote.deposit)} זהב לבנק. מס 20%: ${fmt(quote.tax)} זהב. נכנס לבנק: ${fmt(quote.credited)} זהב. היתרה בבנק: ${fmt(me.bankGold)} זהב.` };
    }
    case "bankWithdraw": {
      // Withdraw any amount, any time, no tax and no time limit.
      const bankGold = me.bankGold ?? 0;
      const amount = Math.floor(args.amount ?? 0);
      if (bankGold < 1) throw new Error("אין זהב בבנק.");
      if (amount < 1) throw new Error("בחר סכום למשיכה מהבנק.");
      if (amount > bankGold) throw new Error(`בבנק יש רק ${fmt(bankGold)} זהב.`);
      me.bankGold = bankGold - amount;
      me.gold += amount;
      return { notice: `משכת ${fmt(amount)} זהב מהבנק. היתרה בבנק: ${fmt(me.bankGold)} זהב.` };
    }
    default:
      return handleClanAct(state, me, args, now);
  }
}

function requireClan(state: GameState, me: Player): Clan {
  const clan = clanOf(state, me);
  if (!clan) throw new Error("אתה לא חבר במסדר.");
  return clan;
}
function requireLeaderOrDeputy(me: Player) {
  if (me.clanRole !== "leader" && me.clanRole !== "deputy") throw new Error("רק מנהיג או סגן יכולים לעשות את זה.");
}

function handleClanAct(state: GameState, me: Player, args: ActArgs, now: number): ActResult {
  switch (args.type) {
    case "createClan": {
      if (me.clanId) throw new Error("כבר אתה חבר במסדר. צא ממנו קודם.");
      if (me.level < 4) throw new Error("פתיחת מסדר אפשרית מרמה 4 ומעלה, בלי אישור אדמין.");
      const name = (args.name ?? "").trim();
      if (!/^[\u0590-\u05FFA-Za-z0-9' ]{2,24}$/.test(name)) throw new Error("שם המסדר יכול להיות בעברית או באנגלית (2–24 תווים).");
      if (state.clans.some((c) => c.name === name)) throw new Error("כבר קיים מסדר בשם הזה.");
      if (me.rubies < CLAN_CREATE_PRICE_RUBIES) {
        throw new Error(`פתיחת מסדר עולה ${fmt(CLAN_CREATE_PRICE_RUBIES)} אבני אודם. יש לך ${fmt(me.rubies)} — חסרות לך ${fmt(Math.ceil(CLAN_CREATE_PRICE_RUBIES - me.rubies))}.`);
      }
      if (now - me.lastClanCreatedAt < 48 * HOUR) {
        throw new Error(`אפשר לפתוח מסדר אחד ב־48 שעות. אפשר שוב בעוד ${Math.ceil((48 * HOUR - (now - me.lastClanCreatedAt)) / HOUR)} שעות.`);
      }
      me.rubies -= CLAN_CREATE_PRICE_RUBIES;
      const clan: Clan = {
        id: uid("clan"), name, leaderId: me.id, deputyId: null, memberIds: [me.id],
        treasury: 0, slots: 3, helpPercent: 0, entryFee: 1000, createdAt: now,
        chat: [], treasuryLog: [], invites: [], joinRequests: [], warId: null, lastWarAgainst: {},
      };
      state.clans.push(clan);
      me.clanId = clan.id;
      me.clanRole = "leader";
      me.clanJoinedAt = now;
      me.duesDueAt = now + 7 * DAY;
      me.lastClanCreatedAt = now;
      addMessage(state, "clan", `המסדר ${name} נפתח!`, "אתה המנהיג. המסדר מתחיל עם 3 מקומות. הזמן חברים מרמה 3 ומעלה, שדרג מקומות ועזרת מסדר מהאוצר.");
      return { notice: `המסדר ${name} נפתח. אתה המנהיג! נוכו ${fmt(CLAN_CREATE_PRICE_RUBIES)} אבני אודם.` };
    }
    case "joinClan": {
      const clan = state.clans.find((c) => c.id === args.clanId);
      if (!clan) throw new Error("המסדר לא נמצא.");
      if (me.clanId) throw new Error("כבר אתה חבר במסדר אחר.");
      if (me.level < 3) throw new Error("הצטרפות למסדר אפשרית מרמה 3.");
      if (now < me.clanBanUntil) throw new Error("אי אפשר לחזור למסדר הזה עדיין (חסימת 30 יום אחרי אי־תשלום).");
      if (clan.memberIds.length >= clan.slots) throw new Error("המסדר מלא.");
      if (me.gold < clan.entryFee) throw new Error(`דמי הכניסה למסדר הם ${fmt(clan.entryFee)} זהב.`);
      me.gold -= clan.entryFee;
      clan.treasury += clan.entryFee;
      clan.treasuryLog.unshift({ playerId: me.id, playerName: me.name, type: "entry", amount: clan.entryFee, at: now });
      clan.memberIds.push(me.id);
      me.clanId = clan.id;
      me.clanRole = "member";
      me.clanJoinedAt = now;
      me.clanProtectedUntil = now + DAY;
      me.duesDueAt = now + 7 * DAY;
      me.weeklyPaid = 0;
      addMessage(state, "clan", `הצטרפת למסדר ${clan.name}`,
        `שילמת ${fmt(clan.entryFee)} זהב דמי כניסה. אי אפשר להוציא אותך במשך 24 שעות. עזרת המסדר: ${clan.helpPercent}%.`);
      return { notice: `ברוך הבא למסדר ${clan.name}!` };
    }
    case "requestJoinClan": {
      const clan = state.clans.find((c) => c.id === args.clanId);
      if (!clan) throw new Error("המסדר לא נמצא.");
      if (me.clanId) throw new Error("כבר אתה חבר במסדר אחר.");
      if (me.level < 3) throw new Error("בקשת הצטרפות למסדר אפשרית מרמה 3.");
      if ((me.clanRequestBanUntil[clan.id] ?? 0) > now) {
        throw new Error("אחרי 3 דחיות אי אפשר לשלוח בקשה למסדר הזה במשך 30 יום.");
      }
      if (now - me.clanRequestAt < HOUR) {
        throw new Error(`אפשר לשלוח בקשת הצטרפות אחת בשעה. אפשר שוב בעוד ${Math.ceil((HOUR - (now - me.clanRequestAt)) / 60000)} דקות.`);
      }
      if (clan.joinRequests.some((r) => r.playerId === me.id)) throw new Error("כבר יש לך בקשה ממתינה למסדר הזה.");
      me.clanRequestAt = now;
      clan.joinRequests.push({ playerId: me.id, playerName: me.name, level: me.level, at: now });
      return { notice: `בקשת ההצטרפות למסדר ${clan.name} נשלחה למנהיג ולסגן.` };
    }
    case "acceptJoinRequest": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      const requester = state.players.find((pl) => pl.id === args.targetId);
      if (!requester || !clan.joinRequests.some((r) => r.playerId === requester.id)) throw new Error("הבקשה לא נמצאה.");
      if (requester.clanId) throw new Error(`${requester.name} כבר חבר במסדר אחר.`);
      if (!joinClanNow(state, clan, requester, now, true)) {
        throw new Error(clan.memberIds.length >= clan.slots ? "המסדר מלא." : `ל${requester.name} אין מספיק זהב לדמי הכניסה (${fmt(clan.entryFee)}).`);
      }
      return { notice: `${requester.name} הצטרף למסדר ${clan.name}.` };
    }
    case "rejectJoinRequest": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      const requester = state.players.find((pl) => pl.id === args.targetId);
      if (!requester || !clan.joinRequests.some((r) => r.playerId === requester.id)) throw new Error("הבקשה לא נמצאה.");
      clan.joinRequests = clan.joinRequests.filter((r) => r.playerId !== requester.id);
      const rejections = (requester.clanRequestRejections[clan.id] ?? 0) + 1;
      requester.clanRequestRejections[clan.id] = rejections;
      if (rejections >= 3) {
        requester.clanRequestRejections[clan.id] = 0;
        requester.clanRequestBanUntil[clan.id] = now + 30 * DAY;
      }
      return { notice: `הבקשה של ${requester.name} נדחתה (${rejections}/3).` };
    }
    case "acceptInvite": {
      const clan = state.clans.find((c) => c.id === args.clanId);
      if (!clan || !clan.invites.includes(me.id)) throw new Error("ההזמנה לא נמצאה.");
      if (me.clanId) throw new Error("כבר אתה חבר במסדר אחר.");
      if (me.level < 3) throw new Error("הצטרפות למסדר אפשרית מרמה 3.");
      if (!joinClanNow(state, clan, me, now, true)) {
        throw new Error(clan.memberIds.length >= clan.slots ? "המסדר מלא." : `דמי הכניסה הם ${fmt(clan.entryFee)} זהב.`);
      }
      addMessage(state, "clan", `הצטרפת למסדר ${clan.name}`,
        `שילמת ${fmt(clan.entryFee)} זהב דמי כניסה. אי אפשר להוציא אותך במשך 24 שעות. עזרת המסדר: ${clan.helpPercent}%.`);
      return { notice: `ברוך הבא למסדר ${clan.name}!` };
    }
    case "declineInvite": {
      const clan = state.clans.find((c) => c.id === args.clanId);
      if (!clan || !clan.invites.includes(me.id)) throw new Error("ההזמנה לא נמצאה.");
      clan.invites = clan.invites.filter((id) => id !== me.id);
      const rejections = (me.clanInviteRejections[clan.id] ?? 0) + 1;
      me.clanInviteRejections[clan.id] = rejections;
      if (rejections >= 3) {
        me.clanInviteRejections[clan.id] = 0;
        me.clanInviteBanUntil[clan.id] = now + 30 * DAY;
        return { notice: `דחית את ההזמנה של ${clan.name} בפעם השלישית — המסדר לא יוכל להזמין אותך במשך 30 יום.` };
      }
      return { notice: `דחית את ההזמנה של ${clan.name} (${rejections}/3).` };
    }
    case "leaveClan": {
      const clan = requireClan(state, me);
      if (clan.warId) throw new Error("אי אפשר לעזוב מסדר בזמן מלחמה.");
      if (me.clanRole === "leader" && clan.memberIds.length > 1) throw new Error("מנהיג יכול לרדת בדרגה רק על ידי העברת ההנהגה לסגן.");
      const clanName = clan.name;
      leaveClanNow(state, clan, me, now);
      return { notice: `עזבת את מסדר ${clanName}. יש לך 10 שעות הגנה מחברי המסדר האחרון.` };
    }
    case "kickMember": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      if (clan.warId) throw new Error("אי אפשר להוציא חברים בזמן מלחמה.");
      const target = state.players.find((p) => p.id === args.targetId);
      if (!target || target.clanId !== clan.id) throw new Error("החבר לא נמצא במסדר.");
      if (target.id === clan.leaderId) throw new Error("אי אפשר להוציא את המנהיג.");
      if (me.clanRole === "deputy" && target.clanRole === "deputy") throw new Error("סגן לא יכול להוציא סגן.");
      if (now < target.clanProtectedUntil) throw new Error("אי אפשר להוציא חבר ב־24 השעות הראשונות אחרי הכניסה.");
      leaveClanNow(state, clan, target, now);
      return { notice: `${target.name} הוצא מהמסדר.` };
    }
    case "inviteToClan": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      const target = state.players.find((p) => p.id === args.targetId);
      if (!target) throw new Error("השחקן לא נמצא.");
      if (target.clanId) throw new Error(`${target.name} כבר חבר במסדר.`);
      if (target.level < 3) throw new Error("אפשר להזמין למסדר רק שחקן מרמה 3.");
      if ((target.clanInviteBanUntil[clan.id] ?? 0) > now) {
        throw new Error(`${target.name} דחה 3 הזמנות מהמסדר הזה — אי אפשר להזמין אותו במשך 30 יום.`);
      }
      if (clan.memberIds.length >= clan.slots) throw new Error("המסדר מלא. שדרג מקומות קודם.");
      if (clan.invites.includes(target.id)) throw new Error(`כבר נשלחה הזמנה ל${target.name}.`);
      clan.invites.push(target.id);
      return { notice: `ההזמנה למסדר ${clan.name} נשלחה ל${target.name}.` };
    }
    case "setEntryFee": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      const amount = Math.round(args.amount ?? 0);
      if (amount < 1000 || amount > 10000) throw new Error("דמי כניסה: מינימום 1,000, מקסימום 10,000 זהב.");
      clan.entryFee = amount;
      return { notice: `דמי הכניסה למסדר עודכנו ל־${fmt(amount)} זהב.` };
    }
    case "appointDeputy": {
      const clan = requireClan(state, me);
      if (me.clanRole !== "leader") throw new Error("רק המנהיג ממנה סגן.");
      const target = state.players.find((p) => p.id === args.targetId);
      if (!target || target.clanId !== clan.id) throw new Error("החבר לא נמצא במסדר.");
      if (target.level < 4) throw new Error("דרגת סגן אפשרית רק מרמה 4.");
      if (now < target.deputyCooldownUntil) throw new Error("החבר ירד מדרגת סגן לאחרונה. אפשר למנות אותו שוב אחרי 12 שעות.");
      if (clan.deputyId) {
        const old = state.players.find((p) => p.id === clan.deputyId);
        if (old) { old.clanRole = "member"; old.deputyCooldownUntil = now + 12 * HOUR; }
      }
      clan.deputyId = target.id;
      target.clanRole = "deputy";
      return { notice: `${target.name} מונה לסגן המסדר.` };
    }
    case "demoteDeputy": {
      const clan = requireClan(state, me);
      if (me.clanRole !== "leader") throw new Error("רק המנהיג מוריד סגן בדרגה.");
      const deputy = state.players.find((p) => p.id === clan.deputyId);
      if (!deputy) throw new Error("אין סגן במסדר.");
      deputy.clanRole = "member";
      deputy.deputyCooldownUntil = now + 12 * HOUR;
      clan.deputyId = null;
      return { notice: `${deputy.name} ירד לדרגת חבר. אפשר למנות אותו שוב לסגן אחרי 12 שעות.` };
    }
    case "transferLeadership": {
      const clan = requireClan(state, me);
      if (me.clanRole !== "leader") throw new Error("רק המנהיג מעביר הנהגה.");
      const deputy = state.players.find((p) => p.id === clan.deputyId);
      if (!deputy) throw new Error("צריך סגן כדי להעביר אליו את ההנהגה.");
      clan.leaderId = deputy.id;
      clan.deputyId = me.id;
      deputy.clanRole = "leader";
      me.clanRole = "deputy";
      return { notice: `${deputy.name} הוא המנהיג החדש. ירדת לדרגת סגן.` };
    }
    case "deposit": {
      const clan = requireClan(state, me);
      if (clan.warId) throw new Error("אי אפשר לגעת באוצר בזמן מלחמת מסדרים.");
      const amount = Math.floor(args.amount ?? 0);
      if (amount <= 0) throw new Error("הכנס סכום להפקדה.");
      if (me.gold < amount) throw new Error("אין לך מספיק זהב.");
      const limit = me.clanRole === "member" ? 5 : 10;
      const recent = clan.treasuryLog.filter((e) => e.playerId === me.id && e.type === "deposit" && now - e.at < DAY).length;
      if (recent >= limit) throw new Error(`הגעת למקסימום ${limit} הפקדות ב־24 שעות.`);
      me.gold -= amount;
      clan.treasury += amount;
      clan.treasuryLog.unshift({ playerId: me.id, playerName: me.name, type: "deposit", amount, at: now });
      return { notice: `הפקדת ${fmt(amount)} זהב באוצר המסדר.` };
    }
    case "withdraw": {
      const clan = requireClan(state, me);
      if (clan.warId) throw new Error("אי אפשר לגעת באוצר בזמן מלחמת מסדרים.");
      const amount = Math.floor(args.amount ?? 0);
      if (amount <= 0) throw new Error("הכנס סכום למשיכה.");
      const deposited24 = clan.treasuryLog
        .filter((e) => e.type === "deposit" && now - e.at < DAY && (me.clanRole === "leader" || e.playerId === me.id))
        .reduce((sum, e) => sum + e.amount, 0);
      const withdrawn24 = clan.treasuryLog
        .filter((e) => e.type === "withdraw" && e.playerId === me.id && now - e.at < DAY)
        .reduce((sum, e) => sum + e.amount, 0);
      const pct = me.clanRole === "leader" ? 0.3 : me.clanRole === "deputy" ? 0.8 : 0.5;
      const maxWithdraw = Math.floor(deposited24 * pct) - withdrawn24;
      if (amount > maxWithdraw) {
        throw new Error(me.clanRole === "leader"
          ? `מנהיג יכול למשוך עד 30% ממה שנכנס לאוצר ב־24 שעות. המקסימום כרגע: ${fmt(Math.max(0, maxWithdraw))} זהב.`
          : `אפשר למשוך עד ${pct * 100}% ממה שהפקדת ב־24 שעות. המקסימום כרגע: ${fmt(Math.max(0, maxWithdraw))} זהב.`);
      }
      if (amount > clan.treasury) throw new Error("אין מספיק זהב באוצר.");
      clan.treasury -= amount;
      me.gold += amount;
      clan.treasuryLog.unshift({ playerId: me.id, playerName: me.name, type: "withdraw", amount, at: now });
      return { notice: `משכת ${fmt(amount)} זהב מאוצר המסדר.` };
    }
    case "payDues": {
      const clan = requireClan(state, me);
      const due = weeklyDues(me.level, me.clanRole);
      const remaining = Math.max(0, due - me.weeklyPaid) + me.weeklyDebt;
      const amount = Math.min(Math.floor(args.amount ?? remaining), remaining);
      if (amount <= 0) throw new Error("התשלום השבועי כבר שולם במלואו.");
      if (me.gold < amount) throw new Error(`חסר זהב. לתשלום נשארו ${fmt(remaining)} זהב.`);
      me.gold -= amount;
      clan.treasury += amount;
      let left = amount;
      const debtPart = Math.min(left, me.weeklyDebt);
      me.weeklyDebt -= debtPart;
      left -= debtPart;
      me.weeklyPaid += left;
      clan.treasuryLog.unshift({ playerId: me.id, playerName: me.name, type: "dues", amount, at: now });
      return { notice: `שילמת ${fmt(amount)} זהב למסדר. ${me.weeklyPaid >= due && me.weeklyDebt === 0 ? "התשלום השבועי הושלם!" : `נשארו ${fmt(Math.max(0, due - me.weeklyPaid) + me.weeklyDebt)} זהב.`}` };
    }
    case "upgradeClanSlots": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      if (clan.warId) throw new Error("אי אפשר לגעת באוצר בזמן מלחמה.");
      const next = clan.slots === 3 ? 5 : clan.slots === 5 ? 10 : clan.slots === 10 ? 15 : 0;
      if (!next) throw new Error("המסדר כבר במקסימום 15 מקומות.");
      const cost = clanSlotCost(next);
      if (clan.treasury < cost) throw new Error(`שדרוג ל־${next} מקומות עולה ${fmt(cost)} זהב מהאוצר.`);
      clan.treasury -= cost;
      clan.slots = next;
      return { notice: `המסדר שודרג ל־${next} מקומות.` };
    }
    case "upgradeClanHelp": {
      const clan = requireClan(state, me);
      if (me.clanRole !== "leader") throw new Error("רק המנהיג משדרג את עזרת המסדר.");
      if (clan.warId) throw new Error("אי אפשר לגעת באוצר בזמן מלחמה.");
      const next = clan.helpPercent === 0 ? 2 : clan.helpPercent + 1;
      if (next > 10) throw new Error("עזרת המסדר כבר במקסימום 10%.");
      const cost = clanHelpCost(next);
      if (clan.treasury < cost) throw new Error(`עזרת מסדר ${next}% עולה ${fmt(cost)} זהב מהאוצר.`);
      clan.treasury -= cost;
      clan.helpPercent = next;
      return { notice: `עזרת המסדר עלתה ל־${next}% להתקפה (ולמנהיג ולסגן גם להגנה).` };
    }
    case "clanChat": {
      const clan = requireClan(state, me);
      const text = (args.text ?? "").trim();
      if (!text) throw new Error("כתוב הודעה לצ'אט המסדר.");
      clan.chat.push({ id: uid("chat"), playerId: me.id, playerName: me.name, text, at: now, reported: false });
      if (clan.chat.length > 200) clan.chat.splice(0, clan.chat.length - 200);
      // A bot clanmate occasionally answers.
      const bots = clan.memberIds.map((id) => state.players.find((p) => p.id === id)).filter((p) => p?.isBot);
      const bot = bots[randInt(0, Math.max(0, bots.length - 1))];
      if (bot && Math.random() < 0.6) {
        const replies = ["חזק! 💪", "מישהו צריך עזרה במשימה?", "בואו נתחזק לקראת המלחמה הבאה", "כל הכבוד!", "אני מפקיד באוצר היום", "מי בא לתקוף איתי?"];
        clan.chat.push({ id: uid("chat"), playerId: bot.id, playerName: bot.name, text: replies[randInt(0, replies.length - 1)] ?? "חזק!", at: now + 1000, reported: false });
      }
      return { notice: "ההודעה נשלחה לצ'אט המסדר." };
    }
    case "deleteChat": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      clan.chat = clan.chat.filter((m) => m.id !== args.chatId);
      return { notice: "ההודעה נמחקה מהצ'אט." };
    }
    case "reportChat": {
      const clan = requireClan(state, me);
      const msg = clan.chat.find((m) => m.id === args.chatId);
      if (!msg) throw new Error("ההודעה לא נמצאה.");
      msg.reported = true;
      state.adminTickets.unshift({ id: uid("ticket"), category: "תלונה / דיווח", text: `דיווח על הודעה בצ'אט מסדר ${clan.name} מאת ${msg.playerName}: "${msg.text}"`, at: now });
      return { notice: "ההודעה דווחה לאדמין." };
    }
    case "declareWar": {
      const clan = requireClan(state, me);
      requireLeaderOrDeputy(me);
      const opponent = state.clans.find((c) => c.id === args.clanId);
      if (!opponent || opponent.id === clan.id) throw new Error("מסדר יריב לא נמצא.");
      if (clan.warId || opponent.warId) throw new Error("אחד המסדרים כבר במלחמה.");
      if (clan.memberIds.length < 10 || opponent.memberIds.length < 10) throw new Error("מלחמת מסדרים דורשת לפחות 10 חברים בכל מסדר.");
      if (clan.helpPercent < 2 || opponent.helpPercent < 2) throw new Error("מלחמת מסדרים דורשת לפחות 2% עזרת מסדר לשני המסדרים.");
      const lastWar = clan.lastWarAgainst[opponent.id] ?? 0;
      if (now - lastWar < 10 * DAY) throw new Error("אי אפשר לפתוח מלחמה חוזרת נגד אותו מסדר במשך 10 ימים.");
      const war = {
        id: uid("war"), clanA: clan.id, clanB: opponent.id, declaredAt: now,
        battleStartsAt: now + DAY, endsAt: now + DAY + 3 * DAY,
        damage: {}, lastBattleAt: {}, tickleUntil: {}, lastTickleAt: {},
        finished: false, winnerClanId: null, mvpPlayerId: null,
      };
      state.wars.push(war);
      clan.warId = war.id;
      opponent.warId = war.id;
      addMessage(state, "clan", `מלחמה נפתחה נגד ${opponent.name}! ⚔️`,
        "טיימר הכנה של 24 שעות התחיל. אחריו 3 ימי קרבות: קרב אחד לכל חבר כל 12 שעות, וכפתור מכת מחץ / הסתערות כל 3 שעות. בזמן המלחמה אי אפשר לעזוב את המסדר או לגעת באוצר.");
      return { notice: `המלחמה נגד ${opponent.name} תתחיל בעוד 24 שעות.` };
    }
    case "warBattle": {
      const clan = requireClan(state, me);
      const war = state.wars.find((w) => w.id === clan.warId && !w.finished);
      if (!war) throw new Error("אין מלחמה פעילה.");
      if (now < war.battleStartsAt) throw new Error("המלחמה עדיין בהכנה. הקרבות יתחילו אחרי 24 שעות.");
      if (now - (war.lastBattleAt[me.id] ?? 0) < 12 * HOUR) throw new Error("אפשר לעשות קרב מלחמה אחד כל 12 שעות.");
      const opponentClan = state.clans.find((c) => c.id === (war.clanA === clan.id ? war.clanB : war.clanA));
      if (!opponentClan) throw new Error("המסדר היריב לא נמצא.");
      const opponents = opponentClan.memberIds.map((id) => state.players.find((p) => p.id === id)).filter(Boolean) as Player[];
      const target = opponents[randInt(0, opponents.length - 1)];
      if (!target) throw new Error("אין יריבים במסדר היריב.");
      war.lastBattleAt[me.id] = now;
      // War battles use full HP copies; real HP is untouched.
      const meCopy: Player = { ...me, hp: me.maxHp };
      const targetCopy: Player = { ...target, hp: target.maxHp };
      const result = fight(combatant(state, meCopy, now, false), combatant(state, targetCopy, now, false));
      let damage = result.rounds.filter((r) => r.actor === me.name).reduce((s, r) => s + r.base + r.elemental, 0);
      if ((war.tickleUntil[me.id] ?? 0) > now) damage = Math.round(damage * 1.1);
      war.damage[me.id] = (war.damage[me.id] ?? 0) + damage;
      addMessage(state, "clan", `קרב מלחמה נגד ${target.name}`,
        `עשית ${fmt(damage)} נזק למסדר ${opponentClan.name}. סך הנזק שלך במלחמה: ${fmt(war.damage[me.id] ?? 0)}.`, result);
      return { notice: `עשית ${fmt(damage)} נזק בקרב המלחמה נגד ${target.name}!`, battle: result };
    }
    case "warTickle": {
      const clan = requireClan(state, me);
      const war = state.wars.find((w) => w.id === clan.warId && !w.finished);
      if (!war) throw new Error("אין מלחמה פעילה.");
      if (now < war.battleStartsAt) throw new Error("מכת מחץ / הסתערות זמינה רק כשהקרבות מתחילים.");
      if (now - (war.lastTickleAt[me.id] ?? 0) < 3 * HOUR) throw new Error("אפשר להפעיל מכת מחץ / הסתערות פעם ב־3 שעות.");
      war.lastTickleAt[me.id] = now;
      war.tickleUntil[me.id] = now + 3 * HOUR;
      addMessage(state, "clan", "מכת מחץ / הסתערות! ⚔️", "הפעלת מכת מחץ / הסתערות: +10% נזק בקרבות המלחמה למשך 3 שעות.");
      return { notice: "מכת מחץ / הסתערות הופעלה: +10% נזק במלחמה ל־3 שעות." };
    }
    default:
      throw new Error("פעולה לא מוכרת.");
  }
}

// Never send account secrets to the client: emails, password hashes,
// reset-token hashes and admin-ticket contents stay server-side.
// Premium is public (golden name for everyone to see), but amigo and
// tiger are private: other players must not know, so they are stripped
// from every player except the human viewing their own account.
// קסמי הגנה (elemental defense from defense cards) is private too
// (Raviv, 2026-12-25): another player's defense cards — attached or
// loose — are stripped from the client payload entirely, so neither the
// defense menu nor its underlying data can be seen by anyone else, not
// on the player card and not in item details. Battle math still uses
// the real server-side state.
function sanitizeForClient(state: GameState, now: number): GameState {
  const clone = structuredClone(state);
  for (const player of clone.players) {
    // Delete the keys outright so no credential material (not even an
    // empty placeholder) is present in the client response.
    Reflect.deleteProperty(player, "email");
    delete player.passwordHash;
    // Manual-quest log and amigo skip window are server-only bookkeeping
    // (the client never reads them): strip from every client-bound
    // player, including the owner, so amigo activity timing never
    // leaves the server.
    player.manualQuestLog = [];
    player.amigoSkipFrom = 0;
    player.amigoSkipUntil = 0;
    if (player.id !== clone.humanId) {
      player.amigoUntil = 0;
      player.amigoQuestAt = 0;
      player.amigoQuestCount = 0;
      player.lastPotionAt = 0;
      player.amigoPotionPending = false;
      player.amigoPotionDueAt = 0;
      player.tigerUntil = 0;
      player.attackLog = [];
      player.bankGold = 0;
      player.bankLastDepositAt = 0;
      player.statUpgradeUndo = {};
      const stripCards = (item: { enchants: Enchant[] }) => {
        item.enchants = item.enchants.filter((e) => e.kind !== "card");
      };
      for (const item of player.inventory) stripCards(item);
      for (const sale of player.sales) stripCards(sale.item);
      player.looseEnchants = player.looseEnchants.filter((e) => e.kind !== "card");
    }
  }
  delete clone.passwordResets;
  clone.adminTickets = clone.adminTickets.map((t) => ({ ...t, text: "" }));
  // Shabbat lock: the auction and clan wars keep running server-side (the
  // locked player simply cannot take part, per Raviv), but no messages,
  // ranking, auction or war data is sent to the locked player's client.
  const me = clone.players.find((p) => p.id === clone.humanId);
  if (me && shabbatLock(me, now).locked) {
    clone.messages = [];
    clone.players = [me];
    clone.clans = clone.clans
      .filter((c) => c.id === me.clanId)
      .map((c) => ({ ...c, chat: [], treasuryLog: [], invites: [], joinRequests: [] }));
    clone.wars = [];
    clone.auction = { ...clone.auction, lots: [] };
    clone.hallOfFame = [];
  }
  return clone;
}

// The stored human player is the Space owner's own account. A verified
// viewer who is not the owner (shared link, peer) is rejected even though
// the platform let them invoke the action. Calls with no viewer are the
// owner's own page/agent context in this runtime — requiring a viewer
// there locked the owner out of the game entirely (verified by audit).
function assertOwner(ctx: Ctx): void {
  if (ctx.viewer && !ctx.viewer.isOwner) {
    throw new Error("המשחק הזה שייך לבעל החשבון בלבד.");
  }
}

export const Actions = {
  getState: defineAction({
    description: "Loads the full Knight Wars game state, resolving elapsed time (accrual, gifts, bots, wars) first.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      assertOwner(ctx);
      const state = await loadState(ctx);
      const now = Date.now();
      tick(state, now);
      await saveState(ctx, state);
      return { state: sanitizeForClient(state, now), serverNow: now, notice: null, battle: null };
    },
  }),
  act: defineAction({
    description: "Performs one Knight Wars game action (register, quest, attack, merchant, clan, spells, settings) and returns the updated state.",
    request: actRequest,
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      assertOwner(ctx);
      const state = await loadState(ctx);
      const now = Date.now();
      tick(state, now);
      const result = handleAct(state, args, now);
      await saveState(ctx, state);
      ctx.invalidateQueries();
      return { state: sanitizeForClient(state, now), serverNow: now, notice: result.notice, battle: result.battle ?? null };
    },
  }),
} satisfies ActionsModule;
