/**
 * 《再开一局》V5 战术卡牌与去元素化“卡合卡”化学反应釜核心
 * - 97 张高区分度卡（CardCatalog.ts 单一数据源）+ 15 条正/负/彩蛋异变词条
 * - 0 阶基础常备卡：永不消耗、不可入炉；1~2 阶消耗卡：仅剩耐久 ≥2 次可入炉
 * - 保留旧版导出签名以保证 Phase 4 UI 改造前全仓零报错构建
 */

import {
  CardAffix,
  CardGene,
  CardMechanic,
  CardTargetLine,
  CommandCardChain,
  CommandCardEffect,
  MatchState,
  TacticalStyle,
  TeamSide,
} from '../../engine/src/types';
import {
  CardTier,
  EASTER_EGG_AFFIXES,
  NEGATIVE_AFFIXES,
  POSITIVE_AFFIXES,
  V5_ALL_CARD_TEMPLATES,
  V5_BASE_CARDS,
  V5_CATALOG_MAP,
  V5_CHEMICAL_CARDS,
  V5_STYLE_CARDS,
  V5CardTemplate,
} from './CardCatalog';
import { t } from './i18n';

export * from './CardCatalog';

export const MECHANIC_LABELS: Record<CardMechanic, string> = {
  get offside_trap() { return t('cmd.mech.offside_trap'); },
  get set_piece_nuke() { return t('cmd.mech.set_piece_nuke'); },
  get super_sub() { return t('cmd.mech.super_sub'); },
  get high_press_blitz() { return t('cmd.mech.high_press_blitz'); },
  get tiki_taka_flow() { return t('cmd.mech.tiki_taka_flow'); },
  get gk_counter_launch() { return t('cmd.mech.gk_counter_launch'); },
  get wing_overload() { return t('cmd.mech.wing_overload'); },
  get long_shot_cannon() { return t('cmd.mech.long_shot_cannon'); },
  get iron_wall_block() { return t('cmd.mech.iron_wall_block'); },
  get blood_frenzy() { return t('cmd.mech.blood_frenzy'); },
};

export type ElementId = CardGene;
export type CraftFocus = 'balanced' | 'endure' | 'surge';

export interface ElementDef {
  id: ElementId;
  name: string;
  symbol: string;
  color: string;
  desc: string;
}

function makeEl(id: ElementId, symbol: string, color: string): ElementDef {
  return {
    id,
    get name() { return t(`cmd.el.${id}.name`); },
    symbol,
    color,
    get desc() { return t(`cmd.el.${id}.desc`); },
  };
}

export const TACTICAL_ELEMENTS: ElementDef[] = [
  makeEl('press', 'Pr', '#EF4444'),
  makeEl('pass', 'Ps', '#38BDF8'),
  makeEl('wing', 'Wg', '#F59E0B'),
  makeEl('iron', 'Fe', '#22C55E'),
  makeEl('blitz', 'Bz', '#A855F7'),
];

export const GENE_LABELS: Record<CardGene, string> = {
  get press() { return t('cmd.el.press.name'); },
  get pass() { return t('cmd.el.pass.name'); },
  get wing() { return t('cmd.el.wing.name'); },
  get iron() { return t('cmd.el.iron.name'); },
  get blitz() { return t('cmd.el.blitz.name'); },
};

export const STANCE_LABELS: Record<TacticalStyle, string> = {
  get tiki_taka() { return t('cmd.stance.tiki_taka'); },
  get gegenpress() { return t('cmd.stance.gegenpress'); },
  get wing_play() { return t('cmd.stance.wing_play'); },
  get counter() { return t('cmd.stance.counter'); },
  get park_bus() { return t('cmd.stance.park_bus'); },
  get balanced() { return t('cmd.stance.balanced'); },
};

