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
  const TEXT_X_OFFSET = 120;
  const FONTS = {
    title: ["Arial", 96, "bold"], head: ["Arial", 26, "bold"], text: ["Meiryo", 34, "bold"], sub: ["Meiryo", 22],
    pair: ["Arial", 28, "bold"], pair_label: ["Meiryo", 26, "bold"], end: ["Arial", 64, "bold"],
  };
  const COLORS = { title: "#ffffff", head: "#8888cc", text: "#ffffff", sub: "#aaaacc", pair_label: "#aaaacc", pair_value: "#ffffff", end: "#ffcc33" };
  const LINE_H = { title: 130, head: 70, text: 58, sub: 44, pair: 52, end: 90 };
  const PAIR_GAP = 40;
  const RAIL_X = 230, LABEL_X = RAIL_X + 44, FLOOR_GAP = 64, PLAYER_Y_RATE = 0.62, PLAYER_SIZE = 30, BOSS_SIZE = 30, BOSS_X = RAIL_X - 70;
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
    }
    // ---------------- 入力 ----------------
    onKey(sym, down) {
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
        TK.text(LABEL_X, y, { text: `${f}F`, anchor: "w", font: boss ? LABEL_BOSS_FONT : LABEL_FONT, fill: col });
        if (boss) bosses.push([f, y]);
      }
      for (const [f, y] of bosses.slice(0, 3)) {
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
      // 自機(はしごの上を上っていく。少しはねる)
      const h = PLAYER_SIZE / 2, bob = done ? 0 : -Math.abs(((cur * 2) % 2) - 1) * 6, py = this.playerY - h - 2 + bob;
      TK.rect(RAIL_X - h, py - h, RAIL_X + h, py + h, { fill: PLAYER_FILL, outline: PLAYER_OUTLINE, width: PLAYER_OUTLINE_W });
      // 最後の「PRESS ANY KEY」(点滅)
      if (this.finished() && this.stoppedFor >= KEY_PROMPT_AFTER_SEC && Math.trunc(this.stoppedFor * 2) % 2 === 0) {
        TK.text(this.cx, H - 120, { text: KEY_PROMPT_TEXT, fill: "#aaaacc", font: ["Arial", 22, "bold"] });
      }
    }
  }
  window.Credits100F = Credits100F;
})();
