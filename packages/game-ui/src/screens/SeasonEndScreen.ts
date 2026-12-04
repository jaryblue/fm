/**
 * 页面 6：赛季荣耀结算（双屏场景化 + 强拟物感演出）
 * 第 1 屏：全屏主线终章剧场（16:9 漫画插画缓推运镜 + 电影字幕卡 + 胶片回看）
 * 第 2 屏：主帅赛后办公桌（胡桃木绿呢桌垫上平铺《绿茵快报》赛季特刊、理事会支票、3 张 V6 传承锦囊与航空记忆明信片）
 */

import { formatAmount, getPrologueCaptainName, isCJKLocale, PROLOGUE_CAPTAIN_NAME, t, tAttrShort, tTierName, tTrait } from '../../../core/src/i18n';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { getClubDisplayName, getPlayerDisplayName } from '../../../core/src/regions';
import { DraftPlayer, LeagueClub, SeasonMemory } from '../../../core/src/types';
import { ArtAssetId, AssetLoader, getLeagueTierTrophyAssetId } from '../AssetLoader';
import { drawPlayerAvatar } from '../AvatarRenderer';
import { drawPlayerTraitStrip } from '../components/PlayerCardView';
import {
  drawBadge,
  drawButton,
  drawFoilShimmer,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawText,
  drawWrappedText,
  fitText,
  fitTextWithShrink,
  getPaperGrainPattern,
  HitRegistry,
  tierColor,
  wrapTextLines,
} from '../CanvasKit';
import { drawClubCrest, drawTrophyIcon } from '../ClubVisuals';
import { easeOutBack, easeOutCubic, StampSlam, ValuePulse } from '../Motion';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';
import { drawIcon, IconName } from '../VectorIcons';

export class SeasonEndScreen {
  private viewMode: 'theater' | 'desk' = 'theater';
  private animClock = 0;
  private enterTimer = 0;
  private deskTimer = 0;
  private ceremonyBurstDone = false;
  private activeActTab: 0 | 1 | 2 | 3 = 0; // 0 = 终章独白, 1..3 = 回看第 1..3 幕抉择
  private memoryIdx = 0;
  private postcardExpanded = false;
  private loanBuyoutModalOpen = false;
  // P6-4 赛季末两段式滚数字、果冻落位脉冲与 R1 破纪录「号外」专项演出（夺冠/冲级时让位）
  private ptsPulse = new ValuePulse();
  private recordStamp = new StampSlam();
  private rollSkipped = false;
  private rollSettled = false;
  private r1CeremonyDone = false;
  private recordFxDone = false;
  private recordFxActive = false;
  private recordFxTimer = 0;
  private recordFxSfx2Done = false;
  private recordFxBurstDone = false;

  private twoSegmentRoll(elapsed: number, totalDur: number): number {
    if (this.rollSkipped || totalDur <= 0) return 1;
    const u = Math.max(0, Math.min(1, elapsed / totalDur));
    if (u <= 0.7) {
      return 0.85 * easeOutCubic(u / 0.7);
    }
    return 0.85 + 0.15 * easeOutCubic((u - 0.7) / 0.3);
  }

  public resetIntro(): void {
    this.viewMode = 'theater';
    this.enterTimer = 0;
    this.deskTimer = 0;
    this.ceremonyBurstDone = false;
    this.activeActTab = 0;
    this.memoryIdx = 0;
    this.postcardExpanded = false;
    this.loanBuyoutModalOpen = false;
    this.ptsPulse = new ValuePulse();
    this.recordStamp = new StampSlam();
    this.rollSkipped = false;
    this.rollSettled = false;
    this.r1CeremonyDone = false;
    this.recordFxDone = false;
    this.recordFxActive = false;
    this.recordFxTimer = 0;
    this.recordFxSfx2Done = false;
    this.recordFxBurstDone = false;
  }

  public update(dtSec: number): void {
    this.animClock += dtSec;
    this.enterTimer += dtSec;
    this.ptsPulse.update(dtSec);
    this.recordStamp.update(dtSec);
    if (this.viewMode === 'desk') {
      this.deskTimer += dtSec;
    }
    if (this.recordFxActive) {
      this.recordFxTimer += dtSec;
      if (this.recordFxTimer >= 1.10) {
        this.recordFxActive = false;
      }
    }
  }