export interface CommandCard extends CommandCardEffect {
  cost: number;              // 能量消耗 (0 ~ 3)
  summary: string;           // 简短效果说明
  recipeKey?: string;        // 基因分子式
  level: number;             // 兼容旧 UI：映射到 tier + 1 (1~4)
  focus?: CraftFocus;
  isCorrupted?: boolean;     // 兼容旧 UI：存在负面异变词条时为 true
  // V5 核心字段
  catalogId?: string;
  tier?: CardTier;           // 0=常备, 1=实用(3次), 2=王牌/神卡(2次), 3=传说(1次)
  gene?: CardGene;           // 5 色基因标
  styleTag?: TacticalStyle;  // 归属风格
  maxUses?: number;          // undefined 表示 0 阶永不消耗
  remainingUses?: number;    // 仅实际打出扣 1
  isBase?: boolean;
  isChemical?: boolean;
}

export const LINE_LABELS: Record<CardTargetLine, string> = {
  get GK() { return t('cmd.line.GK'); },
  get DEF() { return t('cmd.line.DEF'); },
  get MID() { return t('cmd.line.MID'); },
  get ATT() { return t('cmd.line.ATT'); },
  get ALL() { return t('cmd.line.ALL'); },
};

let cardInstanceSeq = 0;

export function getElementLabel(id: ElementId): string {
  return GENE_LABELS[id] ?? id;
}

export function getElementSymbol(id: ElementId): string {
  return TACTICAL_ELEMENTS.find(e => e.id === id)?.symbol ?? id.slice(0, 2);
}

export function formatRecipeChinese(key: string): string {
  return key
    .split('+')
    .map(part => getElementLabel(part as ElementId))
    .join(' + ');
}

export function instantiateV5Card(tpl: V5CardTemplate, affix?: CardAffix): CommandCard {
  const id = tpl.isBase
    ? (tpl.catalogId === 'card_captain_roar' ? 'card_captain_roar' : `v5_base_${tpl.catalogId}`)
    : `v5_${tpl.catalogId}_${++cardInstanceSeq}_${Date.now().toString(36)}`;
  const costDelta = affix?.costDelta ?? 0;
  const usesBonus = affix?.usesBonus ?? 0;
  const finalCost = Math.max(0, tpl.cost + costDelta);
  const finalMaxUses = tpl.maxUses !== undefined ? tpl.maxUses + usesBonus : undefined;
  const affixTag = affix ? ` [${affix.name}]` : '';

  const card: CommandCard = {
    ...tpl,
    id,
    cost: finalCost,
    element: tpl.gene,
    level: Math.min(4, tpl.tier + 1),
    maxUses: finalMaxUses,
    remainingUses: finalMaxUses,
    affix,
    isCorrupted: affix?.kind === 'negative',
    recipeKey: tpl.recipeGenes ? [...tpl.recipeGenes].sort().join('+') : tpl.gene,
    summary: `${tpl.summary}${affixTag}`,
  };
  return card;
}

export function getStyleBaseCards(style: TacticalStyle): CommandCard[] {
  return V5_BASE_CARDS
    .filter(c => c.styleTag === style)
    .map(tpl => instantiateV5Card(tpl));
}

export function createStarterCoachDeck(style: TacticalStyle = 'tiki_taka'): CommandCard[] {
  // V5：开局赠送 4 张当前风格 1 阶消耗卡 + 2 张跨风格 1 阶卡（基础 0 阶 4 张随风格自动带入）
  const sameStyle = V5_STYLE_CARDS.filter(c => c.styleTag === style && c.tier === 1).slice(0, 4);
  const otherStyle = V5_STYLE_CARDS.filter(c => c.styleTag !== style && c.tier === 1).slice(0, 2);
  return [...sameStyle, ...otherStyle].map(tpl => instantiateV5Card(tpl));
}

export function createCaptainRoarCard(): CommandCard {
  const tpl = V5_CATALOG_MAP.get('card_captain_roar') ?? V5_BASE_CARDS[V5_BASE_CARDS.length - 1];
  return instantiateV5Card(tpl);
}

/**
 * 按 60% 当前流派 + 40% 跨流派权重随机抽取 1~2 阶消耗卡（可选指定基因）
 */
