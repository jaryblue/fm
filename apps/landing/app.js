(() => {
  'use strict';

  /* ========================================================================
     1. 自动同步同源 OTA 清单版本号（本地预览或离线时保留默认版本）
     ======================================================================== */
  const OTA_MANIFEST_URL = '/fm-ota/ota-manifest.json';
  const versionPill = document.getElementById('liveVersionPill');
  const downloadVersionText = document.getElementById('downloadVersionText');

  if (window.location.protocol.startsWith('http')) {
    fetch(OTA_MANIFEST_URL, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.version) return;
        const shortVer = `v${String(data.version).split('+')[0]}`;
        if (versionPill) {
          versionPill.textContent = shortVer;
          versionPill.title = `线上最新构建：v${data.version}`;
        }
        if (downloadVersionText) {
          downloadVersionText.textContent = `v${data.version}`;
        }
      })
      .catch(() => {});
  }

  /* ========================================================================
     2. Hero 大屏单局真实试玩（@fm-league/engine + T1 球场碗 + 3 TP 四赛段 + 电子换人牌）
     ======================================================================== */
  const canvas = document.getElementById('pitchDemoCanvas');
  const scoreEl = document.getElementById('demoScore');
  const clockEl = document.getElementById('demoClock');
  const pauseBtn = document.getElementById('demoPauseBtn');
  const speedBtn = document.getElementById('demoSpeedBtn');
  const restartBtn = document.getElementById('demoRestartBtn');
  const statPossEl = document.getElementById('statPoss');
  const statShotsEl = document.getElementById('statShots');
  const statXgEl = document.getElementById('statXg');
  const possHomeBar = document.getElementById('possHomeBar');
  const possAwayBar = document.getElementById('possAwayBar');
  const hudFeedEl = document.getElementById('hudFeed');
  const eventBannerEl = document.getElementById('pitchEventBanner');
  const fulltimeOverlay = document.getElementById('fulltimeOverlay');
  const ftTitleEl = document.getElementById('ftTitle');
  const ftScoreEl = document.getElementById('ftScore');
  const ftStatsEl = document.getElementById('ftStats');
  const ftReplayBtn = document.getElementById('ftReplayBtn');
  const arenaTpText = document.getElementById('arenaTpText');
  const subBtn = document.getElementById('demoSubBtn');

  const EngineNS = window.FMLeagueEngine;
  if (canvas && canvas.getContext && EngineNS && EngineNS.MatchEngine) {
    const { MatchEngine, PITCH, FORMATIONS, TACTICAL_PRESETS, getDynamicAnchor } = EngineNS;
    const ctx = canvas.getContext('2d');

    // 1280x720 逻辑画布 + HiDPI Retina 锐化
    const LOGICAL_W = 1280;
    const LOGICAL_H = 720;
    const dpr = Math.min(2.25, window.devicePixelRatio || 1);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);

    // 1:1 复用 MatchDayScreen.ts + StadiumBowlRenderer.ts 的 T1 实测坐标与校准参数
    const PITCH_RECT = { x: 266, y: 132, w: 748, h: 440 };
    const BOWL_CAL = { nx: 0.2895, ny: 0.2285, nw: 0.4203, nh: 0.5944 };

    const bowlImg = new Image();
    let bowlReady = false;
    bowlImg.onload = () => { bowlReady = true; };
    bowlImg.src = './assets/stadium_bowl_t1.webp';

    const makeAttrs = (base, overrides = {}) => ({
      passing: base,
      shooting: base - 2,
      dribbling: base,
      pace: base + 1,
      strength: base - 1,
      defending: base - 4,
      positioning: base,
      composure: base,
      stamina: base + 2,
      goalkeeping: 35,
      ...overrides,
    });

    const HOME_ROSTER = [
      { id: 'h_gk', name: '陆沉', role: 'GK', shirtNumber: 1, attributes: makeAttrs(68, { goalkeeping: 85, positioning: 84, passing: 77 }), traits: ['门线神扑'] },
      { id: 'h_lb', name: '梁骏', role: 'LB', shirtNumber: 3, attributes: makeAttrs(81, { pace: 86, defending: 81, passing: 80 }) },
      { id: 'h_cb1', name: '周铁', role: 'CB', shirtNumber: 4, attributes: makeAttrs(82, { defending: 86, strength: 86, pace: 76 }), traits: ['精准铲断'] },
      { id: 'h_cb2', name: '严峻', role: 'CB', shirtNumber: 5, attributes: makeAttrs(81, { defending: 85, strength: 85, passing: 79 }) },
      { id: 'h_rb', name: '许飞', role: 'RB', shirtNumber: 2, attributes: makeAttrs(81, { pace: 87, defending: 80, passing: 82 }) },
      { id: 'h_cm1', name: '郑稳', role: 'CM', shirtNumber: 6, attributes: makeAttrs(83, { passing: 86, defending: 83, stamina: 87 }), traits: ['节拍器'] },
      { id: 'h_cm2', name: '秦律', role: 'CM', shirtNumber: 8, attributes: makeAttrs(84, { passing: 87, dribbling: 85, composure: 86 }), traits: ['节拍器'] },
      { id: 'h_cam', name: '梅利纳', role: 'CAM', shirtNumber: 10, isCaptain: true, attributes: makeAttrs(87, { passing: 90, shooting: 89, dribbling: 90, composure: 93 }), traits: ['远射重炮', '禁区狐狸'], goldTraits: ['远射重炮'] },
      { id: 'h_lw', name: '林翼', role: 'LW', shirtNumber: 7, attributes: makeAttrs(83, { pace: 90, dribbling: 87, shooting: 82 }) },
      { id: 'h_st', name: '陈小宇', role: 'ST', shirtNumber: 19, attributes: makeAttrs(86, { shooting: 90, pace: 89, positioning: 88, composure: 87 }), traits: ['禁区狐狸'], goldTraits: ['禁区狐狸'] },
      { id: 'h_rw', name: '苏锐', role: 'RW', shirtNumber: 11, attributes: makeAttrs(83, { pace: 89, dribbling: 86, passing: 83 }) },
    ];

    const HOME_SUBS = [
      { id: 'h_sub_22', name: '雷闪', role: 'RW', shirtNumber: 22, fitness: 100, attributes: makeAttrs(85, { pace: 94, dribbling: 88, shooting: 85 }), traits: ['超级替补'] },
      { id: 'h_sub_14', name: '方岳', role: 'CM', shirtNumber: 14, fitness: 100, attributes: makeAttrs(84, { passing: 88, defending: 84, stamina: 92 }), traits: ['超级替补'] },
    ];

    const AWAY_ROSTER = [
      { id: 'a_gk', name: '格雷', role: 'GK', shirtNumber: 1, attributes: makeAttrs(66, { goalkeeping: 83, positioning: 82 }), traits: ['门线神扑'] },
      { id: 'a_lwb', name: '巴克', role: 'LWB', shirtNumber: 3, attributes: makeAttrs(79, { pace: 83, defending: 80 }) },
      { id: 'a_cb1', name: '斯通', role: 'CB', shirtNumber: 4, attributes: makeAttrs(80, { defending: 84, strength: 85 }) },
      { id: 'a_cb2', name: '铁塔', role: 'CB', shirtNumber: 5, isCaptain: true, attributes: makeAttrs(82, { defending: 87, strength: 89, positioning: 85 }), traits: ['精准铲断'] },
      { id: 'a_cb3', name: '卡尔', role: 'CB', shirtNumber: 6, attributes: makeAttrs(79, { defending: 83, strength: 84 }) },
      { id: 'a_rwb', name: '沃克', role: 'RWB', shirtNumber: 2, attributes: makeAttrs(80, { pace: 86, defending: 81 }) },
      { id: 'a_lm', name: '佩雷', role: 'LM', shirtNumber: 11, attributes: makeAttrs(80, { pace: 85, dribbling: 82 }) },
      { id: 'a_cm1', name: '罗德里', role: 'CM', shirtNumber: 8, attributes: makeAttrs(82, { passing: 85, defending: 84, composure: 85 }) },
      { id: 'a_cm2', name: '坎特', role: 'CM', shirtNumber: 16, attributes: makeAttrs(81, { defending: 86, stamina: 92, pace: 82 }) },
      { id: 'a_rm', name: '萨卡', role: 'RM', shirtNumber: 7, attributes: makeAttrs(81, { pace: 85, dribbling: 84, shooting: 80 }) },
      { id: 'a_st', name: '哈兰', role: 'ST', shirtNumber: 9, attributes: makeAttrs(84, { shooting: 88, strength: 89, pace: 86, positioning: 86 }) },
    ];

    const DEMO_CARDS = {
      tt_steady: {
        cost: 1,
        zone: 'MID',
        tendency: 'ATK',
        effect: {
          id: 'demo_tt_steady',
          name: '手术刀中路渗透',
          durationMinutes: 12,
          targetLine: 'MID',
          passingDelta: 8,
          composureDelta: 6,
          tacticalMod: { shortPassBias: 0.12, throughPassBias: 0.10 },
        },
        banner: '⚡ 拍板《手术刀中路渗透》(1⚡) · 中场直塞与短传渗透大幅强化',
      },
      gp_gamble: {
        cost: 2,
        zone: 'ATT',
        tendency: 'ATK',
        effect: {
          id: 'demo_gp_gamble',
          name: '重金属中场海啸',
          durationMinutes: 12,
          targetLine: 'ALL',
          paceDelta: 10,
          shootingDelta: 8,
          tacticalMod: { lineShift: 6, pressDistBonus: 6, tempoMul: 1.24, staminaDrainMul: 1.30, foulRateMul: 1.45 },
        },
        banner: '🔥 拍板《重金属中场海啸》(2⚡) · 全线压上围抢（代价：体能消耗 ×1.30）',
      },
      fu_ace: {
        cost: 3,
        zone: 'DEF',
        tendency: 'DEF',
        effect: {
          id: 'demo_fu_ace',
          name: '五盾无忧中场绞肉机',
          durationMinutes: 15,
          targetLine: 'ALL',
          defendingDelta: 12,
          passingDelta: 8,
          tacticalMod: { interceptProbBonus: 0.12, oppShotXgPenalty: 0.16, blockBonus: 0.12 },
        },
        banner: '★ 双书王牌《五盾无忧中场绞肉机》(3⚡) · 锁死中圈与防线身后！',
      },
    };

    let currentForm = '4-3-3';
    let currentStyle = 'gegenpress';
    let isPaused = false;
    let speed = 2;
    const SPEEDS = [1, 2, 4];

    let engine = null;
    const renderPlayers = new Map();
    const renderFacing = new Map();
    let renderBall = { x: PITCH.HALF_X, y: PITCH.HALF_Y, z: 0 };
    let ballTrail = [];
    let ripples = [];
    let ghostTargets = new Map();
    let ghostTimer = 0;
    let zoneCurtain = null;
    let subBoard = null;
    let goalWaveTimer = 0;
    let goalWaveColor = '#E7C266';
    let eventBannerTimer = 0;
    let lastEventCount = 0;
    let tickAcc = 0;
    let elapsedSec = 0;
    let fulltimeShown = false;

    // 真实四赛段 3 TP 机制
    let curSeg = 's1';
    let segTp = 3;
    let segPlayed = 0;
    const segUsedCards = new Set();
    let subUsedInDemo = 0;

    const flashSeeds = Array.from({ length: 24 }, (_, i) => ({
      rx: ((i * 73) % 97) / 97,
      ry: ((i * 41) % 89) / 89,
      phase: (i * 1.37) % (Math.PI * 2),
    }));

    function showBanner(text, duration = 2.6) {
      if (!eventBannerEl) return;
      eventBannerEl.textContent = text;
      eventBannerEl.hidden = false;
      eventBannerTimer = duration;
    }

    function syncHandUi() {
      document.querySelectorAll('#segPills .seg-pill').forEach((el) => {
        el.classList.toggle('active', el.dataset.seg === curSeg);
      });
      if (arenaTpText) {
        arenaTpText.textContent = `指挥费 ${segTp}⚡ · 本段 ${segPlayed}/2`;
      }
      document.querySelectorAll('#arenaHandCards .play-card').forEach((btn) => {
        const key = btn.dataset.card;
        const cfg = DEMO_CARDS[key];
        const used = segUsedCards.has(key);
        const disabled = used || segPlayed >= 2 || segTp < cfg.cost || fulltimeShown;
        btn.disabled = disabled;
      });
      if (subBtn) {
        const left = HOME_SUBS.length - subUsedInDemo;
        subBtn.disabled = left <= 0 || fulltimeShown;
        const nextSub = HOME_SUBS[subUsedInDemo];
        const strong = subBtn.querySelector('strong');
        const hint = subBtn.querySelector('.sub-hint');
        if (strong) strong.textContent = nextSub ? `换上 #${nextSub.shirtNumber} ${nextSub.name}` : '换人名额已用完';
        if (hint) hint.textContent = nextSub ? `自动换下体能最低球员 (余 ${left})` : '替补奇兵已全部登场';
      }
    }

    function advanceSegment(nextSeg) {
      if (curSeg === nextSeg) return;
      curSeg = nextSeg;
      const carry = Math.min(2, segTp);
      segTp = carry + 3;
      segPlayed = 0;
      segUsedCards.clear();
      syncHandUi();
      showBanner(`⚡ 进入新赛段 · 指挥费补充至 ${segTp}⚡${carry > 0 ? `（含结转 +${carry}⚡）` : ''}`, 2.2);
    }

    function createFreshMatch() {
      engine = new MatchEngine(
        {
          name: '曙光竞技',
          formation: currentForm,
          style: currentStyle,
          players: HOME_ROSTER.map((p) => ({ ...p, attributes: { ...p.attributes } })),
          subs: HOME_SUBS.map((p) => ({ ...p, attributes: { ...p.attributes } })),
          weather: 'sunny',
        },
        {
          name: '铁幕联',
          formation: '5-4-1',
          style: 'park_bus',
          players: AWAY_ROSTER.map((p) => ({ ...p, attributes: { ...p.attributes } })),
          weather: 'sunny',
        }
      );
      const st = engine.getState();
      renderPlayers.clear();
      renderFacing.clear();
      for (const p of st.players) {
        renderPlayers.set(p.id, { x: p.pos.x, y: p.pos.y });
      }
      renderBall = { x: st.ball.pos.x, y: st.ball.pos.y, z: st.ball.pos.z };
      ballTrail = [];
      ripples = [];
      ghostTargets.clear();
      ghostTimer = 0;
      zoneCurtain = null;
      subBoard = null;
      goalWaveTimer = 0;
      eventBannerTimer = 0;
      lastEventCount = st.events.length;
      isPaused = false;
      fulltimeShown = false;
      curSeg = 's1';
      segTp = 3;
      segPlayed = 0;
      segUsedCards.clear();
      subUsedInDemo = 0;
      if (pauseBtn) pauseBtn.textContent = '⏸ 暂停';
      if (eventBannerEl) eventBannerEl.hidden = true;
      if (fulltimeOverlay) fulltimeOverlay.hidden = true;
      if (hudFeedEl) {
        hudFeedEl.innerHTML = '<div class="feed-line">开场哨响！双方 22 人展开 10Hz 实时对决…</div>';
      }
      syncHandUi();
    }

    createFreshMatch();

    const toScreen = (px, py) => ({
      x: PITCH_RECT.x + (px / PITCH.LENGTH) * PITCH_RECT.w,
      y: PITCH_RECT.y + (py / PITCH.WIDTH) * PITCH_RECT.h,
    });

    function triggerTacticsGhost() {
      const st = engine.getState();
      const slots = FORMATIONS[st.homeFormation];
      const holder = st.ball.holderId ? st.players.find((p) => p.id === st.ball.holderId) : null;
      const hasPoss = holder ? holder.team === 'home' : st.ball.lastTouchTeam === 'home';
      ghostTargets.clear();
      for (const p of st.players) {
        if (p.team !== 'home' || p.redCard) continue;
        const slot = slots[p.slotIndex] || slots[0];
        ghostTargets.set(p.id, getDynamicAnchor(slot, st.ball.pos, st.homeAttackDir, hasPoss, st.homeStyle, st.homeFormation));
      }
      ghostTimer = 1.6;
    }

    // 阵型切换
    document.querySelectorAll('#demoFormBtns .mini-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentForm = btn.dataset.form || '4-3-3';
        document.querySelectorAll('#demoFormBtns .mini-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (!engine) return;
        engine.setTactics('home', currentForm, currentStyle);
        triggerTacticsGhost();
        showBanner(`阵型切换 · ${currentForm}（场上 11 人目标站位实时更新）`, 2.0);
      });
    });

    // 战术风格切换
    document.querySelectorAll('#demoStyleBtns .mini-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentStyle = btn.dataset.style || 'gegenpress';
        document.querySelectorAll('#demoStyleBtns .mini-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (!engine) return;
        engine.setTactics('home', currentForm, currentStyle);
        triggerTacticsGhost();
        const pr = TACTICAL_PRESETS[currentStyle];
        const lh = pr.lineHeight >= 0 ? `+${pr.lineHeight}m` : `${pr.lineHeight}m`;
        showBanner(`战术切换 · ${pr.name}（防线 ${lh} · 逼抢 ${Math.round(pr.pressIntensity * 100)}%）`, 2.2);
      });
    });

    // 3 TP 临场拍板手牌
    document.querySelectorAll('#arenaHandCards .play-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.card;
        const cfg = DEMO_CARDS[key];
        if (!engine || !cfg || segUsedCards.has(key) || segPlayed >= 2 || segTp < cfg.cost) return;
        const res = engine.applyCommandCard('home', { ...cfg.effect, id: `${cfg.effect.id}_${Date.now()}` });
        if (res && res.ok) {
          segTp -= cfg.cost;
          segPlayed += 1;
          segUsedCards.add(key);
          syncHandUi();
          zoneCurtain = { zone: cfg.zone, tendency: cfg.tendency, timer: 2.0, maxTimer: 2.0 };
          const st = engine.getState();
          ripples.push({ x: st.ball.pos.x, y: st.ball.pos.y, color: '#C8F230', timer: 0.9, maxTimer: 0.9, maxR: 46 });
          showBanner(cfg.banner, 2.8);
        }
      });
    });

    // 边线换人 + 第四官员发光电子换人牌
    subBtn?.addEventListener('click', () => {
      if (!engine || subUsedInDemo >= HOME_SUBS.length) return;
      const st = engine.getState();
      const tired = st.players
        .filter((p) => p.team === 'home' && !p.redCard && p.role !== 'GK')
        .sort((a, b) => a.fitness - b.fitness)[0];
      const nextSub = HOME_SUBS[subUsedInDemo];
      if (!tired || !nextSub) return;
      const res = engine.substitute('home', tired.id, nextSub.id);
      if (res && res.ok) {
        subUsedInDemo += 1;
        subBoard = {
          outNum: `#${tired.shirtNumber}`,
          outName: tired.name,
          inNum: `#${nextSub.shirtNumber}`,
          inName: nextSub.name,
          timer: 2.6,
          maxTimer: 2.6,
        };
        syncHandUi();
        showBanner(`🔄 边线换人 · #${tired.shirtNumber} ${tired.name} ↓  换上  #${nextSub.shirtNumber} ${nextSub.name} ↑`, 2.6);
      }
    });

    pauseBtn?.addEventListener('click', () => {
      isPaused = !isPaused;
      pauseBtn.textContent = isPaused ? '▶ 继续' : '⏸ 暂停';
    });

    speedBtn?.addEventListener('click', () => {
      const idx = (SPEEDS.indexOf(speed) + 1) % SPEEDS.length;
      speed = SPEEDS[idx];
      speedBtn.textContent = `${speed}x`;
    });

    restartBtn?.addEventListener('click', createFreshMatch);
    ftReplayBtn?.addEventListener('click', createFreshMatch);

    function syncDomStats(st) {
      const phaseTxt =
        st.phase === 'first_half' ? '上' :
        st.phase === 'half_time' ? '中场' :
        st.phase === 'second_half' ? '下' : '终场';
      if (scoreEl) scoreEl.textContent = `${st.homeScore} : ${st.awayScore}`;
      if (clockEl) {
        clockEl.textContent = (st.phase === 'half_time' || st.phase === 'full_time')
          ? phaseTxt
          : `${phaseTxt} ${st.minute}'`;
      }
      const h = st.stats.home;
      const a = st.stats.away;
      const totPoss = h.possessionTicks + a.possessionTicks || 1;
      const hp = Math.round((h.possessionTicks / totPoss) * 100);
      if (statPossEl) statPossEl.textContent = `${hp}:${100 - hp}`;
      if (statShotsEl) statShotsEl.textContent = `${h.shots}:${a.shots}`;
      if (statXgEl) statXgEl.textContent = `${h.xG.toFixed(1)}:${a.xG.toFixed(1)}`;
      if (possHomeBar) possHomeBar.style.width = `${hp}%`;
      if (possAwayBar) possAwayBar.style.width = `${100 - hp}%`;
    }

    function updateHudFeed(st) {
      if (!hudFeedEl) return;
      const items = st.events.filter((e) => e.type !== 'pass').slice(-2).reverse();
      if (items.length === 0) return;
      hudFeedEl.innerHTML = items
        .map((ev, idx) => {
          const cls = ev.type === 'goal' ? 'feed-line is-goal' : idx === 1 ? 'feed-line is-muted' : 'feed-line';
          return `<div class="${cls}">${ev.minute}' ${ev.text}</div>`;
        })
        .join('');
    }

    function drawBowlBackground() {
      ctx.fillStyle = '#0B1410';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      if (bowlReady) {
        const destW = PITCH_RECT.w / BOWL_CAL.nw;
        const destH = PITCH_RECT.h / BOWL_CAL.nh;
        const destX = PITCH_RECT.x - BOWL_CAL.nx * destW;
        const destY = PITCH_RECT.y - BOWL_CAL.ny * destH;
        ctx.drawImage(bowlImg, destX, destY, destW, destH);
      } else {
        const cols = 10;
        const sw = PITCH_RECT.w / cols;
        for (let i = 0; i < cols; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#112920' : '#163529';
          ctx.fillRect(PITCH_RECT.x + i * sw, PITCH_RECT.y, sw + 0.5, PITCH_RECT.h);
        }
        ctx.strokeStyle = 'rgba(244, 239, 228, 0.72)';
        ctx.lineWidth = 2;
        ctx.strokeRect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
      }

      // 左右球门立体球网
      const goalH = (7.32 / PITCH.WIDTH) * PITCH_RECT.h;
      const goalTop = PITCH_RECT.y + (PITCH_RECT.h - goalH) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.fillRect(PITCH_RECT.x - 6, goalTop, 6, goalH);
      ctx.fillRect(PITCH_RECT.x + PITCH_RECT.w, goalTop, 6, goalH);
      ctx.strokeRect(PITCH_RECT.x - 6, goalTop, 6, goalH);
      ctx.strokeRect(PITCH_RECT.x + PITCH_RECT.w, goalTop, 6, goalH);
      ctx.restore();
    }

    function renderMatch(st) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = true;

      drawBowlBackground();

      // 1. 拍板三区战术光幕
      if (zoneCurtain) {
        const p = Math.max(0, Math.min(1, zoneCurtain.timer / zoneCurtain.maxTimer));
        const thirdW = PITCH_RECT.w / 3;
        const uDir = st.homeAttackDir;
        let zx = PITCH_RECT.x + thirdW;
        if (zoneCurtain.zone === 'ATT') zx = uDir === 1 ? PITCH_RECT.x + thirdW * 2 : PITCH_RECT.x;
        else if (zoneCurtain.zone === 'DEF') zx = uDir === 1 ? PITCH_RECT.x : PITCH_RECT.x + thirdW * 2;
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 1.25);
        ctx.fillStyle = zoneCurtain.tendency === 'ATK' ? 'rgba(244, 63, 94, 0.22)' : 'rgba(34, 197, 94, 0.22)';
        ctx.fillRect(zx, PITCH_RECT.y, thirdW, PITCH_RECT.h);
        ctx.strokeStyle = zoneCurtain.tendency === 'ATK' ? '#F43F5E' : '#22C55E';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(zx + 2, PITCH_RECT.y + 2, thirdW - 4, PITCH_RECT.h - 4);
        ctx.restore();
      }

      // 2. 变阵幽灵目标站位环
      if (ghostTimer > 0) {
        const alpha = Math.min(1, ghostTimer / 0.8) * 0.65;
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        for (const p of st.players) {
          if (p.team !== 'home' || p.redCard) continue;
          const target = ghostTargets.get(p.id);
          if (!target) continue;
          const rp = renderPlayers.get(p.id) || p.pos;
          const sp = toScreen(rp.x, rp.y);
          const tp = toScreen(target.x, target.y);
          if (Math.hypot(tp.x - sp.x, tp.y - sp.y) > 8) {
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.lineTo(tp.x, tp.y);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. 球场事件波纹
      for (const rp of ripples) {
        const sp = toScreen(rp.x, rp.y);
        const prog = 1 - rp.timer / rp.maxTimer;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - prog);
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 4 + prog * rp.maxR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 4. 足球金色残影
      if (ballTrail.length > 1) {
        for (let ti = 0; ti < ballTrail.length; ti++) {
          const tp = toScreen(ballTrail[ti].x, ballTrail[ti].y);
          const alpha = ((ti + 1) / ballTrail.length) * 0.4;
          ctx.fillStyle = `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, 2 + (ti / ballTrail.length) * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. 22 名磁性战术棋子（1:1 复刻 MatchDayScreen.ts）
      const activeHomeBuff = (st.activeBuffs || []).some((b) => b.team === 'home');
      const sortedPlayers = [...st.players]
        .filter((p) => !p.redCard)
        .sort((a, b) => (a.hasBall ? 1 : 0) - (b.hasBall ? 1 : 0) || a.pos.y - b.pos.y);

      for (const p of sortedPlayers) {
        const rp = renderPlayers.get(p.id) || p.pos;
        const sp = toScreen(rp.x, rp.y);
        const dotR = p.role === 'GK' ? 14.5 : 13.5;
        const kitColor =
          p.role === 'GK'
            ? (p.team === 'home' ? '#FACC15' : '#14B8A6')
            : (p.team === 'home' ? '#E03A2E' : '#2B6BE6');
        const trimColor = p.role === 'GK' ? '#141916' : '#F4EFE4';
        const numColor = p.role === 'GK' && p.team === 'home' ? '#141916' : '#F4EFE4';

        if (p.team === 'home' && activeHomeBuff) {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.68)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, dotR + 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (p.hasBall) {
          const pulseR = dotR + 3 + Math.sin(elapsedSec * 7) * 1.4;
          const halo = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 22);
          halo.addColorStop(0, 'rgba(250, 204, 21, 0.36)');
          halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 22, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#E7C266';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, pulseR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 硬偏移阴影
        ctx.fillStyle = '#07100C';
        ctx.beginPath();
        ctx.arc(sp.x + 3, sp.y + 3, dotR, 0, Math.PI * 2);
        ctx.fill();

        // 棋子主体 + 内队色圈 + 粗墨线
        ctx.fillStyle = kitColor;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, dotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = trimColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, dotR - 2.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#111412';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, dotR, 0, Math.PI * 2);
        ctx.stroke();

        // 朝向三角 + 冲刺尾迹
        const speedMag = Math.hypot(p.vel.x, p.vel.y);
        const targetAng = speedMag > 0.85
          ? Math.atan2(p.vel.y, p.vel.x)
          : Math.atan2(st.ball.pos.y - p.pos.y, st.ball.pos.x - p.pos.x);
        const prevAng = renderFacing.get(p.id);
        let ang = targetAng;
        if (prevAng !== undefined) {
          const diff = Math.atan2(Math.sin(targetAng - prevAng), Math.cos(targetAng - prevAng));
          ang = prevAng + diff * 0.22;
        }
        renderFacing.set(p.id, ang);

        if (speedMag > 4.2) {
          ctx.save();
          ctx.strokeStyle = trimColor;
          ctx.globalAlpha = Math.min(0.45, (speedMag - 4.2) * 0.12);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sp.x - Math.cos(ang) * (dotR + 2), sp.y - Math.sin(ang) * (dotR + 2));
          ctx.lineTo(sp.x - Math.cos(ang) * (dotR + 10), sp.y - Math.sin(ang) * (dotR + 10));
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = trimColor;
        ctx.beginPath();
        ctx.moveTo(sp.x + Math.cos(ang) * (dotR + 4), sp.y + Math.sin(ang) * (dotR + 4));
        ctx.lineTo(sp.x + Math.cos(ang + 0.35) * (dotR - 0.5), sp.y + Math.sin(ang + 0.35) * (dotR - 0.5));
        ctx.lineTo(sp.x + Math.cos(ang - 0.35) * (dotR - 0.5), sp.y + Math.sin(ang - 0.35) * (dotR - 0.5));
        ctx.closePath();
        ctx.fill();

        // 背号
        ctx.fillStyle = numColor;
        ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(p.shirtNumber), sp.x, sp.y + 0.5);

        // 队长标
        if (p.isCaptain) {
          ctx.fillStyle = '#D8A842';
          ctx.fillRect(sp.x + 8, sp.y + 3, 13, 13);
          ctx.strokeStyle = '#111412';
          ctx.lineWidth = 1;
          ctx.strokeRect(sp.x + 8, sp.y + 3, 13, 13);
          ctx.fillStyle = '#141916';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText('C', sp.x + 14.5, sp.y + 10);
        }

        // 体能条
        const fitRatio = Math.max(0, Math.min(1, p.fitness / 100));
        const fitColor = fitRatio > 0.65 ? '#C8F230' : fitRatio > 0.42 ? '#D8A842' : '#E03A2E';
        ctx.fillStyle = '#07100C';
        ctx.fillRect(sp.x - 13, sp.y - 20, 26, 4);
        ctx.fillStyle = fitColor;
        ctx.fillRect(sp.x - 13, sp.y - 20, 26 * fitRatio, 4);

        // 持球人姓名/位置标签
        if (p.hasBall) {
          const tag = `${p.name} · ${p.role}`;
          ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
          const tw = Math.ceil(ctx.measureText(tag).width) + 12;
          ctx.fillStyle = 'rgba(10, 26, 20, 0.94)';
          ctx.fillRect(sp.x - tw / 2, sp.y + 17, tw, 18);
          ctx.strokeStyle = '#C8F230';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(sp.x - tw / 2, sp.y + 17, tw, 18);
          ctx.fillStyle = '#C8F230';
          ctx.fillText(tag, sp.x, sp.y + 26.5);
        }
      }

      // 6. 足球与 Z 阴影
      const sb = toScreen(renderBall.x, renderBall.y);
      const zLift = Math.max(0, Math.min(18, renderBall.z * 3.5));
      const ballR = Math.max(2.5, 5 + zLift * 0.12);
      const shadowAlpha = Math.max(0.18, 0.48 - zLift * 0.015);
      ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(sb.x, sb.y + 2, 5.5 + zLift * 0.12, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(sb.x, sb.y - zLift, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(sb.x - ballR * 0.3, sb.y - zLift - ballR * 0.3, Math.max(1.1, ballR * 0.28), 0, Math.PI * 2);
      ctx.fill();

      // 7. 进球看台光浪 + 相机闪光灯群
      if (goalWaveTimer > 0) {
        const alpha = Math.min(1, goalWaveTimer / 0.6);
        ctx.save();
        ctx.globalAlpha = alpha * 0.36;
        ctx.strokeStyle = goalWaveColor;
        ctx.lineWidth = 8;
        ctx.strokeRect(PITCH_RECT.x - 10, PITCH_RECT.y - 10, PITCH_RECT.w + 20, PITCH_RECT.h + 20);
        for (const s of flashSeeds) {
          if (Math.sin(elapsedSec * 16 + s.phase) < 0.45) continue;
          const fx = s.rx * LOGICAL_W;
          const fy = s.ry * LOGICAL_H;
          if (fx > PITCH_RECT.x - 4 && fx < PITCH_RECT.x + PITCH_RECT.w + 4 && fy > PITCH_RECT.y - 4 && fy < PITCH_RECT.y + PITCH_RECT.h + 4) continue;
          ctx.globalAlpha = alpha * 0.9;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(fx - 2.5, fy - 2.5, 5, 5);
        }
        ctx.restore();
      }

      // 8. 第四官员发光电子换人牌（1:1 复刻 StadiumBowlRenderer.ts）
      if (subBoard) {
        const sbData = subBoard;
        const bw = 324;
        const bh = 44;
        const bx = Math.round(PITCH_RECT.x + (PITCH_RECT.w - bw) / 2);
        const by = Math.round(PITCH_RECT.y + PITCH_RECT.h - bh + 12);
        const alpha = Math.min(1, sbData.timer / 0.35, (sbData.maxTimer - sbData.timer) / 0.25);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = '#090D16';
        ctx.strokeStyle = '#E7C266';
        ctx.lineWidth = 2;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
        ctx.font = 'bold 14px "DIN Alternate", sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FF4D4F';
        ctx.textAlign = 'left';
        ctx.fillText(`↓ ${sbData.outNum} ${sbData.outName}`, bx + 16, by + 22);
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'center';
        ctx.fillText('|', bx + bw / 2, by + 22);
        ctx.fillStyle = '#4ADE80';
        ctx.textAlign = 'right';
        ctx.fillText(`↑ ${sbData.inNum} ${sbData.inName}`, bx + bw - 16, by + 22);
        ctx.restore();
      }

      ctx.restore();
    }

    let lastTs = performance.now();
    function frame(now) {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsedSec += dtSec;

      if (ghostTimer > 0) ghostTimer = Math.max(0, ghostTimer - dtSec);
      if (goalWaveTimer > 0) goalWaveTimer = Math.max(0, goalWaveTimer - dtSec);
      if (eventBannerTimer > 0) {
        eventBannerTimer = Math.max(0, eventBannerTimer - dtSec);
        if (eventBannerTimer === 0 && eventBannerEl) eventBannerEl.hidden = true;
      }
      if (zoneCurtain) {
        zoneCurtain.timer -= dtSec;
        if (zoneCurtain.timer <= 0) zoneCurtain = null;
      }
      if (subBoard) {
        subBoard.timer -= dtSec;
        if (subBoard.timer <= 0) subBoard = null;
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].timer -= dtSec;
        if (ripples[i].timer <= 0) ripples.splice(i, 1);
      }

      const st = engine.getState();
      if (!isPaused && st.phase !== 'full_time') {
        tickAcc += dtSec * 10 * speed;
        let steps = 0;
        while (tickAcc >= 1 && steps < 10) {
          engine.step();
          tickAcc -= 1;
          steps++;
        }
      }

      const curSt = engine.getState();

      // 四赛段自动流转与 TP 补充
      if (curSt.minute >= 71) advanceSegment('s4');
      else if (curSt.phase === 'second_half' && curSt.minute >= 45) advanceSegment('s3');
      else if (curSt.minute >= 21) advanceSegment('s2');

      // 捕获真实事件
      if (curSt.events.length > lastEventCount) {
        for (let i = lastEventCount; i < curSt.events.length; i++) {
          const ev = curSt.events[i];
          if (ev.type === 'goal') {
            goalWaveTimer = 1.6;
            goalWaveColor = ev.team === 'home' ? '#E7C266' : '#60A5FA';
            ripples.push({ x: ev.pos.x, y: ev.pos.y, color: '#C8F230', timer: 0.9, maxTimer: 0.9, maxR: 42 });
            showBanner(`GOAL!! ${ev.playerName} (${ev.minute}') · ${curSt.homeScore} : ${curSt.awayScore}`, 3.2);
          } else if (ev.type === 'shot') {
            ripples.push({ x: ev.pos.x, y: ev.pos.y, color: '#FDE047', timer: 0.45, maxTimer: 0.45, maxR: 18 });
          } else if (ev.type === 'save') {
            ripples.push({ x: ev.pos.x, y: ev.pos.y, color: '#38BDF8', timer: 0.55, maxTimer: 0.55, maxR: 24 });
          }
        }
        updateHudFeed(curSt);
        lastEventCount = curSt.events.length;
      }

      // 终场结算弹层
      if (curSt.phase === 'full_time' && !fulltimeShown) {
        fulltimeShown = true;
        syncHandUi();
        if (fulltimeOverlay) {
          const h = curSt.stats.home;
          const a = curSt.stats.away;
          const tot = h.possessionTicks + a.possessionTicks || 1;
          const hp = Math.round((h.possessionTicks / tot) * 100);
          if (ftTitleEl) {
            ftTitleEl.textContent =
              curSt.homeScore > curSt.awayScore ? '终场哨响 · 胜利收入囊中！' :
              curSt.homeScore === curSt.awayScore ? '终场哨响 · 握手言和' : '终场哨响 · 虽败犹荣，换套战术再来！';
          }
          if (ftScoreEl) ftScoreEl.textContent = `${curSt.homeScore} : ${curSt.awayScore}`;
          if (ftStatsEl) {
            ftStatsEl.textContent = `控球 ${hp}% : ${100 - hp}%  ·  射门(正) ${h.shots}(${h.shotsOnTarget}) : ${a.shots}(${a.shotsOnTarget})  ·  xG ${h.xG.toFixed(2)} : ${a.xG.toFixed(2)}`;
          }
          fulltimeOverlay.hidden = false;
        }
      }

      // 60fps 插值
      for (const p of curSt.players) {
        const cur = renderPlayers.get(p.id) || { x: p.pos.x, y: p.pos.y };
        cur.x += (p.pos.x - cur.x) * 0.30;
        cur.y += (p.pos.y - cur.y) * 0.30;
        renderPlayers.set(p.id, cur);
      }
      renderBall.x += (curSt.ball.pos.x - renderBall.x) * 0.45;
      renderBall.y += (curSt.ball.pos.y - renderBall.y) * 0.45;
      renderBall.z += (curSt.ball.pos.z - renderBall.z) * 0.45;

      if (curSt.ball.mode === 'shot' || curSt.ball.mode === 'pass') {
        ballTrail.push({ x: renderBall.x, y: renderBall.y });
        if (ballTrail.length > 8) ballTrail.shift();
      } else if (ballTrail.length > 0) {
        ballTrail.shift();
      }

      syncDomStats(curSt);
      renderMatch(curSt);
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  /* ========================================================================
     3. 战术书房 · 双书合参切换 + 跨流派删除线对冲演示
     ======================================================================== */
  const FUSION_MAP = {
    'gp_5': {
      combo: '高位逼抢 × 五后卫体系',
      title: '五盾无忧中场绞肉机',
      img: './assets/dir_fu_5_gp.webp',
      desc: '五后卫弧形铁闸兜底，解放中前场五人全场绞杀，打破「五后卫只能摆大巴」的刻板印象。',
    },
    'gp_4': {
      combo: '高位逼抢 × 四后卫体系',
      title: '克洛普重金属狂潮',
      img: './assets/dir_fu_4_gp.webp',
      desc: '四后卫压过中线同步造越位，前场断球 3 秒内直刺禁区，极致快节奏高压压迫。',
    },
    'gp_3': {
      combo: '高位逼抢 × 三中卫体系',
      title: '加斯佩里尼全场人盯人',
      img: './assets/dir_fu_4_gp.webp',
      desc: '三中卫大胆前顶贴身锁人，双翼卫全程套边消耗对手边路体能。',
    },
    'tt_4': {
      combo: '传控渗透 × 四后卫体系',
      title: '梦三 Tiki-Taka 窒息',
      img: './assets/dir_fu_4_tt.webp',
      desc: '用高频三角短传把对手锁死在禁区弧顶，连续传导触发控球压制与防线撕裂。',
    },
    'tt_3': {
      combo: '传控渗透 × 三中卫体系',
      title: '瓜式 3-2-4-1 倒三角',
      img: './assets/dir_fu_3_tt.webp',
      desc: '边中卫内收成双后腰，中场形成人数绝对优势，肋部渗透如手术刀般精准。',
    },
    'tt_5': {
      combo: '传控渗透 × 五后卫体系',
      title: '五卫后场戏耍反压迫',
      img: './assets/dir_fu_4_tt.webp',
      desc: '专克疯狗逼抢：五后卫加门将组成六人出球网，诱敌深入后一脚打穿身后。',
    },
    'ct_5': {
      combo: '快速反击 × 五后卫体系',
      title: '2004 希腊神话大巴偷鸡',
      img: './assets/dir_fu_5_ct.webp',
      desc: '主动让出球权筑起五卫高墙，抓对手压上失误一脚过顶直塞一剑封喉。',
    },
    'ct_4': {
      combo: '快速反击 × 四后卫体系',
      title: '银河战舰三秒闪击',
      img: './assets/dir_fu_5_ct.webp',
      desc: '断球瞬间双边锋全速启动，3 脚传递跨越 70 米直接形成单刀。',
    },
    'ct_3': {
      combo: '快速反击 × 三中卫体系',
      title: '国米三卫双锋致命刺',
      img: './assets/dir_fu_5_ct.webp',
      desc: '中卫精准长传找支点前锋回做，二锋斜插肋部直接面对门将。',
    },
    'wp_3': {
      combo: '两翼齐飞 × 三中卫体系',
      title: '孔蒂双翼卫永动引擎',
      img: './assets/dir_fu_3_wp.webp',
      desc: '双翼卫拉满场地宽度，高频下底起球配合禁区双点包抄，持续轰炸高空防线。',
    },
    'wp_4': {
      combo: '两翼齐飞 × 四后卫体系',
      title: '双边卫绝命走廊狂潮',
      img: './assets/dir_fu_3_wp.webp',
      desc: '边锋内切吸引中卫，边后卫套边形成二打一走廊优势，传中质量拉满。',
    },
    'wp_5': {
      combo: '两翼齐飞 × 五后卫体系',
      title: '五卫弹射变 3-4-3',
      img: './assets/dir_fu_3_wp.webp',
      desc: '无球五后卫稳守禁区，夺回球权瞬间双翼卫弹射前插，无缝切换 3-4-3 强攻。',
    },
  };

  let pickedStyle = 'gp';
  let pickedDef = '5';

  const fusionImg = document.getElementById('fusionImg');
  const fusionCombo = document.getElementById('fusionCombo');
  const fusionTitle = document.getElementById('fusionTitle');
  const fusionDesc = document.getElementById('fusionDesc');

  function updateFusionCard() {
    const data = FUSION_MAP[`${pickedStyle}_${pickedDef}`] || FUSION_MAP.gp_5;
    if (fusionImg) fusionImg.src = data.img;
    if (fusionCombo) fusionCombo.textContent = data.combo;
    if (fusionTitle) fusionTitle.textContent = data.title;
    if (fusionDesc) fusionDesc.textContent = data.desc;
  }

  document.querySelectorAll('#styleBooks .book-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#styleBooks .book-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      pickedStyle = btn.dataset.style || 'gp';
      updateFusionCard();
    });
  });

  document.querySelectorAll('#defBooks .book-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#defBooks .book-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      pickedDef = btn.dataset.def || '5';
      updateFusionCard();
    });
  });

  const hedgeToggle = document.getElementById('hedgeToggle');
  const hedgeToggleText = document.getElementById('hedgeToggleText');
  const hedgeRows = document.getElementById('hedgeRows');

  hedgeToggle?.addEventListener('click', () => {
    const next = hedgeToggle.getAttribute('aria-pressed') !== 'true';
    hedgeToggle.setAttribute('aria-pressed', String(next));
    hedgeRows?.classList.toggle('hedged', next);
    if (hedgeToggleText) {
      hedgeToggleText.textContent = next ? '已启用跨流派对冲（宗师印 Lv.2+）' : '未解锁跨流派被动';
    }
  });

  /* ========================================================================
     4. 复古电视演播室 PITCH TV 切台交互
     ======================================================================== */
  const CHANNELS = {
    t7: {
      bg: './assets/bg_portal_stadium_t7.webp',
      program: 'PITCH TV · CH-7 社区业余联赛',
      scale: '10 支球队 · 18 轮双循环 · 升 3 名额',
      headline: '从草皮坑洼的社区球场出发，一晚开启草根王朝',
      desc: '用有限预算在转会市场淘高潜小妖、安排魔鬼特训突破上限。每一支你在这里交手过的对手，都拥有持久化班底，未来升级或杯赛依然会狭路相逢。',
      tags: ['球探淘妖人', '魔鬼特训破上限', '老队长梅利纳传火'],
      ticker: '点击《绿茵快报》任意跨级新闻，即可一键切台直达对应演播室频道查真实数据。',
    },
    t4: {
      bg: './assets/bg_portal_stadium_t4.webp',
      program: 'PITCH TV · CH-4 乙级联赛',
      scale: '16 支球队 · 30 轮双循环 · 升 3 降 3 守恒',
      headline: '你当年高价卖出的妖人，真的在对手阵中踢满全季',
      desc: '全金字塔 106 队共用真实转会与衰老退役系统。卖出球员不会凭空消失，而是真实落户买家俱乐部，演播室射手榜会为他标出专属 [旧将] 徽章。',
      tags: ['106 队固定阵容防穿帮', '旧将真实落户买家队', 'AI 跨级挖角与青训'],
      ticker: '【旧将战报】昔日青训前锋在 T4 乙级联赛单季轰入 16 球，领跑本级金童榜！',
    },
    t1: {
      bg: './assets/bg_portal_stadium_t1.webp',
      program: 'PITCH TV · CH-1 超级联赛',
      scale: '18 支球队 · 34 轮双循环 · 顶级荣耀殿堂',
      headline: '序章托付的 #19 陈小宇，已在顶级联赛成长为双金标巨星',
      desc: '当你在低级别联赛一路打拼时，序章故人陈小宇正在 T1 曙光竞技逐季进化（CA 76 → 93）。当你最终杀入 T1，将触发宿命事件《顶峰相见》。',
      tags: ['★ 序章故人暗线', '曙光竞技宿命德比', '7 大跨赛季编年史'],
      ticker: '【T1 头条】25 岁陈小宇蝉联超级联赛月最佳，赛后采访坦言仍在关注昔日恩师的逆袭之路。',
    },
  };

  const tvBg = document.getElementById('tvBg');
  const tvScanline = document.getElementById('tvScanline');
  const tvProgram = document.getElementById('tvProgram');
  const tvScale = document.getElementById('tvScale');
  const tvHeadline = document.getElementById('tvHeadline');
  const tvDesc = document.getElementById('tvDesc');
  const tvTags = document.getElementById('tvTags');
  const tvTicker = document.getElementById('tvTicker');

  document.querySelectorAll('.ch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ch-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      const ch = CHANNELS[btn.dataset.ch] || CHANNELS.t7;
      if (tvScanline) {
        tvScanline.classList.remove('flash');
        void tvScanline.offsetWidth;
        tvScanline.classList.add('flash');
      }
      if (tvBg) tvBg.src = ch.bg;
      if (tvProgram) tvProgram.textContent = ch.program;
      if (tvScale) tvScale.textContent = ch.scale;
      if (tvHeadline) tvHeadline.textContent = ch.headline;
      if (tvDesc) tvDesc.textContent = ch.desc;
      if (tvTicker) tvTicker.textContent = ch.ticker;
      if (tvTags) {
        tvTags.innerHTML = ch.tags.map((t) => `<span>${t}</span>`).join('');
      }
    });
  });
})();