  private drawCoverImage(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    scaleMul = 1
  ): void {
    const iw = img.naturalWidth || img.width || 1280;
    const ih = img.naturalHeight || img.height || 720;
    const baseScale = Math.max(w / iw, h / ih) * scaleMul;
    const dw = iw * baseScale;
    const dh = ih * baseScale;
    const dx = x + (w - dw) * 0.5;
    const dy = y + (h - dh) * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNewSeason: (carryOver?: boolean) => void;
      onOpenMeta: () => void;
      onOpenTrophyRoom?: () => void;
      onGoTitle: () => void;
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
      onBurst?: (x: number, y: number, color?: string) => void;
    }
  ): void {
    const st = league.getState();
    const summary = st.lastSummary;
    const isChamp = summary?.isChampion ?? false;
    const isPromo = summary?.promotionStatus === 'promoted';

    if ((isChamp || isPromo) && !this.ceremonyBurstDone && this.enterTimer >= 0.22) {
      this.ceremonyBurstDone = true;
      SoundEngine.playFanfare();
      actions.onBurst?.(640, 180, THEME.GOLD_LIGHT);
      actions.onBurst?.(360, 240, isChamp ? '#FACC15' : THEME.GREEN);
      actions.onBurst?.(920, 240, isChamp ? '#FACC15' : THEME.GREEN);
    }

    if (this.viewMode === 'theater') {
      this.renderTheaterScene(ctx, hits, league);
    } else {
      this.renderDeskScene(ctx, hits, league, actions);
    }

    // 首季老队长退役袖标交接全屏更衣室仪式
    if (summary?.captainSuccessor?.pending) {
      this.renderCaptainSuccessorModal(ctx, hits, league, actions);
    }
  }

  /**
   * 极简右上角双点场景切换胶囊（避开顶部中央电台气泡）
   */
  private renderStageDots(ctx: CanvasRenderingContext2D, hits: HitRegistry): void {
    const px = 1044;
    const py = 18;
    const pw = 204;
    const ph = 30;
    drawRoundRect(ctx, px, py, pw, ph, 15, 'rgba(9, 20, 15, 0.84)', THEME.BRASS, 1.4);

    const isTheater = this.viewMode === 'theater';
    // 1. 终章
    ctx.save();
    ctx.fillStyle = isTheater ? THEME.GOLD_LIGHT : THEME.TX3;
    ctx.beginPath();
    ctx.arc(px + 20, py + 15, isTheater ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawText(ctx, t('season_end.dot_theater'), px + 30, py + 15, {
      size: 11.5,
      bold: isTheater,
      color: isTheater ? THEME.GOLD_LIGHT : THEME.TX3,
    });
    hits.add(px + 4, py, 96, ph, () => {
      this.viewMode = 'theater';
    });

    // 2. 办公桌
    ctx.save();
    ctx.fillStyle = !isTheater ? THEME.LIME : THEME.TX3;
    ctx.beginPath();
    ctx.arc(px + 114, py + 15, !isTheater ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawText(ctx, t('season_end.dot_desk'), px + 124, py + 15, {
      size: 11.5,
      bold: !isTheater,
      color: !isTheater ? THEME.LIME : THEME.TX3,
    });
    hits.add(px + 102, py, 98, ph, () => {
      this.viewMode = 'desk';
      this.deskTimer = 0;
    });
  }

  /**
   * 第 1 屏：全屏主线终章剧场（16:9 漫画插画 + 缓推运镜 + 电影字幕卡 + 胶片抉择回看）
   */
  private renderTheaterScene(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const summary = st.lastSummary;
    const ep = summary?.storyEpilogue;
    const isChamp = summary?.isChampion ?? false;
    const isPromo = summary?.promotionStatus === 'promoted';
    const isGlory = ep?.isGlory ?? (isChamp || isPromo);

    const slId = ep?.storylineId ?? st.storyline?.id ?? 'underdog';
    const gloryArtMap: Record<string, ArtAssetId> = {
      underdog: 'story_underdog_glory',
      revenge: 'story_revenge_glory',
      veteran: 'story_veteran_glory',
      wonderkid: 'story_wonderkid_glory',
    };
    const baseArtMap: Record<string, ArtAssetId> = {
      underdog: 'story_underdog',
      revenge: 'story_revenge',
      veteran: 'story_veteran',
      wonderkid: 'story_wonderkid',
    };
    const heroArtId = isGlory ? gloryArtMap[slId] : baseArtMap[slId];
    const heroImg = AssetLoader.get(heroArtId) ?? AssetLoader.get(baseArtMap[slId]) ?? AssetLoader.get('bg_season_ceremony');

    // 1. 全屏 16:9 插画 + 缓慢呼吸推镜（Ken Burns）
    ctx.save();
    ctx.fillStyle = '#07110D';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.restore();

    if (heroImg && typeof ctx.drawImage === 'function') {
      const zoom = 1.0 + Math.min(0.04, this.enterTimer * 0.0045);
      this.drawCoverImage(ctx, heroImg, VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, zoom);
    }

    // 非荣耀结局叠加冷峻电影暗调滤镜，拉开夺冠/留守的情绪明暗对比
    if (!isGlory) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 17, 21, 0.34)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
    }

    // 2. 顶部极轻电影暗角 + 底部 36% 字幕区柔和墨绿暗渐晕 + 上下 2.35:1 电影黑边
    ctx.save();
    const topGrad = ctx.createLinearGradient(0, 0, 0, 120);
    topGrad.addColorStop(0, 'rgba(5, 13, 9, 0.78)');
    topGrad.addColorStop(1, 'rgba(5, 13, 9, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 120);

    const botGrad = ctx.createLinearGradient(0, 410, 0, 720);
    botGrad.addColorStop(0, 'rgba(6, 15, 11, 0)');
    botGrad.addColorStop(0.36, 'rgba(6, 15, 11, 0.76)');
    botGrad.addColorStop(0.75, 'rgba(6, 15, 11, 0.94)');
    botGrad.addColorStop(1, 'rgba(4, 10, 8, 0.98)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(VIEWPORT.left, 410, VIEWPORT.w, 310);

    // 电影宽银幕上下黑边（20px 极克制画幅压边）
    ctx.fillStyle = '#040806';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 16);
    ctx.fillRect(VIEWPORT.left, THEME.H - 16, VIEWPORT.w, 16);
    ctx.restore();

    // 3. 夺冠/冲级飘落彩带纸屑
    if (isGlory) {
      ctx.save();
      const confettiCols = ['#F5C451', '#E04F33', '#F4ECD8', '#84CC16'];
      for (let i = 0; i < 24; i++) {
        const seed = i * 97.3;
        const cx = ((seed * 13.7 + Math.sin(this.animClock * 1.1 + i) * 32) % 1280 + 1280) % 1280;
        const cy = ((seed * 7.1 + this.animClock * (26 + (i % 4) * 9)) % 560);
        const rot = this.animClock * (1.4 + (i % 3) * 0.5) + i;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = confettiCols[i % confettiCols.length];
        ctx.fillRect(-5, -2.5, 10, 5);
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. 左上角复古电影场记牌（队徽 + 赛季战绩简标，绝不压顶栏中央电台）
    drawRoundRect(ctx, 32, 18, 392, 54, 10, 'rgba(9, 20, 15, 0.84)', THEME.BRASS, 1.6);
    drawClubCrest(ctx, 60, 45, 18, club);
    const clubDisp = getClubDisplayName(club);
    const tierDisp = tTierName(summary?.tier ?? st.currentTier ?? 7);
    const rankStr = summary
      ? t('season_end.rank_str', { tier: tierDisp, rank: summary.finalRank, pts: summary.points, gf: summary.gf, ga: summary.ga })
      : t('season_end.season_num', { season: st.seasonNumber });
    const promoTag =
      summary?.promotionStatus === 'promoted' ? t('season_end.promo_up', { tier: summary.newTier ?? 7 }) :
      summary?.promotionStatus === 'relegated' ? t('season_end.promo_down', { tier: summary.newTier ?? 7 }) :
      isChamp ? t('season_end.promo_champ') : t('season_end.promo_stay');
    drawText(ctx, t('season_end.theater_title', { club: clubDisp, season: st.seasonNumber }), 88, 34, {
      size: 14.5,
      bold: true,
      color: isChamp ? THEME.GOLD_LIGHT : '#FFFDF7',
    });
    drawText(ctx, fitText(ctx, `${rankStr} · ${promoTag}`, 320, 11.5), 88, 54, {
      size: 11.5,
      color: isGlory ? THEME.LIME : THEME.TX2,
    });

    this.renderStageDots(ctx, hits);

    // 5. 底部电影字幕卡（严格位于底部 26% 安全区 y=516..696）
    const subX = 44;
    const subY = 514;
    const subW = 1192;
    const subH = 182;
    const enterP = Math.min(1, this.enterTimer / 0.45);
    const slideY = (1 - enterP) * 18;

    ctx.save();
    ctx.globalAlpha = Math.max(0.15, enterP);
    drawRoundRect(ctx, subX, subY + slideY, subW, subH, 12, 'rgba(10, 22, 16, 0.88)', THEME.BRASS, 1.8);
    // 顶部暖金细装饰线
    ctx.fillStyle = isGlory ? THEME.GOLD_LIGHT : THEME.VERMILION;
    ctx.fillRect(subX + 18, subY + slideY + 1, 140, 3);

    const epTitle = ep?.title ?? st.storyline?.title ?? t('season_end.default_story');
    const epHeading = ep?.epilogueHeading ?? (isGlory ? t('season_end.glory_heading') : t('season_end.normal_heading'));
    const epAct = ep?.act ?? st.seasonStoryState?.act ?? 0;
    const choices = ep?.choicesSummary ?? [];

    drawBadge(ctx, subX + 22, subY + slideY + 16, 94, 22, ep?.verdictBadge ?? t('season_end.default_badge'), THEME.BRASS, '#14110A');
    drawText(ctx, `${epTitle} · ${epHeading}`, subX + 128, subY + slideY + 27, {
      size: 20,
      bold: true,
      italic: true,
      color: THEME.GOLD_LIGHT,
    });

    // 当前字幕正文（0=终章独白, 1..3=对应幕抉择小传）
    let bodyText = ep?.verdictText ?? st.storyline?.description ?? t('season_end.default_verdict');
    if (this.activeActTab > 0) {
      const matched = choices[this.activeActTab - 1];
      bodyText = matched || t('season_end.act_missing', { act: this.activeActTab });
    }
    drawWrappedText(ctx, bodyText, subX + 24, subY + slideY + 54, subW - 310, 23, {
      size: 14.5,
      color: '#F5EEDB',
      maxLines: 3,
    });

    // 底部左侧：复古胶片分格回看条（终章 / 第1幕 / 第2幕 / 第3幕）
    const filmY = subY + slideY + 136;
    const doneActs = Math.max(epAct, choices.length);
    const tabs: Array<{ idx: 0 | 1 | 2 | 3; label: string; enabled: boolean }> = [
      { idx: 0, label: t('season_end.tab_final'), enabled: true },
      { idx: 1, label: doneActs >= 1 ? t('season_end.tab_act_done', { n: 1 }) : t('season_end.tab_act', { n: 1 }), enabled: choices.length >= 1 },
      { idx: 2, label: doneActs >= 2 ? t('season_end.tab_act_done', { n: 2 }) : t('season_end.tab_act', { n: 2 }), enabled: choices.length >= 2 },
      { idx: 3, label: doneActs >= 3 ? t('season_end.tab_act_done', { n: 3 }) : t('season_end.tab_act', { n: 3 }), enabled: choices.length >= 3 },
    ];
    tabs.forEach((tb, ti) => {
      const tx = subX + 24 + ti * 116;
      const isAct = this.activeActTab === tb.idx;
      drawRoundRect(
        ctx,
        tx,
        filmY,
        106,
        30,
        6,
        isAct ? THEME.BRASS : tb.enabled ? 'rgba(245, 238, 219, 0.12)' : 'rgba(255,255,255,0.04)',
        isAct ? THEME.GOLD_LIGHT : tb.enabled ? 'rgba(232, 184, 75, 0.45)' : 'rgba(255,255,255,0.12)',
        isAct ? 1.8 : 1.2
      );
      drawText(ctx, tb.label, tx + 53, filmY + 15, {
        size: 12,
        bold: isAct,
        color: isAct ? '#14110A' : tb.enabled ? '#F5EEDB' : THEME.TX3,
        align: 'center',
      });
      if (tb.enabled) {
        hits.add(tx, filmY, 106, 30, () => {
          SoundEngine.playClick();
          this.activeActTab = tb.idx;
        });
      }
    });

    // 右下角唯一推进按钮
    drawButton(ctx, hits, subX + subW - 252, subY + slideY + 114, 228, 50, t('season_end.open_paper_btn'), () => {
      SoundEngine.playClick();
      this.viewMode = 'desk';
      this.deskTimer = 0;
    }, { variant: 'gold', fontSize: 15 });

    ctx.restore();
  }

  /**
   * 第 2 屏：主帅赛后办公桌（胡桃木 + 绿呢桌垫，桌面上只摆放 3 件拟物实体）
   *   1. 左侧：《绿茵快报 · 赛季终极特刊》（头版纪念 + 右栏风云人物榜 + 裁剪钉黑板）
   *   2. 右上：理事会结算支票 + 3 张 V6 传承锦囊信封
   *   3. 右下：实体航空「赛季记忆明信片」
   */
  private renderDeskScene(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNewSeason: (carryOver?: boolean) => void;
      onOpenMeta: () => void;
      onOpenTrophyRoom?: () => void;
      onGoTitle: () => void;
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
      onBurst?: (x: number, y: number, color?: string) => void;
    }
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const summary = st.lastSummary;
    const isChamp = summary?.isChampion ?? false;
    const isPromo = summary?.promotionStatus === 'promoted';

    // 1. 全屏铺满真实主帅办公桌底图（胡桃木桌 + 左上台灯暖光 + 深墨绿毛毡桌垫）
    const deskImg = AssetLoader.get('bg_manager_desk');
    if (deskImg && typeof ctx.drawImage === 'function') {
      this.drawCoverImage(ctx, deskImg, VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, 1);
    } else {
      ctx.save();
      ctx.fillStyle = '#0F221A';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
    }

    // 微妙台灯暖光罩层，增强物件融入桌面的立体感
    ctx.save();
    const lampGrad = ctx.createRadialGradient(180, 90, 20, 260, 180, 520);
    lampGrad.addColorStop(0, 'rgba(255, 224, 145, 0.14)');
    lampGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lampGrad;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.restore();

    this.renderStageDots(ctx, hits);

    // =========================================================================
    // 物件 1：桌垫左侧平铺的《绿茵快报 · 赛季终极特刊》（x=64..640, y=82..614）
    // =========================================================================
    const npX = 64;
    const npY = 82;
    const npW = 576;
    const npH = 532;
    const npEnter = easeOutBack(Math.min(1, this.deskTimer / 0.32));
    const npOffY = (1 - npEnter) * 14;

    const paperGrain = getPaperGrainPattern(ctx);
    ctx.save();
    // 底层叠纸阴影 + 第二层微微错位旧纸边（强拟物厚报纸感）
    drawRoundRect(ctx, npX + 8, npY + npOffY + 8, npW, npH, 4, 'rgba(4, 10, 7, 0.48)');
    drawRoundRect(ctx, npX + 4, npY + npOffY + 4, npW, npH, 3, '#E4D8BE', '#2C241B', 1.4);
    drawRoundRect(ctx, npX, npY + npOffY, npW, npH, 3, '#F5EEDB', '#1C1914', 2.2);
    if (paperGrain) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(npX + 2, npY + npOffY + 2, npW - 4, npH - 4, 2);
      ctx.clip();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = paperGrain;
      ctx.fillRect(npX, npY + npOffY, npW, npH);
      // 实体对折报纸中缝折痕阴影
      const foldGrad = ctx.createLinearGradient(npX + 286, 0, npX + 310, 0);
      foldGrad.addColorStop(0, 'rgba(28, 25, 20, 0)');
      foldGrad.addColorStop(0.5, 'rgba(28, 25, 20, 0.14)');
      foldGrad.addColorStop(1, 'rgba(28, 25, 20, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = foldGrad;
      ctx.fillRect(npX + 286, npY + npOffY, 24, npH);
      ctx.restore();
    }

    // 报头区
    const py0 = npY + npOffY;
    ctx.fillStyle = '#1C1914';
    ctx.fillRect(npX + 16, py0 + 14, npW - 32, 3);
    ctx.fillRect(npX + 16, py0 + 54, npW - 32, 1.5);
    ctx.fillRect(npX + 16, py0 + 58, npW - 32, 2.5);

    const clubDisp = getClubDisplayName(club);
    const tierDisp = tTierName(summary?.tier ?? st.currentTier ?? 7);
    drawText(ctx, 'THE PITCH DAILY', npX + 20, py0 + 34, { size: 11, bold: true, color: '#5E5343', mono: true });
    drawText(ctx, t('season_end.paper_name'), npX + npW / 2, py0 + 35, {
      size: 24,
      bold: true,
      italic: true,
      color: '#1C1914',
      align: 'center',
    });
    drawText(ctx, t('season_end.paper_issue', { season: st.seasonNumber }), npX + npW - 20, py0 + 34, {
      size: 11,
      bold: true,
      color: '#9F2B1D',
      align: 'right',
    });

    // 报刊副眉（刊号 + 赛季结果 + 积分滚动动画 + 队史破纪录检测）
    const rollP = this.twoSegmentRoll(this.deskTimer, 0.95);
    if (rollP >= 1 && !this.rollSettled) {
      this.rollSettled = true;
      this.ptsPulse.trigger();
    }
    if (!this.rollSkipped && rollP < 1) {
      hits.add(npX + 16, py0 + 60, npW - 32, 26, () => {
        this.rollSkipped = true;
        SoundEngine.playClick();
      });
    }
    const rolledPts = Math.round((summary?.points ?? 0) * rollP);
    const rolledGf = Math.round((summary?.gf ?? 0) * rollP);
    const rolledGa = Math.round((summary?.ga ?? 0) * rollP);
    const priorRecords = (league.getHallOfFame().records ?? []).filter(r => r.seasonNumber < st.seasonNumber);
    const isPtsRecord = priorRecords.length > 0 && (summary?.points ?? 0) > Math.max(...priorRecords.map(r => r.points));
    const isGfRecord = priorRecords.length > 0 && (summary?.gf ?? 0) > Math.max(...priorRecords.map(r => r.gf));
    const recordLabel = isPtsRecord ? t('season_end.rec_pts') : isGfRecord ? t('season_end.rec_gf') : null;
    const promoLine =
      summary?.promotionStatus === 'promoted' ? t('season_end.promo_line_up', { tier: summary?.newTier ?? 7 }) :
      summary?.promotionStatus === 'relegated' ? t('season_end.promo_line_down', { tier: summary?.newTier ?? 7 }) :
      t('season_end.promo_line_stay', { tier: summary?.newTier ?? 7 });
    const ptsSq = this.ptsPulse.getSquash();
    ctx.save();
    ctx.translate(npX + npW / 2, py0 + 73);
    ctx.scale(ptsSq.scaleX, ptsSq.scaleY);
    drawText(
      ctx,
      t('season_end.paper_sub', { tier: tierDisp, rank: summary?.finalRank ?? '-', pts: rolledPts, gf: rolledGf, ga: rolledGa, promo: promoLine }),
      0,
      0,
      { size: 12, bold: true, color: this.ptsPulse.isFlash() ? THEME.VERMILION : '#4B4133', align: 'center' }
    );
    ctx.restore();
    ctx.fillStyle = 'rgba(28, 25, 20, 0.25)';
    ctx.fillRect(npX + 16, py0 + 84, npW - 32, 1);

    // 中缝竖线（左栏头版纪念 x=npX+16..npX+292，右栏风云榜 x=npX+306..npX+560）
    const colDivX = npX + 298;
    const footerH = summary?.retiredLegend ? 42 : 0;
    const bodyBot = py0 + npH - 14 - footerH;
    ctx.fillStyle = 'rgba(28, 25, 20, 0.28)';
    ctx.fillRect(colDivX, py0 + 92, 1, bodyBot - (py0 + 92));

    // ---- 报纸左半栏：头版纪念特写 + 一键剪报 ----
    const leftX = npX + 18;
    const leftW = 268;
    const headline = isChamp
      ? t('season_end.hl_champ', { club: clubDisp })
      : isPromo
      ? t('season_end.hl_promo', { club: clubDisp })
      : t('season_end.hl_normal', { club: clubDisp });
    drawText(ctx, fitText(ctx, headline, leftW, 20, true), leftX, py0 + 108, {
      size: 20,
      bold: true,
      color: '#1C1914',
    });

    // 头版定格照片框
    const photoY = py0 + 126;
    const photoH = 166;
    const ep = summary?.storyEpilogue;
    const slId = ep?.storylineId ?? st.storyline?.id ?? 'underdog';
    const photoArtId: ArtAssetId = (isChamp || isPromo)
      ? getLeagueTierTrophyAssetId(summary?.newTier ? Math.max(1, summary.newTier) : st.currentTier)
      : (`story_${slId}` as ArtAssetId);
    const photoImg = AssetLoader.get(photoArtId) ?? AssetLoader.get('bg_season_ceremony');
    drawRoundRect(ctx, leftX, photoY, leftW, photoH, 4, '#1A241E', '#1C1914', 2);
    if (photoImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(leftX + 3, photoY + 3, leftW - 6, photoH - 6, 2);
      ctx.clip();
      this.drawCoverImage(ctx, photoImg, leftX + 3, photoY + 3, leftW - 6, photoH - 6, 1);
      ctx.restore();
    } else {
      drawTrophyIcon(ctx, leftX + leftW / 2, photoY + photoH / 2, 48);
    }
    // 头版照片右下角压复古红章 + 队史破纪录徽章
    const stampTxt = isChamp ? t('season_end.stamp_champ') : isPromo ? t('season_end.stamp_promo') : t('season_end.stamp_normal');
    drawStamp(ctx, stampTxt, leftX + leftW - 46, photoY + photoH - 22, isChamp ? '#B91C1C' : '#15803D', -12, 0.72);
    const isGloryNow = ep?.isGlory ?? (isChamp || isPromo);
    if (recordLabel) {
      if ((this.rollSettled || this.deskTimer >= 0.95) && !this.r1CeremonyDone) {
        this.r1CeremonyDone = true;
        this.recordStamp.trigger();
        // P6-4 互斥让位：夺冠/冲级荣耀仪式已播放时，R1 仅保留静态破纪录徽章，不触发号外弹窗
        if (!isGloryNow && !this.recordFxDone) {
          this.recordFxDone = true;
          this.recordFxActive = true;
          this.recordFxTimer = 0;
          this.recordFxSfx2Done = false;
          this.recordFxBurstDone = false;
          SoundEngine.playCraftSuccess();
        }
      }
      const stTf = this.recordStamp.getTransform();
      if (stTf.active || stTf.settled) {
        ctx.save();
        ctx.globalAlpha = stTf.alpha;
        ctx.translate(leftX + 8 + 72, photoY + 8 + 11);
        ctx.scale(stTf.scaleX, stTf.scaleY);
        drawBadge(ctx, -72, -11, 144, 22, recordLabel, THEME.VERMILION, THEME.GOLD_HOT);
        ctx.restore();
      }
    }

    // 头版导语摘要
    const leadSummary = ep?.verdictText
      ?? t('season_end.lead_fallback', { club: clubDisp, pts: summary?.points ?? 0, season: st.seasonNumber });
    drawWrappedText(ctx, leadSummary, leftX, photoY + photoH + 14, leftW, 18, {
      size: 12,
      color: '#3D3428',
      maxLines: 4,
    });

    // 报纸左栏底部：✂ 裁剪头版钉上荣誉黑板
    const ticketClipId = `season_ticket_s${st.seasonNumber}_r${summary?.finalRank ?? 0}`;
    const ticketPinned = league.hasNewspaperClipping(ticketClipId);
    const ticketTag = isChamp ? t('season_end.clip_tag_champ') : isPromo ? t('season_end.clip_tag_promo') : t('season_end.clip_tag_normal');
    const clipBtnY = bodyBot - 38;
    // 虚线裁剪提示框
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = ticketPinned ? 'rgba(21, 128, 61, 0.55)' : 'rgba(185, 28, 28, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(leftX - 2, clipBtnY - 4, leftW + 4, 42);
    ctx.restore();
    drawButton(ctx, hits, leftX + 4, clipBtnY, leftW - 8, 34, ticketPinned ? t('season_end.clip_pinned') : t('season_end.clip_btn'), () => {
      if (ticketPinned) return;
      const res = league.saveNewspaperClipping({
        id: ticketClipId,
        season: st.seasonNumber,
        round: league.getTotalRegularRounds(),
        tier: summary?.tier ?? st.currentTier ?? 7,
        section: 'lead',
        category: 'match',
        tag: ticketTag,
        headline,
        summary: t('season_end.clip_summary', { tier: tierDisp, rank: summary?.finalRank ?? '-', pts: summary?.points ?? 0 }),
        body: `${headline} | ${leadSummary}`,
        statsBadge: t('season_end.clip_badge', { rank: summary?.finalRank ?? '-', pts: summary?.points ?? 0 }),
        photoSeed: st.seasonNumber * 17 + (summary?.finalRank ?? 1),
      }, true);
      if (res.ok) {
        SoundEngine.playClick();
        actions.onToast?.(t('season_end.clip_toast'), THEME.GOLD_LIGHT);
        actions.onSave?.();
      }
    }, { variant: ticketPinned ? 'ghost' : 'gold', disabled: ticketPinned, fontSize: 12 });

    // ---- 报纸右半栏：本季风云榜专栏（紧凑报刊排版，告别 4 张杂乱大白卡） ----
    const colRX = colDivX + 14;
    const colRW = npX + npW - 18 - colRX;
    drawRoundRect(ctx, colRX, py0 + 94, colRW, 24, 3, '#1C1914');
    drawText(ctx, t('season_end.honors_header'), colRX + colRW / 2, py0 + 106, {
      size: 12,
      bold: true,
      color: '#F5EEDB',
      align: 'center',
    });

    const findSquadPlayer = (name?: string) => (name ? club.squad.find(p => p.name === name) : undefined);
    const findClubByName = (name?: string) => (name ? st.clubs.find(c => c.name === name) : undefined);

    const honors: Array<{
      label: string;
      name: string;
      sub: string;
      val: string;
      accent: string;
      clubName?: string;
      playerName?: string;
      inMuseum: boolean;
    }> = [
      {
        label: t('season_end.honor_mvp'),
        name: summary?.seasonMVP ? `${summary.seasonMVP.name}` : t('season_end.honor_mvp_fallback'),
        sub: summary?.seasonMVP ? t('season_end.honor_mvp_sub', { role: summary.seasonMVP.role, g: summary.seasonMVP.goals, a: summary.seasonMVP.assists }) : '-',
        val: summary?.seasonMVP ? `CA ${summary.seasonMVP.ca}` : '-',
        accent: '#B45309',
        clubName: club.name,
        playerName: summary?.seasonMVP?.name,
        inMuseum: isChamp,
      },
      {
        label: t('season_end.honor_scorer'),
        name: summary?.topScorer?.name ?? t('season_end.none'),
        sub: summary?.topScorer?.clubName ?? '-',
        val: summary?.topScorer ? t('season_end.val_goals', { g: summary.topScorer.goals }) : '-',
        accent: '#B91C1C',
        clubName: summary?.topScorer?.clubName,
        playerName: summary?.topScorer?.name,
        inMuseum: summary?.topScorer?.clubName === club.name && (summary?.topScorer?.goals ?? 0) > 0,
      },
      {
        label: t('season_end.honor_assister'),
        name: summary?.topAssister?.name ?? t('season_end.none'),
        sub: summary?.topAssister?.clubName ?? '-',
        val: summary?.topAssister ? t('season_end.val_assists', { a: summary.topAssister.assists }) : '-',
        accent: '#1D4ED8',
        clubName: summary?.topAssister?.clubName,
        playerName: summary?.topAssister?.name,
        inMuseum: false,
      },
      {
        label: t('season_end.honor_glove'),
        name: summary?.goldenGlove?.name ?? t('season_end.none'),
        sub: summary?.goldenGlove?.clubName ?? '-',
        val: summary?.goldenGlove ? t('season_end.val_cs', { cs: summary.goldenGlove.cleanSheets }) : '-',
        accent: '#15803D',
        clubName: summary?.goldenGlove?.clubName,
        playerName: summary?.goldenGlove?.name,
        inMuseum: summary?.goldenGlove?.clubName === club.name && (summary?.goldenGlove?.cleanSheets ?? 0) > 0,
      },
    ];

    const rowGap = summary?.retiredLegend ? 68 : 74;
    honors.forEach((h, i) => {
      const hy = py0 + 128 + i * rowGap;
      const rowH = rowGap - 8;
      drawRoundRect(ctx, colRX, hy, colRW, rowH, 4, '#EFE5CE', 'rgba(28,25,20,0.22)', 1);
      // 左侧竖色标
      ctx.fillStyle = h.accent;
      ctx.fillRect(colRX, hy, 4, rowH);

      const dp = h.clubName === club.name ? findSquadPlayer(h.playerName) : undefined;
      const awClub = findClubByName(h.clubName);
      if (dp) {
        drawPlayerAvatar(ctx, colRX + 10, hy + 6, 38, rowH - 12, dp, club, { radius: 4 });
      } else if (awClub) {
        drawRoundRect(ctx, colRX + 10, hy + 8, 38, rowH - 16, 4, '#F8F2E4', 'rgba(28,25,20,0.2)', 1);
        drawClubCrest(ctx, colRX + 29, hy + rowH / 2, 14, awClub);
      } else {
        drawRoundRect(ctx, colRX + 10, hy + 8, 38, rowH - 16, 4, '#1C1914');
        drawIcon(ctx, 'trophy', colRX + 29, hy + rowH / 2, 16, THEME.GOLD_LIGHT);
      }

      drawText(ctx, h.label, colRX + 56, hy + 15, { size: 10.5, bold: true, color: h.accent });
      if (h.inMuseum) {
        drawBadge(ctx, colRX + 114, hy + 6, 42, 15, t('season_end.in_museum'), '#B91C1C', '#FFFDF7');
      }
      drawText(ctx, fitText(ctx, dp ? getPlayerDisplayName(dp) : h.name, 114, 14.5, true), colRX + 56, hy + 34, { size: 14.5, bold: true, color: '#1C1914' });
      drawText(ctx, fitText(ctx, awClub ? getClubDisplayName(awClub) : h.sub, 122, 11), colRX + 56, hy + rowH - 12, { size: 11, color: '#5E5343' });

      drawRoundRect(ctx, colRX + colRW - 64, hy + (rowH - 28) / 2, 56, 28, 4, '#14241C', '#1C1914', 1.2);
      drawText(ctx, h.val, colRX + colRW - 36, hy + rowH / 2, {
        size: 13,
        bold: true,
        color: THEME.LIME,
        align: 'center',
        mono: true,
      });
    });

    if (actions.onOpenTrophyRoom) {
      drawButton(ctx, hits, colRX, clipBtnY, colRW, 34, t('season_end.open_museum'), actions.onOpenTrophyRoom, {
        variant: 'primary',
        fontSize: 12,
        icon: 'trophy',
      });
    }

    // 报底号外豆腐块（仅首季老队长退役时融入报纸底部）
    if (summary?.retiredLegend) {
      const rl = summary.retiredLegend;
      const cs = summary.captainSuccessor;
      const extraTxt = cs?.chosenPlayerName
        ? t('season_end.extra_chosen', { cap: rl.name, name: cs.chosenPlayerName, trait: tTrait(cs.grantedTrait ?? '') })
        : t('season_end.extra_retired', { cap: rl.name, age: rl.age, g: rl.goals, a: rl.assists });
      drawRoundRect(ctx, npX + 16, bodyBot + 6, npW - 32, 32, 4, '#13241B', THEME.BRASS, 1.4);
      drawText(ctx, fitText(ctx, extraTxt, npW - 52, 11.5, true), npX + npW / 2, bodyBot + 22, {
        size: 11.5,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'center',
      });
    }
    ctx.restore();

    // =========================================================================
    // 物件 2A：桌垫右上 — 联赛理事会结算支票（x=664..1216, y=82..148）
    // =========================================================================
    const rx = 664;
    const rw = 552;
    const chkY = 82;
    const chkH = 66;
    drawRoundRect(ctx, rx + 5, chkY + 5, rw, chkH, 6, 'rgba(4, 10, 7, 0.45)');
    drawRoundRect(ctx, rx, chkY, rw, chkH, 6, '#FAF3E1', '#2B241A', 2);
    // 支票左侧暗金防伪边条 + 内细框
    ctx.fillStyle = THEME.BRASS;
    ctx.fillRect(rx + 2, chkY + 2, 10, chkH - 4);
    drawRoundRect(ctx, rx + 16, chkY + 5, rw - 22, chkH - 10, 4, undefined, 'rgba(43, 36, 26, 0.28)', 1);

    const bd = summary?.metaBreakdown;
    const extraBonus = (bd?.champBonus ?? 0) + (bd?.storyBonus ?? 0);
    const rolledMetaEarn = Math.round((summary?.metaPointsEarned ?? 0) * rollP);
    drawBadge(ctx, rx + 24, chkY + 11, 108, 18, t('season_end.check_badge'), '#13241B', THEME.GOLD_LIGHT);
    if (recordLabel) {
      drawBadge(ctx, rx + 138, chkY + 11, 86, 18, t('season_end.record_badge'), '#B91C1C', THEME.GOLD_HOT);
    }
    drawText(
      ctx,
      t('season_end.check_breakdown', { rank: bd?.rankBase ?? summary?.metaPointsEarned ?? 0, promo: bd?.promoBonus ?? 0, extra: extraBonus }),
      rx + 24,
      chkY + 46,
      { size: 12, bold: true, color: '#4E4334' }
    );
    drawText(ctx, `+${rolledMetaEarn} pt`, rx + rw - 118, chkY + 34, {
      size: 22,
      bold: true,
      italic: true,
      color: '#B91C1C',
      align: 'right',
      mono: true,
    });
    drawRoundRect(ctx, rx + rw - 108, chkY + 16, 94, 34, 6, '#13241B', THEME.BRASS, 1.4);
    drawText(ctx, t('season_end.balance'), rx + rw - 61, chkY + 26, { size: 9.5, color: THEME.TX3, align: 'center' });
    drawText(ctx, `${st.metaPointsTotal} pt`, rx + rw - 61, chkY + 41, {
      size: 13,
      bold: true,
      color: THEME.LIME,
      align: 'center',
      mono: true,
    });

    // =========================================================================
    // 物件 2B：桌垫右中 — 3 张平摊在绿呢桌垫上的 V6 传承锦囊票卡（y=164..424）
    // =========================================================================
    const chestTop = 164;
    const chestH = 260;
    drawText(ctx, t('season_end.chest_title'), rx + 2, chestTop + 10, {
      size: 13.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    const bonusOpts = summary?.seasonBonusOptions ?? [];
    const claimedId = summary?.seasonBonusClaimedId;

    if (claimedId) {
      drawRoundRect(ctx, rx + 5, chestTop + 31, rw, chestH - 32, 10, 'rgba(4, 10, 7, 0.45)');
      drawPrintCard(ctx, rx, chestTop + 26, rw, chestH - 32, {
        paper: true,
        radius: 10,
        shadowOffset: 4,
        topBandColor: THEME.LIME,
        strokeColor: '#1C1914',
        lineWidth: 2,
      });
      drawStamp(ctx, t('season_end.stamp_claimed'), rx + rw - 66, chestTop + 86, '#15803D', -12, 0.85);
      drawBadge(ctx, rx + 24, chestTop + 46, 136, 24, t('season_end.claimed_badge'), '#13241B', THEME.LIME);
      drawWrappedText(ctx, summary?.seasonBonusSummary || t('season_end.claimed_fallback'), rx + 24, chestTop + 92, rw - 140, 24, {
        size: 16,
        bold: true,
        color: THEME.PAPER_INK,
        maxLines: 2,
      });
      drawText(ctx, t('season_end.claimed_hint'), rx + 24, chestTop + 168, {
        size: 12.5,
        color: THEME.PAPER_MUTED,
      });
    } else if (bonusOpts.length > 0) {
      const colors = [THEME.VIOLET, THEME.COBALT, THEME.VERMILION];
      const icons: IconName[] = ['talent', 'star', 'trophy'];
      const cardW = 176;
      const cardGap = 12;
      const cardH = chestH - 30;
      bonusOpts.forEach((opt, oi) => {
        const bx = rx + oi * (cardW + cardGap);
        const hovered = hits.isHovered(bx, chestTop + 26, cardW, cardH);
        const by = chestTop + 26 - (hovered ? 4 : 0);
        const col = colors[oi % colors.length];

        drawRoundRect(ctx, bx + 5, by + (hovered ? 9 : 5), cardW, cardH, 10, 'rgba(4, 10, 7, 0.48)');
        drawPrintCard(ctx, bx, by, cardW, cardH, {
          paper: true,
          radius: 10,
          shadowOffset: 0,
          topBandColor: col,
          strokeColor: hovered ? THEME.GOLD_LIGHT : '#1C1914',
          lineWidth: hovered ? 2.6 : 2,
        });
        // 顶部火漆圆章图标
        ctx.save();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx + cardW / 2, by + 34, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1C1914';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
        drawIcon(ctx, icons[oi % icons.length], bx + cardW / 2, by + 34, 18, '#FFFDF7');

        drawBadge(ctx, bx + (cardW - 112) / 2, by + 60, 112, 19, opt.badge, '#13241B', THEME.GOLD_LIGHT);
        const tLines = wrapTextLines(ctx, opt.title, cardW - 24, 13.5, true).slice(0, 2);
        tLines.forEach((line, li) => {
          drawText(ctx, line, bx + cardW / 2, by + 94 + li * 18, {
            size: 13.5,
            bold: true,
            color: THEME.PAPER_INK,
            align: 'center',
          });
        });
        drawWrappedText(ctx, opt.subtitle, bx + 12, by + 130, cardW - 24, 15.5, {
          size: 11.5,
          color: THEME.PAPER_MUTED,
          maxLines: 3,
        });

        const claim = () => {
          const res = league.pickSeasonBonusReward(opt.id);
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onBurst?.(bx + cardW / 2, by + cardH / 2, col);
            actions.onToast?.(res.summary || t('season_end.chest_toast'), col);
            actions.onSave?.();
          }
        };
        drawButton(ctx, hits, bx + 12, by + cardH - 38, cardW - 24, 28, t('season_end.open_chest'), claim, {
          variant: 'gold',
          fontSize: 12,
          icon: 'sparkle',
        });
        hits.add(bx, by, cardW, cardH, claim);
      });
    }

    // =========================================================================
    // 物件 2C：到期租借球员集中买断提醒栏（仅队内存在本季租借球员时显示）
    // =========================================================================
    const loanedPlayers = league.getClubRoster().filter(p => p.isLoanedIn);
    const hasLoans = loanedPlayers.length > 0;
    if (hasLoans) {
      const lbY = 430;
      const lbH = 54;
      drawRoundRect(ctx, rx + 4, lbY + 5, rw, lbH, 8, 'rgba(4, 10, 7, 0.45)');
      drawPrintCard(ctx, rx, lbY, rw, lbH, {
        paper: true,
        radius: 8,
        shadowOffset: 0,
        topBandColor: THEME.VERMILION,
        strokeColor: '#1C1914',
        lineWidth: 2,
      });
      drawBadge(ctx, rx + 14, lbY + 10, 114, 19, t('season_end.loan_bar_badge', { n: loanedPlayers.length }), '#13241B', THEME.GOLD_LIGHT);
      const namesPreview = loanedPlayers.slice(0, 2).map(p => getPlayerDisplayName(p)).join(' / ') + (loanedPlayers.length > 2 ? '...' : '');
      drawText(ctx, fitText(ctx, `${namesPreview} · ${t('season_end.loan_bar_hint')}`, rw - 178, 11.5), rx + 14, lbY + 40, {
        size: 11.5,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawButton(ctx, hits, rx + rw - 144, lbY + 12, 130, 32, t('season_end.loan_bar_manage', { n: loanedPlayers.length }), () => {
        SoundEngine.playClick();
        this.loanBuyoutModalOpen = true;
      }, { variant: 'gold', fontSize: 12 });
    } else {
      this.loanBuyoutModalOpen = false;
    }

    // =========================================================================
    // 物件 3：桌垫右下角 — 斜放的实体航空「记忆明信片」（平时仅露邮戳与标题，点击放大翻看）
    // =========================================================================
    const memories = summary?.memories ?? [];
    if (memories.length > 0) {
      this.memoryIdx = ((this.memoryIdx % memories.length) + memories.length) % memories.length;
    } else {
      this.memoryIdx = 0;
    }
    const topMem = memories[this.memoryIdx];
    const memAccent = topMem?.isPainful ? THEME.VERMILION : THEME.BRASS;
    const pcW = 392;
    const pcH = hasLoans ? 114 : 144;
    const pcX = rx + rw - pcW - 6;
    const pcY = hasLoans ? 506 : 460;
    const pcHov = !this.postcardExpanded && !this.loanBuyoutModalOpen && hits.isHovered(pcX, pcY, pcW, pcH);

    ctx.save();
    ctx.translate(pcX + pcW / 2, pcY + pcH / 2 - (pcHov ? 4 : 0));
    ctx.rotate((pcHov ? -1.4 : -3.2) * Math.PI / 180);
    ctx.translate(-pcW / 2, -pcH / 2);

    drawRoundRect(ctx, 6, 7, pcW, pcH, 5, 'rgba(4, 10, 7, 0.48)');
    drawRoundRect(ctx, 0, 0, pcW, pcH, 5, '#F7F0DF', pcHov ? THEME.GOLD_LIGHT : '#1C1914', pcHov ? 2.4 : 2);
    if (paperGrain) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(1, 1, pcW - 2, pcH - 2, 4);
      ctx.clip();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = paperGrain;
      ctx.fillRect(0, 0, pcW, pcH);
      ctx.restore();
    }
    // 航空红蓝斜条纹边饰
    for (let sx = 8; sx < pcW - 14; sx += 20) {
      ctx.fillStyle = Math.floor(sx / 20) % 2 === 0 ? '#C83E2B' : '#2563EB';
      ctx.fillRect(sx, 4, 11, 3.5);
      ctx.fillRect(sx, pcH - 7.5, 11, 3.5);
    }
    drawText(ctx, t('season_end.postcard_header'), 16, 22, { size: 10.5, bold: true, color: '#5E5343', mono: true });
    // 右侧复古邮票 + 邮戳
    drawRoundRect(ctx, pcW - 66, 20, 50, 58, 3, '#EFE5CE', '#1C1914', 1.3);
    drawClubCrest(ctx, pcW - 41, 49, 16, club);
    drawStamp(ctx, topMem?.isPainful ? t('season_end.stamp_painful') : t('season_end.stamp_sealed'), pcW - 88, 38, memAccent, -14, 0.56);

    if (topMem) {
      drawText(ctx, fitText(ctx, topMem.title, pcW - 140, 15.5, true), 16, 52, {
        size: 15.5,
        bold: true,
        color: '#1C1914',
      });
      drawWrappedText(ctx, topMem.summary, 16, 72, pcW - 134, 17, {
        size: 12,
        color: '#4B4133',
        maxLines: 2,
      });
      drawText(ctx, t('season_end.postcard_count', { n: memories.length }), 16, pcH - 20, {
        size: 11.5,
        bold: true,
        color: THEME.VERMILION,
      });
    } else {
      drawText(ctx, t('season_end.postcard_empty'), 16, 64, { size: 13, color: '#5E5343' });
    }
    ctx.restore();

    if (topMem && !this.postcardExpanded && !this.loanBuyoutModalOpen) {
      hits.add(pcX, pcY, pcW, pcH, () => {
        SoundEngine.playClick();
        this.postcardExpanded = true;
      });
    }

    // 放大翻看记忆明信片模态层
    if (this.postcardExpanded && topMem) {
      this.renderPostcardZoomModal(ctx, hits, club, memories, paperGrain);
    }

    // 到期租借球员集中买断模态层
    if (this.loanBuyoutModalOpen && loanedPlayers.length > 0) {
      this.renderLoanBuyoutModal(ctx, hits, league, loanedPlayers, actions);
    }

    // =========================================================================
    // 桌面底边极简操作条（y=634..682）
    // =========================================================================
    drawButton(ctx, hits, 64, 636, 118, 44, t('season_end.btn_replay'), () => {
      this.viewMode = 'theater';
    }, { variant: 'ghost', fontSize: 12.5 });
    drawButton(ctx, hits, 192, 636, 116, 44, t('season_end.btn_title'), actions.onGoTitle, {
      variant: 'ghost',
      fontSize: 12.5,
      icon: 'home',
    });
    drawButton(ctx, hits, 318, 636, 148, 44, t('season_end.btn_redraft'), () => actions.onNewSeason(false), {
      variant: 'ghost',
      fontSize: 12.5,
    });
    drawButton(ctx, hits, 476, 636, 196, 44, t('season_end.btn_meta', { pts: st.metaPointsTotal }), actions.onOpenMeta, {
      variant: 'primary',
      fontSize: 13,
      icon: 'talent',
    });
    drawButton(ctx, hits, 686, 634, 530, 48, t('season_end.btn_next_season', { next: st.seasonNumber + 1 }), () => actions.onNewSeason(true), {
      variant: 'gold',
      fontSize: 15.5,
    });

    // P6-4 §3 R1 破纪录「号外」专项演出（520×180 暖纸号外卡，1.10s，支持点击秒跳，夺冠/冲级时不触发）
    if (this.recordFxActive && !isGloryNow && !this.postcardExpanded && !this.loanBuyoutModalOpen) {
      const rt = this.recordFxTimer;
      if (rt >= 0.18 && !this.recordFxSfx2Done) {
        this.recordFxSfx2Done = true;
        SoundEngine.playBreakthrough();
      }
      if (rt >= 0.18 && !this.recordFxBurstDone) {
        this.recordFxBurstDone = true;
        actions.onBurst?.(640, 360, THEME.BRASS);
      }
      const cardW = 520;
      const cardH = 180;
      const cardX = 380;
      const cardY = 270;
      const cardScale = rt < 0.18
        ? 0.96 + 0.18 * easeOutCubic(rt / 0.18)
        : rt < 0.44
          ? 1.14 - 0.14 * easeOutBack((rt - 0.18) / 0.26)
          : 1.0;
      const exitAlpha = rt > 0.96 ? Math.max(0, 1 - (rt - 0.96) / 0.14) : 1;

      ctx.save();
      ctx.globalAlpha = exitAlpha;
      ctx.fillStyle = 'rgba(5, 13, 9, 0.42)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

      ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
      ctx.scale(cardScale, cardScale);
      drawPrintCard(ctx, -cardW / 2, -cardH / 2, cardW, cardH, {
        paper: true,
        topBandColor: THEME.BRASS,
        topBandHeight: 28,
        radius: 8,
        shadowOffset: 6,
      });
      drawText(ctx, 'THE PITCH DAILY · EXTRA', -cardW / 2 + 16, -cardH / 2 + 14, {
        size: 12,
        bold: true,
        color: THEME.PAPER_INK,
        mono: true,
      });
      drawText(ctx, t('record.headline'), -cardW / 2 + 24, -cardH / 2 + 64, {
        size: 28,
        bold: true,
        color: THEME.PAPER_INK,
      });
      const heroVal = isPtsRecord ? `${summary?.points ?? 0} PT` : `${summary?.gf ?? 0} G`;
      drawText(ctx, heroVal, -cardW / 2 + 24, -cardH / 2 + 114, {
        size: 40,
        bold: true,
        italic: true,
        color: THEME.VERMILION,
        mono: true,
      });
      drawText(ctx, t('record.subline', { points: summary?.points ?? 0, gf: summary?.gf ?? 0 }), -cardW / 2 + 24, -cardH / 2 + 152, {
        size: 14,
        bold: true,
        color: THEME.PAPER_MUTED,
      });
      const stTf = this.recordStamp.getTransform();
      if (stTf.active || stTf.settled) {
        ctx.save();
        ctx.globalAlpha = exitAlpha * stTf.alpha;
        ctx.translate(cardW / 2 - 96, 12);
        ctx.scale(stTf.scaleX, stTf.scaleY);
        drawStamp(ctx, t('season_end.record_badge'), 0, 0, THEME.VERMILION, -12, 0.95);
        ctx.restore();
      }
      if (rt >= 0.44 && rt <= 0.79) {
        drawFoilShimmer(ctx, -cardW / 2, -cardH / 2, cardW, cardH, (rt - 0.44) / 0.35, 'rgba(216, 168, 66, 0.32)');
      }
      ctx.restore();

      hits.add(0, 0, THEME.W, THEME.H, () => {
        this.recordFxActive = false;
        SoundEngine.playClick();
      });
    }
  }

  /**
   * 放大翻看实体航空「赛季记忆明信片」弹层
   */
  private renderPostcardZoomModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    club: LeagueClub,
    memories: SeasonMemory[],
    paperGrain: CanvasPattern | null
  ): void {
    const mem = memories[this.memoryIdx];
    if (!mem) return;
    const memAccent = mem.isPainful ? THEME.VERMILION : THEME.BRASS;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 13, 9, 0.72)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.restore();
    hits.add(0, 0, THEME.W, THEME.H, () => {
      SoundEngine.playClick();
      this.postcardExpanded = false;
    });

    const mx = 270;
    const my = 152;
    const mw = 740;
    const mh = 408;
    hits.add(mx, my, mw, mh, () => {});

    drawRoundRect(ctx, mx + 10, my + 12, mw, mh, 8, 'rgba(3, 8, 6, 0.56)');
    drawRoundRect(ctx, mx, my, mw, mh, 8, '#F7F0DF', '#1C1914', 2.6);
    if (paperGrain) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(mx + 2, my + 2, mw - 4, mh - 4, 6);
      ctx.clip();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = paperGrain;
      ctx.fillRect(mx, my, mw, mh);
      ctx.restore();
    }
    for (let sx = mx + 10; sx < mx + mw - 18; sx += 24) {
      ctx.fillStyle = Math.floor((sx - mx) / 24) % 2 === 0 ? '#C83E2B' : '#2563EB';
      ctx.fillRect(sx, my + 6, 14, 5);
      ctx.fillRect(sx, my + mh - 11, 14, 5);
    }

    drawText(ctx, t('season_end.modal_postcard_header'), mx + 26, my + 34, {
      size: 13,
      bold: true,
      color: '#5E5343',
      mono: true,
    });
    drawBadge(ctx, mx + 296, my + 22, 92, 24, mem.badge, '#13241B', THEME.LIME);
    if (mem.contextTag) {
      drawBadge(ctx, mx + 396, my + 22, 86, 24, mem.contextTag, '#E8DEC6', '#1C1914');
    }
    drawButton(ctx, hits, mx + mw - 114, my + 20, 88, 28, t('season_end.btn_put_back'), () => {
      SoundEngine.playClick();
      this.postcardExpanded = false;
    }, { variant: 'ghost', fontSize: 12 });

    const divX = mx + 448;
    ctx.fillStyle = 'rgba(28, 25, 20, 0.25)';
    ctx.fillRect(divX, my + 62, 1.5, mh - 128);

    drawText(ctx, fitText(ctx, mem.title, 404, 22, true), mx + 26, my + 86, {
      size: 22,
      bold: true,
      color: '#1C1914',
    });
    drawText(ctx, t('season_end.mem_round', { round: mem.round, score: mem.scoreText, opp: mem.oppName }), mx + 26, my + 116, {
      size: 13,
      bold: true,
      color: THEME.VERMILION,
      mono: true,
    });
    drawWrappedText(ctx, mem.summary, mx + 26, my + 142, 402, 24, {
      size: 14.5,
      color: '#3D3428',
      maxLines: 5,
    });
    if (mem.details && mem.details.length > 0) {
      drawWrappedText(ctx, mem.details.slice(0, 2).join(' · '), mx + 26, my + 278, 402, 20, {
        size: 12.5,
        color: '#5E5343',
        maxLines: 2,
      });
    }

    const rxP = divX + 24;
    drawRoundRect(ctx, mx + mw - 102, my + 68, 74, 88, 4, '#EFE5CE', '#1C1914', 1.6);
    drawClubCrest(ctx, mx + mw - 65, my + 112, 24, club);
    drawStamp(ctx, mem.isPainful ? t('season_end.stamp_painful') : t('season_end.stamp_glory'), mx + mw - 144, my + 132, memAccent, -14, 0.78);

    const lines: string[] = [];
    if (mem.userFormation && mem.oppFormation) lines.push(t('season_end.mem_form', { uf: mem.userFormation, of: mem.oppFormation }));
    if (mem.xgText) lines.push(t('season_end.mem_xg', { xg: mem.xgText }));
    if (mem.possessionText) lines.push(t('season_end.mem_poss', { poss: mem.possessionText }));
    if (mem.assistPlayerName) lines.push(t('season_end.mem_assist', { name: mem.assistPlayerName }));
    lines.slice(0, 4).forEach((ln, li) => {
      const ly = my + 194 + li * 34;
      drawText(ctx, fitText(ctx, ln, 236, 13, true), rxP, ly, { size: 13, bold: true, color: THEME.COBALT });
      ctx.fillStyle = 'rgba(28, 25, 20, 0.22)';
      ctx.fillRect(rxP, ly + 12, 240, 1);
    });

    if (memories.length > 1) {
      drawButton(ctx, hits, mx + 26, my + mh - 56, 108, 34, t('season_end.btn_prev_card'), () => {
        this.memoryIdx = (this.memoryIdx - 1 + memories.length) % memories.length;
      }, { variant: 'primary', fontSize: 12.5 });
      drawText(ctx, t('season_end.mem_page', { cur: this.memoryIdx + 1, total: memories.length }), mx + mw / 2, my + mh - 39, {
        size: 13,
        bold: true,
        color: '#4B4133',
        align: 'center',
      });
      drawButton(ctx, hits, mx + mw - 134, my + mh - 56, 108, 34, t('season_end.btn_next_card'), () => {
        this.memoryIdx = (this.memoryIdx + 1) % memories.length;
      }, { variant: 'primary', fontSize: 12.5 });
    }
  }

  /**
   * 首季老队长 #10 退役袖标交接仪式（全屏更衣室场景压底）
   */
  private renderCaptainSuccessorModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
      onBurst?: (x: number, y: number, color?: string) => void;
    }
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const cs = st.lastSummary?.captainSuccessor;
    if (!cs || !cs.pending) return;

    const roster = league.getClubRoster();
    const candidates = cs.candidateIds
      .map(id => club.squad.find(p => p.id === id) ?? roster.find(p => p.id === id))
      .filter((p): p is NonNullable<typeof p> => !!p);
    if (candidates.length === 0) return;

    // 更衣室全屏场景底图 + 暗角遮罩
    const lockerImg = AssetLoader.get('story_veteran');
    if (lockerImg && typeof ctx.drawImage === 'function') {
      this.drawCoverImage(ctx, lockerImg, VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, 1.02);
    }
    ctx.save();
    ctx.fillStyle = 'rgba(7, 16, 12, 0.78)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.restore();
    hits.add(0, 0, THEME.W, THEME.H, () => {});

    const mx = 110;
    const my = 84;
    const mw = 1060;
    const mh = 552;
    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: false,
      radius: 14,
      shadowOffset: 8,
      topBandColor: THEME.BRASS,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });

    const capImg = AssetLoader.get('portrait_linfeng') ?? AssetLoader.get('prologue_05_retired_ending');
    if (capImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(mx + 28, my + 18, 66, 66, 10);
      ctx.clip();
      ctx.drawImage(capImg, mx + 28, my + 18, 66, 66);
      ctx.restore();
      drawRoundRect(ctx, mx + 28, my + 18, 66, 66, 10, undefined, THEME.GOLD_LIGHT, 2);
    }
    const hx = capImg ? mx + 108 : mx + 32;
    const capDisplayName = !isCJKLocale() && cs.captainName === PROLOGUE_CAPTAIN_NAME.zh ? getPrologueCaptainName() : cs.captainName;
    drawBadge(ctx, hx, my + 20, 152, 22, t('season_end.succ_badge'), THEME.BG_DEEP, THEME.GOLD_LIGHT);
    const fTitle = fitTextWithShrink(ctx, t('season_end.succ_title', { cap: capDisplayName }), mw - (hx - mx) - 250, 20, { minSize: 15, bold: true });
    drawText(ctx, fTitle.text, hx + 164, my + 31, {
      size: fTitle.size,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawText(
      ctx,
      t('season_end.succ_sub', { n: candidates.length }),
      hx,
      my + 62,
      { size: 12.5, color: THEME.TX2 }
    );
    drawStamp(ctx, t('season_end.succ_stamp'), mx + mw - 76, my + 48, THEME.GOLD_LIGHT, -10, 0.72);

    const count = candidates.length;
    const gap = 18;
    const cw = Math.min(242, Math.floor((mw - 64 - gap * (count - 1)) / count));
    const totalCardsW = cw * count + gap * (count - 1);
    const startX = mx + Math.floor((mw - totalCardsW) / 2);
    const cy = my + 100;
    const ch = 418;

    const TRAIT_BIG_GAME = '\u5927\u8d5b\u5148\u751f';
    const TRAIT_LONG_SHOT = '\u8fdc\u5c04\u91cd\u70ae';
    const TRAIT_LEADER = '\u7403\u573a\u9886\u8896';

    candidates.forEach((p, idx) => {
      const cx = startX + idx * (cw + gap);
      const hovered = hits.isHovered(cx, cy, cw, ch);
      drawPrintCard(ctx, cx, cy, cw, ch, {
        paper: true,
        radius: 12,
        shadowOffset: hovered ? 7 : 4,
        topBandColor: hovered ? THEME.LIME : THEME.BRASS,
        strokeColor: THEME.INK_LINE,
        lineWidth: 2.2,
      });

      drawPlayerAvatar(ctx, cx + (cw - 76) / 2, cy + 16, 76, 92, p, club, { radius: 8 });
      drawPlayerTraitStrip(ctx, p, cx + cw / 2, cy + 106, { size: 20, step: 22, align: 'center', maxCount: 4 });
      drawBadge(ctx, cx + 14, cy + 118, 28, 20, p.tier, tierColor(p.tier), p.tier === 'S' ? THEME.PAPER_INK : '#FFFFFF');
      drawBadge(ctx, cx + 46, cy + 118, 38, 20, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
      drawBadge(ctx, cx + cw - 62, cy + 118, 48, 20, t('player.age_val', { age: p.age }), THEME.PAPER_WARM, THEME.PAPER_INK);

      drawText(ctx, getPlayerDisplayName(p), cx + cw / 2, cy + 154, {
        size: 16,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
      });
      drawText(ctx, t('season_end.succ_ca_pa', { ca: p.ca, pa: p.pa ?? p.ca }), cx + cw / 2, cy + 178, {
        size: 12,
        bold: true,
        color: THEME.COBALT,
        align: 'center',
        mono: true,
      });

      const statLine = p.role === 'GK'
        ? `${tAttrShort('goalkeeping')}${p.attributes.goalkeeping} ${tAttrShort('positioning')}${p.attributes.positioning} ${tAttrShort('passing')}${p.attributes.passing}`
        : `${tAttrShort('pace')}${p.attributes.pace} ${tAttrShort('shooting')}${p.attributes.shooting} ${tAttrShort('passing')}${p.attributes.passing} ${tAttrShort('defending')}${p.attributes.defending}`;
      drawText(ctx, statLine, cx + cw / 2, cy + 200, { size: 12, color: THEME.PAPER_MUTED, align: 'center' });

      const hasMaster = (p.goldTraits ?? []).includes(TRAIT_BIG_GAME);
      const nextGoldKey = !hasMaster ? TRAIT_BIG_GAME : !(p.goldTraits ?? []).includes(TRAIT_LONG_SHOT) ? TRAIT_LONG_SHOT : TRAIT_LEADER;
      const isDefRole = p.role === 'CB' || p.role === 'LB' || p.role === 'RB' || p.role === 'LWB' || p.role === 'RWB' || p.role === 'CDM';
      const mainAttr = isDefRole ? t('season_end.succ_attr_def') : p.role === 'GK' ? t('season_end.succ_attr_gk') : t('season_end.succ_attr_sho');

      drawRoundRect(ctx, cx + 14, cy + 220, cw - 28, 128, 8, THEME.PAPER_WARM, THEME.INK_LINE, 1.4);
      drawText(ctx, t('season_end.succ_bonus_title'), cx + cw / 2, cy + 238, { size: 12, bold: true, color: THEME.PAPER_INK, align: 'center' });
      drawText(ctx, t('season_end.succ_b1', { main: mainAttr }), cx + 24, cy + 262, { size: 12, color: '#15803D' });
      drawText(ctx, t('season_end.succ_b2'), cx + 24, cy + 284, { size: 12, color: THEME.COBALT });
      const fB3 = fitTextWithShrink(ctx, t('season_end.succ_b3', { trait: tTrait(nextGoldKey) }), cw - 44, 12, { minSize: 9.5, bold: true });
      drawText(ctx, fB3.text, cx + 24, cy + 306, { size: fB3.size, bold: true, color: THEME.VERMILION, rawSize: true });
      drawText(ctx, t('season_end.succ_b4'), cx + 24, cy + 328, { size: 12, color: '#9A6B12' });

      const pick = () => {
        const res = league.selectCaptainSuccessor(p.id);
        if (res.ok) {
          SoundEngine.playFanfare();
          actions.onBurst?.(cx + cw / 2, cy + ch / 2, THEME.GOLD_LIGHT);
          actions.onToast?.(t('season_end.succ_toast', { name: res.playerName ?? '', cap: cs.captainName, trait: tTrait(res.grantedTrait ?? '') }), THEME.GOLD_LIGHT);
          actions.onSave?.();
        }
      };
      drawButton(ctx, hits, cx + 16, cy + ch - 52, cw - 32, 36, t('season_end.succ_pick_btn'), pick, {
        variant: 'gold',
        fontSize: 13,
        icon: 'star',
      });
      hits.add(cx, cy, cw, ch, pick);
    });
  }

  private renderLoanBuyoutModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    loanedPlayers: DraftPlayer[],
    actions: {
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
      onBurst?: (x: number, y: number, color?: string) => void;
    }
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 13, 9, 0.78)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.restore();
    hits.clear();
    hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
      SoundEngine.playClick();
      this.loanBuyoutModalOpen = false;
    });

    const mw = 680;
    const mh = Math.min(500, 150 + Math.max(1, loanedPlayers.length) * 76);
    const mx = Math.round((THEME.W - mw) / 2);
    const my = Math.round((THEME.H - mh) / 2);
    const club = league.getUserClub();
    const funds = league.getClubFunds();

    drawRoundRect(ctx, mx + 6, my + 8, mw, mh, 12, 'rgba(4, 10, 7, 0.55)');
    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: true,
      radius: 12,
      shadowOffset: 0,
      topBandColor: THEME.VERMILION,
      strokeColor: '#1C1914',
      lineWidth: 2.2,
    });
    hits.add(mx, my, mw, mh, () => {});

    drawText(ctx, t('season_end.loan_modal_title'), mx + 24, my + 34, { size: 18, bold: true, color: THEME.PAPER_INK });
    drawText(ctx, t('season_end.loan_modal_sub'), mx + 24, my + 58, { size: 12, color: THEME.PAPER_MUTED });
    drawButton(ctx, hits, mx + mw - 102, my + 18, 78, 34, t('common.close'), () => {
      SoundEngine.playClick();
      this.loanBuyoutModalOpen = false;
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    loanedPlayers.slice(0, 5).forEach((p, idx) => {
      const ry = my + 84 + idx * 72;
      const fee = p.loanBuyoutFee ?? Math.round((p.marketValue ?? p.cost) * 1.05);
      const canAfford = funds >= fee;
      drawRoundRect(ctx, mx + 22, ry, mw - 44, 62, 8, THEME.PAPER_WARM, '#1C1914', 1.5);
      drawPlayerAvatar(ctx, mx + 32, ry + 6, 42, 50, p, club, { radius: 5, showFrame: true });
      drawBadge(ctx, mx + 84, ry + 10, 38, 18, p.role, '#13241B', THEME.PAPER_CREAM);
      const loanBadgeCnt = drawPlayerTraitStrip(ctx, p, mx + mw - 186, ry + 31, { size: 18, step: 19, align: 'right', maxCount: 4 });
      const loanBadgeW = loanBadgeCnt > 0 ? loanBadgeCnt * 19 + 8 : 0;
      drawText(ctx, fitText(ctx, `${getPlayerDisplayName(p)} (${t('player.age_val', { age: p.age })})`, mw - 322 - loanBadgeW, 14, true), mx + 128, ry + 19, { size: 14, bold: true, color: THEME.PAPER_INK });
      drawText(
        ctx,
        fitText(ctx, t('season_end.loan_modal_from', { club: p.loanFromClubName || '-', ca: p.ca, pa: p.pa ?? p.ca }), mw - 278 - loanBadgeW, 12),
        mx + 84,
        ry + 43,
        { size: 12, color: THEME.PAPER_MUTED, mono: true }
      );
      drawButton(ctx, hits, mx + mw - 174, ry + 13, 138, 36, t('roster.loan_buyout_btn', { amt: formatAmount(fee) }), () => {
        const res = league.buyoutLoanedPlayer(p.id);
        if (res.ok) {
          SoundEngine.playGoalCheer();
          actions.onBurst?.(mx + mw / 2, ry + 30, THEME.LIME);
          actions.onToast?.(res.message || '', THEME.GREEN);
          actions.onSave?.();
          if (league.getClubRoster().filter(x => x.isLoanedIn).length === 0) {
            this.loanBuyoutModalOpen = false;
          }
        } else {
          actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
        }
      }, { variant: canAfford ? 'gold' : 'ghost', disabled: !canAfford, fontSize: 12 });
    });
  }
}