export function rollStyleConsumableCard(
  style: TacticalStyle,
  tier: 1 | 2 = 1,
  preferredGene?: CardGene
): CommandCard {
  let pool = V5_STYLE_CARDS.filter(c => c.tier === tier);
  if (preferredGene) {
    const genePool = pool.filter(c => c.gene === preferredGene);
    if (genePool.length > 0) pool = genePool;
  }
  const samePool = pool.filter(c => c.styleTag === style);
  const pickSame = samePool.length > 0 && Math.random() < 0.65;
  const finalPool = pickSame ? samePool : pool;
  const tpl = finalPool[Math.floor(Math.random() * finalPool.length)] ?? V5_STYLE_CARDS[0];
  return instantiateV5Card(tpl);
}

/**
 * 统计出战卡组的主导基因色标（某基因 ≥4 张时触发卡组基因共鸣）
 */
export function computeDeckArchetypeGene(cards: CommandCard[]): CardGene | undefined {
  const counts: Record<CardGene, number> = { press: 0, pass: 0, wing: 0, iron: 0, blitz: 0 };
  for (const c of cards) {
    const g = inferCardElement(c);
    counts[g] = (counts[g] ?? 0) + 1;
  }
  let best: CardGene | undefined;
  let max = 0;
  for (const g of Object.keys(counts) as CardGene[]) {
    if (counts[g] > max) {
      max = counts[g];
      best = g;
    }
  }
  return max >= 4 ? best : undefined;
}

// ==================== V5 化学反应釜：实时预览 & 词条附魔 ====================

export interface ReactorAffixOdds {
  purePct: number;
  positivePct: number;
  negativePct: number;
  easterEggPct: number;
}

export interface ReactorPreview {
  valid: boolean;
  reason?: string;
  mode?: 'chemical_exact' | 'same_gene_tier2' | 'tier3_legend';
  targetCard?: V5CardTemplate;
  sameGenePool?: V5CardTemplate[];
  odds: ReactorAffixOdds;
  genes: CardGene[];
}

export function canCardEnterReactor(card: CommandCard): { ok: boolean; reason?: string } {
  const tier = card.tier ?? (card.isBase ? 0 : 1);
  if (card.isBase || tier === 0) {
    return { ok: false, reason: t('cmd.forge.err_base') };
  }
  if (tier >= 3) {
    return { ok: false, reason: t('cmd.forge.err_t3') };
  }
  const rem = card.remainingUses ?? card.maxUses ?? 0;
  if (rem < 2) {
    return { ok: false, reason: t('cmd.forge.err_durability') };
  }
  return { ok: true };
}

function computeReactorOdds(genes: CardGene[], isTier3: boolean): ReactorAffixOdds {
  const counts: Record<CardGene, number> = { press: 0, pass: 0, wing: 0, iron: 0, blitz: 0 };
  for (const g of genes) counts[g]++;

  // 同色 2 张 1 阶卡保底 0% 负面
  if (!isTier3 && genes.length === 2 && genes[0] === genes[1]) {
    return { purePct: 75, positivePct: 25, negativePct: 0, easterEggPct: 0 };
  }

  let neg = counts.press * 12 + counts.blitz * 14 - counts.pass * 14 - counts.iron * 12;
  if (counts.press > 0 && counts.iron > 0) neg += 8;
  if (isTier3) neg += 10;
  const negativePct = Math.max(0, Math.min(45, Math.round(neg)));

  const easterEggPct = isTier3
    ? Math.min(12, 6 + counts.blitz * 3)
    : Math.min(8, counts.blitz > 0 || counts.pass > 0 ? 5 : 3);

  const positivePct = Math.min(28, 16 + counts.pass * 4 + (isTier3 ? 4 : 0));
  const purePct = Math.max(15, 100 - negativePct - easterEggPct - positivePct);
  const sum = purePct + positivePct + negativePct + easterEggPct;
  const adjPure = purePct + (100 - sum);
  return { purePct: adjPure, positivePct, negativePct, easterEggPct };
}

