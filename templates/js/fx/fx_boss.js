// ============================================================
// ボス戦の演出 ― 本家 effects.py の 2-1〜2-3 / 段階3 / 化学反応 / [83] W・A / [91] の移植
//   2-1/2-2. ボスへ飛ぶブロックとボスの被弾     2-3. 40Fのエネルギーを溜める
//   段階3.   突入(暗転・WARNING・目標のカード) / 撃破(白フラッシュ・爆発・BOSS CLEAR) /
//            戻る(崩れる → 光の泡 → 組み直す) / 20F・80Fのジャンプ台と踏みつけ / 40Fの特大ビーム
//   化学反応. 反応1つごとにゲームを止めて見せる(炎×氷 → 融解 など)
//   [83]     60Fの泡・下向きの流れ・切り替えの波紋 / 90Fでプレイヤーに付いた属性の粒
//   [91]     撃破後にハートが1つずつ満ちる「HP 全回復!」
// 数値はすべて本家と同じ(時間はゲームのステップ数)。
// ============================================================
(function () {
  "use strict";
  const BG = FX.BG_COLOR, mix = FX.mixColor, rng = FX.rng, easeOut = FX.easeOut, easeInOut = FX.easeInOut;
  const between = (a, b) => rng.uniform(a, b);
  const TAU = Math.PI * 2;

  // ---------------- 定数 ----------------
  const BOSS_FLY_FRAMES = 30, BOSS_FLY_STAGGER = 4, BOSS_FLY_ARC = 260, BOSS_FLY_SIZE = [36.0, 22.0], BOSS_FLY_WHITE = 0.35;
  const BOSS_FLY_TRAIL = 3, BOSS_FLY_TRAIL_STEP = 0.05, BOSS_FLY_PER_ROW = 3, BOSS_FLY_BURST = 5;
  const BOSS_HIT_FRAMES = 18, BOSS_HIT_SHAKE_PX = 10, BOSS_HIT_SCREEN_SHAKE = 4;
  const BOSS_IMPACT_COUNT = 8, BOSS_IMPACT_MAX = 80, BOSS_IMPACT_SPEED = [2.0, 7.0], BOSS_IMPACT_LIFE = [14, 24], BOSS_IMPACT_GRAVITY = 0.3;
  const CHARGE_INTERVAL = 600, CHARGE_MAX_LEVEL = 6, CHARGE_BURST_FRAMES = 50, CHARGE_PARTICLES = 40, CHARGE_PARTICLE_LIFE = 40;
  const CHARGE_RADIUS = [220.0, 420.0], CHARGE_COLORS = ["#ffffff", "#aaf4ff", "#ffe680"], CHARGE_STREAK = 18;
  const AURA_COLOR = "#88e8ff", AURA_BASE_R = 34, AURA_STEP_R = 7, AURA_PULSE_PERIOD = 30;
  const DARK_COLOR = "#14040a", DARK_EDGE_COLOR = "#aa1122";
  const INTRO_CLOSE = 18, INTRO_DARK_HOLD = 10, INTRO_CUTIN = 90, INTRO_OPEN = 24;
  const INTRO_BAND_COLOR = "#7a0010", INTRO_BAND_TEXT_COLOR = "#ff5566", INTRO_BAND_Y = [300, 780], INTRO_BAND_H = 64, INTRO_BAND_SPEED = 6;
  const INTRO_SILHOUETTE_W = 520, INTRO_SILHOUETTE_H = 300, INTRO_SLAM_AT = 40, INTRO_NAME_PX = 120;
  const INTRO_NAME_COLOR = "#ffffff", INTRO_NAME_SHADOW = "#aa0018";
  const INTRO_GOAL_AT = 82, INTRO_GOAL_EXTRA = 80, INTRO_NAME_MOVE = 10, INTRO_NAME_UP = 120, INTRO_NAME_SHRINK = 0.72;
  const INTRO_GOAL_W = 1180, INTRO_GOAL_H = 190, INTRO_GOAL_DY = 110, INTRO_GOAL_BG = "#1a0006", INTRO_GOAL_EDGE = "#ffcc33";
  const INTRO_GOAL_LABEL = "目標", INTRO_GOAL_LABEL_BG = "#ffcc33", INTRO_GOAL_LABEL_FG = "#3a1a00", INTRO_GOAL_PX = 46, INTRO_GOAL_COLOR = "#ffffff";
  const DEFEAT_FRAMES = 90, DEFEAT_FLASH_FRAMES = 5, DEFEAT_PORTRAIT_SHAKE = 18, DEFEAT_EXPLOSION = 48;
  const DEFEAT_EXPLOSION_COLORS = ["#ffffff", "#ffe066", "#ff8822", "#ff3322"], DEFEAT_SCREEN_SHAKE = 14;
  const DEFEAT_TEXT = "BOSS CLEAR", DEFEAT_TEXT_PX = 92, DEFEAT_TEXT_COLOR = "#ffe14d", DEFEAT_TEXT_SHADOW = "#5a1a00", DEFEAT_TEXT_AT = 10;
  const DEFEAT_TEXT_Y = Math.floor((GAME_TOP + GAME_BOTTOM) / 2) - 120;
  const CRUMBLE_FRAMES = 50, CRUMBLE_STAGGER = 26, CRUMBLE_GRAVITY = 0.8, CRUMBLE_MAX_PIECES = 180;
  const REBUILD_FLY_FRAMES = 26, REBUILD_ROW_STAGGER = 2.8, REBUILD_START_DROP = [80.0, 280.0], REBUILD_FLASH_FRAMES = 6;
  const POP_FRAMES = 12, BUBBLE_R = 46, BUBBLE_COLOR = "#9be8ff", BUBBLE_HIGHLIGHT = "#ffffff", BUBBLE_SPARKLES = 6;
  const PLAYER_FILL = "#90ee90";   // lightgreen
  const PAD_SPRING_COLOR = "#bbbbcc", PAD_TOP_COLORS = ["#fff34d", "#ffb020"], PAD_BASE_COLOR = "#3b3f52";
  const STOMP_COMPRESS = 10, STOMP_FLIGHT = 42, STOMP_LAND = 20, STOMP_ARC = 320, STOMP_PEAK_MIN_Y = 30, STOMP_SHAKE = 16;
  const BIGBEAM_CHARGE = 36, BIGBEAM_FIRE = 50, BIGBEAM_WIDTH = [24.0, 90.0], BIGBEAM_COLORS = ["#55ddff", "#bff4ff", "#ffffff"];
  const BIGBEAM_SHAKE = 18, BIGBEAM_CHARGE_PARTICLES = 70;
  const REACTION_STEP_FRAMES = 18, REACTION_GAP_FRAMES = 9, REACTION_GRACE_FRAMES = 30, REACTION_FREEZE_SINGLE = true;
  const REACTION_SHAKE_PX = 3, REACTION_LABEL_PX = 18, REACTION_LABEL_FONT = "Arial", REACTION_LABEL_RISE = 26, REACTION_LABEL_LIFE = 45;
  const REACTION_TEXT_COLOR = "#ffffff", REACTION_SHADOW_COLOR = "#000000", REACTION_RING_R = [10.0, 70.0], REACTION_RING_FRAMES = 20;
  const REACTION_CELL_OUTLINE = 4;
  const REACTION_LABELS = {
    "grass|grass_burnt": ["fire", "grass", "炭化"], "grass|grass_grown": ["water", "grass", "成長"], "grass|grass_rotten": ["poison", "grass", "腐敗"],
    "water|water_poisoned": ["poison", "water", "毒水"], "water|water_charged": ["thunder", "water", "帯電"], "water|ice": ["ice", "water", "凍結"],
    "ice|water": ["fire", "ice", "融解"], "ice|ice_superconductive": ["thunder", "ice", "超電導"],
    "iron|iron_heated": ["fire", "iron", "加熱"], "iron|iron_cooled": ["ice", "iron", "冷却"], "iron|iron_magnetic": ["thunder", "iron", "磁力"],
    "fire|null": ["water", "fire", "消火"], "dark|null": ["light", "dark", "対消滅"],
  };
  const REACTION_SPREAD_RESULT = "浸水";
  const WATER_BREATH_EVERY = [36, 60], WATER_BREATH_COUNT = [1, 3], WATER_BUBBLE_RISE = 1.6, WATER_FLOW_PUSH = 2.4;
  const WATER_BUBBLE_LIFE = [60, 110], WATER_BUBBLE_R = [3.0, 7.0], WATER_BUBBLE_COLOR = "#9fdcff", WATER_BUBBLE_MAX = 40;
  const WATER_DOWN_STREAKS = 9, WATER_DOWN_SPEED = [6.0, 9.0], WATER_DOWN_LEN = 40, WATER_DOWN_COLOR = "#5fb4d8";
  const WATER_SHIFT_FRAMES = 40, WATER_SHIFT_COLOR = "#bff0ff";
  const AURA_EVERY = 2, AURA_PER_SPAWN = { fire: 2, thunder: 2, water: 1, poison: 1 }, AURA_MAX = 60;
  const AURA_STYLES = {
    fire: [["#ffdd55", "#ff8822", "#ff3322"], "body", [-0.6, 0.6], [-2.4, -1.2], -0.02, [16, 26], [5.0, 9.0], "square"],
    water: [["#9fe6ff", "#33ccff"], "body", [-0.3, 0.3], [0.2, 0.8], 0.18, [16, 24], [5.0, 8.0], "drop"],
    poison: [["#d07bff", "#9b33ff"], "body", [-0.5, 0.5], [-1.2, -0.6], -0.01, [20, 32], [5.0, 9.0], "bubble"],
    thunder: [["#ffffff", "#ffee33"], "edge", [0.0, 0.0], [0.0, 0.0], 0.0, [4, 8], [12.0, 20.0], "spark"],
  };
  const HEAL_STEP_FRAMES = 9, HEAL_POP_FRAMES = 12, HEAL_POP_SCALE = 0.45, HEAL_SPARKLES = 8, HEAL_SPARK_LIFE = 18, HEAL_SPARK_DIST = 38;
  const HEAL_SPARK_COLOR = "#ffd0d8", HEAL_TEXT = "HP 全回復!", HEAL_TEXT_PX = 28, HEAL_TEXT_COLOR = "#66ff99", HEAL_TEXT_HOLD = 60, HEAL_TEXT_DY = -90;

  // ---------------- 状態 ----------------
  let flies = [], impacts = [], pendingImpactCues = [];
  const portrait = { hitLeft: 0 };
  const charge = { active: false, level: 0, burstLeft: 0, particles: [] };
  let seq = null, returnFinished = false;
  let reaction = null, reactionSince = 1e6, reactionMarks = [];
  const water = { bubbles: [], nextBreath: 0, streaks: null, shift: 0, flow: null, wasShifting: null };
  let aura = [];
  let heal = null;

  FX.addPart({
    reset() {
      flies = []; impacts = []; pendingImpactCues = []; portrait.hitLeft = 0;
      Object.assign(charge, { active: false, level: 0, burstLeft: 0, particles: [] });
      seq = null; returnFinished = false; reaction = null; reactionSince = 1e6; reactionMarks = [];
      Object.assign(water, { bubbles: [], nextBreath: 0, streaks: null, shift: 0, flow: null, wasShifting: null });
      aura = []; heal = null;
    },
    update(args) {
      updateBossFx();
      updateCharge(args.chargeRemaining, args.chargeTotal);
      updateSequence();
      updateReaction();
      // 60Fの泡・属性の粒
      for (const b of water.bubbles) { b.x += Math.sin((b.age + b.phase) / 9) * 0.6; b.y += b.vy; b.age += 1; }
      water.bubbles = water.bubbles.filter(b => b.age < b.life && GAME_TOP + 4 < b.y && b.y < GAME_BOTTOM - 4);
      if (water.shift > 0) water.shift -= 1;
      for (const p of aura) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.age += 1; }
      aura = aura.filter(p => p.age < p.life);
      updateHeal();
    },
    frozen() { return seq !== null || reaction !== null; },
    skip() {
      if (reaction !== null) endReaction();
      if (seq === null) return;
      if (seq.kind === "intro") { seq = null; return; }
      seq.skip = true;
      if (!seq.transitionWanted) seq.transitionWanted = true;
      else if (seq.transitionDone) finishSequence();
    },
  });
  // 撃破演出中・踏みつけ中などは、本体のプレイヤーを隠す(演出側が描く)
  FX.hidePlayerHooks.push(() => {
    if (seq !== null && seq.kind === "victory") {
      return ["stomp", "crumble", "rebuild", "pop"].includes(seq.phase) || (seq.phase === "defeat" && seq.finisher === "stomp");
    }
    return false;
  });

  // ============================================================
  // 2-1/2-2. ボスへ飛ぶブロックと、ボスの被弾
  // ============================================================
  FX.onBossHit = function (origins, targetRect, cueName = "boss_hit", impactCue = "boss_damage") {
    FX.cue(cueName);
    if (impactCue && origins.length) pendingImpactCues.push({ cue: impactCue, left: BOSS_FLY_FRAMES });
    const tx = (targetRect[0] + targetRect[2]) / 2, ty = (targetRect[1] + targetRect[3]) / 2;
    origins.forEach(([x, y, color], i) => {
      flies.push({ sx: x, sy: y, tx: tx + between(-40, 40), ty: ty + between(-40, 40), color: color || "#ffffff", delay: i * BOSS_FLY_STAGGER, age: 0 });
    });
  };
  FX.rowOrigins = function (row, colors, cellSize, left, top, count = BOSS_FLY_PER_ROW) {
    const width = colors.length, cy = top + row * cellSize + cellSize / 2, out = [];
    for (let i = 0; i < count; i++) {
      const col = Math.trunc((i + 0.5) * width / count);
      const color = colors[col] || colors.find(c => c) || "#ffffff";
      out.push([left + col * cellSize + cellSize / 2, cy, color]);
    }
    return out;
  };
  FX.burstOrigins = function (x, y, color = "#ffffff", count = BOSS_FLY_BURST) {
    const out = []; for (let i = 0; i < count; i++) out.push([x + between(-30, 30), y + between(-30, 30), color]);
    return out;
  };
  function flyPoint(f, t) {
    const cx = (f.sx + f.tx) / 2, cy = Math.min(f.sy, f.ty) - BOSS_FLY_ARC, u = 1 - t;
    return [u * u * f.sx + 2 * u * t * cx + t * t * f.tx, u * u * f.sy + 2 * u * t * cy + t * t * f.ty];
  }
  function updateBossFx() {
    if (portrait.hitLeft > 0) portrait.hitLeft -= 1;
    for (const p of pendingImpactCues.slice()) { p.left -= 1; if (p.left <= 0) { FX.cue(p.cue); pendingImpactCues.splice(pendingImpactCues.indexOf(p), 1); } }
    flies = flies.filter(f => {
      f.age += 1;
      if (f.age - f.delay >= BOSS_FLY_FRAMES) {
        portrait.hitLeft = BOSS_HIT_FRAMES;
        FX.shake(BOSS_HIT_SCREEN_SHAKE, 6);
        const bright = FX.brightenColor(f.color);
        for (let i = 0; i < BOSS_IMPACT_COUNT; i++) {
          const ang = between(0, TAU), sp = between(...BOSS_IMPACT_SPEED), life = rng.randint(...BOSS_IMPACT_LIFE);
          impacts.push({ x: f.tx, y: f.ty, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2, size: between(6, 12), left: life, life, color: bright });
        }
        return false;
      }
      return true;
    });
    FX.capList(impacts, BOSS_IMPACT_MAX);
    impacts = impacts.filter(p => { p.x += p.vx; p.y += p.vy; p.vy += BOSS_IMPACT_GRAVITY; p.left -= 1; return p.left > 0; });
  }
  // ボスの枠を描くときのずれと状態: [dx, dy, 赤さ 0〜1, 横の倍率, 縦の倍率]
  // (揺れの乱数はステップごとに1回だけ決める。描き直しの回数で揺れ方が変わらないように)
  let poseCache = { frame: -1, pose: [0, 0, 0, 1, 1] };
  FX.bossPortraitPose = function () {
    if (poseCache.frame === FX.frame) return poseCache.pose;
    let dx = 0, dy = 0, red = 0, sx = 1, sy = 1;
    if (portrait.hitLeft > 0) {
      const t = portrait.hitLeft / BOSS_HIT_FRAMES, amp = BOSS_HIT_SHAKE_PX * t;
      dx = between(-amp, amp); dy = between(-amp, amp); red = t;
    }
    if (seq !== null && seq.kind === "victory") {
      const boost = seq.portraitShake || 0;
      if (boost > 0) { dx += between(-boost, boost); dy += between(-boost, boost); red = Math.max(red, Math.min(1, boost / DEFEAT_PORTRAIT_SHAKE)); }
      const squash = seq.squash || 0;
      if (squash > 0) { sx = 1 + 0.3 * squash; sy = 1 - 0.45 * squash; }
    }
    poseCache = { frame: FX.frame, pose: [dx, dy, red, sx, sy] };
    return poseCache.pose;
  };
  FX.drawBossFx = function () {
    for (const f of flies) {
      const k = f.age - f.delay + FX.alpha;
      if (k < 0) continue;
      const t = Math.min(1, k / BOSS_FLY_FRAMES), bright = FX.brightenColor(f.color);
      for (let j = BOSS_FLY_TRAIL; j >= 0; j--) {
        const tt = t - j * BOSS_FLY_TRAIL_STEP;
        if (tt < 0) continue;
        const [x, y] = flyPoint(f, tt);
        let size = BOSS_FLY_SIZE[0] + (BOSS_FLY_SIZE[1] - BOSS_FLY_SIZE[0]) * tt, fill, outline;
        if (j > 0) { size *= 0.7; fill = mix(BG, bright, 0.5 - 0.12 * j); outline = ""; }
        else { fill = mix(bright, "#ffffff", BOSS_FLY_WHITE); outline = "#ffffff"; }
        const h = size / 2;
        TK.rect(x - h, y - h, x + h, y + h, { fill, outline, width: 2 });
      }
    }
    for (const p of impacts) {
      const h = p.size * (0.4 + 0.6 * p.left / p.life) / 2, x = p.x + p.vx * FX.alpha, y = p.y + p.vy * FX.alpha;
      TK.rect(x - h, y - h, x + h, y + h, { fill: mix(BG, p.color, p.left / p.life), outline: "" });
    }
  };

  // ============================================================
  // 2-3. 40F: エネルギーを溜める
  // ============================================================
  function updateCharge(remaining, total) {
    const ch = charge;
    if (remaining == null || total == null) { if (ch.active) Object.assign(ch, { active: false, level: 0, burstLeft: 0, particles: [] }); return; }
    ch.active = true;
    const elapsed = Math.max(0, total - remaining);
    const level = Math.min(CHARGE_MAX_LEVEL, Math.floor(elapsed / CHARGE_INTERVAL));
    if (level > ch.level) { ch.level = level; ch.burstLeft = CHARGE_BURST_FRAMES; FX.cue("charge"); }
    if (ch.burstLeft > 0) {
      ch.burstLeft -= 1;
      const done = CHARGE_BURST_FRAMES - ch.burstLeft;
      const n = Math.floor(CHARGE_PARTICLES * done / CHARGE_BURST_FRAMES) - Math.floor(CHARGE_PARTICLES * (done - 1) / CHARGE_BURST_FRAMES);
      for (let i = 0; i < n; i++) ch.particles.push({ ang: between(0, TAU), r0: between(...CHARGE_RADIUS), age: 0, color: rng.choice(CHARGE_COLORS) });
    }
    for (const p of ch.particles) p.age += 1;
    ch.particles = ch.particles.filter(p => p.age < CHARGE_PARTICLE_LIFE);
  }
  FX.chargeLevel = () => (charge.active ? charge.level : 0);
  FX.drawCharge = function (px, py) {
    const ch = charge;
    if (!ch.active) return;
    if (ch.level > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(TAU * FX.frame / AURA_PULSE_PERIOD);
      const r = AURA_BASE_R + AURA_STEP_R * (ch.level - 1) + 4 * pulse;
      const strength = Math.min(1, 0.3 + 0.1 * ch.level + 0.15 * pulse);
      for (const [k, width] of [[1.0, 3], [0.7, 2]]) {
        const rr = r * (k === 1.0 ? 1 : 1.25);
        TK.oval(px - rr, py - rr, px + rr, py + rr, { outline: mix(BG, AURA_COLOR, strength * k), width });
      }
    }
    for (const p of ch.particles) {
      const t = Math.min(1, (p.age + FX.alpha) / CHARGE_PARTICLE_LIFE), r = p.r0 * (1 - t * t);
      const ca = Math.cos(p.ang), sa = Math.sin(p.ang), x = px + ca * r, y = py + sa * r, tail = CHARGE_STREAK * (0.5 + t);
      TK.line([x, y, x + ca * tail, y + sa * tail], { fill: mix(BG, p.color, 0.4 + 0.6 * t), width: 3, capstyle: "round" });
    }
  };

  // ============================================================
  // 段階3. ゲームを止める演出
  // ============================================================
  // 盤面の写し取り(本家 capture_stage は画面の図形を読む。Web版は描いたマスの一覧を受け取る)
  // pieces: [{pts:[[x,y]...], fill, outline}]
  FX.limitPieces = function (pieces) {
    if (pieces.length <= CRUMBLE_MAX_PIECES) return pieces;
    const st = pieces.length / CRUMBLE_MAX_PIECES, out = [];
    for (let i = 0; i < CRUMBLE_MAX_PIECES; i++) out.push(pieces[Math.trunc(i * st)]);
    return out;
  };
  function drawPiece(pts, fill, outline, dx = 0, dy = 0, ang = 0) {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const ca = Math.cos(ang), sa = Math.sin(ang), flat = [];
    for (const [x, y] of pts) { const rx = x - cx, ry = y - cy; flat.push(cx + rx * ca - ry * sa + dx, cy + rx * sa + ry * ca + dy); }
    TK.polygon(flat, { fill, outline: outline || "" });
  }

  // ---- 突入 ----
  FX.startBossIntro = function (name, snapshot, goal = null) {
    FX.cue("intro");
    seq = { kind: "intro", age: 0, name, snapshot: snapshot || [], goal, cutin: INTRO_CUTIN + (goal ? INTRO_GOAL_EXTRA : 0) };
  };
  // ---- 撃破 ----
  FX.victoryPending = () => seq !== null && seq.kind === "victory";
  FX.requestVictory = function (portraitRect, playerPos, finisher = null, padRect = null) {
    if (seq !== null && seq.kind === "victory") return false;
    const phase = finisher === "stomp" ? "stomp" : finisher === "beam" ? "beam" : "defeat";
    seq = { kind: "victory", phase, age: 0, finisher, portrait: portraitRect, player: playerPos, pad: padRect,
      transitionWanted: false, transitionDone: false, explosion: [], portraitShake: 0, squash: 0,
      pieces: [], rebuild: [], revealed: new Set(), flashes: new Map(), bubbleFrom: playerPos, bubbleTo: playerPos, skip: false };
    if (finisher === "beam") {
      FX.cue("big_charge");
      seq.beamParticles = [];
      for (let i = 0; i < BIGBEAM_CHARGE_PARTICLES; i++) seq.beamParticles.push({ ang: between(0, TAU), r0: between(250, 700), delay: rng.randint(0, Math.floor(BIGBEAM_CHARGE / 2)), color: rng.choice(CHARGE_COLORS) });
    }
    return true;
  };
  FX.pollVictoryTransition = function () {
    if (seq !== null && seq.kind === "victory" && seq.transitionWanted && !seq.transitionDone) { seq.transitionDone = true; return true; }
    return false;
  };
  FX.beginReturn = function (pieces, playerAfter, rebuildCells, cellSize, left, top, bottom) {
    const sq = seq;
    if (sq === null || sq.kind !== "victory") return;
    const span = Math.max(1, bottom - top);
    for (const p of pieces) {
      const cy = p.pts.reduce((s, q) => s + q[1], 0) / p.pts.length;
      p.delay = Math.trunc(CRUMBLE_STAGGER * (cy - top) / span) + rng.randint(0, 6);
      p.vx = between(-2.5, 2.5); p.spin = between(-0.12, 0.12);
    }
    sq.pieces = pieces;
    sq.rebuild = rebuildCells.map(([gx, gy, color]) => {
      const tx = left + gx * cellSize, ty = top + gy * cellSize;
      return { gx, gy, color, tx, ty, sx: tx + between(-180, 180), sy: bottom + between(...REBUILD_START_DROP),
        spin: between(-3, 3), delay: Math.trunc((24 - gy) * REBUILD_ROW_STAGGER) + rng.randint(0, 6) };
    });
    sq.cell = cellSize; sq.bubbleTo = playerAfter; sq.phase = "crumble"; sq.age = 0;
    FX.cue("crumble");
    if (sq.skip) finishSequence();
  };
  function finishSequence() {
    if (seq !== null && seq.kind === "victory" && seq.transitionDone) returnFinished = true;
    seq = null;
  }
  FX.pollReturnFinished = function () { const d = returnFinished; returnFinished = false; return d; };
  // 盤面の描画への指示: null = いつもどおり / "hide" = 全部隠す / Set("gx,gy") = その中だけ見せる(組み直し中)
  // [本家104] ボス突入: 闇が閉じきるまでは、突入前の画面をそのまま残す(ボスの画面は、真っ暗になってから描き始める)
  FX.seqKind = function () { return seq ? seq.kind : null; };
  // [Web版] スマホモード: カットインの、画面が真っ暗になっている間だけ true(閉じる・開くところは盤面を見せたまま)
  FX.introDark = function () { return seq !== null && seq.kind === "intro" && seq.age >= INTRO_CLOSE && seq.age < INTRO_CLOSE + INTRO_DARK_HOLD + seq.cutin; };   // [Web版] スマホモード: カットイン中は画面全体で見せる
  FX.introHoldPrevious = function () { return seq !== null && seq.kind === "intro" && seq.age < INTRO_CLOSE; };
  FX.boardMode = function () {
    const sq = seq;
    if (sq === null) return null;
    if (sq.kind === "intro") return sq.age < INTRO_CLOSE ? "hide" : null;
    if (sq.phase === "crumble") return "hide";
    if (sq.phase === "rebuild") return sq.revealed;
    return null;
  };
  FX.hideBoard = () => seq !== null && seq.kind === "victory" && ["crumble", "rebuild", "pop"].includes(seq.phase);

  function startDefeat(sq) { sq.phase = "defeat"; sq.age = 0; }
  function updateSequence() {
    const sq = seq;
    if (sq === null) return;
    sq.age += 1;
    const a = sq.age;
    if (sq.kind === "intro") {
      if (a === INTRO_CLOSE + INTRO_DARK_HOLD + INTRO_SLAM_AT) { FX.shake(12, 14); FX.cue("intro_slam"); }
      if (sq.goal && a === INTRO_CLOSE + INTRO_DARK_HOLD + INTRO_GOAL_AT) { FX.shake(10, 12); FX.cue("goal_slam"); }
      if (a >= INTRO_CLOSE + INTRO_DARK_HOLD + sq.cutin + INTRO_OPEN) seq = null;
      return;
    }
    if (sq.portraitShake > 0) sq.portraitShake *= 0.93;
    if (sq.squash > 0) sq.squash = Math.max(0, sq.squash - 0.035);
    sq.explosion = sq.explosion.filter(e => { e.x += e.vx; e.y += e.vy; e.vy += 0.25; e.left -= 1; return e.left > 0; });
    const ph = sq.phase;
    if (ph === "stomp") {
      if (a === STOMP_COMPRESS + STOMP_FLIGHT) { sq.squash = 1; FX.shake(STOMP_SHAKE, 16); FX.cue("stomp"); portrait.hitLeft = BOSS_HIT_FRAMES; }
      if (a >= STOMP_COMPRESS + STOMP_FLIGHT + STOMP_LAND) startDefeat(sq);
    } else if (ph === "beam") {
      if (a === BIGBEAM_CHARGE) { FX.shake(BIGBEAM_SHAKE, BIGBEAM_FIRE); FX.cue("big_beam"); }
      if (a === BIGBEAM_CHARGE + 10) portrait.hitLeft = BOSS_HIT_FRAMES;
      if (a >= BIGBEAM_CHARGE + BIGBEAM_FIRE) startDefeat(sq);
    } else if (ph === "defeat") {
      if (a === 1) {
        sq.portraitShake = DEFEAT_PORTRAIT_SHAKE;
        FX.shake(DEFEAT_SCREEN_SHAKE, 24);
        FX.cue("boss_defeat");
        const [x0, y0, x1, y1] = sq.portrait, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        for (let i = 0; i < DEFEAT_EXPLOSION; i++) {
          const ang = between(0, TAU), sp = between(3, 11), life = rng.randint(24, 46);
          sq.explosion.push({ x: cx + between(-60, 60), y: cy + between(-60, 60), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 3, size: between(8, 18), left: life, life, color: rng.choice(DEFEAT_EXPLOSION_COLORS) });
        }
      }
      if (a >= DEFEAT_FRAMES || sq.skip) sq.transitionWanted = true;
    } else if (ph === "crumble") {
      if (a >= CRUMBLE_FRAMES) { sq.phase = "rebuild"; sq.age = 0; }
    } else if (ph === "rebuild") {
      let done = true;
      for (const r of sq.rebuild) {
        const k = a - r.delay, key = r.gx + "," + r.gy;
        if (k >= REBUILD_FLY_FRAMES) { if (!sq.revealed.has(key)) { sq.revealed.add(key); sq.flashes.set(key, REBUILD_FLASH_FRAMES); } }
        else done = false;
      }
      for (const [key, v] of [...sq.flashes]) { if (v - 1 <= 0) sq.flashes.delete(key); else sq.flashes.set(key, v - 1); }
      if (a === 1) FX.cue("rebuild_rev");
      if (done && sq.flashes.size === 0) { sq.phase = "pop"; sq.age = 0; }
    } else if (ph === "pop") {
      if (a >= POP_FRAMES) finishSequence();
    }
  }

  // ---- ジャンプ台 ----
  function padCompress() {
    const sq = seq;
    if (sq === null || sq.kind !== "victory" || sq.phase !== "stomp") return 0;
    const a = sq.age;
    if (a < STOMP_COMPRESS) return a / STOMP_COMPRESS;
    return Math.max(0, 1 - (a - STOMP_COMPRESS) / 4);
  }
  FX.drawJumpPad = function (x0, y0, x1, y1) {
    const f = FX.frame, comp = padCompress(), w = x1 - x0, h = y1 - y0, baseH = h * 0.2;
    TK.rect(x0 + 2, y1 - baseH, x1 - 2, y1, { fill: PAD_BASE_COLOR, outline: "#8890aa", width: 2 });
    const topY = y0 + h * 0.15 + h * 0.4 * comp, n = 6, pts = [];
    for (let i = 0; i <= n; i++) { pts.push(x0 + w * (i % 2 === 0 ? 0.25 : 0.75), (y1 - baseH) + ((topY + h * 0.12) - (y1 - baseH)) * i / n); }
    TK.line(pts, { fill: PAD_SPRING_COLOR, width: 4 });
    const color = PAD_TOP_COLORS[Math.floor(f / 15) % 2];
    TK.rect(x0, topY, x1, topY + h * 0.14, { fill: color, outline: "#fffbd0", width: 2 });
    const ay = topY - 6 - 4 * Math.sin(f / 6), cx = (x0 + x1) / 2;
    TK.polygon([cx - 10, ay, cx + 10, ay, cx, ay - 14], { fill: color, outline: "" });
  };

  // ---- 描画 ----
  function stompPlayerPos(sq, ageOverride) {
    const a = ageOverride !== undefined ? ageOverride : sq.age, phase = sq.phase;
    const [px, py] = sq.player, [x0, y0, x1, y1] = sq.portrait;
    const land = [(x0 + x1) / 2, y0 - 30];
    const topNow = y1 - (y1 - y0) * (1 - 0.45 * (sq.squash || 0));
    const stand = [land[0], topNow - 30];
    if (phase === "stomp" && a < STOMP_COMPRESS) { const c = a / STOMP_COMPRESS; return [px, py + 12 * c, 1 + 0.25 * c, 1 - 0.4 * c]; }
    if (phase === "stomp" && a < STOMP_COMPRESS + STOMP_FLIGHT) {
      const t = (a - STOMP_COMPRESS) / STOMP_FLIGHT, cx = (px + land[0]) / 2;
      const peak = Math.max(STOMP_PEAK_MIN_Y, Math.min(py, land[1]) - STOMP_ARC / 2);
      const cy = 2 * peak - 0.5 * (py + land[1]), u = 1 - t;
      const x = u * u * px + 2 * u * t * cx + t * t * land[0], y = u * u * py + 2 * u * t * cy + t * t * land[1];
      const stretch = 0.25 * (1 - Math.abs(2 * t - 1));
      return [x, y, 1 - stretch, 1 + stretch];
    }
    return [stand[0], stand[1], 1, 1];
  }
  function drawPlayerShape(x, y, sx = 1, sy = 1, halfW = 15, halfH = 30, fill = PLAYER_FILL, variant = "") {
    if (PSPRITE.drawFx(TK.ctx, x, y, halfH, sx, sy, variant)) return;   // [本家104] 自機の絵で(絵が無い時だけ四角)
    TK.rect(x - halfW * sx, y - halfH * sy, x + halfW * sx, y + halfH * sy, { fill, outline: "#ffffff", width: 2 });
  }
  function drawBubble(x, y, popping = 0) {
    const fr = FX.frame + FX.alpha;
    const r = BUBBLE_R + 2.5 * Math.sin(fr / 4) + 30 * popping;
    const color = mix(BUBBLE_COLOR, BG, popping);
    TK.oval(x - r, y - r, x + r, y + r, { outline: color, width: 3 });
    if (popping < 0.5) {   // tkinter の create_arc(start=105, extent=55, style="arc")
      const c = TK.ctx, rr = r * 0.75;
      c.beginPath(); c.arc(x, y, rr, -105 * Math.PI / 180, -160 * Math.PI / 180, true);
      c.strokeStyle = BUBBLE_HIGHLIGHT; c.lineWidth = 3; c.stroke();
    }
    for (let i = 0; i < BUBBLE_SPARKLES; i++) {
      const ang = TAU * i / BUBBLE_SPARKLES + fr / 20, rr = r + 10 + 6 * Math.sin(fr / 5 + i);
      const sx = x + Math.cos(ang) * rr, sy = y + Math.sin(ang) * rr;
      TK.line([sx - 3, sy, sx + 3, sy], { fill: color, width: 2 });
      TK.line([sx, sy - 3, sx, sy + 3], { fill: color, width: 2 });
    }
  }
  FX.drawSequenceWorld = function () {
    const sq = seq;
    if (sq === null) return;
    if (sq.kind === "intro") {
      if (sq.age < INTRO_CLOSE) for (const p of sq.snapshot) drawPiece(p.pts, p.fill, p.outline);
      return;
    }
    const ph = sq.phase, a = sq.age;
    if (ph === "beam") {
      const [px, py] = sq.player;
      if (a < BIGBEAM_CHARGE) {
        for (const p of sq.beamParticles) {
          const k = a - p.delay;
          if (k < 0) continue;
          const t = Math.min(1, k / (BIGBEAM_CHARGE - p.delay)), r = p.r0 * (1 - t * t);
          const ca = Math.cos(p.ang), sa = Math.sin(p.ang), x = px + ca * r, y = py + sa * r;
          TK.line([x, y, x + ca * 22, y + sa * 22], { fill: p.color, width: 3, capstyle: "round" });
        }
        const rr = 30 + 40 * (a / BIGBEAM_CHARGE);
        TK.oval(px - rr, py - rr, px + rr, py + rr, { outline: "#ffffff", width: 3 });
      } else {
        const k = a - BIGBEAM_CHARGE, [x0, y0, x1, y1] = sq.portrait, tx = (x0 + x1) / 2, ty = (y0 + y1) / 2;
        let width = BIGBEAM_WIDTH[0] + (BIGBEAM_WIDTH[1] - BIGBEAM_WIDTH[0]) * Math.min(1, k / 8);
        width *= 0.9 + 0.1 * Math.sin(k * 1.3);
        if (k > BIGBEAM_FIRE - 10) width *= (BIGBEAM_FIRE - k) / 10;
        const dx = tx - px, dy = ty - py, ln = Math.hypot(dx, dy) || 1, nx = -dy / ln, ny = dx / ln;
        BIGBEAM_COLORS.forEach((color, i) => {
          const w = width * (1 - 0.3 * i) / 2;
          TK.polygon([px + nx * w, py + ny * w, tx + nx * w, ty + ny * w, tx - nx * w, ty - ny * w, px - nx * w, py - ny * w], { fill: color, outline: "" });
        });
        const r = width * 0.8;
        TK.oval(px - r, py - r, px + r, py + r, { fill: "#ffffff", outline: "" });
        TK.oval(tx - r * 1.4, ty - r * 1.4, tx + r * 1.4, ty + r * 1.4, { fill: "#ffffff", outline: "" });
      }
    }
    if (sq.finisher === "stomp" && (ph === "stomp" || ph === "defeat")) {
      if (ph === "stomp" && a >= STOMP_COMPRESS && a < STOMP_COMPRESS + STOMP_FLIGHT) {
        for (const j of [3, 2, 1]) {
          const [gx, gy, gsx, gsy] = stompPlayerPos(sq, a - j * 2);
          drawPlayerShape(gx, gy, gsx, gsy, 15, 30, mix(BG, PLAYER_FILL, 0.25 * (4 - j)), `_ghost${4 - j}`);
        }
      }
      const [x, y, sx, sy] = stompPlayerPos(sq);
      drawPlayerShape(x, y, sx, sy);
    }
    for (const e of sq.explosion) {
      const h = e.size * (0.3 + 0.7 * e.left / e.life) / 2, x = e.x + e.vx * FX.alpha, y = e.y + e.vy * FX.alpha;
      TK.rect(x - h, y - h, x + h, y + h, { fill: mix(BG, e.color, 0.3 + 0.7 * e.left / e.life), outline: "" });
    }
    if (ph === "crumble") {
      for (const p of sq.pieces) {
        const k = a - p.delay + (a - p.delay > 0 ? FX.alpha : 0);
        if (k <= 0) { drawPiece(p.pts, p.fill, p.outline); continue; }
        drawPiece(p.pts, mix(p.fill, BG, Math.min(1, k / 40)), "", p.vx * k, 0.5 * CRUMBLE_GRAVITY * k * k, p.spin * k);
      }
    }
    if (ph === "rebuild") {
      const cell = sq.cell;
      for (const r of sq.rebuild) {
        const k = a - r.delay + FX.alpha;
        if (k < 0 || k >= REBUILD_FLY_FRAMES) continue;
        const t = easeOut(k / REBUILD_FLY_FRAMES), x = r.sx + (r.tx - r.sx) * t, y = r.sy + (r.ty - r.sy) * t;
        const size = cell * (0.55 + 0.45 * t), ang = r.spin * (1 - t), off = (cell - size) / 2;
        drawPiece([[x + off, y + off], [x + off + size, y + off], [x + off + size, y + off + size], [x + off, y + off + size]],
          mix(FX.brightenColor(r.color), "#ffffff", 0.3), "#ffffff", 0, 0, ang);
      }
      for (const [key, left] of sq.flashes) {
        const r0 = sq.rebuild.find(r => r.gx + "," + r.gy === key);
        if (!r0) continue;
        TK.rect(r0.tx, r0.ty, r0.tx + cell, r0.ty + cell, { fill: mix(r0.color, "#ffffff", left / REBUILD_FLASH_FRAMES), outline: "#ffffff" });
      }
    }
    if (ph === "crumble" || ph === "rebuild" || ph === "pop") {
      const from = sq.finisher !== "stomp" ? sq.bubbleFrom : stompPlayerPos(Object.assign({}, sq, { phase: "done" })).slice(0, 2);
      const [tx, ty] = sq.bubbleTo;
      const t = ph === "crumble" ? easeInOut(Math.min(1, (a + FX.alpha) / CRUMBLE_FRAMES)) : 1;
      const x = from[0] + (tx - from[0]) * t, y = from[1] + (ty - from[1]) * t + 4 * Math.sin((FX.frame + FX.alpha) / 7);
      drawPlayerShape(x, y);
      drawBubble(x, y, ph === "pop" ? Math.min(1, (a + FX.alpha) / POP_FRAMES) : 0);
    }
  };
  FX.drawSequenceOverlay = function (w, h) {
    const sq = seq;
    if (sq === null) return;
    if (sq.kind === "intro") { drawIntro(w, h, sq); return; }
    const ph = sq.phase, a = sq.age;
    if (ph === "defeat" && a <= DEFEAT_FLASH_FRAMES) { TK.rect(0, 0, w, h, { fill: "#ffffff", outline: "" }); return; }
    if (ph === "beam" && a >= BIGBEAM_CHARGE + BIGBEAM_FIRE - 4) { TK.rect(0, 0, w, h, { fill: "#ffffff", outline: "" }); return; }
    let show = null;
    if (ph === "defeat" && a >= DEFEAT_TEXT_AT) show = [a - DEFEAT_TEXT_AT, 1];
    else if (ph === "crumble" && a < 20) show = [99, 1 - a / 20];
    if (show) {
      const [k, fade] = show, scale = 1 + Math.max(0, 1 - k / 8), px = Math.trunc(DEFEAT_TEXT_PX * scale), cx = (GAME_LEFT + GAME_RIGHT) / 2;
      TK.text(cx + 6, DEFEAT_TEXT_Y + 6, { text: DEFEAT_TEXT, fill: mix(BG, DEFEAT_TEXT_SHADOW, fade), font: ["Arial", -px, "bold"] });
      TK.text(cx, DEFEAT_TEXT_Y, { text: DEFEAT_TEXT, fill: mix(BG, DEFEAT_TEXT_COLOR, fade), font: ["Arial", -px, "bold"] });
    }
  };
  function drawDarkFrame(w, h, e) {
    if (e <= 0) return;
    if (e >= 1) { TK.rect(0, 0, w, h, { fill: DARK_COLOR, outline: "" }); return; }
    const hx = w / 2 * e, hy = h / 2 * e;
    for (const [x0, y0, x1, y1] of [[0, 0, w, hy], [0, h - hy, w, h], [0, hy, hx, h - hy], [w - hx, hy, w, h - hy]]) TK.rect(x0, y0, x1, y1, { fill: DARK_COLOR, outline: "" });
    TK.rect(hx, hy, w - hx, h - hy, { outline: DARK_EDGE_COLOR, width: 4 });
  }
  let introJitter = { frame: -1, jx: 0 };
  function drawIntro(w, h, sq) {
    const a = sq.age + FX.alpha, closeEnd = INTRO_CLOSE, cutStart = INTRO_CLOSE + INTRO_DARK_HOLD, openStart = cutStart + sq.cutin;
    if (a < closeEnd) { drawDarkFrame(w, h, easeInOut(a / INTRO_CLOSE)); return; }
    if (a >= openStart) { drawDarkFrame(w, h, 1 - easeInOut(Math.min(1, (a - openStart) / INTRO_OPEN))); return; }
    drawDarkFrame(w, h, 1);
    if (a < cutStart) return;
    const k = a - cutStart;
    INTRO_BAND_Y.forEach((cy, i) => {
      TK.rect(0, cy - INTRO_BAND_H / 2, w, cy + INTRO_BAND_H / 2, { fill: INTRO_BAND_COLOR, outline: "#ff2233", width: 2 });
      const dir = i === 0 ? 1 : -1, offset = (((k * INTRO_BAND_SPEED * dir) % 420) + 420) % 420;
      for (let j = -1; j < Math.floor(w / 420) + 2; j++) TK.text(j * 420 + offset, cy, { text: "WARNING", fill: INTRO_BAND_TEXT_COLOR, font: ["Arial", -40, "bold"] });
    });
    const t = easeOut(Math.min(1, k / 26));
    const cx = w + INTRO_SILHOUETTE_W - (w / 2 + INTRO_SILHOUETTE_W) * t, cy = h / 2;
    if (introJitter.frame !== FX.frame) introJitter = { frame: FX.frame, jx: k < 40 ? between(-4, 4) : 0 };
    const jx = introJitter.jx;
    TK.rect(cx - INTRO_SILHOUETTE_W / 2 + jx, cy - INTRO_SILHOUETTE_H / 2, cx + INTRO_SILHOUETTE_W / 2 + jx, cy + INTRO_SILHOUETTE_H / 2, { fill: "#000000", outline: "#ff2233", width: 3 });
    const goal = sq.goal;
    if (k >= INTRO_SLAM_AT) {
      const kk = k - INTRO_SLAM_AT;
      let scale = 1 + 0.8 * Math.max(0, 1 - kk / 7), nameY = cy;
      if (goal && k >= INTRO_GOAL_AT - INTRO_NAME_MOVE) {
        const m = easeOut(Math.min(1, (k - (INTRO_GOAL_AT - INTRO_NAME_MOVE)) / INTRO_NAME_MOVE));
        nameY = cy - INTRO_NAME_UP * m; scale *= 1 - (1 - INTRO_NAME_SHRINK) * m;
      }
      const px = Math.trunc(INTRO_NAME_PX * scale), flash = Math.max(0, 1 - kk / 10);
      TK.text(w / 2 + 6, nameY + 6, { text: sq.name, fill: INTRO_NAME_SHADOW, font: ["Arial", -px, "bold"] });
      TK.text(w / 2, nameY, { text: sq.name, fill: mix(INTRO_NAME_COLOR, "#ffff99", flash), font: ["Arial", -px, "bold"] });
    }
    if (goal && k >= INTRO_GOAL_AT) {
      const kk = k - INTRO_GOAL_AT, scale = 1 + 0.35 * Math.max(0, 1 - kk / 6), flash = Math.max(0, 1 - kk / 10);
      const gw = INTRO_GOAL_W * scale, gh = INTRO_GOAL_H * scale, gx = w / 2, gy = cy + INTRO_GOAL_DY;
      TK.rect(gx - gw / 2, gy - gh / 2, gx + gw / 2, gy + gh / 2, { fill: mix(INTRO_GOAL_BG, "#ffffff", flash * 0.6), outline: INTRO_GOAL_EDGE, width: 4 });
      const lx = gx - gw / 2 + 24, ly = gy - gh / 2 - 22;
      TK.rect(lx, ly, lx + 150 * scale, ly + 48 * scale, { fill: INTRO_GOAL_LABEL_BG, outline: "" });
      TK.text(lx + 75 * scale, ly + 24 * scale, { text: INTRO_GOAL_LABEL, fill: INTRO_GOAL_LABEL_FG, font: ["Arial", -34, "bold"] });
      TK.text(gx, gy + 8 * scale, { text: goal, fill: INTRO_GOAL_COLOR, justify: "center", font: ["Arial", -INTRO_GOAL_PX, "bold"] });
    }
  }

  // ============================================================
  // 化学反応の見せ方
  // ============================================================
  function reactionGroups(prev, cur, attrInfo, cellSize, left, top) {
    const [pBlk, pAtt] = prev, [cBlk, cAtt] = cur, found = new Map();
    for (let gy = 0; gy < cBlk.length; gy++) for (let gx = 0; gx < cBlk[0].length; gx++) {
      const oldA = pAtt[gy][gx], newA = cAtt[gy][gx], oldB = pBlk[gy][gx], newB = cBlk[gy][gx];
      if (oldA === newA && oldB === newB) continue;
      const gone = newB < 1;
      let label = REACTION_LABELS[oldA + "|" + (gone ? null : newA)];
      if (!label && newA === "water" && oldA !== null && oldA !== undefined && oldA !== "water") label = ["water", oldA, REACTION_SPREAD_RESULT];
      if (!label) continue;
      const key = label.join("|");
      if (!found.has(key)) found.set(key, { label, cells: [], pieces: new Set() });
      const g = found.get(key);
      g.cells.push([gx, gy]); g.pieces.add(oldB >= 1 ? oldB : newB);
    }
    const groups = [];
    for (const { label: [a, b, result], cells, pieces } of found.values()) {
      const [nameA, colorA] = attrInfo(a), [nameB, colorB] = attrInfo(b);
      const count = pieces.size, tail = ` → ${result}` + (count > 1 ? ` ×${count}` : "");
      const xs = cells.map(([gx]) => left + (gx + 0.5) * cellSize), ys = cells.map(([, gy]) => top + gy * cellSize);
      groups.push({ parts: [[nameA, colorA], ["×", REACTION_TEXT_COLOR], [nameB, colorB], [tail, REACTION_TEXT_COLOR]], cells,
        x: xs.reduce((s, v) => s + v, 0) / xs.length, y: Math.min(...ys) - 6, cy: ys.reduce((s, v) => s + v, 0) / ys.length + cellSize / 2,
        color: colorB || "#ffffff", cell: cellSize, left, top });
    }
    return groups;
  }
  FX.onReactionSteps = function (before, steps, attrInfo, cellSize, left, top) {
    if (!steps.length) return;
    FX.cue("reaction");
    const staged = [];
    let prev = before;
    for (const cur of steps) { const groups = reactionGroups(prev, cur, attrInfo, cellSize, left, top); if (groups.length) staged.push({ board: cur, groups }); prev = cur; }
    if (!staged.length) return;
    const canFreeze = reaction === null && reactionSince >= REACTION_GRACE_FRAMES && !FX.victoryPending() && (staged.length >= 2 || REACTION_FREEZE_SINGLE);
    if (canFreeze) { reaction = { steps: staged, age: 0, shown: -1 }; startReactionStep(0); }
    else for (const st of staged) for (const g of st.groups) reactionMarks.push(Object.assign({}, g, { age: 0, life: REACTION_LABEL_LIFE }));
  };
  function startReactionStep(i) {
    reaction.shown = i;
    for (const g of reaction.steps[i].groups) reactionMarks.push(Object.assign({}, g, { age: 0, life: REACTION_STEP_FRAMES + REACTION_GAP_FRAMES + 12 }));
    FX.shake(REACTION_SHAKE_PX, 6);
  }
  function endReaction() { reaction = null; reactionSince = 0; }
  function updateReaction() {
    for (const m of reactionMarks) m.age += 1;
    reactionMarks = reactionMarks.filter(m => m.age < m.life);
    if (reaction === null) { reactionSince += 1; return; }
    reaction.age += 1;
    const i = Math.floor(reaction.age / (REACTION_STEP_FRAMES + REACTION_GAP_FRAMES));
    if (i >= reaction.steps.length) endReaction();
    else if (i !== reaction.shown) startReactionStep(i);
  }
  // 再生中に見せる盤面 [blockMap, attrMap](再生中でなければ null)
  FX.reactionDisplay = () => (reaction === null ? null : reaction.steps[reaction.shown].board);
  function measureLabel(text, px) {
    const approx = [...text].reduce((s, ch) => s + (ch.codePointAt(0) > 0x2E80 ? px : px * 0.55), 0);
    return Math.max(TK.measure([REACTION_LABEL_FONT, -px, "bold"], text), approx * 0.8);
  }
  FX.worldExtras.push(function drawReactionMarks() {
    for (const m of reactionMarks) {
      const age = m.age, life = m.life, fade = Math.max(0, 1 - Math.max(0, age - life * 0.6) / (life * 0.4));
      const cs = m.cell, left = m.left, top = m.top;
      if (age < REACTION_STEP_FRAMES) {
        const col = mix(m.color, "#ffffff", 0.5 * (1 - age / REACTION_STEP_FRAMES));
        for (const [gx, gy] of m.cells) { const x0 = left + gx * cs, y0 = top + gy * cs; TK.rect(x0 + 2, y0 + 2, x0 + cs - 2, y0 + cs - 2, { outline: col, width: REACTION_CELL_OUTLINE }); }
      }
      if (age < REACTION_RING_FRAMES) {
        const t = age / REACTION_RING_FRAMES, r = REACTION_RING_R[0] + (REACTION_RING_R[1] - REACTION_RING_R[0]) * easeOut(t);
        TK.oval(m.x - r, m.cy - r, m.x + r, m.cy + r, { outline: mix(m.color, BG, t), width: 3 });
      }
      const px = REACTION_LABEL_PX, y = m.y - REACTION_LABEL_RISE * easeOut(Math.min(1, age / 12));
      const widths = m.parts.map(([t]) => measureLabel(t, px));
      let x = m.x - widths.reduce((s, v) => s + v, 0) / 2;
      m.parts.forEach(([text, color], i) => {
        const font = [REACTION_LABEL_FONT, -px, "bold"];
        TK.text(x + 2, y + 2, { text, anchor: "w", fill: mix(BG, REACTION_SHADOW_COLOR, fade), font });
        TK.text(x, y, { text, anchor: "w", fill: mix(BG, color || REACTION_TEXT_COLOR, fade), font });
        x += widths[i];
      });
    }
  });

  // ============================================================
  // [83] W. 60Fの水の中 / A. 90Fの属性の粒
  // ============================================================
  FX.updateWater = function (playerX, playerY, halfH, flowDown, shifting) {
    if (shifting && water.wasShifting === false && water.shift <= 0) { water.shift = WATER_SHIFT_FRAMES; FX.cue("water_flow"); }
    water.wasShifting = shifting; water.flow = flowDown;
    if (FX.frame >= water.nextBreath) {
      water.nextBreath = FX.frame + rng.randint(...WATER_BREATH_EVERY);
      const n = rng.randint(...WATER_BREATH_COUNT);
      for (let i = 0; i < n; i++) {
        const push = flowDown ? WATER_FLOW_PUSH : -WATER_FLOW_PUSH;
        water.bubbles.push({ x: playerX + between(-6, 10), y: playerY - halfH + 10, vy: -WATER_BUBBLE_RISE * between(0.7, 1.3) + push * between(0.3, 0.6),
          r: between(...WATER_BUBBLE_R), phase: between(0, 60), age: 0, life: rng.randint(...WATER_BUBBLE_LIFE) });
      }
      FX.capList(water.bubbles, WATER_BUBBLE_MAX);
    }
  };
  FX.drawWater = function (isBoss60) {
    if (!isBoss60) { water.bubbles = []; water.flow = null; return; }
    const fr = FX.frame + FX.alpha;
    if (water.flow) {
      if (water.streaks === null) { water.streaks = []; for (let i = 0; i < WATER_DOWN_STREAKS; i++) water.streaks.push([between(GAME_LEFT + 15, GAME_RIGHT - 15), between(...WATER_DOWN_SPEED), between(0, GAME_BOTTOM - GAME_TOP)]); }
      const span = GAME_BOTTOM - GAME_TOP + WATER_DOWN_LEN;
      water.streaks.forEach(([x, sp, off], i) => {
        const y = GAME_TOP + ((off + fr * sp) % span) - WATER_DOWN_LEN, sx = x + Math.sin(fr * 0.04 + i) * 6;
        TK.line([sx, Math.max(GAME_TOP, y), sx, Math.min(GAME_BOTTOM, y + WATER_DOWN_LEN)], { fill: WATER_DOWN_COLOR, width: 2 });
      });
    }
    if (water.shift > 0) {
      const k = 1 - water.shift / WATER_SHIFT_FRAMES, cx = (GAME_LEFT + GAME_RIGHT) / 2, cy = (GAME_TOP + GAME_BOTTOM) / 2;
      for (let j = 0; j < 3; j++) {
        const kk = k - j * 0.18;
        if (kk <= 0) continue;
        const rx = 40 + (GAME_RIGHT - GAME_LEFT) * 0.55 * easeOut(kk), ry = rx * 0.45;
        TK.oval(cx - rx, cy - ry, cx + rx, cy + ry, { outline: mix(WATER_SHIFT_COLOR, "#001a2a", kk), width: 3 });
      }
    }
    for (const b of water.bubbles) {
      const t = 1 - b.age / b.life, r = b.r, col = mix("#001a2a", WATER_BUBBLE_COLOR, Math.min(1, t * 1.5)), y = b.y + b.vy * FX.alpha;
      TK.oval(b.x - r, y - r, b.x + r, y + r, { outline: col, width: 2 });
      TK.oval(b.x - r * 0.45, y - r * 0.55, b.x - r * 0.05, y - r * 0.15, { fill: col, outline: "" });
    }
  };
  FX.updateAura = function (px, py, halfW, halfH, attrIds) {
    attrIds.forEach((attr, i) => {
      const style = AURA_STYLES[attr];
      if (!style || (FX.frame + i) % AURA_EVERY) return;
      const [colors, where, vx, vy, g, life, size, shape] = style;
      for (let n = 0; n < (AURA_PER_SPAWN[attr] || 1); n++) {
        let x, y;
        if (where === "edge") { const side = rng.choice([-1, 1]); x = px + side * (halfW + between(0, 6)); y = py + between(-halfH, halfH); }
        else { x = px + between(-halfW, halfW); y = py + between(-halfH * 0.6, halfH * 0.8); }
        aura.push({ x, y, vx: between(...vx), vy: between(...vy), g, age: 0, life: rng.randint(...life), size: between(...size), color: rng.choice(colors), shape, dir: rng.choice([-1, 1]) });
      }
    });
    FX.capList(aura, AURA_MAX);
  };
  FX.drawAura = function () {
    for (const p of aura) {
      const t = 1 - p.age / p.life, col = mix(BG, p.color, 0.25 + 0.75 * t);
      const x = p.x + p.vx * FX.alpha, y = p.y + p.vy * FX.alpha, s = p.size * (0.5 + 0.5 * t);
      if (p.shape === "square") TK.rect(x - s / 2, y - s / 2, x + s / 2, y + s / 2, { fill: col, outline: "" });
      else if (p.shape === "drop") TK.polygon([x, y - s, x + s * 0.6, y + s * 0.3, x, y + s * 0.7, x - s * 0.6, y + s * 0.3], { fill: col, outline: "" });
      else if (p.shape === "bubble") TK.oval(x - s / 2, y - s / 2, x + s / 2, y + s / 2, { outline: col, width: 2 });
      else { const d = p.dir; TK.line([x, y - s / 2, x + d * s * 0.4, y - s * 0.1, x - d * s * 0.1, y + s * 0.1, x + d * s * 0.3, y + s / 2], { fill: col, width: 2 }); }
    }
  };

  // ============================================================
  // [91] 撃破後にハートが1つずつ満ちる
  // ============================================================
  FX.prepareHeal = function (fromHp, toHp, positions) {
    heal = fromHp >= toHp ? null : { from: fromHp, to: toHp, positions: positions.slice(), age: null };
  };
  FX.beginHeal = function () { if (heal !== null && heal.age === null) { heal.age = 0; FX.cue("heal"); } };
  function healFilled(h) {
    if (h.age === null) return h.from;
    const first = Math.floor(h.from), st = Math.floor(h.age / HEAL_STEP_FRAMES);
    return Math.min(h.to, st >= 0 ? Math.max(h.from, first + st + 1) : h.from);
  }
  function updateHeal() {
    if (heal !== null && heal.age !== null) {
      const before = healFilled(heal);
      heal.age += 1;
      if (healFilled(heal) > before) FX.cue("heal");
      const first = Math.floor(heal.from), doneAt = (Math.ceil(heal.to) - first) * HEAL_STEP_FRAMES + HEAL_TEXT_HOLD;
      if (heal.age > doneAt) heal = null;
    }
  }
  FX.healDisplayHp = (actual) => (heal === null ? actual : Math.min(actual, healFilled(heal)));
  FX.healHeartScale = function (index) {
    if (heal === null || heal.age === null) return 1;
    const first = Math.floor(heal.from), k = heal.age - (index - first) * HEAL_STEP_FRAMES;
    if (index < first || k < 0 || k >= HEAL_POP_FRAMES) return 1;
    return 1 + HEAL_POP_SCALE * Math.sin(Math.PI * k / HEAL_POP_FRAMES);
  };
  function star(x, y, r, color, width = 2) {
    TK.line([x - r, y, x + r, y], { fill: color, width }); TK.line([x, y - r, x, y + r], { fill: color, width });
    const d = r * 0.45; TK.line([x - d, y - d, x + d, y + d], { fill: color, width: 1 }); TK.line([x - d, y + d, x + d, y - d], { fill: color, width: 1 });
  }
  FX.drawHeal = function () {
    const h = heal;
    if (h === null || h.age === null) return;
    const first = Math.floor(h.from), last = Math.ceil(h.to) - 1;
    for (let i = first; i <= last; i++) {
      if (i >= h.positions.length) break;
      const k = h.age - (i - first) * HEAL_STEP_FRAMES;
      if (k >= 0 && k < HEAL_SPARK_LIFE) {
        const [cx, cy] = h.positions[i], t = k / HEAL_SPARK_LIFE, col = mix(HEAL_SPARK_COLOR, BG, t);
        for (let j = 0; j < HEAL_SPARKLES; j++) {
          const ang = TAU * j / HEAL_SPARKLES + i, d = 14 + HEAL_SPARK_DIST * easeOut(t);
          star(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, 5 * (1 - t) + 1, col, 2);
        }
      }
    }
    if (h.positions.length) {
      const k = h.age, fadeIn = Math.min(1, k / 8), n = Math.min(5, h.positions.length);
      const cx = h.positions.slice(0, 5).reduce((s, p) => s + p[0], 0) / n;
      const cy = h.positions[0][1] + HEAL_TEXT_DY - 10 * (1 - easeOut(Math.min(1, k / 12)));
      TK.text(cx, cy, { text: HEAL_TEXT, fill: mix(BG, HEAL_TEXT_COLOR, fadeIn), font: ["Arial", -HEAL_TEXT_PX, "bold"] });
    }
  };
})();
