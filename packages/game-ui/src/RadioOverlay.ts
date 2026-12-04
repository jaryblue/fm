/**
 * PITCH FM 车载电台 UI（EA Sports FC 26 × 地平线风格）
 * - 常驻迷你电台胶囊（零遮挡多页面自适应坐标 + 动态三柱律动 + 歌名跑马灯 + 一键切歌）
 * - 切台/切歌「NOW PLAYING」滑入播报条（2.8s 自动收回 + 旋转黑胶图标）
 * - 展开式车载 FM 调谐器与歌单抽屉（模拟频率刻度指针 + 4 大电台/AUTO 切换 + 单曲点播/屏蔽）
 */

import { t } from '../../core/src/i18n';
import {
  drawBadge,
  drawButton,
  drawHudGlassPanel,
  drawPrintCard,
  drawRoundRect,
  drawText,
  fitText,
  HitRegistry,
} from './CanvasKit';
import { easeOutCubic } from './Motion';
import {
  getTracksByStation,
  RADIO_STATIONS,
  RadioMode,
  RadioStationId,
} from './RadioManifest';
import { SoundEngine } from './SoundEngine';
import { THEME, VIEWPORT } from './Theme';

const STATION_DIAL_POS: Record<RadioStationId, number> = {
  tactical: 0.16,
  glam: 0.42,
  stadium: 0.72,
  champions: 0.90,
};

function formatTimeSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export class RadioOverlay {
  private drawerOpen = false;
  private drawerStationView: RadioStationId = 'tactical';
  private elapsed = 0;
  private dialNeedle = 0.42;
  private lastSeenSeq = 0;
  private nowPlayingTimer = 0;
  private readonly nowPlayingDur = 2.8;
  private marqueeOffset = 0;

  public isOpen(): boolean {
    return this.drawerOpen;
  }

  public open(): void {
    const st = SoundEngine.getRadioState();
    this.drawerStationView = st.activeStation.id;
    this.drawerOpen = true;
  }

  public close(): void {
    this.drawerOpen = false;
  }

  public toggle(): void {
    if (this.drawerOpen) this.close();
    else this.open();
  }

  public isAnimating(): boolean {
    return this.drawerOpen || this.nowPlayingTimer > 0;
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.elapsed += dt;
    this.marqueeOffset += dt * 26;

    const st = SoundEngine.getRadioState();
    if (st.nowPlayingSeq !== this.lastSeenSeq) {
      this.lastSeenSeq = st.nowPlayingSeq;
      if (st.currentTrack && st.audioEnabled) {
        this.nowPlayingTimer = this.nowPlayingDur;
        this.marqueeOffset = 0;
      }
    }
    if (this.nowPlayingTimer > 0) {
      this.nowPlayingTimer = Math.max(0, this.nowPlayingTimer - dt);
    }

    const targetNeedle = STATION_DIAL_POS[this.drawerOpen ? this.drawerStationView : st.activeStation.id] ?? 0.42;
    this.dialNeedle += (targetNeedle - this.dialNeedle) * Math.min(1, dt * 10);
  }

  private getMiniRect(route: string): { x: number; y: number; w: number; h: number } | null {
    if (route === 'prologue') return null;
    // 全页面统一锁定顶部中段安全区，避开开局向导步骤条与比赛日计分板
    return { x: 564, y: 12, w: 244, h: 44 };
  }

  private drawEqBars(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, active: boolean): void {
    const heights = active
      ? [
          5 + Math.abs(Math.sin(this.elapsed * 6.2)) * 10,
          5 + Math.abs(Math.sin(this.elapsed * 8.4 + 1.1)) * 11,
          5 + Math.abs(Math.sin(this.elapsed * 5.3 + 2.3)) * 9,
        ]
      : [4, 6, 4];
    ctx.fillStyle = active ? color : THEME.TX3;
    for (let i = 0; i < 3; i++) {
      const bh = Math.round(heights[i]);
      ctx.fillRect(x + i * 5, y + (15 - bh), 3.2, bh);
    }
  }

  /** 绘制常驻迷你车载电台胶囊 */
  public renderMiniCapsule(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    route: string,
    onPersist: () => void
  ): void {
    const rect = this.getMiniRect(route);
    if (!rect) return;
    const { x, y, w, h } = rect;
    const st = SoundEngine.getRadioState();
    const accent = st.audioEnabled ? st.activeStation.color : THEME.TX3;
    const bodyW = w - 42;
    const hoveredBody = hits.isHovered(x, y, bodyW, h);
    const hoveredNext = hits.isHovered(x + bodyW, y, 42, h);

    ctx.save();
    drawHudGlassPanel(ctx, x, y, w, h, {
      radius: 8,
      accentColor: accent,
      borderColor: hoveredBody || hoveredNext ? accent : THEME.HUD_BORDER,
      deep: true,
    });

    // 左侧频道色条 + 动态 EQ 律动柱
    ctx.fillStyle = accent;
    ctx.fillRect(x + 2, y + 6, 3.5, h - 12);
    this.drawEqBars(ctx, x + 11, y + 14, accent, st.isPlaying);

    // 频段与模式行
    const freqText = `${st.activeStation.freq} · ${t(st.activeStation.name)}`;
    drawText(ctx, fitText(ctx, freqText, bodyW - 84, 11.5, true, true), x + 31, y + 14, {
      size: 11.5,
      bold: true,
      color: accent,
      rawSize: true,
    });
    if (st.mode === 'auto') {
      drawBadge(ctx, x + bodyW - 52, y + 5, 48, 17, 'AUTO', 'rgba(10, 26, 20, 0.92)', THEME.LIME);
    }

    // 曲名行（超长时平滑滚动跑马灯）
    const trackLabel = !st.audioEnabled
      ? t('radio.bgm_off')
      : st.isPaused
      ? t('radio.paused', { title: st.currentTrack?.title ?? 'PITCH FM' })
      : st.currentTrack
      ? `${st.currentTrack.title} · ${t(st.currentTrack.subtitle)}`
      : t('radio.click_open');

    const clipX = x + 31;
    const clipW = bodyW - 38;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, y + 21, clipW, 21);
    ctx.clip();
    ctx.font = `bold 12px ${THEME.FONT_FAMILY}`;
    const textW = ctx.measureText(trackLabel).width;
    if (textW > clipW && st.isPlaying) {
      const gap = 38;
      const cycle = textW + gap;
      const shift = this.marqueeOffset % cycle;
      drawText(ctx, trackLabel, clipX - shift, y + 32, { size: 12, bold: true, color: THEME.TX1, rawSize: true });
      drawText(ctx, trackLabel, clipX - shift + cycle, y + 32, { size: 12, bold: true, color: THEME.TX1, rawSize: true });
    } else {
      drawText(ctx, fitText(ctx, trackLabel, clipW, 12, true, true), clipX, y + 32, {
        size: 12,
        bold: true,
        color: st.audioEnabled && !st.isPaused ? THEME.TX1 : THEME.TX2,
        rawSize: true,
      });
    }
    ctx.restore();

    // 右侧竖向分割线 + 快捷下一首按钮
    ctx.fillStyle = THEME.HUD_BORDER;
    ctx.fillRect(x + bodyW, y + 7, 1.5, h - 14);
    if (hoveredNext) {
      drawRoundRect(ctx, x + bodyW + 3, y + 4, 36, h - 8, 5, 'rgba(244, 239, 228, 0.14)');
    }
    drawText(ctx, '⏭', x + bodyW + 21, y + h / 2 + 1, {
      size: 14,
      bold: true,
      color: hoveredNext ? THEME.LIME : THEME.TX1,
      align: 'center',
      rawSize: true,
    });
    ctx.restore();

    hits.addTouchTarget(x, y, bodyW, h, () => {
      SoundEngine.playClick();
      this.open();
    });
    hits.addTouchTarget(x + bodyW, y, 42, h, () => {
      if (!st.audioEnabled) {
        SoundEngine.setAudioMode('all');
      }
      SoundEngine.nextTrack(false);
      onPersist();
    });
  }

  /** 绘制切台 / 切歌「NOW PLAYING」广播级滑入浮条 */
  public renderNowPlayingBanner(ctx: CanvasRenderingContext2D, route: string): void {
    if (this.nowPlayingTimer <= 0 || this.drawerOpen) return;
    const rect = this.getMiniRect(route);
    if (!rect) return;
    const st = SoundEngine.getRadioState();
    if (!st.currentTrack) return;

    const age = this.nowPlayingDur - this.nowPlayingTimer;
    const enterP = easeOutCubic(Math.min(1, age / 0.28));
    const exitP = this.nowPlayingTimer < 0.35 ? easeOutCubic(this.nowPlayingTimer / 0.35) : 1;
    const alpha = Math.max(0, Math.min(1, enterP * exitP));
    const slideX = (1 - enterP) * 10;

    // 锁定在顶部中段安全区槽位内，覆盖迷你胶囊而不下探遮挡下方页面大标题
    const bw = 282;
    const bh = 48;
    const bx = Math.max(14, Math.min(THEME.W - bw - 14, rect.x - 6 + slideX));
    const by = Math.max(8, rect.y - 2);
    const accent = st.activeStation.color;

    ctx.save();
    ctx.globalAlpha = alpha;
    drawHudGlassPanel(ctx, bx, by, bw, bh, {
      radius: 8,
      accentColor: accent,
      borderColor: accent,
      deep: true,
      lineWidth: 1.6,
    });

    // 旋转黑胶微图标
    const vx = bx + 24;
    const vy = by + bh / 2;
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(this.elapsed * 2.4);
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0.2, 2.2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawText(
      ctx,
      fitText(ctx, `NOW PLAYING · ${st.activeStation.freq} ${t(st.activeStation.name)}`, bw - 54, 11.5, true, true),
      bx + 46,
      by + 15,
      { size: 11.5, bold: true, color: accent, mono: true, rawSize: true }
    );
    drawText(
      ctx,
      fitText(ctx, `${st.currentTrack.title}  ·  ${t(st.currentTrack.subtitle)}`, bw - 54, 13, true, true),
      bx + 46,
      by + 33,
      { size: 13, bold: true, color: THEME.TX1, rawSize: true }
    );
    ctx.restore();
  }

  /** 绘制展开式车载 FM 调谐器与歌单抽屉 */
  public renderDrawer(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    onPersist: () => void
  ): void {
    if (!this.drawerOpen) return;

    const st = SoundEngine.getRadioState();
    const viewStation = RADIO_STATIONS.find(s => s.id === this.drawerStationView) ?? st.activeStation;
    const accent = viewStation.color;

    ctx.fillStyle = 'rgba(7, 16, 12, 0.78)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 700;
    const mh = 548;
    const mx = Math.round((THEME.W - mw) / 2);
    const my = Math.round((THEME.H - mh) / 2);

    // 点击遮罩关闭
    hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
      SoundEngine.playClick();
      this.close();
    });

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: false,
      topBandColor: accent,
      topBandHeight: 5,
      radius: 12,
      shadowOffset: 8,
      strokeColor: accent,
      lineWidth: 2,
    });
    // 阻断面板内部点击穿透到遮罩
    hits.add(mx, my, mw, mh, () => {});

    // 1. 顶部标题与模式状态
    drawText(ctx, t('radio.title'), mx + 24, my + 32, {
      size: 19,
      bold: true,
      color: THEME.GOLD_LIGHT,
      rawSize: true,
    });
    drawBadge(
      ctx,
      mx + 276,
      my + 20,
      146,
      24,
      st.mode === 'auto' ? t('radio.mode_auto') : t('radio.mode_locked', { freq: st.activeStation.freq }),
      THEME.BG_DEEP,
      st.mode === 'auto' ? THEME.LIME : st.activeStation.color
    );
    drawButton(ctx, hits, mx + mw - 100, my + 14, 78, 36, t('common.close'), () => {
      this.close();
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    // 2. 车载 FM 模拟频率刻度盘
    const dialX = mx + 24;
    const dialY = my + 60;
    const dialW = mw - 48;
    const dialH = 52;
    drawRoundRect(ctx, dialX, dialY, dialW, dialH, 8, 'rgba(6, 15, 12, 0.92)', THEME.HUD_BORDER, 1.5);

    // 刻度细线
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 40; i++) {
      const tx = dialX + 18 + ((dialW - 36) * i) / 40;
      const tall = i % 5 === 0 ? 12 : 6;
      ctx.beginPath();
      ctx.moveTo(tx, dialY + dialH - 6);
      ctx.lineTo(tx, dialY + dialH - 6 - tall);
      ctx.stroke();
    }
    // 4 个电台频标刻度点
    for (const s of RADIO_STATIONS) {
      const pos = STATION_DIAL_POS[s.id];
      const sx = dialX + 18 + (dialW - 36) * pos;
      const isCur = s.id === this.drawerStationView;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, dialY + 34, isCur ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, s.freq.replace('FM ', ''), sx, dialY + 16, {
        size: 12,
        bold: isCur,
        color: isCur ? s.color : THEME.TX2,
        align: 'center',
        mono: true,
        rawSize: true,
      });
    }
    // 滑动红色/高亮调频指针
    const needleX = dialX + 18 + (dialW - 36) * this.dialNeedle;
    ctx.fillStyle = THEME.VERMILION;
    ctx.fillRect(needleX - 1.5, dialY + 4, 3, dialH - 8);
    ctx.beginPath();
    ctx.moveTo(needleX - 6, dialY + 4);
    ctx.lineTo(needleX + 6, dialY + 4);
    ctx.lineTo(needleX, dialY + 11);
    ctx.closePath();
    ctx.fill();

    // 3. 频道切换按钮排（AUTO + 4 大电台）
    const tabY = dialY + dialH + 10;
    const modeItems: Array<{ mode: RadioMode; label: string; color: string }> = [
      { mode: 'auto', label: t('radio.tab_auto'), color: THEME.LIME },
      ...RADIO_STATIONS.map(s => ({ mode: s.id as RadioMode, label: `${s.freq.replace('FM ', '')} ${t(s.name)}`, color: s.color })),
    ];
    const tabGap = 8;
    const tabW = Math.floor((dialW - tabGap * (modeItems.length - 1)) / modeItems.length);
    modeItems.forEach((item, idx) => {
      const tx = dialX + idx * (tabW + tabGap);
      const isActiveMode = st.mode === item.mode;
      const isViewing = item.mode !== 'auto' && this.drawerStationView === item.mode;
      const hov = hits.isHovered(tx, tabY, tabW, 40);
      drawRoundRect(
        ctx,
        tx,
        tabY,
        tabW,
        40,
        6,
        isActiveMode ? THEME.BG_PITCH_ALT : hov ? THEME.BG_CARD_HOVER : THEME.BG_CARD_DARK,
        isActiveMode ? item.color : isViewing ? THEME.BRASS : THEME.INK_LINE,
        isActiveMode ? 2.4 : 1.6
      );
      drawText(ctx, item.label, tx + tabW / 2, tabY + 20, {
        size: 12.5,
        bold: isActiveMode || isViewing,
        color: isActiveMode ? item.color : THEME.TX1,
        align: 'center',
        rawSize: true,
      });
      hits.addTouchTarget(tx, tabY, tabW, 40, () => {
        if (!st.audioEnabled) SoundEngine.setAudioMode('all');
        SoundEngine.setRadioMode(item.mode, true);
        const nextSt = SoundEngine.getRadioState();
        this.drawerStationView = nextSt.activeStation.id;
        onPersist();
      });
    });

    // 4. 当前播放播控条（歌名 + 进度条 + 上一首/暂停/下一首/切台）
    const deckY = tabY + 50;
    const deckH = 74;
    drawRoundRect(ctx, dialX, deckY, dialW, deckH, 8, 'rgba(10, 26, 20, 0.88)', THEME.HUD_BORDER, 1.5);
    this.drawEqBars(ctx, dialX + 14, deckY + 14, st.activeStation.color, st.isPlaying);
    const curTitle = st.currentTrack
      ? `${st.currentTrack.title}  ·  ${t(st.currentTrack.subtitle)}`
      : t('radio.not_playing');
    drawText(ctx, fitText(ctx, curTitle, 340, 14.5, true, true), dialX + 36, deckY + 22, {
      size: 14.5,
      bold: true,
      color: THEME.TX1,
      rawSize: true,
    });
    const curMeta = st.currentTrack
      ? `${st.activeStation.freq} ${t(st.activeStation.name)}  |  ${st.currentTrack.artist}`
      : t(st.activeStation.tagline);
    drawText(ctx, fitText(ctx, curMeta, 340, 12, false, true), dialX + 36, deckY + 42, {
      size: 12,
      color: st.activeStation.color,
      rawSize: true,
    });

    // 进度条
    const progX = dialX + 36;
    const progY = deckY + 58;
    const progW = 290;
    const ratio = st.duration > 0 ? Math.max(0, Math.min(1, st.currentTime / st.duration)) : 0;
    drawRoundRect(ctx, progX, progY, progW, 5, 2.5, 'rgba(244, 239, 228, 0.14)');
    if (ratio > 0) {
      drawRoundRect(ctx, progX, progY, Math.max(6, Math.round(progW * ratio)), 5, 2.5, st.activeStation.color);
    }
    drawText(ctx, `${formatTimeSec(st.currentTime)} / ${formatTimeSec(st.duration)}`, progX + progW + 10, progY + 2, {
      size: 11.5,
      color: THEME.TX2,
      mono: true,
      rawSize: true,
    });

    // 播控按钮组
    const ctrlX = dialX + dialW - 234;
    const ctrlY = deckY + 15;
    drawButton(ctx, hits, ctrlX, ctrlY, 48, 44, '⏮', () => {
      if (!st.audioEnabled) SoundEngine.setAudioMode('all');
      SoundEngine.prevTrack(false);
      onPersist();
    }, { variant: 'ghost', fontSize: 15 });
    drawButton(ctx, hits, ctrlX + 54, ctrlY, 64, 44, st.isPlaying ? '⏸' : '▶', () => {
      SoundEngine.toggleRadioPause();
      onPersist();
    }, { variant: st.isPlaying ? 'gold' : 'lime', fontSize: 15 });
    drawButton(ctx, hits, ctrlX + 124, ctrlY, 48, 44, '⏭', () => {
      if (!st.audioEnabled) SoundEngine.setAudioMode('all');
      SoundEngine.nextTrack(false);
      onPersist();
    }, { variant: 'ghost', fontSize: 15 });
    drawButton(ctx, hits, ctrlX + 178, ctrlY, 48, 44, '⇄', () => {
      if (!st.audioEnabled) SoundEngine.setAudioMode('all');
      SoundEngine.cycleRadioStation();
      this.drawerStationView = SoundEngine.getRadioState().activeStation.id;
      onPersist();
    }, { variant: 'primary', fontSize: 15 });

    // 5. 当前电台歌单列表（最多 7 首，全部一屏展示无需滚动）
    const listY = deckY + deckH + 14;
    drawText(ctx, t('radio.playlist_hdr', { freq: viewStation.freq, name: t(viewStation.name) }), dialX, listY, {
      size: 13.5,
      bold: true,
      color: viewStation.color,
      rawSize: true,
    });
    drawText(ctx, t(viewStation.tagline), dialX + dialW, listY, {
      size: 12,
      color: THEME.TX2,
      align: 'right',
      rawSize: true,
    });

    const tracks = getTracksByStation(viewStation.id);
    const rowH = 34;
    const rowGap = 4;
    tracks.forEach((tr, idx) => {
      const ry = listY + 16 + idx * (rowH + rowGap);
      const isCurrent = st.currentTrack?.id === tr.id;
      const isBlocked = st.blockedTrackIds.has(tr.id);
      const rowBodyW = dialW - 76;
      const hovRow = hits.isHovered(dialX, ry, rowBodyW, rowH);

      drawRoundRect(
        ctx,
        dialX,
        ry,
        dialW,
        rowH,
        6,
        isCurrent ? 'rgba(22, 53, 41, 0.92)' : hovRow ? THEME.BG_CARD_HOVER : 'rgba(10, 24, 19, 0.72)',
        isCurrent ? viewStation.color : THEME.INK_LINE,
        isCurrent ? 1.8 : 1.2
      );

      if (isCurrent) {
        this.drawEqBars(ctx, dialX + 12, ry + 9, viewStation.color, st.isPlaying);
      } else {
        drawText(ctx, `${idx + 1 < 10 ? '0' : ''}${idx + 1}`, dialX + 18, ry + rowH / 2, {
          size: 12,
          bold: true,
          color: isBlocked ? THEME.TX3 : THEME.TX2,
          align: 'center',
          mono: true,
          rawSize: true,
        });
      }

      drawText(ctx, fitText(ctx, tr.title, 260, 13, isCurrent, true), dialX + 38, ry + rowH / 2, {
        size: 13,
        bold: isCurrent,
        color: isBlocked ? THEME.TX3 : isCurrent ? THEME.LIME : THEME.TX1,
        rawSize: true,
      });
      drawText(ctx, fitText(ctx, t(tr.subtitle), 140, 12, false, true), dialX + 312, ry + rowH / 2, {
        size: 12,
        color: isBlocked ? THEME.TX3 : THEME.TX2,
        rawSize: true,
      });
      drawText(ctx, tr.artist, dialX + rowBodyW - 10, ry + rowH / 2, {
        size: 11.5,
        color: THEME.TX3,
        align: 'right',
        rawSize: true,
      });

      hits.addTouchTarget(dialX, ry, rowBodyW, rowH, () => {
        if (!st.audioEnabled) SoundEngine.setAudioMode('all');
        SoundEngine.playTrackById(tr.id, false);
        onPersist();
      }, 36);

      drawButton(
        ctx,
        hits,
        dialX + dialW - 68,
        ry + 4,
        62,
        26,
        isBlocked ? t('radio.skipped') : t('radio.skip'),
        () => {
          SoundEngine.toggleTrackBlocked(tr.id);
          onPersist();
        },
        { variant: isBlocked ? 'danger' : 'ghost', fontSize: 11.5 }
      );
    });

    // 6. 底部快捷键提示
    drawText(
      ctx,
      t('radio.shortcuts'),
      mx + mw / 2,
      my + mh - 18,
      { size: 12, color: THEME.TX2, align: 'center', rawSize: true }
    );
  }
}