function matchTier3Chemical(genes: CardGene[]): V5CardTemplate {
  const counts: Record<CardGene, number> = { press: 0, pass: 0, wing: 0, iron: 0, blitz: 0 };
  for (const g of genes) counts[g]++;
  if (counts.press + counts.blitz >= 2 && counts.blitz >= 1) {
    return V5_CATALOG_MAP.get('ch_doomsday_attack')!;
  }
  if (counts.pass >= 1 && counts.iron >= 1 && counts.wing >= 1) {
    return V5_CATALOG_MAP.get('ch_golden_chem')!;
  }
  return V5_CATALOG_MAP.get('ch_total_football')!;
}

export function previewReactor(cards: CommandCard[]): ReactorPreview {
  const emptyOdds: ReactorAffixOdds = { purePct: 100, positivePct: 0, negativePct: 0, easterEggPct: 0 };
  if (cards.length < 2 || cards.length > 3) {
    return { valid: false, reason: t('cmd.forge.err_count'), odds: emptyOdds, genes: [] };
  }
  const seen = new Set<string>();
  for (const c of cards) {
    if (seen.has(c.id)) return { valid: false, reason: t('cmd.forge.err_dup'), odds: emptyOdds, genes: [] };
    seen.add(c.id);
    const chk = canCardEnterReactor(c);
    if (!chk.ok) return { valid: false, reason: chk.reason, odds: emptyOdds, genes: [] };
  }

  const genes = cards.map(c => inferCardElement(c));
  const tiers = cards.map(c => c.tier ?? 1);

  // 禁止 1张1阶 + 1张2阶 直接 2 卡合成
  if (cards.length === 2 && tiers[0] !== tiers[1]) {
    return {
      valid: false,
      reason: t('cmd.forge.err_mix'),
      odds: emptyOdds,
      genes,
    };
  }

  // 3 张消耗卡 或 2 张 2 阶卡 -> 3 阶传说神卡
  if (cards.length === 3 || (cards.length === 2 && tiers[0] === 2 && tiers[1] === 2)) {
    const target = matchTier3Chemical(genes);
    const odds = computeReactorOdds(genes, true);
    return { valid: true, mode: 'tier3_legend', targetCard: target, odds, genes };
  }

  // 2 张 1 阶卡：同色兜底 vs 异色精确化学神卡
  const sortedKey = [...genes].sort().join('+');
  if (genes[0] === genes[1]) {
    const pool = V5_STYLE_CARDS.filter(c => c.tier === 2 && c.gene === genes[0]);
    const fallbackPool = pool.length > 0 ? pool : V5_STYLE_CARDS.filter(c => c.tier === 2);
    const odds = computeReactorOdds(genes, false);
    return {
      valid: true,
      mode: 'same_gene_tier2',
      targetCard: fallbackPool[0],
      sameGenePool: fallbackPool,
      odds,
      genes,
    };
  }

  const exact = V5_CHEMICAL_CARDS.find(
    c => c.tier === 2 && c.recipeGenes && [...c.recipeGenes].sort().join('+') === sortedKey
  );
  const target =
    exact ??
    (sortedKey === 'pass+wing' ? V5_CATALOG_MAP.get('ch_wingback_wall')! : V5_CHEMICAL_CARDS[0]);
  const odds = computeReactorOdds(genes, false);
  return { valid: true, mode: 'chemical_exact', targetCard: target, odds, genes };
}

