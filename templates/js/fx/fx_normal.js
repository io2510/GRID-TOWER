// ============================================================
// 通常フロアの演出 ― 本家 effects.py の A/B/C/1/1-1〜1-6/[83] の移植
//   A. 消える行の点滅      B. 行が消えるときの破片     C. コンボの背景表示・+1F・コンボ切れ間近
//   1. ヒットストップのシルエットと火花   1-2. 画面のふちの赤・ハートが割れる・残りHP1の脈
//   1-3. ハードドロップの残像と砂ぼこり   1-4. ビームの火花
//   [83] G. ゲームオーバー  L. 着地の砂ぼこり  R. レアブロック  S. SAVED
// 数値はすべて本家と同じ(時間はゲームのステップ数)。描くときは FX.alpha で次のステップとの間を補う。
// ============================================================
(function () {
  "use strict";
  const BG = FX.BG_COLOR;
  const mix = FX.mixColor;
  const rng = FX.rng;
  const easeOut = FX.easeOut;
  const between = (a, b) => rng.uniform(a, b);
  const lerpPos = (x, vx) => x + vx * FX.alpha;   // 次のステップまでの間を補う(速さ × 進み具合)

  // ---------------- 定数(本家と同じ値) ----------------
  // A. 消える行の点滅
  const LINE_FLASH_COLOR = "#ffffff", LINE_FLASH_BLINK_FRAMES = 4;
  const LINE_FLASH_WAIT_LOW = 0.30, LINE_FLASH_WAIT_HIGH = 0.65, LINE_FLASH_HEAD_START = 0.60, LINE_FLASH_HEAD_END = 1.00;
  // B. 破片
  const SHARD_PER_CELL = 2, SHARD_MAX = 120, SHARD_SPEED_X = [2.0, 9.0], SHARD_SPEED_Y = [-14.0, -6.0], SHARD_GRAVITY = 0.65;
  const SHARD_LIFE = [34, 54], SHARD_SIZE = [13.0, 21.0], SHARD_SPIN = [-0.35, 0.35];
  const SHARD_WHITE_START = 0.55, SHARD_WHITE_END = 0.0, SHARD_OUTLINE_DARK = 0.45;
  // C. コンボの背景
  const COMBO_BG_MIN_COMBO = 2, COMBO_BG_NUM_PX = 300, COMBO_BG_LABEL_PX = 100;
  const COMBO_BG_MAX_WIDTH = (GAME_RIGHT - GAME_LEFT) - 40;
  const COMBO_BG_CENTER_X = Math.floor((GAME_LEFT + GAME_RIGHT) / 2);
  const COMBO_BG_NUM_Y = Math.floor((GAME_TOP + GAME_BOTTOM) / 2) - 60, COMBO_BG_LABEL_Y = Math.floor((GAME_TOP + GAME_BOTTOM) / 2) + 150;
  const COMBO_BG_HUE = 25, COMBO_BG_SAT = 85, COMBO_BG_LIGHT = 45, COMBO_BG_ALPHA = 0.40, COMBO_BG_ALPHA_POP = 0.85;
  const COMBO_BG_POP_FRAMES = 14, COMBO_BG_POP_SCALE = 1.20, COMBO_BG_FADE_FRAMES = 30;
  const COMBO_WARN_FRAMES = 60, COMBO_WARN_PERIOD_SLOW = 8, COMBO_WARN_PERIOD_FAST = 3, COMBO_WARN_DIM = 0.25;
  const COMBO_FLOOR_FLASH_FRAMES = 30, COMBO_FLOOR_FLASH_WHITE = 0.75, COMBO_FLOOR_TEXT = "+1F", COMBO_FLOOR_TEXT_PX = 90;
  const COMBO_FLOOR_TEXT_COLOR = "#ffee66", COMBO_FLOOR_TEXT_Y = Math.floor((GAME_TOP + GAME_BOTTOM) / 2) - 250, COMBO_FLOOR_TEXT_RISE = 90;
  const comboFont = (px) => ["Arial", -Math.trunc(px), "bold"];
  // 1. ヒットストップ
  const HIT_SILHOUETTE_COLORS = ["#ffffff", "#ff5555"], HIT_SILHOUETTE_BLINK = 2, HIT_SILHOUETTE_GROW = 4;
  const HIT_SPARK_COUNT = 10, HIT_SPARK_INNER = 26, HIT_SPARK_REACH = 70, HIT_SPARK_LENGTH = 26, HIT_SPARK_WIDTH = 4;
  const HIT_SPARK_COLOR = "#ffffff", HIT_SPARK_COLOR_END = "#ff3333";
  // 1-2. 赤い光・ハート
  const RED_FLASH_COLOR = "#ff2020", RED_FLASH_FRAMES = 32, RED_FLASH_DOT_STRENGTH = 0.45, RED_FLASH_DOT_FRAMES = 18;
  const EDGE_BAND_PX = 10, EDGE_BANDS = [1.0, 0.7, 0.45, 0.2], EDGE_BORDER_WIDTH = 6;
  const HEART_CRACK_FRAMES = 8, HEART_BREAK_FRAMES = 40, HEART_BREAK_COLOR = "#ff3333", HEART_CRACK_COLOR = "#ffffff";
  const HEART_HALF_VX = 2.2, HEART_HALF_VY = -3.5, HEART_HALF_GRAVITY = 0.45, HEART_HALF_SPIN = 0.09;
  const LOW_HP_THRESHOLD = 1.0, LOW_HP_PULSE_PERIOD = 50, LOW_HP_HEART_SCALE = 0.18, LOW_HP_EDGE_STRENGTH = 0.35;
  // 1-3. ハードドロップ
  const DROP_TRAIL_FRAMES = 8, DROP_TRAIL_WHITE = 0.5, DROP_TRAIL_ALPHA = 0.55, DROP_TRAIL_INSET = 6;
  const DROP_DUST_PER_CELL = 3, DROP_DUST_MAX = 60, DROP_DUST_SPEED_X = [1.0, 4.5], DROP_DUST_SPEED_Y = [-2.5, -0.5];
  const DROP_DUST_GRAVITY = 0.15, DROP_DUST_LIFE = [16, 26], DROP_DUST_SIZE = [4.0, 8.0], DROP_DUST_COLOR = "#d8d8e8";
  const DROP_SHAKE_PX = 5, DROP_SHAKE_FRAMES = 8, DROP_SHAKE_FULL_ROWS = 23, DROP_SHAKE_MIN_PX = 0.5;
  // 1-4. ビーム
  const BEAM_SHAKE_PX = 10, BEAM_SHAKE_FRAMES = 16, BEAM_SPARK_COUNT = 28, BEAM_SPARK_MAX = 120, BEAM_SPARK_MIN_PER_BAND = 8;
  const BEAM_SPARK_COLORS = ["#ffffff", "#ffdd55", "#ff6622"], BEAM_SPARK_SPEED_X = [3.0, 10.0], BEAM_SPARK_SPEED_Y = [-4.0, 2.0];
  const BEAM_SPARK_GRAVITY = 0.35, BEAM_SPARK_LIFE = [14, 28], BEAM_SPARK_LENGTH = 3.0, BEAM_SPARK_WIDTH = 4;
  // [83] G. ゲームオーバー
  const GO_BLINK_FRAMES = 18, GO_PLAYER_JUMP_VY = -11.0, GO_PLAYER_GRAVITY = 0.7, GO_GRAY_FRAMES = 36;
  const GO_CRUMBLE_AT = 30, GO_CRUMBLE_STAGGER = 40, GO_CRUMBLE_GRAVITY = 0.55, GO_DARK_AT = 70, GO_DARK_FRAMES = 40;
  const GO_TEXT_AT = 100, GO_TEXT_DROP = 14, GO_TEXT_SHAKE = 10, GO_END = 150, GO_MAX_DRAWN = 220;
  const GO_BG_COLOR = "#0d0000", GO_TEXT = "GAME OVER", GO_TEXT_COLOR = "#ff2200", GO_TEXT_FONT = ["Arial", 80, "bold"];
  const GO_DARK_STIPPLES = ["gray12", "gray25", "gray50", "gray75"];
  const PLAYER_FILL = "#90ee90";   // lightgreen
  // [83] L. 着地
  const LAND_MIN_SPEED = 5.0, LAND_FULL_SPEED = 22.0, LAND_COUNT = [5, 18], LAND_SPEED_X = [1.0, 5.5], LAND_SPEED_Y = [-2.2, -0.4];
  const LAND_GRAVITY = 0.12, LAND_LIFE = [14, 26], LAND_SIZE = [4.0, 9.0], LAND_COLOR = "#cfcfe0", LAND_MAX = 50;
  // [83] R. レアブロック
  const RARE_FLASH_FRAMES = 24, RARE_RING_FRAMES = 22, RARE_RING_R = [20.0, 110.0], RARE_TEXT = "RARE!", RARE_TEXT_PX = 34;
  const RARE_TEXT_COLOR = "#ffe14d", RARE_TEXT_FRAMES = 50, RARE_TEXT_RISE = 40, RARE_TWINKLE_EVERY = 5, RARE_TWINKLE_LIFE = 16;
  const RARE_TWINKLE_SIZE = 9, RARE_TWINKLE_COLORS = ["#ffffff", "#fff3a0", "#bff4ff"], RARE_TWINKLE_MAX = 30;
  // [83] S. SAVED
  const SAVED_FRAMES = 130, SAVED_IN = 12, SAVED_OUT = 24, SAVED_CENTER = [320, 1000], SAVED_W = 300, SAVED_H = 56;
  const SAVED_COLOR = "#66ff99", SAVED_BG = "#0f2a1c", SAVED_TEXT_PX = 26;

  // ---------------- 状態 ----------------
  let shards = [], trails = [], dust = [], beamSparks = [], hearts = [], land = [];
  const comboBg = { visible: false, shown: 0, popLeft: 0, fadeLeft: null, timer: 0, floorLeft: 0 };
  let lowHp = false;
  const rareStates = new Map();   // key(null = 本編の盤面 / 100Fは盤面の名前) → 状態
  const saved = { left: 0, floor: 0, known: null };
  let go = null;   // ゲームオーバーの演出

  function rareState(key) {
    const k = key == null ? "_main" : key;
    if (!rareStates.has(k)) rareStates.set(k, { flash: 0, text: 0, pos: null, twinkles: [], lastFrame: -1 });
    return rareStates.get(k);
  }
  function comboReset() { Object.assign(comboBg, { visible: false, shown: 0, popLeft: 0, fadeLeft: null, timer: 0, floorLeft: 0 }); }

  FX.addPart({
    reset() {
      shards = []; trails = []; dust = []; beamSparks = []; hearts = []; land = [];
      comboReset(); lowHp = false; rareStates.clear();
      saved.left = 0; saved.floor = 0; saved.known = null; go = null;
    },
    update(args) {
      // コンボの背景(本家 _ComboBg.update)
      const cb = comboBg;
      cb.timer = args.comboTimer || 0;
      if (cb.floorLeft > 0) cb.floorLeft -= 1;
      if (!args.comboEnabled) { comboReset(); }
      else {
        if (cb.popLeft > 0) cb.popLeft -= 1;
        const cc = args.comboCount || 0;
        if (cc >= COMBO_BG_MIN_COMBO) {
          if (cc > cb.shown || !cb.visible || cb.fadeLeft !== null) cb.popLeft = COMBO_BG_POP_FRAMES;
          cb.shown = cc; cb.visible = true; cb.fadeLeft = null;
        } else if (cb.visible) {
          if (cb.fadeLeft === null) cb.fadeLeft = COMBO_BG_FADE_FRAMES;
          else { cb.fadeLeft -= 1; if (cb.fadeLeft <= 0) comboReset(); }
        }
      }
      // 破片
      shards = shards.filter(s => {
        s.x += s.vx; s.y += s.vy; s.vy += SHARD_GRAVITY; s.ang += s.spin; s.left -= 1;
        return !(s.left <= 0 || s.y > GAME_BOTTOM || s.x < GAME_LEFT || s.x > GAME_RIGHT);
      });
      lowHp = args.hp != null && args.hp > 0 && args.hp <= LOW_HP_THRESHOLD;
      for (const h of hearts) h.age += 1;
      hearts = hearts.filter(h => h.age < HEART_CRACK_FRAMES + HEART_BREAK_FRAMES);
      for (const tr of trails) tr.left -= 1;
      trails = trails.filter(tr => tr.left > 0);
      dust = dust.filter(d => { d.x += d.vx; d.y += d.vy; d.vy += DROP_DUST_GRAVITY; d.vx *= 0.94; d.left -= 1; return d.left > 0; });
      beamSparks = beamSparks.filter(sp => { sp.x += sp.vx; sp.y += sp.vy; sp.vy += BEAM_SPARK_GRAVITY; sp.left -= 1; return sp.left > 0; });
      land = land.filter(d => { d.x += d.vx; d.y += d.vy; d.vy += d.g; d.left -= 1; return d.left > 0; });
      for (const st of rareStates.values()) {
        if (st.flash > 0) st.flash -= 1;
        if (st.text > 0) st.text -= 1;
        for (const t of st.twinkles) t.left -= 1;
        st.twinkles = st.twinkles.filter(t => t.left > 0);
      }
      if (saved.left > 0) saved.left -= 1;
    },
    skip() { },
  });

  // ============================================================
  // A. 消える行の点滅
  // ============================================================
  FX.lineFlashRows = function (queue, timer, interval) {
    const rows = new Map();
    if (!queue.length) return rows;
    const blinkOn = Math.floor(FX.frame / LINE_FLASH_BLINK_FRAMES) % 2 === 0;
    const wait = blinkOn ? LINE_FLASH_WAIT_HIGH : LINE_FLASH_WAIT_LOW;
    for (const r of queue.slice(1)) rows.set(r, wait);
    const progress = Math.min(1, timer / Math.max(1, interval - 1));
    rows.set(queue[0], LINE_FLASH_HEAD_START + (LINE_FLASH_HEAD_END - LINE_FLASH_HEAD_START) * progress);
    return rows;
  };
  FX.flashCellColors = (fill, outline, amount) => [mix(fill, LINE_FLASH_COLOR, amount), mix(outline, LINE_FLASH_COLOR, amount)];

  // ============================================================
  // B. 行が消えるときの破片
  // ============================================================
  FX.onRowCleared = function (row, colors, cellSize, left, top, cueName = "line_clear") {
    FX.cue(cueName);
    const width = colors.length, centerCol = (width - 1) / 2;
    const cy = top + row * cellSize + cellSize / 2;
    colors.forEach((color, col) => {
      if (color == null) return;
      const cx = left + col * cellSize + cellSize / 2;
      const offset = (col - centerCol) / Math.max(1, centerCol);
      for (let i = 0; i < SHARD_PER_CELL; i++) {
        const dir = offset > 0 ? 1 : offset < 0 ? -1 : rng.choice([-1, 1]);
        let vx = dir * between(...SHARD_SPEED_X) * (0.5 + 0.5 * Math.abs(offset));
        vx += between(-1, 1);
        const vy = between(...SHARD_SPEED_Y);
        const life = rng.randint(...SHARD_LIFE);
        shards.push({ x: cx + between(-cellSize / 3, cellSize / 3), y: cy + between(-cellSize / 3, cellSize / 3), vx, vy,
          ang: between(0, Math.PI), spin: between(...SHARD_SPIN), size: between(...SHARD_SIZE), left: life, life, color });
      }
    });
    FX.capList(shards, SHARD_MAX);
  };
  FX.drawShards = function () {
    for (const s of shards) {
      const t = 1 - (s.left - FX.alpha) / s.life;
      const half = s.size * (1 - 0.6 * t) / 2;
      const ang = s.ang + s.spin * FX.alpha;
      const ca = Math.cos(ang) * half, sa = Math.sin(ang) * half;
      const x = lerpPos(s.x, s.vx), y = lerpPos(s.y, s.vy);
      const bright = FX.brightenColor(s.color);
      const fill = mix(bright, "#ffffff", SHARD_WHITE_START + (SHARD_WHITE_END - SHARD_WHITE_START) * t);
      TK.polygon([x + ca - sa, y + sa + ca, x - ca - sa, y - sa + ca, x - ca + sa, y - sa - ca, x + ca + sa, y + sa - ca],
        { fill, outline: FX.scaleColor(bright, SHARD_OUTLINE_DARK), width: 2 });
    }
  };

  // ============================================================
  // C. コンボの背景表示(グリッド線より奥) / +1F / コンボ切れ間近の点滅
  // ============================================================
  const fitCache = new Map();
  function fitPx(text, px) {
    const key = text + "|" + px;
    if (fitCache.has(key)) return fitCache.get(key);
    let size = px;
    while (size > 20 && TK.measure(comboFont(size), text) > COMBO_BG_MAX_WIDTH) size -= 6;
    fitCache.set(key, size);
    return size;
  }
  FX.drawComboBg = function () {
    const cb = comboBg;
    if (!cb.visible) return;
    const popT = COMBO_BG_POP_FRAMES > 0 ? cb.popLeft / COMBO_BG_POP_FRAMES : 0;
    let alpha = COMBO_BG_ALPHA + (COMBO_BG_ALPHA_POP - COMBO_BG_ALPHA) * popT;
    const scale = 1 + (COMBO_BG_POP_SCALE - 1) * easeOut(popT);
    let dim = false;
    if (cb.fadeLeft !== null) alpha *= cb.fadeLeft / COMBO_BG_FADE_FRAMES;
    else if (cb.timer < COMBO_WARN_FRAMES) {
      const period = COMBO_WARN_PERIOD_FAST + (COMBO_WARN_PERIOD_SLOW - COMBO_WARN_PERIOD_FAST) * cb.timer / COMBO_WARN_FRAMES;
      dim = Math.floor(FX.frame / Math.max(1, Math.trunc(period))) % 2 === 1;
    }
    if (alpha <= 0.01) return;
    let color = FX.hslaOnBg(COMBO_BG_HUE, COMBO_BG_SAT, COMBO_BG_LIGHT, alpha);
    if (cb.floorLeft > 0) color = mix(color, "#ffffff", COMBO_FLOOR_FLASH_WHITE * cb.floorLeft / COMBO_FLOOR_FLASH_FRAMES);
    if (dim) color = mix(BG, color, COMBO_WARN_DIM);
    const numText = String(cb.shown);
    const numPx = Math.min(COMBO_BG_NUM_PX * scale, fitPx(numText, Math.trunc(COMBO_BG_NUM_PX * COMBO_BG_POP_SCALE)));
    const labelPx = COMBO_BG_LABEL_PX * (1 + (scale - 1) * 0.5);
    TK.text(COMBO_BG_CENTER_X, COMBO_BG_NUM_Y, { text: numText, fill: color, font: comboFont(numPx), justify: "center" });
    TK.text(COMBO_BG_CENTER_X, COMBO_BG_LABEL_Y, { text: "COMBO", fill: color, font: comboFont(labelPx), justify: "center" });
  };
  FX.onComboFloorUp = function () { comboBg.floorLeft = COMBO_FLOOR_FLASH_FRAMES; FX.cue("floor_up"); };
  function drawComboFront() {
    const cb = comboBg;
    if (cb.floorLeft <= 0) return;
    const t = Math.min(1, 1 - (cb.floorLeft - FX.alpha) / COMBO_FLOOR_FLASH_FRAMES);
    const y = COMBO_FLOOR_TEXT_Y - COMBO_FLOOR_TEXT_RISE * easeOut(t);
    TK.text(COMBO_BG_CENTER_X, y, { text: COMBO_FLOOR_TEXT, fill: mix(COMBO_FLOOR_TEXT_COLOR, BG, t * t), font: comboFont(COMBO_FLOOR_TEXT_PX) });
  }

  // ============================================================
  // 1. 被弾: ヒットストップ・シルエット・火花・赤い光・ハートが割れる
  // ============================================================
  FX.onPlayerHit = function (x, y, halfW, halfH, heartPts, heartCenter) {
    FX.cue("damage");
    FX.hitStop.start(x, y, halfW, halfH, HIT_SPARK_COUNT);
    FX.redFlash(1.0, RED_FLASH_FRAMES);
    if (heartPts && heartCenter) hearts.push({ pts: heartPts.slice(), cx: heartCenter[0], cy: heartCenter[1], age: 0 });
  };
  FX.onAttributeDamage = function (amount) {
    if (amount > 0) { FX.cue("attr_damage"); FX.redFlash(RED_FLASH_DOT_STRENGTH, RED_FLASH_DOT_FRAMES); }
  };
  FX.hidePlayerHooks = FX.hidePlayerHooks || [];
  FX.hidePlayer = function () {
    if (FX.hitStop.left > 0) return true;
    for (const f of FX.hidePlayerHooks) if (f()) return true;
    return false;
  };
  FX.drawHitOverlay = function () {
    const hs = FX.hitStop;
    if (hs.left <= 0) return;
    const t = 1 - hs.left / FX.HITSTOP_FRAMES;
    const blink = Math.floor(hs.left / HIT_SILHOUETTE_BLINK) % HIT_SILHOUETTE_COLORS.length;
    const color = HIT_SILHOUETTE_COLORS[blink];
    const g = HIT_SILHOUETTE_GROW;
    // [本家104] 自機の形の白・赤のシルエット(絵が無い時だけ四角)
    if (!PSPRITE.drawFx(TK.ctx, hs.x, hs.y, hs.halfH, 1, 1, ["_white", "_red"][blink % 2]))
      TK.rect(hs.x - hs.halfW - g, hs.y - hs.halfH - g, hs.x + hs.halfW + g, hs.y + hs.halfH + g, { fill: color, outline: "#ffffff", width: 2 });
    const reach = HIT_SPARK_INNER + HIT_SPARK_REACH * easeOut(t);
    const length = HIT_SPARK_LENGTH * (1 - t * 0.6);
    const sc = mix(HIT_SPARK_COLOR, HIT_SPARK_COLOR_END, t);
    for (const a of hs.angles) {
      const ca = Math.cos(a), sa = Math.sin(a);
      TK.line([hs.x + ca * reach, hs.y + sa * reach, hs.x + ca * (reach + length), hs.y + sa * (reach + length)],
        { fill: sc, width: HIT_SPARK_WIDTH, capstyle: "round" });
    }
  };
  const lowHpWave = () => 0.5 + 0.5 * Math.sin(2 * Math.PI * FX.frame / LOW_HP_PULSE_PERIOD);
  FX.heartPulseScale = () => (lowHp ? 1 + LOW_HP_HEART_SCALE * lowHpWave() : 1);
  FX.drawScreenOverlay = function (w, h, playRect) {
    let strength = FX.redLevel();
    if (lowHp) strength = Math.max(strength, LOW_HP_EDGE_STRENGTH * lowHpWave());
    if (strength <= 0.02) return;
    EDGE_BANDS.forEach((k, i) => {
      const color = mix(BG, RED_FLASH_COLOR, strength * k);
      const a = i * EDGE_BAND_PX, b = (i + 1) * EDGE_BAND_PX;
      for (const [x0, y0, x1, y1] of [[0, a, w, b], [0, h - b, w, h - a], [a, b, b, h - b], [w - b, b, w - a, h - b]]) {
        TK.rect(x0, y0, x1, y1, { fill: color, outline: "" });
      }
    });
    const width = 2 + (EDGE_BORDER_WIDTH - 2) * strength;
    const r = playRect || [GAME_LEFT, GAME_TOP, GAME_RIGHT, GAME_BOTTOM];
    TK.rect(r[0], r[1], r[2], r[3], { outline: mix("#ffffff", RED_FLASH_COLOR, strength), width });
  };
  function clipX(points, x0, keepLeft) {
    const inside = keepLeft ? (p) => p[0] <= x0 : (p) => p[0] >= x0;
    const out = [], n = points.length;
    for (let i = 0; i < n; i++) {
      const cur = points[i], prev = points[(i - 1 + n) % n];
      if (inside(cur)) {
        if (!inside(prev)) { const t = (x0 - prev[0]) / (cur[0] - prev[0]); out.push([x0, prev[1] + (cur[1] - prev[1]) * t]); }
        out.push(cur);
      } else if (inside(prev)) { const t = (x0 - prev[0]) / (cur[0] - prev[0]); out.push([x0, prev[1] + (cur[1] - prev[1]) * t]); }
    }
    return out;
  }
  FX.clipX = clipX;
  FX.drawHeartBreaks = function () {
    for (const h of hearts) {
      const { cx, cy, pts } = h;
      if (h.age < HEART_CRACK_FRAMES) {
        TK.polygon(pts.flat(), { fill: HEART_BREAK_COLOR, outline: "" });
        const ys = pts.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), st = (y1 - y0) / 5;
        TK.line([cx, y0 + 2, cx - 5, y0 + st, cx + 4, y0 + 2 * st, cx - 4, y0 + 3 * st, cx + 3, y0 + 4 * st, cx, y1 - 2], { fill: HEART_CRACK_COLOR, width: 3 });
        continue;
      }
      const k = h.age - HEART_CRACK_FRAMES + FX.alpha;
      const color = mix(HEART_BREAK_COLOR, BG, Math.min(1, k / HEART_BREAK_FRAMES));
      for (const [side, keepLeft] of [[-1, true], [1, false]]) {
        const half = clipX(pts, cx, keepLeft);
        if (half.length < 3) continue;
        const ang = side * HEART_HALF_SPIN * k, ca = Math.cos(ang), sa = Math.sin(ang);
        const dx = side * HEART_HALF_VX * k, dy = HEART_HALF_VY * k + 0.5 * HEART_HALF_GRAVITY * k * k;
        const flat = [];
        for (const [px, py] of half) { const rx = px - cx, ry = py - cy; flat.push(cx + rx * ca - ry * sa + dx, cy + rx * sa + ry * ca + dy); }
        TK.polygon(flat, { fill: color, outline: "" });
      }
    }
  };

  // ============================================================
  // 1-3. ハードドロップの着地 / 1-4. ビームの発射
  // ============================================================
  FX.onHardDrop = function (beforeCells, afterCells, color, cellSize, left, top, upward = false, shakeScreen = true) {
    if (!afterCells.length) return;
    FX.cue(shakeScreen ? "harddrop" : "harddrop_cpu");
    const minY = (cells) => Math.min(...cells.map(c => c[1]));
    const rows = Math.abs(minY(afterCells) - minY(beforeCells));
    const bright = FX.brightenColor(color);
    const cols = [...new Set(afterCells.map(c => c[0]))].sort((a, b) => a - b);
    for (const gx of cols) {
      const bYs = beforeCells.filter(c => c[0] === gx).map(c => c[1]);
      const aYs = afterCells.filter(c => c[0] === gx).map(c => c[1]);
      if (!bYs.length || !aYs.length) continue;
      const x0 = left + gx * cellSize + DROP_TRAIL_INSET, x1 = left + (gx + 1) * cellSize - DROP_TRAIL_INSET;
      if (rows >= 1) {
        let y0, y1;
        if (upward) { y0 = top + (Math.max(...aYs) + 1) * cellSize; y1 = top + (Math.max(...bYs) + 1) * cellSize; }
        else { y0 = top + Math.min(...bYs) * cellSize; y1 = top + Math.min(...aYs) * cellSize; }
        if (y1 > y0) trails.push({ x0, y0, x1, y1, color: bright, left: DROP_TRAIL_FRAMES });
      }
      const edgeY = top + (upward ? Math.min(...aYs) * cellSize : (Math.max(...aYs) + 1) * cellSize);
      const cx = left + gx * cellSize + cellSize / 2;
      for (let i = 0; i < DROP_DUST_PER_CELL; i++) {
        const dir = rng.choice([-1, 1]);
        const life = rng.randint(...DROP_DUST_LIFE);
        const vy = between(...DROP_DUST_SPEED_Y) * (upward ? -1 : 1);
        dust.push({ x: cx + between(-cellSize / 2, cellSize / 2), y: edgeY, vx: dir * between(...DROP_DUST_SPEED_X), vy, size: between(...DROP_DUST_SIZE), left: life, life });
      }
    }
    FX.capList(dust, DROP_DUST_MAX);
    const px = DROP_SHAKE_PX * Math.min(1, rows / DROP_SHAKE_FULL_ROWS);
    if (shakeScreen && px >= DROP_SHAKE_MIN_PX) FX.shake(px, DROP_SHAKE_FRAMES);
  };
  function spawnBandSparks(vertical, a0, a1, b0, b1, count) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const life = rng.randint(...BEAM_SPARK_LIFE);
      const edge = side < 0 ? a0 : a1, along = between(b0, b1);
      const speed = side * between(...BEAM_SPARK_SPEED_X), cross = between(...BEAM_SPARK_SPEED_Y);
      const color = rng.choice(BEAM_SPARK_COLORS);
      if (vertical) beamSparks.push({ x: edge, y: along, vx: speed, vy: cross, left: life, life, color });
      else beamSparks.push({ x: along, y: edge, vx: cross, vy: speed, left: life, life, color });
    }
  }
  function bands(indices) {
    const result = [];
    for (const i of [...new Set(indices)].sort((a, b) => a - b)) {
      if (result.length && i === result[result.length - 1][1] + 1) result[result.length - 1][1] = i;
      else result.push([i, i]);
    }
    return result;
  }
  FX.onBeamFire = function (col, width, cellSize, left, top, bottom) {
    FX.cue("beam");
    spawnBandSparks(true, left + col * cellSize, left + (col + width) * cellSize, top, bottom, BEAM_SPARK_COUNT);
    FX.capList(beamSparks, BEAM_SPARK_MAX);
    FX.shake(BEAM_SHAKE_PX, BEAM_SHAKE_FRAMES);
  };
  FX.onLaserFire = function (cols, rows, cellSize, left, top, right, bottom) {
    const cb = bands(cols), rb = bands(rows), n = cb.length + rb.length;
    if (n === 0) return;
    FX.cue("laser");
    const per = Math.max(BEAM_SPARK_MIN_PER_BAND, Math.floor(BEAM_SPARK_COUNT / n));
    for (const [c0, c1] of cb) spawnBandSparks(true, left + c0 * cellSize, left + (c1 + 1) * cellSize, top, bottom, per);
    for (const [r0, r1] of rb) spawnBandSparks(false, top + r0 * cellSize, top + (r1 + 1) * cellSize, left, right, per);
    FX.capList(beamSparks, BEAM_SPARK_MAX);
    FX.shake(BEAM_SHAKE_PX, BEAM_SHAKE_FRAMES);
  };

  // 盤面の上に重ねる演出(残像・砂ぼこり・ビームの火花・+1F・着地の砂ぼこり)
  FX.worldExtras = FX.worldExtras || [];   // 後のステップで足す部品(化学反応のラベルなど)
  FX.drawWorldFx = function () {
    for (const tr of trails) {
      const t = Math.max(0, (tr.left - FX.alpha) / DROP_TRAIL_FRAMES);
      let fill = mix(tr.color, "#ffffff", DROP_TRAIL_WHITE * t);
      fill = mix(BG, fill, DROP_TRAIL_ALPHA * t);
      TK.rect(tr.x0, tr.y0, tr.x1, tr.y1, { fill, outline: "" });
    }
    for (const d of dust) {
      const t = Math.max(0, (d.left - FX.alpha) / d.life), half = d.size * (0.4 + 0.6 * t) / 2;
      const x = lerpPos(d.x, d.vx), y = lerpPos(d.y, d.vy);
      TK.rect(x - half, y - half, x + half, y + half, { fill: mix(BG, DROP_DUST_COLOR, t), outline: "" });
    }
    for (const sp of beamSparks) {
      const t = Math.max(0, (sp.left - FX.alpha) / sp.life);
      const x = lerpPos(sp.x, sp.vx), y = lerpPos(sp.y, sp.vy);
      TK.line([x, y, x - sp.vx * BEAM_SPARK_LENGTH, y - sp.vy * BEAM_SPARK_LENGTH], { fill: mix(BG, sp.color, 0.3 + 0.7 * t), width: BEAM_SPARK_WIDTH, capstyle: "round" });
    }
    drawComboFront();
    for (const f of FX.worldExtras) f();
    drawLandDust();
  };

  // ============================================================
  // [83] L. 着地の砂ぼこり
  // ============================================================
  FX.onPlayerLand = function (x, footY, halfW, speed, upward = false, cueName = "land") {
    if (speed < LAND_MIN_SPEED) return;
    FX.cue(cueName);
    const k = Math.min(1, (speed - LAND_MIN_SPEED) / (LAND_FULL_SPEED - LAND_MIN_SPEED));
    const count = Math.round(LAND_COUNT[0] + (LAND_COUNT[1] - LAND_COUNT[0]) * k);
    const flip = upward ? -1 : 1;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sx = side * between(...LAND_SPEED_X) * (0.6 + 0.6 * k);
      const sy = between(...LAND_SPEED_Y) * (0.6 + 0.6 * k) * flip;
      const life = rng.randint(...LAND_LIFE);
      const size = between(...LAND_SIZE) * (0.8 + 0.5 * k);
      land.push({ x: x + side * between(0, halfW), y: footY, vx: sx, vy: sy, size, left: life, life, g: LAND_GRAVITY * flip });
    }
    FX.capList(land, LAND_MAX);
  };
  FX.drawLandDust = () => drawLandDust();   // エンディングでも使う
  function drawLandDust() {
    for (const d of land) {
      const t = Math.max(0, (d.left - FX.alpha) / d.life), h = d.size * (0.4 + 0.6 * t) / 2;
      const x = lerpPos(d.x, d.vx), y = lerpPos(d.y, d.vy);
      TK.oval(x - h, y - h, x + h, y + h, { fill: mix(BG, LAND_COLOR, t), outline: "" });
    }
  }

  // ============================================================
  // [83] R. レアブロック
  // ============================================================
  FX.onRareSpawn = function (key = null) {
    const st = rareState(key);
    st.flash = RARE_FLASH_FRAMES; st.text = RARE_TEXT_FRAMES; st.pos = null;
    FX.cue("rare");
  };
  function star(x, y, r, color, width = 2) {
    TK.line([x - r, y, x + r, y], { fill: color, width });
    TK.line([x, y - r, x, y + r], { fill: color, width });
    const d = r * 0.45;
    TK.line([x - d, y - d, x + d, y + d], { fill: color, width: 1 });
    TK.line([x - d, y + d, x + d, y - d], { fill: color, width: 1 });
  }
  // キラキラを増やすのはステップ側(本家は描画のたびに FX.frame を見て1回だけ増やしている。同じ規則)
  FX.drawRare = function (cells, isRare, cellSize, left, top, key = null) {
    if (!cells.length) return;
    const st = rareState(key);
    const xs = cells.map(c => left + c[0] * cellSize), ys = cells.map(c => top + c[1] * cellSize);
    const cx = (Math.min(...xs) + Math.max(...xs) + cellSize) / 2, cy = (Math.min(...ys) + Math.max(...ys) + cellSize) / 2;
    if (st.flash > 0 && isRare) {
      const t = st.flash / RARE_FLASH_FRAMES;
      for (const [gx, gy] of cells) {
        const x0 = left + gx * cellSize, y0 = top + gy * cellSize;
        TK.rect(x0, y0, x0 + cellSize, y0 + cellSize, { outline: "#ffffff", fill: mix(BG, "#ffffff", 0.85 * t), width: 2 });
      }
      const age = RARE_FLASH_FRAMES - st.flash + FX.alpha;
      if (age < RARE_RING_FRAMES) {
        const k = age / RARE_RING_FRAMES;
        const r = RARE_RING_R[0] + (RARE_RING_R[1] - RARE_RING_R[0]) * easeOut(k);
        TK.oval(cx - r, cy - r, cx + r, cy + r, { outline: mix(RARE_TEXT_COLOR, BG, k), width: 4 });
      }
    }
    if (isRare && FX.frame !== st.lastFrame && FX.frame % RARE_TWINKLE_EVERY === 0) {
      st.lastFrame = FX.frame;
      const [gx, gy] = rng.choice(cells);
      st.twinkles.push({ gx, gy, left: RARE_TWINKLE_LIFE, fx: between(0.1, 0.9), fy: between(0.1, 0.9), color: rng.choice(RARE_TWINKLE_COLORS) });
      if (st.twinkles.length > RARE_TWINKLE_MAX) st.twinkles.shift();
    }
    if (!isRare) st.twinkles = [];
    for (const tw of st.twinkles) {
      const t = tw.left / RARE_TWINKLE_LIFE;
      star(left + (tw.gx + tw.fx) * cellSize, top + (tw.gy + tw.fy) * cellSize, RARE_TWINKLE_SIZE * Math.sin(Math.PI * t), tw.color);
    }
    if (st.text > 0 && isRare) {
      if (st.pos === null) {
        const above = Math.min(...ys) - 18;
        st.pos = above - RARE_TEXT_RISE > top + 20 ? [cx, above] : [cx, Math.max(...ys) + cellSize + 18 + RARE_TEXT_RISE];
      }
      const age = RARE_TEXT_FRAMES - st.text + FX.alpha;
      const fade = Math.min(1, st.text / 15);
      let [x, y] = st.pos;
      y -= RARE_TEXT_RISE * easeOut(Math.min(1, age / 20));
      const font = ["Arial", -RARE_TEXT_PX, "bold"];
      TK.text(x + 3, y + 3, { text: RARE_TEXT, fill: mix(BG, "#000000", fade), font });
      TK.text(x, y, { text: RARE_TEXT, fill: mix(BG, RARE_TEXT_COLOR, fade), font });
    }
  };

  // ============================================================
  // [83] S. SAVED(セーブポイントの階が上がったとき)
  // ============================================================
  FX.onCheckpoint = function (floor) {
    const known = saved.known;
    if (known !== null && floor > known) { saved.left = SAVED_FRAMES; saved.floor = floor; FX.cue("saved"); }
    saved.known = floor;
  };
  FX.drawSaved = function () {
    if (saved.left <= 0) return;
    const age = SAVED_FRAMES - saved.left;
    let k;
    if (age < SAVED_IN) k = easeOut((age + FX.alpha) / SAVED_IN);
    else if (saved.left < SAVED_OUT) k = Math.max(0, (saved.left - FX.alpha) / SAVED_OUT);
    else k = 1;
    k = Math.min(1, k);
    let [cx, cy] = SAVED_CENTER;
    if (age < SAVED_IN) cx -= (1 - k) * 60;
    const w = SAVED_W / 2, h = SAVED_H / 2;
    TK.rect(cx - w, cy - h, cx + w, cy + h, { fill: mix(BG, SAVED_BG, k), outline: mix(BG, SAVED_COLOR, k), width: 2 });
    const mx = cx - w + 34, col = mix(BG, SAVED_COLOR, k);
    TK.line([mx - 11, cy, mx - 3, cy + 9, mx + 12, cy - 10], { fill: col, width: 5, capstyle: "round", joinstyle: "round" });
    TK.text(mx + 28, cy, { anchor: "w", text: `SAVED   ${saved.floor}F`, fill: mix(BG, "#ffffff", k), font: ["Arial", -SAVED_TEXT_PX, "bold"] });
  };

  // ============================================================
  // [83] G. ゲームオーバー(盤面が灰色になって崩れる → GAME OVER)
  //   本家は画面に残った図形を写し取る。Web版は盤面のマスの色を受け取る。
  //   cells: [{x0,y0,x1,y1,fill}] / player: [x, y, halfW, halfH] or null
  // ============================================================
  function toGray(color) {
    const [r, g, b] = FX.toRgb(color);
    let v = Math.trunc(0.30 * r + 0.59 * g + 0.11 * b);
    v = Math.trunc(v * 0.75);
    return FX.rgbHex(v, v, v);
  }
  FX.gameOverActive = () => go !== null && go.age < GO_END;
  FX.startGameOver = function (cells, top, bottom, player, screen = [1920, 1080], fullBg = false) {
    FX.cue("gameover");
    const pieces = cells.map(c => {
      const pts = [[c.x0, c.y0], [c.x1, c.y0], [c.x1, c.y1], [c.x0, c.y1]];
      const cy = (c.y0 + c.y1) / 2;
      return { pts, fill: c.fill, gray: toGray(c.fill), drawn: true,
        delay: GO_CRUMBLE_AT + Math.trunc(GO_CRUMBLE_STAGGER * (cy - top) / Math.max(1, bottom - top)) + rng.randint(0, 8),
        vx: between(-2, 2), spin: between(-0.1, 0.1) };
    });
    if (pieces.length > GO_MAX_DRAWN) {
      const keep = new Set(); for (let i = 0; i < GO_MAX_DRAWN; i++) keep.add(Math.trunc(i * pieces.length / GO_MAX_DRAWN));
      pieces.forEach((p, i) => { p.drawn = keep.has(i); });
    }
    go = { age: 0, pieces, player, py: null, vy: 0, screen, fullBg };
  };
  FX.skipGameOver = function () { if (go) go.age = GO_END; };
  FX.gameOverFullBg = () => go !== null && go.fullBg;   // 100F: 元の画面が無いので、背景から自分で描く
  // 本家は描くたびに age を進めている(main_proc 1回 = 1フレーム)。Web版はステップで進める
  FX.stepGameOver = function () {
    if (!go || go.age >= GO_END) return;
    const a = go.age;
    go.age += 1;
    if (go.player && a >= GO_BLINK_FRAMES) {
      if (go.py === null) { go.py = go.player[1]; go.vy = GO_PLAYER_JUMP_VY; }
      go.py += go.vy; go.vy += GO_PLAYER_GRAVITY;
    }
  };
  function drawPiece(pts, color, dx = 0, dy = 0, ang = 0) {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const ca = Math.cos(ang), sa = Math.sin(ang), flat = [];
    for (const [x, y] of pts) { const rx = x - cx, ry = y - cy; flat.push(cx + rx * ca - ry * sa + dx, cy + rx * sa + ry * ca + dy); }
    TK.polygon(flat, { fill: color, outline: "" });
  }
  FX.drawGameOver = function () {
    const sq = go;
    if (!sq) return;
    const a = Math.max(0, sq.age - 1 + FX.alpha);   // 描いているのは「進めた直後」の様子
    const [W, H] = sq.screen;
    if (sq.fullBg) TK.rect(0, 0, W, H, { fill: BG, outline: "" });
    const gk = Math.min(1, a / GO_GRAY_FRAMES);
    for (const p of sq.pieces) {
      const k = a - p.delay;
      const color = mix(p.fill, p.gray, gk);
      if (k <= 0) {
        const [[x0, y0], , [x1, y1]] = p.pts;
        TK.rect(x0, y0, x1, y1, { fill: color, outline: mix(color, "#000000", 0.4) });
        continue;
      }
      if (!p.drawn) continue;
      const dy = 0.5 * GO_CRUMBLE_GRAVITY * k * k;
      if (p.pts[0][1] + dy > H + 40) continue;
      drawPiece(p.pts, mix(color, BG, Math.min(1, k / 45)), p.vx * k, dy, p.spin * k);
    }
    if (sq.player) {
      const [x, y, hw, hh] = sq.player;
      if (a < GO_BLINK_FRAMES) {
        const fill = ["#ffffff", "#ff5555"][Math.floor(a / 3) % 2];
        if (!PSPRITE.drawFx(TK.ctx, x, y, hh, 1, 1, ["_white", "_red"][Math.floor(a / 3) % 2]))   // [本家104]
          TK.rect(x - hw - 3, y - hh - 3, x + hw + 3, y + hh + 3, { fill, outline: "#ffffff" });
      } else if (sq.py !== null) {
        const py = sq.py + sq.vy * FX.alpha;
        if (py - hh < H && !PSPRITE.drawFx(TK.ctx, x, py, hh, 1, 1, gk < 0.17 ? "" : `_gray${Math.min(3, 1 + Math.trunc(gk * 3))}`))   // [本家104] 色が抜けていく
          TK.rect(x - hw, py - hh, x + hw, py + hh, { fill: mix(PLAYER_FILL, "#888888", gk), outline: "#ffffff" });
      }
    }
    if (a >= GO_DARK_AT) {
      const k = (a - GO_DARK_AT) / GO_DARK_FRAMES;
      if (k >= 1) TK.rect(0, 0, W, H, { fill: GO_BG_COLOR, outline: "" });
      else TK.rect(0, 0, W, H, { fill: GO_BG_COLOR, outline: "", stipple: GO_DARK_STIPPLES[Math.min(GO_DARK_STIPPLES.length - 1, Math.trunc(k * GO_DARK_STIPPLES.length))] });
    }
    if (a >= GO_TEXT_AT) {
      const k = Math.floor(a) - GO_TEXT_AT;
      const ty = Math.floor(H / 2) - 260;
      let y, dx;
      if (k < GO_TEXT_DROP) { const t = (a - GO_TEXT_AT) / GO_TEXT_DROP; y = -80 + (ty + 80) * t * t; dx = 0; }
      else { y = ty; const s = Math.max(0, 12 - (k - GO_TEXT_DROP)); dx = GO_TEXT_SHAKE * s / 12 * (k % 2 ? 1 : -1); }
      TK.text(Math.floor(W / 2) + dx + 4, y + 4, { text: GO_TEXT, fill: "#330000", font: GO_TEXT_FONT });
      TK.text(Math.floor(W / 2) + dx, y, { text: GO_TEXT, fill: GO_TEXT_COLOR, font: GO_TEXT_FONT });
    }
  };
})();
