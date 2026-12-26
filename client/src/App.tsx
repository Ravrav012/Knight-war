import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Backpack, Footprints, Hand, HardHat, Hourglass, Lock,
MessageSquare, Moon, RefreshCw, Shield, Shirt, Skull,
Sword, Swords, Timer, Trophy, X, CircleDot,
type LucideIcon
} from "lucide-react";
import { api } from "./api";
import { ACCOUNT_ICONS, CARD_IMAGES, CLASS_IMAGES, ELEMENT_IMAGES, ELEMENT_PLAQUE_ICONS, ENCHANT_IMAGES, MEDAL_IMAGES, MENU_ICONS, POTION_IMAGES, QUEST_MAP_IMAGE, QUEST_MAP_IMAGES, QUEST_RESULT_IMAGES, RESOURCE_ICONS, RESULT_TEXT_IMAGES, ROYAL_TITLE_IMAGE, DIGIT_GLYPHS, AUTH_HERO_IMAGE, SET_MOTIF_IMAGES, SPELL_ROYAL_SPEAR_ICON, gameLogo, itemImageSrc, rubySword } from "./assets";
import {
AMIGO_PRICE_RUBIES, AMIGO_QUEST_POINTS_FLOOR, ATTACKS_OPEN_AT, AMIGO_QUESTS_PER_HOUR, AMIGO_QUEST_POINTS_PER_HOUR, AMIGO_AUTO_QUEST_MIN_HP_PCT, AMIGO_MANUAL_QUESTS_PER_HOUR, AMIGO_POTION_EVERY_QUESTS, AMIGO_POTION_HP_PCT, AMIGO_POTION_WAIT_MS, AMIGO_POTION_WAIT_PREMIUM_MS, BANK_DEPOSIT_COOLDOWN_MS, CARD_DEFENSE_PCT, CARD_MAX_PER_ELEMENT, CARD_PRICE_RUBIES, CARD_UNLOCK_LEVEL, CLAN_CREATE_PRICE_RUBIES, STAT_UPGRADE_UNDO_MS, attackLimitBlock, bankDepositQuote,
MERCHANT_FULL_REFUND_LIMIT, MERCHANT_PARTIAL_GOLD_PCT, MERCHANT_PARTIAL_RUBY_PCT, merchantFullRefundsUsed, merchantRefundQuote,
TIGER_DAYS, TIGER_PRICE_RUBIES, TIGER_UNLOCK_LEVEL,
CLASSES, ELEMENT_NAMES, MEDAL_THRESHOLDS, POTIONS, QUEST_MAPS, SLOTS, SLOT_NAMES, SPELLS,
SETS, SET_IDS, SET_ELEMENTAL_BONUS_8, STAT_NAMES, attachedSellRubies, avgQuestGold, boostedAuctionItem, cardCount, clanHelpCost, clanSlotCost, effectiveStats, equippedSetCounts, fmt, formatTime, merchantSetOfferCount, setBonusPct,
enchantSlotCounter, enchantValue, hpUpgradeCost, itemStatTotal, luckTierAuctionPct, luckTierOf, luckUpgradesToNextTier, merchantOffer, statUpgradeCost, systemGift, weeklyDues, xpForLevel,
type BattleLog, type Clan, type ClassId, type ElementId, type Enchant, type GameState,
type Item, type ItemSource, type Player, type Slot, type SpellId, type StatId, type UpgradeableStat,
} from "../../server/src/shared";