export function craftFromReactor(
  cards: CommandCard[],
  preferredSameGeneCatalogId?: string
): { ok: boolean; card?: CommandCard; affix?: CardAffix; reason?: string } {
  const prev = previewReactor(cards);
  if (!prev.valid || !prev.targetCard) {
    return { ok: false, reason: prev.reason || t('cmd.forge.err_invalid') };
  }

  let tpl = prev.targetCard;
  if (prev.mode === 'same_gene_tier2' && prev.sameGenePool && prev.sameGenePool.length > 0) {
    const chosen = preferredSameGeneCatalogId
      ? prev.sameGenePool.find(c => c.catalogId === preferredSameGeneCatalogId)
      : undefined;
    tpl = chosen ?? prev.sameGenePool[Math.floor(Math.random() * prev.sameGenePool.length)];
  }

  // 按实时预览概率抽取异变词条
  const roll = Math.random() * 100;
  let affix: CardAffix | undefined;
  if (roll < prev.odds.easterEggPct) {
    affix = EASTER_EGG_AFFIXES[Math.floor(Math.random() * EASTER_EGG_AFFIXES.length)];
  } else if (roll < prev.odds.easterEggPct + prev.odds.positivePct) {
    affix = POSITIVE_AFFIXES[Math.floor(Math.random() * POSITIVE_AFFIXES.length)];
  } else if (roll < prev.odds.easterEggPct + prev.odds.positivePct + prev.odds.negativePct) {
    affix = NEGATIVE_AFFIXES[Math.floor(Math.random() * NEGATIVE_AFFIXES.length)];
  }

  const card = instantiateV5Card(tpl, affix);
  return { ok: true, card, affix };
}

// ==================== V5 局内时机减费判定（6~8 分钟宽容窗口） ====================

export function evaluateCardEffectiveCost(
  card: CommandCard,
  ms: MatchState,
  side: TeamSide,
  scoutResonant = false
): { cost: number; discounted: boolean; reason?: string } {
  const myGoals = side === 'home' ? ms.homeScore : ms.awayScore;
  const oppGoals = side === 'home' ? ms.awayScore : ms.homeScore;
  const mySubs = side === 'home' ? ms.homeSubsUsed : ms.awaySubsUsed;
  const oppForm = side === 'home' ? ms.awayFormation : ms.homeFormation;
  const myStats = ms.stats[side];
  const oppStats = ms.stats[side === 'home' ? 'away' : 'home'];
  const totPoss = myStats.possessionTicks + oppStats.possessionTicks || 1;
  const myPossPct = (myStats.possessionTicks / totPoss) * 100;
  const hasRed = ms.players.some(p => p.team === side && p.redCard);
  const lastConceded = ms.lastConcededMin?.[side] ?? -99;
  const lastSave = ms.lastSaveMin?.[side] ?? -99;
  const switches = ms.stanceSwitchCount?.[side] ?? 0;

  // 彩蛋词条：【弗格森时间】80' 后打出 0 费
  if (card.affix?.fergieTime && ms.minute >= 80) {
    return { cost: 0, discounted: true, reason: t('cmd.cost.fergie') };
  }

  let discount = scoutResonant ? 1 : 0;
  let reason = scoutResonant ? t('cmd.cost.scout') : undefined;

  if (card.timingCondition && (card.timingDiscount ?? 0) > 0) {
    let met = false;
    switch (card.timingCondition) {
      case 'trailing': met = myGoals < oppGoals; break;
      case 'leading': met = myGoals > oppGoals; break;
      case 'drawing': met = myGoals === oppGoals; break;
      case 'late_70_not_leading': met = ms.minute >= 70 && myGoals <= oppGoals; break;
      case 'late_70_leading': met = ms.minute >= 70 && myGoals > oppGoals; break;
      case 'late_75_leading': met = ms.minute >= 75 && myGoals > oppGoals; break;
      case 'late_75_drawing': met = ms.minute >= 75 && myGoals === oppGoals; break;
      case 'late_80_not_leading': met = ms.minute >= 80 && myGoals <= oppGoals; break;
      case 'late_65_lead_1': met = ms.minute >= 65 && myGoals - oppGoals === 1; break;
      case 'early_20': met = ms.minute <= 20; break;
      case 'after_60': met = ms.minute >= 60; break;
      case 'halftime_45_55': met = ms.minute >= 45 && ms.minute <= 55; break;
      case 'recent_conceded': met = ms.minute - lastConceded >= 0 && ms.minute - lastConceded <= 8; break;
      case 'recent_save': met = ms.minute - lastSave >= 0 && ms.minute - lastSave <= 7; break;
      case 'sub_used': met = mySubs >= 1; break;
      case 'sub_used_2': met = mySubs >= 2; break;
      case 'red_card': met = hasRed; break;
      case 'low_possession': met = myPossPct <= 45; break;
      case 'vs_5back': met = oppForm.startsWith('5-'); break;
      case 'bad_weather': met = !!ms.weather && ms.weather !== 'sunny'; break;
      case 'switched_stance_2': met = switches >= 2; break;
    }
    if (met) {
      discount += card.timingDiscount!;
      reason = t('cmd.cost.timing');
    }
  }

  const finalCost = Math.max(0, card.cost - discount);
  return { cost: finalCost, discounted: finalCost < card.cost, reason };
}

