/**
 * 页面 5：赛后结算战报 & 2步式 Re-Draft 补强向导（PITCH PRINT 报刊/档案风）
 * 第 1 屏：演播室赛后战报（胜平负横幅、队徽比分、双向统计条、MVP 暖纸卡、动量时间轴与本轮赛果）
 * 第 2 屏：3选1 战术盲盒（PITCH PRINT 矢量封条档案袋）与 2 步 Re-Draft 补强向导
 */

import { MatchState } from '../../../engine/src/types';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { formatAmount, isCJKLocale, t as tr, tTierName, tTrait } from '../../../core/src/i18n';
import { getClubDisplayName } from '../../../core/src/regions';
import { DraftPlayer, LeagueClub, PostMatchPillar, PostMatchRewardOption } from '../../../core/src/types';
import { getRelicLevel, V6_ACTIVE_SKILL_MAP, V6_DIRECTIVE_MAP } from '../../../core/src/v6';
import { ArtAssetId, AssetLoader, getDirectiveAssetId, getPerkAssetId, getRelicAssetId, getSkillAssetId } from '../AssetLoader';
import { evaluatePostMatchMedals, PostMatchMedalAward } from '../PostMatchMedals';
import { drawPlayerTraitStrip, renderPlayerCard } from '../components/PlayerCardView';
import { drawPlayerAvatar } from '../AvatarRenderer';
import {
  drawBadge,
  drawButton,
  drawFoilShimmer,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawStatBar,
  drawStatMicro,
  drawText,
  drawWrappedText,
  fitText,
  fitTextWithShrink,
  FONT,
  getHalftonePattern,
  getPaperGrainPattern,
  HitRegistry,
  tierColor,
  wrapTextLines,
} from '../CanvasKit';
import { drawClubCrest } from '../ClubVisuals';
import { easeOutBack, easeOutCubic, StampSlam, ValuePulse } from '../Motion';
import { drawRewardIllustration } from '../SceneArt';
import { SoundEngine } from '../SoundEngine';
import { THEME } from '../Theme';
import { TutorialAnchors } from '../TutorialOverlay';
import { drawIcon, IconName } from '../VectorIcons';

export interface PostMatchFxCallbacks {
  onBurst?: (x: number, y: number, color?: string) => void;
  onShake?: (intensity: number, dur: number) => void;
  onInspectPlayer?: (p: DraftPlayer) => void;
}

export class PostMatchReDraftScreen {
  private lastMatch: MatchState | null = null;
  private viewMode: 'recap' | 'card_unlock' | 'reward' | 'redraft' = 'recap';
  private recapTab: 'analytics' | 'results' | 'momentum' = 'analytics';
  private selectedCandidateId: string | null = null;
  private selectedDropId: string | null = null;
  private ratingPage = 0;
  private resultsPage = 0;
  private squadPage = 0;
  private statTargetPage = 0;
  private statTargetFilter: 'all' | 'starters' | 'bench' = 'all';
  private lastPickedOptionId: string | null = null;

  // 抽卡开包与逐张翻牌动画状态
  private animClock = 0;
  private recapEnterTimer = 0;
  private catEnterTimer = 0;
  private packAnim: {
    active: boolean;
    cat: string;
    color: string;
    title: string;
    shortTag: string;
    icon: IconName;
    startX: number;
    timer: number;
    bursted: boolean;
  } | null = null;
  private dealTimer = 0;
  private flipped: boolean[] = [false, false, false, false];
  private flipTimers: number[] = [0, 0, 0, 0];
  private flipSoundPlayed: boolean[] = [false, false, false, false];
  private fx: PostMatchFxCallbacks = {};
  private medalBurstFlags: boolean[] = [false, false, false];
  // P6-4 赛后两段式滚数字、果冻落位脉冲与 R2/R3 破纪录盖章状态
  private scorePulse = new ValuePulse();
  private fundsPulse = new ValuePulse();
  private recordStamp = new StampSlam();
  private scoreRollSettled = false;
  private fundsRollSettled = false;
  private recordStampTriggered = false;
  private rollSkipped = false;

  private twoSegmentRoll(elapsed: number, totalDur: number): number {
    if (this.rollSkipped || totalDur <= 0) return 1;
    const u = Math.max(0, Math.min(1, elapsed / totalDur));
    if (u <= 0.7) {
      return 0.85 * easeOutCubic(u / 0.7);
    }
    return 0.85 + 0.15 * easeOutCubic((u - 0.7) / 0.3);
  }

  public setLastMatch(match: MatchState): void {
    this.lastMatch = match;
    this.viewMode = 'recap';
    this.recapTab = 'analytics';
    this.ratingPage = 0;
    this.resultsPage = 0;
    this.squadPage = 0;
    this.selectedCandidateId = null;
    this.selectedDropId = null;
    this.statTargetPage = 0;
    this.statTargetFilter = 'all';
    this.recapEnterTimer = 0;
    this.catEnterTimer = 0;
    this.packAnim = null;
    this.scoreRollSettled = false;
    this.fundsRollSettled = false;
    this.recordStampTriggered = false;
    this.rollSkipped = false;
    this.medalBurstFlags = [false, false, false];
    this.scorePulse = new ValuePulse();
    this.fundsPulse = new ValuePulse();
    this.recordStamp = new StampSlam();
    this.resetCardRevealAnim();
  }

  public dispose(): void {
    this.lastMatch = null;
    this.packAnim = null;
    this.ratingPage = 0;
    this.resultsPage = 0;
    this.squadPage = 0;
    this.selectedCandidateId = null;
    this.selectedDropId = null;
    this.statTargetPage = 0;
    this.statTargetFilter = 'all';
    this.scoreRollSettled = false;
    this.fundsRollSettled = false;
    this.recordStampTriggered = false;
    this.rollSkipped = false;
  }

  private resetCardRevealAnim(): void {
    this.dealTimer = 0;
    this.flipped = [false, false, false, false];
    this.flipTimers = [0, 0, 0, 0];
    this.flipSoundPlayed = [false, false, false, false];
  }