type Tab = "base" | "merchant" | "quests" | "clan" | "royal" | "ranking" | "messages" | "spells" | "hall" | "guide" | "bank";
// Reference menu (Raviv's image): carved stone-and-gold arched tabs inside one
// wood-and-stone frame, glowing runes, a diamond under each tab, big detailed
// icons above the label, active tab with a strong glowing gold frame.
// Order 5 over 6 (bank added 2026-12-24): בסיס סוחר משימות היכל המלוכה מסדר /
// קסמים עמוד דירוג הודעות היכל תהילה מדריך בנק. All tabs the same size:
// the top row of 5 is centered at the bottom row's tab width.
const TABS: { id: Tab; label: string; gem: string; tint: string; rune: string }[] = [
  { id: "base", label: "בסיס", gem: "#38bdf8", tint: "rgba(56,120,246,0.5)", rune: "ᚱ" },
  { id: "merchant", label: "סוחר", gem: "#fbbf24", tint: "rgba(180,120,30,0.55)", rune: "ᚠ" },
  { id: "quests", label: "משימות", gem: "#34d399", tint: "rgba(20,140,90,0.5)", rune: "ᛏ" },
  { id: "royal", label: "היכל המלוכה", gem: "#f43f5e", tint: "rgba(170,30,50,0.55)", rune: "ᚲ" },
  { id: "clan", label: "מסדר", gem: "#60a5fa", tint: "rgba(37,72,180,0.55)", rune: "ᛗ" },
  { id: "spells", label: "קסמים", gem: "#c084fc", tint: "rgba(130,50,220,0.55)", rune: "ᚦ" },
  { id: "ranking", label: "עמוד דירוג", gem: "#f59e0b", tint: "rgba(160,110,20,0.5)", rune: "ᛋ" },
  { id: "messages", label: "הודעות", gem: "#93c5fd", tint: "rgba(90,130,200,0.5)", rune: "ᚨ" },
  { id: "hall", label: "היכל תהילה", gem: "#facc15", tint: "rgba(190,150,40,0.5)", rune: "ᚹ" },
  { id: "guide", label: "מדריך", gem: "#2dd4bf", tint: "rgba(30,110,180,0.55)", rune: "ᛟ" },
  { id: "bank", label: "בנק", gem: "#7dd3fc", tint: "rgba(30,90,180,0.55)", rune: "ᚷ" },
];
const SLOT_ICONS: Record<Slot, LucideIcon> = {
  weapon: Sword, shield: Shield, armor: Shirt, helmet: HardHat,
  gloves: Hand, legguards: Shield, shoes: Footprints, ring: CircleDot,
};
// Raviv's elemental spell icons, sharp with no black square behind them.
function ElementIcon({ el, className = "h-5 w-5" }: { el: ElementId; className?: string }) {
  return <img src={ELEMENT_IMAGES[el]} alt={ELEMENT_NAMES[el]} className={`${className} shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]`} draggable={false} />;
}
// Parameter enchant icons: attack/defense/fitness/luck, sharp, no black square.
function StatIcon({ stat, className = "h-5 w-5" }: { stat: StatId; className?: string }) {
  const src = ENCHANT_IMAGES[stat];
  if (!src) return null;
  return <img src={src} alt={STAT_NAMES[stat]} className={`${className} shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]`} draggable={false} />;
}
// Ruby icon shown wherever rubies are paid, on the purchase button itself.
function RubyIcon({ className = "h-5 w-5" }: { className?: string }) {
  return <img src={RESOURCE_ICONS.rubies} alt="אבני אודם" className={`${className} shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]`} draggable={false} />;
}
function RubyPrice({ amount, className = "h-5 w-5" }: { amount: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <RubyIcon className={className} />
      <span className="tabular-nums">{fmt(amount)} אודם</span>
    </span>
  );
}
// Price block on the left side of the royal-hall account buttons
// (Raviv, 2026-12-24): first line the price with a ruby icon beside
// it, second line "יש לך N" with a ruby icon beside it.
function AccountPriceLines({ price, have }: { price: number; have: number }) {
  return (
    <span className="account-price">
      <span className="account-price-line">
        <span className="tabular-nums">{fmt(price)}</span>
        <RubyIcon className="h-4 w-4" />
      </span>
      <span className="account-price-line">
        <span>יש לך <span className="tabular-nums">{fmt(have)}</span></span>
        <RubyIcon className="h-4 w-4" />
      </span>
    </span>
  );
}
function AllElementIcons({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 align-middle">
      {(Object.keys(ELEMENT_NAMES) as ElementId[]).map((el) => <ElementIcon key={el} el={el} className={className} />)}
    </span>
  );
}
const HOUR = 3600_000;
const DAY = 24 * HOUR;

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
function countdown(ms: number): string {
  if (ms <= 0) return "עכשיו";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d} ימים ${h} שעות`;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}
function itemStatsText(item: Item): string[] {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(item.stats) as [StatId, number][]) {
    if (v !== 0) lines.push(`${STAT_NAMES[k]} ${v > 0 ? "+" : ""}${fmt(v)}`);
  }
  for (const [k, v] of Object.entries(item.elemental) as [ElementId, number][]) {
    if (v) lines.push(`${ELEMENT_NAMES[k]} +${fmt(v)}`);
  }
  for (const e of item.enchants) {
    lines.push(e.kind === "element" ? `כישוף ${ELEMENT_NAMES[e.key as ElementId]} +${e.value}` : `כישוף ${STAT_NAMES[e.key as StatId]} +${e.value}`);
  }
  return lines;
}
type StatLine = { text: string; element?: ElementId; stat?: StatId };
function itemStatLines(item: Item): StatLine[] {
  const lines: StatLine[] = [];
  for (const [k, v] of Object.entries(item.stats) as [StatId, number][]) {
    if (v !== 0) lines.push({ text: `${STAT_NAMES[k]} ${v > 0 ? "+" : ""}${fmt(v)}`, stat: k });
  }
  for (const [k, v] of Object.entries(item.elemental) as [ElementId, number][]) {
    if (v) lines.push({ text: `${ELEMENT_NAMES[k]} +${fmt(v)}`, element: k });
  }
  for (const e of item.enchants) {
    if (e.kind === "element") lines.push({ text: `כישוף ${ELEMENT_NAMES[e.key as ElementId]} +${e.value}`, element: e.key as ElementId });
    else if (e.kind === "card") lines.push({ text: `קלף הגנה מ${ELEMENT_NAMES[e.key as ElementId]} ${e.value}%`, element: e.key as ElementId });
    else lines.push({ text: `כישוף ${STAT_NAMES[e.key as StatId]} +${e.value}`, stat: e.key as StatId });
  }
  return lines;
}
function StatLines({ item, center }: { item: Item; center?: boolean }) {
  const lines = itemStatLines(item);
  if (lines.length === 0) return <li className="text-[#b8a888]">אין תוספות</li>;
  return (
    <>
      {lines.map((line) => (
        <li key={line.text} className={`flex items-center gap-1.5 font-bold ${center ? "justify-center" : ""} ${line.text.includes("-") ? "text-red-300" : "text-emerald-200"}`}>
          {line.element && <ElementIcon el={line.element} className="h-6 w-6" />}
          {line.stat && <StatIcon stat={line.stat} className="h-6 w-6" />}
          <span>{line.text}</span>
        </li>
      ))}
    </>
  );
}
// Exactly what selling this item pays right now, mirroring the server.
// A merchant item within an hour of purchase: 100% back for the first 2
// cancellations, then 50% of the gold and 40% of the rubies paid.
function sellValue(item: Item, me: Player): { gold: number; rubies: number; merchantRefund: "full" | "partial" | null } {
  const now = Date.now();
  if (item.source === "auction") {
    const withinHour = now - (item.auctionEndedAt ?? item.purchasedAt) < HOUR;
    return {
      gold: withinHour ? item.priceGold : Math.round(item.priceGold / 2),
      rubies: (withinHour ? (item.priceRubies ?? 0) : Math.round((item.priceRubies ?? 0) * 0.2)) + attachedSellRubies(item.enchants),
      merchantRefund: null,
    };
  }
  if (item.source === "merchant" && now - item.purchasedAt < HOUR) {
    const quote = merchantRefundQuote(me, item.priceGold, item.priceRubies ?? 0, now);
    return {
      gold: quote.gold,
      rubies: quote.rubies + attachedSellRubies(item.enchants),
      merchantRefund: quote.full ? "full" : "partial",
    };
  }
  return {
    gold: Math.round(item.priceGold / 2),
    rubies: Math.round((item.priceRubies ?? 0) * 0.5) + attachedSellRubies(item.enchants),
    merchantRefund: null,
  };
}
function enchantLabel(e: Enchant): string {
  if (e.kind === "card") return `קלף הגנה מ${ELEMENT_NAMES[e.key as ElementId]} ${e.value}%`;
  return e.kind === "element" ? `${ELEMENT_NAMES[e.key as ElementId]} +${e.value}` : `${STAT_NAMES[e.key as StatId]} +${e.value}`;
}

function ItemVisual({ item }: { item: Item; size?: "sm" | "md" | "lg" }) {
  // Transparent artwork on a black frame: the item itself stays sharp and
  // clear, and its source is marked by the ribbon, not a colored background.
  const src = itemImageSrc(item.slot, item.tier, item.weaponType, item.imageKey);
  return <img src={src} alt={item.name} className="h-full w-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.7)]" draggable={false} />;
}

// Shiny medal-style cloth ribbon hanging from the top edge of the item frame,
// down the side, in the source color: gold auction, red merchant, blue quest,
// green system gift, strong pulsing blue for a special item. A special item
// must stand out clearly beside ordinary ones, so on top of its wider,
// brighter, strongly pulsing ribbon it gets little twinkling sparkles around
// the ribbon (the frame itself gets a pulsing blue halo in theme.css via
// :has(.ribbon-special)). The item artwork is untouched — no filter on it.
// Many small sparkles hugging both sides of the ribbon and under its tip,
// twinkling a bit faster than the ribbon's own pulse (delays spread over
// the 1.1s twinkle cycle in theme.css).
const SPECIAL_SPARKLES = [
  { left: "0.5%", top: "2%", width: "5.5%", delay: "0s" },
  { left: "27%", top: "4%", width: "6.5%", delay: "0.15s" },
  { left: "1%", top: "13%", width: "4%", delay: "0.45s" },
  { left: "29%", top: "16%", width: "5%", delay: "0.6s" },
  { left: "0%", top: "24%", width: "4.5%", delay: "0.3s" },
  { left: "27.5%", top: "27%", width: "6%", delay: "0.75s" },
  { left: "2%", top: "35%", width: "3.5%", delay: "0.9s" },
  { left: "30%", top: "38%", width: "4%", delay: "0.2s" },
  { left: "7%", top: "49%", width: "6%", delay: "0.55s" },
  { left: "20%", top: "52%", width: "4.5%", delay: "0.85s" },
  { left: "32%", top: "49%", width: "3.5%", delay: "0.4s" },
];
function SourceRibbon({ source }: { source: ItemSource }) {
  if (source !== "special") {
    return <span aria-hidden="true" className={`source-ribbon ribbon-${source}`} />;
  }
  return (
    <>
      <span aria-hidden="true" className="source-ribbon ribbon-special" />
      {SPECIAL_SPARKLES.map((s, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="special-sparkle"
          style={{ left: s.left, top: s.top, width: s.width, animationDelay: s.delay }}
        />
      ))}
    </>
  );
}

// Exactly 8 equal square slots: 4 on the right of the character, 4 on the left,
// mirrored in the same row heights. Empty slot = mysterious purple fog.
const RIGHT_SLOTS: Slot[] = ["helmet", "armor", "gloves", "legguards"];
const LEFT_SLOTS: Slot[] = ["weapon", "shield", "shoes", "ring"];

function SlotSquare({ player, slot, onTap, onDoubleTap, interactive }: {
  player: Player; slot: Slot;
  onTap?: (item: Item | null, slot: Slot) => void;
  onDoubleTap?: (item: Item | null, slot: Slot) => void;
  interactive?: boolean;
}) {
  const itemId = player.equipment[slot];
  const item = player.inventory.find((i) => i.id === itemId) ?? null;
  return (
    <button
      type="button"
      aria-label={item ? `${SLOT_NAMES[slot]}: ${item.name}` : `${SLOT_NAMES[slot]}: משבצת ריקה`}
      onClick={() => onTap?.(item, slot)}
      onDoubleClick={() => onDoubleTap?.(item, slot)}
      className={`relative aspect-square w-full overflow-hidden rounded-lg border-2 text-center ${
        item ? "item-frame border-[#d4af37]/80" : "fog-slot border-[#d4af37]/60"
      } ${interactive ? "cursor-pointer active:scale-[0.97]" : "cursor-default"} transition-transform`}
      style={{ minHeight: 0 }}
    >
      {item ? (
        <>
          <div className="absolute inset-0 p-1"><ItemVisual item={item} /></div>
          <SourceRibbon source={item.source} />
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-[#d8b4fe]">
          {(() => { const Icon = SLOT_ICONS[slot]; return <Icon className="h-5 w-5 opacity-70" />; })()}
          <span className="text-[9px] font-bold">{SLOT_NAMES[slot]}</span>
        </div>
      )}
    </button>
  );
}

// Player-card gold numbers in Raviv's reference design (66,635 / 500):
// composed from the real engraved 3D digit glyphs (gold = victory gold,
// red = loss gold) cut from his digit sheet — no font/CSS substitute.
// Dynamic for every player/bot, thousands commas included, uniform height
// and tight reference spacing; the whole number scales down as one unit
// so long values stay inside the card frame.
function OrnateGoldNumber({ value, tone, scale = 0.6 }: { value: number; tone: "gold" | "red"; scale?: number }) {
  const text = fmt(value);
  const set = DIGIT_GLYPHS[tone];
  const chars = [...text].filter((ch) => set.glyphs[ch]);
  const totalAdv = chars.reduce((sum, ch) => sum + (set.glyphs[ch]?.adv ?? 0), 0);
  const viewW = totalAdv + set.pad * 2;
  const height = 120 * scale;
  let cursor = set.pad;
  return (
    <svg
      viewBox={`0 0 ${viewW} 240`}
      role="img"
      aria-label={text}
      className="mx-auto block h-auto max-w-full"
      style={{
        width: (viewW * height) / 240,
        filter: tone === "gold"
          ? "drop-shadow(0 3px 6px rgba(0,0,0,0.7)) drop-shadow(0 0 12px rgba(255,213,79,0.35))"
          : "drop-shadow(0 3px 6px rgba(0,0,0,0.7)) drop-shadow(0 0 12px rgba(244,63,94,0.4))",
      }}
    >
      {chars.map((ch, i) => {
        const glyph = set.glyphs[ch];
        if (!glyph) return null;
        const x = cursor - set.pad;
        cursor += glyph.adv;
        return <image key={i} href={glyph.src} x={x} y={0} width={glyph.w} height={240} />;
      })}
    </svg>
  );
}

// Raviv's 3D result word: gold "ניצחון" / blue-blood "הפסד", cut out with
// no frame and no background rectangle.
function ResultWord({ win, className = "h-14 sm:h-[4.5rem]" }: { win: boolean; className?: string }) {
  return (
    <img
      src={win ? RESULT_TEXT_IMAGES.victory : RESULT_TEXT_IMAGES.defeat}
      alt={win ? "ניצחון" : "הפסד"}
      className={`result-word w-auto max-w-full object-contain ${className}`}
      draggable={false}
    />
  );
}

function CharacterStage({ player, clan, onTapItem, onDoubleTapItem, interactive, showSidePanel = true }: {
  player: Player; clan: Clan | null;
  onTapItem?: (item: Item | null, slot: Slot) => void;
  onDoubleTapItem?: (item: Item | null, slot: Slot) => void;
  interactive?: boolean;
  showSidePanel?: boolean;
}) {
  const premium = player.premiumUntil > Date.now();
  const stage = (
    <div
      className="relative rounded-2xl p-[3px]"
      style={{ background: "linear-gradient(160deg,#ffe58a,#d4af37 30%,#1d4ed8 62%,#d4af37 88%,#ffe58a)" }}
    >
      <div className="rounded-[14px] bg-[#0d0819] p-2 sm:p-3">
        <div className="mb-2 flex items-center justify-center gap-2">
          <span className={`text-lg font-extrabold ${premium ? "gold-name" : "text-[#ffe58a]"}`}>{player.name}</span>
          <span className="chip px-2 py-0.5 text-xs">רמה {player.level}</span>
          <span className="chip px-2 py-0.5 text-xs">{CLASSES[player.classId].name}</span>
          {premium && (
            <span className="badge-ornate flex items-center gap-1.5 bg-sky-500/25 px-2.5 py-0.5 text-xs font-extrabold text-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.8)]">
              <img src={ACCOUNT_ICONS.premium} alt="" aria-hidden className="h-6 w-6 object-contain" draggable={false} />
              פרימיום <span className="text-base text-sky-200 drop-shadow-[0_0_8px_rgba(56,189,248,1)]">{Math.ceil((player.premiumUntil - Date.now()) / DAY)}</span> ימים
            </span>
          )}
          {/* Amigo and tiger are private: only premium (golden name) is
              shown to other players. Own amigo/tiger days live in the HUD. */}
        </div>
        <div className="grid items-stretch gap-2" style={{ gridTemplateColumns: "1fr 1.55fr 1fr" }}>
          <div className="grid grid-rows-4 gap-2">
            {RIGHT_SLOTS.map((slot) => (
              <SlotSquare key={slot} player={player} slot={slot} onTap={onTapItem} onDoubleTap={onDoubleTapItem} interactive={interactive} />
            ))}
          </div>
          <div className="relative overflow-hidden rounded-xl border border-[#d4af37]/70">
            <div className="absolute inset-0" style={{ background: "radial-gradient(circle at 50% 38%, rgba(255,229,138,0.5), rgba(212,175,55,0.16) 42%, rgba(11,7,20,0.9) 78%)" }} />
            <div
              className="absolute left-1/2 top-[38%] aspect-square w-[92%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-80"
              style={{
                background: "conic-gradient(from 0deg, transparent 0deg, rgba(255,229,138,0.75) 24deg, transparent 60deg, rgba(255,229,138,0.55) 130deg, transparent 180deg, rgba(255,229,138,0.75) 250deg, transparent 300deg, rgba(255,229,138,0.5) 340deg, transparent 360deg)",
                WebkitMaskImage: "radial-gradient(circle, transparent 58%, black 62%, black 72%, transparent 76%)",
                maskImage: "radial-gradient(circle, transparent 58%, black 62%, black 72%, transparent 76%)",
              }}
            />
            <img
              src={CLASS_IMAGES[player.classId]}
              alt={`דמות ${CLASSES[player.classId].name}`}
              className="relative h-full w-full object-cover object-top drop-shadow-[0_0_28px_rgba(255,229,138,0.45)]"
              draggable={false}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pb-2 pt-8 text-center">
              <div className="text-xs font-bold text-[#ffe58a]">{CLASSES[player.classId].bonus}</div>
              {clan && <div className="text-[11px] text-[#f3e7c8]/90">מסדר {clan.name}{player.clanRole === "leader" ? " · מנהיג" : player.clanRole === "deputy" ? " · סגן" : ""}</div>}
            </div>
          </div>
          <div className="grid grid-rows-4 gap-2">
            {LEFT_SLOTS.map((slot) => (
              <SlotSquare key={slot} player={player} slot={slot} onTap={onTapItem} onDoubleTap={onDoubleTapItem} interactive={interactive} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
  if (!showSidePanel) return stage;
  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_240px]">
      {stage}
      <div
        className="relative rounded-2xl p-[3px]"
        style={{ background: "linear-gradient(200deg,#ffe58a,#1d4ed8 45%,#d4af37 90%)" }}
      >
        <div className="flex h-full flex-col justify-center gap-3 rounded-[14px] bg-[#0d0819] p-4 text-center">
          <img src={RESOURCE_ICONS.gold} alt="" aria-hidden className="mx-auto h-16 w-16 object-contain drop-shadow-[0_0_18px_rgba(255,229,138,0.55)]" draggable={false} />
          <div>
            <div className="text-sm font-bold text-[#b8a888]">זהב ניצחון</div>
            <OrnateGoldNumber value={player.goldEarned} tone="gold" />
          </div>
          <div className="border-t border-[#d4af37]/30 pt-3">
            <div className="text-sm font-extrabold text-rose-400">זהב הפסד</div>
            <OrnateGoldNumber value={player.goldLost} tone="red" />
          </div>
          <div className="border-t border-[#d4af37]/30 pt-3">
            <div className="text-sm font-bold text-[#b8a888]">ניצחונות</div>
            <div className="num3d num3d-green text-3xl" dir="ltr">{fmt(player.wins)}</div>
            <div className="text-xs text-[#b8a888]">תקיפה {fmt(player.attackWins)} · הגנה {fmt(player.defenseWins)}</div>
          </div>
          <div className="border-t border-[#d4af37]/30 pt-3">
            <div className="text-sm font-bold text-[#b8a888]">הפסדים</div>
            <div className="num3d num3d-pink text-3xl" dir="ltr">{fmt(player.losses)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 pb-safe sm:items-center" role="dialog" aria-label={title}>
      <div className="panel panel-gold max-h-[88vh] w-full max-w-lg overflow-y-auto p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-lg font-extrabold text-[#ffe58a]">{title}</h3>
          <button type="button" aria-label="סגור" onClick={onClose} className="btn-ghost flex h-9 w-9 items-center justify-center">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Quest battle/result scene in the style of Raviv's reference images:
// player HP bar (green) top-left, golden timer plaque top-center, enemy HP
// bar (red) top-right, Raviv's 3D victory/defeat word at the bottom, no frame.
function mmss(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
function QuestHpBar({ pct, color, label }: { pct: number; color: "green" | "red"; label: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1" aria-label={`${label}: ${clamped}% חיים`}>
      <span aria-hidden className="text-base leading-none text-rose-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">♥</span>
      <div className="relative h-4 flex-1 overflow-hidden rounded-full border border-[#d4af37]/80 bg-black/70 shadow-[inset_0_2px_4px_rgba(0,0,0,0.8)] sm:h-5">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${color === "green"
            ? "bg-gradient-to-b from-lime-200 via-green-500 to-green-800"
            : "bg-gradient-to-b from-rose-200 via-rose-500 to-rose-800"}`}
          style={{ width: `${clamped}%` }}
        />
        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.95)] sm:text-xs">
          {clamped}%
        </span>
      </div>
    </div>
  );
}
function QuestScene({ image, alt, timerMs, playerPct, enemyPct, playerName, enemyName, result }: {
  image: string; alt: string; timerMs: number; playerPct: number; enemyPct: number;
  playerName: string; enemyName: string; result?: "win" | "lose";
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border-2 border-[#d4af37]/70 shadow-[0_10px_30px_rgba(0,0,0,0.55)]">
      <img src={image} alt={alt} className="block aspect-[16/9] w-full object-cover" draggable={false} />
      <div dir="ltr" className="absolute inset-x-0 top-0 flex items-start gap-2 bg-gradient-to-b from-black/45 to-transparent p-2 pb-5 sm:gap-3 sm:p-3">
        <div className="min-w-0 flex-1">
          <QuestHpBar pct={playerPct} color="green" label={playerName} />
          <div className="mt-0.5 truncate text-[10px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,1)] sm:text-xs">{playerName}</div>
        </div>
        <div className="shrink-0 rounded-lg border-2 border-[#ffe58a] bg-gradient-to-b from-[#6b4e12] via-[#3a2a08] to-[#241a05] px-2.5 py-1 text-center shadow-[0_0_16px_rgba(212,175,55,0.55),inset_0_1px_0_rgba(255,246,201,0.8)] sm:px-4">
          <span className="text-base font-extrabold tabular-nums tracking-wider text-[#ffe58a] [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] sm:text-xl">{mmss(timerMs)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <QuestHpBar pct={enemyPct} color="red" label={enemyName} />
          <div className="mt-0.5 truncate text-right text-[10px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,1)] sm:text-xs">{enemyName}</div>
        </div>
      </div>
      {result && (
        <div className="pointer-events-none absolute inset-x-0 bottom-1 flex justify-center sm:bottom-2">
          <ResultWord win={result === "win"} className="h-16 max-w-[74%] sm:h-20" />
        </div>
      )}
    </div>
  );
}

// Sea, jungle, beach, cave and lake scenes come in creature pairs
// (octopus/shark/anglerfish, tiger/shaman/warriors,
// parrot/captain/drunk pirate, caveman/mammoth/troll,
// crocodile/giant chameleon/orangutan/black panther/carnivorous plant/anaconda/poisonous frog): two variants per
// creature, so pick by the enemy's name and let the stored variant choose
// the mood. Old pirate names map to the captain; old cave names
// (ענק המערה / צייד הממותות) map to the caveman.
function questImageIndex(siteId: string | undefined, enemyName: string, variant: number): number {
  if (siteId === "octopus") return (/פנס/.test(enemyName) ? 4 : /כריש/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "jungle") return (/לוחמ/.test(enemyName) ? 4 : /שאמאן/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "pirate") return (/שיכור/.test(enemyName) ? 4 : /חובל|חבורת/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "caveman") return (/טרול/.test(enemyName) ? 4 : /ממותה/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "crocodile") return (/צפרדע/.test(enemyName) ? 12 : /אנקונד/.test(enemyName) ? 10 : /צמח/.test(enemyName) ? 8 : /פנתר/.test(enemyName) ? 6 : /אורנג/.test(enemyName) ? 4 : /זיקית/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "ghostcastle") return (/גרגויל/.test(enemyName) ? 4 : /דחליל/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "lavadragon") return (/סלמנדרת/.test(enemyName) ? 4 : /גולם/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "sphinx") return (/קוברה|קוברת/.test(enemyName) ? 4 : /עקרב/.test(enemyName) ? 2 : 0) + (variant % 2);
  if (siteId === "icecave") return (/דוב/.test(enemyName) ? 4 : /ינשוף/.test(enemyName) ? 2 : 0) + (variant % 2);
  return variant;
}

function BattleView({ battle }: { battle: BattleLog }) {
  const loserName = battle.winnerName === battle.attackerName ? battle.defenderName : battle.attackerName;
  const totals = (name: string) => battle.rounds
    .filter((r) => r.actor === name)
    .reduce((acc, r) => ({ hits: acc.hits + 1, base: acc.base + r.base, elemental: acc.elemental + r.elemental }),
      { hits: 0, base: 0, elemental: 0 });
  const attackerTotals = totals(battle.attackerName);
  const defenderTotals = totals(battle.defenderName);
  const tigerTotals = (name: string) => battle.rounds
    .filter((r) => r.tiger && r.actor === `הנמר של ${name}`)
    .reduce((acc, r) => ({ hits: acc.hits + 1, damage: acc.damage + r.base + r.elemental }),
      { hits: 0, damage: 0 });
  const questWon = battle.winnerName === battle.attackerName;
  const questImages = battle.questSiteId ? QUEST_RESULT_IMAGES[battle.questSiteId] : undefined;
  const questImage = questImages
    ? (questWon ? questImages.win : questImages.lose)[questImageIndex(battle.questSiteId, battle.defenderName, battle.questImageVariant ?? 0)] ?? (questWon ? questImages.win[0] : questImages.lose[0])
    : undefined;
  return (
    <div className="space-y-2">
      {questImage && (
        <QuestScene
          image={questImage}
          alt={questWon ? `${battle.defenderName} מובס ועצוב` : `${battle.defenderName} חוגג`}
          timerMs={0}
          playerPct={battle.attackerMaxHp ? ((battle.attackerHp ?? 0) / battle.attackerMaxHp) * 100 : 100}
          enemyPct={questWon ? 0 : 100}
          playerName={battle.attackerName}
          enemyName={battle.defenderName}
          result={questWon ? "win" : "lose"}
        />
      )}
      <div className="grid grid-cols-2 gap-2 px-1 text-center">
        <div className="truncate font-extrabold text-[#ffe58a]">{battle.winnerName}</div>
        <div className="truncate font-extrabold text-sky-200">{loserName}</div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-center text-sm">
        {[battle.attackerName, battle.defenderName].map((name, i) => {
          const t = i === 0 ? attackerTotals : defenderTotals;
          const tiger = tigerTotals(name);
          return (
            <div key={name} className="rounded-lg bg-black/30 px-2 py-2">
              <div className="font-extrabold">{name}</div>
              <div className="text-[#b8a888]">{t.hits} מכות · סך נזק {fmt(t.base + t.elemental + tiger.damage)}</div>
              <div>בסיסי {fmt(t.base)}{t.elemental > 0 && <span className="text-violet-300"> · <AllElementIcons className="h-6 w-6" /> כשפים {fmt(t.elemental)}</span>}</div>
              {tiger.hits > 0 && <div className="font-bold text-orange-300">🐅 הנמר: {tiger.hits} מכות · {fmt(tiger.damage)} נזק</div>}
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 text-center">
        <div className="flex-1 rounded-lg bg-rose-500/15 px-2 py-2 font-extrabold text-rose-200">{battle.attackerName}</div>
        <Swords className="h-6 w-6 text-[#ffe58a]" />
        <div className="flex-1 rounded-lg bg-sky-500/15 px-2 py-2 font-extrabold text-sky-200">{battle.defenderName}</div>
      </div>
      <ol className="space-y-1.5">
        {battle.rounds.map((r, i) => r.tiger ? (
          <li key={i} className="rounded-lg bg-orange-500/15 px-3 py-2 text-sm">
            <span className="font-extrabold text-orange-300">🐅 הנמר תקף וגרם {fmt(r.base + r.elemental)} נזק</span>
            <span className="text-[#b8a888]"> ({r.actor}) · ליריב נשארו {fmt(r.targetHp)} חיים</span>
          </li>
        ) : (
          <li key={i} className={`rounded-lg px-3 py-2 text-sm ${r.actor === battle.attackerName ? "bg-rose-500/10" : "bg-sky-500/10"}`}>
            <span className="font-bold">מכה {i + 1}: {r.actor}</span>
            {r.royal && <span className="gold-name"> · כידון מלכותי!</span>}
            <span> — {fmt(r.base)} נזק בסיסי</span>
            {r.elemental > 0 && <span className="text-violet-300"> + {fmt(r.elemental)} נזק כשפים <AllElementIcons className="h-6 w-6" /></span>}
            <span className="font-bold"> = {fmt(r.base + r.elemental)}</span>
            <span className="text-[#b8a888]"> · ליריב נשארו {fmt(r.targetHp)} חיים</span>
          </li>
        ))}
      </ol>
      {battle.defenderOnExpedition && (
        <p className="text-center text-sm font-bold text-amber-300">
          🧭 {battle.defenderName} במסע ולכן לא תקף בחזרה.
        </p>
      )}
      {battle.surrender && <p className="text-center font-extrabold text-red-400">{battle.surrender}</p>}
      <p className="text-center text-lg font-extrabold text-[#ffe58a]">{battle.winnerName} ניצח · {loserName} הפסיד</p>
      {battle.goldDelta !== 0 && (
        <p className="text-center text-sm">{battle.goldDelta > 0 ? `רווח: ${fmt(battle.goldDelta)} זהב` : `הפסד: ${fmt(-battle.goldDelta)} זהב`}</p>
      )}
    </div>
  );
}

// Multi-confirm: yes N times, or no once (3 for purchases/Shabbat/clan
// requests, 2 for using a health potion from the bag).
function TripleConfirm({ title, body, yesLabel, onYes, onCancel, times = 3 }: {
  title: string; body: string; yesLabel: string; onYes: () => void; onCancel: () => void; times?: number;
}) {
  const [count, setCount] = useState(0);
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="mb-4 text-sm leading-relaxed">{body}</p>
      <div className="mb-4 flex justify-center gap-2" aria-label={`אישורים: ${count} מתוך ${times}`}>
        {Array.from({ length: times }, (_, i) => i).map((i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full border border-[#d4af37] ${i < count ? "bg-[#ffe58a] shadow-[0_0_10px_rgba(255,229,138,0.9)]" : "bg-transparent"}`} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn-gold px-3 py-3"
          onClick={() => {
            const next = count + 1;
            if (next >= times) onYes();
            else setCount(next);
          }}
        >
          {yesLabel} ({count}/{times})
        </button>
        <button type="button" className="btn-ghost px-3 py-3" onClick={onCancel}>לא, אני מבטל</button>
      </div>
    </Modal>
  );
}

interface ActPayload {
  type: string; name?: string; classId?: string; stat?: string; slot?: string; tier?: number;
  level?: number; itemId?: string; targetId?: string; clanId?: string; amount?: number; rubies?: number;
  text?: string; category?: string; spell?: string; potionId?: string; enchantKind?: string;
  enchantKey?: string; enchantId?: string; siteId?: string; messageId?: string; chatId?: string;
  flag?: boolean; value?: string; email?: string; password?: string; token?: string;
}

/* Round red scroll buttons with a gold frame and gold arrow, fixed to the
   screen on every page so they stay put while the player scrolls up or
   down: up at the top-left corner and down at the bottom-left corner,
   like Raviv's screenshot, small enough not to cover the menu tabs.
   Clicking down glides slowly and smoothly all the way to the very end
   of the page; clicking up glides the same way back to the very top.
   The glide duration grows with the distance so the speed stays slow
   and pleasant even on long pages, with a gentle start and a gradual
   deceleration into place (ease-in-out), never a jump. Clicking either
   button again mid-glide, or touching / scrolling manually, stops the
   glide where it is. */
function PageScrollButtons() {
  const frameRef = useRef<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    stopRef.current?.();
  }, []);
  const scrollPage = (dir: 1 | -1) => {
    // A second click mid-glide stops the glide instead of starting a new one.
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      stopRef.current?.();
      stopRef.current = null;
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The host shell may scroll an inner container rather than the window,
    // so scroll whichever ancestor of the page content actually scrolls.
    let el: Element | null = document.querySelector("main");
    let scroller: Element | null = null;
    while (el) {
      const style = getComputedStyle(el);
      if ((style.overflowY === "auto" || style.overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
        scroller = el;
        break;
      }
      el = el.parentElement;
    }
    scroller ??= document.scrollingElement;
    if (!scroller) return;
    const startTop = scroller.scrollTop;
    const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const targetTop = dir === 1 ? maxTop : 0;
    const delta = targetTop - startTop;
    if (delta === 0) return;
    if (reduce) {
      scroller.scrollTop = targetTop;
      return;
    }
    // Duration scales with distance (~0.55px per ms, i.e. roughly a
    // second and a half per phone screen), clamped so short hops still
    // glide gently and very long pages do not crawl forever.
    const duration = Math.min(6500, Math.max(1200, Math.abs(delta) / 0.55));
    // Manual touch / wheel / key scrolling mid-glide cancels it. Taps on
    // the scroll buttons themselves are left to the click handler above,
    // which stops the glide on the second click.
    const stop = () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      window.removeEventListener("wheel", onManual, true);
      window.removeEventListener("touchstart", onManual, true);
      window.removeEventListener("touchmove", onManual, true);
      window.removeEventListener("pointerdown", onManual, true);
      window.removeEventListener("keydown", onKey, true);
      if (stopRef.current === stop) stopRef.current = null;
    };
    const onManual = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".page-scroll-btn")) return;
      stop();
    };
    const onKey = (event: KeyboardEvent) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) stop();
    };
    stopRef.current = stop;
    window.addEventListener("wheel", onManual, { passive: true, capture: true });
    window.addEventListener("touchstart", onManual, { passive: true, capture: true });
    window.addEventListener("touchmove", onManual, { passive: true, capture: true });
    window.addEventListener("pointerdown", onManual, { passive: true, capture: true });
    window.addEventListener("keydown", onKey, true);
    let startTime: number | null = null;
    const step = (time: number) => {
      startTime ??= time;
      const t = Math.min(1, (time - startTime) / duration);
      // Ease-in-out cubic: starts gently, glides, then eases to a stop.
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // Recompute the end each frame so late layout changes (images,
      // timers) cannot leave the glide short of the real page end/top.
      const liveMax = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const liveTarget = dir === 1 ? liveMax : 0;
      scroller.scrollTop = startTop + (liveTarget - startTop) * eased;
      if (t < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        scroller.scrollTop = liveTarget;
        frameRef.current = null;
        stop();
      }
    };
    frameRef.current = requestAnimationFrame(step);
  };
  const left = "max(0.5rem, calc(50% - 36rem + 0.5rem))";
  return (
    <>
      <button
        type="button" className="page-scroll-btn fixed top-safe-offset-3 z-30"
        style={{ left }} aria-label="גלול לראש העמוד" onClick={() => scrollPage(-1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5 L20 18 H4 Z" /></svg>
      </button>
      <button
        type="button" className="page-scroll-btn fixed bottom-safe-offset-3 z-30"
        style={{ left }} aria-label="גלול לסוף העמוד" onClick={() => scrollPage(1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19 L4 6 H20 Z" /></svg>
      </button>
    </>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("base");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [battle, setBattle] = useState<BattleLog | null>(null);
  const clientNow = useNow(1000);
  const [clockOffset, setClockOffset] = useState(0);
  const now = clientNow + clockOffset;

  const stateQuery = useQuery({
    queryKey: ["knight-wars-state"],
    queryFn: () => api.getState({}),
    refetchInterval: 30_000,
  });
  const act = useMutation({
    mutationFn: (payload: ActPayload) => api.act(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(["knight-wars-state"], data);
      setError(null);
      if (data.notice) setNotice(data.notice);
      if (data.battle) setBattle(data.battle);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "משהו השתבש. נסה שוב."),
  });
  const doAct = (payload: ActPayload) => act.mutate(payload);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const data = stateQuery.data;
  useEffect(() => {
    if (data?.serverNow) setClockOffset(data.serverNow - Date.now());
  }, [data?.serverNow]);
  const state: GameState | undefined = data?.state;
  const me = state?.players.find((p) => p.id === state.humanId) ?? null;
  const myClan = state && me ? state.clans.find((c) => c.id === me.clanId) ?? null : null;
  const unread = state?.messages.filter((m) => !m.read).length ?? 0;
  const newestUnread = state?.messages.find((m) => !m.read);
  const messagesGlow = newestUnread?.category === "player"
    ? "tab-msg-blue"
    : newestUnread && (newestUnread.category === "attack" || newestUnread.category === "defense")
      ? "tab-msg-red"
      : "";

  const shabbatLocked = useMemo(() => {
    if (!me?.settings.shabbat) return false;
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jerusalem", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(new Date(now));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const weekday = get("weekday");
    const mins = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
    const endMins = me.settings.shabbatEnd === "19:30" ? 19 * 60 + 30 : 20 * 60;
    const inWindow = (weekday === "Fri" && mins >= 14 * 60) || (weekday === "Sat" && mins < endMins);
    if (!inWindow) return false;
    const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
    return me.shabbatReturnedKey !== dayKey;
  }, [me, now]);

  return (
    <div dir="rtl" className="mx-auto min-h-screen w-full max-w-6xl px-3 pb-20 pt-safe sm:px-5">
      <header className="pt-2 text-center">
        <h1 className="relative mx-auto w-fit">
          <img
            src={gameLogo}
            alt="Knight Wars"
            className={`relative mx-auto h-auto ${me ? "w-64 sm:w-80" : "w-[min(92vw,500px)]"}`}
          />
        </h1>
        <div className="mx-auto -mt-1 h-px w-56 bg-gradient-to-l from-transparent via-[#d4af37] to-transparent" />
        {state && (
          <div className="mt-1 text-xs text-[#b8a888]">
            עונה {state.season} · סוף העונה בעוד {countdown(state.seasonEndsAt - now)}
          </div>
        )}
      </header>

      {stateQuery.isPending && <p className="py-16 text-center text-lg">טוען את הממלכה…</p>}
      {stateQuery.error && (
        <div className="panel mx-auto mt-10 max-w-md p-5 text-center">
          <p className="mb-3">לא הצלחנו לטעון את המשחק.</p>
          <button type="button" className="btn-gold px-4 py-2" onClick={() => stateQuery.refetch()}>נסה שוב</button>
        </div>
      )}

      {state && !me && <RegisterScreen onRegister={(name, classId, email, password) => doAct({ type: "register", name, classId, email, password })} onForgot={(email) => doAct({ type: "forgotLogin", email })} onResetPassword={(token, password) => doAct({ type: "resetPassword", token, password })} busy={act.isPending} />}

      {state && me && shabbatLocked && (
        <ShabbatLockScreen state={state} me={me} clan={myClan} now={now} doAct={doAct} />
      )}

      {state && me && !shabbatLocked && (
        <>
          <Hud me={me} now={now} />
          <nav aria-label="לשוניות המשחק" className="menu-frame mt-4">
            {[TABS.slice(0, 5), TABS.slice(5)].map((row, rowIdx) => (
            <div key={rowIdx} className={`menu-row ${rowIdx > 0 ? "mt-2" : ""}`}>
              {row.map(({ id, label, gem, tint, rune }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-current={tab === id ? "page" : undefined}
                  onClick={() => {
                    setTab(id);
                    if (id === "messages" && unread > 0) doAct({ type: "markMessagesRead" });
                  }}
                  className={`relative flex flex-col items-stretch ${tab === id ? "tab-arch-active" : ""} ${id === "messages" && tab !== "messages" ? messagesGlow : ""}`}
                  style={{ "--gem": gem, "--tint": tint } as CSSProperties}
                >
                  <span className="tab-arch">
                    <span className="tab-arch-inner">
                      <img src={MENU_ICONS[id]} alt="" aria-hidden="true" className="tab-icon" />
                      <span className="tab-label">{label}</span>
                    </span>
                  </span>
                  <span aria-hidden="true" className="tab-diamond-row">
                    <span className="tab-rune">{rune}</span>
                    <span className="tab-diamond" />
                    <span className="tab-rune">{rune}</span>
                  </span>
                  {id === "messages" && unread > 0 && (
                    <span className="absolute left-0.5 top-2 z-10 rounded-full bg-rose-600 px-1.5 text-[10px] font-extrabold text-white shadow-[0_0_10px_rgba(225,29,72,0.9)]">{unread}</span>
                  )}
                </button>
              ))}
            </div>
            ))}
          </nav>

          <main className="mt-4">
            {tab === "base" && <BasePage state={state} me={me} clan={myClan} now={now} doAct={doAct} goTab={setTab} />}
            {tab === "merchant" && <MerchantPage state={state} me={me} now={now} doAct={doAct} />}
            {tab === "quests" && <QuestsPage state={state} me={me} now={now} doAct={doAct} />}
            {tab === "clan" && <ClanPage state={state} me={me} clan={myClan} now={now} doAct={doAct} />}
            {tab === "royal" && <RoyalPage state={state} me={me} now={now} doAct={doAct} />}
            {tab === "ranking" && <RankingPage state={state} me={me} now={now} doAct={doAct} />}
            {tab === "messages" && <MessagesPage state={state} me={me} doAct={doAct} />}
            {tab === "spells" && <SpellsPage me={me} now={now} doAct={doAct} />}
            {tab === "hall" && <HallPage state={state} me={me} />}
            {tab === "guide" && <GuidePage />}
            {tab === "bank" && <BankPage me={me} now={now} doAct={doAct} />}
          </main>
          <PageScrollButtons />
        </>
      )}

      {battle && (
        <Modal title="תוצאת הקרב" onClose={() => setBattle(null)}>
          <BattleView battle={battle} />
          <button type="button" className="btn-gold mt-4 w-full py-3" onClick={() => setBattle(null)}>המשך</button>
        </Modal>
      )}
      {notice && (
        <div role="status" className="panel panel-gold fixed inset-x-3 bottom-safe-offset-4 z-40 mx-auto max-w-lg px-4 py-3 text-center font-bold text-[#ffe58a]">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="fixed inset-x-3 bottom-safe-offset-4 z-40 mx-auto flex max-w-lg items-center justify-between gap-3 rounded-xl border border-rose-400 bg-rose-950/95 px-4 py-3 font-bold text-rose-100">
          <span>{error}</span>
          <button type="button" aria-label="סגור שגיאה" onClick={() => setError(null)}><X className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  );
}

function Hud({ me, now }: { me: Player; now: number }) {
  const gift = systemGift(me.level);
  const [showHp, setShowHp] = useState(false);
  const hpPct = Math.max(0, Math.min(100, Math.round((me.hp / me.maxHp) * 100)));
  const xpNeeded = xpForLevel(me.level);
  const xpPct = Math.max(0, Math.min(100, (me.xp / xpNeeded) * 100));
  const cells: { label: string; value: string; img: string; color: string }[] = [
    { label: "זהב", value: fmt(me.gold), img: RESOURCE_ICONS.gold, color: "text-[#ffe58a]" },
    { label: "אבני אודם", value: fmt(me.rubies), img: RESOURCE_ICONS.rubies, color: "text-rose-400" },
    { label: "מאנה", value: fmt(me.mana), img: RESOURCE_ICONS.mana, color: "text-sky-300" },
    { label: "נקודות משימה", value: fmt(me.questPoints), img: RESOURCE_ICONS.questPoints, color: "text-violet-300" },
  ];
  return (
    <div className="panel mt-3 px-3 py-2.5">
      {(me.premiumUntil > now || me.amigoUntil > now || me.tigerUntil > now) && (
        <div className="mb-1.5 flex items-center justify-center gap-4">
          {me.premiumUntil > now && (
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-sky-300">
              <img src={ACCOUNT_ICONS.premium} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              פרימיום
              <span className="text-2xl leading-none text-sky-200 drop-shadow-[0_0_10px_rgba(56,189,248,1)]">{Math.ceil((me.premiumUntil - now) / DAY)}</span>
              ימים
            </span>
          )}
          {me.amigoUntil > now && (
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
              <img src={ACCOUNT_ICONS.amigo} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              אמיגו
              <span className="text-2xl leading-none text-emerald-200 drop-shadow-[0_0_10px_rgba(52,211,153,1)]">{Math.ceil((me.amigoUntil - now) / DAY)}</span>
              ימים
            </span>
          )}
          {me.tigerUntil > now && (
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-orange-300">
              <img src={ACCOUNT_ICONS.tiger} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              נמר
              <span className="text-2xl leading-none text-orange-200 drop-shadow-[0_0_10px_rgba(249,115,22,1)]">{Math.ceil((me.tigerUntil - now) / DAY)}</span>
              ימים
            </span>
          )}
        </div>
      )}
      <div className="grid grid-cols-5 gap-1 text-center">
        <div className="relative min-w-0">
          <button
            type="button"
            aria-label={`נקודות חיים ${fmt(me.hp)} מתוך ${fmt(me.maxHp)} — לחץ לפרטים`}
            aria-expanded={showHp}
            onClick={() => setShowHp((v) => !v)}
            className="mx-auto flex items-center justify-center gap-1 text-[11px] font-extrabold text-rose-300 sm:gap-1.5 sm:text-base"
          >
            <img src={RESOURCE_ICONS.health} alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain sm:h-10 sm:w-10" draggable={false} />
            <span className="whitespace-nowrap tabular-nums" dir="ltr">{hpPct}%</span>
          </button>
          <div className="mt-0.5 text-[10px] text-[#b8a888]">חיים</div>
          {showHp && (
            <div className="panel panel-gold absolute start-0 top-full z-30 mt-2 w-60 p-3 text-center">
              <button type="button" aria-label="סגור פרטי חיים" className="absolute end-1.5 top-1.5 text-[#b8a888]" onClick={() => setShowHp(false)}>
                <X className="h-4 w-4" />
              </button>
              <img src={RESOURCE_ICONS.health} alt="" aria-hidden className="mx-auto h-14 w-14 object-contain" draggable={false} />
              <div className="mt-1 text-xs font-bold text-[#b8a888]">נקודות חיים</div>
              <div className="text-2xl font-extrabold tabular-nums text-rose-300" dir="ltr">{fmt(me.hp)} / {fmt(me.maxHp)}</div>
              <div className="mt-1 text-xs text-[#f3e7c8]">{hpPct}% מהמקסימום · מתחדש +20% בכל שעה</div>
            </div>
          )}
        </div>
        {cells.map(({ label, value, img, color }) => (
          <div key={label} className="min-w-0">
            <div className={`flex items-center justify-center gap-1 text-[11px] font-extrabold sm:gap-1.5 sm:text-base ${color}`}>
              <img src={img} alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain sm:h-10 sm:w-10" draggable={false} />
              <span className="whitespace-nowrap tabular-nums" dir="ltr">{value}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-[#b8a888]">{label}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-2">
        <div className="gauge" role="img" aria-label={`מד חיים: ${fmt(me.hp)} מתוך ${fmt(me.maxHp)}`}>
          <div className="gel gel-hp" style={{ width: `${hpPct}%` }} />
          <div className="gauge-label">
            <span>חיים</span>
            <span className="tabular-nums" dir="ltr">{fmt(me.hp)} / {fmt(me.maxHp)}</span>
            <span className="tabular-nums" dir="ltr">({hpPct}%)</span>
          </div>
        </div>
        <div className="gauge" role="img" aria-label={`מד ניסיון: רמה ${me.level}, ${fmt(me.xp)} מתוך ${fmt(xpNeeded)} לרמה ${me.level + 1}`}>
          <div className="gel gel-xp" style={{ width: `${xpPct}%` }} />
          <div className="gauge-label">
            <span>רמה {me.level} · ניסיון</span>
            <span className="tabular-nums" dir="ltr">{fmt(me.xp)} / {fmt(xpNeeded)}</span>
            <span>לרמה {me.level + 1}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] text-[#b8a888] sm:text-xs">
          <span>חיים מתחדשים +20% בשעה · ניסיון: 200 ועוד 150 בכל רמה</span>
          <span>פרס מערכת ({fmt(gift.gold)} זהב) בעוד {countdown(me.nextGiftAt - now)} · 1,000 נקודות משימה מתנה בעוד {countdown(me.weeklyGiftAt - now)}</span>
        </div>
      </div>
    </div>
  );
}

function RegisterScreen({ onRegister, onForgot, onResetPassword, busy }: {
  onRegister: (name: string, classId: ClassId, email: string, password: string) => void;
  onForgot: (email: string) => void;
  onResetPassword: (token: string, password: string) => void; busy: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [classId, setClassId] = useState<ClassId>("warrior");
  const [nameError, setNameError] = useState("");
  return (
    <main className="mx-auto mt-6 max-w-3xl">
      <div className="overflow-hidden rounded-2xl border border-[#d4af37]/70 shadow-[0_14px_40px_rgba(0,0,0,0.65),0_0_28px_rgba(212,175,55,0.28)]">
        <img src={AUTH_HERO_IMAGE} alt="ארבע הדמויות של Knight Wars: איש זאב, מכשף, לוחם ואלפית"
          className="block aspect-[1344/756] w-full object-contain" draggable={false} />
        <div className="bg-gradient-to-b from-[#17102e] to-[#0b0714] p-4 text-center">
          <h1 className="text-2xl font-extrabold text-[#ffe58a]">הרשמה לממלכה</h1>
          <p className="text-sm text-[#f3e7c8]/90">בחר שם ודמות — וצא לדרך מול 30 אבירים יריבים.</p>
        </div>
      </div>
      <div className="panel mt-4 p-4">
        <label htmlFor="hero-name" className="mb-1 block font-bold">שם הדמות</label>
        <input
          id="hero-name"
          value={name}
          maxLength={24}
          onChange={(e) => { setName(e.target.value); setNameError(""); }}
          placeholder="לדוגמה: נשר"
          className="w-full text-lg"
        />
        {nameError && <p role="alert" className="mt-1 text-sm font-bold text-rose-300">{nameError}</p>}
        <label htmlFor="hero-email" className="mb-1 mt-4 block font-bold">מייל לאיפוס סיסמה</label>
        <input
          id="hero-email" type="email" dir="ltr" value={email} maxLength={120}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="w-full text-left"
        />
        <label htmlFor="hero-password" className="mb-1 mt-4 block font-bold">סיסמה (לפחות 6 תווים)</label>
        <input
          id="hero-password" type="password" dir="ltr" value={password} maxLength={80}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••"
          className="w-full text-left"
        />
        <div className="mb-2 mt-5 font-bold">בחר דמות</div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(Object.keys(CLASSES) as ClassId[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-label={`בחר דמות ${CLASSES[id].name}`}
              aria-pressed={classId === id}
              onClick={() => setClassId(id)}
              className={`overflow-hidden rounded-xl border-2 text-center transition-all ${
                classId === id ? "border-[#ffe58a] shadow-[0_0_26px_rgba(212,175,55,0.55)]" : "border-[#4a3566] opacity-80"
              }`}
            >
              <img src={CLASS_IMAGES[id]} alt={CLASSES[id].name} className="aspect-square w-full object-cover object-top" />
              <div className="bg-[#150a2a] px-2 py-2">
                <div className="font-extrabold text-[#ffe58a]">{CLASSES[id].name}</div>
                <div className="text-xs text-[#b8a888]">{CLASSES[id].bonus}</div>
              </div>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          className="btn-gold mt-5 w-full py-3.5 text-lg"
          onClick={() => {
            if (name.trim().length < 2) { setNameError("שם הדמות חייב להכיל לפחות 2 תווים."); return; }
            onRegister(name.trim(), classId, email.trim(), password);
          }}
        >
          צור דמות והיכנס למשחק
        </button>
        <p className="mt-3 text-center text-xs text-[#b8a888]">
          שחקן חדש מוגן מתקיפות עד 3 משימות מוצלחות — אחריהן אפשר לתקוף אותו. פרס מערכת כל 12 שעות.
        </p>
        <div className="mt-4 border-t border-[#4a3566]/70 pt-3 text-center">
          <button type="button" className="font-bold text-sky-300 underline" aria-label="שכחתי סיסמה, קישור לאיפוס סיסמה"
            onClick={() => setShowForgot(!showForgot)}>
            שכחתי סיסמה — קישור לאיפוס סיסמה
          </button>
          {showForgot && (
            <div className="mx-auto mt-2 max-w-sm text-start">
              <label htmlFor="forgot-email" className="mb-1 block text-sm font-bold">המייל הרשום במשחק</label>
              <input id="forgot-email" type="email" dir="ltr" value={forgotEmail} maxLength={120}
                onChange={(e) => setForgotEmail(e.target.value)} placeholder="you@example.com" className="w-full text-left" />
              <button type="button" className="btn-gold mt-2 w-full py-2.5" disabled={busy}
                onClick={() => onForgot(forgotEmail.trim())}>
                בקש מהאדמין קישור לאיפוס סיסמה למייל הרשום
              </button>
              <p className="mt-1 text-xs text-[#b8a888]">הבקשה עוברת לאדמין, ששולח את קישור האיפוס למייל הרשום בלבד. הקישור חד־פעמי ותקף 30 דקות, והסיסמה הקיימת לא נשלחת לאף אחד.</p>
              <label htmlFor="reset-token" className="mb-1 mt-4 block text-sm font-bold">קוד האיפוס מהקישור</label>
              <input id="reset-token" dir="ltr" value={resetToken} maxLength={80}
                onChange={(e) => setResetToken(e.target.value)} placeholder="RESET-CODE" className="w-full text-left" />
              <label htmlFor="new-password" className="mb-1 mt-3 block text-sm font-bold">סיסמה חדשה (לפחות 6 תווים)</label>
              <input id="new-password" type="password" dir="ltr" value={newPassword} maxLength={80}
                onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••" className="w-full text-left" />
              <button type="button" className="btn-gold mt-2 w-full py-2.5" disabled={busy}
                onClick={() => onResetPassword(resetToken.trim(), newPassword)}>
                אפס סיסמה
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function ShabbatLockScreen({ state, me, clan, now, doAct }: {
  state: GameState; me: Player; clan: Clan | null; now: number; doAct: (p: ActPayload) => void;
}) {
  const [confirmReturn, setConfirmReturn] = useState(false);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jerusalem", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(new Date(now));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = get("weekday");
  const mins = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
  const canReturn = weekday === "Sat" && mins >= 19 * 60 + 30;
  // Live countdown to the chosen return time (Saturday 19:30 or 20:00,
  // Israel time), shown in hours and minutes only — no seconds (Raviv).
  const endMins = me.settings.shabbatEnd === "19:30" ? 19 * 60 + 30 : 20 * 60;
  const remainingMins = weekday === "Fri" ? 24 * 60 - mins + endMins : endMins - mins;
  const totalMinutes = Math.max(0, Math.ceil(remainingMins - (Number(get("second")) || 0) / 60));
  const timerHours = Math.floor(totalMinutes / 60);
  const timerMinutes = totalMinutes % 60;
  void state;
  return (
    <main className="mx-auto mt-6 max-w-3xl">
      <div className="panel panel-gold p-5 text-center">
        <Moon className="mx-auto h-12 w-12 text-[#ffe58a]" />
        <h1 className="mt-2 text-2xl font-extrabold text-[#ffe58a]">שבת שלום, {me.name}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#f3e7c8]/90">
          שמירת שבת פעילה. אי אפשר לשחק, לראות דירוג, לתקוף או להיתקף, לעשות משימות או לקרוא הודעות —
          אבל מאנה, אבני אודם, נקודות משימה ופרסי מערכת ממשיכים להצטבר.
        </p>
        <p className="glow-text mt-3 text-lg font-extrabold">
          חזרה למשחק: שבת {me.settings.shabbatEnd} (שעון ישראל){canReturn ? " — אפשר כבר לחזור" : ""}
        </p>
        <div
          className="mx-auto mt-4 w-fit rounded-2xl border border-[#d4af37]/60 bg-black/35 px-7 py-3 shadow-[inset_0_1px_0_rgba(255,229,138,0.25),0_0_24px_rgba(212,175,55,0.18)]"
          role="timer"
          aria-label={`החזרה למשחק בעוד ${timerHours} שעות ו־${timerMinutes} דקות`}
        >
          <div dir="ltr" className="glow-text text-4xl font-extrabold tabular-nums">
            {timerHours}:{String(timerMinutes).padStart(2, "0")}
          </div>
          <div className="mt-1 text-xs font-bold text-[#b8a888]">שעות : דקות עד החזרה למשחק</div>
        </div>
      </div>
      <div className="mt-4">
        <CharacterStage player={me} clan={clan} />
      </div>
      {canReturn && (
        <button type="button" className="btn-gold mt-4 w-full py-3.5 text-lg" onClick={() => setConfirmReturn(true)}>
          אתה מעוניין לחזור לשחק?
        </button>
      )}
      {confirmReturn && (
        <TripleConfirm
          title="חזרה לשחק"
          body="אפשר לחזור לשחק מהשעה 19:30. לחץ ״כן, אני רוצה לשחק״ 3 פעמים כדי לאשר, או ״לא, אני אחכה״ פעם אחת."
          yesLabel="כן, אני רוצה לשחק"
          onCancel={() => setConfirmReturn(false)}
          onYes={() => { setConfirmReturn(false); doAct({ type: "shabbatReturn" }); }}
        />
      )}
    </main>
  );
}

// Item details, shared by the base (own item, with actions) and the
// player card (any player's equipped item, read-only — Raviv, 2026-12-25:
// clicking an item on a player card opens its details like in the base).
// `owner` is whose item it is (set counts / equipped state); `me` is the
// viewer. Another player's defense cards never reach the client (stripped
// in sanitizeForClient), so the private קסמי הגנה totals stay private.
function ItemDetailModal({ item, me, owner = me, readOnly = false, doAct, onClose }: {
  item: Item; me: Player; owner?: Player; readOnly?: boolean;
  doAct: (p: ActPayload) => void; onClose: () => void;
}) {
  const equipped = owner.equipment[item.slot] === item.id;
  const [attachId, setAttachId] = useState("");
  const [transferTargets, setTransferTargets] = useState<Record<string, string>>({});
  const attachedCards = item.enchants.filter((e) => e.kind === "card");
  const slotCounter = enchantSlotCounter(item);
  const transferOptions = me.inventory.filter((i) => {
    if (i.id === item.id) return false;
    const c = enchantSlotCounter(i);
    return c.used < c.total;
  });
  const sv = sellValue(item, me);
  const fullRefundsUsed = merchantFullRefundsUsed(me, Date.now());
  return (
    <Modal title={item.name} onClose={onClose}>
      <div className="item-frame relative mx-auto aspect-square w-44 overflow-hidden rounded-xl border-2 border-[#d4af37]/80 p-2">
        <ItemVisual item={item} size="lg" />
        <SourceRibbon source={item.source} />
      </div>
      <div className="mt-3 text-center text-sm">
        <div className="font-bold">{SLOT_NAMES[item.slot]}{item.weaponType ? ` · ${item.weaponType}` : ""} · רמת חפץ {item.level} · דרגה {item.tier}</div>
        {item.setId && (() => {
          const set = SETS[item.setId];
          const count = equippedSetCounts(owner)[item.setId];
          const pct = setBonusPct(count, item.setId);
          const half = Math.ceil(set.pieces / 2);
          return (
            <div className="mt-1 font-bold text-sky-200">
              <img src={ELEMENT_IMAGES[set.element]} alt="" className="ml-1 inline-block h-5 w-5 align-[-4px]" />
              {set.name} · מצוידים {count}/{set.pieces} מהסט
              {pct > 0 ? ` · בונוס פעיל +${pct}% לפרמטרי החפצים` : ` · ${half} חפצים מהסט = +5% לפרמטרים`}
              {count >= set.pieces ? ` · +${SET_ELEMENTAL_BONUS_8} נזק ${ELEMENT_NAMES[set.element]}` : ` · סט מלא (${set.pieces}) = +10% ועוד נזק אלמנט`}
            </div>
          );
        })()}
        <div className="text-[#b8a888]">מקור: {item.source === "merchant" ? "סוחר (אדום)" : item.source === "quest" ? "משימה (כחול)" : item.source === "gift" ? "מתנת מערכת (ירוק)" : item.source === "auction" ? "מכירה פומבית (זהב)" : "חפץ מיוחד (כחול חזק פועם)"}</div>
      </div>
      <ul className="mt-3 space-y-1 text-center">
        <StatLines item={item} center />
      </ul>
      {owner.id === me.id && (
        <p className="mt-2 text-center text-xs text-[#b8a888]">
          מקומות לכשפים: {slotCounter.used}/{slotCounter.total}
          {slotCounter.total === 0 ? " (אי אפשר להצמיד כשפים לחפץ הזה)" : ""}
        </p>
      )}
      {!readOnly && me.looseEnchants.length > 0 && slotCounter.used < slotCounter.total && (
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="attach-enchant">בחר כישוף להצמדה</label>
          <select id="attach-enchant" value={attachId} onChange={(e) => setAttachId(e.target.value)} className="min-w-0 flex-1">
            <option value="">בחר כישוף מהתיק…</option>
            {me.looseEnchants.map((e) => <option key={e.id} value={e.id}>{enchantLabel(e)}</option>)}
          </select>
          <button
            type="button" className="btn-gold px-3"
            disabled={!attachId}
            onClick={() => { doAct({ type: "attachEnchant", itemId: item.id, enchantId: attachId }); onClose(); }}
          >
            הצמד
          </button>
        </div>
      )}
      {!readOnly && attachedCards.length > 0 && (
        <div className="mt-3 space-y-2">
          {attachedCards.map((card) => {
            const transfers = card.transfers ?? 0;
            const locked = transfers >= 2;
            return (
              <div key={card.id} className="rounded-lg bg-black/30 px-3 py-2 text-sm">
                <div className="flex items-center gap-1.5 font-bold">
                  <ElementIcon el={card.key as ElementId} className="h-6 w-6" />
                  {enchantLabel(card)}
                  <span className="text-xs font-normal text-[#b8a888]">
                    {locked
                      ? "· 🔒 נעול על החפץ (הועבר פעמיים) — במכירת החפץ תקבל 8 אבני אודם על הקלף"
                      : `· הועבר ${transfers}/2 — אפשר להעביר לחפץ אחר${transfers === 1 ? " עוד פעם אחת, ואז הוא יינעל" : ""}`}
                  </span>
                </div>
                {!locked && (
                  <div className="mt-2 flex gap-2">
                    <label className="sr-only" htmlFor={`transfer-${card.id}`}>חפץ יעד להעברת הקלף</label>
                    <select
                      id={`transfer-${card.id}`}
                      value={transferTargets[card.id] ?? ""}
                      onChange={(e) => setTransferTargets((t) => ({ ...t, [card.id]: e.target.value }))}
                      className="min-w-0 flex-1"
                    >
                      <option value="">בחר חפץ יעד…</option>
                      {transferOptions.map((i) => (
                        <option key={i.id} value={i.id}>{i.name} ({SLOT_NAMES[i.slot]})</option>
                      ))}
                    </select>
                    <button
                      type="button" className="btn-gold shrink-0 px-3"
                      disabled={!transferTargets[card.id]}
                      onClick={() => {
                        doAct({ type: "transferCard", itemId: item.id, enchantId: card.id, targetId: transferTargets[card.id] });
                        onClose();
                      }}
                    >
                      העבר קלף
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!readOnly && (
      <div className="mt-4 flex flex-col gap-2">
        {equipped ? (
          <button type="button" className="btn-gold item-detail-action-btn" onClick={() => { doAct({ type: "unequip", slot: item.slot }); onClose(); }}>
            <span className="whitespace-nowrap">הורד מהדמות</span>
          </button>
        ) : (
          <button type="button" className="btn-gold item-detail-action-btn" onClick={() => { doAct({ type: "equip", itemId: item.id }); onClose(); }}>
            <span className="whitespace-nowrap">לבש על הדמות</span>
          </button>
        )}
        <button type="button" className="btn-danger item-detail-action-btn"
          aria-label={`מכור את ${item.name} תמורת ${fmt(sv.gold)} זהב${sv.rubies ? ` ו־${sv.rubies} אבני אודם` : ""}`}
          onClick={() => { doAct({ type: "sellItem", itemId: item.id }); onClose(); }}>
          <span className="whitespace-nowrap">מכור · {fmt(sv.gold)} זהב</span>
          {sv.rubies > 0 && <span className="whitespace-nowrap">+ <RubyPrice amount={sv.rubies} className="h-4 w-4" /></span>}
        </button>
      </div>
      )}
      {!readOnly && sv.merchantRefund === "full" && (
        <p className="mt-2 text-center text-xs font-bold text-emerald-300">
          החזר מלא (100%): תקבל {fmt(sv.gold)} זהב{sv.rubies ? ` ו־${sv.rubies} אבני אודם` : ""}. ביטלת {fullRefundsUsed}/{MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא בשעה האחרונה.
        </p>
      )}
      {!readOnly && sv.merchantRefund === "partial" && (
        <p className="mt-2 text-center text-xs font-bold text-amber-300">
          כבר ביטלת {MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא בשעה האחרונה, לכן על הפריט הזה תקבל רק {MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־{MERCHANT_PARTIAL_RUBY_PCT}% מאבני האודם ששילמת: {fmt(sv.gold)} זהב{sv.rubies ? ` ו־${sv.rubies} אבני אודם` : ""}.
        </p>
      )}
      {!readOnly && <p className="mt-2 text-center text-[11px] text-[#b8a888]">לחיצה כפולה על חפץ מלבישה/מורידה אותו. ביטול קנייה אצל הסוחר תוך שעה: רק {MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא (100%), והפריט השלישי ואחריו מחזירים {MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־{MERCHANT_PARTIAL_RUBY_PCT}% מאבני האודם. אחרי שעה מכירה מהתיק מחזירה 50% שווי. חפץ מכירה פומבית: 50% זהב ורק 20% מהאודם, או 100% משניהם אם לא עברה שעה מסוף המכירה. קלף הגנה על החפץ מוסיף 8 אבני אודם במכירה, כישוף מוסיף 4. אפשר לבטל מכירה תוך 24 שעות.</p>}
    </Modal>
  );
}

function BasePage({ state, me, clan, now, doAct, goTab }: {
  state: GameState; me: Player; clan: Clan | null; now: number;
  doAct: (p: ActPayload) => void; goTab: (t: Tab) => void;
}) {
  const [detail, setDetail] = useState<Item | null>(null);
  const [showBag, setShowBag] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [adminCategory, setAdminCategory] = useState("פנייה כללית");
  const [adminText, setAdminText] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmPotion, setConfirmPotion] = useState<string | null>(null);
  const eff = effectiveStats(me, clan?.helpPercent ?? 0);
  // קסמי הגנה (Raviv, 2026-12-25): active defense cards per element, on
  // equipped items only — the same cards eff.cardDefense totals. Private:
  // shown only here in my own base, never on a player card, and other
  // players' cards are stripped server-side before reaching any client.
  const equippedCardCounts: Record<ElementId, number> = { fire: 0, ice: 0, poison: 0, lightning: 0 };
  for (const slot of SLOTS) {
    const item = me.inventory.find((i) => i.id === me.equipment[slot]);
    for (const e of item?.enchants ?? []) {
      if (e.kind === "card") equippedCardCounts[e.key as ElementId] += 1;
    }
  }
  const stats: StatId[] = ["attack", "defense", "fitness", "luck", "speed", "attackMastery", "defenseMastery"];
  // "בטל שדרוג" beside a parameter upgraded in the last 5 minutes: cancels
  // that upgrade and refunds the full gold. The countdown ticks with `now`
  // (server-adjusted, updated every second) and the button disappears when
  // the window closes; the server enforces the same 5 minutes.
  const undoUpgradeButton = (key: UpgradeableStat, label: string) => {
    const stack = me.statUpgradeUndo?.[key] ?? [];
    const last = stack[stack.length - 1];
    if (!last) return null;
    const remain = last.at + STAT_UPGRADE_UNDO_MS - now;
    if (remain <= 0) return null;
    return (
      <button
        type="button" className="btn-danger stat-upgrade-btn stat-undo-btn"
        aria-label={`בטל שדרוג ${label}, החזר ${fmt(last.cost)} זהב, נותרו ${countdown(remain)} דקות`}
        onClick={() => doAct({ type: "undoStatUpgrade", stat: key })}
      >
        בטל שדרוג · <span dir="ltr" className="tabular-nums">{countdown(remain)}</span>
      </button>
    );
  };
  const bagItems = me.inventory.filter((i) => me.equipment[i.slot] !== i.id);
  const medal = [...MEDAL_THRESHOLDS].reverse().find((t) => me.wins >= t);
  const nextMedal = MEDAL_THRESHOLDS.find((t) => me.wins < t);

  return (
    <div className="space-y-4">
      <CharacterStage
        player={me} clan={clan} interactive
        onTapItem={(item) => { if (item) setDetail(item); }}
        onDoubleTapItem={(item, slot) => { if (item) doAct({ type: "unequip", slot }); }}
      />
      <p className="text-center text-xs text-[#b8a888]">לחיצה אחת על חפץ מציגה פרטים</p>

      <div className="panel panel-gold px-2 py-3 text-center">
        <span className="glow-text flex flex-col items-center justify-center font-extrabold leading-snug text-[clamp(11.5px,3.85vw,17px)]">
          <span className="whitespace-nowrap">שחקנים פעילים (החל מ־12 משימות ביום)</span>
          <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
            <span>מקבלים באותו יום בונוס 5 אבני אודם</span>
            <RubyIcon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
            <span>לשעה</span>
          </span>
        </span>
        <div className="mt-1 text-xs text-[#b8a888]">
          משימות היום:{" "}
          <span className={me.questsToday >= 12 ? "font-extrabold text-emerald-400 [text-shadow:0_0_8px_rgba(52,211,153,0.8)]" : undefined}>
            {me.questsToday}/12
          </span>
          {me.questsToday >= 12 && <span className="font-extrabold text-emerald-400"> · הבונוס פעיל!</span>}
        </div>
      </div>

      <section className="panel p-4" aria-label="פרמטרים לשדרוג">
        <h2 className="mb-1 text-lg font-extrabold text-[#ffe58a]">פרמטרים · כוח כללי {fmt(eff.totalPower)}</h2>
        <p className="mb-3 text-xs text-[#b8a888]">כוח כללי = התקפה + הגנה + כישוף אלמנטים מהחפצים ÷ 2. עלות שדרוג עולה ×1.15 בכל שדרוג. שדרגת בטעות? כפתור "בטל שדרוג" ליד הפרמטר מבטל את השדרוג האחרון שלו תוך 5 דקות ומחזיר את כל הזהב. כושר מחזק הגנה: כל 2 כושר מורידים 1 מנזק הבסיס של היריב כשהוא תוקף, עד תקרה של 30% מהנזק הבסיסי, בלי לגעת בנזק כשפים. מהירות מגיעה רק מחפצים, עד 50: כל 10 מהירות = מכה נוספת, מקסימום עוד 5 מכות (10 מכות בקרב כששני הצדדים ב־50 מהירות).</p>
        {(() => {
          const tier = luckTierOf(me);
          const pct = luckTierAuctionPct(tier);
          const toNext = luckUpgradesToNextTier(me);
          return (
            <div className="mb-3 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm">
              <span className="font-extrabold text-emerald-300">🍀 מדרגת מזל {tier}/3</span>
              <span className="text-[#f3e7c8]/90">
                {" "}· מזל משודרג {fmt(me.upgradeCounts.luck)} (פי {(me.upgradeCounts.luck / me.level).toFixed(1)} מהרמה; רק שדרוגים נספרים, לא מזל מחפצים)
                {tier > 0
                  ? <> · <b className="text-emerald-200">+{pct}% לפרמטרים במכירה פומבית</b> · <b className="text-emerald-200">+{pct}% סיכוי לאבן אודם נוספת במשימה</b></>
                  : <> · מזל משודרג פי 2 מהרמה נותן +5%, פי 3 נותן +10%, פי 4 נותן +15% מקסימום</>}
                {toNext > 0
                  ? <> · עוד {fmt(toNext)} שדרוגי מזל למדרגה {tier + 1} (+{luckTierAuctionPct(tier + 1)}%)</>
                  : <> · המדרגה הגבוהה ביותר! שים לב: עליית רמה מעלה את הרף</>}
                {me.level < 8 && <> · בונוס המכירה הפומבית רלוונטי מרמה 8</>}
              </span>
            </div>
          );
        })()}
        <div aria-label="אזור שדרוג פרמטרים">
        <div className="mb-3 rounded-lg border border-sky-400/40 bg-sky-500/10 px-3 py-2 text-sm" aria-label="בונוס סט">
          <span className="font-extrabold text-sky-200">בונוס סט</span>
          <span className="text-[#f3e7c8]/90"> · חצי סט מצויד = +5% לפרמטרי החפצים · סט מלא = +10% ועוד +{SET_ELEMENTAL_BONUS_8} נזק אלמנט של הסט. חפצי סט מופיעים אצל הסוחר בהדרגה עם הרמות.</span>
          <div className="mt-2.5 grid gap-2">
            {SET_IDS.map((setId) => {
              const count = eff.setCounts[setId];
              const pct = setBonusPct(count, setId);
              return (
                <div key={setId} className={`set-bar ${pct > 0 ? "set-bar-active" : ""}`}>
                  <img src={SET_MOTIF_IMAGES[setId]} alt="" aria-hidden className="set-bar-motif" draggable={false} />
                  <span className="set-bar-dot" aria-hidden />
                  <span className="set-bar-text">
                    <img src={ELEMENT_IMAGES[SETS[setId].element]} alt="" aria-hidden className="h-5 w-5 shrink-0 object-contain" draggable={false} />
                    <span>{SETS[setId].name}: <b className="tabular-nums">{count}/{SETS[setId].pieces}</b>{pct > 0 ? <b className="set-bar-pct"> · +{pct}%</b> : ""}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="grid gap-2.5">
          {stats.map((stat) => {
            let cost = statUpgradeCost(me.upgradeCounts[stat]);
            if (me.classId === "elf") cost = Math.round(cost * 0.9);
            const bonus = eff.itemBonus[stat];
            const total = stat === "attack" ? eff.attack : stat === "defense" ? eff.defense
              : stat === "fitness" ? eff.fitness : stat === "luck" ? eff.luck : stat === "speed" ? eff.speed
              : stat === "attackMastery" ? eff.attackMastery : eff.defenseMastery;
            return (
              <div key={stat} className="stat-row px-3 py-2.5">
                <div className="mb-2 flex items-baseline justify-between gap-2 whitespace-nowrap">
                  <span className="text-[clamp(15px,4.4vw,18px)] font-extrabold leading-tight text-white">{STAT_NAMES[stat]}</span>
                  <span className="text-[clamp(12px,3.6vw,15px)] leading-tight">
                    <span className="font-extrabold text-white">{fmt(total)}</span>
                    <span className="text-[#b8a888]"> (בסיס {fmt(me.baseStats[stat])}</span>
                    {bonus > 0 && <span className="font-bold text-emerald-400"> +{fmt(bonus)}</span>}
                    {bonus < 0 && <span className="font-bold text-red-400"> {fmt(bonus)}</span>}
                    <span className="text-[#b8a888]">)</span>
                  </span>
                </div>
                {stat === "speed" ? (
                  <span className="plaque-red stat-upgrade-btn stat-speed-plaque">רק מחפצים · {fmt(eff.speed)}/50</span>
                ) : (
                  <div className="stat-upgrade-row">
                    <button
                      type="button" className="btn-gold stat-upgrade-btn"
                      aria-label={`שדרג ${STAT_NAMES[stat]} תמורת ${fmt(cost)} זהב`}
                      disabled={me.gold < cost}
                      onClick={() => doAct({ type: "upgradeStat", stat })}
                    >
                      שדרג · {fmt(cost)} זהב
                    </button>
                    {undoUpgradeButton(stat, STAT_NAMES[stat])}
                  </div>
                )}
              </div>
            );
          })}
          <div className="stat-row px-3 py-2.5">
            <div className="mb-2 flex items-baseline justify-between gap-2 whitespace-nowrap">
              <span className="text-[clamp(15px,4.4vw,18px)] font-extrabold leading-tight text-white">מקסימום חיים</span>
              <span className="text-[clamp(12px,3.6vw,15px)] leading-tight"><span className="font-extrabold text-white">{fmt(me.maxHp)}</span> <span className="text-[#b8a888]">(+10 בכל שדרוג, גם מיד)</span></span>
            </div>
            <div className="stat-upgrade-row">
              <button
                type="button" className="btn-gold stat-upgrade-btn"
                aria-label="שדרג מקסימום חיים"
                disabled={me.gold < Math.round(hpUpgradeCost(me.hpUpgrades) * (me.classId === "elf" ? 0.9 : 1))}
                onClick={() => doAct({ type: "upgradeHp" })}
              >
                שדרג · {fmt(Math.round(hpUpgradeCost(me.hpUpgrades) * (me.classId === "elf" ? 0.9 : 1)))} זהב
              </button>
              {undoUpgradeButton("maxHp", "מקסימום חיים")}
            </div>
          </div>
        </div>
        <div className="mx-auto mt-5 grid max-w-[640px] grid-cols-1 gap-5">
          {(Object.keys(ELEMENT_NAMES) as ElementId[]).map((el) => (
            <div key={el} className={`element-plaque el-${el}`}>
              <span className="element-diamond element-diamond-top" aria-hidden><i /></span>
              <div className="element-plaque-inner">
                <div className="element-plaque-glass">
                  <img src={ELEMENT_PLAQUE_ICONS[el]} alt="" aria-hidden className="element-plaque-icon" draggable={false} />
                  <span className="element-plaque-text">{ELEMENT_NAMES[el]}: <b className="tabular-nums">{fmt(eff.elemental[el])}</b></span>
                </div>
              </div>
              <span className="element-diamond element-diamond-bottom" aria-hidden><i /></span>
            </div>
          ))}
        </div>
        {/* קסמי הגנה — private defense menu under the elemental spell
            plaques, deliberately not the same design: shield-shaped
            element plaques with the defense-card art, showing the real
            active elemental defense % from cards on equipped items.
            Only I see this; it is never on a player card. */}
        <div className="mx-auto mt-8 max-w-[640px]" aria-label="קסמי הגנה">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center">
            <h3 className="flex items-center gap-2 text-xl font-extrabold text-[#ffe58a]">
              <Shield className="h-6 w-6 text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]" aria-hidden />
              קסמי הגנה
            </h3>
            <span className="chip inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold">
              <Lock className="h-3.5 w-3.5" aria-hidden /> פרטי · רק אתה רואה
            </span>
          </div>
          <p className="mt-1 text-center text-xs text-[#b8a888]">
            ההגנה הפעילה מקלפי ההגנה שעל החפצים המצוידים — מפחיתה את נזק הכשפים מהאלמנט בקרב, עד 75%.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {(Object.keys(ELEMENT_NAMES) as ElementId[]).map((el) => {
              const pct = eff.cardDefense[el];
              const cards = equippedCardCounts[el];
              return (
                <div key={el} className={`defense-plaque min-w-0 el-${el} ${pct > 0 ? "defense-plaque-active" : "defense-plaque-empty"}`}
                  role="img" aria-label={`הגנה מ${ELEMENT_NAMES[el]}: ${pct} אחוז, ${cards} קלפים על הדמות`}>
                  <div className="defense-plaque-inner">
                    {/* Full-width title row so the whole label always fits
                        inside the plaque, never cut at the side (Raviv). */}
                    <div className="defense-plaque-label">
                      <span>הגנה מ{ELEMENT_NAMES[el]}</span>
                    </div>
                    <div className="defense-plaque-row">
                      <div className="defense-plaque-card">
                        <img src={CARD_IMAGES[el]} alt="" aria-hidden className="defense-plaque-card-img" draggable={false} />
                        {/* The circle badge carries the element's own spell
                            logo (flame / snowflake / skull / lightning). */}
                        <span className="defense-plaque-shield" aria-hidden>
                          <img src={ELEMENT_IMAGES[el]} alt="" aria-hidden className="defense-plaque-badge-icon" draggable={false} />
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="defense-plaque-pct tabular-nums" dir="ltr">{pct}%</div>
                        <div className="defense-plaque-sub">
                          {cards > 0 ? `${cards} ${cards === 1 ? "קלף" : "קלפים"} על הדמות` : "אין קלף פעיל"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="chip px-2.5 py-1">מכות בקרב: <b>{5 + Math.floor(eff.speed / 10)}</b> (מהירות {fmt(eff.speed)}/50, רק מחפצים)</span>
        </div>
        </div>
      </section>

      <section className="panel p-4" aria-label="תיק">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#ffe58a]"><Backpack className="h-5 w-5" /> התיק ({me.inventory.length} חפצים)</h2>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setShowBag(!showBag)}>{showBag ? "הסתר" : "הצג"}</button>
        </div>
        {showBag && (
          <>
            {bagItems.length === 0 && <p className="mt-2 text-sm text-[#b8a888]">התיק ריק מחפצים לא לבושים. קנה אצל הסוחר או צא למשימה.</p>}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {bagItems.map((item) => (
                <button
                  key={item.id} type="button"
                  aria-label={`חפץ בתיק: ${item.name}`}
                  onClick={() => setDetail(item)}
                  onDoubleClick={() => doAct({ type: "equip", itemId: item.id })}
                  className="item-frame relative aspect-square overflow-hidden rounded-lg border-2 border-[#d4af37]/70 p-1 active:scale-[0.97]"
                  style={{ minHeight: 0 }}
                >
                  <ItemVisual item={item} size="sm" />
                  <SourceRibbon source={item.source} />
                </button>
              ))}
            </div>
            {me.looseEnchants.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-sm font-bold">כשפים בתיק (לחץ על חפץ כדי להצמיד):</div>
                <div className="flex flex-wrap gap-1.5">
                  {me.looseEnchants.map((e) => <span key={e.id} className="chip px-2 py-1 text-xs font-bold text-violet-200">✦ {enchantLabel(e)}</span>)}
                </div>
              </div>
            )}
            <div className="mt-3">
              <div className="mb-1.5 text-base font-bold">שיקויי חיים:</div>
              <div className="potion-timer" role="status" aria-label={now < me.potionCooldownUntil ? `שיקוי הבא בעוד ${countdown(me.potionCooldownUntil - now)}` : "אפשר להשתמש בשיקוי עכשיו"}>
                <Hourglass className="potion-timer-icon" aria-hidden />
                {now < me.potionCooldownUntil ? (
                  <span>שיקוי הבא בעוד <span dir="ltr" className="tabular-nums">{String(Math.floor((me.potionCooldownUntil - now) / 60000)).padStart(2, "0")}:{String(Math.floor(((me.potionCooldownUntil - now) % 60000) / 1000)).padStart(2, "0")}</span></span>
                ) : (
                  <span>אפשר להשתמש בשיקוי עכשיו</span>
                )}
                <span className="text-[11px] font-bold text-[#b8a888]">({me.premiumUntil > now ? "פרימיום: כל 10 דקות" : "כל 30 דקות"})</span>
              </div>
              <div className="mt-2.5 grid gap-2.5">
                {POTIONS.map((p) => (
                  <button
                    key={p.id} type="button" className="potion-row"
                    aria-label={`השתמש בשיקוי חיים ${p.hp}`}
                    disabled={(me.potions[p.id] ?? 0) <= 0 || now < me.potionCooldownUntil}
                    onClick={() => setConfirmPotion(p.id)}
                  >
                    <img src={POTION_IMAGES[p.id]} alt="" aria-hidden className="h-11 w-11 shrink-0 object-contain drop-shadow-[0_3px_8px_rgba(225,29,72,0.55)]" draggable={false} />
                    <span>השתמש בשיקוי חיים +{fmt(p.hp)} × {me.potions[p.id] ?? 0}</span>
                  </button>
                ))}
              </div>
            </div>
            {me.sales.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-sm font-bold">מכירות אחרונות (ביטול תוך 24 שעות):</div>
                {me.sales.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-sm">
                    <span>{s.item.name} · נמכר ב־{fmt(s.gold)} זהב{s.rubies ? ` + ${s.rubies} אודם` : ""}</span>
                    <button type="button" className="btn-ghost px-2 py-1 text-xs" disabled={now - s.at > DAY} onClick={() => doAct({ type: "undoSale", itemId: s.id })}>בטל מכירה</button>
                  </div>
                ))}
              </div>
            )}
            {me.purchases.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-sm font-bold">רכישות אחרונות (ביטול תוך שעה מהקנייה):</div>
                <p className="mb-1.5 text-xs text-[#b8a888]">
                  אצל הסוחר אפשר לבטל רק {MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא (100%) בשעה האחרונה
                  (ביטלת {merchantFullRefundsUsed(me, now)}/{MERCHANT_FULL_REFUND_LIMIT}).
                  הפריט השלישי ואחריו מחזירים {MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־{MERCHANT_PARTIAL_RUBY_PCT}% מאבני האודם.
                </p>
                {me.purchases.slice(0, 5).map((p) => {
                  const expired = now - p.at > HOUR;
                  const quote = p.kind === "item" && !expired
                    ? merchantRefundQuote(me, p.gold, p.rubies, now)
                    : { gold: p.gold, rubies: p.rubies, full: true };
                  const refundText = `${fmt(quote.gold)} זהב${quote.rubies ? ` + ${quote.rubies} אבני אודם` : ""}`;
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-sm">
                      <span className="min-w-0">
                        {p.kind === "potion" ? `שיקוי ${POTIONS.find((x) => x.id === p.label)?.hp ?? ""} חיים` : p.label}
                        {" · "}שולם {p.gold ? `${fmt(p.gold)} זהב` : ""}{p.gold && p.rubies ? " + " : ""}{p.rubies ? `${p.rubies} אודם` : ""}
                        <span className={`block text-xs font-bold ${expired ? "text-[#b8a888]" : quote.full ? "text-emerald-300" : "text-amber-300"}`}>
                          {expired
                            ? "עברה שעה מהקנייה — אי אפשר לבטל"
                            : quote.full
                              ? `בביטול תקבל החזר מלא: ${refundText}`
                              : `בביטול תקבל רק ${MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־${MERCHANT_PARTIAL_RUBY_PCT}% מהאודם: ${refundText}`}
                        </span>
                      </span>
                      <button type="button" className="btn-ghost shrink-0 px-2 py-1 text-xs" disabled={expired}
                        aria-label={`בטל רכישה של ${p.label}, החזר ${refundText}`}
                        onClick={() => doAct({ type: "cancelPurchase", itemId: p.id })}>בטל רכישה</button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      <section className="panel p-4" aria-label="כרטיס שחקן ומדליות">
        <h2 className="mb-3 text-lg font-extrabold text-[#ffe58a]">כרטיס השחקן שלי</h2>
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-lg bg-black/30 p-3 text-center"><div className="text-[#b8a888]">זהב ניצחון</div><OrnateGoldNumber value={me.goldEarned} tone="gold" scale={0.34} /></div>
          <div className="rounded-lg bg-black/30 p-3 text-center"><div className="font-bold text-rose-400">זהב הפסד</div><OrnateGoldNumber value={me.goldLost} tone="red" scale={0.34} /></div>
          <div className="rounded-lg bg-black/30 p-3 text-center"><div className="text-[#b8a888]">ניצחונות / הפסדים</div><div className="text-lg font-extrabold"><span className="num3d num3d-green">{fmt(me.wins)}</span> / <span className="num3d num3d-pink">{fmt(me.losses)}</span></div></div>
          <div className="rounded-lg bg-black/30 p-3 text-center"><div className="text-[#b8a888]">מסדר</div><div className="text-lg font-extrabold">{clan ? clan.name : "—"}</div><div className="text-xs text-[#b8a888]">{me.clanRole === "leader" ? "מנהיג" : me.clanRole === "deputy" ? "סגן" : me.clanRole === "member" ? "חבר" : ""}</div></div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          {medal ? <img src={MEDAL_IMAGES[medal]} alt={`מדליית ${fmt(medal)} ניצחונות`} className="h-20 w-20 shrink-0 object-contain" /> : <Trophy className="h-10 w-10 text-[#b8a888]" />}
          <div className="text-sm">
            <div className="font-bold">מדליות ניצחונות מול שחקנים (תקיפה + הגנה)</div>
            <div className="text-[#b8a888]">
              {medal ? `יש לך מדליית ${fmt(medal)} ניצחונות. ` : "עדיין אין מדליה. "}
              {nextMedal ? `המדליה הבאה ב־${fmt(nextMedal)} ניצחונות (עוד ${fmt(nextMedal - me.wins)}).` : "הגעת למדליה הגבוהה ביותר!"}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => goTab("spells")}>קסמים פעילים</button>
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setShowRules(!showRules)}>{showRules ? "הסתר כללי משחק" : "כללי המשחק"}</button>
        </div>
        {showRules && <RulesText />}
      </section>

      <section className="panel p-4" aria-label="הגדרות וצור קשר">
        <h2 className="mb-3 text-lg font-extrabold text-[#ffe58a]">הגדרות</h2>
        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-3 rounded-lg bg-black/30 px-3 py-2.5">
            <span><b>שמירת שבת</b><span className="block text-xs text-[#b8a888]">שישי 14:00 עד שבת {me.settings.shabbatEnd} שעון ישראל. הכל מצטבר, אי אפשר לתקוף או להיתקף. ביטול לפני שישי 14:00.</span></span>
            <input
              type="checkbox" aria-label="שמירת שבת" className="h-6 w-6 shrink-0 accent-[#d4af37]"
              checked={me.settings.shabbat}
              onChange={(e) => doAct({ type: "setShabbat", flag: e.target.checked, value: me.settings.shabbatEnd })}
            />
          </label>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-black/30 px-3 py-2.5">
            <span><b>סיום שמירת שבת</b></span>
            <div className="flex gap-1.5">
              {(["19:30", "20:00"] as const).map((t) => (
                <button key={t} type="button" aria-label={`סיום שבת ${t}`}
                  className={`chip px-3 py-1.5 font-bold ${me.settings.shabbatEnd === t ? "chip-active" : ""}`}
                  onClick={() => doAct({ type: "setShabbat", flag: me.settings.shabbat, value: t })}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-black/30 px-3 py-2.5">
            <span><b>מחיקת הודעות מערכת</b></span>
            <div className="flex gap-1.5">
              {([2, 30] as const).map((d) => (
                <button key={d} type="button" aria-label={`מחיקת הודעות אחרי ${d} ימים`}
                  className={`chip px-3 py-1.5 font-bold ${me.settings.messageRetentionDays === d ? "chip-active" : ""}`}
                  onClick={() => doAct({ type: "setSettings", value: String(d) })}>
                  {d === 2 ? "יומיים" : "חודש"}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg bg-black/30 px-3 py-2.5">
            <span><b>אין לי בעיה שיצרו איתי קשר מחוץ למשחק</b></span>
            <input
              type="checkbox" aria-label="קשר מחוץ למשחק" className="h-6 w-6 shrink-0 accent-[#d4af37]"
              checked={me.settings.outsideContact}
              onChange={(e) => doAct({ type: "setSettings", flag: e.target.checked })}
            />
          </label>
        </div>

        <h3 className="mb-1 mt-5 font-extrabold text-[#ffe58a]">צור קשר עם האדמין</h3>
        <p className="mb-2 text-xs text-[#b8a888]">כל פנייה נכנסת ישירות לפאנל הניהול.</p>
        <div className="flex flex-wrap gap-1.5">
          {["פנייה כללית", "תלונה / דיווח", "הצעה לשיפור", "ביטול הפעלת פרימיום"].map((c) => (
            <button key={c} type="button" aria-label={`קטגוריית פנייה ${c}`}
              className={`chip px-3 py-1.5 text-sm font-bold ${adminCategory === c ? "chip-active" : ""}`}
              onClick={() => setAdminCategory(c)}>
              {c}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="admin-text">תוכן הפנייה לאדמין</label>
        <textarea id="admin-text" value={adminText} onChange={(e) => setAdminText(e.target.value)} rows={3} maxLength={600}
          placeholder="כתוב את הפנייה…" className="mt-2 w-full" />
        <button type="button" className="btn-gold mt-2 px-4 py-2.5"
          onClick={() => { doAct({ type: "adminContact", category: adminCategory, text: adminText }); setAdminText(""); }}>
          שלח לאדמין
        </button>
        {state.adminTickets.length > 0 && (
          <p className="mt-2 text-xs text-[#b8a888]">פניות שנשלחו: {state.adminTickets.length} · אחרונה: {state.adminTickets[0]?.category} ({formatTime(state.adminTickets[0]?.at ?? now)})</p>
        )}

        <div className="mt-6 border-t border-rose-500/30 pt-3">
          <button type="button" className="btn-danger px-4 py-2.5 text-sm" onClick={() => setConfirmReset(true)}>
            איפוס משחק והתחלה מחדש
          </button>
        </div>
      </section>

      {confirmReset && (
        <TripleConfirm
          title="איפוס משחק"
          body="הדמות, הבוטים והמסדרים יאופסו ותתחיל מהתחלה (היכל התהילה נשמר). לחץ ״כן, אני בטוח״ 3 פעמים."
          yesLabel="כן, אני בטוח"
          onCancel={() => setConfirmReset(false)}
          onYes={() => { setConfirmReset(false); doAct({ type: "reset" }); }}
        />
      )}
      {confirmPotion && (
        <TripleConfirm
          title="השתמש בשיקוי חיים"
          body={`להשתמש בשיקוי חיים +${POTIONS.find((x) => x.id === confirmPotion)?.hp ?? ""} מהתיק? לחץ ״כן״ פעמיים כדי לאשר, או ״לא״ פעם אחת.`}
          yesLabel="כן"
          times={2}
          onCancel={() => setConfirmPotion(null)}
          onYes={() => { doAct({ type: "usePotion", potionId: confirmPotion }); setConfirmPotion(null); }}
        />
      )}
      {detail && <ItemDetailModal item={detail} me={me} doAct={doAct} onClose={() => setDetail(null)} />}
    </div>
  );
}

function RulesText() {
  const rules = [
    "אין להשתמש בשפה גסה, גזענית, פוגענית או פוליטית — לא בשמות דמויות ולא בשמות מסדרים.",
    "צ׳אט ציבורי אינו קיים. כל ההודעות הן הודעות פרטיות בלבד.",
    "אסור להטריד שחקנים אחרים, לאורך זמן ולא בהודעות חוזרות.",
    "אין לנצל תקלות או באגים. דיווח על תקלה מזכה — שימוש בה גורר חסימה.",
    "אין להעביר חשבונות, פריטים או אבני אודם בין שחקנים מחוץ למערכת המשחק.",
    "שם מסדר יכול להיות בעברית או באנגלית, ללא מילים אסורות.",
    "כל החלטה של ההנהלה בנושא שמות, מסדרים ותלונות היא קבועה כל עוד לא הייתה פנייה נוספת.",
    "שימוש לרעה במערכת הדיווח יגרור שלילת אפשרות הפנייה לאדמין.",
  ];
  return (
    <div className="mt-3 rounded-lg bg-black/30 p-3 text-sm leading-relaxed">
      <p className="mb-2 font-bold">הכניסה למשחק מהווה הסכמה לכללים שלהלן.</p>
      <ol className="list-decimal space-y-1.5 ps-5">
        {rules.map((r, i) => <li key={i}>{r}</li>)}
      </ol>
    </div>
  );
}

function AuctionLotCard({ lot, me, doAct }: {
  lot: GameState["auction"]["lots"][number]; me: Player; doAct: (p: ActPayload) => void;
}) {
  const [gold, setGold] = useState("");
  const [rubies, setRubies] = useState("");
  const leading = lot.leaderId === me.id;
  const nextGold = Math.round(lot.bidGold * 1.1) + 1;
  // Preview the item as this player would receive it: their luck tier
  // boosts auction parameters by +5%/+10%/+15%.
  const tierPct = luckTierAuctionPct(luckTierOf(me));
  const shownItem = boostedAuctionItem(lot.item, luckTierOf(me));
  return (
    <article className={`panel flex flex-col overflow-hidden ${leading ? "panel-gold" : ""}`}>
      <div className="item-frame relative aspect-square p-2">
        <ItemVisual item={lot.item} size="lg" />
        <SourceRibbon source={lot.item.source} />
      </div>
      <div className="flex flex-1 flex-col p-3">
        <div className="truncate font-extrabold text-[#ffe58a]">{lot.item.name}</div>
        {lot.item.setId && <div className="text-[11px] font-bold text-sky-200">{SETS[lot.item.setId].name} · מצוידים {equippedSetCounts(me)[lot.item.setId]}/{SETS[lot.item.setId].pieces}</div>}
        <div className="text-[11px] text-[#b8a888]">רמה {lot.item.level} · {SLOT_NAMES[lot.item.slot]}</div>
        <ul className="mt-1 space-y-0.5 text-sm font-bold">
          <StatLines item={shownItem} />
        </ul>
        {tierPct > 0 && (
          <p className="mt-1 text-xs font-bold text-emerald-300">🍀 כולל +{tierPct}% ממדרגת המזל שלך — ככה החפץ יגיע לתיק אם תזכה</p>
        )}
        <div className="min-h-2 flex-1" />
        <p className="text-xs">
          הצעה מובילה: <b className="text-[#ffe58a]">{fmt(lot.bidGold)} זהב{lot.bidRubies > 0 && <> + <RubyPrice amount={lot.bidRubies} className="h-4 w-4" /></>}</b>
          {lot.leaderName ? <span className="text-[#b8a888]"> · {leading ? "אתה מוביל!" : lot.leaderName}</span> : <span className="text-[#b8a888]"> · אין מציע עדיין</span>}
        </p>
        <div className="mt-2 flex gap-1.5">
          <label className="sr-only" htmlFor={`bid-gold-${lot.id}`}>הצעת זהב על {lot.item.name}</label>
          <input id={`bid-gold-${lot.id}`} inputMode="numeric" value={gold} onChange={(e) => setGold(e.target.value)}
            placeholder={String(nextGold)} className="min-w-0 flex-1 px-2 py-1.5 text-sm" />
          <label className="sr-only" htmlFor={`bid-rubies-${lot.id}`}>הצעת אודם על {lot.item.name}</label>
          <input id={`bid-rubies-${lot.id}`} inputMode="numeric" value={rubies} onChange={(e) => setRubies(e.target.value)}
            placeholder="אודם" className="w-20 px-2 py-1.5 text-sm" />
        </div>
        <button type="button" className="btn-gold mt-2 w-full py-2.5" disabled={leading}
          aria-label={`הצע מחיר על ${lot.item.name}`}
          onClick={() => doAct({ type: "bidAuction", itemId: lot.id, amount: Number(gold) || nextGold, rubies: Number(rubies) || 0 })}>
          {leading ? "אתה המוביל 🏆" : "שלם והובל"}
        </button>
        <p className="mt-1 text-[10px] leading-tight text-[#b8a888]">אחרון־משלם: מי ששילם אחרון מקבל את החפץ בסוף השעון. הקודם מקבל חזרה זהב ואודם.</p>
      </div>
    </article>
  );
}

// Enchants and defense cards sell back within an hour for a full refund,
// as long as they were not used on an item (still loose in the bag).
function SellBackList({ me, now, doAct, kind }: {
  me: Player; now: number; doAct: (p: ActPayload) => void; kind: "card" | "enchant";
}) {
  const rows = me.looseEnchants
    .filter((e) => (kind === "card" ? e.kind === "card" : e.kind !== "card"))
    .map((e) => ({ enchant: e, purchase: me.purchases.find((p) => p.kind === "enchant" && p.itemId === e.id) }))
    .filter((r) => r.purchase && now - r.purchase.at < HOUR);
  if (rows.length === 0) return null;
  return (
    <section className="panel p-4" aria-label={kind === "card" ? "מכירת קלפים חזרה" : "מכירת כשפים חזרה"}>
      <h3 className="mb-1 font-extrabold text-[#ffe58a]">
        {kind === "card" ? "קלפים בתיק — מכירה חזרה תוך שעה בהחזר מלא" : "כשפים בתיק — מכירה חזרה תוך שעה בהחזר מלא"}
      </h3>
      <p className="mb-2 text-xs text-[#b8a888]">כל עוד לא נעשה שימוש על חפץ. אחרי שעה, או אחרי הצמדה לחפץ, אי אפשר למכור חזרה.</p>
      <div className="space-y-1.5">
        {rows.map(({ enchant, purchase }) => purchase && (
          <div key={enchant.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-2 text-sm">
            <span className="font-bold">{purchase.label} · נותרו {countdown(purchase.at + HOUR - now)}</span>
            <button
              type="button" className="btn-ghost flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-sm font-bold"
              aria-label={`מכור חזרה ${purchase.label} בהחזר מלא של ${purchase.rubies} אבני אודם`}
              onClick={() => doAct({ type: "cancelPurchase", itemId: purchase.id })}
            >
              מכור חזרה · <RubyPrice amount={purchase.rubies} className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function MerchantPage({ state, me, now, doAct }: {
  state: GameState; me: Player; now: number; doAct: (p: ActPayload) => void;
}) {
  const [category, setCategory] = useState<Slot | "potions" | "enchants" | "cards" | "auction" | "deals">("weapon");
  const [viewLevel, setViewLevel] = useState(me.level);
  const [confirmBuy, setConfirmBuy] = useState<{ slot: Slot; tier: number; name: string } | null>(null);
  const [confirmEnchant, setConfirmEnchant] = useState<{ kind: "element" | "stat"; key: string; label: string } | null>(null);
  const eff = effectiveStats(me);
  const discountPct = Math.min(60,
    (me.classId === "elf" ? 10 : 0) +
    (me.spells.discount.until > now ? 20 : 0) +
    (me.expeditionDiscountUntil > now ? 20 : 0) +
    (me.seasonMerchantDiscountUntil > now ? me.seasonMerchantDiscountPct : 0));
  const priceOf = (p: number) => Math.max(1, Math.round(p * (1 - discountPct / 100)));

  const ownedBest = (slot: Slot) => {
    const owned = me.inventory.filter((i) => i.slot === slot);
    return owned.sort((a, b) => itemStatTotal(b) - itemStatTotal(a))[0] ?? null;
  };

  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-4">
        <h2 className="text-lg font-extrabold text-[#ffe58a]">הסוחר</h2>
        <div className="mt-2 grid grid-cols-2 items-stretch gap-2">
          <button type="button" className="btn-blue flex items-center justify-center gap-1.5 whitespace-nowrap px-2 py-3 text-base" aria-label="רענון סחורה תמורת 100 אבני אודם" onClick={() => doAct({ type: "refreshMerchant" })}>
            <img src={RESOURCE_ICONS.rubies} alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(225,29,72,0.8)]" draggable={false} />
            רענון 100
            <RefreshCw className="h-5 w-5 shrink-0" />
          </button>
          <div className="chip flex flex-col items-center justify-center gap-0.5 px-3 py-2 text-center">
            <span className="flex items-center gap-1.5 font-bold"><Timer className="h-4 w-4" /> סחורה חדשה בעוד</span>
            <b className="text-lg tabular-nums" dir="ltr">{countdown(state.merchant.refreshAt - now)}</b>
          </div>
        </div>
        <p className="mt-1 text-xs text-[#b8a888]">
          6 חפצים מכל קטגוריה בכל רמה. קונים רק מהרמה שלך ({me.level}), אפשר להציץ ברמות הבאות.
          ביטול קנייה תוך שעה: רק {MERCHANT_FULL_REFUND_LIMIT} פריטים בהחזר מלא (100%), והפריט השלישי ואחריו מחזירים {MERCHANT_PARTIAL_GOLD_PCT}% מהזהב ו־{MERCHANT_PARTIAL_RUBY_PCT}% מאבני האודם.
          חפצי הסוחר כ־20% זולים יותר מחפץ מכירה פומבית (כ־3 משימות) אבל חלשים יותר, ורובם בלי אבני אודם.
          חפצי סט מופיעים בהדרגה: ברמה שלך {merchantSetOfferCount(me.level)} מתוך 6 חפצים בכל קטגוריה הם מהסטים (בהתחלה רוב החפצים בלי סט, וככל שעולים רמות מופיעים עוד מאותו סט).
          {discountPct > 0 && <span className="font-bold text-emerald-300"> הנחה פעילה: {discountPct}%.</span>}
          {me.expeditionDiscountUntil > now && (
            <span className="font-bold text-emerald-300"> בונוס מסע: 20% הנחה עוד {countdown(me.expeditionDiscountUntil - now)}.</span>
          )}
          {state.merchant.masteryAttackBonus > 0 && <span> אומנות התקפה הוסיפה +{state.merchant.masteryAttackBonus} לחפצי התקפה.</span>}
          {state.merchant.masteryDefenseBonus > 0 && <span> אומנות הגנה הוסיפה +{state.merchant.masteryDefenseBonus} לחפצי הגנה.</span>}
        </p>
        <div className="mt-4 flex flex-col gap-2.5 pt-1">
          {SLOTS.map((slot) => (
            <button key={slot} type="button" aria-label={`קטגוריית ${SLOT_NAMES[slot]}`} aria-pressed={category === slot}
              className={`merchant-cat-btn ${category === slot ? "merchant-cat-btn-active" : ""}`}
              onClick={() => setCategory(slot)}>
              {category === slot && <span className="rank-filter-pointer" aria-hidden="true" />}
              <span className="relative z-10">{SLOT_NAMES[slot]}</span>
            </button>
          ))}
          <button type="button" aria-label="קטגוריית שיקויים" aria-pressed={category === "potions"}
            className={`merchant-cat-btn ${category === "potions" ? "merchant-cat-btn-active" : ""}`}
            onClick={() => setCategory("potions")}>
            {category === "potions" && <span className="rank-filter-pointer" aria-hidden="true" />}
            <span className="relative z-10">שיקויים</span>
          </button>
          <button type="button" aria-label={me.level >= 8 ? "מכירה פומבית" : "מכירה פומבית, נפתחת ברמה 8"} aria-pressed={category === "auction"}
            className={`merchant-cat-btn ${category === "auction" ? "merchant-cat-btn-active" : ""} ${me.level < 8 ? "merchant-cat-btn-locked" : ""}`}
            onClick={() => setCategory("auction")}>
            {category === "auction" && <span className="rank-filter-pointer" aria-hidden="true" />}
            {me.level < 8
              ? <><Lock className="merchant-cat-lock" aria-hidden="true" /><span className="relative z-10">מכירה פומבית · רמה 8</span></>
              : <span className="relative z-10">🏆 מכירה פומבית</span>}
          </button>
          <button type="button" aria-label="קטגוריית משימות ומאנה" aria-pressed={category === "deals"}
            className={`merchant-cat-btn ${category === "deals" ? "merchant-cat-btn-active" : ""}`}
            onClick={() => setCategory("deals")}>
            {category === "deals" && <span className="rank-filter-pointer" aria-hidden="true" />}
            <span className="relative z-10">משימות ומאנה</span>
          </button>
          <button type="button" aria-label="קטגוריית כשפים" aria-pressed={category === "enchants"}
            className={`merchant-cat-btn ${category === "enchants" ? "merchant-cat-btn-active" : ""}`}
            onClick={() => setCategory("enchants")}>
            {category === "enchants" && <span className="rank-filter-pointer" aria-hidden="true" />}
            <span className="relative z-10">כשפים</span>
          </button>
          <button type="button" aria-label={me.level >= CARD_UNLOCK_LEVEL ? "קטגוריית קלפים" : `קטגוריית קלפים, נפתחת ברמה ${CARD_UNLOCK_LEVEL}`} aria-pressed={category === "cards"}
            className={`merchant-cat-btn ${category === "cards" ? "merchant-cat-btn-active" : ""} ${me.level < CARD_UNLOCK_LEVEL ? "merchant-cat-btn-locked" : ""}`}
            onClick={() => setCategory("cards")}>
            {category === "cards" && <span className="rank-filter-pointer" aria-hidden="true" />}
            {me.level < CARD_UNLOCK_LEVEL
              ? <><Lock className="merchant-cat-lock" aria-hidden="true" /><span className="relative z-10">קלפים · רמה {CARD_UNLOCK_LEVEL}</span></>
              : <span className="relative z-10">🃏 קלפים</span>}
          </button>
        </div>
        <div className="mt-5">
          <div className="mb-2.5 text-center text-base font-extrabold text-[#f3d27a] [text-shadow:0_2px_6px_rgba(0,0,0,0.8)]">רמת חפצים:</div>
          <div className="flex gap-2 pt-1">
            {[me.level, me.level + 1, me.level + 2].map((lvl) => (
              <button key={lvl} type="button" aria-label={`חפצי רמה ${lvl}${lvl > me.level ? " (צפייה)" : ""}`} aria-pressed={viewLevel === lvl}
                className={`merchant-level-btn ${viewLevel === lvl ? "merchant-level-btn-active" : ""}`}
                onClick={() => setViewLevel(lvl)}>
                {viewLevel === lvl && <span className="merchant-level-pointer" aria-hidden="true" />}
                <span className="relative z-10 flex flex-col items-center leading-tight">
                  <span>רמה {lvl}</span>
                  {lvl > me.level && <span className="text-[11px] font-bold opacity-80">(צפייה)</span>}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {category !== "potions" && category !== "enchants" && category !== "cards" && category !== "auction" && category !== "deals" && (
        <>
          {(() => {
            const best = ownedBest(category);
            const equippedId = me.equipment[category];
            const equipped = me.inventory.find((i) => i.id === equippedId);
            return (
              <section className="panel p-3 text-sm" aria-label="מה יש לי בקטגוריה">
                <span className="font-bold text-[#ffe58a]">מה יש לך ב{SLOT_NAMES[category]}: </span>
                {best ? (
                  <span>
                    {equipped ? `על הדמות: ${equipped.name} (${itemStatsText(equipped).join(", ")})` : "שום דבר לא לבוש"}
                    {best.id !== equipped?.id && ` · הכי חזק בתיק: ${best.name} (${itemStatsText(best).join(", ")})`}
                  </span>
                ) : <span>אין לך עדיין חפץ בקטגוריה הזו.</span>}
              </section>
            );
          })()}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {/* Weakest first, strongest last (bottom-left in the RTL grid):
                sorted by the category's main parameter, so a lucky-boosted
                lower tier cannot jump ahead of a stronger item. */}
            {[1, 2, 3, 4, 5, 6]
              .map((tier) => merchantOffer(viewLevel, category, tier, state.merchant.seed,
                state.merchant.masteryAttackBonus, state.merchant.masteryDefenseBonus, eff.luck))
              .sort((a, b) => {
                const primary: StatId = category === "weapon" || category === "ring" ? "attack"
                  : category === "shoes" ? "luck" : "defense";
                return (a.stats[primary] ?? 0) - (b.stats[primary] ?? 0)
                  || itemStatTotal(a) - itemStatTotal(b)
                  || a.tier - b.tier;
              })
              .map((offer) => {
              const tier = offer.tier;
              const best = ownedBest(category);
              const weakerOrEqual = best !== null && itemStatTotal(offer) <= itemStatTotal(best);
              const cooldownUntil = (me.lastBuyAtByKey[offer.offerKey] ?? 0) + 5 * 60_000;
              const onCooldown = now < cooldownUntil;
              const price = priceOf(offer.priceGold);
              return (
                <article key={tier} className="panel flex flex-col overflow-hidden">
                  <div className="item-frame relative aspect-square p-2">
                    <ItemVisual item={offer} size="lg" />
                    <SourceRibbon source={offer.source} />
                  </div>
                  <div className="flex flex-1 flex-col p-3">
                    <div className="truncate font-extrabold text-[#ffe58a]">{offer.name}</div>
                    {offer.setId && <div className="text-[11px] font-bold text-sky-200">{SETS[offer.setId].name} · מצוידים {equippedSetCounts(me)[offer.setId]}/{SETS[offer.setId].pieces}</div>}
                    <div className="text-[11px] text-[#b8a888]">רמה {offer.level} · {SLOT_NAMES[offer.slot]}{offer.weaponType ? ` · ${offer.weaponType}` : ""}</div>
                    <ul className="mt-1 space-y-0.5 text-sm font-bold">
                      <StatLines item={offer} />
                    </ul>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-[#b8a888]">מקומות לכשפים: {enchantSlotCounter(offer).used}/{enchantSlotCounter(offer).total}{(offer.priceRubies ?? 0) > 0 && <> · המחיר כולל גם <RubyPrice amount={offer.priceRubies ?? 0} className="h-4 w-4" /></>}</p>
                    {weakerOrEqual && best && (
                      <p className="mt-1 text-[11px] font-bold text-amber-300">⚠ יש לך כבר {best.name} חזק או שווה.</p>
                    )}
                    <div className="min-h-2 flex-1" />
                    <button
                      type="button"
                      className="btn-gold flex w-full items-center justify-center gap-1.5 py-2.5"
                      aria-label={`קנה ${offer.name} ב־${fmt(price)} זהב${(offer.priceRubies ?? 0) > 0 ? ` ועוד ${offer.priceRubies} אבני אודם` : ""}`}
                      disabled={viewLevel > me.level || onCooldown || me.gold < price || me.rubies < (offer.priceRubies ?? 0)}
                      onClick={() => {
                        if (weakerOrEqual) setConfirmBuy({ slot: category, tier, name: offer.name });
                        else doAct({ type: "buyItem", slot: category, tier, level: viewLevel });
                      }}
                    >
                      {viewLevel > me.level ? `זמין ברמה ${viewLevel}` : onCooldown ? `שוב בעוד ${countdown(cooldownUntil - now)}` : (
                        <>קנה · {fmt(price)} זהב{(offer.priceRubies ?? 0) > 0 && <> + <RubyPrice amount={offer.priceRubies ?? 0} /></>}</>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {category === "potions" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {POTIONS.map((p) => {
            const cooldownUntil = (me.lastBuyAtByKey[`potion-${p.id}`] ?? 0) + 5 * 60_000;
            const onCooldown = now < cooldownUntil;
            const price = priceOf(p.price);
            return (
              <article key={p.id} className="panel flex flex-col p-4 text-center">
                <img src={POTION_IMAGES[p.id]} alt={`שיקוי ${fmt(p.hp)} חיים`} className="mx-auto h-28 w-28 object-contain drop-shadow-[0_6px_16px_rgba(225,29,72,0.55)]" draggable={false} />
                <div className="mt-1 font-extrabold text-[#ffe58a]">שיקוי {fmt(p.hp)} חיים</div>
                <div className="text-xs text-[#b8a888]">{p.minLevel > 1 ? `זמין מרמה ${p.minLevel} · ` : ""}בתיק: {me.potions[p.id] ?? 0}</div>
                <div className="min-h-2 flex-1" />
                <button type="button" className="btn-gold w-full py-2.5"
                  aria-label={`קנה שיקוי ${p.hp} חיים`}
                  disabled={me.level < p.minLevel || onCooldown || me.gold < price}
                  onClick={() => doAct({ type: "buyPotion", potionId: p.id })}>
                  {me.level < p.minLevel ? `רמה ${p.minLevel}+` : onCooldown ? `שוב בעוד ${countdown(cooldownUntil - now)}` : `קנה · ${fmt(price)} זהב`}
                </button>
              </article>
            );
          })}
          <p className="col-span-full text-xs text-[#b8a888]">רכישת שיקוי פעם ב־5 דקות. שימוש פעם ב־30 דקות (פרימיום: 10 דקות). ביטול קנייה תוך שעה בהחזר מלא מהבסיס.</p>
        </div>
      )}

      {category === "deals" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { id: "questPoints" as const, title: "1,000 נקודות משימה", img: RESOURCE_ICONS.questPoints },
            { id: "mana" as const, title: "500 מאנה", img: RESOURCE_ICONS.mana },
          ]).map((deal) => {
            const readyAt = me.merchantDealAt[deal.id] + 72 * HOUR;
            const ready = now >= readyAt;
            return (
              <article key={deal.id} className="panel flex flex-col p-4 text-center">
                <img src={deal.img} alt="" aria-hidden className="mx-auto h-16 w-16 object-contain" draggable={false} />
                <div className="mt-1 font-extrabold text-[#ffe58a]">{deal.title}</div>
                <div className="flex items-center justify-center gap-1 text-xs text-[#b8a888]"><RubyPrice amount={50} className="h-4 w-4" /> · פעם ב־72 שעות</div>
                <div className="min-h-2 flex-1" />
                <button type="button" className="btn-gold flex w-full items-center justify-center gap-1.5 py-2.5"
                  aria-label={`קנה ${deal.title} ב־50 אבני אודם`}
                  disabled={!ready || me.rubies < 50}
                  onClick={() => doAct({ type: "buyDeal", category: deal.id })}>
                  {ready ? <>קנה · <RubyPrice amount={50} /></> : `שוב בעוד ${countdown(readyAt - now)}`}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {category === "enchants" && (
        <div className="space-y-4">
          <section className="panel p-4">
            <h3 className="mb-2 flex flex-wrap items-center gap-1.5 font-extrabold text-[#ffe58a]">כשפי אלמנטים · +{enchantValue("element", me.level)} נזק קבוע בכל מכה · <RubyPrice amount={10} />{me.level < 15 ? " (מרמה 15: +8)" : ""}</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(ELEMENT_NAMES) as ElementId[]).map((el) => {
                const cooldownUntil = (me.lastBuyAtByKey[`enchant-element-${el}`] ?? 0) + 5 * 60_000;
                return (
                  <button key={el} type="button" className="btn-ghost flex flex-col items-center gap-1 px-3 py-3 font-bold"
                    aria-label={`קנה כישוף ${ELEMENT_NAMES[el]} ב־10 אבני אודם`}
                    disabled={me.rubies < 10 || now < cooldownUntil}
                    onClick={() => setConfirmEnchant({ kind: "element", key: el, label: `כישוף ${ELEMENT_NAMES[el]} +${enchantValue("element", me.level)}` })}>
                    <ElementIcon el={el} className="h-14 w-14" />
                    {ELEMENT_NAMES[el]} +{enchantValue("element", me.level)}
                    <span className="mt-auto text-xs text-[#b8a888]">{now < cooldownUntil ? `שוב בעוד ${countdown(cooldownUntil - now)}` : <RubyPrice amount={10} className="h-4 w-4" />}</span>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="panel p-4">
            <h3 className="mb-2 flex flex-wrap items-center gap-1.5 font-extrabold text-[#ffe58a]">כשפי פרמטרים · +{enchantValue("stat", me.level)} · <RubyPrice amount={10} />{me.level < 15 ? " (מרמה 15: +12)" : ""}</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["attack", "defense", "fitness", "luck"] as StatId[]).map((stat) => {
                const cooldownUntil = (me.lastBuyAtByKey[`enchant-stat-${stat}`] ?? 0) + 5 * 60_000;
                return (
                  <button key={stat} type="button" className="btn-ghost flex flex-col items-center gap-1 px-3 py-3 font-bold"
                    aria-label={`קנה כישוף ${STAT_NAMES[stat]} ב־10 אבני אודם`}
                    disabled={me.rubies < 10 || now < cooldownUntil}
                    onClick={() => setConfirmEnchant({ kind: "stat", key: stat, label: `כישוף ${STAT_NAMES[stat]} +${enchantValue("stat", me.level)}` })}>
                    <StatIcon stat={stat} className="h-14 w-14" />
                    {STAT_NAMES[stat]} +{enchantValue("stat", me.level)}
                    <span className="mt-auto text-xs text-[#b8a888]">{now < cooldownUntil ? `שוב בעוד ${countdown(cooldownUntil - now)}` : <RubyPrice amount={10} className="h-4 w-4" />}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#b8a888]">רכישת כישוף מאושרת בלחיצה על ״כן, אני רוצה״ 3 פעמים, או ״לא, אני מבטל״ פעם אחת. אפשר למכור כישוף חזרה תוך שעה בהחזר מלא, כל עוד לא נעשה בו שימוש על חפץ. אפשר להצמיד לחפצים רק התקפה, הגנה, כושר, מזל וכשפי אש/קרח/רעל/ברקים. אין כישוף מהירות — מהירות מגיעה רק מחפצים, עד 50. כ־70% מהחפצים מקבלים כשפים: לרוב כישוף אחד, ולחלק שניים. ההצמדה מהתיק בבסיס, בלחיצה על החפץ.</p>
          </section>
          <SellBackList me={me} now={now} doAct={doAct} kind="enchant" />
        </div>
      )}

      {category === "cards" && me.level < CARD_UNLOCK_LEVEL && (
        <section aria-label="קלפי הגנה נעולים" className="panel panel-gold p-6 text-center">
          <div className="text-4xl" aria-hidden>🔒</div>
          <h3 className="mt-2 text-lg font-extrabold text-[#ffe58a]">קלפי הגנה נפתחים ברמה {CARD_UNLOCK_LEVEL}</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#b8a888]">
            כל קלף נותן {CARD_DEFENSE_PCT}% הגנה מיסוד אחד — אש, קרח, רעל או ברקים — ומצמידים אותו לחפץ.
            עד {CARD_MAX_PER_ELEMENT} קלפים מאותו יסוד, כלומר עד 75% הגנה. כל קלף עולה {CARD_PRICE_RUBIES} אבני אודם.
            אתה כרגע ברמה {me.level} — עוד {CARD_UNLOCK_LEVEL - me.level} {CARD_UNLOCK_LEVEL - me.level === 1 ? "רמה אחת" : "רמות"} והקלפים שלך.
          </p>
          <div className="mx-auto mt-4 grid max-w-lg grid-cols-4 gap-2">
            {(Object.keys(ELEMENT_NAMES) as ElementId[]).map((el) => (
              <img key={el} src={CARD_IMAGES[el]} alt={`קלף הגנה מ${ELEMENT_NAMES[el]}`}
                className="w-full rounded-lg border border-[#d4af37]/50 object-cover" draggable={false} />
            ))}
          </div>
          <div className="mx-auto mt-4 h-2.5 max-w-xs overflow-hidden rounded-full bg-black/60">
            <div className="xp-bar h-full rounded-full" style={{ width: `${Math.min(100, (me.level / CARD_UNLOCK_LEVEL) * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-xs font-bold text-[#b8a888]">רמה {me.level} מתוך {CARD_UNLOCK_LEVEL}</p>
        </section>
      )}

      {category === "cards" && me.level >= CARD_UNLOCK_LEVEL && (
        <div className="space-y-4">
        <section aria-label="קלפי הגנה" className="panel p-4">
          <h3 className="mb-1 flex flex-wrap items-center gap-1.5 font-extrabold text-[#ffe58a]">קלפי הגנה · {CARD_DEFENSE_PCT}% הגנה מיסוד · <RubyPrice amount={CARD_PRICE_RUBIES} /></h3>
          <p className="mb-3 text-xs text-[#b8a888]">
            מצמידים קלף לחפץ מהתיק בבסיס, כמו כישוף. עד {CARD_MAX_PER_ELEMENT} קלפים מאותו יסוד (75% הגנה מקסימום),
            וההגנה פעילה כשהחפץ על הדמות — בקרבות, במשימות ובמלחמות מסדר.
            אפשר למכור קלף חזרה תוך שעה בהחזר מלא, כל עוד לא נעשה בו שימוש על חפץ.
            קלף אפשר להעביר מחפץ לחפץ — אחרי ההעברה השנייה הוא נעול על החפץ ואי אפשר להוריד אותו,
            ובמכירת החפץ מקבלים 8 אבני אודם על הקלף ועוד הזהב של החפץ (50% אחרי שעה מהקנייה).
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(Object.keys(ELEMENT_NAMES) as ElementId[]).map((el) => {
              const owned = cardCount(me, el);
              const active = eff.cardDefense[el];
              const cooldownUntil = (me.lastBuyAtByKey[`card-${el}`] ?? 0) + 5 * 60_000;
              const maxed = owned >= CARD_MAX_PER_ELEMENT;
              return (
                <div key={el} className="flex flex-col overflow-hidden rounded-xl border border-[#d4af37]/50 bg-black/40 text-center">
                  <img src={CARD_IMAGES[el]} alt={`קלף הגנה מ${ELEMENT_NAMES[el]}`}
                    className="aspect-[5/6] w-full object-cover" draggable={false} />
                  <div className="flex flex-1 flex-col p-2.5">
                    <div className="flex items-center justify-center gap-1.5 font-extrabold text-[#ffe58a]"><ElementIcon el={el} className="h-8 w-8" /> הגנה מ{ELEMENT_NAMES[el]}</div>
                    <div className="mt-0.5 text-xs text-[#b8a888]">
                      יש לך {owned}/{CARD_MAX_PER_ELEMENT} קלפים
                      {active > 0 && <span className="font-bold text-emerald-300"> · פעיל על הדמות: {active}%</span>}
                    </div>
                    <div className="min-h-2 flex-1" />
                    <button type="button" className="btn-gold flex w-full flex-col items-center justify-center gap-0.5 px-3 py-2 font-extrabold leading-tight"
                      aria-label={`קנה קלף הגנה מ${ELEMENT_NAMES[el]} ב־${CARD_PRICE_RUBIES} אבני אודם`}
                      disabled={maxed || me.rubies < CARD_PRICE_RUBIES || now < cooldownUntil}
                      onClick={() => doAct({ type: "buyCard", enchantKey: el })}>
                      {maxed ? "הגעת למקסימום" : now < cooldownUntil ? `שוב בעוד ${countdown(cooldownUntil - now)}` : (
                        <>
                          <span>קנה</span>
                          <span className="inline-flex items-center gap-1">
                            <span className="tabular-nums">{fmt(CARD_PRICE_RUBIES)}</span>
                            <RubyIcon className="h-5 w-5" />
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <SellBackList me={me} now={now} doAct={doAct} kind="card" />
        </div>
      )}

      {category === "auction" && me.level < 8 && (
        <section aria-label="מכירה פומבית נעולה" className="panel panel-gold p-6 text-center">
          <div className="text-4xl" aria-hidden>🔒</div>
          <h3 className="mt-2 text-lg font-extrabold text-[#ffe58a]">המכירה הפומבית נפתחת ברמה 8</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#b8a888]">
            רק מרמה 8 אפשר לראות את החפצים במכירה הפומבית ולהציע עליהם מחיר.
            אתה כרגע ברמה {me.level} — עוד {8 - me.level} {8 - me.level === 1 ? "רמה אחת" : "רמות"} והדלת נפתחת.
            בינתיים שווה לשדרג מזל: מזל משודרג פי 2 מהרמה נותן +5% לפרמטרים של חפצי המכירה, פי 3 נותן +10% ופי 4 נותן +15% מקסימום.
          </p>
          <div className="mx-auto mt-3 h-2.5 max-w-xs overflow-hidden rounded-full bg-black/60">
            <div className="xp-bar h-full rounded-full" style={{ width: `${Math.min(100, (me.level / 8) * 100)}%` }} />
          </div>
        </section>
      )}

      {category === "auction" && me.level >= 8 && (
        <section aria-label="מכירה פומבית">
          <div className="panel panel-gold mb-3 p-4 text-center">
            <h3 className="text-lg font-extrabold text-[#ffe58a]">🏆 המכירה הפומבית של הסוחר</h3>
            <p className="mt-1 text-sm text-[#b8a888]">
              20 חפצים חזקים עם נזק אלמנטים, על רקע זהב. מחיר פתיחה כ־3 משימות ממוצעות ברמה שלך (כ־{fmt(avgQuestGold(me.level) * 3)} זהב), חלקם גם עם אבני אודם. המכירה מסתיימת בעוד {countdown(state.auction.endsAt - now)} ואז החפצים מתחלפים לבד — אי אפשר לרענן באבני אודם.
              מי שהציע אחרון והכי גבוה מקבל את החפץ. מי שעקפו אותו מקבל החזר מלא מיד.
              מדרגת המזל שלך ({luckTierOf(me)}/3) מוסיפה +{luckTierAuctionPct(luckTierOf(me))}% לפרמטרים של חפץ שתזכה בו — הפרמטרים בכרטיסים כבר כוללים את הבונוס.
              {me.level >= 25 && " מרמה 25: +3% פרמטרים, חלק מהחפצים בזהב בלבד (+20% ממחיר הסוחר) והשאר בממוצע כ־30 אודם."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {state.auction.lots.map((lot) => (
              <AuctionLotCard key={lot.id} lot={lot} me={me} doAct={doAct} />
            ))}
          </div>
        </section>
      )}

      {confirmEnchant && (
        <TripleConfirm
          title={`רכישת ${confirmEnchant.label}`}
          body={`${confirmEnchant.label} תמורת 10 אבני אודם. לאשר? לחץ ״כן, אני רוצה״ 3 פעמים, או ״לא, אני מבטל״ פעם אחת. אפשר למכור חזרה תוך שעה בהחזר מלא, כל עוד לא נעשה שימוש על חפץ.`}
          yesLabel="כן, אני רוצה"
          onCancel={() => setConfirmEnchant(null)}
          onYes={() => {
            doAct({ type: "buyEnchant", enchantKind: confirmEnchant.kind, enchantKey: confirmEnchant.key });
            setConfirmEnchant(null);
          }}
        />
      )}
      {confirmBuy && (
        <TripleConfirm
          title="האם אתה בטוח שאתה רוצה לקנות?"
          body={`יש לך כבר חפץ באותה קטגוריה חזק או שווה ל־${confirmBuy.name}. כדי לקנות בכל זאת לחץ ״כן, אני בטוח״ 3 פעמים, או ״לא, אני מבטל״ פעם אחת.`}
          yesLabel="כן, אני בטוח"
          onCancel={() => setConfirmBuy(null)}
          onYes={() => {
            doAct({ type: "buyItem", slot: confirmBuy.slot, tier: confirmBuy.tier, level: viewLevel });
            setConfirmBuy(null);
          }}
        />
      )}
    </div>
  );
}

// Hotspot centers (percent of the map image) over each clickable place:
// the baked "התחל משימה" plaque and its emblem on all three maps (Raviv's
// new first-levels, level-15 and level-30 maps, 2026-12-25). The center
// sits a little above the plaque so the difficulty/loot chip under the
// hotspot clears the plaque text.
const QUEST_MAP_POSITIONS: Record<string, { x: number; y: number }> = {
  dragon: { x: 29, y: 18.5 },
  octopus: { x: 88, y: 38 },
  jungle: { x: 42.5, y: 58 },
  pirate: { x: 75.5, y: 71 },
  caveman: { x: 37.5, y: 23 },
  eagle: { x: 78, y: 33 },
  crocodile: { x: 32, y: 68 },
  barbarian: { x: 76, y: 82 },
  lavadragon: { x: 27.5, y: 37 },
  ghostcastle: { x: 76.5, y: 37 },
  icecave: { x: 27.5, y: 82 },
  sphinx: { x: 76.5, y: 85 },
};
const QUEST_MAP_ALTS: Record<string, string> = {
  island: "מפת האי: הרי הקרח של הדרקון, ים התמנון, הכריש ודג הפנס, ג'ונגל השבט וחוף הפיראטים",
  expedition15: "מפת מסע רמה 15: איש המערות במערה, נשר בקן, תנין באגם וברברים עם לפידים",
  expedition30: "מפת מסע רמה 30: דרקון לבה על הר געש, טירת רוחות, מערת קרח וספינקס במדבר",
};

// A long site name with a comma ("ים התמנון, הכריש ודג הפנס") breaks right
// after the comma, so the heading/button reads exactly two balanced lines
// instead of leaving the last word alone on the next line.
function SiteNameWithCommaBreak({ prefix, name }: { prefix: string; name: string }) {
  const comma = name.indexOf(", ");
  if (comma === -1) return <>{prefix}{name}</>;
  return (
    <>
      {prefix}{name.slice(0, comma + 1)}
      <br />
      {name.slice(comma + 2)}
    </>
  );
}

function QuestsPage({ state, me, now, doAct }: {
  state: GameState; me: Player; now: number; doAct: (p: ActPayload) => void;
}) {
  void state;
  const [confirmCancelExpedition, setConfirmCancelExpedition] = useState(false);
  const mapUnlocked = (expedition: number) =>
    expedition === 0 || (expedition === 15 ? Boolean(me.expedition15DoneAt) : Boolean(me.expedition30DoneAt));
  const [selectedMapId, setSelectedMapId] = useState<string>(() =>
    me.expedition30DoneAt ? "expedition30" : me.expedition15DoneAt ? "expedition15" : "island");
  const selectedMap = QUEST_MAPS.find((m) => m.id === selectedMapId) ?? QUEST_MAPS[0];
  const selectedMapLocked = !selectedMap || !mapUnlocked(selectedMap.expedition);
  const quest = me.activeQuest;
  const ready = quest !== null && now >= quest.endsAt;
  const expeditionGoldFactor = (me.expedition15DoneAt ? 1.05 : 1) * (me.expedition30DoneAt ? 1.05 : 1);
  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-4">
        <h2 className="text-lg font-extrabold text-[#ffe58a]">משימות · מפות המשימות</h2>
        <p className="mt-1 text-sm text-[#b8a888]">
          משימה נמשכת 10 דקות ועולה 25 נקודות משימה. ניצחון נותן זהב (ממוצע {fmt(avgQuestGold(me.level) * expeditionGoldFactor)} ברמה {me.level}{me.expedition15DoneAt ? ", כולל +5% זהב ממשימות מסע" : ""}),
          אבני אודם, מאנה, ניסיון וחפץ. הפסד מחזיר 10 נקודות משימה פיצוי.
        </p>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <span className="chip px-2.5 py-1">נקודות משימה: <b>{fmt(me.questPoints)}</b> ({me.amigoUntil > now ? `+${AMIGO_QUEST_POINTS_PER_HOUR} בשעה עם אמיגו במקום +15 הרגיל` : "+15 בשעה"}{me.premiumUntil > now ? " +30 פרימיום" : ""})</span>
          {me.amigoUntil > now && (
            <span className="chip px-2.5 py-1 font-bold text-emerald-300">🤝 אמיגו פעיל: עד {AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה, רק עם לפחות {AMIGO_AUTO_QUEST_MIN_HP_PCT}% חיים · אי אפשר לרדת מתחת ל־{fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה{me.tigerUntil > now ? " · 🐅 הנמר מצטרף למשימות" : ""}</span>
          )}
          <span className="chip px-2.5 py-1">🍀 מדרגת מזל {luckTierOf(me)}/3: <b>+{luckTierAuctionPct(luckTierOf(me))}% סיכוי לאבן אודם נוספת</b> בכל ניצחון במשימה</span>
          <span className="chip px-2.5 py-1">משימות היום: <b>{me.questsToday}</b></span>
          <span className="chip px-2.5 py-1">ניצחונות במשימות: <b>{me.questsWon}/{me.questsDone}</b></span>
        </div>
        {me.hp <= 1 && <p className="mt-2 font-bold text-red-400">⚠ אתה על נקודת חיים אחת! קח שיקוי בבסיס לפני משימה.</p>}
        <p className="mt-1 text-xs text-[#b8a888]">ניסיון ממשימה: 8–23 נקודות (ממוצע 15) בכל רמה. לרמה 2 צריך 200 ניסיון, לרמה 3 צריך 350, ובכל רמה נוספת עוד 150 — לרמה {me.level + 1} צריך {fmt(xpForLevel(me.level))}.</p>
        {now - me.lastAttackAt < 5 * 60_000 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 font-bold text-amber-200">
            <Timer className="h-5 w-5" />
            <span>אחרי תקיפת שחקן מחכים 5 דקות לפני משימה או תקיפה נוספת. נותרו {countdown(me.lastAttackAt + 5 * 60_000 - now)}.</span>
            <button type="button" className="btn-gold px-3 py-1.5 text-sm" aria-label="סיים את זמן ההמתנה ב־1 אבן אודם"
              onClick={() => doAct({ type: "skipCooldown" })}>
              סיים זמן · 1 אבן אודם
            </button>
          </div>
        )}
      </section>

      {quest && (
        <section className="panel panel-gold p-3 text-center sm:p-4" aria-label="משימה פעילה">
          <div className="mb-2 text-lg font-extrabold"><SiteNameWithCommaBreak prefix="משימה פעילה: " name={quest.siteName} /></div>
          <QuestScene
            image={QUEST_RESULT_IMAGES[quest.siteId]?.lose[questImageIndex(quest.siteId, quest.enemyName, 0)] ?? QUEST_RESULT_IMAGES[quest.siteId]?.lose[0] ?? QUEST_MAP_IMAGE}
            alt={`קרב נגד ${quest.enemyName} ב${quest.siteName}`}
            timerMs={quest.endsAt - now}
            playerPct={(me.hp / me.maxHp) * 100}
            enemyPct={100}
            playerName={me.name}
            enemyName={quest.enemyName}
          />
          {ready ? (
            <button type="button" className="btn-blue mt-3 w-full max-w-md px-6 py-4 text-xl leading-snug" onClick={() => doAct({ type: "claimQuest" })}>
              המשימה הסתיימה
              <span className="block">צפה בתוצאות</span>
            </button>
          ) : (
            <p className="mt-2 text-sm text-[#b8a888]">הקרב נמשך… נותרו <b className="glow-text" dir="ltr">{mmss(quest.endsAt - now)}</b> עד סיום המשימה.</p>
          )}
        </section>
      )}

      <section className="panel panel-gold p-4" aria-label="מסעות">
        <h3 className="font-extrabold text-[#ffe58a]">🧭 מסעות</h3>
        {me.activeExpedition ? (
          <div className="mt-1 text-sm">
            <p>אתה במסע רמה {me.activeExpedition.level}. חזרה בעוד <b className="glow-text">{countdown(me.activeExpedition.endsAt - now)}</b>. בזמן המסע אפשר לתקוף אותך, אבל אי אפשר לתקוף בחזרה או לעשות משימות עד סיום או ביטול המסע.</p>
            <button type="button" className="btn-danger mt-2 px-4 py-2.5 font-bold" onClick={() => setConfirmCancelExpedition(true)}>
              הפסק מסע
            </button>
          </div>
        ) : (
          <div className="mt-1 space-y-2 text-sm">
            <p className="text-[#b8a888]">
              כל מסע פותח מפת משימות חדשה עם יצורים חדשים: מסע 15 פותח את מפת הברברים, הנשר, אגם הג'ונגל ואיש המערות,
              ומסע 30 פותח את מפת ספינקס המדבר, מערת הקרח, טירת הרוחות ודרקון הלבה.
              משימות מסע נותנות +5% זהב בממוצע ביחס למשימה רגילה באותה רמה
              (רמה 15: כ־30,651 · רמה 16: כ־45,978 · רמה 17: כ־68,968), בתוספת אודם וחפץ בניצחון.
              יצורי מסע חזקים יותר, עם יותר חיים, ועושים 50–80 נזק למכה במפת רמה 15 ו־65–95 במפת רמה 30 (רגילים: 30–50).
              בסיום מסע 15 מקבלים בונוס שעתיים 20% הנחה אצל הסוחר, עם הודעה וטיימר אצל הסוחר.
            </p>
            <div className="grid gap-2">
              <button type="button" className="btn-expedition w-full px-5 py-3 text-base"
                disabled={me.level < 15 || Boolean(me.expedition15DoneAt)}
                onClick={() => doAct({ type: "startExpedition", level: 15 })}>
                {me.expedition15DoneAt ? "מסע 15 הושלם ✓" : `מסע רמה 15 · 4 שעות · 30,000 זהב + 50 אודם${me.level < 15 ? ` (אתה ברמה ${me.level})` : ""}`}
              </button>
              <button type="button" className="btn-expedition w-full px-5 py-3 text-base"
                disabled={me.level < 30 || Boolean(me.expedition30DoneAt) || !me.expedition15DoneAt}
                onClick={() => doAct({ type: "startExpedition", level: 30 })}>
                {me.expedition30DoneAt ? "מסע 30 הושלם ✓" : "מסע רמה 30 · 8 שעות · 30,000,000 זהב + 3,000 אודם"}
              </button>
            </div>
            {me.level >= 30 && !me.expedition15DoneAt && (
              <p className="font-bold text-amber-300">ברמה 30 בלי מסע 15 חייבים קודם מסע 15, ואז לחכות 24 שעות לפני מסע 30.</p>
            )}
            {me.expedition30DoneAt ? <p className="text-emerald-300">משימות המסע שלך נותנות +5% זהב נוסף ביחס למסע 15.</p> : null}
          </div>
        )}
      </section>
      {confirmCancelExpedition && me.activeExpedition && (
        <TripleConfirm
          title="הפסקת מסע"
          body={me.activeExpedition.level === 30
            ? "אתה בטוח רוצה לבטל? תקבל חזרה רק 20,000,000 זהב + 2,000 אבני אודם. לחץ ״כן, אני רוצה להפסיק מסע״ 3 פעמים, או ״לא, אני רוצה להמשיך מסע״ פעם אחת."
            : "אתה בטוח רוצה לבטל? תקבל חזרה רק 20,000 זהב + 30 אבני אודם. לחץ ״כן, אני רוצה להפסיק מסע״ 3 פעמים, או ״לא, אני רוצה להמשיך מסע״ פעם אחת."}
          yesLabel="כן, אני רוצה להפסיק מסע"
          onCancel={() => setConfirmCancelExpedition(false)}
          onYes={() => { setConfirmCancelExpedition(false); doAct({ type: "cancelExpedition" }); }}
        />
      )}

      <section className="panel panel-gold p-3 sm:p-4" aria-label="מפת המשימות">
        <h3 className="mb-2 font-extrabold text-[#ffe58a]">מפות המשימות — לחץ על מקום במפה כדי לצאת למשימה</h3>
        <div className="mb-4 grid gap-3" role="group" aria-label="בחירת מפה">
          {QUEST_MAPS.map((map) => {
            const locked = !mapUnlocked(map.expedition);
            const selected = selectedMap?.id === map.id;
            return (
              <button
                key={map.id}
                type="button"
                aria-label={locked ? `${map.name}, נעולה עד השלמת מסע רמה ${map.expedition}` : `הצג את ${map.name}`}
                aria-pressed={selected}
                onClick={() => setSelectedMapId(map.id)}
                className={`map-btn flex w-full items-center justify-center gap-2 px-4 py-3.5 text-lg ${locked ? "map-btn-red" : "map-btn-blue"} ${selected ? "map-btn-selected" : ""}`}
              >
                {locked && <Lock className="map-btn-lock" strokeWidth={2.6} aria-hidden />}{map.name}
              </button>
            );
          })}
        </div>
        {selectedMap && (
          <>
            <p className="mb-2 text-xs text-[#b8a888]">
              ככל שהמקום קשה יותר, השלל גדול יותר בהרבה:{" "}
              {selectedMap.sites.map((s, i) => (
                <span key={s.id}>
                  {i > 0 && " · "}{s.name} ({s.difficultyLabel}) שלל <span dir="ltr">×{s.loot}</span>, כ־{fmt(avgQuestGold(me.level) * s.loot * expeditionGoldFactor)} זהב{s.loot > 1 ? ` ועוד ${Math.floor((s.loot - 1) * 2)} אבני אודם` : ""}
                </span>
              ))}
              , כולל יותר אבני אודם, מאנה וחפץ טוב יותר.
            </p>
            <div className="relative overflow-hidden rounded-xl border-2 border-[#d4af37]/70 shadow-[0_10px_30px_rgba(0,0,0,0.55)]">
              <img
                src={QUEST_MAP_IMAGES[selectedMap.id] ?? QUEST_MAP_IMAGE}
                alt={QUEST_MAP_ALTS[selectedMap.id] ?? selectedMap.name}
                className={`block w-full ${selectedMapLocked ? "brightness-[0.55] saturate-[0.6]" : ""}`}
                draggable={false}
              />
              {selectedMap.sites.map((site) => {
                const pos = QUEST_MAP_POSITIONS[site.id] ?? { x: 50, y: 50 };
                const blocked = selectedMapLocked || quest !== null || me.questPoints < 25 || me.hp <= 1 || now - me.lastAttackAt < 5 * 60_000;
                return (
                  <button
                    key={site.id}
                    type="button"
                    aria-label={selectedMapLocked
                      ? `${site.name}, נעול עד השלמת מסע רמה ${selectedMap.expedition}`
                      : `התחל משימה ב${site.name}, דרגת קושי ${site.difficultyLabel}, שלל פי ${site.loot}`}
                    disabled={blocked}
                    onClick={() => doAct({ type: "startQuest", siteId: site.id })}
                    className="group absolute flex h-[18%] w-[24%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-end rounded-xl outline-none transition focus-visible:ring-4 focus-visible:ring-[#ffe58a] enabled:cursor-pointer enabled:hover:bg-[#ffe58a]/15 enabled:hover:ring-2 enabled:hover:ring-[#ffe58a]/70 enabled:active:bg-[#ffe58a]/25 disabled:cursor-not-allowed"
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  >
                    <span className={`pointer-events-none translate-y-1/2 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold shadow-[0_2px_8px_rgba(0,0,0,0.7)] sm:text-xs ${blocked ? "border-[#8a6a2f]/70 bg-black/60 text-[#b8a888]" : "border-[#ffe58a] bg-black/75 text-[#ffe58a] group-hover:bg-black/90"}`}>
                      {site.difficultyLabel} · שלל <span dir="ltr">×{site.loot}</span>
                    </span>
                  </button>
                );
              })}
              {selectedMapLocked && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <p className="rounded-xl border border-[#ffe58a]/80 bg-black/70 px-4 py-3 text-center font-extrabold text-[#ffe58a] shadow-[0_0_24px_rgba(212,175,55,0.45)]">
                    🔒 {selectedMap.name} נפתחת אחרי השלמת מסע רמה {selectedMap.expedition}
                    {me.level < selectedMap.expedition ? ` (אתה ברמה ${me.level})` : ""}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
        {!selectedMapLocked && (quest !== null || me.questPoints < 25 || me.hp <= 1) && (
          <p className="mt-2 text-center text-sm font-bold text-amber-300">
            {quest ? "יש משימה פעילה — חכה שתסתיים." : me.hp <= 1 ? "אתה על נקודת חיים אחת! קח שיקוי בבסיס לפני משימה." : "חסרות נקודות משימה (צריך 25)."}
          </p>
        )}
      </section>

      <p className="text-center text-xs text-[#b8a888]">במשימה מוצלחת מתקבל גם חפץ בשווי כ־30% ממשימה ממוצעת. לעיתים נדירות נופל חפץ מיוחד זהוב!</p>
    </div>
  );
}

function SpellsPage({ me, now, doAct }: { me: Player; now: number; doAct: (p: ActPayload) => void }) {
  const icons: Record<SpellId, string> = { invisible: MENU_ICONS.spells ?? "", discount: MENU_ICONS.merchant ?? "", royalSpear: SPELL_ROYAL_SPEAR_ICON };
  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-4">
        <h2 className="text-lg font-extrabold text-[#ffe58a]">קסמים</h2>
        <p className="mt-1 text-sm text-[#b8a888]">
          מאנה: <b className="text-sky-300">{fmt(me.mana)}</b> (+5 בשעה, בלי הגבלה{me.premiumUntil > now ? ", פרימיום: כפול" : ""}).
          כל קסם פעיל 24 שעות, ואחריו המתנה של 48 שעות לאותו קסם. קסמים לא משפיעים על קרבות מלחמת מסדר.
          {me.amigoUntil > now && <span className="font-bold text-emerald-300"> חשבון אמיגו פעיל — אי אפשר להפעיל בלתי נראה.</span>}
        </p>
      </section>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(SPELLS) as SpellId[]).map((id) => {
          const spell = SPELLS[id];
          const iconSrc = icons[id];
          const active = me.spells[id].until > now;
          const cooling = !active && me.spells[id].cooldownUntil > now;
          return (
            <article key={id} className={`panel p-4 text-center ${active ? "panel-gold" : ""}`}>
              <img src={iconSrc} alt="" aria-hidden className={`mx-auto object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.75)] ${id === "royalSpear" ? "h-24 w-24" : "h-20 w-20"}`} draggable={false} />
              <h3 className="mt-1 font-extrabold text-[#ffe58a]">{spell.name}</h3>
              <p className="mt-1 min-h-10 text-sm text-[#b8a888]">{spell.desc}</p>
              {active ? (
                <p className="glow-text mt-2 font-extrabold">פעיל · נותר {countdown(me.spells[id].until - now)}</p>
              ) : cooling ? (
                <p className="mt-2 font-bold text-[#b8a888]">בהמתנה · עוד {countdown(me.spells[id].cooldownUntil - now)}</p>
              ) : (
                <button type="button" className="btn-gold mt-2 w-full py-2.5"
                  aria-label={`הפעל קסם ${spell.name}`}
                  disabled={me.mana < spell.mana || (id === "invisible" && me.amigoUntil > now)}
                  onClick={() => doAct({ type: "castSpell", spell: id })}>
                  הפעל · {fmt(spell.mana)} מאנה
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function clanPower(state: GameState, clan: Clan): number {
  return clan.memberIds.reduce((sum, id) => {
    const member = state.players.find((p) => p.id === id);
    return sum + (member ? effectiveStats(member, clan.helpPercent).totalPower : 0);
  }, 0);
}

function ClanPage({ state, me, clan, now, doAct }: {
  state: GameState; me: Player; clan: Clan | null; now: number; doAct: (p: ActPayload) => void;
}) {
  const [clanName, setClanName] = useState("");
  const [amount, setAmount] = useState("");
  const [entryFee, setEntryFee] = useState("");
  const [chatText, setChatText] = useState("");
  const [view, setView] = useState<"members" | "treasury" | "chat" | "war">("members");
  const [confirmRequest, setConfirmRequest] = useState<Clan | null>(null);
  const playerById = (id: string) => state.players.find((p) => p.id === id);
  const war = clan?.warId ? state.wars.find((w) => w.id === clan.warId && !w.finished) : undefined;
  const opponentClan = war && clan ? state.clans.find((c) => c.id === (war.clanA === clan.id ? war.clanB : war.clanA)) : undefined;

  if (!clan) {
    const myInvites = state.clans.filter((c) => c.invites.includes(me.id));
    return (
      <div className="space-y-4">
        <section className="panel panel-gold p-4">
          <h2 className="text-lg font-extrabold text-[#ffe58a]">מסדרים</h2>
          <p className="mt-1 text-sm text-[#b8a888]">
            הצטרפות והזמנות למסדר מרמה 3. פתיחת מסדר מרמה 4, בלי אישור אדמין, מסדר אחד ב־48 שעות, ועולה {fmt(CLAN_CREATE_PRICE_RUBIES)} אבני אודם.
            עזרת מסדר עד 10%: חבר רגיל מקבל עזרה להתקפה בלבד, מנהיג וסגן גם להגנה.
            בקשת הצטרפות אחת בשעה; 3 דחיות = חסימת בקשות למסדר ל־30 יום.
          </p>
          {me.level < 3 && <p className="mt-1 font-bold text-amber-300">אתה ברמה {me.level}. עלה לרמה 3 כדי להצטרף למסדר.</p>}
        </section>
        {myInvites.length > 0 && (
          <section className="panel panel-gold p-4" aria-label="הזמנות למסדר">
            <h3 className="font-extrabold text-[#ffe58a]">הזמנות שקיבלת</h3>
            <div className="mt-2 space-y-2">
              {myInvites.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-2.5">
                  <span className="font-bold">מסדר {c.name} · {c.memberIds.length} חברים · עזרה {c.helpPercent}% · דמי כניסה {fmt(c.entryFee)} זהב</span>
                  <span className="flex gap-1.5">
                    <button type="button" className="btn-gold px-3 py-1.5 text-sm" aria-label={`אשר הזמנה למסדר ${c.name}`}
                      onClick={() => doAct({ type: "acceptInvite", clanId: c.id })}>הצטרף</button>
                    <button type="button" className="btn-ghost px-3 py-1.5 text-sm font-bold" aria-label={`דחה הזמנה למסדר ${c.name}`}
                      onClick={() => doAct({ type: "declineInvite", clanId: c.id })}>דחה</button>
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-1 text-xs text-[#b8a888]">3 דחיות הזמנה מאותו מסדר = אין הזמנה ממנו במשך 30 יום.</p>
          </section>
        )}
        {state.clans.length === 0 && (
          <p className="panel p-5 text-center text-[#b8a888]">עדיין אין מסדרים בממלכה. הבוטים יפתחו מסדרים כשיגיעו לרמה 4 — או פתח אחד בעצמך מרמה 4.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {state.clans.map((c) => {
            const leader = playerById(c.leaderId);
            const deputy = c.deputyId ? playerById(c.deputyId) : null;
            const requested = c.joinRequests.some((r) => r.playerId === me.id);
            const banned = (me.clanRequestBanUntil[c.id] ?? 0) > now;
            return (
              <article key={c.id} className="panel p-4" aria-label={`כרטיס קלאן ${c.name}`}>
                <h3 className="font-extrabold text-[#ffe58a]">{c.name}</h3>
                <dl className="mt-1 space-y-0.5 text-sm text-[#b8a888]">
                  <div>חברים: <b className="text-[#f3e7c8]">{c.memberIds.length}/{c.slots}</b> (כולל מנהיג{deputy ? " וסגן" : ""})</div>
                  <div>מנהיג: {leader?.name ?? "—"}{deputy ? ` · סגן: ${deputy.name}` : ""}</div>
                  <div>עוצמה כללית: <b className="text-[#ffe58a]">{fmt(clanPower(state, c))}</b></div>
                  <div>אחוז עזרת מסדר: <b className="text-[#f3e7c8]">{c.helpPercent}%</b></div>
                  <div>דמי כניסה: <b className="text-[#f3e7c8]">{fmt(c.entryFee)} זהב</b></div>
                </dl>
                <button type="button" className="btn-gold mt-3 w-full py-2.5"
                  aria-label={`שלח בקשה להצטרפות למסדר ${c.name}`}
                  disabled={me.level < 3 || requested || banned || c.memberIds.length >= c.slots}
                  onClick={() => setConfirmRequest(c)}>
                  {requested ? "הבקשה נשלחה — ממתין לאישור" : banned ? "חסום מבקשות למסדר הזה (30 יום)" : c.memberIds.length >= c.slots ? "המסדר מלא" : "שלח בקשה להצטרפות"}
                </button>
              </article>
            );
          })}
        </div>
        <section className="panel p-4">
          <h3 className="font-extrabold text-[#ffe58a]">פתיחת מסדר חדש (רמה 4+, בלי אישור אדמין)</h3>
          <label className="sr-only" htmlFor="clan-name">שם המסדר</label>
          <input id="clan-name" value={clanName} maxLength={24} onChange={(e) => setClanName(e.target.value)}
            placeholder="שם המסדר בעברית או באנגלית" className="mt-2 w-full" />
          <button type="button" className="btn-gold account-activate-btn mt-2"
            aria-label={`פתח מסדר תמורת ${fmt(CLAN_CREATE_PRICE_RUBIES)} אבני אודם, יש לך ${fmt(me.rubies)}`}
            disabled={me.level < 4 || me.rubies < CLAN_CREATE_PRICE_RUBIES}
            onClick={() => doAct({ type: "createClan", name: clanName })}>
            <span className="account-activate-label">
              <span className="whitespace-nowrap">{me.level < 4 ? `פתיחת מסדר מרמה 4 (אתה ברמה ${me.level})` : "פתח מסדר (3 מקומות)"}</span>
            </span>
            <AccountPriceLines price={CLAN_CREATE_PRICE_RUBIES} have={me.rubies} />
          </button>
          {me.rubies < CLAN_CREATE_PRICE_RUBIES && (
            <p className="mt-1.5 font-bold text-rose-300">
              אין לך מספיק אבני אודם לפתיחת מסדר: צריך {fmt(CLAN_CREATE_PRICE_RUBIES)}, יש לך {fmt(me.rubies)} — חסרות לך {fmt(Math.ceil(CLAN_CREATE_PRICE_RUBIES - me.rubies))}.
            </p>
          )}
          <p className="mt-1 text-xs text-[#b8a888]">אפשר לפתוח מסדר אחד ב־48 שעות.</p>
        </section>
        {confirmRequest && (
          <TripleConfirm
            title="בטוח?"
            body={`לשלוח בקשת הצטרפות למסדר ${confirmRequest.name}? דמי הכניסה הם ${fmt(confirmRequest.entryFee)} זהב וייגבו אם הבקשה תאושר. לחץ ״כן״ 3 פעמים, או ״לא״ פעם אחת.`}
            yesLabel="כן"
            onCancel={() => setConfirmRequest(null)}
            onYes={() => { doAct({ type: "requestJoinClan", clanId: confirmRequest.id }); setConfirmRequest(null); }}
          />
        )}
      </div>
    );
  }

  const dues = weeklyDues(me.level, me.clanRole);
  const duesRemaining = Math.max(0, dues - me.weeklyPaid) + me.weeklyDebt;
  const isLeader = me.clanRole === "leader";
  const isDeputy = me.clanRole === "deputy";
  const canManage = isLeader || isDeputy;
  const deposits24 = clan.treasuryLog.filter((e) => e.playerId === me.id && e.type === "deposit" && now - e.at < DAY);
  const depositLimit = me.clanRole === "member" ? 5 : 10;
  const nextSlots = clan.slots === 3 ? 5 : clan.slots === 5 ? 10 : clan.slots === 10 ? 15 : 0;
  const nextHelp = clan.helpPercent === 0 ? 2 : clan.helpPercent + 1;

  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-[#ffe58a]">מסדר {clan.name}</h2>
          <span className="chip px-2.5 py-1 text-sm font-bold">
            {isLeader ? "👑 מנהיג" : isDeputy ? "⭐ סגן" : "חבר"} · עזרת מסדר {clan.helpPercent}%
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-5">
          <div className="rounded-lg bg-black/30 p-2.5"><div className="text-[#b8a888]">אוצר</div><div className="font-extrabold text-[#ffe58a]">{fmt(clan.treasury)} זהב</div></div>
          <div className="rounded-lg bg-black/30 p-2.5"><div className="text-[#b8a888]">חברים</div><div className="font-extrabold">{clan.memberIds.length}/{clan.slots}</div></div>
          <div className="rounded-lg bg-black/30 p-2.5"><div className="text-[#b8a888]">כוח המסדר</div><div className="font-extrabold text-[#ffe58a]">{fmt(clanPower(state, clan))}</div></div>
          <div className="rounded-lg bg-black/30 p-2.5"><div className="text-[#b8a888]">דמי כניסה</div><div className="font-extrabold">{fmt(clan.entryFee)} זהב</div></div>
          <div className="rounded-lg bg-black/30 p-2.5">
            <div className="text-[#b8a888]">תשלום שבועי שלך</div>
            <div className={`font-extrabold ${duesRemaining > 0 ? "text-amber-300" : "text-emerald-300"}`}>
              {duesRemaining > 0 ? `נשאר ${fmt(duesRemaining)}` : "שולם ✓"}
            </div>
            <div className="text-[11px] text-[#b8a888]">מתוך {fmt(dues)}{me.weeklyDebt > 0 ? ` + חוב ${fmt(me.weeklyDebt)}` : ""}</div>
          </div>
        </div>
        {me.warnings > 0 && <p className="mt-2 font-bold text-red-400">🚩 אזהרות אי־תשלום: {me.warnings}/3 — אחרי 3 יוצאים אוטומטית ל־30 יום.</p>}
        {war && opponentClan && (
          <p className="glow-text mt-2 text-center font-extrabold">
            ⚔️ מלחמה נגד {opponentClan.name}: {now < war.battleStartsAt ? `הקרבות מתחילים בעוד ${countdown(war.battleStartsAt - now)}` : `המלחמה מסתיימת בעוד ${countdown(war.endsAt - now)}`}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {([["members", "חברים"], ["treasury", "אוצר ותשלומים"], ["chat", "צ'אט מסדר"], ["war", "מלחמה"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-label={label}
              className={`chip px-3 py-1.5 text-sm font-bold ${view === id ? "chip-active" : ""}`}
              onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      {view === "members" && (
        <section className="panel p-4" aria-label="חברי המסדר">
          <ul className="divide-y divide-[#4a3566]/60">
            {clan.memberIds.map((id) => {
              const member = playerById(id);
              if (!member) return null;
              const memberDues = weeklyDues(member.level, member.clanRole);
              const unpaid = member.clanRole !== "leader" && member.weeklyPaid < memberDues;
              return (
                <li key={id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <img src={CLASS_IMAGES[member.classId]} alt="" className="h-10 w-10 rounded-full border border-[#d4af37]/60 object-cover object-top" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">
                      {unpaid && <span title="לא שילם תשלום שבועי מלא" aria-label="אזהרת אי תשלום">🚩💀 </span>}
                      <span className={member.premiumUntil > now ? "gold-name" : ""}>{member.name}</span>
                      {member.id === me.id && <span className="text-[#b8a888]"> (אתה)</span>}
                    </div>
                    <div className="text-xs text-[#b8a888]">
                      רמה {member.level} · {CLASSES[member.classId].name} · כוח כללי {fmt(effectiveStats(member, clan.helpPercent).totalPower)}
                      {member.clanRole === "leader" ? " · 👑 מנהיג" : member.clanRole === "deputy" ? " · ⭐ סגן" : ""}
                    </div>
                  </div>
                  {canManage && member.id !== me.id && member.clanRole !== "leader" && (
                    <div className="flex flex-wrap gap-1">
                      {isLeader && member.clanRole !== "deputy" && (
                        <button type="button" className="btn-ghost px-2 py-1 text-xs" aria-label={`מנה את ${member.name} לסגן`}
                          onClick={() => doAct({ type: "appointDeputy", targetId: member.id })}>מנה לסגן</button>
                      )}
                      <button type="button" className="btn-ghost px-2 py-1 text-xs" aria-label={`הוצא את ${member.name} מהמסדר`}
                        onClick={() => doAct({ type: "kickMember", targetId: member.id })}>הוצא</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {canManage && clan.joinRequests.length > 0 && (
            <div className="mt-3 border-t border-[#4a3566]/60 pt-3">
              <div className="mb-1 text-sm font-bold">בקשות הצטרפות ממתינות:</div>
              <div className="space-y-1.5">
                {clan.joinRequests.map((r) => (
                  <div key={r.playerId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-2">
                    <span className="font-bold">{r.playerName} · רמה {r.level}</span>
                    <span className="flex gap-1.5">
                      <button type="button" className="btn-gold px-3 py-1.5 text-sm" aria-label={`אשר את בקשת ${r.playerName}`}
                        onClick={() => doAct({ type: "acceptJoinRequest", targetId: r.playerId })}>אשר</button>
                      <button type="button" className="btn-ghost px-3 py-1.5 text-sm font-bold" aria-label={`דחה את בקשת ${r.playerName}`}
                        onClick={() => doAct({ type: "rejectJoinRequest", targetId: r.playerId })}>דחה</button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {canManage && (
            <div className="mt-3 space-y-3 border-t border-[#4a3566]/60 pt-3">
              <div>
                <div className="mb-1 text-sm font-bold">הזמן שחקן למסדר (רמה 3+, בלי מסדר):</div>
                <div className="flex flex-wrap gap-1.5">
                  {state.players.filter((p) => !p.clanId && p.level >= 3 && p.id !== me.id).slice(0, 12).map((p) => (
                    <button key={p.id} type="button" className="chip px-2.5 py-1.5 text-xs font-bold"
                      aria-label={`הזמן את ${p.name} למסדר`}
                      onClick={() => doAct({ type: "inviteToClan", targetId: p.id })}>
                      + {p.name} (רמה {p.level})
                    </button>
                  ))}
                  {state.players.filter((p) => !p.clanId && p.level >= 3).length === 0 && (
                    <span className="text-xs text-[#b8a888]">אין שחקנים פנויים מרמה 3 כרגע.</span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label htmlFor="entry-fee" className="mb-1 block text-sm font-bold">דמי כניסה (1,000–10,000)</label>
                  <input id="entry-fee" inputMode="numeric" value={entryFee} onChange={(e) => setEntryFee(e.target.value)} placeholder={String(clan.entryFee)} className="w-36" />
                </div>
                <button type="button" className="btn-gold px-3 py-2.5" onClick={() => doAct({ type: "setEntryFee", amount: Number(entryFee) || 0 })}>קבע</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {nextSlots > 0 && (
                  <button type="button" className="btn-ghost px-3 py-2 text-sm font-bold"
                    onClick={() => doAct({ type: "upgradeClanSlots" })}>
                    שדרג ל־{nextSlots} מקומות · {fmt(clanSlotCost(nextSlots))} זהב מהאוצר
                  </button>
                )}
                {isLeader && nextHelp <= 10 && (
                  <button type="button" className="btn-ghost px-3 py-2 text-sm font-bold"
                    onClick={() => doAct({ type: "upgradeClanHelp" })}>
                    שדרג עזרת מסדר ל־{nextHelp}% · {fmt(clanHelpCost(nextHelp))} זהב מהאוצר
                  </button>
                )}
                {isLeader && clan.deputyId && (
                  <>
                    <button type="button" className="btn-ghost px-3 py-2 text-sm font-bold" onClick={() => doAct({ type: "demoteDeputy" })}>הורד סגן לדרגת חבר</button>
                    <button type="button" className="btn-ghost px-3 py-2 text-sm font-bold" onClick={() => doAct({ type: "transferLeadership" })}>העבר הנהגה לסגן (תרד לסגן)</button>
                  </>
                )}
              </div>
            </div>
          )}
          <button type="button" className="btn-danger mt-4 px-4 py-2.5 text-sm" onClick={() => doAct({ type: "leaveClan" })}>
            צא מהמסדר
          </button>
          <p className="mt-1 text-xs text-[#b8a888]">מי שיוצא/מוצא מקבל 10 שעות הגנה מחברי המסדר האחרון. בזמן מלחמה אי אפשר לעזוב.</p>
        </section>
      )}

      {view === "treasury" && (
        <section className="panel p-4" aria-label="אוצר המסדר">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="treasury-amount" className="mb-1 block text-sm font-bold">סכום זהב</label>
              <input id="treasury-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="לדוגמה 5000" className="w-40" />
            </div>
            <button type="button" className="btn-gold px-4 py-2.5" onClick={() => doAct({ type: "deposit", amount: Number(amount) || 0 })}>
              הפקד באוצר ({deposits24.length}/{depositLimit} היום)
            </button>
            <button type="button" className="btn-ghost px-4 py-2.5 font-bold" onClick={() => doAct({ type: "withdraw", amount: Number(amount) || 0 })}>
              משוך מהאוצר
            </button>
            <button type="button" className="btn-gold px-4 py-2.5" disabled={duesRemaining <= 0}
              onClick={() => doAct({ type: "payDues", amount: Number(amount) || duesRemaining })}>
              שלם תשלום שבועי{duesRemaining > 0 ? ` (${fmt(duesRemaining)})` : ""}
            </button>
          </div>
          <ul className="mt-3 list-disc space-y-1 ps-5 text-xs leading-relaxed text-[#b8a888]">
            <li>חבר רגיל: עד 5 הפקדות ב־24 שעות, משיכה עד 50% ממה שהפקיד ב־24 שעות.</li>
            <li>סגן: עד 10 הפקדות, משיכה עד 80% ממה שהפקיד.</li>
            <li>מנהיג: עד 10 הפקדות, משיכה עד 30% מכל מה שנכנס לאוצר ב־24 שעות — גם אם לא הפקיד.</li>
            <li>תשלום שבועי: חבר מרמה 3 — 10,000, וכל רמה +5,000. סגן מרמה 4 — 20,000, וכל רמה +5,000. אי־תשלום מלא מוסיף 10% על החסר ודגל אזהרה 🚩💀; אחרי 3 — יציאה אוטומטית ו־30 יום בלי לחזור.</li>
            <li>בוטים משלמים כל יום שביעית מהתשלום השבועי שלהם (לפי הרמה והדרגה במסדר) ישר לאוצר. בוטים גם עוברים מסדר אחד־אחד כל 15 שעות, ובוט שנכנס למסדר חדש משלם תרומה יומית נוספת תוך 5 שעות מהכניסה. מנהיג בוט משדרג מהאוצר עזרת מסדר ומקומות כשהזהב מספיק.</li>
          </ul>
          <h3 className="mb-1 mt-4 font-bold text-[#ffe58a]">תנועות אחרונות באוצר</h3>
          {clan.treasuryLog.length === 0 && <p className="text-sm text-[#b8a888]">אין תנועות עדיין.</p>}
          <ul className="space-y-1 text-sm">
            {clan.treasuryLog.slice(0, 20).map((e, i) => {
              const visible = e.type === "deposit" || e.type === "entry" || e.type === "dues"
                ? canManage || e.playerId === me.id
                : isLeader || e.playerId === me.id;
              if (!visible) return null;
              return (
                <li key={i} className="flex justify-between gap-2 rounded-lg bg-black/30 px-3 py-1.5">
                  <span>{e.playerName} · {e.type === "deposit" ? "הפקדה" : e.type === "withdraw" ? "משיכה" : e.type === "entry" ? "דמי כניסה" : e.type === "dues" ? "תשלום שבועי" : "מלחמה"}</span>
                  <span className="font-bold">{fmt(e.amount)} זהב · {formatTime(e.at)}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 text-[11px] text-[#b8a888]">רק המנהיג רואה משיכות של כולם. רק מנהיג וסגן רואים הפקדות של כולם.</p>
        </section>
      )}

      {view === "chat" && (
        <section className="panel p-4" aria-label="צ'אט המסדר">
          <div className="max-h-96 space-y-2 overflow-y-auto pe-1">
            {clan.chat.length === 0 && <p className="text-sm text-[#b8a888]">אין הודעות בצ'אט עדיין. כתוב ראשון!</p>}
            {clan.chat.map((m) => (
              <div key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.playerId === me.id ? "bg-[#d4af37]/15" : "bg-black/30"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#ffe58a]">{m.playerName}</span>
                  <span className="text-[11px] text-[#b8a888]">{formatTime(m.at)}</span>
                </div>
                <p className="mt-0.5">{m.text}</p>
                <div className="mt-1 flex gap-2">
                  {canManage && (
                    <button type="button" className="text-xs font-bold text-rose-300" aria-label="מחק הודעת צ'אט"
                      onClick={() => doAct({ type: "deleteChat", chatId: m.id })}>מחק</button>
                  )}
                  {m.playerId !== me.id && (
                    <button type="button" className="text-xs font-bold text-amber-300" aria-label="דווח לאדמין על ההודעה"
                      onClick={() => doAct({ type: "reportChat", chatId: m.id })}>{m.reported ? "דווח ✓" : "דווח לאדמין"}</button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="clan-chat-input">הודעה לצ'אט המסדר</label>
            <input id="clan-chat-input" value={chatText} maxLength={300} onChange={(e) => setChatText(e.target.value)}
              placeholder="כתוב לחברי המסדר…" className="min-w-0 flex-1"
              onKeyDown={(e) => { if (e.key === "Enter" && chatText.trim()) { doAct({ type: "clanChat", text: chatText }); setChatText(""); } }} />
            <button type="button" className="btn-gold flex items-center gap-1 px-4" aria-label="שלח הודעה לצ'אט"
              onClick={() => { if (chatText.trim()) { doAct({ type: "clanChat", text: chatText }); setChatText(""); } }}>
              <MessageSquare className="h-4 w-4" /> שלח
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#b8a888]">רק מנהיג וסגן מוחקים הודעות. אפשר לדווח לאדמין על הודעה פוגענית.</p>
        </section>
      )}

      {view === "war" && (
        <section className="panel p-4" aria-label="מלחמת מסדרים">
          {!war && (
            <>
              <h3 className="font-extrabold text-[#ffe58a]">פתיחת מלחמת מסדרים</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#b8a888]">
                שני המסדרים צריכים לפחות 10 חברים ו־2% עזרת מסדר. הכנה 24 שעות, ואז 3 ימי קרבות:
                קרב אחד לכל חבר כל 12 שעות נגד חבר רנדומלי, כפתור מכת מחץ / הסתערות כל 3 שעות ל־+10% נזק ל־3 שעות.
                המנצח לוקח 20% מאוצר המפסיד ומוריד לו 1% עזרת מסדר. המצטיין מקבל חפץ יקר.
                חיים לא יורדים מהדמות בקרב מלחמה.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {state.clans.filter((c) => c.id !== clan.id).map((c) => {
                  const eligible = clan.memberIds.length >= 10 && c.memberIds.length >= 10 && clan.helpPercent >= 2 && c.helpPercent >= 2 && !c.warId;
                  return (
                    <div key={c.id} className="rounded-lg bg-black/30 p-3">
                      <div className="font-bold">{c.name}</div>
                      <div className="text-xs text-[#b8a888]">{c.memberIds.length} חברים · עזרה {c.helpPercent}% · אוצר {fmt(c.treasury)}</div>
                      <button type="button" className="btn-danger mt-2 w-full py-2 text-sm font-bold"
                        aria-label={`פתח מלחמה נגד ${c.name}`}
                        disabled={!canManage || !eligible}
                        onClick={() => doAct({ type: "declareWar", clanId: c.id })}>
                        {!canManage ? "רק מנהיג/סגן פותחים מלחמה" : eligible ? "פתח מלחמה ⚔️" : "לא עומד בתנאים"}
                      </button>
                    </div>
                  );
                })}
              </div>
              {(clan.memberIds.length < 10 || clan.helpPercent < 2) && (
                <p className="mt-2 text-sm font-bold text-amber-300">
                  המסדר שלך: {clan.memberIds.length}/10 חברים, עזרה {clan.helpPercent}%/2% — הזמן חברים ושדרג עזרה מהאוצר.
                </p>
              )}
            </>
          )}
          {war && opponentClan && (
            <>
              <h3 className="text-center font-extrabold text-[#ffe58a]">{clan.name} ⚔️ {opponentClan.name}</h3>
              <p className="mt-1 text-center text-sm text-[#b8a888]">
                {now < war.battleStartsAt
                  ? `הכנה: הקרבות מתחילים בעוד ${countdown(war.battleStartsAt - now)}`
                  : `המלחמה מסתיימת בעוד ${countdown(war.endsAt - now)}`}
              </p>
              {(() => {
                const total = (c: Clan) => c.memberIds.reduce((s, id) => s + (war.damage[id] ?? 0), 0);
                return (
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg bg-emerald-500/15 p-3"><div className="font-bold">{clan.name}</div><div className="text-2xl font-extrabold">{fmt(total(clan))}</div><div className="text-xs text-[#b8a888]">נזק כולל</div></div>
                    <div className="rounded-lg bg-rose-500/15 p-3"><div className="font-bold">{opponentClan.name}</div><div className="text-2xl font-extrabold">{fmt(total(opponentClan))}</div><div className="text-xs text-[#b8a888]">נזק כולל</div></div>
                  </div>
                );
              })()}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" className="btn-jelly-red py-3 font-extrabold"
                  disabled={now < war.battleStartsAt || now - (war.lastBattleAt[me.id] ?? 0) < 12 * HOUR}
                  onClick={() => doAct({ type: "warBattle" })}>
                  <span className="relative z-10">{now < war.battleStartsAt ? "בהכנה…" : now - (war.lastBattleAt[me.id] ?? 0) < 12 * HOUR ? `קרב הבא בעוד ${countdown((war.lastBattleAt[me.id] ?? 0) + 12 * HOUR - now)}` : "תקוף ⚔️"}</span>
                </button>
                <button type="button" className="btn-gold py-3"
                  disabled={now < war.battleStartsAt || now - (war.lastTickleAt[me.id] ?? 0) < 3 * HOUR}
                  onClick={() => doAct({ type: "warTickle" })}>
                  {now - (war.lastTickleAt[me.id] ?? 0) < 3 * HOUR && now >= war.battleStartsAt
                    ? `מכת מחץ בעוד ${countdown((war.lastTickleAt[me.id] ?? 0) + 3 * HOUR - now)}`
                    : "מכת מחץ / הסתערות ⚔️ +10% נזק"}
                </button>
              </div>
              {(war.tickleUntil[me.id] ?? 0) > now && <p className="mt-1 text-center text-sm font-bold text-[#ffe58a]">מכת מחץ / הסתערות פעילה עוד {countdown((war.tickleUntil[me.id] ?? 0) - now)}</p>}
              <h4 className="mb-1 mt-4 font-bold text-[#ffe58a]">נזק לפי חברי המסדר</h4>
              <ul className="space-y-1 text-sm">
                {clan.memberIds
                  .map((id) => ({ member: playerById(id), damage: war.damage[id] ?? 0 }))
                  .sort((a, b) => b.damage - a.damage)
                  .map(({ member, damage }) => member && (
                    <li key={member.id} className="flex justify-between rounded-lg bg-black/30 px-3 py-1.5">
                      <span>{member.name}{member.id === me.id ? " (אתה)" : ""}</span>
                      <b>{fmt(damage)} נזק</b>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function RoyalPage({ state, me, now, doAct }: {
  state: GameState; me: Player; now: number; doAct: (p: ActPayload) => void;
}) {
  const premium = me.premiumUntil > now;
  const [confirmAccount, setConfirmAccount] = useState<"amigo" | "tiger" | null>(null);
  // Live season-end timer (ticks every second with `now`): days/hours/minutes/seconds.
  const seasonRemainMs = Math.max(0, state.seasonEndsAt - now);
  const seasonTimerUnits = [
    { value: String(Math.floor(seasonRemainMs / DAY)), label: "ימים" },
    { value: String(Math.floor((seasonRemainMs % DAY) / HOUR)).padStart(2, "0"), label: "שעות" },
    { value: String(Math.floor((seasonRemainMs % HOUR) / 60_000)).padStart(2, "0"), label: "דקות" },
    { value: String(Math.floor((seasonRemainMs % 60_000) / 1000)).padStart(2, "0"), label: "שניות" },
  ];
  return (
    <div className="space-y-4">
      <section className="panel panel-gold overflow-hidden">
        <div className="p-4 text-center sm:p-5">
          <h2>
            <img src={ROYAL_TITLE_IMAGE} alt="היכל המלוכה" className="mx-auto w-full max-w-[560px] object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]" draggable={false} />
          </h2>
          <p className="mt-2 text-sm font-bold text-[#ffe58a]">סוף עונה {state.season} בעוד</p>
          <div className="season-timer" role="timer"
            aria-label={`סוף עונה ${state.season} בעוד ${seasonTimerUnits[0]?.value} ימים, ${seasonTimerUnits[1]?.value} שעות, ${seasonTimerUnits[2]?.value} דקות ו־${seasonTimerUnits[3]?.value} שניות`}>
            {seasonTimerUnits.map((unit) => (
              <span key={unit.label} className="season-timer-unit">
                <b className="season-timer-value tabular-nums" dir="ltr">{unit.value}</b>
                <span className="season-timer-label">{unit.label}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="panel p-4" aria-label="חשבון פרימיום">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2.5 font-extrabold text-[#ffe58a]">
            <img src={ACCOUNT_ICONS.premium} alt="אייקון חשבון פרימיום" className="h-14 w-14 object-contain drop-shadow-[0_4px_12px_rgba(56,189,248,0.6)]" draggable={false} />
            חשבון פרימיום · 20 יום
          </h3>
          {premium && (
            <span className="badge-ornate bg-sky-500/25 px-3 py-1 font-extrabold text-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.8)]">
              פעיל · נותרו {Math.ceil((me.premiumUntil - now) / DAY)} ימים
            </span>
          )}
        </div>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
          <li>+30 נקודות משימה בכל שעה</li>
          <li>מאנה כפולה בכל שעה</li>
          <li>שיקוי חיים כל 10 דקות במקום 30</li>
          <li>שם זהוב יפה וזוהר בכל מקום במשחק — זה החשבון היחיד ששחקנים אחרים רואים</li>
        </ul>
        <button type="button" className="btn-gold account-activate-btn mt-3"
          aria-label={me.premiumTokens > 0 ? `הפעל פרימיום מאסימון, יש לך ${me.premiumTokens}` : `הפעל פרימיום תמורת 2,000 אבני אודם, יש לך ${fmt(me.rubies)}`}
          disabled={me.premiumTokens <= 0 && me.rubies < 2000}
          onClick={() => doAct({ type: "activatePremium" })}>
          <span className="account-activate-label">
            <img src={ACCOUNT_ICONS.premium} alt="" aria-hidden className="h-8 w-8 object-contain" draggable={false} />
            <span className="whitespace-nowrap">הפעל פרימיום</span>
          </span>
          {me.premiumTokens > 0 ? (
            <span className="account-price">
              <span className="account-price-line">מאסימון</span>
              <span className="account-price-line">יש לך {me.premiumTokens}</span>
            </span>
          ) : (
            <AccountPriceLines price={2000} have={me.rubies} />
          )}
        </button>
      </section>

      <section className="panel p-4" aria-label="חשבון אמיגו">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2.5 font-extrabold text-emerald-300">
            <img src={ACCOUNT_ICONS.amigo} alt="אייקון חשבון אמיגו" className="h-14 w-14 object-contain drop-shadow-[0_4px_12px_rgba(52,211,153,0.6)]" draggable={false} />
            חשבון אמיגו · 20 יום
          </h3>
          {me.amigoUntil > now && (
            <span className="badge-ornate bg-emerald-500/25 px-3 py-1 font-extrabold text-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.8)]">
              פעיל · נותרו {Math.ceil((me.amigoUntil - now) / DAY)} ימים
            </span>
          )}
        </div>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
          <li>האמיגו עושה עד {AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה, גם כשאתה לא מחובר — רק אם יש לך לפחות {AMIGO_AUTO_QUEST_MIN_HP_PCT}% נקודות חיים</li>
          <li>אם עשית {AMIGO_MANUAL_QUESTS_PER_HOUR} משימות ידניות בתוך שעה אחת, האמיגו יעשה {AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה הבאה, לא משלים מספר משימות מהשעה הקודמת</li>
          <li>אחרי כל {AMIGO_POTION_EVERY_QUESTS} משימות אוטומטיות, אם אתה עם {AMIGO_POTION_HP_PCT}% נקודות חיים או פחות — המערכת ממלאה לך נקודות חיים עם שיקוי שהמערכת קונה לפי הרמה שלך</li>
          <li>גם אם תותקף והחיים ירדו ל־{AMIGO_POTION_HP_PCT}% או פחות — המערכת ממלאה לך חיים עם שיקוי לפי הרמה שלך</li>
          <li>בין שיקוי לשיקוי מחכים {AMIGO_POTION_WAIT_PREMIUM_MS / 60_000} דקות עם פרימיום ו־{AMIGO_POTION_WAIT_MS / 60_000} דקות בלי פרימיום: אם כבר קיבלת שיקוי בתוך זמן ההמתנה, המילוי יהיה מיד כשזמן ההמתנה ייגמר, אם החיים עדיין יהיו ב־{AMIGO_POTION_HP_PCT}% או פחות</li>
          <li>כשיש פחות מ־{AMIGO_AUTO_QUEST_MIN_HP_PCT}% נקודות חיים האמיגו לא עושה משימות אוטומטיות, עד שהחיים חוזרים ל־{AMIGO_AUTO_QUEST_MIN_HP_PCT}% לפחות</li>
          <li>אמיגו נותן {AMIGO_QUEST_POINTS_PER_HOUR} נקודות משימה בשעה, במקום +15 הרגיל</li>
          <li>אפשר להפעיל רק כשיש לפחות {fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה, ואי אפשר לרדת מתחת ל־{fmt(AMIGO_QUEST_POINTS_FLOOR)} כל עוד האמיגו פעיל</li>
          <li>בזמן שאמיגו פעיל אי אפשר להפעיל את הקסם בלתי נראה</li>
          <li>שחקנים אחרים לא רואים שיש לך אמיגו</li>
        </ul>
        <p className="mt-2 text-sm font-bold">
          נקודות משימה כרגע: {fmt(me.questPoints)} / {fmt(AMIGO_QUEST_POINTS_FLOOR)} נדרשות
        </p>
        <button type="button" className="btn-gold account-activate-btn mt-3"
          aria-label={`הפעל אמיגו תמורת ${fmt(AMIGO_PRICE_RUBIES)} אבני אודם, יש לך ${fmt(me.rubies)}`}
          disabled={me.rubies < AMIGO_PRICE_RUBIES || me.questPoints < AMIGO_QUEST_POINTS_FLOOR}
          onClick={() => setConfirmAccount("amigo")}>
          <span className="account-activate-label">
            <img src={ACCOUNT_ICONS.amigo} alt="" aria-hidden className="h-8 w-8 object-contain" draggable={false} />
            <span className="whitespace-nowrap">הפעל אמיגו</span>
          </span>
          <AccountPriceLines price={AMIGO_PRICE_RUBIES} have={me.rubies} />
        </button>
      </section>

      <section className="panel p-4" aria-label="חשבון נמר">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2.5 font-extrabold text-orange-300">
            <img src={ACCOUNT_ICONS.tiger} alt="אייקון חשבון נמר" className="h-14 w-14 object-contain drop-shadow-[0_4px_12px_rgba(249,115,22,0.6)]" draggable={false} />
            חשבון נמר · {TIGER_DAYS} ימים
          </h3>
          {me.tigerUntil > now && (
            <span className="badge-ornate bg-orange-500/25 px-3 py-1 font-extrabold text-orange-300 shadow-[0_0_16px_rgba(249,115,22,0.8)]">
              פעיל · נותרו {Math.ceil((me.tigerUntil - now) / DAY)} ימים
            </span>
          )}
        </div>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
          <li>נפתח ברמה {TIGER_UNLOCK_LEVEL}</li>
          <li>הנמר מצטרף למשימות ולקרבות, בהתקפה ובהגנה — אבל לא למלחמות מסדר</li>
          <li>עד 2 מכות נוספות של 200% מכוחך: מיד אחרי המכה השנייה והרביעית שלך, כל עוד אף אחד לא נכנע</li>
          <li>אם יש גם חשבון אמיגו, הנמר מצטרף למשימות האוטומטיות עד סיום חשבון הנמר</li>
          <li>שחקנים אחרים לא רואים שיש לך נמר</li>
        </ul>
        {me.level < TIGER_UNLOCK_LEVEL && (
          <p className="mt-2 text-sm font-bold text-amber-300">
            🔒 נפתח ברמה {TIGER_UNLOCK_LEVEL} — אתה ברמה {me.level}. עוד {TIGER_UNLOCK_LEVEL - me.level} רמות.
          </p>
        )}
        <button type="button" className="btn-gold account-activate-btn mt-3"
          aria-label={`הפעל נמר תמורת ${fmt(TIGER_PRICE_RUBIES)} אבני אודם, יש לך ${fmt(me.rubies)}`}
          disabled={me.level < TIGER_UNLOCK_LEVEL || me.rubies < TIGER_PRICE_RUBIES}
          onClick={() => setConfirmAccount("tiger")}>
          <span className="account-activate-label">
            <img src={ACCOUNT_ICONS.tiger} alt="" aria-hidden className="h-8 w-8 object-contain" draggable={false} />
            <span className="whitespace-nowrap">הפעל נמר</span>
          </span>
          <AccountPriceLines price={TIGER_PRICE_RUBIES} have={me.rubies} />
        </button>
      </section>

      {confirmAccount === "amigo" && (
        <TripleConfirm
          title="הפעלת חשבון אמיגו 🤝"
          body={`אמיגו ל־20 יום תמורת ${fmt(AMIGO_PRICE_RUBIES)} אבני אודם. האמיגו יעשה עד ${AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה, רק אם יש לך לפחות ${AMIGO_AUTO_QUEST_MIN_HP_PCT}% נקודות חיים. אמיגו נותן ${AMIGO_QUEST_POINTS_PER_HOUR} נקודות משימה בשעה, במקום +15 הרגיל. אם עשית ${AMIGO_MANUAL_QUESTS_PER_HOUR} משימות ידניות בתוך שעה אחת, האמיגו יעשה ${AMIGO_QUESTS_PER_HOUR} משימות אוטומטיות בשעה הבאה, לא משלים מספר משימות מהשעה הקודמת. אי אפשר יהיה לרדת מתחת ל־${fmt(AMIGO_QUEST_POINTS_FLOOR)} נקודות משימה כל עוד הוא פעיל. לאשר? לחץ ״כן, אני רוצה״ 3 פעמים, או ״לא, אני מבטל״ פעם אחת.`}
          yesLabel="כן, אני רוצה"
          onCancel={() => setConfirmAccount(null)}
          onYes={() => {
            doAct({ type: "activateAmigo" });
            setConfirmAccount(null);
          }}
        />
      )}
      {confirmAccount === "tiger" && (
        <TripleConfirm
          title="הפעלת חשבון נמר 🐅"
          body={`נמר ל־${TIGER_DAYS} ימים תמורת ${fmt(TIGER_PRICE_RUBIES)} אבני אודם. הנמר יוסיף עד 2 מכות של 200% מכוחך במשימות ובקרבות (לא במלחמות מסדר). לאשר? לחץ ״כן, אני רוצה״ 3 פעמים, או ״לא, אני מבטל״ פעם אחת.`}
          yesLabel="כן, אני רוצה"
          onCancel={() => setConfirmAccount(null)}
          onYes={() => {
            doAct({ type: "activateTiger" });
            setConfirmAccount(null);
          }}
        />
      )}

    </div>
  );
}

// Rank number with a laurel wreath for the top three (Raviv's ranking
// reference, 2026-12-24): 1 gold with a shiny gold crown above the
// number (2026-12-25), 2 silver, 3 bronze, the rest a plain number.
// Used by both the player and the clan ranking tables.
function RankBadge({ rank }: { rank: number }) {
  if (rank > 3) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center text-lg font-extrabold text-[#e8dfc8]"
        aria-label={`מקום ${rank}`}>{rank}</span>
    );
  }
  const color = rank === 1 ? "#f2c94c" : rank === 2 ? "#c7d2e0" : "#d08a4e";
  const dark = rank === 1 ? "#8a6414" : rank === 2 ? "#5b6b80" : "#7a4a1e";
  const leaves: { x: number; y: number; rot: number }[] = [];
  for (const side of [0, 1]) {
    for (let t = 0; t < 6; t++) {
      const deg = side === 0 ? 218 - t * 24 : -38 + t * 24;
      const rad = (deg * Math.PI) / 180;
      leaves.push({
        x: 24 + 15.5 * Math.cos(rad),
        y: 28 + 15.5 * Math.sin(rad),
        rot: deg + (side === 0 ? -18 : 18),
      });
    }
  }
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center" aria-label={`מקום ${rank}`}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 h-full w-full" aria-hidden="true"
        style={{ filter: `drop-shadow(0 0 5px ${color}66) drop-shadow(0 2px 3px rgba(0,0,0,0.7))` }}>
        {leaves.map((leaf, idx) => (
          <ellipse key={idx} cx={leaf.x} cy={leaf.y} rx="2.4" ry="5.2"
            transform={`rotate(${leaf.rot} ${leaf.x} ${leaf.y})`}
            fill={color} stroke={dark} strokeWidth="0.7" />
        ))}
        {rank === 1 && (
          <g style={{ filter: "drop-shadow(0 0 4px rgba(255,213,79,0.9))" }}>
            <defs>
              <linearGradient id="rank-crown-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff6c4" />
                <stop offset="0.35" stopColor="#ffd94d" />
                <stop offset="0.72" stopColor="#e8a91c" />
                <stop offset="1" stopColor="#9a6a0d" />
              </linearGradient>
              <radialGradient id="rank-crown-orb" cx="0.35" cy="0.3" r="0.9">
                <stop offset="0" stopColor="#fffbe0" />
                <stop offset="0.55" stopColor="#ffe58a" />
                <stop offset="1" stopColor="#c98a12" />
              </radialGradient>
              <linearGradient id="rank-crown-sheen" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
                <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.75" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              <clipPath id="rank-crown-clip">
                <path d="M15,14.2 L16.2,5.2 L20.6,10.2 L24,4 L27.4,10.2 L31.8,5.2 L33,14.2 Z" />
                <rect x="15" y="14.2" width="18" height="3" rx="1" />
              </clipPath>
            </defs>
            {/* Crown body and base band */}
            <path d="M15,14.2 L16.2,5.2 L20.6,10.2 L24,4 L27.4,10.2 L31.8,5.2 L33,14.2 Z"
              fill="url(#rank-crown-gold)" stroke="#7a5208" strokeWidth="0.8" strokeLinejoin="round" />
            <rect x="15" y="14.2" width="18" height="3" rx="1"
              fill="url(#rank-crown-gold)" stroke="#7a5208" strokeWidth="0.8" />
            {/* Jewels: red center diamond, blue side gems, band studs */}
            <polygon points="24,9.6 25.6,11.6 24,13.6 22.4,11.6"
              fill="#e11d48" stroke="#7f1d2d" strokeWidth="0.5" strokeLinejoin="round" />
            <circle cx="23.5" cy="10.9" r="0.45" fill="#ffffff" opacity="0.9" />
            <circle cx="18.6" cy="12.2" r="1.25" fill="#2563eb" stroke="#172554" strokeWidth="0.5" />
            <circle cx="29.4" cy="12.2" r="1.25" fill="#2563eb" stroke="#172554" strokeWidth="0.5" />
            <circle cx="18.2" cy="11.8" r="0.35" fill="#ffffff" opacity="0.9" />
            <circle cx="29" cy="11.8" r="0.35" fill="#ffffff" opacity="0.9" />
            <circle cx="19.5" cy="15.7" r="0.8" fill="#fff3b0" stroke="#7a5208" strokeWidth="0.4" />
            <circle cx="24" cy="15.7" r="0.8" fill="#e11d48" stroke="#7f1d2d" strokeWidth="0.4" />
            <circle cx="28.5" cy="15.7" r="0.8" fill="#fff3b0" stroke="#7a5208" strokeWidth="0.4" />
            {/* Orbs on the spike tips */}
            <circle cx="16.2" cy="4.4" r="1.7" fill="url(#rank-crown-orb)" stroke="#7a5208" strokeWidth="0.6" />
            <circle cx="24" cy="3.1" r="2" fill="url(#rank-crown-orb)" stroke="#7a5208" strokeWidth="0.6" />
            <circle cx="31.8" cy="4.4" r="1.7" fill="url(#rank-crown-orb)" stroke="#7a5208" strokeWidth="0.6" />
            {/* A gleam of light sweeping across the crown */}
            <g clipPath="url(#rank-crown-clip)">
              <rect x="10" y="0" width="9" height="19" fill="url(#rank-crown-sheen)"
                transform="skewX(-18)">
                <animateTransform attributeName="transform" type="translate"
                  values="-22 0; 26 0; 26 0" keyTimes="0; 0.32; 1"
                  dur="3.4s" repeatCount="indefinite" additive="sum" />
              </rect>
            </g>
          </g>
        )}
      </svg>
      <span className={`relative font-extrabold ${rank === 1 ? "mt-3 text-base" : "text-lg"}`}
        style={{ color, textShadow: "0 2px 4px rgba(0,0,0,0.85)" }}>{rank}</span>
    </span>
  );
}

function RankingPage({ state, me, now, doAct }: {
  state: GameState; me: Player; now: number; doAct: (p: ActPayload) => void;
}) {
  const [sort, setSort] = useState<"power" | "wins" | "clanPower" | "clanMembers">("power");
  const [card, setCard] = useState<Player | null>(null);
  const [cardItem, setCardItem] = useState<Item | null>(null);
  const [clanProfileId, setClanProfileId] = useState<string | null>(null);
  const [confirmJoin, setConfirmJoin] = useState<Clan | null>(null);
  const [messageText, setMessageText] = useState("");
  const clanProfile = clanProfileId ? state.clans.find((c) => c.id === clanProfileId) ?? null : null;
  // Every player/clan name in the ranking tables is clickable (Raviv,
  // 2026-12-25): a player name opens that player's card, a clan name
  // opens the clan profile. Other players' cards still open only from
  // level 3, exactly like the כרטיס button; your own card always opens.
  const canViewCard = (p: Player) => p.id === me.id || me.level >= 3;
  const openPlayerCard = (p: Player) => {
    if (!canViewCard(p)) return;
    setClanProfileId(null);
    setCardItem(null);
    setCard(p);
  };
  const openClanProfile = (clanId: string | null | undefined) => {
    if (!clanId) return;
    setCard(null);
    setCardItem(null);
    setClanProfileId(clanId);
  };
  const clanName = (p: Player) => state.clans.find((c) => c.id === p.clanId)?.name ?? "—";
  const clanHelp = (p: Player) => state.clans.find((c) => c.id === p.clanId)?.helpPercent ?? 0;
  const ranked = [...state.players].sort((a, b) =>
    sort === "power"
      ? effectiveStats(b, clanHelp(b)).totalPower - effectiveStats(a, clanHelp(a)).totalPower
      : b.wins - a.wins || effectiveStats(b, clanHelp(b)).totalPower - effectiveStats(a, clanHelp(a)).totalPower);
  const attackCooldown = now - me.lastAttackAt < 5 * 60_000;
  // Why this player cannot be attacked right now (null = attackable),
  // mirroring the server rules so the reason is always visible.
  const attackBlockReason = (p: Player): string | null => {
    if (p.id === me.id) return "זה אתה";
    if (now < ATTACKS_OPEN_AT) {
      return `התקיפות נפתחות ב־19:05 שעון ישראל (נותרו ${Math.ceil((ATTACKS_OPEN_AT - now) / 60_000)} דקות) — עד אז הבוטים קונים חפצים בזהב שצברו`;
    }
    if (p.level < me.level - 2 || p.level > me.level + 5) {
      return `מחוץ לטווח הרמות — אפשר לתקוף רמה ${Math.max(1, me.level - 2)} עד ${me.level + 5}, והוא ברמה ${p.level}`;
    }
    if (me.clanId && me.clanId === p.clanId) return "חבר מסדר";
    if (p.formerClanId && me.clanId === p.formerClanId && p.formerClanUntil > now) {
      return `חבר מסדר לשעבר (הגנת 10 שעות, נותרו כ־${Math.ceil((p.formerClanUntil - now) / HOUR)} שעות)`;
    }
    if (me.formerClanId && p.clanId === me.formerClanId && me.formerClanUntil > now) {
      return `חבר מסדר לשעבר (הגנת 10 שעות, נותרו כ־${Math.ceil((me.formerClanUntil - now) / HOUR)} שעות)`;
    }
    // Beginner protection is only 3 successful quests — no 24-hour window.
    if (p.questsWon < 3) {
      return `הגנת מתחילים — אפשר לתקוף אחרי 3 משימות מוצלחות (עשה ${p.questsWon}/3)`;
    }
    if (p.spells.invisible.until > now) return "בלתי נראה";
    // Same-target 12-hour limit is the specific, longer block for a
    // player I already attacked, so it shows before the 2-hour defense.
    const sameTargetBlock = attackLimitBlock(me, p.id, now);
    if (sameTargetBlock?.kind === "sameTarget") {
      return `כבר תקפת אותו — אפשר לתקוף שוב רק אחרי 12 שעות מהתקיפה האחרונה עליו (נותרו ${countdown(sameTargetBlock.until - now)})`;
    }
    if (p.lastAttackedAt && now - p.lastAttackedAt < 2 * HOUR) {
      return `הגנת שעתיים מתקיפה קודמת (נותרו ${Math.ceil((2 * HOUR - (now - p.lastAttackedAt)) / 60_000)} דקות)`;
    }
    if (me.activeExpedition) return "אתה במסע — אי אפשר לתקוף עד סיום או ביטול המסע";
    if (me.activeQuest) return "אתה במשימה פעילה";
    if (me.hp <= 1) return "אתה על נקודת חיים אחת — קח שיקוי לפני תקיפה";
    if (me.spells.invisible.until > now) return "אתה בלתי נראה — אי אפשר לתקוף בזמן הקסם";
    // Hourly attack limit: at most 2 players per hour.
    const limitBlock = attackLimitBlock(me, p.id, now);
    if (limitBlock?.kind === "hourly") {
      return `אפשר לתקוף רק 2 שחקנים בשעה, וכבר תקפת 2 (אפשר שוב בעוד ${countdown(limitBlock.until - now)})`;
    }
    if (attackCooldown) return `המתנה של 5 דקות אחרי תקיפה (נותרו ${countdown(me.lastAttackAt + 5 * 60_000 - now)})`;
    return null;
  };
  const hourlyBlock = attackLimitBlock(me, "", now);
  const hourlyBlockedUntil = hourlyBlock?.kind === "hourly" ? hourlyBlock.until : 0;
  const canAttack = (p: Player) => attackBlockReason(p) === null;

  return (
    <div className="space-y-4">
      <section className="rank-hero">
        <img src={AUTH_HERO_IMAGE} alt="" aria-hidden="true" className="rank-hero-bg" />
        <div className="rank-hero-shade" aria-hidden="true" />
        <div className="relative px-4 pb-4 pt-5">
        <h2 className="text-center text-lg font-extrabold text-[#ffe58a] [text-shadow:0_2px_8px_rgba(0,0,0,0.95)]">עמוד דירוג</h2>
        <div className="mx-auto mt-4 flex w-full max-w-[340px] flex-col gap-2.5 px-2">
          {([
            { id: "power", label: "כוח כללי", aria: "דירוג לפי כוח כללי" },
            { id: "wins", label: "ניצחונות (מול שחקנים)", aria: "דירוג לפי ניצחונות" },
            { id: "clanPower", label: "מסדרים לפי כוח", aria: "דירוג מסדרים לפי כוח" },
            { id: "clanMembers", label: "מסדרים לפי חברים", aria: "דירוג מסדרים לפי חברים" },
          ] as const).map((opt) => (
            <button key={opt.id} type="button" aria-label={opt.aria} aria-pressed={sort === opt.id}
              className={`rank-filter-btn ${sort === opt.id ? "rank-filter-btn-active" : ""}`}
              onClick={() => setSort(opt.id)}>
              <span className="rank-filter-gem rank-filter-gem-start" aria-hidden="true" />
              <span className="rank-filter-gem rank-filter-gem-end" aria-hidden="true" />
              {sort === opt.id && <span className="rank-filter-pointer" aria-hidden="true" />}
              <span className="relative z-10">{opt.label}</span>
            </button>
          ))}
        </div>
        <p className="mx-auto mt-3 max-w-[520px] text-center text-xs text-[#d8c9a3] [text-shadow:0_1px_6px_rgba(0,0,0,0.95)]">
          ברירת מחדל: כוח כללי (התקפה + הגנה + כישוף אלמנטים מהחפצים ÷ 2).
          אפשר לתקוף 5 רמות למעלה ו־2 רמות למטה — אתה ברמה {me.level}, אז מרמה {Math.max(1, me.level - 2)} עד {me.level + 5}.
          {me.level < 3 && " כרטיסי שחקנים אחרים נפתחים מרמה 3."}
          {" "}לחיצה על שם שחקן פותחת את כרטיס השחקן, ולחיצה על שם מסדר פותחת את פרופיל המסדר.
        </p>
        {now < ATTACKS_OPEN_AT && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/20 px-3 py-2 font-bold text-amber-200">
            <Timer className="h-5 w-5" />
            <span>התקיפות נפתחות ב־19:05 שעון ישראל — בעוד {countdown(ATTACKS_OPEN_AT - now)}. עד אז הבוטים קונים חפצים בזהב שצברו.</span>
          </div>
        )}
        {attackCooldown && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/20 px-3 py-2 font-bold text-amber-200">
            <Timer className="h-5 w-5" />
            <span>אחרי תקיפת שחקן מחכים 5 דקות לפני תקיפה נוספת או משימה. נותרו {countdown(me.lastAttackAt + 5 * 60_000 - now)}.</span>
            <button type="button" className="btn-gold px-3 py-1.5 text-sm" aria-label="סיים את זמן ההמתנה ב־1 אבן אודם"
              onClick={() => doAct({ type: "skipCooldown" })}>
              סיים זמן · 1 אבן אודם
            </button>
          </div>
        )}
        {hourlyBlockedUntil > now && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/20 px-3 py-2 font-bold text-amber-200">
            <Timer className="h-5 w-5" />
            <span>אפשר לתקוף רק 2 שחקנים בשעה, וכבר תקפת 2. אפשר לתקוף שוב בעוד {countdown(hourlyBlockedUntil - now)}.</span>
          </div>
        )}
        </div>
      </section>

      {(sort === "clanPower" || sort === "clanMembers") && (
        <section className="rank-table" aria-label="דירוג מסדרים">
          <div className="rank-table-head grid-cols-[2.5rem_1fr_auto]">
            <span>מסדר</span><span>פרטים</span><span className="text-left">כוח מסדר</span>
          </div>
          {state.clans.length === 0 && <p className="p-5 text-center text-[#b8a888]">עדיין אין מסדרים בממלכה.</p>}
          <ul>
            {[...state.clans]
              .sort((a, b) => sort === "clanPower"
                ? clanPower(state, b) - clanPower(state, a)
                : b.memberIds.length - a.memberIds.length || clanPower(state, b) - clanPower(state, a))
              .map((c, i) => {
                const leader = state.players.find((pl) => pl.id === c.leaderId) ?? null;
                const leaderName = leader?.name ?? "—";
                const clanTextCls = c.name.length > 22 ? "text-[11.5px]" : c.name.length > 17 ? "text-[13px]" : "text-[15px]";
                const leaderTextCls = leaderName.length > 22 ? "text-[10.5px]" : leaderName.length > 17 ? "text-[11.5px]" : "text-[13px]";
                return (
                <li key={c.id} className={`rank-row grid-cols-[2.5rem_1fr_auto] ${me.clanId === c.id ? "rank-row-me" : ""}`}>
                  <RankBadge rank={i + 1} />
                  <span className="min-w-0">
                    {/* Leader name always sits on its own line under
                        the clan name, in both clan rankings (Raviv,
                        2026-12-25). */}
                    <span className="flex flex-col items-start">
                      <span className="flex flex-wrap items-baseline gap-x-1">
                        <button type="button" aria-label={`פרופיל מסדר ${c.name}`}
                          className={`rank-name-link shrink-0 whitespace-nowrap ${clanTextCls} font-extrabold leading-snug text-[#c084fc] [text-shadow:0_1px_5px_rgba(168,85,247,0.45)]`}
                          onClick={() => openClanProfile(c.id)}>{c.name}</button>
                        {me.clanId === c.id && <span className="text-[11px] font-bold text-[#ffe58a]">(המסדר שלך)</span>}
                      </span>
                      <span className={`${leaderTextCls} shrink-0 whitespace-nowrap font-bold leading-snug text-[#fb7185]`}>
                        מנהיג:{" "}
                        {leader && canViewCard(leader) ? (
                          <button type="button" aria-label={`פתח את כרטיס השחקן ${leader.name}`}
                            className="rank-name-link font-bold leading-snug text-[#fb7185]"
                            onClick={() => openPlayerCard(leader)}>{leaderName}</button>
                        ) : leaderName}
                      </span>
                    </span>
                    <span className="mt-0.5 flex flex-nowrap items-center gap-x-1 whitespace-nowrap text-[11.5px] text-[#cbbfa3]">
                      <span>{c.memberIds.length} חברים · עזרה {c.helpPercent}% · דמי כניסה {fmt(c.entryFee)}</span>
                      <span role="img" aria-label="זהב" className="text-[13px] leading-none">💰</span>
                    </span>
                  </span>
                  {/* Clan power sits high in the row, clear of the
                      details line below it, with a wide gap between
                      "כוח" and the number so bigger numbers have room
                      to grow (Raviv, 2026-12-25). */}
                  <span className="flex items-baseline gap-5 self-start whitespace-nowrap pt-0.5">
                    <span className="text-[15px] font-extrabold text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.9)]">כוח</span>
                    <span className="text-[20px] font-extrabold leading-none tabular-nums text-[#f59e0b] [text-shadow:0_1px_6px_rgba(245,158,11,0.45)]">{fmt(clanPower(state, c))}</span>
                  </span>
                </li>
                );
              })}
          </ul>
        </section>
      )}

      {(sort === "power" || sort === "wins") && (
      <section className="rank-table" aria-label="טבלת דירוג">
        <div className="rank-table-head grid-cols-[2.5rem_1fr_auto]">
          <span>#</span><span>שם</span><span className="text-left">פעולה</span>
        </div>
        <ul>
          {ranked.map((p, i) => {
            const medal = [...MEDAL_THRESHOLDS].reverse().find((t) => p.wins >= t);
            const isMe = p.id === me.id;
            return (
              <li key={p.id} className={`rank-row grid-cols-[2.5rem_1fr_auto] ${isMe ? "rank-row-me" : ""}`}>
                <RankBadge rank={i + 1} />
                <span className="flex min-w-0 items-center gap-2">
                  <img src={CLASS_IMAGES[p.classId]} alt="" className="h-9 w-9 shrink-0 rounded-full border-2 border-[#a87c1e] object-cover object-top shadow-[0_0_10px_rgba(212,175,55,0.35)]" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      {canViewCard(p) ? (
                        <button type="button" aria-label={`פתח את כרטיס השחקן ${p.name}`}
                          className={`rank-name-link min-w-0 break-words text-start text-[15px] font-extrabold leading-snug text-white ${p.premiumUntil > now ? "gold-name" : ""}`}
                          onClick={() => openPlayerCard(p)}>
                          {p.name}
                          {isMe && <span className="text-[#ffe58a]"> (אתה)</span>}
                        </button>
                      ) : (
                        <span className={`min-w-0 break-words text-start text-[15px] font-extrabold leading-snug text-white ${p.premiumUntil > now ? "gold-name" : ""}`}>
                          {p.name}
                          {isMe && <span className="text-[#ffe58a]"> (אתה)</span>}
                        </span>
                      )}
                      {medal && <img src={MEDAL_IMAGES[medal]} alt={`מדליית ${fmt(medal)} ניצחונות`} title={`${fmt(medal)} ניצחונות`} className="h-6 w-6 shrink-0 object-contain" />}
                    </span>
                    {p.clanId && (
                      <button type="button" aria-label={`פרופיל מסדר ${clanName(p)}`}
                        className="rank-name-link inline-block max-w-full min-w-0 break-words align-top text-start text-[13.5px] font-extrabold leading-snug text-[#c084fc] [text-shadow:0_1px_5px_rgba(168,85,247,0.45)]"
                        onClick={() => openClanProfile(p.clanId)}>{clanName(p)}</button>
                    )}
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-[#cbbfa3]">
                      רמה {p.level} · כוח {fmt(effectiveStats(p, clanHelp(p)).totalPower)} ·{" "}
                      <span dir="ltr">{fmt(p.wins)}W/{fmt(p.losses)}L</span>
                    </span>
                    {p.activeExpedition && p.activeExpedition.endsAt > now && (
                      <span className="block text-[11.5px] font-bold leading-snug text-[#f5b942]">🧭 במסע — אפשר לתקוף, הוא לא תוקף בחזרה</span>
                    )}
                    {!isMe && attackBlockReason(p) && (
                      <span className="block text-[11.5px] font-bold leading-snug text-[#f5b942]">אי אפשר לתקוף: {attackBlockReason(p)}</span>
                    )}
                  </span>
                </span>
                <span className="flex w-[3.6rem] shrink-0 flex-col gap-1.5">
                  {me.level >= 3 && !isMe && (
                    <button type="button" className="rank-action-btn w-full" aria-label={`כרטיס שחקן ${p.name}`}
                      onClick={() => setCard(p)}><span className="relative z-10">כרטיס</span></button>
                  )}
                  {!isMe && (
                    <button type="button" className="rank-action-btn w-full" aria-label={`תקוף את ${p.name}`}
                      title={attackBlockReason(p) ?? undefined}
                      disabled={!canAttack(p)}
                      onClick={() => doAct({ type: "attack", targetId: p.id })}>
                      <span className="relative z-10">תקוף</span>
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      )}
      <p className="text-center text-xs text-[#b8a888]">אפשר לתקוף רק 2 שחקנים בשעה, ואת אותו שחקן פעם אחת ב־12 שעות. אי אפשר לתקוף חבר מסדר, שחקן בלתי נראה, או שחקן בהגנת מתחילים (אפשר לתקוף אחרי 3 משימות מוצלחות). ליד כל שחקן שאי אפשר לתקוף כתובה הסיבה והזמן שנותר. שחקן במסע אפשר לתקוף, והוא לא תוקף בחזרה עד סיום או ביטול המסע.</p>

      {card && (
        <Modal title={`כרטיס שחקן · ${card.name}`} onClose={() => { setCard(null); setCardItem(null); }}>
          <CharacterStage
            player={card}
            clan={state.clans.find((c) => c.id === card.clanId) ?? null}
            interactive
            onTapItem={(item) => { if (item) setCardItem(item); }}
          />
          <p className="mt-2 text-center text-xs text-[#b8a888]">לחיצה על חפץ מציגה את פרטיו</p>
          {card.clanId && (
            <p className="mt-2 text-center text-sm font-bold text-[#b8a888]">
              מסדר:{" "}
              <button type="button" aria-label={`פרופיל מסדר ${clanName(card)}`}
                className="rank-name-link font-extrabold text-[#c084fc] [text-shadow:0_1px_5px_rgba(168,85,247,0.45)]"
                onClick={() => openClanProfile(card.clanId)}>{clanName(card)}</button>
            </p>
          )}
          {(() => {
            const eff = effectiveStats(card, clanHelp(card));
            return (
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">התקפה</div><b>{fmt(eff.attack)}</b></div>
                <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">הגנה</div><b>{fmt(eff.defense)}</b></div>
                <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">כושר</div><b>{fmt(eff.fitness)}</b></div>
                <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">מזל</div><b>{fmt(eff.luck)}</b></div>
                <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">כוח כללי</div><b>{fmt(eff.totalPower)}</b></div>
                <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">זהב שהורווח / הופסד</div><b>{fmt(card.goldEarned)} / {fmt(card.goldLost)}</b></div>
              </div>
            );
          })()}
          <p className="mt-2 text-center text-[11px] text-[#b8a888]">מהירות ואומנויות לא מופיעות בכרטיס שחקן — הן נועדו להפתיע את היריב.</p>
          <div className="mt-3 space-y-1.5">
            {SLOTS.map((slot) => {
              const item = card.inventory.find((i) => i.id === card.equipment[slot]);
              if (!item) {
                return (
                  <div key={slot} className="flex justify-between gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-sm">
                    <span className="font-bold">{SLOT_NAMES[slot]}</span>
                    <span>ערפל סגול…</span>
                  </div>
                );
              }
              return (
                <button key={slot} type="button"
                  aria-label={`פרטי החפץ ${item.name} של ${card.name}`}
                  onClick={() => setCardItem(item)}
                  className="flex w-full justify-between gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-start text-sm transition-colors hover:bg-black/50 active:scale-[0.99]">
                  <span className="shrink-0 font-bold">{SLOT_NAMES[slot]}</span>
                  <span>{item.name} · {itemStatsText(item).join(", ")}</span>
                </button>
              );
            })}
          </div>
          {card.id !== me.id && (
          <div className="mt-4 flex gap-2">
            <label className="sr-only" htmlFor="player-message">הודעה פרטית לשחקן</label>
            <input id="player-message" value={messageText} maxLength={300} onChange={(e) => setMessageText(e.target.value)}
              placeholder={`הודעה פרטית ל־${card.name}…`} className="min-w-0 flex-1" />
            <button type="button" className="btn-ghost px-3 font-bold" aria-label="שלח הודעה פרטית"
              onClick={() => { if (messageText.trim()) { doAct({ type: "sendMessage", targetId: card.id, text: messageText }); setMessageText(""); } }}>
              שלח
            </button>
            <button type="button" className="btn-jelly-red shrink-0 px-4 font-extrabold" aria-label={`תקוף את ${card.name}`}
              disabled={!canAttack(card)}
              onClick={() => { doAct({ type: "attack", targetId: card.id }); setCard(null); }}>
              <span className="relative z-10">תקוף ⚔️</span>
            </button>
          </div>
          )}
          {card.id !== me.id && attackBlockReason(card) && (
            <p className="mt-2 text-center text-sm font-bold text-amber-300">אי אפשר לתקוף: {attackBlockReason(card)}</p>
          )}
          {card.id !== me.id && card.settings.outsideContact && <p className="mt-2 text-xs text-[#b8a888]">השחקן סימן שאין לו בעיה שיצרו איתו קשר מחוץ למשחק.</p>}
        </Modal>
      )}

      {/* Item details from the player card (read-only, like the base).
          Rendered after the card modal so it sits on top; closing it
          returns to the card. No קסמי הגנה here — that menu is private. */}
      {card && cardItem && (
        <ItemDetailModal
          item={cardItem} me={me} owner={card} readOnly
          doAct={doAct} onClose={() => setCardItem(null)}
        />
      )}

      {clanProfile && (() => {
        const c = clanProfile;
        const leader = state.players.find((pl) => pl.id === c.leaderId) ?? null;
        const deputy = c.deputyId ? state.players.find((pl) => pl.id === c.deputyId) ?? null : null;
        const members = c.memberIds
          .map((id) => state.players.find((pl) => pl.id === id))
          .filter((pl): pl is Player => Boolean(pl))
          .sort((a, b) => effectiveStats(b, c.helpPercent).totalPower - effectiveStats(a, c.helpPercent).totalPower);
        const requested = c.joinRequests.some((r) => r.playerId === me.id);
        const banned = (me.clanRequestBanUntil[c.id] ?? 0) > now;
        const nameButton = (pl: Player | null, cls: string) => pl && canViewCard(pl) ? (
          <button type="button" aria-label={`פתח את כרטיס השחקן ${pl.name}`}
            className={`rank-name-link ${cls} ${pl.premiumUntil > now ? "gold-name" : ""}`}
            onClick={() => openPlayerCard(pl)}>{pl.name}</button>
        ) : <span className={cls}>{pl?.name ?? "—"}</span>;
        return (
          <Modal title={`פרופיל מסדר · ${c.name}`} onClose={() => setClanProfileId(null)}>
            <p className="text-center">
              <span className="text-xl font-extrabold text-[#c084fc] [text-shadow:0_1px_8px_rgba(168,85,247,0.55)]">{c.name}</span>
              {me.clanId === c.id && <span className="text-sm font-bold text-[#ffe58a]"> (המסדר שלך)</span>}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">כוח המסדר</div><b className="text-[#f59e0b]">{fmt(clanPower(state, c))}</b></div>
              <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">חברים</div><b>{c.memberIds.length}/{c.slots}</b></div>
              <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">עזרת מסדר</div><b>{c.helpPercent}%</b></div>
              <div className="rounded-lg bg-black/30 p-2.5 text-center">
                <div className="text-[#b8a888]">דמי כניסה</div>
                <b className="inline-flex items-center gap-1">{fmt(c.entryFee)}<img src={RESOURCE_ICONS.gold} alt="זהב" className="h-4 w-4 object-contain" draggable={false} /></b>
              </div>
              <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">מנהיג</div>{nameButton(leader, "font-extrabold text-[#fb7185]")}</div>
              <div className="rounded-lg bg-black/30 p-2.5 text-center"><div className="text-[#b8a888]">סגן</div>{nameButton(deputy, "font-extrabold text-[#f3e7c8]")}</div>
            </div>
            <h4 className="mb-1 mt-4 font-extrabold text-[#ffe58a]">חברי המסדר ({members.length})</h4>
            <ul className="divide-y divide-[#4a3566]/60">
              {members.map((member) => (
                <li key={member.id} className="flex items-center gap-2 py-2">
                  <img src={CLASS_IMAGES[member.classId]} alt="" className="h-9 w-9 shrink-0 rounded-full border border-[#d4af37]/60 object-cover object-top" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1">
                      {nameButton(member, "break-words font-extrabold text-white")}
                      {member.id === me.id && <span className="text-xs font-bold text-[#ffe58a]">(אתה)</span>}
                      {member.clanRole === "leader" && <span aria-label="מנהיג" title="מנהיג">👑</span>}
                      {member.clanRole === "deputy" && <span aria-label="סגן" title="סגן">⭐</span>}
                    </span>
                    <span className="block text-xs text-[#b8a888]">
                      רמה {member.level} · {CLASSES[member.classId].name} · כוח {fmt(effectiveStats(member, c.helpPercent).totalPower)} · <span dir="ltr">{fmt(member.wins)}W/{fmt(member.losses)}L</span>
                    </span>
                  </span>
                </li>
              ))}
              {members.length === 0 && <li className="py-2 text-sm text-[#b8a888]">אין חברים במסדר כרגע.</li>}
            </ul>
            {!me.clanId && (
              <>
                <button type="button" className="btn-gold mt-3 w-full py-2.5"
                  aria-label={`שלח בקשה להצטרפות למסדר ${c.name}`}
                  disabled={me.level < 3 || requested || banned || c.memberIds.length >= c.slots}
                  onClick={() => setConfirmJoin(c)}>
                  {me.level < 3 ? `הצטרפות למסדר מרמה 3 (אתה ברמה ${me.level})` : requested ? "הבקשה נשלחה — ממתין לאישור" : banned ? "חסום מבקשות למסדר הזה (30 יום)" : c.memberIds.length >= c.slots ? "המסדר מלא" : "שלח בקשה להצטרפות"}
                </button>
                <p className="mt-1 text-center text-[11px] text-[#b8a888]">דמי הכניסה ייגבו אם הבקשה תאושר.</p>
              </>
            )}
          </Modal>
        );
      })()}
      {confirmJoin && (
        <TripleConfirm
          title="בטוח?"
          body={`לשלוח בקשת הצטרפות למסדר ${confirmJoin.name}? דמי הכניסה הם ${fmt(confirmJoin.entryFee)} זהב וייגבו אם הבקשה תאושר. לחץ ״כן״ 3 פעמים, או ״לא״ פעם אחת.`}
          yesLabel="כן"
          onCancel={() => setConfirmJoin(null)}
          onYes={() => { doAct({ type: "requestJoinClan", clanId: confirmJoin.id }); setConfirmJoin(null); }}
        />
      )}
    </div>
  );
}

function MessagesPage({ state, me, doAct }: {
  state: GameState; me: Player; doAct: (p: ActPayload) => void;
}) {
  const [filter, setFilter] = useState<"all" | "attack" | "defense" | "quest" | "clan" | "system" | "player">("all");
  const [openBattle, setOpenBattle] = useState<BattleLog | null>(null);
  const filters = [
    ["all", "הכל"], ["attack", "תקיפה"], ["defense", "הגנה"], ["quest", "משימות"],
    ["clan", "מסדר"], ["system", "מערכת"], ["player", "שחקנים"],
  ] as const;
  const messages = state.messages.filter((m) => filter === "all" || m.category === filter);
  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#ffe58a]">הודעות</h2>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm font-bold" onClick={() => doAct({ type: "markMessagesRead" })}>
            סמן הכל כנקרא
          </button>
        </div>
        <p className="mt-1 text-xs text-[#b8a888]">הודעות מערכת נמחקות אוטומטית אחרי {me.settings.messageRetentionDays === 2 ? "יומיים" : "חודש"} (אפשר לשנות בבסיס).</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {filters.map(([id, label]) => (
            <button key={id} type="button" aria-label={`הודעות ${label}`}
              className={`chip px-3 py-1.5 text-sm font-bold ${filter === id ? "chip-active" : ""}`}
              onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </section>
      <div className="space-y-2">
        {messages.length === 0 && <p className="panel p-5 text-center text-[#b8a888]">אין הודעות בקטגוריה הזו עדיין.</p>}
        {messages.map((m) => (
          <article key={m.id} className={`panel p-3.5 ${m.read ? "opacity-75" : "panel-gold"}`}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-extrabold">{m.title}</h3>
              <span className="shrink-0 text-[11px] text-[#b8a888]">{formatTime(m.at)}</span>
            </div>
            <p className="mt-1 text-sm leading-relaxed">{m.body}</p>
            <div className="mt-2 flex gap-2">
              {m.battle && (
                <button type="button" className="btn-ghost px-3 py-1.5 text-xs font-bold" aria-label="צפה בתיאור הקרב"
                  onClick={() => setOpenBattle(m.battle ?? null)}>
                  תיאור הקרב מכה־מכה
                </button>
              )}
              <button type="button" className="btn-ghost px-3 py-1.5 text-xs font-bold" aria-label="מחק הודעה"
                onClick={() => doAct({ type: "deleteMessage", messageId: m.id })}>
                מחק
              </button>
            </div>
          </article>
        ))}
      </div>
      {openBattle && (
        <Modal title="תיאור הקרב" onClose={() => setOpenBattle(null)}>
          <BattleView battle={openBattle} />
        </Modal>
      )}
    </div>
  );
}

function HallPage({ state, me }: { state: GameState; me: Player }) {
  const now = Date.now();
  const top4 = [...state.players]
    .sort((a, b) => effectiveStats(b).totalPower - effectiveStats(a).totalPower)
    .slice(0, 4);
  const remainMs = Math.max(0, state.seasonEndsAt - now);
  const remainDays = Math.floor(remainMs / DAY);
  const remainHours = Math.floor((remainMs % DAY) / HOUR);
  const prizes: string[][] = [
    ["10,000 אבני אודם", "2 חפצים מיוחדים", "3 פרימיום"],
    ["6,000 אבני אודם", "חפץ מיוחד", "פרימיום", "10% הנחה בסוחר לשבוע הראשון"],
    ["2,000 אבני אודם", "3,000 זהב", "30% הנחה בסוחר לשבוע הראשון"],
    ["+50% זהב במשימות לשבוע הראשון", "+3 אבני אודם במשימות לשבוע הראשון", "עדכון סוחר כל 12 שעות לכל העונה", "פרס מערכת כל 6 שעות לכל העונה"],
  ];
  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-5 text-center">
        <img src={MENU_ICONS.hall} alt="" aria-hidden className="mx-auto h-24 w-24 object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]" draggable={false} />
        <h2 className="mt-1 text-2xl font-extrabold text-[#ffe58a]">היכל התהילה</h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#c9bfa5]">
          בסוף כל עונה (180 יום) ארבעת החזקים לפי כוח כללי מונצחים כאן עם הפרסים שלהם.
        </p>
        <div className="mt-4">
          <span className="hall-timer" role="timer" aria-label={`סוף העונה בעוד ${remainDays} ימים ו־${remainHours} שעות`}>
            <Hourglass className="hall-timer-icon" aria-hidden />
            <b className="hall-timer-days tabular-nums">{remainDays}</b>
            <span>ימים</span>
            <span aria-hidden>:</span>
            <b className="hall-timer-hours tabular-nums">{String(remainHours).padStart(2, "0")}</b>
            <span>שעות</span>
          </span>
        </div>
      </section>
      <section className="panel p-4" aria-label="פרסי סוף עונה">
        <h3 className="mb-3 text-lg font-extrabold text-[#ffe58a]">פרסי היכל התהילה בסוף העונה</h3>
        <ol className="space-y-2.5">
          {prizes.map((lines, i) => (
            <li key={i} className={i === 0 ? "hall-place hall-place-first" : "hall-place"}>
              <div className="font-extrabold text-white">מקום {i + 1}:</div>
              <ul>
                {lines.map((line) => (
                  <li key={line} className="flex items-baseline gap-1.5 text-[15px] text-[#e8dfc8]">
                    <span className="hall-star" aria-hidden>✦</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <h4 className="mb-2 mt-5 text-lg font-extrabold text-white">ארבעת המובילים כרגע</h4>
        <ol className="space-y-2">
          {top4.map((p, i) => (
            <li key={p.id} className="hall-leader">
              <span>{i + 1}. <span className={p.premiumUntil > now ? "gold-name" : "font-bold"}>{p.name}</span> · רמה {p.level}</span>
              <b className="tabular-nums">{fmt(effectiveStats(p).totalPower)} כוח כללי</b>
            </li>
          ))}
        </ol>
      </section>
      <section className="panel p-4" aria-label="מדליות ניצחונות">
        <h3 className="mb-2 font-extrabold text-[#ffe58a]">מדליות ניצחונות מול שחקנים</h3>
        <p className="mb-3 text-xs text-[#b8a888]">ניצחונות נספרים מתקיפה ומהגנה מול שחקנים — לא ממלחמות מסדר ולא ממשימות. יש לך {fmt(me.wins)} ניצחונות.</p>
        <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
          {MEDAL_THRESHOLDS.map((t) => (
            <figure key={t} className={`text-center ${me.wins >= t ? "" : "opacity-40 grayscale"}`}>
              <img src={MEDAL_IMAGES[t]} alt={`מדליית ${fmt(t)} ניצחונות`} className="mx-auto aspect-square w-full object-contain" />
              <figcaption className="text-xs font-bold">{fmt(t)}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      {state.hallOfFame.length === 0 ? (
        <p className="panel p-5 text-center text-[#b8a888]">עדיין אין מונצחים — העונה הראשונה בעיצומה. מי ייכנס ראשון להיכל?</p>
      ) : (
        <div className="space-y-2">
          {state.hallOfFame.map((entry, i) => (
            <article key={i} className="panel flex items-center gap-3 p-3.5">
              <img src={CLASS_IMAGES[entry.classId]} alt="" className="h-12 w-12 rounded-full border border-[#d4af37]/60 object-cover object-top" />
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-[#ffe58a]">עונה {entry.season} · מקום {entry.place} · {entry.playerName}</div>
                <div className="text-xs text-[#b8a888]">כוח כללי {fmt(entry.power)} · {entry.prize}</div>
              </div>
              <Skull className="hidden" />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// Bank (2026-12-24): deposit 50% of the gold on hand once per 12 hours,
// the system takes 20% of the deposit as tax and the rest enters the bank
// (80,000 -> deposit 40,000, tax 8,000, 32,000 in the bank). Withdraw any
// amount any time, no tax. Bank gold is protected from battle loot.
function BankPage({ me, now, doAct }: { me: Player; now: number; doAct: (p: ActPayload) => void }) {
  const [confirmDeposit, setConfirmDeposit] = useState(false);
  const [withdrawText, setWithdrawText] = useState("");
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const bankGold = me.bankGold ?? 0;
  const quote = bankDepositQuote(me.gold);
  const nextDepositAt = (me.bankLastDepositAt ?? 0) + BANK_DEPOSIT_COOLDOWN_MS;
  const depositWaitMs = nextDepositAt - now;
  const canDeposit = depositWaitMs <= 0 && quote.deposit >= 1;
  const breakdown: { label: string; value: number; cls: string }[] = [
    { label: "סכום ההפקדה (50% מהזהב שלך)", value: quote.deposit, cls: "text-[#ffe58a]" },
    { label: "מס הפקדה 20%", value: -quote.tax, cls: "text-rose-300" },
    { label: "ייכנס לבנק", value: quote.credited, cls: "text-emerald-300" },
    { label: "יישאר אצלך", value: quote.remaining, cls: "text-[#f3e7c8]" },
  ];
  const withdraw = (amount: number) => {
    if (!Number.isFinite(amount) || amount < 1) {
      setWithdrawError("בחר סכום למשיכה מהבנק.");
      return;
    }
    if (amount > bankGold) {
      setWithdrawError(`בבנק יש רק ${fmt(bankGold)} זהב.`);
      return;
    }
    setWithdrawError(null);
    setWithdrawText("");
    doAct({ type: "bankWithdraw", amount: Math.floor(amount) });
  };
  return (
    <div className="space-y-4">
      <section className="panel panel-gold p-5 text-center">
        <img src={MENU_ICONS.bank} alt="" aria-hidden className="mx-auto h-24 w-24 object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]" draggable={false} />
        <h2 className="mt-1 text-2xl font-extrabold text-[#ffe58a]">בנק</h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#c9bfa5]">
          זהב בבנק מוגן — הוא לא נגנב ולא הולך לאיבוד בקרבות. אפשר להפקיד 50% מהזהב שיש לך,
          פעם אחת ב־12 שעות, והמערכת מורידה מההפקדה מס של 20%. למשוך אפשר בכל זמן, כל סכום, בלי מס.
        </p>
        <div className="mx-auto mt-4 grid max-w-md grid-cols-2 gap-3">
          <div className="panel px-3 py-3">
            <div className="text-xs font-bold text-[#b8a888]">זהב אצלך</div>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-xl font-extrabold text-[#ffe58a]">
              <img src={RESOURCE_ICONS.gold} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              <span className="tabular-nums">{fmt(me.gold)}</span>
            </div>
          </div>
          <div className="panel px-3 py-3">
            <div className="text-xs font-bold text-[#b8a888]">זהב בבנק</div>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-xl font-extrabold text-sky-200">
              <img src={RESOURCE_ICONS.gold} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              <span className="tabular-nums">{fmt(bankGold)}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="panel p-4" aria-label="הפקדה לבנק">
        <h3 className="text-lg font-extrabold text-[#ffe58a]">הפקדה לבנק</h3>
        <dl className="mx-auto mt-3 max-w-md space-y-1.5">
          {breakdown.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-[#c9bfa5]">{row.label}</dt>
              <dd className={`flex items-center gap-1 font-extrabold tabular-nums ${row.cls}`}>
                <img src={RESOURCE_ICONS.gold} alt="" aria-hidden className="h-5 w-5 object-contain" draggable={false} />
                <span dir="ltr">{row.value < 0 ? `-${fmt(-row.value)}` : fmt(row.value)}</span>
              </dd>
            </div>
          ))}
        </dl>
        {depositWaitMs > 0 ? (
          <>
            <button type="button" disabled className="btn-gold mx-auto mt-4 block w-full max-w-md py-3 opacity-60">
              ההפקדה הבאה בעוד <span className="tabular-nums" dir="ltr">{countdown(depositWaitMs)}</span>
            </button>
            <p className="mt-2 text-center text-xs text-[#b8a888]">אפשר להפקיד לבנק פעם אחת ב־12 שעות.</p>
          </>
        ) : (
          <button
            type="button"
            disabled={!canDeposit}
            onClick={() => setConfirmDeposit(true)}
            className="btn-gold mx-auto mt-4 block w-full max-w-md py-3 disabled:opacity-60"
          >
            הפקד {fmt(quote.deposit)} זהב לבנק
          </button>
        )}
        {depositWaitMs <= 0 && quote.deposit < 1 && (
          <p className="mt-2 text-center text-xs text-[#b8a888]">אין לך מספיק זהב להפקדה.</p>
        )}
      </section>

      <section className="panel p-4" aria-label="משיכה מהבנק">
        <h3 className="text-lg font-extrabold text-[#ffe58a]">משיכה מהבנק</h3>
        <p className="mt-1 text-sm text-[#c9bfa5]">
          אפשר למשוך בכל זמן, כל סכום או את הכול, בלי מס ובלי מגבלת זמן.
          בבנק יש <b className="tabular-nums text-sky-200">{fmt(bankGold)}</b> זהב.
        </p>
        <div className="mx-auto mt-3 flex max-w-md flex-wrap items-stretch justify-center gap-2">
          <label className="sr-only" htmlFor="bank-withdraw-amount">סכום למשיכה מהבנק</label>
          <input
            id="bank-withdraw-amount"
            inputMode="numeric"
            value={withdrawText}
            onChange={(e) => { setWithdrawText(e.target.value.replace(/[^\d]/g, "")); setWithdrawError(null); }}
            placeholder="סכום למשיכה"
            className="w-40 text-center"
          />
          <button
            type="button"
            disabled={bankGold < 1}
            onClick={() => withdraw(Number(withdrawText))}
            className="btn-gold px-5 py-2.5 disabled:opacity-60"
          >
            משוך
          </button>
          <button
            type="button"
            disabled={bankGold < 1}
            onClick={() => withdraw(bankGold)}
            className="btn-ghost px-5 py-2.5 disabled:opacity-60"
          >
            משוך את כל הזהב
          </button>
        </div>
        {withdrawError && <p role="alert" className="mt-2 text-center text-sm font-bold text-rose-300">{withdrawError}</p>}
      </section>

      {confirmDeposit && (
        <Modal title="אישור הפקדה לבנק" onClose={() => setConfirmDeposit(false)}>
          <dl className="space-y-1.5">
            {breakdown.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
                <dt className="text-[#c9bfa5]">{row.label}</dt>
                <dd className={`flex items-center gap-1 font-extrabold tabular-nums ${row.cls}`}>
                  <img src={RESOURCE_ICONS.gold} alt="" aria-hidden className="h-5 w-5 object-contain" draggable={false} />
                  <span dir="ltr">{row.value < 0 ? `-${fmt(-row.value)}` : fmt(row.value)}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-center text-xs text-[#b8a888]">אפשר להפקיד שוב בעוד 12 שעות. למשוך אפשר בכל זמן, בלי מס.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn-gold py-3"
              onClick={() => { setConfirmDeposit(false); doAct({ type: "bankDeposit" }); }}
            >
              כן, הפקד
            </button>
            <button type="button" className="btn-ghost py-3" onClick={() => setConfirmDeposit(false)}>
              ביטול
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function GuidePage() {
  return (
    <div className="panel panel-gold relative overflow-hidden p-8 text-center">
      <img src={rubySword} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
      <div className="relative py-10">
        <img src={MENU_ICONS.guide} alt="" aria-hidden className="mx-auto h-28 w-28 object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]" draggable={false} />
        <h2 className="gold-title mt-3 text-5xl">בקרוב</h2>
        <p className="mt-2 text-sm text-[#f3e7c8]/85">מדריך המשחק המלא נכתב בימים אלה על ידי חכמי הממלכה.</p>
      </div>
    </div>
  );
}