// ==================== 兼容旧 UI 导出（供 Phase 4 过渡前保持零报错） ====================

export function createInitialElements(): Record<ElementId, number> {
  return { press: 0, pass: 0, wing: 0, iron: 0, blitz: 0 };
}

export function formatCardSummary(card: Pick<CommandCard, 'summary' | 'durationMinutes'>): string {
  return card.summary || t('cmd.intent.fallback', { min: card.durationMinutes });
}

export function formatCardHumanIntent(card: Pick<CommandCard, 'summary' | 'mechanic' | 'targetLine'>): string {
  if (card.summary) return card.summary;
  if (card.mechanic && MECHANIC_LABELS[card.mechanic]) return MECHANIC_LABELS[card.mechanic];
  return t('cmd.intent.default');
}

export interface ChemistryPreview {
  card: CommandCard;
  stability: string;
  stabilityColor: string;
  formula: string;
}

export function synthesizeChemistry(
  elements: ElementId[],
  _focus: CraftFocus = 'balanced',
  commit = false
): ChemistryPreview {
  const genes: CardGene[] = elements.length >= 2 ? elements.slice(0, 3) : [elements[0] ?? 'pass', elements[0] ?? 'pass'];
  const mockCards = genes.map((g, i) => ({
    ...instantiateV5Card(V5_STYLE_CARDS.find(c => c.gene === g && c.tier === 1) ?? V5_STYLE_CARDS[0]),
    id: `mock_${i}`,
  }));
  const prev = previewReactor(mockCards);
  const card = commit
    ? (craftFromReactor(mockCards).card ?? instantiateV5Card(V5_CHEMICAL_CARDS[0]))
    : instantiateV5Card(prev.targetCard ?? V5_CHEMICAL_CARDS[0]);
  const negLevel = prev.odds.negativePct >= 25 ? 'danger' : prev.odds.negativePct > 0 ? 'risky' : 'stable';
  const stability = t(`cmd.stab.${negLevel}`);
  const stabilityColor =
    negLevel === 'danger' ? '#EF4444' : negLevel === 'risky' ? '#F59E0B' : '#22C55E';
  return {
    card,
    stability,
    stabilityColor,
    formula: genes.map(getElementSymbol).join('·'),
  };
}

export function upgradeCommandCard(_card: CommandCard): boolean {
  return false;
}

export function fuseTwoCards(a: CommandCard, b: CommandCard): CommandCard {
  const res = craftFromReactor([a, b]);
  return res.card ?? instantiateV5Card(V5_CHEMICAL_CARDS[0]);
}

const VALID_ELEMENTS = new Set<CardGene>(['press', 'pass', 'wing', 'iron', 'blitz']);

export function inferCardElement(card: {
  gene?: CardGene;
  element?: CardGene;
  recipeKey?: string;
  mechanic?: CardMechanic;
}): CardGene {
  if (card.gene && VALID_ELEMENTS.has(card.gene)) return card.gene;
  if (card.element && VALID_ELEMENTS.has(card.element)) return card.element;
  if (card.recipeKey) {
    const first = card.recipeKey.split('+')[0] as CardGene;
    if (VALID_ELEMENTS.has(first)) return first;
  }
  switch (card.mechanic) {
    case 'high_press_blitz': return 'press';
    case 'wing_overload': return 'wing';
    case 'iron_wall_block':
    case 'offside_trap':
    case 'gk_counter_launch': return 'iron';
    case 'long_shot_cannon':
    case 'blood_frenzy':
    case 'set_piece_nuke': return 'blitz';
    default: return 'pass';
  }
}