  public update(dtSec: number): void {
    this.animClock += dtSec;
    this.scorePulse.update(dtSec);
    this.fundsPulse.update(dtSec);
    this.recordStamp.update(dtSec);
    if (this.viewMode === 'recap') {
      this.recapEnterTimer += dtSec;
      return;
    }
    if (this.viewMode !== 'reward') return;

    this.catEnterTimer += dtSec;
    if (this.packAnim?.active) {
      this.packAnim.timer += dtSec;
      if (this.packAnim.timer >= 0.36 && !this.packAnim.bursted) {
        this.packAnim.bursted = true;
        this.fx.onBurst?.(640, 340, this.packAnim.color);
        this.fx.onShake?.(6, 0.22);
        SoundEngine.playBreakthrough();
      }
      if (this.packAnim.timer >= 0.56) {
        this.packAnim.active = false;
        this.packAnim = null;
        this.dealTimer = 0;
      }
      return;
    }

    this.dealTimer += dtSec;
    const autoThresholds = [0.46, 0.82, 1.18, 1.54];
    for (let i = 0; i < this.flipped.length; i++) {
      if (!this.flipped[i] && this.dealTimer >= autoThresholds[i]) {
        this.flipped[i] = true;
      }
      if (this.flipped[i] && this.flipTimers[i] < 0.44) {
        this.flipTimers[i] = Math.min(0.44, this.flipTimers[i] + dtSec);
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    onContinue: () => void,
    onSave: () => void,
    fx?: PostMatchFxCallbacks
  ): void {
    if (fx) this.fx = fx;
    const st = league.getState();
    const rd = st.reDraft;
    const rw = st.pendingPostMatchReward;

    if (this.viewMode === 'recap') {
      this.renderRecapView(ctx, hits, league, onContinue, onSave);
      return;
    }

    if (
      (this.viewMode === 'card_unlock' || this.viewMode === 'reward') &&
      rw?.tutorialCardUnlock &&
      !rw.tutorialCardUnlock.claimed
    ) {
      this.renderCardUnlockView(ctx, hits, league, onContinue, onSave);
      return;
    }

    if (this.viewMode === 'reward' && rw) {
      this.renderRewardView(ctx, hits, league, onContinue, onSave);
      return;
    }

    if (rd) {
      league.finishReDraft();
      onSave();
      onContinue();
      return;
    }

    this.renderRecapView(ctx, hits, league, onContinue, onSave);
  }

  private getPackArtIdForCategory(cat: string): ArtAssetId {
    switch (cat) {
      case 'player': return 'pack_recruit';
      case 'stat_boost': return 'pack_tactics';
      case 'line_boost': return 'pack_line';
      case 'craft_card': return 'pack_relic';
      case 'season_perk': return 'pack_perk';
      case 'chemistry_forge': return 'pack_chemistry';
      case 'gamble': return 'pack_gamble';
      case 'tactical_pact': return 'pack_pact';
      case 'trait_forge': return 'pack_trait';
      case 'event': return 'pack_event';
      default: return 'pack_tactics';
    }
  }

  /** 绘制暗金蜡封印章（叠加在手牌漫画底图右下角，表现暗金附魔/三星超频） */
  private drawDarkGoldWaxSeal(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    label: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-8 * Math.PI / 180);
    ctx.fillStyle = THEME.HARD_SHADOW;
    ctx.beginPath();
    ctx.arc(2, 2.5, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#B8862D';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#E5B952';
    ctx.beginPath();
    ctx.arc(0, 0, radius - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6D4C12';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawText(ctx, label, 0, 0.5, {
      size: radius >= 18 ? 12 : 11,
      rawSize: true,
      bold: true,
      color: THEME.PAPER_INK,
      align: 'center',
    });
    ctx.restore();
  }

  /** 绘制赛后战利品卡片/结算盒的统一 PITCH PRINT 模切贴纸或漫画底图+暗金蜡封印章 */
  private drawRewardOptionVisual(
    ctx: CanvasRenderingContext2D,
    opt: PostMatchRewardOption | undefined,
    cx: number,
    cy: number,
    size: number,
    tiltDeg = -2
  ): boolean {
    if (!opt || typeof ctx.drawImage !== 'function') return false;
    const vr = opt.v6RogueReward;
    if (vr) {
      if (vr.kind === 'relic' && vr.relicId) {
        const art = getRelicAssetId(vr.relicId);
        const img = art ? AssetLoader.get(art) : null;
        if (img) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((tiltDeg * Math.PI) / 180);
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          ctx.restore();
          const lv = vr.relicLevel ?? 1;
          if (vr.isRelicUpgrade || lv >= 2) {
            this.drawDarkGoldWaxSeal(ctx, cx + size * 0.34, cy + size * 0.32, Math.max(14, Math.round(size * 0.21)), `★${lv}`);
          }
          return true;
        }
      }
      if (vr.kind === 'borrow_fusion') {
        const img = AssetLoader.get('v6_borrow_fusion');
        if (img) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((tiltDeg * Math.PI) / 180);
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          ctx.restore();
          return true;
        }
      }
      if ((vr.kind === 'enchant' || vr.kind === 'overclock_dir' || vr.kind === 'temp_enchant' || vr.kind === 'temp_satellite') && vr.targetId) {
        const dDef = V6_DIRECTIVE_MAP[vr.targetId];
        const art = getDirectiveAssetId({
          id: vr.targetId,
          source: dDef?.source,
          style: dDef?.style,
          system: dDef?.defenseSystem,
          tendency: dDef?.tendency,
          zone: dDef?.zone,
        });
        const img = AssetLoader.get(art);
        if (img) {
          const fw = Math.round(size * 1.18);
          const fh = Math.round(size * 0.86);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((tiltDeg * Math.PI) / 180);
          drawRoundRect(ctx, -fw / 2 + 3, -fh / 2 + 3, fw, fh, 7, THEME.HARD_SHADOW);
          ctx.beginPath();
          ctx.roundRect(-fw / 2, -fh / 2, fw, fh, 7);
          ctx.clip();
          ctx.drawImage(img, -fw / 2, -fh / 2, fw, fh);
          ctx.restore();
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((tiltDeg * Math.PI) / 180);
          drawRoundRect(ctx, -fw / 2, -fh / 2, fw, fh, 7, undefined, THEME.INK_LINE, 2.2);
          ctx.restore();
          const sealTxt = vr.kind === 'overclock_dir' ? '★3' : vr.kind === 'temp_satellite' ? tr('pm.seal_star', { key: vr.satelliteKey ?? 'A' }) : vr.kind === 'temp_enchant' ? tr('pm.seal_3r') : '✦';
          this.drawDarkGoldWaxSeal(
            ctx,
            cx + fw * 0.40,
            cy + fh * 0.34,
            Math.max(15, Math.round(size * 0.22)),
            sealTxt
          );
          return true;
        }
      }
      if (vr.kind === 'overload_skill' && vr.targetId) {
        const sDef = V6_ACTIVE_SKILL_MAP[vr.targetId];
        const art = getSkillAssetId(vr.targetId, sDef?.style, sDef?.tendency);
        const img = AssetLoader.get(art);
        if (img) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((tiltDeg * Math.PI) / 180);
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          ctx.restore();
          this.drawDarkGoldWaxSeal(ctx, cx + size * 0.34, cy + size * 0.32, Math.max(15, Math.round(size * 0.22)), tr('pm.seal_dual'));
          return true;
        }
      }
    }

    let artId: ArtAssetId | null = null;
    if (opt.artHint) {
      const hintImg = AssetLoader.get(opt.artHint as ArtAssetId);
      if (hintImg) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((tiltDeg * Math.PI) / 180);
        ctx.drawImage(hintImg, -size / 2, -size / 2, size, size);
        ctx.restore();
        return true;
      }
    }
    if (opt.perk) {
      artId = getPerkAssetId(opt.perk.category);
    } else if (opt.category === 'stat_boost') {
      artId = 'reward_stat_boost';
    } else if (opt.category === 'line_boost') {
      artId = 'reward_line_boost';
    } else if (opt.category === 'trait_forge' || opt.category === 'role_convert') {
      artId = 'reward_trait_forge';
    } else if (opt.category === 'tactical_pact') {
      artId = 'reward_tactical_pact';
    } else if (opt.category === 'chemistry_forge') {
      artId = 'reward_chemistry_forge';
    } else if (opt.category === 'event' || opt.category === 'ops' || opt.category === 'memory_event' || opt.category === 'delayed_tag') {
      artId = 'reward_event_morale';
    } else if (opt.category === 'gamble') {
      artId = 'pack_gamble';
    }

    const img = artId ? AssetLoader.get(artId) : null;
    if (!img) return false;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((tiltDeg * Math.PI) / 180);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
    return true;
  }

  /** 绘制 PITCH PRINT 风格印刷战术盲盒卡包（深绿档案袋底座 + 透明模切贴纸主视觉） */
  private drawPrintTacticalPack(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    pw: number,
    ph: number,
    accent: string,
    shortTag: string,
    icon: IconName,
    hovered: boolean,
    packArtId?: ArtAssetId
  ): void {
    const packImg = packArtId ? AssetLoader.get(packArtId) : null;
    if (packImg && typeof ctx.drawImage === 'function') {
      const stickerSize = Math.round(Math.min(pw + 34, ph));
      const sx = px + pw / 2;
      const sy = py + ph / 2;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate((hovered ? 2 : -2) * Math.PI / 180);
      ctx.drawImage(packImg, -stickerSize / 2, -stickerSize / 2, stickerSize, stickerSize);
      ctx.restore();
      return;
    }
    // 硬阴影 + 档案袋主体
    drawPrintCard(ctx, px, py, pw, ph, {
      paper: false,
      radius: 10,
      shadowOffset: hovered ? 6 : 4,
      topBandColor: accent,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });

    // 锯齿封口压痕线
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 24);
    ctx.lineTo(px + pw - 10, py + 24);
    ctx.moveTo(px + 10, py + ph - 24);
    ctx.lineTo(px + pw - 10, py + ph - 24);
    ctx.stroke();
    ctx.setLineDash([]);

    // 中央暖纸封条
    const bandY = py + Math.round(ph * 0.30);
    const bandH = Math.round(ph * 0.40);
    ctx.fillStyle = THEME.PAPER_CREAM;
    ctx.fillRect(px + 4, bandY, pw - 8, bandH);
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 4, bandY, pw - 8, bandH);

    // 封条顶部色带
    ctx.fillStyle = accent;
    ctx.fillRect(px + 5, bandY + 1, pw - 10, 6);

    // 中心徽章圆章
    const cx = px + pw / 2;
    const cy = bandY + bandH / 2 + 2;
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    drawIcon(ctx, icon, cx, cy - 8, 20, accent);

    drawText(ctx, shortTag, cx, bandY + bandH - 13, {
      size: 12.5,
      bold: true,
      color: THEME.PAPER_INK,
      align: 'center',
      rawSize: true,
    });

    // 底部机密编号条
    drawText(ctx, 'PITCH PRINT · SEALED', cx, py + ph - 12, {
      size: 12,
      bold: true,
      color: THEME.TX3,
      align: 'center',
      mono: true,
      rawSize: true,
    });
    ctx.restore();
  }

  /** 珐琅勋章程序化降级绘制（切图未就绪时呈现 PITCH PRINT 压印金属徽章，零硬编码色值） */
  private renderProceduralMedalBadge(
    ctx: CanvasRenderingContext2D,
    md: PostMatchMedalAward,
    cx: number,
    cy: number,
    size: number
  ): void {
    const r = size / 2;
    const rimOuter = md.tier === 'gold' ? THEME.GOLD : md.tier === 'silver' ? THEME.TX2 : THEME.BRASS;
    const rimInner = md.tier === 'gold' ? THEME.GOLD_LIGHT : md.tier === 'silver' ? THEME.PAPER_CREAM : THEME.VERMILION;
    ctx.save();
    ctx.translate(cx, cy);
    // 顶部缎带挂耳
    drawRoundRect(ctx, -r * 0.42, -r - 3, r * 0.84, 9, 3, rimOuter, THEME.INK_LINE, 1.4);
    // 硬阴影
    ctx.fillStyle = THEME.HARD_SHADOW;
    ctx.beginPath();
    ctx.arc(2.5, 3, r, 0, Math.PI * 2);
    ctx.fill();
    // 外层金属压边
    ctx.fillStyle = rimOuter;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // 内层高光环
    ctx.strokeStyle = rimInner;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4.5, 0, Math.PI * 2);
    ctx.stroke();
    // 深色珐琅底盘
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.beginPath();
    ctx.arc(0, 0, r - 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 中央矢量徽记
    drawIcon(ctx, md.icon, 0, 0, Math.round(size * 0.44), md.accent);
    ctx.restore();
  }

  /** 完整 18 分段比赛动量时间轴（方案 B 移入右侧「动量轴」标签页，纵向空间更充裕） */
  private renderMomentumChart(
    ctx: CanvasRenderingContext2D,
    m: MatchState,
    club: LeagueClub,
    userSide: 'home' | 'away',
    t: number,
    smX: number,
    smY: number,
    smW: number,
    smH: number
  ): void {
    drawRoundRect(ctx, smX, smY, smW, smH, 8, THEME.BG_DEEP, THEME.INK_LINE, 1.5);

    const momBuckets = new Array(18).fill(0);
    const momGoalBuckets: Array<{ bucket: number; team: 'home' | 'away'; minute: number }> = [];
    const momTacticMarkers: Array<{ minute: number; kind: 'sub' | 'tactic'; label: string }> = [];
    for (const ev of m.events) {
      const b = Math.max(0, Math.min(17, Math.floor(Math.max(0, ev.minute - 0.01) / 5)));
      const sign = ev.team === 'home' ? 1 : -1;
      let w = 0;
      if (ev.type === 'goal') {
        w = 5.5;
        momGoalBuckets.push({ bucket: b, team: ev.team, minute: ev.minute });
      } else if (ev.type === 'shot' || ev.type === 'save' || ev.type === 'miss') {
        w = 2.2 + (ev.xG ? ev.xG * 4.5 : 0);
      } else if (ev.type === 'corner') {
        w = 1.4;
      } else if (ev.type === 'pass') {
        w = 0.25;
      } else if (ev.type === 'tackle' || ev.type === 'interception') {
        w = 0.65;
      }
      momBuckets[b] += sign * w;

      if (ev.team === userSide && ev.type === 'substitution') {
        momTacticMarkers.push({ minute: ev.minute, kind: 'sub', label: tr('pm.mom_sub_mark') });
      } else if (
        ev.team === userSide &&
        (ev.type === 'tactic' || (ev.type === 'commentary' && (ev.text.includes('Zone') || ev.text.includes('\u6307\u4ee4') || ev.text.includes('\u6838\u5fc3') || ev.text.toLowerCase().includes('directive'))))
      ) {
        momTacticMarkers.push({ minute: ev.minute, kind: 'tactic', label: tr('pm.mom_tac_mark') });
      }
    }
    const maxMom = Math.max(4.5, ...momBuckets.map(v => Math.abs(v)));
    const mPadL = 40, mPadR = 14, mPadT = 26, mPadB = 30;
    const mPlotW = smW - mPadL - mPadR;
    const mPlotH = smH - mPadT - mPadB;
    const midY = smY + mPadT + mPlotH / 2;
    const halfH = mPlotH / 2 - 6;

    ctx.strokeStyle = 'rgba(244, 239, 228, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(smX + mPadL, midY);
    ctx.lineTo(smX + mPadL + mPlotW, midY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 239, 228, 0.12)';
    ctx.setLineDash([3, 3]);
    [midY - halfH * 0.6, midY + halfH * 0.6].forEach(gy => {
      ctx.beginPath();
      ctx.moveTo(smX + mPadL, gy);
      ctx.lineTo(smX + mPadL + mPlotW, gy);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    const makeEnAxisCode = (name: string) => {
      const parts = name.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return (parts[0].slice(0, 2) + parts[1].slice(0, 1)).toUpperCase();
      return name.slice(0, 3).toUpperCase();
    };
    const homeAxisLbl = isCJKLocale() ? m.homeName.slice(0, 4) : makeEnAxisCode(m.homeName);
    const awayAxisLbl = isCJKLocale() ? m.awayName.slice(0, 4) : makeEnAxisCode(m.awayName);
    drawText(ctx, homeAxisLbl, smX + 6, smY + mPadT + 12, { size: 11.5, bold: true, color: THEME.BRASS });
    drawText(ctx, awayAxisLbl, smX + 6, smY + smH - mPadB - 18, { size: 11.5, bold: true, color: THEME.COBALT });

    const slotW = mPlotW / 18;
    const barW = Math.max(10, slotW - 6);
    const userIsHomeSide = m.homeName === club.name || m.homeName === club.nameEn || m.homeName === getClubDisplayName(club);
    for (let bi = 0; bi < 18; bi++) {
      const barProg = easeOutCubic(Math.max(0.06, Math.min(1, (t - 0.08 - bi * 0.02) / 0.30)));
      const val = momBuckets[bi];
      const ratio = Math.min(1, Math.abs(val) / maxMom);
      const bh = Math.max(3, ratio * halfH * barProg);
      const bx = smX + mPadL + bi * slotW + (slotW - barW) / 2;
      if (val >= 0) {
        const col = userIsHomeSide ? THEME.BRASS : THEME.VERMILION;
        drawRoundRect(ctx, bx, midY - bh, barW, bh, 3, col);
      } else {
        const col = !userIsHomeSide ? THEME.LIME : THEME.COBALT;
        drawRoundRect(ctx, bx, midY, barW, bh, 3, col);
      }
    }

    for (const gb of momGoalBuckets) {
      const revealT = 0.08 + gb.bucket * 0.02 + 0.14;
      if (t < revealT) continue;
      const pop = easeOutBack(Math.min(1, (t - revealT) / 0.25));
      const gx = smX + mPadL + (gb.bucket + 0.5) * slotW;
      const gy = gb.team === 'home' ? smY + mPadT + 10 : smY + smH - mPadB - 10;
      ctx.save();
      ctx.fillStyle = THEME.LIME;
      ctx.beginPath();
      ctx.arc(gx, gy, 4.5 * Math.min(1.2, pop), 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, `${gb.minute}'`, gx, gy + (gb.team === 'home' ? -10 : 10), {
        size: 12,
        bold: true,
        color: THEME.LIME,
        align: 'center',
        mono: true,
      });
      ctx.restore();
    }

    const shownMarkerBuckets = new Set<number>();
    for (const tm of momTacticMarkers.slice(0, 6)) {
      const b = Math.max(0, Math.min(17, Math.floor(Math.max(0, tm.minute - 0.01) / 5)));
      if (shownMarkerBuckets.has(b)) continue;
      shownMarkerBuckets.add(b);
      const mx = Math.max(smX + mPadL + 10, smX + mPadL + (tm.minute / 90) * mPlotW);
      const my = smY + smH - mPadB + 2;
      const col = tm.kind === 'sub' ? THEME.LIME : THEME.PURPLE;
      drawRoundRect(ctx, mx - 7, my - 7, 14, 14, 4, THEME.BG_DEEP, col, 1.1);
      drawText(ctx, tm.label, mx, my, { size: 12, bold: true, color: col, align: 'center' });
    }

    [0, 15, 30, 45, 60, 75, 90].forEach(min => {
      const gx = smX + mPadL + (min / 90) * mPlotW;
      drawText(ctx, min === 45 ? 'HT' : `${min}'`, gx, smY + smH - 10, {
        size: 12,
        color: min === 45 ? THEME.GOLD_LIGHT : THEME.TX3,
        align: 'center',
        mono: true,
      });
    });
  }

  private renderRecapView(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    onContinue: () => void,
    onSave: () => void
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const rd = st.reDraft;
    const rw = st.pendingPostMatchReward;
    const m = this.lastMatch;
    const summary = league.getLastMatchSummary();
    const tierInfo = league.getCurrentTierInfo();

    const hasPendingCardUnlock = !!(rw?.tutorialCardUnlock && !rw.tutorialCardUnlock.claimed);
    const hasPendingReward = !!(rw && !rw.completed);
    const nextActionLabel = hasPendingCardUnlock
      ? tr('pm.cta_tutorial_card')
      : hasPendingReward
      ? tr('pm.cta_reward_3choose1')
      : tr('pm.cta_next_portal');
    const goNext = () => {
      if (hasPendingCardUnlock) {
        this.viewMode = 'card_unlock';
      } else if (hasPendingReward) {
        this.catEnterTimer = 0;
        this.packAnim = null;
        this.resetCardRevealAnim();
        this.viewMode = 'reward';
      } else if (rd) {
        this.viewMode = 'redraft';
      } else {
        onSave();
        onContinue();
      }
    };

    const t = this.recapEnterTimer;
    const pHero = this.rollSkipped ? 1 : easeOutCubic(Math.min(1, Math.max(0.05, t / 0.34)));
    const pScore = this.twoSegmentRoll(t, 0.55);
    const pBars = this.rollSkipped ? 1 : easeOutCubic(Math.min(1, Math.max(0, (t - 0.14) / 0.50)));
    const pMvp = this.rollSkipped ? 1 : easeOutBack(Math.min(1, Math.max(0, (t - 0.18) / 0.42)));
    const pRewards = this.rollSkipped ? 1 : easeOutBack(Math.min(1, Math.max(0, (t - 0.42) / 0.45)));
    const pFunds = this.twoSegmentRoll(Math.max(0, t - 0.38), 0.72);
    if (pScore >= 1 && !this.scoreRollSettled) {
      this.scoreRollSettled = true;
      this.scorePulse.trigger();
    }
    if (pFunds >= 1 && !this.fundsRollSettled) {
      this.fundsRollSettled = true;
      this.fundsPulse.trigger();
    }

    // ==================== 1. 顶部演播室顶栏 (y: 12..60, h: 48) ====================
    drawPrintCard(ctx, 16, 12, 1248, 48, {
      paper: false,
      radius: 10,
      shadowOffset: 3,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    const roundLabel = summary?.roundNumber ?? (rd ? rd.roundCompleted : Math.max(1, st.currentRound - 1));
    const tierBadgeTxt = tr('pm.tier_round', { tier: tTierName(tierInfo.tier), round: roundLabel });
    drawBadge(ctx, 28, 23, 246, 26, tierBadgeTxt, THEME.BG_DEEP, THEME.LIME);
    drawText(ctx, tr('pm.studio_title'), 288, 36, { size: 17, bold: true, color: THEME.GOLD_LIGHT });
    if (m) {
      drawText(ctx, tr('pm.fulltime_whistle', { min: m.minute }), 1246, 36, { size: 12.5, color: THEME.TX2, align: 'right', mono: true });
    }

    // ==================== 2. 计算我方全部出场球员评分 ====================
    const userSide = m ? (m.homeName === club.name ? 'home' : 'away') : 'home';
    const growthMap = league.getLastMatchGrowth();
    const userSquadMap = new Map(club.squad.map(sp => [sp.id, sp]));
    const ratedList: Array<{
      player: MatchState['players'][number];
      dp?: DraftPlayer;
      rating: number;
      statIcons: Array<{ ic: 'ball' | 'stat_assist' | 'stat_gk' | 'stat_pass' | 'stat_def' | 'stat_shoot'; val: number }>;
      gainText: string;
      keyTrait?: string;
      isUnlocked: boolean;
      bestPartner?: string;
    }> = [];

    if (m) {
      const myScoreVal = userSide === 'home' ? m.homeScore : m.awayScore;
      const oppScoreVal = userSide === 'home' ? m.awayScore : m.homeScore;
      const teamBonus = myScoreVal > oppScoreVal ? 0.4 : myScoreVal === oppScoreVal ? 0.1 : -0.1;
      const seenIds = new Set<string>();
      const allUserPlayed = [...m.players, ...(m.subbedOutPlayers ?? [])].filter(p => {
        if (p.team !== userSide || seenIds.has(p.id)) return false;
        seenIds.add(p.id);
        return true;
      });

      for (const p of allUserPlayed) {
        const ms = p.matchStats;
        const g = growthMap[p.id];
        const dp = userSquadMap.get(p.id);
        const passAcc = ms.passes >= 6 ? ms.passesSuccess / ms.passes : 0.7;
        const chemBonus = g ? Math.min(0.45, g.chemGain * 0.025) : 0;
        const traitBonus = g?.unlockedTrait ? 0.55 : (dp?.traits?.length || p.traits?.length) ? 0.15 : 0;
        const subBonus = p.subbedIn && (ms.goals > 0 || ms.assists > 0) ? 0.3 : 0;
        const raw =
          5.7 +
          teamBonus +
          subBonus +
          ms.goals * 1.35 +
          ms.assists * 0.85 +
          ms.shots * 0.14 +
          ms.passesSuccess * 0.035 +
          (passAcc >= 0.82 ? 0.25 : 0) +
          (ms.tackles + ms.interceptions) * 0.24 +
          ms.saves * 0.42 +
          (p.role === 'GK' && oppScoreVal === 0 ? 0.75 : 0) +
          chemBonus +
          traitBonus;
        const rating = Math.max(5.2, Math.min(10.0, Math.round(raw * 10) / 10));

        const statIcons: Array<{ ic: 'ball' | 'stat_assist' | 'stat_gk' | 'stat_pass' | 'stat_def' | 'stat_shoot'; val: number }> = [];
        if (ms.goals > 0) statIcons.push({ ic: 'ball', val: ms.goals });
        if (ms.assists > 0) statIcons.push({ ic: 'stat_assist', val: ms.assists });
        if (p.role === 'GK') {
          statIcons.push({ ic: 'stat_gk', val: ms.saves });
          statIcons.push({ ic: 'stat_pass', val: ms.passesSuccess });
        } else {
          statIcons.push({ ic: 'stat_pass', val: ms.passesSuccess });
          if (ms.tackles + ms.interceptions > 0) statIcons.push({ ic: 'stat_def', val: ms.tackles + ms.interceptions });
          else if (ms.shots > 0) statIcons.push({ ic: 'stat_shoot', val: ms.shots });
        }

        const gainParts: string[] = [];
        if (g?.isAcademyBreakthrough && g.paGain) {
          if (g.unlockedTrait) {
            gainParts.push(tr('pm.gain_academy_bt_gold', { pa: g.paGain, trait: tTrait(g.unlockedTrait) }));
          } else {
            gainParts.push(tr('pm.gain_academy_bt', { pa: g.paGain, ca: g.caGain ?? 0 }));
          }
        } else if (g?.unlockedTrait) {
          gainParts.push(tr('pm.gain_awake', { trait: tTrait(g.unlockedTrait) }));
        } else {
          if (g && g.famGain > 0) gainParts.push(tr('pm.gain_fam', { n: g.famGain }));
          if (g && g.chemGain > 0) gainParts.push(tr('pm.gain_chem', { n: g.chemGain.toFixed(1) }));
        }
        const keyTrait = g?.unlockedTrait || g?.isAcademyBreakthrough ? undefined : (p.goldTraits?.[0] || p.traits?.[0] || dp?.traits?.[0]);

        ratedList.push({
          player: p,
          dp,
          rating,
          statIcons: statIcons.slice(0, 3),
          gainText: gainParts.join(' '),
          keyTrait,
          isUnlocked: !!(g?.unlockedTrait || g?.isAcademyBreakthrough),
          bestPartner: g?.bestPartner,
        });
      }
      ratedList.sort((a, b) => b.rating - a.rating);
    }

    // ==================== 3. Hero Row (y: 70..286, h: 216) ====================
    ctx.save();
    ctx.globalAlpha = pHero;
    ctx.translate(0, (1 - pHero) * 12);

    if (m) {
      const userIsHome = m.homeName === club.name;
      const myScore = userIsHome ? m.homeScore : m.awayScore;
      const oppScore = userIsHome ? m.awayScore : m.homeScore;
      const isWin = myScore > oppScore;
      const isDraw = myScore === oppScore;
      const resultTag = isWin ? tr('pm.res_win') : isDraw ? tr('pm.res_draw') : tr('pm.res_loss');
      const resultColor = isWin ? THEME.LIME : isDraw ? THEME.BRASS : THEME.VERMILION;
      const matchClubByName = (name: string) => st.clubs.find(c => c.name === name || c.nameEn === name || getClubDisplayName(c) === name);
      const homeClub = matchClubByName(m.homeName) || (userIsHome ? club : st.clubs.find(c => !c.isUser) || club);
      const awayClub = matchClubByName(m.awayName) || (!userIsHome ? club : st.clubs.find(c => !c.isUser) || club);

      const storyTags: Array<{ label: string; bg: string; col: string }> = [];
      if (isWin) {
        let hCur = 0;
        let aCur = 0;
        let trailed = false;
        let lastUserGoalMin = 0;
        for (const ev of m.events) {
          if (ev.type === 'goal') {
            if (ev.team === 'home') hCur++;
            else aCur++;
            const myCur = userIsHome ? hCur : aCur;
            const oppCur = userIsHome ? aCur : hCur;
            if (myCur < oppCur) trailed = true;
            if (ev.team === userSide) lastUserGoalMin = ev.minute;
          }
        }
        if (lastUserGoalMin >= 85 && myScore - oppScore === 1) {
          storyTags.push({ label: tr('pm.tag_late_winner'), bg: '#78350F', col: '#FDE047' });
        }
        if (trailed) {
          storyTags.push({ label: tr('pm.tag_comeback'), bg: '#4C1D95', col: '#E9D5FF' });
        }
        if (oppScore === 0) {
          storyTags.push({ label: tr('pm.tag_clean_sheet'), bg: '#064E3B', col: '#6EE7B7' });
        }
        if (myScore >= 3) {
          storyTags.push({ label: tr('pm.tag_goal_fest'), bg: '#7F1D1D', col: '#FCA5A5' });
        }
      }

      // 左侧比分与双向数据对比条卡片 (x: 16..796, w: 780, h: 216)
      drawPrintCard(ctx, 16, 70, 780, 216, {
        paper: false,
        radius: 12,
        shadowOffset: 5,
        topBandColor: resultColor,
        strokeColor: THEME.INK_LINE,
        lineWidth: 2.5,
      });

      drawBadge(ctx, 32, 84, 92, 22, resultTag, THEME.BG_DEEP, resultColor);
      storyTags.slice(0, 3).forEach((tg, ti) => {
        drawBadge(ctx, 132 + ti * 86, 84, 78, 22, tg.label, tg.bg, tg.col);
      });

      // P6-4 R3（队史单场纪录）/ R2（本赛季单场新高）StampSlam 徽章
      const recBreak = league.getLastMatchRecordBreak();
      if (recBreak && this.scoreRollSettled && !this.recordStampTriggered) {
        this.recordStampTriggered = true;
        this.recordStamp.trigger();
        SoundEngine.playBreakthrough();
        this.fx.onBurst?.(688, 95, recBreak.kind === 'club_history' ? THEME.GOLD_LIGHT : THEME.LIME);
        if (recBreak.kind === 'club_history') {
          this.fx.onShake?.(4, 0.16);
        }
      }
      if (recBreak && this.recordStampTriggered) {
        const stTf = this.recordStamp.getTransform();
        if (stTf.active || stTf.settled) {
          const badgeW = 212;
          const badgeH = 24;
          const bx = 782 - badgeW;
          const by = 82;
          const bg = recBreak.kind === 'club_history' ? THEME.VERMILION : THEME.COBALT;
          const lbl = recBreak.kind === 'club_history' ? tr('pm.rec_club_history') : tr('pm.rec_season_high');
          ctx.save();
          ctx.globalAlpha = stTf.alpha;
          ctx.translate(bx + badgeW / 2, by + badgeH / 2);
          ctx.scale(stTf.scaleX, stTf.scaleY);
          drawBadge(ctx, -badgeW / 2, -badgeH / 2, badgeW, badgeH, lbl, bg, THEME.GOLD_HOT);
          ctx.restore();
        }
      }

      // 点击比分卡可一键跳过数字滚动
      if (!this.rollSkipped && (pScore < 1 || pFunds < 1)) {
        drawText(ctx, tr('pm.skip_roll_hint'), 782, 272, { size: 12, color: THEME.TX3, align: 'right' });
        hits.add(16, 70, 780, 216, () => {
          this.rollSkipped = true;
          this.recapEnterTimer = Math.max(this.recapEnterTimer, 1.2);
          SoundEngine.playClick();
        });
      }

      // 队徽与暖纸大比分框
      drawClubCrest(ctx, 148, 124, 22, homeClub);
      const fHomeTitle = fitTextWithShrink(ctx, m.homeName + (homeClub.isUser ? tr('pm.me_suffix') : ''), 156, 16, { minSize: 12, bold: true });
      drawText(ctx, fHomeTitle.text, 180, 124, {
        size: fHomeTitle.size,
        bold: true,
        color: homeClub.isUser ? THEME.LIME : THEME.TX1,
        rawSize: true,
      });

      const animHomeScore = Math.round(m.homeScore * pScore);
      const animAwayScore = Math.round(m.awayScore * pScore);
      drawPrintCard(ctx, 342, 100, 128, 46, {
        paper: true,
        radius: 8,
        shadowOffset: 3,
        strokeColor: THEME.INK_LINE,
        lineWidth: 2.2,
      });
      const scoreSq = this.scorePulse.getSquash();
      ctx.save();
      ctx.translate(406, 123);
      ctx.scale(scoreSq.scaleX, scoreSq.scaleY);
      drawText(ctx, `${animHomeScore} : ${animAwayScore}`, 0, 0, {
        size: 27,
        bold: true,
        italic: true,
        color: this.scorePulse.isFlash() ? THEME.VERMILION : THEME.PAPER_INK,
        align: 'center',
        mono: true,
      });
      ctx.restore();

      drawClubCrest(ctx, 662, 124, 22, awayClub);
      const fAwayTitle = fitTextWithShrink(ctx, m.awayName + (awayClub.isUser ? tr('pm.me_suffix') : ''), 156, 16, { minSize: 12, bold: true });
      drawText(ctx, fAwayTitle.text, 630, 124, {
        size: fAwayTitle.size,
        bold: true,
        color: awayClub.isUser ? THEME.LIME : THEME.TX1,
        align: 'right',
        rawSize: true,
      });

      // 4 条双向数据对比条：三栏错位排版（[左值] [左条] [居中指标名] [右条] [右值]），彻底杜绝文字撞条！
      const h = m.stats.home;
      const a = m.stats.away;
      const totPoss = h.possessionTicks + a.possessionTicks || 1;
      const hPoss = Math.round((h.possessionTicks / totPoss) * 100);
      const aPoss = 100 - hPoss;
      const hDef = h.tackles + h.interceptions;
      const aDef = a.tackles + a.interceptions;

      const compRows: Array<{
        label: string;
        leftVal: number;
        rightVal: number;
        leftTxt: string;
        rightTxt: string;
      }> = [
        {
          label: tr('pm.stat_poss'),
          leftVal: hPoss,
          rightVal: aPoss,
          leftTxt: `${Math.round(hPoss * pBars)}%`,
          rightTxt: `${Math.round(aPoss * pBars)}%`,
        },
        {
          label: tr('pm.stat_shots'),
          leftVal: h.shots,
          rightVal: a.shots,
          leftTxt: `${Math.round(h.shots * pBars)}(${Math.round(h.shotsOnTarget * pBars)})`,
          rightTxt: `${Math.round(a.shots * pBars)}(${Math.round(a.shotsOnTarget * pBars)})`,
        },
        {
          label: tr('pm.stat_xg'),
          leftVal: h.xG,
          rightVal: a.xG,
          leftTxt: (h.xG * pBars).toFixed(2),
          rightTxt: (a.xG * pBars).toFixed(2),
        },
        {
          label: tr('pm.stat_def'),
          leftVal: hDef,
          rightVal: aDef,
          leftTxt: `${Math.round(hDef * pBars)}`,
          rightTxt: `${Math.round(aDef * pBars)}`,
        },
      ];

      const barCenterX = 406;
      const labelHalfW = isCJKLocale() ? 58 : 78;
      const halfBarMax = isCJKLocale() ? 186 : 166;
      const leftColColor = userIsHome ? THEME.BRASS : THEME.VERMILION;
      const rightColColor = !userIsHome ? THEME.LIME : THEME.COBALT;

      compRows.forEach((cr, ci) => {
        const ry = 166 + ci * 28;
        const sum = Math.max(0.01, cr.leftVal + cr.rightVal);
        const lRatio = (cr.leftVal / sum) * pBars;
        const rRatio = (cr.rightVal / sum) * pBars;
        const lW = Math.max(6, Math.round(lRatio * halfBarMax));
        const rW = Math.max(6, Math.round(rRatio * halfBarMax));

        const leftTrackRight = barCenterX - labelHalfW;
        const leftTrackX = leftTrackRight - halfBarMax;
        const rightTrackX = barCenterX + labelHalfW;

        drawText(ctx, cr.leftTxt, leftTrackX - 10, ry, {
          size: 12.5,
          bold: cr.leftVal >= cr.rightVal,
          color: cr.leftVal >= cr.rightVal ? leftColColor : THEME.TX2,
          align: 'right',
          mono: true,
        });
        drawRoundRect(ctx, leftTrackX, ry - 5, halfBarMax, 10, 4, THEME.BG_DEEP, THEME.INK_LINE, 1);
        drawRoundRect(ctx, leftTrackRight - lW, ry - 5, lW, 10, 4, leftColColor);

        const fLbl = fitTextWithShrink(ctx, cr.label, labelHalfW * 2 - 10, 12, { minSize: 9.5, bold: true });
        drawText(ctx, fLbl.text, barCenterX, ry, {
          size: fLbl.size,
          bold: true,
          color: THEME.TX1,
          align: 'center',
          rawSize: true,
        });

        drawRoundRect(ctx, rightTrackX, ry - 5, halfBarMax, 10, 4, THEME.BG_DEEP, THEME.INK_LINE, 1);
        drawRoundRect(ctx, rightTrackX, ry - 5, rW, 10, 4, rightColColor);
        drawText(ctx, cr.rightTxt, rightTrackX + halfBarMax + 10, ry, {
          size: 12.5,
          bold: cr.rightVal >= cr.leftVal,
          color: cr.rightVal >= cr.leftVal ? rightColColor : THEME.TX2,
          align: 'left',
          mono: true,
        });
      });

      // 右侧 MVP 暖纸头版卡 (x: 810..1264, w: 454, h: 216)
      const mvp = ratedList[0];
      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, pMvp));
      ctx.translate(0, (1 - Math.min(1, pMvp)) * 10);
      drawPrintCard(ctx, 810, 70, 454, 216, {
        paper: true,
        radius: 12,
        shadowOffset: 5,
        topBandColor: THEME.BRASS,
        strokeColor: THEME.INK_LINE,
        lineWidth: 2.5,
      });

      drawBadge(ctx, 826, 84, 148, 22, tr('pm.mvp_badge'), THEME.BG_DEEP, THEME.LIME);
      if (mvp) {
        const mp = mvp.player;
        const dp = mvp.dp;
        const shirtTxt = mp.shirtNumber ? `#${mp.shirtNumber} ` : '';
        if (mp.subbedIn) {
          drawBadge(ctx, 980, 84, 74, 22, tr('pm.super_sub_badge'), THEME.VERMILION, THEME.PAPER_CREAM);
        }
        const animRating = (mvp.rating * Math.min(1, pMvp)).toFixed(1);
        drawRoundRect(ctx, 1188, 80, 60, 42, 8, THEME.BG_DEEP, THEME.INK_LINE, 2);
        drawText(ctx, animRating, 1218, 101, {
          size: 21,
          bold: true,
          color: THEME.LIME,
          align: 'center',
          mono: true,
        });

        const fakeDp: DraftPlayer = dp ?? {
          id: mp.id,
          name: mp.name,
          role: mp.role,
          shirtNumber: mp.shirtNumber,
          attributes: mp.attributes,
          traits: mp.traits,
          fitness: mp.fitness,
          ca: 75,
          cost: 100,
          tier: 'A',
          age: 25,
          trait: mp.traits?.[0] ?? '',
          seasonStats: { appearances: 1, goals: mp.matchStats.goals, assists: mp.matchStats.assists, cleanSheets: 0, yellowCards: 0, redCards: 0 },
        };
        drawPlayerAvatar(ctx, 828, 118, 68, 86, fakeDp, club, { radius: 8 });

        drawBadge(ctx, 908, 120, 38, 18, mp.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        if (dp?.tier) drawBadge(ctx, 950, 120, 24, 18, dp.tier, tierColor(dp.tier));
        drawText(ctx, fitText(ctx, `${shirtTxt}${mp.name}`, 196, 18, true), 908, 154, {
          size: 18,
          bold: true,
          color: THEME.PAPER_INK,
        });

        const ms = mp.matchStats;
        const distKm = ((ms.distanceM ?? 0) / 1000).toFixed(1);
        const mvpLine1 = mp.role === 'GK'
          ? tr('pm.mvp_gk_line', { saves: ms.saves, passes: ms.passesSuccess, dist: distKm })
          : tr('pm.mvp_out_line', { goals: ms.goals, assists: ms.assists, def: ms.tackles + ms.interceptions, dist: distKm });
        drawText(ctx, mvpLine1, 908, 180, { size: 12, bold: true, color: THEME.PAPER_MUTED, mono: true });

        const mvpNote = mvp.isUnlocked
          ? `★ ${mvp.gainText}`
          : mvp.bestPartner
          ? tr('pm.mvp_partner', { partner: mvp.bestPartner, gain: mvp.gainText || tr('pm.mvp_core_drive') })
          : mvp.keyTrait
          ? tr('pm.mvp_trait', { trait: tTrait(mvp.keyTrait), gain: mvp.gainText || tr('pm.mvp_dominate') })
          : mvp.gainText || tr('pm.mvp_default_desc');
        drawRoundRect(ctx, 908, 198, 340, 32, 6, THEME.PAPER_WARM, THEME.INK_LINE, 1.4);
        drawText(ctx, fitText(ctx, mvpNote, 324, 12, true), 918, 214, {
          size: 12,
          bold: true,
          color: mvp.isUnlocked ? THEME.COBALT : THEME.PAPER_INK,
        });

        drawText(ctx, tr('pm.mvp_click_hint'), 1246, 266, { size: 12, bold: true, color: THEME.PAPER_MUTED, align: 'right' });
        if (dp) {
          hits.add(810, 70, 454, 216, () => {
            SoundEngine.playClick();
            this.fx.onInspectPlayer?.(dp);
          });
        }
      }
      ctx.restore();
    }

    // ==================== 4. Middle Row (y: 298..620, h: 322) ====================
    // 左栏（方案 B）：战后荣誉台（至多 3 枚大珐琅勋章 + 紧凑进球条 + 完整 3 行教练复盘）
    drawPrintCard(ctx, 16, 298, 620, 322, {
      paper: false,
      radius: 10,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });

    const standingsForMedals = league.getStandings();
    const myRankForMedals = standingsForMedals.findIndex(r => r.isUser) + 1;
    const oppNameForMedals = m ? (userSide === 'home' ? m.awayName : m.homeName) : '';
    const oppClubForMedals = oppNameForMedals
      ? st.clubs.find(c => c.name === oppNameForMedals || c.nameEn === oppNameForMedals || getClubDisplayName(c) === oppNameForMedals)
      : undefined;
    const oppRankForMedals = oppClubForMedals
      ? standingsForMedals.findIndex(r => r.clubId === oppClubForMedals.id) + 1
      : 0;
    const medalEval = m
      ? evaluatePostMatchMedals(m, club, { myRank: myRankForMedals, oppRank: oppRankForMedals, maxMedals: 3 })
      : null;
    const isValiantLossNow = medalEval?.isValiantLoss ?? false;

    drawText(ctx, tr('pm.honor_podium_title'), 32, 318, { size: 13.5, bold: true, color: THEME.GOLD_LIGHT });
    if (isValiantLossNow) {
      drawText(ctx, tr('pm.honor_podium_valiant'), 620, 318, { size: 12, bold: true, color: THEME.BRASS, align: 'right' });
    } else if (medalEval && medalEval.totalEarned > 0) {
      drawText(ctx, tr('pm.honor_podium_count', { n: medalEval.totalEarned }), 620, 318, {
        size: 12,
        bold: true,
        color: THEME.LIME,
        align: 'right',
      });
    }

    if (m) {
      const podiumX = 30, podiumY = 334, podiumW = 592, podiumH = 158;
      const showMedals = medalEval?.medals ?? [];

      if (showMedals.length > 0) {
        const cnt = showMedals.length;
        const cardGap = 10;
        const cardW = Math.min(190, Math.floor((podiumW - cardGap * (cnt - 1)) / cnt));
        const totalCardsW = cnt * cardW + (cnt - 1) * cardGap;
        const cardsStartX = podiumX + Math.round((podiumW - totalCardsW) / 2);
        const cardY = podiumY + 2;
        const cardH = podiumH - 4;

        showMedals.forEach((md, mi) => {
          const startT = 0.36 + mi * 0.16;
          const rawU = this.rollSkipped ? 1 : Math.max(0, Math.min(1, (this.recapEnterTimer - startT) / 0.36));
          if (rawU <= 0.01) return;
          const pop = easeOutBack(rawU);
          const sc = 0.78 + 0.22 * pop;
          const dy = Math.round(-10 * (1 - easeOutCubic(rawU)));
          const cx = cardsStartX + mi * (cardW + cardGap) + cardW / 2;
          const cy = cardY + cardH / 2;
          if (rawU >= 0.72 && !this.medalBurstFlags[mi]) {
            this.medalBurstFlags[mi] = true;
            this.fx.onBurst?.(cx, cardY + 46, md.accent);
          }
          ctx.save();
          ctx.globalAlpha = Math.min(1, rawU * 1.5);
          ctx.translate(cx, cy + dy);
          ctx.scale(sc, sc);

          // PITCH PRINT 荣誉铭牌底座
          drawRoundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 8, THEME.BG_DEEP, md.accent, 1.8);
          ctx.fillStyle = md.accent;
          ctx.fillRect(-cardW / 2 + 8, -cardH / 2 + 1, cardW - 16, 4);

          // 76×76 珐琅勋章贴纸（优先真图，未切图时使用程序化金属珐琅章）
          const badgeCy = -cardH / 2 + 49;
          const badgeSize = 76;
          const medalImg = AssetLoader.getPostMatchMedalImage(md.id);
          if (medalImg && typeof ctx.drawImage === 'function') {
            ctx.drawImage(medalImg, -badgeSize / 2, badgeCy - badgeSize / 2, badgeSize, badgeSize);
          } else {
            this.renderProceduralMedalBadge(ctx, md, 0, badgeCy, badgeSize);
          }

          // 勋章名
          const fTitle = fitTextWithShrink(ctx, md.title, cardW - 18, 13.5, { minSize: 11, bold: true });
          drawText(ctx, fTitle.text, 0, cardH / 2 - 44, {
            size: fTitle.size,
            bold: true,
            color: THEME.TX1,
            align: 'center',
            rawSize: true,
          });

          // 数值胶囊
          const pillW = Math.min(cardW - 24, 126);
          drawRoundRect(ctx, -pillW / 2, cardH / 2 - 30, pillW, 20, 5, THEME.BG_CARD_DARK, md.accent, 1.2);
          const fMet = fitTextWithShrink(ctx, md.metric, pillW - 10, 11.5, { minSize: 10, bold: true });
          drawText(ctx, fMet.text, 0, cardH / 2 - 20, {
            size: fMet.size,
            bold: true,
            color: md.accent,
            align: 'center',
            mono: true,
            rawSize: true,
          });

          // 落位黄铜扫光
          const shimmerElapsed = this.recapEnterTimer - (startT + 0.24);
          if (!this.rollSkipped && shimmerElapsed >= 0 && shimmerElapsed <= 0.44) {
            drawFoilShimmer(ctx, -cardW / 2, -cardH / 2, cardW, cardH, shimmerElapsed / 0.44, 'rgba(216, 168, 66, 0.34)');
          }
          ctx.restore();
        });
      } else {
        drawRoundRect(ctx, podiumX, podiumY + 2, podiumW, podiumH - 4, 8, THEME.BG_DEEP, THEME.INK_LINE, 1.5);
        drawIcon(ctx, 'shield', podiumX + podiumW / 2, podiumY + 52, 34, THEME.TX3);
        drawText(ctx, tr('pm.honor_podium_empty'), podiumX + podiumW / 2, podiumY + 96, {
          size: 14,
          bold: true,
          color: THEME.TX2,
          align: 'center',
        });
        drawText(ctx, tr('pm.honor_podium_empty_sub'), podiumX + podiumW / 2, podiumY + 120, {
          size: 12,
          color: THEME.TX3,
          align: 'center',
        });
      }

      // 底部：紧凑进球条（最多 4 枚）+ 完整 3 行教练赛后复盘
      const goals = m.events.filter(e => e.type === 'goal').slice(0, 4);
      const evBoxY = 500;
      const evBoxH = 108;
      drawRoundRect(ctx, 30, evBoxY, 592, evBoxH, 8, THEME.BG_CARD_DARK, THEME.INK_LINE, 1.5);
      if (goals.length === 0) {
        drawText(ctx, tr('pm.no_goals_line'), 44, evBoxY + 18, { size: 12, color: THEME.TX2 });
      } else {
        const gGap = 6;
        const gW = Math.min(182, Math.floor((572 - gGap * (goals.length - 1)) / goals.length));
        goals.forEach((g, gi) => {
          const gx = 40 + gi * (gW + gGap);
          const isUserGoal = g.team === userSide;
          drawRoundRect(ctx, gx, evBoxY + 6, gW, 22, 5, THEME.BG_DEEP, isUserGoal ? THEME.LIME : THEME.VERMILION, 1.2);
          drawText(ctx, fitText(ctx, `${g.minute}' ${g.playerName}`, gW - 10, 12, true), gx + gW / 2, evBoxY + 17, {
            size: 12,
            bold: true,
            color: isUserGoal ? THEME.LIME : THEME.RED_LIGHT,
            align: 'center',
          });
        });
      }
      drawWrappedText(ctx, st.lastMatchReview || tr('pm.default_review'), 42, evBoxY + 38, 568, 18, {
        size: 12,
        color: THEME.TX1,
        maxLines: 3,
      });
    }

    // 右栏（方案 B）：三 Tab 面板（评分 / 本轮赛果 / 动量轴）(x: 650..1264, w: 614, h: 322)
    drawPrintCard(ctx, 650, 298, 614, 322, {
      paper: false,
      radius: 10,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    drawButton(ctx, hits, 666, 306, 162, 26, tr('pm.tab_ratings', { n: ratedList.length }), () => {
      this.recapTab = 'analytics';
    }, { active: this.recapTab === 'analytics', fontSize: 12 });
    drawButton(ctx, hits, 834, 306, 118, 26, tr('pm.tab_fixtures'), () => {
      this.recapTab = 'results';
    }, { active: this.recapTab === 'results', fontSize: 12 });
    drawButton(ctx, hits, 958, 306, 118, 26, tr('pm.tab_momentum'), () => {
      this.recapTab = 'momentum';
    }, { active: this.recapTab === 'momentum', fontSize: 12 });

    if (this.recapTab === 'analytics' && m) {
      const pageSize = 6;
      const totalPages = Math.max(1, Math.ceil(ratedList.length / pageSize));
      if (this.ratingPage >= totalPages) this.ratingPage = totalPages - 1;
      const slice = ratedList.slice(this.ratingPage * pageSize, (this.ratingPage + 1) * pageSize);

      const avgRating = ratedList.length > 0
        ? (ratedList.reduce((s, r) => s + r.rating, 0) / ratedList.length).toFixed(1)
        : '6.5';
      const totalChemGain = ratedList.reduce((s, r) => s + (growthMap[r.player.id]?.chemGain ?? 0), 0);
      const fAvg = fitTextWithShrink(ctx, tr('pm.team_avg_chem', { avg: avgRating, chem: totalChemGain.toFixed(0) }), 164, 11.5, { minSize: 10, bold: true });
      drawText(ctx, fAvg.text, 1248, 319, {
        size: fAvg.size,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'right',
        rawSize: true,
      });

      slice.forEach((item, localIdx) => {
        const globalIdx = this.ratingPage * pageSize + localIdx;
        const rowP = easeOutCubic(Math.max(0.05, Math.min(1, (t - 0.25 - localIdx * 0.05) / 0.28)));
        const rx = 666 + (1 - rowP) * 16;
        const ry = 340 + localIdx * 40;
        const rw = 582;
        const rh = 36;
        const isMvp = globalIdx === 0;
        const rColor = item.rating >= 8.0 ? THEME.LIME : item.rating >= 7.0 ? THEME.BRASS : THEME.TX1;

        ctx.save();
        ctx.globalAlpha = rowP;
        drawRoundRect(
          ctx,
          rx,
          ry,
          rw,
          rh,
          6,
          isMvp ? THEME.BG_PITCH_ALT : THEME.BG_CARD_DARK,
          isMvp ? THEME.BRASS : item.isUnlocked ? THEME.COBALT : THEME.INK_LINE,
          isMvp || item.isUnlocked ? 1.8 : 1.2
        );

        if (isMvp) {
          drawBadge(ctx, rx + 8, ry + 8, 36, 20, 'MVP', THEME.BRASS, THEME.PAPER_INK);
        } else {
          drawText(ctx, `#${globalIdx + 1}`, rx + 24, ry + 18, { size: 12, bold: true, color: THEME.TX3, align: 'center', mono: true });
        }
        drawBadge(
          ctx,
          rx + 50,
          ry + 9,
          34,
          18,
          item.player.subbedIn ? tr('pm.sub') : tr('pm.starter'),
          item.player.subbedIn ? THEME.COBALT : THEME.BG_DEEP,
          item.player.subbedIn ? THEME.PAPER_CREAM : THEME.TX2
        );
        drawBadge(ctx, rx + 88, ry + 9, 34, 18, item.player.role, THEME.BG_DEEP, THEME.TX1);
        drawText(ctx, fitText(ctx, item.player.name, 110, 12.5, true), rx + 128, ry + 18, {
          size: 12.5,
          bold: true,
          color: isMvp ? THEME.GOLD_LIGHT : THEME.TX1,
        });

        let sx = rx + 246;
        item.statIcons.forEach(si => {
          sx += drawStatMicro(ctx, si.ic, `${si.val}`, sx, ry + 18, {
            iconSize: 11,
            fontSize: 12,
            iconColor: THEME.TX3,
            valueColor: THEME.TX1,
            gap: 3,
          });
          sx += 10;
        });

        if (item.gainText) {
          drawText(ctx, item.gainText, rx + rw - 58, ry + 18, {
            size: 12,
            bold: item.isUnlocked,
            color: item.isUnlocked ? THEME.LIME : THEME.GREEN,
            align: 'right',
          });
        } else if (item.keyTrait) {
          drawText(ctx, fitText(ctx, `[${tTrait(item.keyTrait)}]`, 86, 12), rx + rw - 58, ry + 18, {
            size: 12,
            color: '#C4B5FD',
            align: 'right',
          });
        }

        drawRoundRect(ctx, rx + rw - 48, ry + 5, 40, 26, 5, THEME.BG_DEEP, rColor, 1.4);
        drawText(ctx, item.rating.toFixed(1), rx + rw - 28, ry + 18, {
          size: 13,
          bold: true,
          color: rColor,
          align: 'center',
          mono: true,
        });
        ctx.restore();

        if (item.dp) {
          hits.add(rx, ry, rw, rh, () => {
            SoundEngine.playClick();
            this.fx.onInspectPlayer?.(item.dp!);
          });
        }
      });

      drawButton(ctx, hits, 666, 584, 86, 26, tr('pm.prev_page'), () => {
        this.ratingPage = Math.max(0, this.ratingPage - 1);
      }, { disabled: this.ratingPage === 0, fontSize: 12 });
      drawText(ctx, tr('pm.page_players', { cur: this.ratingPage + 1, total: totalPages, n: ratedList.length }), 957, 597, {
        size: 12,
        color: THEME.TX2,
        align: 'center',
      });
      drawButton(ctx, hits, 1162, 584, 86, 26, tr('pm.next_page'), () => {
        this.ratingPage = Math.min(totalPages - 1, this.ratingPage + 1);
      }, { disabled: this.ratingPage >= totalPages - 1, fontSize: 12 });
    } else if (this.recapTab === 'momentum' && m) {
      const fLeg = fitTextWithShrink(ctx, tr('pm.mom_legend'), 166, 11, { minSize: 9.5 });
      drawText(ctx, fLeg.text, 1248, 319, {
        size: fLeg.size,
        color: THEME.TX3,
        align: 'right',
        rawSize: true,
      });
      this.renderMomentumChart(ctx, m, club, userSide, t, 666, 342, 582, 266);
    } else {
      const targetRound = rd ? rd.roundCompleted : st.currentRound - 1;
      const fixtures = st.fixtures.filter(f => f.round === targetRound && f.played);
      const fPageSize = 8;
      const fPages = Math.max(1, Math.ceil(fixtures.length / fPageSize));
      if (this.resultsPage >= fPages) this.resultsPage = fPages - 1;
      const fSlice = fixtures.slice(this.resultsPage * fPageSize, (this.resultsPage + 1) * fPageSize);

      fSlice.forEach((fx, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const bx = 666 + col * 296;
        const by = 342 + row * 58;
        const h = st.clubs.find(c => c.id === fx.homeClubId)!;
        const a = st.clubs.find(c => c.id === fx.awayClubId)!;
        const hasUser = h.isUser || a.isUser;
        drawRoundRect(ctx, bx, by, 286, 50, 7, THEME.BG_CARD_DARK, hasUser ? THEME.BRASS : THEME.INK_LINE, hasUser ? 2 : 1.4);
        drawText(ctx, fitText(ctx, h.name, 96, 12, h.isUser), bx + 114, by + 25, {
          size: 12,
          bold: h.isUser,
          align: 'right',
          color: h.isUser ? THEME.LIME : THEME.TX1,
        });
        drawText(ctx, `${fx.homeGoals}:${fx.awayGoals}`, bx + 143, by + 25, {
          size: 14,
          bold: true,
          align: 'center',
          mono: true,
          color: THEME.GOLD_LIGHT,
        });
        drawText(ctx, fitText(ctx, a.name, 96, 12, a.isUser), bx + 172, by + 25, {
          size: 12,
          bold: a.isUser,
          align: 'left',
          color: a.isUser ? THEME.LIME : THEME.TX1,
        });
      });

      if (fPages > 1) {
        drawButton(ctx, hits, 666, 584, 86, 26, tr('pm.prev_page'), () => {
          this.resultsPage = Math.max(0, this.resultsPage - 1);
        }, { disabled: this.resultsPage === 0, fontSize: 12 });
        drawText(ctx, tr('pm.page_fixtures', { cur: this.resultsPage + 1, total: fPages, n: fixtures.length }), 957, 597, {
          size: 12,
          color: THEME.TX2,
          align: 'center',
        });
        drawButton(ctx, hits, 1162, 584, 86, 26, tr('pm.next_page'), () => {
          this.resultsPage = Math.min(fPages - 1, this.resultsPage + 1);
        }, { disabled: this.resultsPage >= fPages - 1, fontSize: 12 });
      }
    }
    ctx.restore();

    // ==================== 5. Bottom Action & Rewards Bar (y: 632..706, h: 74) ====================
    drawPrintCard(ctx, 16, 632, 824, 74, {
      paper: false,
      radius: 10,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    const userWonNow = m ? ((m.homeName === club.name ? m.homeScore : m.awayScore) > (m.homeName === club.name ? m.awayScore : m.homeScore)) : true;
    const rwThumb = AssetLoader.get(userWonNow ? 'reward_win' : 'reward_draw');
    if (rwThumb && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(26, 640, 92, 58, 6);
      ctx.clip();
      ctx.drawImage(rwThumb, 26, 640, 92, 58);
      ctx.restore();
    } else {
      drawRewardIllustration(ctx, userWonNow, 26, 640, 92, 58);
    }

    const rewardTitle = hasPendingCardUnlock
      ? tr('pm.bar_tut_card')
      : hasPendingReward
      ? tr('pm.bar_reward_ready')
      : rd
      ? tr('pm.bar_redraft_ready')
      : tr('pm.bar_settled');
    drawText(ctx, rewardTitle, 130, 653, { size: 13.5, bold: true, color: THEME.GOLD_LIGHT });
    drawText(
      ctx,
      hasPendingReward
        ? (isValiantLossNow ? tr('pm.bar_sub_valiant') : tr('pm.bar_sub_pending'))
        : tr('pm.bar_sub_settled'),
      130,
      673,
      { size: 12, bold: isValiantLossNow && hasPendingReward, color: isValiantLossNow && hasPendingReward ? THEME.GOLD_LIGHT : THEME.TX2 }
    );

    const popAlpha = Math.max(0.1, Math.min(1, pRewards));
    ctx.save();
    ctx.globalAlpha = popAlpha;
    const fundsEarned = summary?.fundsEarned ?? 0;
    const metaGain = summary?.metaGain ?? 0;
    const standingsNow = league.getStandings();
    const curRank = summary?.rankAfter ?? (standingsNow.findIndex(r => r.isUser) + 1);
    const prevRank = summary?.rankBefore ?? curRank;
    const rankDelta = prevRank - curRank;

    const countFunds = Math.round(fundsEarned * pFunds);
    drawRoundRect(ctx, 412, 644, 136, 50, 8, THEME.BG_DEEP, THEME.LIME, 1.4);
    drawText(ctx, tr('pm.funds_earned'), 480, 658, { size: 12, color: THEME.TX2, align: 'center' });
    const fSq = this.fundsPulse.getSquash();
    ctx.save();
    ctx.translate(480, 678);
    ctx.scale(fSq.scaleX, fSq.scaleY);
    drawText(ctx, `+${formatAmount(countFunds)}`, 0, 0, {
      size: 14.5,
      bold: true,
      color: this.fundsPulse.isFlash() ? THEME.GOLD_HOT : THEME.LIME,
      align: 'center',
      mono: true,
    });
    ctx.restore();

    drawRoundRect(ctx, 556, 644, 114, 50, 8, THEME.BG_DEEP, THEME.COBALT, 1.4);
    drawText(ctx, tr('pm.meta_pts'), 613, 658, { size: 12, color: THEME.TX2, align: 'center' });
    drawText(ctx, `+${metaGain} pt`, 613, 678, { size: 14.5, bold: true, color: '#7DD3FC', align: 'center', mono: true });

    const rankCol = rankDelta > 0 ? THEME.LIME : rankDelta < 0 ? THEME.VERMILION : THEME.BRASS;
    const rankSub = rankDelta > 0 ? tr('pm.rank_up', { n: rankDelta }) : rankDelta < 0 ? tr('pm.rank_down', { n: Math.abs(rankDelta) }) : tr('pm.rank_steady');
    drawRoundRect(ctx, 678, 644, 150, 50, 8, THEME.BG_DEEP, rankCol, 1.4);
    drawText(ctx, tr('pm.rank_pos', { rank: curRank }), 753, 658, { size: 13, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
    drawText(ctx, rankSub, 753, 678, { size: 12, bold: true, color: rankCol, align: 'center' });
    ctx.restore();

    drawButton(ctx, hits, 856, 632, 408, 74, nextActionLabel, goNext, { variant: 'gold', fontSize: 16.5 });
    drawFoilShimmer(ctx, 856, 632, 408, 74, this.animClock * 1.15, 'rgba(254, 240, 138, 0.30)');
  }

  private renderCardUnlockView(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    onContinue: () => void,
    onSave: () => void
  ): void {
    const st = league.getState();
    const rd = st.reDraft;
    const rw = st.pendingPostMatchReward!;
    const tc = rw.tutorialCardUnlock!;
    const card = tc.card;
    const stage = tc.stage ?? (card.comboRule ? 'combo' : card.timingCondition ? 'timing' : 'skill');

    const stageMeta =
      stage === 'combo'
        ? {
            num: '1/3',
            title: tr('pm.tut_combo_title'),
            accent: THEME.VIOLET,
            flowLeft: tr('pm.tut_combo_left', { opener: tc.openerName || tr('pm.tut_combo_opener_fallback') }),
            flowRight: tr('pm.tut_combo_right', { card: card.name }),
            howToPlay: tr('pm.tut_combo_how'),
          }
        : stage === 'timing'
        ? {
            num: '2/3',
            title: tr('pm.tut_free_title'),
            accent: THEME.LIME,
            flowLeft: tr('pm.tut_free_left'),
            flowRight: tr('pm.tut_free_right', { card: card.name }),
            howToPlay: tr('pm.tut_free_how'),
          }
        : {
            num: '3/3',
            title: tr('pm.tut_ult_title'),
            accent: THEME.BRASS,
            flowLeft: tr('pm.tut_ult_left', { card: card.name }),
            flowRight: tr('pm.tut_ult_right'),
            howToPlay: tr('pm.tut_ult_how'),
          };

    drawPrintCard(ctx, 16, 14, 1248, 56, { paper: false, radius: 10, shadowOffset: 3, strokeColor: THEME.INK_LINE, lineWidth: 2 });
    drawButton(ctx, hits, 28, 24, 104, 36, tr('pm.back_report'), () => {
      this.viewMode = 'recap';
    }, { variant: 'ghost', fontSize: 12 });
    drawBadge(ctx, 152, 29, 210, 26, tr('pm.tut_stage_badge', { num: stageMeta.num }), THEME.BG_DEEP, stageMeta.accent);
    drawText(ctx, tr('pm.tut_unlock_title', { title: stageMeta.title }), 382, 42, { size: 17, bold: true, color: THEME.GOLD_LIGHT });

    drawPrintCard(ctx, 90, 96, 1100, 566, {
      paper: false,
      radius: 14,
      shadowOffset: 6,
      topBandColor: stageMeta.accent,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });

    drawText(ctx, tr('pm.tut_confirm_sub'), 640, 134, {
      size: 16,
      bold: true,
      color: THEME.GOLD_LIGHT,
      align: 'center',
    });

    const cx = 140;
    const cy = 170;
    const cw = 300;
    const ch = 366;
    drawPrintCard(ctx, cx, cy, cw, ch, {
      paper: true,
      radius: 12,
      shadowOffset: 5,
      topBandColor: stageMeta.accent,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });

    drawBadge(ctx, cx + 16, cy + 16, 56, 26, `E${card.cost}`, THEME.BG_DEEP, THEME.LIME);
    drawBadge(ctx, cx + 80, cy + 16, 102, 26, stageMeta.title, THEME.INK_LINE, THEME.PAPER_CREAM);
    if (card.maxUses) {
      drawBadge(ctx, cx + cw - 82, cy + 16, 66, 26, tr('pm.uses_left', { n: card.maxUses }), THEME.VIOLET, THEME.PAPER_CREAM);
    }

    drawText(ctx, card.name, cx + cw / 2, cy + 84, { size: 22, bold: true, color: THEME.PAPER_INK, align: 'center' });
    drawRoundRect(ctx, cx + 22, cy + 114, cw - 44, 158, 8, THEME.PAPER_WARM, THEME.INK_LINE, 1.5);
    drawWrappedText(ctx, card.summary || card.name, cx + 34, cy + 134, cw - 68, 24, {
      size: 13.5,
      color: THEME.PAPER_INK,
      maxLines: 5,
    });

    drawBadge(ctx, cx + 24, cy + ch - 46, cw - 48, 28, card.isBase ? tr('pm.card_base_badge') : tr('pm.card_tier_badge', { tier: card.tier ?? 1 }), THEME.BG_DEEP, THEME.LIME);

    const rx = 472;
    const ry = 170;
    const rwBox = 668;
    const rhBox = 366;
    drawPrintCard(ctx, rx, ry, rwBox, rhBox, {
      paper: false,
      radius: 12,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    drawText(ctx, tr('pm.tut_how_title'), rx + 24, ry + 34, { size: 18, bold: true, color: THEME.GOLD_LIGHT });

    drawRoundRect(ctx, rx + 22, ry + 58, rwBox - 44, 84, 8, THEME.BG_DEEP, stageMeta.accent, 1.5);
    drawText(ctx, tr('pm.tut_flow_lbl'), rx + 36, ry + 76, { size: 12, bold: true, color: THEME.TX2 });
    drawRoundRect(ctx, rx + 36, ry + 90, 264, 38, 6, THEME.BG_CARD_DARK, THEME.INK_LINE, 1.4);
    drawText(ctx, fitText(ctx, stageMeta.flowLeft, 248, 12.5), rx + 168, ry + 109, {
      size: 12.5,
      bold: true,
      color: THEME.TX1,
      align: 'center',
    });
    drawText(ctx, '──▶', rx + 334, ry + 109, { size: 15, bold: true, color: stageMeta.accent, align: 'center' });
    drawRoundRect(ctx, rx + 368, ry + 90, 264, 38, 6, THEME.BG_PITCH_ALT, stageMeta.accent, 1.5);
    drawText(ctx, fitText(ctx, stageMeta.flowRight, 248, 12.5), rx + 500, ry + 109, {
      size: 12.5,
      bold: true,
      color: stageMeta.accent,
      align: 'center',
    });

    drawRoundRect(ctx, rx + 22, ry + 156, rwBox - 44, 92, 8, THEME.BG_PITCH_ALT, THEME.LIME, 1.4);
    drawText(ctx, tr('pm.tut_core_lbl'), rx + 36, ry + 176, { size: 12, bold: true, color: THEME.LIME });
    drawWrappedText(ctx, tc.tip, rx + 36, ry + 196, rwBox - 72, 24, {
      size: 14.5,
      bold: true,
      color: THEME.TX1,
      maxLines: 2,
    });

    drawRoundRect(ctx, rx + 22, ry + 262, rwBox - 44, 86, 8, THEME.BG_DEEP, THEME.INK_LINE, 1.4);
    drawText(ctx, tr('pm.tut_tip_lbl'), rx + 36, ry + 282, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    drawWrappedText(ctx, stageMeta.howToPlay, rx + 36, ry + 302, rwBox - 72, 22, {
      size: 13,
      color: THEME.TX1,
      maxLines: 2,
    });

    drawButton(
      ctx,
      hits,
      410,
      574,
      460,
      54,
      tr('pm.tut_accept_cta', { card: card.name }),
      () => {
        league.claimTutorialCardUnlock();
        SoundEngine.playRewardChime();
        this.fx.onBurst?.(640, 320, stageMeta.accent);
        this.fx.onBurst?.(420, 340, THEME.GOLD_LIGHT);
        onSave();
        const hasPendingReward = !rw.completed;
        if (hasPendingReward) {
          this.catEnterTimer = 0;
          this.packAnim = null;
          this.resetCardRevealAnim();
          this.viewMode = 'reward';
        } else if (rd) {
          this.viewMode = 'redraft';
        } else {
          onContinue();
        }
      },
      { variant: 'gold', fontSize: 16 }
    );
  }

  private renderRewardView(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    onContinue: () => void,
    onSave: () => void
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const rw = st.pendingPostMatchReward!;
    const pickedSet = new Set(rw.pickedOptionIds ?? []);
    const picksLeft = rw.picksRemaining ?? (rw.completed ? 0 : 1);

    const PILLAR_META: Record<PostMatchPillar, { label: string; color: string; icon: IconName }> = {
      build: { label: tr('pm.pillar_build'), color: THEME.VIOLET, icon: 'sparkle' },
      growth: { label: tr('pm.pillar_growth'), color: THEME.COBALT, icon: 'star' },
      ops: { label: tr('pm.pillar_ops'), color: '#15803D', icon: 'trophy' },
      risk: { label: tr('pm.pillar_risk'), color: THEME.VERMILION, icon: 'bolt' },
    };

    const getPillar = (opt: PostMatchRewardOption): PostMatchPillar => {
      if (opt.pillar) return opt.pillar;
      if (opt.v6RogueReward || opt.delayedTagReward || opt.perk) return 'build';
      if (opt.opsReward) return 'ops';
      if (opt.interactiveEvent || opt.gamble || opt.dynamicContract || opt.pactReward) return 'risk';
      return 'growth';
    };

    // ==================== 1. 顶部操作栏 ====================
    drawPrintCard(ctx, 16, 14, 1248, 56, {
      paper: false,
      radius: 10,
      shadowOffset: 3,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    drawButton(ctx, hits, 28, 24, 104, 36, tr('pm.back_report'), () => {
      this.viewMode = 'recap';
    }, { variant: 'ghost', fontSize: 12 });

    const isMs = !!rw.isMilestone;
    const cadence = rw.cadence ?? 'normal';
    const titleBadgeText = isMs
      ? tr('pm.rw_title_milestone')
      : cadence === 'crisis'
      ? tr('pm.rw_title_streak')
      : cadence === 'focus'
      ? tr('pm.rw_title_big')
      : tr('pm.rw_title_normal');
    const titleBadgeBg = isMs ? THEME.BRASS : cadence === 'crisis' ? THEME.VERMILION : THEME.BG_DEEP;
    const titleBadgeCol = isMs ? THEME.PAPER_INK : cadence === 'crisis' ? THEME.PAPER_CREAM : THEME.LIME;
    drawBadge(ctx, 148, 28, 198, 28, titleBadgeText, titleBadgeBg, titleBadgeCol);

    if (!rw.completed && (picksLeft > 1 || pickedSet.size > 0)) {
      drawBadge(
        ctx,
        356,
        28,
        184,
        28,
        tr('pm.rw_picks_left', { n: picksLeft }),
        THEME.VIOLET,
        THEME.PAPER_CREAM
      );
    }

    // 统一重抽按钮（球探热线 Lv.3 首抽免费 > 1 备战点 > 4 Meta）
    if ((rw.rerollsLeft ?? 0) > 0 && !rw.completed && !rw.pendingStatOptionId && !rw.pendingEventOptionId && pickedSet.size === 0) {
      const rogue = league.getV6SeasonRogue();
      const scoutWireLv = rogue.seasonRelics.includes('scout_wire') ? getRelicLevel(rogue, 'scout_wire') : 0;
      const isFreeReroll = scoutWireLv >= 3 && (rw.rerollsLeft ?? 0) >= 3;
      const canReroll = isFreeReroll || st.metaPointsTotal >= 2;
      const rerollLabel = isFreeReroll
        ? tr('pm.rw_reroll_free')
        : tr('pm.rw_reroll_meta');
      drawButton(
        ctx,
        hits,
        1060,
        24,
        190,
        36,
        rerollLabel,
        () => {
          const rRes = league.rerollPostMatchReward();
          if (rRes.ok) {
            this.resetCardRevealAnim();
            SoundEngine.playClick();
            onSave();
          }
        },
        { variant: 'primary', disabled: !canReroll, fontSize: 12 }
      );
    }

    if (rw.completed) {
      drawButton(
        ctx,
        hits,
        980,
        24,
        270,
        36,
        tr('pm.cta_next_portal'),
        () => {
          onSave();
          onContinue();
        },
        { variant: 'gold' }
      );
    }

    // ==================== 2. 状态 A：居中暖纸 A/B/C 记忆事件档案决策弹层 ====================
    if (rw.pendingEventOptionId && !rw.completed) {
      const evOpt = rw.options.find(o => o.id === rw.pendingEventOptionId);
      const ev = evOpt?.interactiveEvent;
      if (ev) {
        const mx = 200;
        const my = 96;
        const mw = 880;
        const mh = 564;
        drawPrintCard(ctx, mx, my, mw, mh, {
          paper: true,
          radius: 14,
          shadowOffset: 8,
          topBandColor: THEME.VERMILION,
          strokeColor: THEME.INK_LINE,
          lineWidth: 3,
        });

        drawButton(ctx, hits, mx + 22, my + 20, 108, 30, tr('pm.back_cards'), () => {
          league.closePendingPostMatchEvent();
          SoundEngine.playClick();
        }, { variant: 'ghost', fontSize: 12 });

        drawBadge(ctx, mx + 144, my + 22, 146, 26, ev.stageBadge, THEME.BG_DEEP, THEME.GOLD_LIGHT);
        drawBadge(ctx, mx + mw - 126, my + 22, 104, 26, `STAGE 0${ev.stage}`, THEME.PAPER_WARM, THEME.PAPER_INK);

        drawText(ctx, fitText(ctx, ev.title, mw - 160, 22, true), mx + 28, my + 78, {
          size: 22,
          bold: true,
          color: THEME.PAPER_INK,
        });

        // 记忆状态横幅
        let cursorY = my + 104;
        if (ev.memoryBanner) {
          drawRoundRect(ctx, mx + 28, cursorY, mw - 56, 32, 6, THEME.BG_DEEP, THEME.BRASS, 1.6);
          drawText(ctx, tr('pm.mem_banner', { text: fitText(ctx, ev.memoryBanner, mw - 120, 12.5, true) }), mx + 42, cursorY + 16, {
            size: 12.5,
            bold: true,
            color: THEME.GOLD_LIGHT,
          });
          cursorY += 42;
        }

        // 事件正文框（左侧嵌入事件专属模切贴纸）
        drawRoundRect(ctx, mx + 28, cursorY, mw - 56, 94, 8, THEME.PAPER_WARM, THEME.INK_LINE, 1.6);
        const hasEventArt = this.drawRewardOptionVisual(ctx, evOpt, mx + 76, cursorY + 47, 82, -2);
        const textX = hasEventArt ? mx + 128 : mx + 42;
        const textW = hasEventArt ? mw - 170 : mw - 84;
        drawWrappedText(ctx, ev.narrative, textX, cursorY + 18, textW, 22, {
          size: 14,
          color: THEME.PAPER_INK,
          maxLines: 3,
        });
        cursorY += 110;

        // A / B / C 三个明牌决策卡
        const fundsNow = league.getClubFunds();
        const prepNow = st.interMatchPrep?.actionsLeft ?? 0;
        ev.choices.forEach((ch, ci) => {
          const by = cursorY + ci * 92;
          const bw = mw - 56;
          const bh = 80;
          const disabled =
            !!ch.disabledReason ||
            (ch.requireFunds !== undefined && fundsNow < ch.requireFunds) ||
            (ch.requirePrepActions !== undefined && prepNow < ch.requirePrepActions);
          const hovered = !disabled && hits.isHovered(mx + 28, by, bw, bh);

          drawPrintCard(ctx, mx + 28, by, bw, bh, {
            paper: false,
            radius: 10,
            shadowOffset: hovered ? 5 : 3,
            strokeColor: disabled ? THEME.TX3 : hovered ? THEME.LIME : THEME.INK_LINE,
            lineWidth: hovered ? 2.5 : 1.8,
          });

          const keyCol = ch.key === 'A' ? THEME.BRASS : ch.key === 'B' ? THEME.COBALT : '#15803D';
          drawBadge(ctx, mx + 44, by + 24, 34, 32, ch.key, disabled ? THEME.BG_CARD_DARK : keyCol, ch.key === 'A' ? THEME.PAPER_INK : THEME.PAPER_CREAM);

          drawText(ctx, fitText(ctx, ch.label, bw - 260, 15, true), mx + 92, by + 26, {
            size: 15,
            bold: true,
            color: disabled ? THEME.TX3 : THEME.GOLD_LIGHT,
          });
          if (ch.costText) {
            drawBadge(ctx, mx + bw - 160, by + 14, 146, 22, ch.costText, THEME.VERMILION, THEME.PAPER_CREAM);
          }
          const effLine = disabled && ch.disabledReason ? tr('pm.choice_disabled', { reason: ch.disabledReason }) : ch.effectText;
          drawText(ctx, fitText(ctx, effLine, bw - 120, 12.5), mx + 92, by + 54, {
            size: 12.5,
            color: disabled ? '#FCA5A5' : THEME.TX1,
          });

          if (!disabled) {
            hits.add(mx + 28, by, bw, bh, () => {
              const res = league.resolvePostMatchEventChoice(evOpt!.id, ch.key);
              if (res.ok) {
                this.lastPickedOptionId = evOpt!.id;
                SoundEngine.playRewardChime();
                this.fx.onBurst?.(640, by + bh / 2, THEME.GOLD_LIGHT);
                onSave();
              }
            });
          }
        });
        return;
      }
    }

    // ==================== 3. 状态 B：精简选人抽屉（强化 / 位置改造 / 满编离队替换） ====================
    if (rw.pendingStatOptionId && !rw.completed) {
      const opt = rw.options.find(o => o.id === rw.pendingStatOptionId);
      const mode = rw.pendingPlayerSelectMode ?? 'buff';
      const isRoleConvert = mode === 'role_convert';
      const isReplaceDrop = mode === 'replace_drop';
      const isTraitForge = opt?.category === 'trait_forge';
      const starterSet = new Set(club.starterIds);
      const attrKey = opt?.statBoost?.attr ?? opt?.tempAttrBoost?.attr ?? 'shooting';
      const prefRoles = opt?.roleConversion?.preferredRoles ?? [];

      const poolBase = isRoleConvert
        ? club.squad.filter(p => p.role !== 'GK')
        : isReplaceDrop
        ? club.squad.filter(p => p.role !== 'GK')
        : club.squad;

      const scored = [...poolBase].map(p => {
        const isStarter = starterSet.has(p.id);
        let score = 0;
        if (isReplaceDrop) {
          score = (isStarter ? -100 : 40) + (100 - p.ca) * 1.5;
        } else if (isRoleConvert) {
          const sec = p.secondaryRoles ?? [];
          if (opt?.roleConversion?.mode === 'promote_primary') {
            const hasFitSec = sec.some(r => prefRoles.includes(r));
            score = (hasFitSec ? 80 : sec.length > 0 ? 40 : 0) + (isStarter ? 25 : 0) + p.ca * 0.5;
          } else {
            const outOfForm = !prefRoles.includes(p.role);
            score = (outOfForm ? 75 : 15) + (isStarter ? 20 : 0) + p.ca * 0.5;
          }
        } else if (isTraitForge) {
          const traitCount = (p.goldTraits?.length ?? 0) * 2 + (p.silverTraits?.length ?? 0);
          score = (isStarter ? 40 : 0) + p.ca * 0.5 + Math.max(0, 6 - traitCount) * 8;
        } else {
          score = (isStarter ? 40 : 0) + p.ca * 0.5 + Math.max(0, (p.pa ?? p.ca) - p.ca) * 0.6;
          if (attrKey === 'goalkeeping' && p.role === 'GK') score += 50;
          else if (attrKey === 'goalkeeping' && p.role !== 'GK') score -= 80;
          else if (attrKey === 'defending' && ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.role)) score += 25;
          else if (attrKey === 'passing' && ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role)) score += 25;
          else if (attrKey === 'shooting' && ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(p.role)) score += 25;
        }
        return { p, score };
      }).sort((a, b) => b.score - a.score);
      const recommended = scored[0]?.p;

      drawButton(ctx, hits, 42, 88, 96, 30, tr('pm.back_short'), () => {
        league.closePendingPostMatchEvent();
        SoundEngine.playClick();
      }, { variant: 'ghost', fontSize: 12 });

      const headerTitle = isReplaceDrop
        ? tr('pm.pick_replace_title', { name: opt?.player?.name ?? tr('pm.new_signing') })
        : isRoleConvert
        ? tr('pm.pick_role_title', { title: opt?.title ?? '' })
        : tr('pm.pick_selected_title', { title: opt?.title || tr('pm.special_boost') });
      drawText(ctx, fitText(ctx, headerTitle, 440, 14.5, true), 148, 103, { size: 14.5, bold: true, color: THEME.GOLD_LIGHT });

      const filters: Array<['all' | 'starters' | 'bench', string]> = [
        ['all', tr('pm.filter_all', { n: poolBase.length })],
        ['starters', tr('pm.starter')],
        ['bench', tr('pm.sub')],
      ];
      filters.forEach(([fk, fl], fi) => {
        drawButton(ctx, hits, 600 + fi * 82, 88, 76, 28, fl, () => {
          this.statTargetFilter = fk;
          this.statTargetPage = 0;
        }, { active: this.statTargetFilter === fk, fontSize: 12 });
      });

      if (recommended) {
        const quickLabel = isReplaceDrop
          ? tr('pm.quick_replace', { role: recommended.role, name: recommended.name })
          : tr('pm.quick_apply', { role: recommended.role, name: recommended.name });
        drawButton(
          ctx,
          hits,
          910,
          86,
          328,
          32,
          quickLabel,
          () => {
            this.lastPickedOptionId = rw.pendingStatOptionId!;
            league.applyPostMatchRewardOption(rw.pendingStatOptionId!, recommended.id);
            SoundEngine.playRewardChime();
            this.fx.onBurst?.(1074, 102, THEME.GOLD_LIGHT);
            onSave();
          },
          { variant: 'gold', fontSize: 12, icon: 'sparkle' }
        );
      }

      const filtered = scored
        .map(s => s.p)
        .filter(p =>
          this.statTargetFilter === 'starters' ? starterSet.has(p.id) :
          this.statTargetFilter === 'bench' ? !starterSet.has(p.id) : true
        );

      const pageSize = 12;
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      if (this.statTargetPage >= totalPages) this.statTargetPage = totalPages - 1;
      const visible = filtered.slice(this.statTargetPage * pageSize, (this.statTargetPage + 1) * pageSize);

      visible.forEach((p, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const cx = 42 + col * 302;
        const cy = 136 + row * 158;
        const cw = 288;
        const ch = 148;
        const isRec = recommended?.id === p.id;
        const isStarter = starterSet.has(p.id);
        const hovered = hits.isHovered(cx, cy, cw, ch);

        const pickerInfoLine = isRoleConvert
          ? { text: tr('pm.role_info', { role: p.role, sec: p.secondaryRoles?.join('/') || tr('pm.none') }), color: isRec ? THEME.COBALT : THEME.LIME, bold: true }
          : isReplaceDrop
            ? { text: tr('pm.replace_hint'), color: isRec ? THEME.VERMILION : '#FCA5A5' }
            : isTraitForge
              ? {
                  text: tr('pm.trait_info', {
                    g: p.goldTraits?.length ?? 0,
                    s: p.silverTraits?.slice(0, 2).map(s => tTrait(s)).join('/') || (p.trait ? tTrait(p.trait) : tr('pm.none')),
                  }),
                  color: isRec ? THEME.VERMILION : '#F472B6',
                }
              : {
                  text: tr('pm.cur_attr', { attr: opt?.statBoost?.attrLabel || opt?.tempAttrBoost?.attrLabel || tr('pm.attr_generic'), val: p.attributes[attrKey] }),
                  color: isRec ? THEME.COBALT : THEME.LIME,
                  bold: true,
                  mono: true,
                };

        renderPlayerCard(ctx, {
          x: cx,
          y: cy,
          w: cw,
          h: ch,
          variant: 'picker',
          club,
          player: p,
          roleLabel: p.role,
          roleBg: tierColor(p.tier),
          roleFg: '#FFFFFF',
          borderColor: hovered ? THEME.LIME : THEME.INK_LINE,
          bgColor: isRec ? THEME.PAPER_CREAM : THEME.BG_PANEL,
          borderWidth: hovered ? 2 : 1.5,
          isStarter,
          isRecommended: isRec,
          recommendedLabel: isReplaceDrop ? tr('pm.rec_replace') : tr('pm.rec_tag'),
          isHovered: hovered,
          pickerInfoLine,
        });

        drawButton(ctx, hits, cx + 10, cy + ch - 34, 68, 26, tr('pm.details_btn'), () => {
          this.fx.onInspectPlayer?.(p);
        }, { variant: 'ghost', fontSize: 12 });
        const actText = isReplaceDrop ? tr('pm.act_replace') : isRoleConvert ? tr('pm.act_role') : isTraitForge ? tr('pm.act_trait') : tr('pm.act_train');
        drawButton(ctx, hits, cx + 84, cy + ch - 34, cw - 94, 26, actText, () => {
          this.lastPickedOptionId = rw.pendingStatOptionId!;
          league.applyPostMatchRewardOption(rw.pendingStatOptionId!, p.id);
          SoundEngine.playRewardChime();
          this.fx.onBurst?.(cx + cw / 2, cy + ch / 2, THEME.GOLD_LIGHT);
          onSave();
        }, { variant: isRec ? 'gold' : 'primary', fontSize: 12 });
      });

      if (totalPages > 1) {
        drawButton(ctx, hits, 440, 622, 110, 32, tr('pm.page_prev_full'), () => {
          this.statTargetPage = Math.max(0, this.statTargetPage - 1);
        }, { disabled: this.statTargetPage === 0, fontSize: 12 });
        drawText(ctx, tr('pm.page_simple', { cur: this.statTargetPage + 1, total: totalPages }), 640, 638, { size: 12, color: THEME.TX2, align: 'center' });
        drawButton(ctx, hits, 730, 622, 110, 32, tr('pm.page_next_full'), () => {
          this.statTargetPage = Math.min(totalPages - 1, this.statTargetPage + 1);
        }, { disabled: this.statTargetPage >= totalPages - 1, fontSize: 12 });
      }
      return;
    }

    // ==================== 4. 状态 C：已完成领奖 — 紧凑拟物 PITCH PRINT 领奖回执票 ====================
    if (rw.completed) {
      const rolledOpt = rw.options.find(o => o.gamble?.rolledTier);
      const rolledTier = rolledOpt?.gamble?.rolledTier;
      const pickedOpt = rw.options.find(o => o.id === this.lastPickedOptionId) ?? rolledOpt ?? rw.options[0];
      const isStoryPicked = !!pickedOpt?.isStorylineChapter;
      const pMeta = pickedOpt ? PILLAR_META[getPillar(pickedOpt)] : PILLAR_META.build;
      const resCol = isStoryPicked
        ? THEME.VERMILION
        : rolledTier === 'jackpot'
        ? THEME.BRASS
        : rolledTier === 'negative'
        ? THEME.VERMILION
        : '#15803D';
      const resBadgeTxt = isStoryPicked
        ? tr('pm.res_story_act', { act: pickedOpt?.storylineAct ?? 1 })
        : rolledTier === 'jackpot'
        ? tr('pm.res_jackpot')
        : rolledTier === 'negative'
        ? tr('pm.res_cost')
        : pickedSet.size >= 2
        ? tr('pm.res_double')
        : tr('pm.res_applied');

      const mx = 310;
      const my = 166;
      const mw = 660;
      const mh = 344;
      const paperGrain = getPaperGrainPattern(ctx);
      const halftone = getHalftonePattern(ctx, true);

      drawPrintCard(ctx, mx, my, mw, mh, {
        paper: true,
        radius: 12,
        shadowOffset: 8,
        topBandColor: resCol,
        strokeColor: THEME.INK_LINE,
        lineWidth: 2.6,
      });

      if (paperGrain) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(mx + 2, my + 8, mw - 4, mh - 10, 10);
        ctx.clip();
        ctx.globalAlpha = 0.50;
        ctx.fillStyle = paperGrain;
        ctx.fillRect(mx, my, mw, mh);
        ctx.restore();
      }

      // 内部活字双线框
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 34, 28, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(mx + 10, my + 16, mw - 20, mh - 26, 8);
      ctx.stroke();
      ctx.restore();

      // 顶部左右各 1 枚眉标（绝不重复）
      drawBadge(ctx, mx + 26, my + 24, 194, 24, resBadgeTxt, isStoryPicked ? '#7F1D1D' : THEME.BG_DEEP, isStoryPicked ? '#FDE047' : THEME.LIME);
      drawBadge(
        ctx,
        mx + mw - 140,
        my + 24,
        114,
        24,
        isStoryPicked ? tr('pm.story_main_badge') : pMeta.label,
        isStoryPicked ? THEME.BRASS : pMeta.color,
        isStoryPicked ? THEME.PAPER_INK : THEME.PAPER_CREAM
      );

      // 中部左右均衡排布：左侧压凹贴纸窗 + 右侧无框标题与说明
      const boxX = mx + 28;
      const boxY = my + 68;
      const boxS = 148;
      drawRoundRect(ctx, boxX, boxY, boxS, boxS, 10, THEME.PAPER_WARM, 'rgba(24, 34, 28, 0.26)', 1.4);
      if (halftone) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(boxX + 1, boxY + 1, boxS - 2, boxS - 2, 9);
        ctx.clip();
        ctx.globalAlpha = 0.20;
        ctx.fillStyle = halftone;
        ctx.fillRect(boxX, boxY, boxS, boxS);
        ctx.restore();
      }

      if (pickedOpt?.player) {
        drawPlayerAvatar(ctx, boxX + 26, boxY + 14, 96, 120, pickedOpt.player, club, { radius: 8 });
        drawPlayerTraitStrip(ctx, pickedOpt.player, boxX + boxS / 2, boxY + boxS - 12, { size: 20, step: 22, align: 'center', maxCount: 4 });
      } else if (!this.drawRewardOptionVisual(ctx, pickedOpt, boxX + boxS / 2, boxY + boxS / 2, 122, -2)) {
        drawIcon(ctx, pMeta.icon, boxX + boxS / 2, boxY + boxS / 2, 52, pMeta.color);
      }

      const tx = boxX + boxS + 24;
      const tw = mw - (tx - mx) - 34;
      const titleLines = wrapTextLines(ctx, pickedOpt?.title || tr('pm.loot_fallback'), tw, 19, true).slice(0, 2);
      titleLines.forEach((line, li) => {
        drawText(ctx, line, tx, boxY + 26 + li * 25, {
          size: 19,
          bold: true,
          color: THEME.PAPER_INK,
        });
      });
      const summaryY = boxY + 26 + titleLines.length * 25 + 10;
      drawWrappedText(ctx, rw.summaryText || pickedOpt?.subtitle || tr('pm.loot_applied_fallback'), tx, summaryY, tw, 22, {
        size: 14,
        color: rolledTier === 'negative' ? THEME.VERMILION : THEME.PAPER_MUTED,
        maxLines: 3,
      });

      drawStamp(ctx, tr('pm.stamp_booked'), mx + mw - 72, boxY + boxS - 14, resCol, -12, 0.88);

      // 拟物票券撕口虚线分割
      const divY = my + 242;
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 34, 28, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(mx + 18, divY);
      ctx.lineTo(mx + mw - 18, divY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0F1A15';
      ctx.beginPath();
      ctx.arc(mx, divY, 7, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx + mw, divY, 7, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      drawButton(
        ctx,
        hits,
        mx + 140,
        my + 266,
        mw - 280,
        48,
        tr('pm.cta_return_home'),
        () => {
          onSave();
          onContinue();
        },
        { variant: 'gold', fontSize: 15.5 }
      );
      return;
    }

    // ==================== 5. 状态 D：一步到位直接展示 3 张 PITCH PRINT 实体卡 ====================
    const headingTxt = isMs
      ? tr('pm.sub_milestone', { round: rw.round, picks: picksLeft })
      : picksLeft > 1
      ? tr('pm.sub_double', { picks: picksLeft, done: pickedSet.size })
      : tr('pm.sub_normal');
    drawText(ctx, headingTxt, 640, 114, {
      size: 16.5,
      bold: true,
      color: isMs || picksLeft > 1 ? THEME.LIME : THEME.GOLD_LIGHT,
      align: 'center',
    });

    const optCount = rw.options.length;
    const allRevealed = rw.options.every((_, idx) => this.flipped[idx] && this.flipTimers[idx] >= 0.35);
    if (!allRevealed) {
      drawButton(ctx, hits, 1072, 98, 160, 32, tr('pm.flip_all'), () => {
        this.flipped = [true, true, true, true];
        this.flipTimers = [0.44, 0.44, 0.44, 0.44];
      }, { variant: 'primary', fontSize: 12, icon: 'sparkle' });
    }

    const cw = optCount >= 4 ? 276 : 352;
    const ch = 444;
    const gap = optCount >= 4 ? 24 : 38;
    const startX = (THEME.W - (optCount * cw + (optCount - 1) * gap)) / 2;
    const totalCardsW = optCount * cw + Math.max(0, optCount - 1) * gap;
    TutorialAnchors.set('post_rewards', { x: startX - 6, y: 138, w: totalCardsW + 12, h: ch + 8, prefer: 'bottom' });
    const paperGrain = getPaperGrainPattern(ctx);
    const halftone = getHalftonePattern(ctx, true);

    rw.options.forEach((opt, idx) => {
      const targetX = startX + idx * (cw + gap);
      const targetY = 142;
      const dealP = easeOutBack(Math.max(0, Math.min(1, (this.dealTimer - idx * 0.05) / 0.34)));
      const baseCx = 640 - cw / 2 + (targetX - (640 - cw / 2)) * dealP;
      const baseCy = 340 - ch / 2 + (targetY - (340 - ch / 2)) * dealP;

      const pillar = getPillar(opt);
      const pMeta = PILLAR_META[pillar];
      const alreadyPicked = pickedSet.has(opt.id);

      // 三档稀有度拟物配色：Common 复古墨线票卡 / Rare 钴蓝烫金 / Epic 暗紫黄铜箔金（剧本主线卡专属朱红烫金）
      const isStoryCard = !!opt.isStorylineChapter;
      const rLabel = isStoryCard
        ? tr('pm.story_act_tag', { act: opt.storylineAct ?? 1 })
        : opt.rarity === 'epic' ? tr('pm.rarity_epic') : opt.rarity === 'rare' ? tr('pm.rarity_rare') : tr('pm.rarity_common');
      const rTxtCol = isStoryCard ? '#FDE047' : opt.rarity === 'epic' ? THEME.GOLD_LIGHT : opt.rarity === 'rare' ? '#93C5FD' : THEME.LIME;
      const rInnerBorder = isStoryCard ? THEME.VERMILION : opt.rarity === 'epic' ? THEME.BRASS : opt.rarity === 'rare' ? THEME.COBALT : 'rgba(24, 34, 28, 0.24)';

      const fp = this.flipped[idx] ? Math.min(1, this.flipTimers[idx] / 0.44) : 0;
      const showFront = fp >= 0.5;
      const scaleX = Math.max(0.06, Math.abs(Math.cos(fp * Math.PI)));

      if (showFront && !this.flipSoundPlayed[idx]) {
        this.flipSoundPlayed[idx] = true;
        SoundEngine.playCardFlip(opt.rarity);
        if (opt.rarity === 'epic') {
          this.fx.onBurst?.(targetX + cw / 2, targetY + ch / 2, THEME.GOLD_LIGHT);
          this.fx.onShake?.(4, 0.14);
        } else if (opt.rarity === 'rare') {
          this.fx.onBurst?.(targetX + cw / 2, targetY + ch / 2, THEME.COBALT);
        }
      }

      const hovered = showFront && fp >= 0.9 && !alreadyPicked && hits.isHovered(baseCx, baseCy, cw, ch);
      const cx = baseCx;
      const cy = baseCy - (hovered ? 5 : 0);

      ctx.save();
      if (alreadyPicked) ctx.globalAlpha = 0.58;
      ctx.translate(cx + cw / 2, cy + ch / 2);
      ctx.scale(scaleX, showFront ? 1 : 0.98 + Math.sin(this.animClock * 4 + idx) * 0.012);
      ctx.translate(-(cx + cw / 2), -(cy + ch / 2));

      if (!showFront) {
        // 拟物化卡背：深绿亚麻封底 + 虚线裁切框 + 中央蜡封
        drawPrintCard(ctx, cx, cy, cw, ch, {
          paper: false,
          radius: 12,
          shadowOffset: 6,
          topBandColor: pMeta.color,
          strokeColor: THEME.INK_LINE,
          lineWidth: 2.5,
        });
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 239, 228, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(cx + 14, cy + 20, cw - 28, ch - 36);
        ctx.setLineDash([]);
        ctx.restore();
        drawBadge(ctx, cx + cw / 2 - 64, cy + 44, 128, 26, pMeta.label, THEME.BG_DEEP, THEME.GOLD_LIGHT);
        this.drawDarkGoldWaxSeal(ctx, cx + cw / 2, cy + ch / 2 - 12, 34, tr('pm.seal_open'));
        drawText(ctx, tr('pm.click_flip'), cx + cw / 2, cy + ch / 2 + 44, { size: 12.5, bold: true, color: THEME.TX2, align: 'center' });
        ctx.restore();
        hits.add(baseCx, baseCy, cw, ch, () => { this.flipped[idx] = true; league.markTutorialStep('post_match'); });
        return;
      }

      // 1. 拟物实体纸卡底座 + 纸纹肌理 + 活字双线内框
      drawPrintCard(ctx, cx, cy, cw, ch, {
        paper: true,
        radius: 12,
        shadowOffset: hovered ? 10 : 6,
        topBandColor: pMeta.color,
        strokeColor: hovered ? THEME.LIME : opt.rarity === 'epic' ? THEME.BRASS : THEME.INK_LINE,
        lineWidth: hovered ? 3 : opt.rarity === 'epic' ? 2.8 : 2.4,
      });

      if (paperGrain) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cx + 2, cy + 8, cw - 4, ch - 10, 10);
        ctx.clip();
        ctx.globalAlpha = 0.52;
        ctx.fillStyle = paperGrain;
        ctx.fillRect(cx, cy, cw, ch);
        ctx.restore();
      }

      // 内部活字双线边框 + 四角黄铜铆钉（Rare/Epic）或印刷裁切点（Common）
      ctx.save();
      ctx.strokeStyle = rInnerBorder;
      ctx.lineWidth = opt.rarity === 'common' ? 1.1 : 1.6;
      ctx.beginPath();
      ctx.roundRect(cx + 8, cy + 14, cw - 16, ch - 22, 8);
      ctx.stroke();
      const rivetPts: Array<[number, number]> = [
        [cx + 14, cy + 20],
        [cx + cw - 14, cy + 20],
        [cx + 14, cy + ch - 14],
        [cx + cw - 14, cy + ch - 14],
      ];
      for (const [rx, ry] of rivetPts) {
        ctx.fillStyle = opt.rarity === 'epic' ? THEME.BRASS : opt.rarity === 'rare' ? THEME.BLUE_LIGHT : 'rgba(24, 34, 28, 0.28)';
        ctx.beginPath();
        ctx.arc(rx, ry, opt.rarity === 'common' ? 2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        if (opt.rarity !== 'common') {
          ctx.strokeStyle = THEME.INK_LINE;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }
      ctx.restore();

      // 顶部极简眉标：稀有度印章 + 支柱色标
      drawBadge(ctx, cx + 22, cy + 20, 102, 22, rLabel, isStoryCard ? '#7F1D1D' : THEME.BG_DEEP, rTxtCol);
      drawBadge(ctx, cx + cw - 124, cy + 20, 102, 22, isStoryCard ? tr('pm.story_main_badge') : pMeta.label, isStoryCard ? THEME.BRASS : pMeta.color, isStoryCard ? THEME.PAPER_INK : THEME.PAPER_CREAM);

      // 2. 上半区：拟物印刷插画窗（压凹牛皮底板 + 网点 + 相片贴角 + 大图主角）
      const artX = cx + 20;
      const artY = cy + 52;
      const artW = cw - 40;
      const artH = 166;
      drawRoundRect(ctx, artX, artY, artW, artH, 8, THEME.PAPER_WARM, 'rgba(24, 34, 28, 0.28)', 1.4);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(artX + 1, artY + 1, artW - 2, artH - 2, 7);
      ctx.clip();
      ctx.fillStyle = 'rgba(18, 26, 22, 0.06)';
      ctx.fillRect(artX, artY, artW, 6);
      ctx.fillRect(artX, artY, 5, artH);
      if (halftone) {
        ctx.globalAlpha = 0.20;
        ctx.fillStyle = halftone;
        ctx.fillRect(artX, artY, artW, artH);
      }
      ctx.restore();

      // 四角 L 形复古相片贴角裁切线
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 34, 28, 0.36)';
      ctx.lineWidth = 1.6;
      const cLen = 10;
      const padC = 7;
      ctx.beginPath();
      ctx.moveTo(artX + padC, artY + padC + cLen); ctx.lineTo(artX + padC, artY + padC); ctx.lineTo(artX + padC + cLen, artY + padC);
      ctx.moveTo(artX + artW - padC - cLen, artY + padC); ctx.lineTo(artX + artW - padC, artY + padC); ctx.lineTo(artX + artW - padC, artY + padC + cLen);
      ctx.moveTo(artX + padC, artY + artH - padC - cLen); ctx.lineTo(artX + padC, artY + artH - padC); ctx.lineTo(artX + padC + cLen, artY + artH - padC);
      ctx.moveTo(artX + artW - padC - cLen, artY + artH - padC); ctx.lineTo(artX + artW - padC, artY + artH - padC); ctx.lineTo(artX + artW - padC, artY + artH - padC - cLen);
      ctx.stroke();
      ctx.restore();

      // 居中绘制大尺寸主角视觉（贴纸 / 漫画卡 / 球员肖像）
      const artCx = artX + artW / 2;
      const artCy = artY + artH / 2;
      if (opt.player) {
        drawPlayerAvatar(ctx, artCx - 48, artCy - 60, 96, 120, opt.player, club, { radius: 8 });
        drawPlayerTraitStrip(ctx, opt.player, artCx, artY + artH - 12, { size: 20, step: 22, align: 'center', maxCount: 4 });
      } else if (opt.gamble) {
        const drawnG = this.drawRewardOptionVisual(ctx, opt, artCx, artCy - 6, 122, idx % 2 === 0 ? -2 : 2);
        if (!drawnG) drawIcon(ctx, 'bolt', artCx, artCy - 8, 48, THEME.VERMILION);
        const g = opt.gamble;
        const barX = artX + 16;
        const barY = artY + artH - 16;
        const barW = artW - 32;
        const barH = 8;
        const wPos = Math.round((barW * g.positive.prob) / 100);
        const wNeg = Math.round((barW * g.negative.prob) / 100);
        const wJack = Math.max(4, barW - wPos - wNeg);
        drawRoundRect(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 4, THEME.BG_DEEP, THEME.INK_LINE, 1);
        ctx.fillStyle = '#15803D';
        ctx.fillRect(barX, barY, wPos, barH);
        ctx.fillStyle = THEME.VERMILION;
        ctx.fillRect(barX + wPos, barY, wNeg, barH);
        ctx.fillStyle = THEME.BRASS;
        ctx.fillRect(barX + wPos + wNeg, barY, wJack, barH);
      } else {
        const drawn = this.drawRewardOptionVisual(ctx, opt, artCx, artCy, 134, idx % 2 === 0 ? -2 : 2);
        if (!drawn) {
          drawIcon(ctx, pMeta.icon, artCx, artCy, 52, pMeta.color);
        }
      }

      // 3. 中缝：实体票券撕口虚线（左右半圆票口 + 活字菱形饰纹）
      const divY = cy + 232;
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 34, 28, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cx + 16, divY);
      ctx.lineTo(cx + cw / 2 - 12, divY);
      ctx.moveTo(cx + cw / 2 + 12, divY);
      ctx.lineTo(cx + cw - 16, divY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pMeta.color;
      ctx.beginPath();
      ctx.moveTo(cx + cw / 2, divY - 4);
      ctx.lineTo(cx + cw / 2 + 4.5, divY);
      ctx.lineTo(cx + cw / 2, divY + 4);
      ctx.lineTo(cx + cw / 2 - 4.5, divY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0F1A15';
      ctx.beginPath();
      ctx.arc(cx, divY, 6.5, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.strokeStyle = hovered ? THEME.LIME : THEME.INK_LINE;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + cw, divY, 6.5, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 4. 下半区：纯粹的「标题 + 说明」（无任何方框里的独立提示）
      const textX = cx + 22;
      const textW = cw - 44;
      const titleLines = wrapTextLines(ctx, opt.title, textW, 16.5, true).slice(0, 2);
      titleLines.forEach((line, li) => {
        drawText(ctx, line, textX, cy + 256 + li * 22, {
          size: 16.5,
          bold: true,
          color: THEME.PAPER_INK,
        });
      });
      const descStartY = cy + 256 + titleLines.length * 22 + 8;

      if (opt.dynamicContract) {
        const dc = opt.dynamicContract;
        drawText(ctx, fitText(ctx, tr('pm.cost_prefix', { label: dc.costLabel }), textW, 13, true), textX, descStartY + 4, {
          size: 13,
          bold: true,
          color: THEME.VERMILION,
        });
        drawText(ctx, fitText(ctx, tr('pm.reward_prefix', { label: dc.rewardLabel }), textW, 13, true), textX, descStartY + 28, {
          size: 13,
          bold: true,
          color: '#15803D',
        });
      } else if (opt.gamble) {
        const g = opt.gamble;
        drawText(ctx, fitText(ctx, tr('pm.gamble_pos', { prob: g.positive.prob, label: g.positive.label }), textW, 12.5, true), textX, descStartY + 2, { size: 12.5, bold: true, color: '#15803D' });
        drawText(ctx, fitText(ctx, tr('pm.gamble_neg', { prob: g.negative.prob, label: g.negative.label }), textW, 12.5, true), textX, descStartY + 22, { size: 12.5, bold: true, color: THEME.VERMILION });
        drawText(ctx, fitText(ctx, tr('pm.gamble_jackpot', { prob: g.jackpot.prob, label: g.jackpot.label }), textW, 12.5, true), textX, descStartY + 42, { size: 12.5, bold: true, color: '#9A6B12' });
      } else if (opt.player) {
        const pl = opt.player;
        const a = pl.attributes;
        const statLine = pl.role === 'GK'
          ? tr('pm.card_gk_stats', { gk: a.goalkeeping, pos: a.positioning, pas: a.passing })
          : tr('pm.card_out_stats', { pac: a.pace, sho: a.shooting, pas: a.passing, def: a.defending });
        drawText(ctx, statLine, textX, descStartY + 2, { size: 12.5, bold: true, color: THEME.COBALT, mono: true });
        drawWrappedText(ctx, opt.subtitle, textX, descStartY + 24, textW, 19, { size: 12.5, color: THEME.PAPER_MUTED, maxLines: 2 });
      } else if (opt.interactiveEvent) {
        const ev = opt.interactiveEvent;
        const evDesc = ev.memoryBanner
          ? `${ev.memoryBanner} · ${ev.narrative}`
          : ev.narrative;
        drawWrappedText(ctx, evDesc, textX, descStartY + 2, textW, 20, {
          size: 13,
          color: THEME.PAPER_MUTED,
          maxLines: 4,
        });
      } else {
        drawWrappedText(ctx, opt.subtitle, textX, descStartY + 2, textW, 20, {
          size: 13,
          color: THEME.PAPER_MUTED,
          maxLines: 4,
        });
      }

      // Rare / Epic / 剧本主线轻度烫金流光（拟物箔金反光）
      if ((opt.rarity === 'epic' || isStoryCard) && !alreadyPicked) {
        drawFoilShimmer(ctx, cx + 8, cy + 14, cw - 16, ch - 22, this.animClock * 0.8 + idx, isStoryCard ? 'rgba(248, 113, 113, 0.22)' : 'rgba(250, 204, 21, 0.22)');
      } else if (opt.rarity === 'rare' && hovered && !alreadyPicked) {
        drawFoilShimmer(ctx, cx + 8, cy + 14, cw - 16, ch - 22, this.animClock * 1.1 + idx, 'rgba(147, 197, 253, 0.20)');
      }

      if (alreadyPicked) {
        drawStamp(ctx, tr('pm.stamp_claimed'), cx + cw / 2, cy + ch / 2, '#15803D', -14, 1.05);
      }

      // 5. 底部拟物票根操作条
      if (fp >= 0.8 && !alreadyPicked) {
        const needsPlayerTarget = !!(opt.statBoost || (opt.tempAttrBoost?.scope === 'single') || opt.traitForge || opt.roleConversion);
        const btnTxt = opt.interactiveEvent
          ? tr('pm.btn_event_abc')
          : opt.category === 'gamble'
          ? tr('pm.btn_gamble')
          : needsPlayerTarget
          ? tr('pm.btn_pick_player')
          : tr('pm.btn_claim');
        drawRoundRect(
          ctx,
          cx + 20,
          cy + ch - 46,
          cw - 40,
          30,
          6,
          hovered ? THEME.VERMILION : THEME.BG_DEEP,
          THEME.INK_LINE,
          1.8
        );
        drawText(ctx, btnTxt, cx + cw / 2, cy + ch - 31, {
          size: 12.5,
          bold: true,
          color: hovered ? THEME.PAPER_CREAM : THEME.LIME,
          align: 'center',
        });
      }
      ctx.restore();

      if (fp >= 0.8 && !alreadyPicked) {
        hits.add(baseCx, baseCy, cw, ch, () => {
          league.markTutorialStep('post_match');
          this.lastPickedOptionId = opt.id;
          const res = league.applyPostMatchRewardOption(opt.id);
          if (!res.needsTarget && !res.needsEventChoice) {
            if (res.gambleTier === 'jackpot') {
              SoundEngine.playBreakthrough();
              this.fx.onBurst?.(targetX + cw / 2, targetY + ch / 2, THEME.GOLD_LIGHT);
              this.fx.onShake?.(6, 0.2);
            } else if (res.gambleTier === 'negative') {
              SoundEngine.playClick();
              this.fx.onBurst?.(targetX + cw / 2, targetY + ch / 2, THEME.RED_LIGHT);
              this.fx.onShake?.(4, 0.14);
            } else {
              SoundEngine.playRewardChime();
              this.fx.onBurst?.(targetX + cw / 2, targetY + ch / 2, THEME.GREEN);
            }
          } else {
            SoundEngine.playClick();
          }
          onSave();
        });
      }
    });
  }
}
