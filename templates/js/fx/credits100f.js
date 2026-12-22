// ============================================================
// エンドロール(エンディングの場面9でキーを押した後 → タイトルへ)― 本家 credits100f.py の移植
//
// 見た目:
//   ・文章(credits_data.js)が下から上へ流れる
//   ・左に塔の階数のはしご。プレイヤーの自機が 1F → 100F へ上っていく(10Fごとにボスの色の自機)
//   ・背景は本編と同じ点線のマス目。塔といっしょに下へ流れる
//   ・最後の「THANK YOU FOR PLAYING」が真ん中で止まり、100Fに着く。キーを押すとタイトルへ
//
// 進み方は実際の時間(秒)で決める(曲と最後がそろうように)。本家と同じ。
//   ・キーを押している間は早送り(FAST_RATE 倍) / Enter で最後まで飛ばす
// update() はゲームのステップごと、draw() は画面の更新ごと。描くときは、前の update からの時間ぶん先へ進めて描く(なめらかに流すため)。
// ゲームの処理・乱数には触れない。
// ============================================================
(function () {
  "use strict";
  const BG_COLOR = "#000000";
  const TEXT_X_OFFSET = -80;   // [本家106] 右側をあそびの場所にしたので、文章は左のはしごと右のあそびの間に
  const FONTS = {
    title: ["Arial", 96, "bold"], head: ["Arial", 26, "bold"], text: ["Meiryo", 34, "bold"], sub: ["Meiryo", 22],
    pair: ["Arial", 28, "bold"], pair_label: ["Meiryo", 26, "bold"], end: ["Arial", 64, "bold"],
  };
  const COLORS = { title: "#ffffff", head: "#8888cc", text: "#ffffff", sub: "#aaaacc", pair_label: "#aaaacc", pair_value: "#ffffff", end: "#ffcc33" };
  const LINE_H = { title: 130, head: 70, text: 58, sub: 44, pair: 52, end: 90 };
  const PAIR_GAP = 40;
  const RAIL_X = 230, LABEL_X = RAIL_X - 44, FLOOR_GAP = 64, PLAYER_Y_RATE = 0.62, PLAYER_SIZE = 30, BOSS_SIZE = 30, BOSS_X = RAIL_X + 70;   // [本家107] 階の表記は左、ボスは右
  // [本家107] ボスの立ち絵: 各ボスの階に立っていて、自機が着いたら吹っ飛ばす(画面の右へ)
  const BOSS_IMG_X = RAIL_X + 115, BOSS100_SCALE = 1.5, BOSS_HIT_FRAMES = 8, BOSS_HIT_SHAKE = 5;
  const BOSS_FLY_V = [[9.0, 15.0], [-15.0, -10.0]], BOSS_FLY_G = 0.55, BOSS_STARS = 10, BOSS_STARS_MAX = 60, BOSS_STAR_LIFE = 26, BOSS_REACH = 0.15;
  const BOSS_FLOORS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const LABEL_FONT = ["Arial", 18, "bold"], LABEL_BOSS_FONT = ["Arial", 24, "bold"];
  const LABEL_COLOR = "#666688", LABEL_PASSED_COLOR = "#333344", RAIL_COLOR = "#444466";
  const GRID = 40, GRID_COLOR = "#1c1c1c", GRID_DASH = [8, 10];
  const FAST_RATE = 4.0, SKIP_KEYS = ["enter", "numpadenter"], INPUT_GUARD_SEC = 1.0, KEY_PROMPT_AFTER_SEC = 2.0, KEY_PROMPT_TEXT = "PRESS ANY KEY";
  const PLAYER_FILL = "#00ff88", PLAYER_OUTLINE = "#005522", PLAYER_OUTLINE_W = 2, BOSS_AVATAR_FILL = "#ffcc33";

  class Credits100F {
    // info: { screen: [W, H], record, seconds }
    constructor(info) {
      [this.W, this.H] = info.screen;
      this.done = false;
      this.cx = this.W / 2 + TEXT_X_OFFSET;
      this.playerY = this.H * PLAYER_Y_RATE;
      this.rows = [];
      let y = 0;
      for (const line of CREDITS.buildLines(info.record)) {
        const kind = line[0];
        if (kind === "gap") { y += line[1]; continue; }
        const h = LINE_H[kind] || 50;
        this.rows.push({ y: y + h / 2, kind, args: line.slice(1) });
        y += h;
      }
      this.endY = this.rows[this.rows.length - 1].y;
      this.target = this.H + this.endY - this.H / 2;
      const total = info.seconds || CREDITS.CREDITS_DEFAULT_SECONDS;
      const run = Math.max(10, total - CREDITS.CREDITS_END_HOLD_SEC);
      this.speed = this.target / run;   // px/秒
      this.scroll = 0; this.elapsed = 0; this.stoppedFor = 0;
      this.keys = new Set();
      this.touchFast = false;           // [Web版] 画面を押している間も早送り
      this._last = performance.now();
      // [本家106] 右側の積み上げあそび / [本家107] ボスの立ち絵
      this.stack = (window.CreditsStack && CreditsStack.available()) ? new CreditsStack.StackGame(this.W, this.H) : null;
      this.bossView = {}; for (const f of BOSS_FLOORS) { this.bossView[f] = { state: "wait" }; if (f < 100) BPORTRAIT.preload(f); }
      this.stars = []; this.frame = 0;
    }
    // ---------------- 入力 ----------------
    onKey(sym, down) {
      if (this.stack && CreditsStack.GAME_KEYS.includes(sym)) { this.stack.onKey(sym, down); return; }   // [本家106] あそびの操作(早送り・最後のキーには数えない)
      if (!down) { this.keys.delete(sym); return; }
      if (this.elapsed < INPUT_GUARD_SEC) return;
      if (this.finished()) { if (this.stoppedFor >= KEY_PROMPT_AFTER_SEC * 0.5) this.done = true; return; }
      if (SKIP_KEYS.includes(sym)) { this.scroll = this.target; return; }
      this.keys.add(sym);
    }
    onClick() { if (this.finished() && this.stoppedFor >= KEY_PROMPT_AFTER_SEC * 0.5) this.done = true; }
    // ---------------- 進行 ----------------
    finished() { return this.scroll >= this.target; }
    rate() { return (this.keys.size || this.touchFast) ? FAST_RATE : 1; }
    update() {
      const now = performance.now(), dt = Math.min(0.1, (now - this._last) / 1000);   // 止まっていた時間は0.1秒までに抑える
      this._last = now;
      this.elapsed += dt;
      if (this.finished()) this.stoppedFor += dt;
      else this.scroll = Math.min(this.target, this.scroll + this.speed * dt * this.rate());
      this.frame += 1;
      if (this.stack) this.stack.update();
      this.updateBosses();
    }
    curFloor() { return 1 + 99 * (this.target > 0 ? this.scroll / this.target : 1); }
    // [本家107] ボス: 自機が着いたら白く光って震え、星を散らして右上へ吹っ飛ぶ(位置は画面の座標)
    updateBosses() {
      const cur = this.curFloor();
      for (const f of BOSS_FLOORS) {
        const v = this.bossView[f];
        if (v.state === "wait") {
          if (cur >= f - BOSS_REACH) { Object.assign(v, { state: "hit", t: 0, x: BOSS_IMG_X, y: this.playerY - (f - cur) * FLOOR_GAP }); FX.cue("boss_damage"); }
        } else if (v.state === "hit") {
          v.t += 1;
          if (v.t >= BOSS_HIT_FRAMES) {
            Object.assign(v, { state: "fly", vx: FX.rng.uniform(...BOSS_FLY_V[0]), vy: FX.rng.uniform(...BOSS_FLY_V[1]) });
            FX.cue("stomp");
            this.addStars(v.x, v.y - 40, CREDITS.BOSS_RECORD_COLORS[f] || "#ffffff");
          }
        } else if (v.state === "fly") {
          v.x += v.vx; v.y += v.vy; v.vy += BOSS_FLY_G;
          if (v.x > this.W + 150 || v.y > this.H + 300) v.state = "gone";
        }
      }
      for (const st of this.stars) { st.x += st.vx; st.y += st.vy; st.vy += 0.25; st.left -= 1; }
      this.stars = this.stars.filter(st => st.left > 0);
    }
    addStars(x, y, color) {
      for (let i = 0; i < BOSS_STARS && this.stars.length < BOSS_STARS_MAX; i++) {
        const a = FX.rng.uniform(0, Math.PI * 2), sp = FX.rng.uniform(3, 8);
        this.stars.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2, left: BOSS_STAR_LIFE, color });
      }
    }
    // [本家107] ボスの立ち絵を1体描く(100Fは影の自機を 1.5倍)。描けたら true
    drawBossImg(ctx, f, x, footY, red) {
      if (f === 100) return PSPRITE.drawPose(ctx, "boss100", "idle", "L", x, footY, red, BOSS100_SCALE);
      return BPORTRAIT.drawStill(ctx, f, x, footY, red, 1);
    }
    drawBosses(ctx, cur) {
      for (const f of BOSS_FLOORS) {
        const v = this.bossView[f];
        if (v.state === "gone") continue;
        if (v.state === "wait") {
          const y = this.playerY - (f - cur) * FLOOR_GAP;
          if (y > -200 && y < this.H + 200) this.drawBossImg(ctx, f, BOSS_IMG_X, Math.round(y), false);
        } else if (v.state === "hit") {
          this.drawBossImg(ctx, f, v.x + FX.rng.uniform(-BOSS_HIT_SHAKE, BOSS_HIT_SHAKE), v.y + FX.rng.uniform(-BOSS_HIT_SHAKE, BOSS_HIT_SHAKE), true);
        } else {
          this.drawBossImg(ctx, f, Math.round(v.x), Math.round(v.y), Math.floor(this.frame / 3) % 2 === 0);   // ちかちか
        }
      }
      for (const st of this.stars) {
        const hs = 2 + 4 * st.left / BOSS_STAR_LIFE;
        TK.rect(st.x - hs, st.y - hs, st.x + hs, st.y + hs, { fill: st.color, outline: "#ffffff" });
      }
    }
    // ---------------- 描画 ----------------
    draw(ctx) {
      let scroll = this.scroll;
      if (!this.finished()) scroll = Math.min(this.target, scroll + this.speed * this.rate() * Math.min(0.1, (performance.now() - this._last) / 1000));
      const W = this.W, H = this.H, done = scroll >= this.target;
      ctx.fillStyle = BG_COLOR; ctx.fillRect(0, 0, W, H);
      const prog = this.target > 0 ? scroll / this.target : 1;
      const cur = 1 + 99 * prog, tower = cur * FLOOR_GAP;
      // 背景のマス目: 縦は動かない。横は塔といっしょに流れる
      for (let x = 0; x <= W; x += GRID) TK.line([x, 0, x, H], { fill: GRID_COLOR, dash: GRID_DASH });
      const off = tower % GRID;
      for (let i = 0; i < Math.floor(H / GRID) + 2; i++) { const yy = i * GRID + off - GRID; TK.line([0, yy, W, yy], { fill: GRID_COLOR, dash: GRID_DASH }); }
      // はしご
      TK.line([RAIL_X, 0, RAIL_X, H], { fill: RAIL_COLOR, width: 2 });
      const n = Math.trunc(H / FLOOR_GAP) + 3, topFloor = Math.trunc(cur + this.playerY / FLOOR_GAP) + 1;
      const bosses = [];
      for (let i = 0; i < n; i++) {
        const f = topFloor - i;
        if (f < 1 || f > 100) continue;
        const y = this.playerY - (f - cur) * FLOOR_GAP, boss = f % 10 === 0;
        const col = boss ? CREDITS.BOSS_RECORD_COLORS[f] : (f < cur - 0.5 ? LABEL_PASSED_COLOR : LABEL_COLOR);
        const w = boss ? 22 : 12;
        TK.line([RAIL_X - w, y, RAIL_X + w, y], { fill: boss ? col : RAIL_COLOR, width: 2 });
        TK.text(LABEL_X, y, { text: `${f}F`, anchor: "e", font: boss ? LABEL_BOSS_FONT : LABEL_FONT, fill: col });
        if (boss) bosses.push([f, y]);
      }
      for (const [f, y] of bosses.slice(0, 3)) {
        if (f === 100 ? SPRITES.ready("boss100") : BPORTRAIT.ready(f)) continue;   // [本家107] 立ち絵が無い時だけ四角
        const h = BOSS_SIZE / 2;
        TK.rect(BOSS_X - h, y - h, BOSS_X + h, y + h, { fill: f === 100 ? BOSS_AVATAR_FILL : "#000000", outline: CREDITS.BOSS_RECORD_COLORS[f], width: 3 });
      }
      // 文章の行(画面に入る行だけ描く)
      for (const row of this.rows) {
        const y = H + row.y - scroll;
        if (!(y > -120 && y < H + 120)) continue;
        const a = row.args;
        if (row.kind === "pair") {
          const color = a.length > 2 && a[2] ? a[2] : null;
          TK.text(this.cx - PAIR_GAP, y, { text: a[0], anchor: "e", font: FONTS.pair_label, fill: color || COLORS.pair_label });
          TK.text(this.cx + PAIR_GAP, y, { text: a[1], anchor: "w", font: FONTS.pair, fill: color || COLORS.pair_value });
        } else {
          const color = a.length > 1 && a[1] ? a[1] : (COLORS[row.kind] || "#ffffff");
          TK.text(this.cx, y, { text: a[0], font: FONTS[row.kind] || FONTS.text, fill: color });
        }
      }
      this.drawBosses(ctx, cur);   // [本家107]
      if (this.stack) this.stack.draw();   // [本家106] 右側の積み上げ
      // 自機(はしごの上を上っていく。少しはねる)。[本家106] 右向きの立ち絵(足もとを四角の下の端に)
      const h = PLAYER_SIZE / 2, bob = done ? 0 : -Math.abs(((cur * 2) % 2) - 1) * 6, py = this.playerY - h - 2 + bob;
      if (!PSPRITE.drawPose(ctx, "player", "idle", "R", RAIL_X, Math.round(py + h)))
        TK.rect(RAIL_X - h, py - h, RAIL_X + h, py + h, { fill: PLAYER_FILL, outline: PLAYER_OUTLINE, width: PLAYER_OUTLINE_W });
      // 最後の「PRESS ANY KEY」(点滅)
      if (this.finished() && this.stoppedFor >= KEY_PROMPT_AFTER_SEC && Math.trunc(this.stoppedFor * 2) % 2 === 0) {
        TK.text(this.cx, H - 120, { text: KEY_PROMPT_TEXT, fill: "#aaaacc", font: ["Arial", 22, "bold"] });
      }
    }
  }
  window.Credits100F = Credits100F;
})();