export interface AdjacencySynergy {
  active: boolean;
  kind?: 'combo' | 'setup' | 'gene';
  label?: string;
  detail?: string;
  color?: string;
}

export function evaluateAdjacencySynergy(
  left: CommandCard,
  right: CommandCard,
  clubStyle: TacticalStyle
): AdjacencySynergy {
  const leftStance = left.stance ?? left.styleTag ?? clubStyle;
  if (
    right.comboRule &&
    (right.comboRule.anyStance ||
      right.affix?.anyStanceCombo ||
      right.comboRule.requiresStance === leftStance)
  ) {
    return {
      active: true,
      kind: 'combo',
      label: t('cmd.syn.combo_lbl'),
      detail: right.comboRule.label || t('cmd.syn.combo_detail'),
      color: '#C084FC',
    };
  }
  const leftCreates = !!(
    left.tacticalMod?.cornerRateMul ||
    left.tacticalMod?.freeKickRateMul ||
    left.tacticalMod?.crossBias ||
    left.tacticalMod?.throughPassBias
  );
  const rightPayoff = !!(
    right.skillSynergy ||
    right.tacticalMod?.longShotBias ||
    right.tacticalMod?.setPieceXgMul ||
    right.tacticalMod?.boxCrashBonus ||
    (right.shootingDelta ?? 0) >= 6
  );
  if (leftCreates && rightPayoff) {
    return {
      active: true,
      kind: 'setup',
      label: t('cmd.syn.setup_lbl'),
      detail: t('cmd.syn.setup_detail'),
      color: '#FACC15',
    };
  }
  if (inferCardElement(left) === inferCardElement(right)) {
    return {
      active: true,
      kind: 'gene',
      label: t('cmd.syn.res_lbl'),
      detail: t('cmd.syn.res_detail'),
      color: '#38BDF8',
    };
  }
  return { active: false };
}

export function pickStyleOnboardingCard(
  style: TacticalStyle,
  stage: 'combo' | 'timing' | 'skill',
  excludeCatalogIds?: Set<string>
): { card: CommandCard; tip: string; stage: 'combo' | 'timing' | 'skill'; openerName: string } | null {
  const baseCards = getStyleBaseCards(style);
  const openerName = baseCards[0]?.name ?? t('cmd.tut.opener_fb');
  const stylePool = V5_STYLE_CARDS.filter(
    item => item.styleTag === style && !excludeCatalogIds?.has(item.catalogId)
  );
  const allPool = V5_STYLE_CARDS.filter(item => !excludeCatalogIds?.has(item.catalogId));

  let tpl: V5CardTemplate | undefined;
  let tip = '';
  if (stage === 'combo') {
    tpl =
      stylePool.find(item => !!item.comboRule) ??
      allPool.find(item => !!item.comboRule);
    if (tpl) {
      tip = t('cmd.tut.tip_combo', { opener: openerName, card: tpl.name, combo: tpl.comboRule?.label ?? t('cmd.tut.combo_fb') });
    }
  } else if (stage === 'timing') {
    tpl =
      stylePool.find(item => !!item.timingCondition && !item.comboRule) ??
      stylePool.find(item => !!item.timingCondition) ??
      allPool.find(item => !!item.timingCondition);
    if (tpl) {
      tip = t('cmd.tut.tip_timing');
    }
  } else {
    tpl =
      stylePool.find(item => !!item.skillSynergy) ??
      allPool.find(item => !!item.skillSynergy);
    if (tpl) {
      tip = t('cmd.tut.tip_skill', { card: tpl.name });
    }
  }

  if (!tpl) return null;
  return {
    card: instantiateV5Card(tpl),
    tip,
    stage,
    openerName,
  };
}
