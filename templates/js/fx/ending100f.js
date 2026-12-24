// ============================================================
// 100Fクリア後のエンディング(撃破の瞬間 〜 GAME CLEAR)― 本家 ending100f.py の移植
//
// 撃破の瞬間に、対戦の処理(CPUの思考)は止めて片付ける。ここから先の画面は、
// 写し取った盤面の情報(FX100.captureForEnding)だけで描く(対戦の処理には一切触れない)。
//
//   場面1 撃破の瞬間      : 止める演出(白い光・揺れ)
//   場面2 盤面が崩れる    : ブロックが上の段から崩れ、両方の自機が地面に落ちる(砂ぼこり)。赤い壁は消えていく
//   場面3 ボスの爆散      : ボスの自機が盤面の中央へ浮き、震えてひびが入り爆散。内側の枠線も爆散。
//                           予告ゲージとプレイヤー側のNEXTが崩れて橋になる(チカチカ)。ボス側のNEXTは画面外へ
//   場面4 コアが現れる / 場面5 コアが降りてくる(地面付近でふよふよ浮く)
//   場面6 操作が戻る      : 橋を渡ってコアに触れる(しばらく動かないと橋の上に白い矢印)
//   場面7 コアに触れる    : プレイヤーとコア以外が崩れ、緑の文字が流れる。「認証サレマシタ」
//   場面8 盤面の再構築    : プレイヤーはボスの盤面に、色はボスの色に。左の盤面に次の挑戦者が落ちてくる
//   場面9 GAME CLEAR      : 記録(スコア・プレイ時間・被弾回数)→ エンドレス解禁 → 任意のキーでホームへ
//
// Enter で、いつでも場面9へ飛ばせる。音は鳴らさない(FX.cue で合図を貯めるだけ)。
// 演出の乱数は FX.rng(ゲームの乱数は使わない)。時間はゲームのステップ数(本家のフレーム数と同じ数値)。
// 本家は tkinter の図形を「作り直さず位置だけ動かす」作り。Web版は、同じ情報を毎回描き直す。
// ============================================================
(function () {
  "use strict";
  const rng = FX.rng, mix = FX.mixColor;
  const BG = FX.BG_COLOR;
  const between = (a, b) => rng.uniform(a, b);
  const TAU = Math.PI * 2;

  // ---------------- 定数(本家と同じ) ----------------
  const SKIP_KEYS = ["enter", "numpadenter"];
  const AV_HALF_W = 15, AV_HALF_H = 30, AV_GRAVITY = 0.8, AV_JUMP_SPEED = -14.0, AV_MOVE_SPEED = 4.0, AV_MAX_FALL = 20.0;
  const CHALLENGER_FILL = "#00ff88", CHALLENGER_OUTLINE = "#005522", CHALLENGER_OUTLINE_W = 2;
  const BOSS_FILL = "#ffcc33", BOSS_OUTLINE = "#ffffff", BOSS_OUTLINE_W = 3;
  const HIT_FRAMES = 34, HIT_FLASH_FRAMES = 8, HIT_SHAKE = [16, 24];
  const CRUMBLE_STAGGER = 44, CRUMBLE_JITTER = 8, CRUMBLE_GRAVITY = 0.55, CRUMBLE_FADE = 50, CRUMBLE_MAX = 420;
  const WALL_FADE_FRAMES = 60, AVATAR_FALL_DELAY = 6;
  const BOSS_RISE_WAIT = 24, BOSS_RISE_FRAMES = 70, BOSS_SHAKE_FRAMES = 70, BOSS_SHAKE_MAX = 7.0, BOSS_CRACK_AT = [14, 34, 52];
  const BOSS_PIECES = [3, 6], BOSS_BURST_SPEED = [4.0, 15.0], BOSS_FLASH_FRAMES = 14, BOSS_BOOM_SHAKE = [18, 26];
  const LINE_SEG_PX = 100, LINE_BURST_SPEED = [3.0, 11.0];
  const BRIDGE_H = 14;
  const BRIDGE_WRECK = [
    [0.30, 8, 200, 14, 0.07, "gauge_P"], [0.70, 6, 180, 14, -0.10, "gauge_C"], [0.50, 17, 70, 14, 0.30, "gauge_P"],
    [0.08, 26, 14, 46, 0.35, "gauge_P"], [0.93, 24, 14, 40, -0.45, "gauge_C"], [0.44, 0, 130, 4, -0.14, "next_line"],
    [0.62, 12, 100, 4, 0.42, "next_line"], [0.36, -9, 26, 26, 0.45, "next_cell"], [0.55, -5, 26, 26, -0.30, "next_cell"],
    [0.80, 10, 26, 26, 0.80, "next_cell"],
  ];
  const BRIDGE_LINE_COLOR = "#8888aa", BRIDGE_FLY_FRAMES = 46, BRIDGE_STAGGER = 4, BRIDGE_FLICKER = 0.06, BRIDGE_DIM = 0.55, NEXT_FLY_SPEED = 3.0;
  const CORE_R = 20, CORE_GROW_FRAMES = 40, CORE_SOUND_AT = 14, CORE_WAIT = 30, CORE_DESCEND_FRAMES = 110, CORE_HOVER_Y = 70;
  const CORE_BOB_PX = 8, CORE_BOB_PERIOD = 90, CORE_COLOR = "#ffe680", CORE_GLOW = "#ffcc33", CORE_RAYS = 6;
  const CORE_GLOW_R = 2.2, CORE_GLOW_ALPHA = 0.55, CORE_RAY_ALPHA = 0.5;
  const ARROW_IDLE_FRAMES = 300, ARROW_BOB_PX = 10, RESPAWN_BELOW = 120, CORE_TOUCH_PAD = 6;
  const TOUCH_CRUMBLE_STAGGER = 36, ABSORB_FRAMES = 50;
  const CODE_BG = "#03160b", CODE_COLOR = "#33ff77", CODE_HI = "#ccffdd";
  const CODE_LAYERS = [
    // [Web版] Consolas が無いPC・スマホでも等幅になるよう、似た字体を後ろに並べる(大きさは本家の 13pt / 18pt と同じ)
    { font: `${13 * 96 / 72}px Consolas, Menlo, "Courier New", monospace`, line: 18, speed: 1.2, bright: [0.15, 0.4], fillRate: 1.0 },
    { font: `bold ${18 * 96 / 72}px Consolas, Menlo, "Courier New", monospace`, line: 27, speed: 2.4, bright: [0.45, 1.0], fillRate: 0.6 },
  ];
  const CODE_HI_EVERY = 6, CODE_FADE_IN = 50;
  const CODE_LINES = [
    "for (gy = 0; gy < MAP_HEIGHT; gy++) { for (gx = 0; gx < MAP_WIDTH; gx++) {",
    "if (block_map[gy][gx] != EMPTY) collide = true;",
    "player.vy = min(player.vy + GRAVITY, MAX_FALL); player.y += player.vy;",
    "def check_lines(board): return [y for y in range(25) if all(board[y])]",
    "while (tower.floor < 100) { climb(); }",
    "auth = verify(core.signature, player.id);",
    "if (boss.hp <= 0) { core.release(); board.collapse(); }",
    "admin = register(player)    # NEW ADMINISTRATOR",
    "genome = load(\"boss100f_trained_genome_v8.json\")",
    "score += LINE_SCORE[cleared] * (combo + 1);",
    "garbage = min(pending, MAX_GARBAGE_LANDING_PER_LOCK);",
    "self.block_map.insert(0, [None] * MAP_WIDTH)",
    "challenger = spawn(Avatar, floor=100, hp=5)",
    "0x7F3A 0x00FF 0x1C2B 0x9E41 0x0040 0x0019 0xC0DE",
    "memcpy(tower->core, player->data, sizeof(CORE));",
    "return SYSTEM_OK;",
    "for piece in queue: piece.rotate(direction)",
    "if (beam.phase == FIRING && hit(beam, avatar)) damage(avatar, 1);",
    "sync_rate = 100.0;   // OVERRIDE",
    "save[\"endless_unlocked\"] = True",
    "#define GRID 40",
    "#define FLOOR_MAX 100",
    "struct Avatar { float x, y, vy; int hp; bool grounded; };",
    "elif sym == \"space\": avatar.request_jump()",
    "LOADING TOWER DATA ............ DONE",
    "rebuild(board, width=16, height=25);",
    "if not grounded: vy = min(vy + 0.8, 20.0)",
    "weights = genome.to_piece_weights(); ai.think(board, weights);",
    "assert floor <= 100, \"NO FLOOR ABOVE\"",
    "next_boss = random.choice(BOSS_TABLE)",
    "core.owner = player; core.state = BOUND;",
    "} else { queue.push(next_piece()); }",
    "typedef struct { int x, y; } Cell;",
    "if (cleared >= 4) send_garbage(opponent, TETRIS_BONUS);",
    "pid = fork(); if (pid == 0) exec(\"boss100f_ai_worker\");",
    "checkpoint = {\"floor\": state.floor, \"score\": state.score}",
    "[OK] identity rewrite ...... 100%",
    "[OK] guardian handover ..... 100%",
  ];
  const AUTH_AT = 110, AUTH_FRAMES = 120, AUTH_TEXT = "認証サレマシタ", AUTH_FONT = ["MS Gothic", 48, "bold"];
  // [本家106] 認証の後: 主人公が宙に浮き、黒いエネルギーが集まって黒い玉になり、玉が弾けてボスの姿になる
  const TF_START = AUTH_AT + AUTH_FRAMES + 10, TF_RISE_FRAMES = 50, TF_RISE_PX = 120, TF_GATHER_AT = 20;
  const TF_ORB_AT = 55, TF_ORB_GROW = 55, TF_ORB_R = 52, TF_ORB_SHAKE_AT = 120, TF_BURST_AT = 160, TF_HOVER = 40, TF_DESCEND_FRAMES = 36;
  const TF_END = TF_BURST_AT + TF_HOVER + TF_DESCEND_FRAMES + 24;
  const TF_PARTS_MAX = 70, TF_PARTS_PER_FRAME = 2, TF_PART_DIST = [150, 340], TF_SHARDS = 26, TF_RING_FRAMES = 22;
  const TF_DARK = "#000000", TF_CRIMSON = "#8a1a2a", TF_RED = "#ff3344", TF_ORB_LIFT = 15;
  const REBUILD_AT = TF_START + TF_END;
  // [本家106] ボス(影の自機)が爆散する破片の色: 白い髪・灰色の肌・黒い服・深紅のマント
  const SHADOW_COLORS = ["#dcdce4", "#8a8a94", "#2a2a32", "#4a4a56", "#6e343a", "#46181e"];
  const RUN_ORDER = ["run1", "run2", "run3", "run2"], RUN_FRAMES_PER_STEP = 5;
  const CODE_FADE_OUT = 60, REBUILD_DELAY = 20, REBUILD_FLY_FRAMES = 30, REBUILD_STAGGER = 70, RECOLOR_AT = 60, RECOLOR_FLASH = 16;
  const CHALLENGER_AT = 130, CHALLENGER_SHAKE = [8, 12], CLEAR_AFTER_LAND = 50;
  const MOBILE_CHALLENGER_EXTRA = 70;   // [Web版] スマホモード: 盤面の組み直し(〜126)の後、左の盤面へスクロールする時間(約2秒)
  const CLEAR_TEXT = "GAME CLEAR", CLEAR_FONT = ["Arial", 110, "bold"], CLEAR_COLOR = "#ffdd00", CLEAR_POP_FRAMES = 10, CLEAR_POP_SIZES = [150, 134, 122, 114];
  const STATS_AT = [24, 34, 44], STATS_FONT = ["Arial", 30, "bold"];
  const UNLOCK_AT = 90, UNLOCK_TITLE = "ENDLESS MODE UNLOCKED", UNLOCK_TEXT = "エンドレスモードが解禁されました";
  const ANY_KEY_AT = 130, ANY_KEY_TEXT = "PRESS ANY KEY", SKIP_GUARD = 30;
  const GRID_COLOR = "#333333", GRID_DASH = [8, 10], FRAME_COLOR = "#ffffff", NEXT_FRAME_COLOR = "#555577";
  const GAUGE_BG = "#2a1418", GAUGE_COLOR = "#ff4444";

  const easeOut = (t) => { t = Math.max(0, Math.min(1, t)); return 1 - (1 - t) ** 3; };   // 本家 ending の _ease_out(3乗)
  const easeInOut = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------
  // 破片(四角形・線・文字)。kind: "poly" / "line" / "text"。pts: 中心からの相対座標
  // mode: "static" / "fall"(重力で落ちる・飛び散る) / "fly"(目標の位置へ飛んでくる)
  // ------------------------------------------------------------
  class Frag {
    constructor(kind, cx, cy, o = {}) {
      this.kind = kind; this.pts = o.pts || []; this.cx = cx; this.cy = cy; this.ang = 0;
      this.vx = this.vy = this.spin = this.g = 0;
      this.fill = o.fill !== undefined ? o.fill : "#ffffff"; this.outline = o.outline || ""; this.width = o.width || 1;
      this.text = o.text || ""; this.font = o.font; this.anchor = o.anchor || "center"; this.dash = o.dash || null;
      this.mode = "static"; this.age = 0; this.delay = 0; this.fade = 0;
      this.sx = this.sy = this.tx = this.ty = 0; this.fly = 1; this.tang = 0;
      this.dead = false; this.hidden = false; this.shown = this.fill; this.flash = 0;
    }
    startFall(delay, vx, vy, spin, g = CRUMBLE_GRAVITY, fade = CRUMBLE_FADE) {
      this.mode = "fall"; this.age = 0; this.delay = delay;
      this.vx = vx; this.vy = vy; this.spin = spin; this.g = g; this.fade = fade;
    }
    // (sx, sy) から今の位置(目標)へ飛んでくる
    startFly(sx, sy, delay, frames) {
      this.tx = this.cx; this.ty = this.cy; this.tang = this.ang;
      this.sx = sx; this.sy = sy; this.cx = sx; this.cy = sy;
      this.mode = "fly"; this.age = 0; this.delay = delay; this.fly = frames; this.hidden = true;
    }
    setColor(c) { this.shown = c; }
    step(screenH) {
      if (this.dead || this.mode === "static") return;
      this.age += 1;
      const k = this.age - this.delay;
      if (k <= 0) return;
      if (this.mode === "fly") {
        if (k === 1) this.hidden = false;
        const t = easeOut(k / this.fly);
        this.cx = this.sx + (this.tx - this.sx) * t; this.cy = this.sy + (this.ty - this.sy) * t;
        this.ang = this.tang + (1 - t) * this.spin;
        if (k >= this.fly) { this.cx = this.tx; this.cy = this.ty; this.ang = this.tang; this.mode = "static"; this.flash = 6; }
        return;
      }
      this.cx += this.vx; this.cy += this.vy; this.vy += this.g; this.ang += this.spin;
      if (this.fade) this.setColor(mix(this.fill, BG, Math.min(1, k / this.fade)));
      if (this.cy > screenH + 80 || !(this.cx > -400 && this.cx < 2400) || (this.fade && k >= this.fade)) this.dead = true;
    }
    // 描く(次のステップまでの間を FX.alpha で補う)
    draw() {
      if (this.dead || this.hidden) return;
      let cx = this.cx, cy = this.cy, ang = this.ang;
      const a = FX.alpha;
      if (this.mode === "fall" && this.age - this.delay > 0) { cx += this.vx * a; cy += this.vy * a; ang += this.spin * a; }
      else if (this.mode === "fly" && this.age - this.delay > 0) {
        const t = easeOut((this.age - this.delay + a) / this.fly);
        cx = this.sx + (this.tx - this.sx) * t; cy = this.sy + (this.ty - this.sy) * t; ang = this.tang + (1 - t) * this.spin;
      }
      if (this.kind === "text") { TK.text(cx, cy, { text: this.text, fill: this.shown, font: this.font, anchor: this.anchor }); return; }
      const ca = Math.cos(ang), sa = Math.sin(ang), flat = [];
      for (const [x, y] of this.pts) flat.push(cx + x * ca - y * sa, cy + x * sa + y * ca);
      if (this.kind === "poly") {
        TK.polygon(flat, { fill: this.shown, outline: this.outline ? (this.shown === this.fill ? this.outline : mix(this.shown, "#000000", 0.35)) : "", width: this.width });
      } else {
        TK.line(flat, { fill: this.shown, width: this.width, dash: this.dash });
      }
    }
  }
  function rectFrag(x0, y0, x1, y1, fill, outline = "") {
    const hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    return new Frag("poly", (x0 + x1) / 2, (y0 + y1) / 2, { pts: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], fill, outline });
  }
  // 線を seg px ごとの破片に分けて作る
  function lineFrags(x0, y0, x1, y1, fill, width, seg = LINE_SEG_PX, dash = null) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / seg)), out = [];
    for (let i = 0; i < n; i++) {
      const ax = x0 + (x1 - x0) * i / n, ay = y0 + (y1 - y0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, by = y0 + (y1 - y0) * (i + 1) / n;
      const cx = (ax + bx) / 2, cy = (ay + by) / 2;
      out.push(new Frag("line", cx, cy, { pts: [[ax - cx, ay - cy], [bx - cx, by - cy]], fill, width, dash }));
    }
    return out;
  }

  // ------------------------------------------------------------
  // エンディング本体
  //   info: { screen: [W, H], boards: { P, C }, stats: { score, time, hits } }
  //   board = { rect, cell, cells: [[gx, gy, fill, outline, isWall]...], avatar: [x, y], next: [...], hud: [...], gauge, nextRect }
  // ------------------------------------------------------------
  class Ending100F {
    constructor(info) {
      [this.W, this.H] = info.screen;
      this.info = info; this.P = info.boards.P; this.C = info.boards.C; this.stats = info.stats;
      this.frame = 0; this.phase = 1; this.t = 0;
      this.done = false;          // 任意のキーが押された(本体はエンドロールへ)
      this.unlockSaved = false;   // 場面9に入った(本体がセーブする合図)
      this.skipGuard = 0; this.keys = new Set();
      this.all = [];              // 描く破片(作った順 = 重なりの順)
      this.frags = [];            // 動かす破片
      this.statics = [];          // 盤面の線・文字など {role, board, frag, color}
      this.walls = []; this.bridge = []; this.rain = null;
      this.floorY = this.P.rect[3]; this.leftX = this.P.rect[0]; this.rightX = this.C.rect[2];
      const [px, py] = this.P.avatar, [cx, cy] = this.C.avatar;
      this.player = { x: px, y: py, vy: 0, landed: false, fallAt: null, fill: CHALLENGER_FILL, outline: CHALLENGER_OUTLINE, w: CHALLENGER_OUTLINE_W, grounded: false,
        who: "player", face: "R", moving: false };   // [本家106] 絵(主人公 → 変身後は boss100)と向き
      this.tf = null; this.tfShards = [];             // [本家106] 変身の途中の状態・弾けた黒い破片(一番手前に描く)
      this.boss = { x: cx, y: cy, vy: 0, landed: false, fallAt: null, visible: true, sx: cx, sy: cy };
      this.core = null; this.challenger = null; this.idle = 0; this.flash = 0; this.recolorFlash = 0;
      this.prev = {};
      this.buildBoardView();
      FX.shake(...HIT_SHAKE);
      FX.cue("end_boom");
      this.flash = HIT_FLASH_FRAMES;
    }
    add(f) { this.all.push(f); return f; }

    // ---------------- 盤面の写し(静止画) ----------------
    boardLines(b, innerSide) {
      const [x0, y0, x1, y1] = b.rect, cell = b.cell, out = [];
      for (let gx = 1; gx < Math.trunc((x1 - x0) / cell); gx++) for (const f of lineFrags(x0 + gx * cell, y0, x0 + gx * cell, y1, GRID_COLOR, 1, 200, GRID_DASH)) out.push(["grid", this.add(f)]);
      for (let gy = 1; gy < Math.trunc((y1 - y0) / cell); gy++) for (const f of lineFrags(x0, y0 + gy * cell, x1, y0 + gy * cell, GRID_COLOR, 1, 214, GRID_DASH)) out.push(["grid", this.add(f)]);
      const edges = { top: [x0, y0, x1, y0], bottom: [x0, y1, x1, y1], left: [x0, y0, x0, y1], right: [x1, y0, x1, y1] };
      for (const side of Object.keys(edges)) {
        const role = side === innerSide ? "inner" : "frame";
        for (const f of lineFrags(...edges[side], FRAME_COLOR, 2)) out.push([role, this.add(f)]);
      }
      return out;
    }
    buildBoardView() {
      for (const [key, inner] of [["P", "right"], ["C", "left"]]) {
        const b = this.info.boards[key];
        for (const [role, f] of this.boardLines(b, inner)) this.statics.push({ role, board: key, frag: f });
        for (const h of b.hud) this.statics.push({ role: "hud", board: key, frag: this.add(new Frag("text", h.x, h.y, { fill: h.fill, text: h.text, font: h.font, anchor: h.anchor || "w" })) });
        for (const n of b.next) {
          if (n.kind === "rect") {
            const [x0, y0, x1, y1] = n.coords;
            if (n.fill) this.statics.push({ role: "next", board: key, frag: this.add(rectFrag(x0, y0, x1, y1, n.fill, n.outline || "")), color: n.fill });
            else for (const [a, b2, c, d] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) {
              for (const f of lineFrags(a, b2, c, d, n.outline || NEXT_FRAME_COLOR, 2, 60)) this.statics.push({ role: "next", board: key, frag: this.add(f), color: n.outline || NEXT_FRAME_COLOR });
            }
          } else {
            this.statics.push({ role: "next", board: key, frag: this.add(new Frag("text", n.x, n.y, { fill: n.fill, text: n.text, font: n.font, anchor: n.anchor || "center" })), color: n.fill });
          }
        }
        const [gx0, gy0, gx1, gy1] = b.gauge;
        this.statics.push({ role: "gauge", board: key, frag: this.add(rectFrag(gx0, gy0, gx1, gy1, GAUGE_BG, "#553333")), color: GAUGE_BG });
      }
      // ブロック(上から順に崩す)
      let blocks = [];
      for (const key of ["P", "C"]) {
        const b = this.info.boards[key], [x0, y0] = b.rect, cell = b.cell;
        for (const [gx, gy, fill, outline, isWall] of b.cells) {
          const f = this.add(rectFrag(x0 + gx * cell, y0 + gy * cell, x0 + (gx + 1) * cell, y0 + (gy + 1) * cell, fill, outline));
          if (isWall) {
            const diag = this.add(new Frag("line", x0 + (gx + 0.5) * cell, y0 + (gy + 0.5) * cell, { pts: [[-cell / 2, -cell / 2], [cell / 2, cell / 2]], fill: "#ff3333", width: 2 }));
            this.walls.push({ frag: f, fill, outline, diag });
          } else blocks.push([b.rect[1], b.rect[3], f]);
        }
      }
      if (blocks.length > CRUMBLE_MAX) {   // 多すぎる分は、最初から崩れて消えたことにする
        const keep = new Set(); for (let i = 0; i < CRUMBLE_MAX; i++) keep.add(Math.trunc(i * blocks.length / CRUMBLE_MAX));
        blocks.forEach((blk, i) => { if (!keep.has(i)) blk[2].dead = true; });
        blocks = blocks.filter((_, i) => keep.has(i));
      }
      for (const [top, bottom, f] of blocks) {
        const delay = HIT_FRAMES + Math.trunc(CRUMBLE_STAGGER * (f.cy - top) / Math.max(1, bottom - top)) + rng.randint(0, CRUMBLE_JITTER);
        f.startFall(delay, between(-2, 2), 0, between(-0.08, 0.08));
        this.frags.push(f);
      }
    }
    crumbleDelayAt(b, y) {
      const [, top, , bottom] = b.rect;
      return HIT_FRAMES + Math.trunc(CRUMBLE_STAGGER * (y - top) / Math.max(1, bottom - top)) + AVATAR_FALL_DELAY;
    }

    // ---------------- 入力 ----------------
    onKey(sym, down) {
      if (down) {
        if (this.phase === 9) { if (this.skipGuard <= 0 && this.t >= ANY_KEY_AT) this.done = true; return; }
        if (SKIP_KEYS.includes(sym)) { this.skipToClear(); return; }
        this.keys.add(sym);
        if (this.phase === 6 && ["space", "w", "up"].includes(sym)) { this.tryJump(); this.idle = 0; }
      } else this.keys.delete(sym);
    }
    tryJump() {
      if (this.player.grounded) { this.player.vy = AV_JUMP_SPEED; this.player.grounded = false; FX.cue("jump"); }
    }
    onClick() { if (this.phase === 9 && this.skipGuard <= 0 && this.t >= ANY_KEY_AT) this.done = true; }

    // ---------------- 進行(ゲームのステップごとに1回) ----------------
    go(phase) { this.phase = phase; this.t = 0; }
    update(touchKeys) {
      this.touch = touchKeys || null;   // [Web版] スマホのタッチ操作(移動・ジャンプ)
      for (const k of ["player", "boss", "challenger", "core"]) { const o = this[k]; this.prev[k] = o ? [o.x, o.y] : null; }
      this.frame += 1; this.t += 1;
      if (this.skipGuard > 0) this.skipGuard -= 1;
      for (const f of this.frags) f.step(this.H);
      if (this.frame % 30 === 0) { this.frags = this.frags.filter(f => !f.dead); this.all = this.all.filter(f => !f.dead); }
      this["update" + this.phase]();
      this.updateBridge();
      if (this.rain) this.updateRain();
      if (this.flash > 0) this.flash -= 1;
      if (this.recolorFlash > 0) this.recolorFlash -= 1;
    }
    // 場面1 → 2: 止まっている間は何も動かさない(破片の delay が HIT_FRAMES から始まる)
    update1() {
      if (this.t >= HIT_FRAMES) {
        this.go(2); this.t = HIT_FRAMES;   // 破片と同じ時計で進める
        FX.cue("crumble");
        this.player.fallAt = this.crumbleDelayAt(this.P, this.player.y + AV_HALF_H);
        this.boss.fallAt = this.crumbleDelayAt(this.C, this.boss.y + AV_HALF_H);
      }
    }
    fallAvatar(a) {
      if (a.landed) return;
      if (a.y + AV_HALF_H >= this.floorY - 0.5) { a.y = this.floorY - AV_HALF_H; a.landed = true; return; }
      if (this.t < a.fallAt) return;
      a.vy = Math.min(AV_MAX_FALL, a.vy + AV_GRAVITY);
      a.y += a.vy;
      if (a.y + AV_HALF_H >= this.floorY) {
        a.y = this.floorY - AV_HALF_H;
        FX.onPlayerLand(a.x, this.floorY, AV_HALF_W, a.vy);
        a.vy = 0; a.landed = true;
      }
    }
    update2() {
      this.fallAvatar(this.player); this.fallAvatar(this.boss);
      const k = Math.min(1, Math.max(0, this.t - HIT_FRAMES) / WALL_FADE_FRAMES);   // 赤い壁がスゥーっと消える
      for (const w of this.walls) { w.frag.setColor(mix(w.fill, BG, k)); w.diag.setColor(mix("#ff3333", BG, k)); }
      const crumbleDone = this.t >= HIT_FRAMES + CRUMBLE_STAGGER + CRUMBLE_JITTER + 30;
      if (this.player.landed && this.boss.landed && k >= 1 && crumbleDone) {
        for (const w of this.walls) { w.frag.dead = true; w.diag.dead = true; }
        this.walls = [];
        this.go(3);
      }
    }
    update3() {
      const b = this.boss, t = this.t - BOSS_RISE_WAIT, [x0, y0, x1, y1] = this.C.rect, tx = (x0 + x1) / 2, ty = (y0 + y1) / 2;
      if (t <= 0) { b.sx = b.x; b.sy = b.y; return; }
      if (t <= BOSS_RISE_FRAMES) { const k = easeInOut(t / BOSS_RISE_FRAMES); b.x = b.sx + (tx - b.sx) * k; b.y = b.sy + (ty - b.sy) * k; return; }
      if (t <= BOSS_RISE_FRAMES + BOSS_SHAKE_FRAMES) { if (t === BOSS_RISE_FRAMES + 1) FX.cue("rumble"); return; }
      this.explodeBoss(tx, ty);
      this.go(4);
    }
    explodeBoss(x, y) {
      this.boss.visible = false;
      const [nx, ny] = BOSS_PIECES, pw = AV_HALF_W * 2 / nx, ph = AV_HALF_H * 2 / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x0 = x - AV_HALF_W + i * pw, y0 = y - AV_HALF_H + j * ph;
        const f = this.add(rectFrag(x0, y0, x0 + pw, y0 + ph, rng.choice(SHADOW_COLORS), "#000000"));   // [本家106] 影の自機の色
        const ang = Math.atan2(f.cy - y, f.cx - x) + between(-0.5, 0.5), sp = between(...BOSS_BURST_SPEED);
        f.startFall(0, Math.cos(ang) * sp, Math.sin(ang) * sp - 3, between(-0.3, 0.3), 0.35, 70);
        this.frags.push(f);
      }
      FX.shake(...BOSS_BOOM_SHAKE);
      FX.cue("boss_explode");
      this.flash = BOSS_FLASH_FRAMES;
      // 内側の枠線が爆散する(プレイヤーがボスの盤面へ行けるように)
      for (const s of this.statics) {
        if (s.role !== "inner") continue;
        const f = s.frag, d = s.board === "C" ? 1 : -1, sp = between(...LINE_BURST_SPEED);
        const ang = Math.atan2(f.cy - y, f.cx - x) + between(-0.6, 0.6);
        f.startFall(rng.randint(0, 6), Math.cos(ang) * sp * 0.6 - d * between(0, 2), Math.sin(ang) * sp - 2, between(-0.25, 0.25), 0.45, 60);
        this.frags.push(f);
      }
      this.statics = this.statics.filter(s => s.role !== "inner");
      this.buildBridge();
      // ボス側のNEXTは画面の外へ飛んでいく
      for (const s of this.statics) {
        if (s.role === "next" && s.board === "C") {
          const f = s.frag;
          f.startFall(rng.randint(0, 8), between(4, 8), between(-6, -2), between(-0.05, 0.05), 0, 0);
          f.vx += NEXT_FLY_SPEED; f.g = 0.15;
          this.frags.push(f);
        }
      }
      this.statics = this.statics.filter(s => !(s.role === "next" && s.board === "C"));
      this.core = { x, y, age: 0, sy: y, absorb: null };   // コアが現れる
    }
    // 予告ゲージとプレイヤー側のNEXTが崩れて、2つの盤面の間に引っかかる(偶然渡れる残骸の橋)
    buildBridge() {
      const gapX0 = this.P.rect[2], gapX1 = this.C.rect[0], gaugeX = {}, nextCells = [], nr = this.P.nextRect;
      for (const s of this.statics) {
        if (s.role === "gauge") gaugeX[s.board] = s.frag.cx;
        else if (s.role === "next" && s.board === "P" && s.frag.kind === "poly") nextCells.push([s.frag.cx, s.frag.cy, s.color]);
      }
      const top = this.P.rect[1];
      this.bridge = [];
      BRIDGE_WRECK.forEach(([rx, dy, w, h, ang, mat], i) => {
        const cx = gapX0 + (gapX1 - gapX0) * rx, cy = this.floorY + dy;
        let spin = between(-2.5, 2.5), color, sx, sy;
        if (mat.startsWith("gauge")) {
          color = GAUGE_COLOR; sx = gaugeX[mat.slice(-1)] ?? cx; sy = between(top + 200, this.floorY - 200);
          spin = Math.PI / 2 * (rng.random() < 0.5 ? 1 : -1);   // 縦のゲージが倒れて横になる
        } else if (mat === "next_line") {
          color = BRIDGE_LINE_COLOR; sx = between(nr[0], nr[2]); sy = rng.choice([nr[1], nr[3]]);
        } else if (nextCells.length) [sx, sy, color] = nextCells[i % nextCells.length];
        else { sx = (nr[0] + nr[2]) / 2; sy = nr[1] + 100; color = "#ff8800"; }
        const f = this.add(rectFrag(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, color, "#000000"));
        f.ang = ang; f.spin = spin;
        f.startFly(sx, sy, BRIDGE_STAGGER * i + 6, BRIDGE_FLY_FRAMES);
        this.frags.push(f);
        this.bridge.push({ frag: f, color, on: true });
      });
      // 橋にならなかった部分(ゲージ・NEXTの残り)は崩れ落ちる
      for (const s of this.statics) {
        if (!(s.role === "gauge" || (s.role === "next" && s.board === "P"))) continue;
        const f = s.frag;
        if (s.role === "gauge") {   // 長いゲージは、いくつかに割ってから落とす
          const x0 = f.cx - 7, x1 = f.cx + 7, y0 = f.cy + f.pts[0][1], y1 = f.cy + f.pts[2][1];
          f.dead = true;
          const n = 10;
          for (let k = 0; k < n; k++) {
            const piece = this.add(rectFrag(x0, y0 + (y1 - y0) * k / n, x1, y0 + (y1 - y0) * (k + 1) / n, GAUGE_BG, "#553333"));
            piece.startFall(rng.randint(0, 20), between(-1.5, 1.5), 0, between(-0.1, 0.1), CRUMBLE_GRAVITY, 50);
            this.frags.push(piece);
          }
        } else {
          f.startFall(rng.randint(0, 14), between(-1.5, 1.5), between(-2, 0), between(-0.1, 0.1), CRUMBLE_GRAVITY, 50);
          this.frags.push(f);
        }
      }
      this.statics = this.statics.filter(s => !(s.role === "gauge" || (s.role === "next" && s.board === "P")));
    }
    // 橋は、壊れた蛍光灯のようにチカチカする
    updateBridge() {
      for (const t of this.bridge) {
        const f = t.frag;
        if (f.dead || f.mode !== "static") continue;
        if (f.flash > 0) { f.flash -= 1; f.setColor(mix(t.color, "#ffffff", f.flash / 6)); continue; }
        if (rng.random() < BRIDGE_FLICKER) t.on = rng.random() < 0.7 ? !t.on : true;
        f.setColor(t.on ? t.color : mix(BG, t.color, BRIDGE_DIM));
      }
    }
    update4() {
      this.core.age += 1;
      if (this.t === CORE_SOUND_AT) FX.cue("core_appear");
      if (this.t >= CORE_GROW_FRAMES + CORE_WAIT) { this.core.sy = this.core.y; this.go(5); }
    }
    coreHoverY() { return this.floorY - CORE_HOVER_Y; }
    update5() {
      const co = this.core;
      co.age += 1;
      co.y = co.sy + (this.coreHoverY() - co.sy) * easeInOut(this.t / CORE_DESCEND_FRAMES);
      if (this.t >= CORE_DESCEND_FRAMES) { this.go(6); this.idle = 0; }
    }
    held(...names) { return names.some(n => this.keys.has(n)); }
    update6() {
      this.core.age += 1;
      this.core.y = this.coreHoverY() + CORE_BOB_PX * Math.sin(TAU * this.t / CORE_BOB_PERIOD);
      const p = this.player, tk = this.touch || {};
      if (tk.space && !this._touchJumpHeld) { this.tryJump(); this.idle = 0; }   // [Web版] タッチのジャンプ
      this._touchJumpHeld = !!tk.space;
      let move = 0;
      if (this.held("a", "left") || tk.a) move -= 1;
      if (this.held("d", "right") || tk.d) move += 1;
      this.idle = move ? 0 : this.idle + 1;
      p.moving = move !== 0;
      if (move) p.face = move > 0 ? "R" : "L";
      p.x = Math.max(this.leftX + AV_HALF_W, Math.min(this.rightX - AV_HALF_W, p.x + move * AV_MOVE_SPEED));
      // 重力と地面(2つの盤面の床と、その間の橋)
      p.vy = Math.min(AV_MAX_FALL, p.vy + AV_GRAVITY);
      p.y += p.vy;
      const onFloor = this.leftX <= p.x && p.x <= this.rightX;
      if (onFloor && p.y + AV_HALF_H >= this.floorY && p.y + AV_HALF_H - p.vy <= this.floorY + 1) {
        if (!p.grounded && p.vy > 0) FX.onPlayerLand(p.x, this.floorY, AV_HALF_W, p.vy);
        p.y = this.floorY - AV_HALF_H; p.vy = 0; p.grounded = true;
      } else p.grounded = false;
      if (p.y - AV_HALF_H > this.H + RESPAWN_BELOW) { const [x0, y0, x1] = this.P.rect; p.x = (x0 + x1) / 2; p.y = y0 - AV_HALF_H; p.vy = 0; }
      const co = this.core;
      if (Math.abs(p.x - co.x) <= AV_HALF_W + CORE_R + CORE_TOUCH_PAD && Math.abs(p.y - co.y) <= AV_HALF_H + CORE_R + CORE_TOUCH_PAD) this.touchCore();
    }
    touchCore() {
      this.go(7);
      this.keys.clear();
      this.core.absorb = [this.core.x, this.core.y];
      this.flash = 10;
      FX.shake(10, 16);
      FX.cue("core_touch");
      // プレイヤーとコア以外は、すべて崩れる
      const top = this.P.rect[1] - 40, bottom = this.floorY + BRIDGE_H;
      for (const s of this.statics) {
        const f = s.frag;
        f.startFall(Math.trunc(TOUCH_CRUMBLE_STAGGER * (f.cy - top) / Math.max(1, bottom - top)) + rng.randint(0, 6), between(-2, 2), 0, between(-0.1, 0.1), CRUMBLE_GRAVITY, 45);
        this.frags.push(f);
      }
      this.statics = [];
      for (const t of this.bridge) t.frag.startFall(TOUCH_CRUMBLE_STAGGER + rng.randint(0, 6), between(-1.5, 1.5), 0, between(-0.1, 0.1), CRUMBLE_GRAVITY, 45);
      this.bridge = [];
      this.startRain();
    }
    update7() {
      if (this.t === AUTH_AT) FX.cue("auth");
      if (this.t >= TF_START) this.updateTransform(this.t - TF_START);
      if (this.t >= REBUILD_AT) { this.startRebuild(); this.go(8); }
    }
    // ---------------- [本家106] 変身: 浮く → 黒いエネルギーが集まる → 黒い玉 → 弾けてボスの姿に ----------------
    updateTransform(t) {
      const p = this.player;
      if (!this.tf) {
        const [x0, , x1] = this.C.rect;
        this.tf = { sx: p.x, sy: p.y, tx: Math.max(x0 + AV_HALF_W + 20, Math.min(x1 - AV_HALF_W - 20, p.x)), parts: [], ring: 0, burst: false, cracks: null };
        p.moving = false;
      }
      const tf = this.tf, groundY = this.floorY - AV_HALF_H;
      if (t <= TF_RISE_FRAMES) {
        const k = easeInOut(t / TF_RISE_FRAMES);
        p.x = tf.sx + (tf.tx - tf.sx) * k; p.y = tf.sy + (groundY - TF_RISE_PX - tf.sy) * k;
      } else if (t < TF_BURST_AT + TF_HOVER) {
        p.y = groundY - TF_RISE_PX + 3 * Math.sin(t * 0.08);   // ふわふわ
      } else if (t <= TF_BURST_AT + TF_HOVER + TF_DESCEND_FRAMES) {
        const k = easeInOut((t - TF_BURST_AT - TF_HOVER) / TF_DESCEND_FRAMES);
        p.y = groundY - TF_RISE_PX * (1 - k);
        if (t === TF_BURST_AT + TF_HOVER + TF_DESCEND_FRAMES) { p.y = groundY; FX.onPlayerLand(p.x, this.floorY, AV_HALF_W, 9.0); FX.shake(6, 10); }
      }
      if (t === TF_GATHER_AT) FX.cue("rumble");
      // 黒いエネルギー: 遠くから玉の中心へ吸い込まれていく(上限あり)
      if (TF_GATHER_AT <= t && t < TF_BURST_AT - 12 && tf.parts.length < TF_PARTS_MAX) {
        for (let i = 0; i < TF_PARTS_PER_FRAME; i++)
          tf.parts.push({ a: between(0, TAU), d: between(...TF_PART_DIST), sp: between(1.5, 3.0), len: between(14, 34), curl: between(-0.025, 0.025) });
      }
      for (const q of tf.parts) { q.sp *= 1.07; q.d -= q.sp; q.a += q.curl; }
      tf.parts = tf.parts.filter(q => q.d > 10);
      if (t === TF_ORB_SHAKE_AT) {   // 玉に走る赤いひび(形は最初に決めておく)
        tf.cracks = [];
        for (let i = 0; i < 7; i++) {
          const a = TAU * i / 7 + between(-0.3, 0.3), pts = [[0.15, 0]];
          for (const rr of [0.45, 0.75, 1.0]) pts.push([rr, between(-0.25, 0.25)]);
          tf.cracks.push([a, pts]);
        }
      }
      if (t === TF_BURST_AT) this.burstOrb();
      if (tf.ring > 0) tf.ring -= 1;
    }
    burstOrb() {
      const p = this.player, tf = this.tf;
      tf.burst = true; tf.parts = []; tf.ring = TF_RING_FRAMES;
      p.who = "boss100"; p.face = "L";   // ボスの姿に(左の盤面の挑戦者の方を向く)
      this.setBossColor();
      this.flash = BOSS_FLASH_FRAMES; this.recolorFlash = RECOLOR_FLASH;
      FX.shake(...BOSS_BOOM_SHAKE); FX.cue("recolor");
      for (let i = 0; i < TF_SHARDS; i++) {
        const sz = between(6, 15), oy = p.y - TF_ORB_LIFT;
        const f = rectFrag(p.x - sz / 2, oy - sz / 2, p.x + sz / 2, oy + sz / 2, rng.choice([TF_DARK, TF_DARK, "#1a0a10", TF_CRIMSON]), "#3a0a14");
        const ang = between(0, TAU), sp = between(5, 14);
        f.startFall(0, Math.cos(ang) * sp, Math.sin(ang) * sp - 2, between(-0.3, 0.3), 0.3, 55);
        this.frags.push(f); this.tfShards.push(f);
      }
    }

    // ---------------- 緑のプログラムの背景(横書きのコードの行が、下から上へ流れる) ----------------
    codeText(layer) {
      if (rng.random() > layer.fillRate) return "";
      if (layer === CODE_LAYERS[0]) { const a = []; for (let i = 0; i < 4; i++) a.push(rng.choice(CODE_LINES)); return a.join("    "); }
      return rng.choice(CODE_LINES);
    }
    codeX(layer) {
      if (layer === CODE_LAYERS[0]) return -between(0, 300);
      return rng.choice([40, 40, 320, 700, 1100, 1350]) + between(-30, 30);   // 手前: 段落のように固まる
    }
    startRain() {
      FX.cue("code_rain");
      const layers = CODE_LAYERS.map(cfg => {
        const n = Math.trunc(this.H / cfg.line) + 2, rows = [];
        for (let i = 0; i < n; i++) rows.push({ x: this.codeX(cfg), y: i * cfg.line, text: this.codeText(cfg), bright: between(...cfg.bright), hi: 0 });
        return { cfg, rows, span: n * cfg.line };
      });
      this.rain = { layers, level: 0, target: 1, speed: 1 / CODE_FADE_IN };
    }
    updateRain() {
      const r = this.rain;
      if (r.level !== r.target) r.level += Math.max(-r.speed, Math.min(r.speed, r.target - r.level));
      if (r.level <= 0 && r.target === 0) { this.rain = null; return; }
      const front = r.layers[r.layers.length - 1];
      if (this.frame % CODE_HI_EVERY === 0) rng.choice(front.rows).hi = CODE_HI_EVERY * 2;   // 実行中の行を光らせる
      for (const lay of r.layers) {
        for (const row of lay.rows) {
          row.y -= lay.cfg.speed;
          if (row.hi > 0) row.hi -= 1;
          if (row.y < -lay.cfg.line) {   // 上に出た行は、下へ回して別の文にする
            row.y += lay.span; row.bright = between(...lay.cfg.bright); row.x = this.codeX(lay.cfg); row.text = this.codeText(lay.cfg);
          }
        }
      }
    }
    drawRain() {
      const r = this.rain;
      if (!r) return;
      const lv = Math.round(r.level * 100) / 100;
      TK.rect(0, 0, this.W, this.H, { fill: mix(BG, CODE_BG, lv), outline: "" });
      if (lv <= 0) return;
      for (const lay of r.layers) for (const row of lay.rows) {
        if (!row.text) continue;
        const col = row.hi > 0 ? CODE_HI : CODE_COLOR, k = row.hi > 0 ? 1 : row.bright;
        TK.text(row.x, row.y - lay.cfg.speed * FX.alpha, { text: row.text, fill: mix(CODE_BG, col, k * lv), font: lay.cfg.font, anchor: "w" });
      }
    }

    // ---------------- 場面8: 再構築 ----------------
    layoutFrags(fly) {
      this.statics = [];
      const frags = [];
      for (const [key, inner] of [["P", "right"], ["C", "left"]]) {
        const b = this.info.boards[key];
        for (const [role, f] of this.boardLines(b, inner)) { frags.push(f); this.statics.push({ role, board: key, frag: f }); }
        const [x0, y0, x1, y1] = b.nextRect;
        for (const [a, b2, c, d] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) {
          for (const f of lineFrags(a, b2, c, d, NEXT_FRAME_COLOR, 2, 60)) { this.add(f); frags.push(f); this.statics.push({ role: "next", board: key, frag: f, color: NEXT_FRAME_COLOR }); }
        }
        const f = this.add(new Frag("text", (x0 + x1) / 2, y0 + 24, { fill: "#aaaaaa", text: "NEXT", font: ["Arial", 16, "bold"] }));
        frags.push(f); this.statics.push({ role: "next", board: key, frag: f, color: "#aaaaaa" });
      }
      if (fly) {
        const top = this.P.rect[1], bottom = this.floorY;
        for (const f of frags) {
          const k = (bottom - f.cy) / Math.max(1, bottom - top);   // 下の段から先に
          f.spin = between(-1.5, 1.5);
          f.startFly(f.cx + between(-120, 120), this.H + between(40, 260), REBUILD_DELAY + Math.trunc(REBUILD_STAGGER * k) + rng.randint(0, 6), REBUILD_FLY_FRAMES);
          this.frags.push(f);
        }
      }
    }
    startRebuild() {
      FX.cue("rebuild");
      if (this.rain) { this.rain.target = 0; this.rain.speed = 1 / CODE_FADE_OUT; }
      this.layoutFrags(true);
      const p = this.player, [x0, , x1] = this.C.rect;
      p.x = Math.max(x0 + AV_HALF_W + 20, Math.min(x1 - AV_HALF_W - 20, p.x));
      p.y = this.floorY - AV_HALF_H; p.vy = 0;
      this.core = null;
    }
    setBossColor() { const p = this.player; p.fill = BOSS_FILL; p.outline = BOSS_OUTLINE; p.w = BOSS_OUTLINE_W; p.who = "boss100"; p.face = "L"; }   // [本家106]
    dropChallenger() { const [x0, , x1] = this.P.rect; this.challenger = { x: (x0 + x1) / 2, y: -AV_HALF_H * 2, vy: 0, landed: false, landT: null }; }
    update8() {
      if (this.t === RECOLOR_AT && this.player.who !== "boss100") { FX.cue("recolor");   /* [本家106] ふつうは変身で、もう変わっている */ this.setBossColor(); this.recolorFlash = RECOLOR_FLASH; FX.shake(6, 10); }
      if (this.t === CHALLENGER_AT + (window.MOBILE && MOBILE.active() ? MOBILE_CHALLENGER_EXTRA : 0)) this.dropChallenger();   // [Web版] スマホモードは、左の盤面へスクロールし終わってから
      const ch = this.challenger;
      if (ch && !ch.landed) {
        ch.vy = Math.min(AV_MAX_FALL, ch.vy + AV_GRAVITY); ch.y += ch.vy;
        if (ch.y + AV_HALF_H >= this.floorY) {
          ch.y = this.floorY - AV_HALF_H;
          FX.onPlayerLand(ch.x, this.floorY, AV_HALF_W, ch.vy);
          FX.shake(...CHALLENGER_SHAKE);
          ch.landed = true; ch.landT = this.t;
        }
      }
      if (ch && ch.landed && this.t - ch.landT >= CLEAR_AFTER_LAND) this.enterClear();
    }
    enterClear() { this.go(9); FX.cue("game_clear"); this.unlockSaved = true; this.flash = 8; }
    update9() { if (this.t === UNLOCK_AT && !this.noUnlock) FX.cue("unlock"); }   // [Web版] noUnlock: タイトルからの挑戦・裏コマンドは解禁の表示を出さない
    // Enter: 途中を飛ばして、場面9の画面(再構築の後)にする
    skipToClear() {
      if (this.phase === 9) return;
      for (const f of this.all) f.dead = true;
      this.all = []; this.frags = []; this.walls = []; this.statics = []; this.bridge = []; this.rain = null;
      this.tf = null; this.tfShards = [];   // [本家106]
      this.layoutFrags(false);
      this.boss.visible = false; this.core = null;
      const p = this.player, [x0, , x1] = this.C.rect;
      p.x = (x0 + x1) / 2; p.y = this.floorY - AV_HALF_H;
      this.setBossColor();
      this.dropChallenger();
      Object.assign(this.challenger, { y: this.floorY - AV_HALF_H, landed: true });
      this.keys.clear();
      this.enterClear();
      this.flash = 0;
      this.skipGuard = SKIP_GUARD;
      this.prev = {};
    }

    // ---------------- 描画 ----------------
    pos(key, o) {   // 次のステップまでの間を補った位置(大きく動いたときは補わない)
      const pv = this.prev[key];
      if (!pv || Math.abs(o.x - pv[0]) > 80 || Math.abs(o.y - pv[1]) > 80) return [o.x, o.y];
      return [pv[0] + (o.x - pv[0]) * FX.alpha, pv[1] + (o.y - pv[1]) * FX.alpha];
    }
    avatarRect(x, y, fill, outline, w = 2, dx = 0, dy = 0) {
      TK.rect(x - AV_HALF_W + dx, y - AV_HALF_H + dy, x + AV_HALF_W + dx, y + AV_HALF_H + dy, { fill, outline, width: w });
    }
    // [本家106] ドット絵で描く(足もとを当たり判定の下端に)。描けたら true。
    //   white: 0〜1。白く光る強さ(本家と同じく、白い絵を出すフレームの割合で表す)
    sprite(who, st, face, x, y, dx = 0, dy = 0, white = 0) {
      const w = white > 0.05 && (white >= 0.9 || (this.frame % 4) < Math.round(white * 4));
      return PSPRITE.drawPose(TK.ctx, who, st, face, Math.round(x + dx), Math.round(y + AV_HALF_H + dy), w);
    }
    playerState() {
      const p = this.player;
      if (this.phase === 2) return p.landed ? "idle" : "fall";
      if (this.phase === 6) {
        if (!p.grounded) return p.vy < 0 ? "rise" : "fall";
        if (p.moving) return RUN_ORDER[Math.floor(this.frame / RUN_FRAMES_PER_STEP) % 4];
        return "idle";
      }
      if (this.phase === 7 && this.tf) {
        const t = this.t - TF_START;
        if (t < TF_BURST_AT) return "rise";
        if (t < TF_BURST_AT + TF_HOVER) return "air";
        if (t < TF_BURST_AT + TF_HOVER + TF_DESCEND_FRAMES) return "fall";
      }
      return "idle";
    }
    // [本家106] 黒いエネルギー・黒い玉・弾けた赤い輪
    drawTransform() {
      const tf = this.tf;
      if (!tf || this.phase !== 7) return;
      const t = this.t - TF_START, [px, py] = this.pos("player", this.player), g = TK.ctx;
      let ox = px, oy = py - TF_ORB_LIFT;
      for (const q of tf.parts) {
        const ca = Math.cos(q.a), sa = Math.sin(q.a);
        const pts = [ox + ca * (q.d + q.len), oy + sa * (q.d + q.len), ox + ca * q.d, oy + sa * q.d];
        TK.line(pts, { fill: TF_DARK, width: 4 }); TK.line(pts, { fill: TF_CRIMSON, width: 1 });
      }
      if (TF_ORB_AT <= t && t < TF_BURST_AT) {
        const r = TF_ORB_R * easeOut((t - TF_ORB_AT) / TF_ORB_GROW);
        if (t >= TF_ORB_SHAKE_AT) { const amp = 5 * (t - TF_ORB_SHAKE_AT) / (TF_BURST_AT - TF_ORB_SHAKE_AT); ox += between(-amp, amp); oy += between(-amp, amp); }
        const pulse = 0.5 + 0.5 * Math.sin(this.frame * 0.25), ra = r * (1.3 + 0.1 * pulse);
        TK.oval(ox - ra, oy - ra, ox + ra, oy + ra, { fill: "#2a0010", outline: "", stipple: "gray50" });
        TK.oval(ox - r, oy - r, ox + r, oy + r, { fill: TF_DARK, outline: TF_CRIMSON, width: 3 });
        const rot = this.frame * 6, rs = r * 0.68;   // 中でうずまく赤い筋(本家の create_arc: 反時計回りの角度)
        g.strokeStyle = TF_CRIMSON; g.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const st = (rot + 120 * i) * Math.PI / 180;
          g.beginPath(); g.arc(ox, oy, rs, -st, -(st + 55 * Math.PI / 180), true); g.stroke();
        }
        if (t >= TF_ORB_SHAKE_AT && tf.cracks) {
          const n = 1 + Math.trunc(tf.cracks.length * (t - TF_ORB_SHAKE_AT) / (TF_BURST_AT - TF_ORB_SHAKE_AT));
          for (const [a, pts] of tf.cracks.slice(0, n)) TK.line(pts.flatMap(([rr, da]) => [ox + Math.cos(a + da) * r * rr, oy + Math.sin(a + da) * r * rr]), { fill: TF_RED, width: 2 });
        }
      }
      if (tf.ring > 0) {
        const k = 1 - tf.ring / TF_RING_FRAMES, rr = 20 + 190 * easeOut(k);
        TK.oval(ox - rr, oy - rr, ox + rr, oy + rr, { fill: "", outline: mix(TF_RED, BG, k), width: Math.max(1, Math.round(7 * (1 - k))) });
      }
    }
    drawBoss() {
      const b = this.boss;
      if (!b.visible) return;
      let dx = 0, dy = 0, cracks = 0, white = 0;
      if (this.phase === 1) white = Math.floor(this.t / 3) % 2 === 0 ? 1 : 0;   // 撃たれた瞬間の点滅
      if (this.phase === 3) {
        const t = this.t - BOSS_RISE_WAIT - BOSS_RISE_FRAMES;
        if (t > 0) {
          if (this._shakeFrame !== this.frame) { const amp = BOSS_SHAKE_MAX * Math.min(1, t / BOSS_SHAKE_FRAMES); this._shake = [between(-amp, amp), between(-amp * 0.5, amp * 0.5)]; this._shakeFrame = this.frame; }
          [dx, dy] = this._shake;
          cracks = BOSS_CRACK_AT.filter(a => t >= a).length;
          white = Math.max(0, (t - BOSS_SHAKE_FRAMES + 16) / 16);
        }
      }
      const [bx, by] = this.pos("boss", b);
      const bst = (this.phase === 2 && !b.landed) ? "fall" : "idle";
      if (!this.sprite("boss100", bst, "L", bx, by, dx, dy, white))   // [本家106] 影の自機の絵
        this.avatarRect(bx, by, mix(BOSS_FILL, "#ffffff", white), BOSS_OUTLINE, BOSS_OUTLINE_W, dx, dy);
      const crackLines = [
        [[-4, -AV_HALF_H], [3, -12], [-5, 2], [2, 14]],
        [[AV_HALF_W, -6], [4, 0], [9, 10], [0, AV_HALF_H]],
        [[-AV_HALF_W, 8], [-6, 12], [-10, 22], [-3, AV_HALF_H]],
      ];
      for (let i = 0; i < cracks; i++) TK.line(crackLines[i].flatMap(([px, py]) => [bx + px + dx, by + py + dy]), { fill: TF_RED, width: 2 });   // [本家106] 影の自機に走る赤いひび
    }
    drawCore() {
      const co = this.core;
      if (!co) return;
      const grow = easeOut(co.age / CORE_GROW_FRAMES);
      let [x, y] = this.pos("core", co), r = CORE_R * grow;
      if (co.absorb) {   // プレイヤーへ吸い込まれる
        const k = easeInOut(this.t / ABSORB_FRAMES);
        if (k >= 1) return;
        const p = this.player;
        x = co.absorb[0] + (p.x - co.absorb[0]) * k; y = co.absorb[1] + (p.y - co.absorb[1]) * k; r = CORE_R * (1 - k);
      }
      if (r <= 0.5) return;
      const fr = this.frame + FX.alpha, pulse = 0.5 + 0.5 * Math.sin(fr * 0.12);
      const rr = r * CORE_GLOW_R;
      TK.oval(x - rr, y - rr, x + rr, y + rr, { fill: mix(BG, CORE_GLOW, CORE_GLOW_ALPHA), outline: "", stipple: "gray25" });
      const rot = fr * 0.03, ray = mix(BG, CORE_GLOW, CORE_RAY_ALPHA);
      for (let i = 0; i < CORE_RAYS; i++) {
        const a = rot + TAU * i / CORE_RAYS, r0 = r * 1.3, r1 = r * (1.8 + 0.3 * pulse);
        TK.line([x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1], { fill: ray, width: 1 });
      }
      TK.polygon([x, y - r * 1.25, x + r, y, x, y + r * 1.25, x - r, y], { fill: mix(CORE_COLOR, "#ffffff", 0.3 * pulse), outline: "#ffffff", width: 2 });
      const rc = r * 0.35;
      TK.oval(x - rc, y - rc, x + rc, y + rc, { fill: "#ffffff", outline: "" });
    }
    drawPlayer() {
      const p = this.player;
      let fill = p.fill;
      if (this.recolorFlash > 0) fill = mix(fill, "#ffffff", this.recolorFlash / RECOLOR_FLASH);
      const [x, y] = this.pos("player", p);
      if (this.phase === 7 && this.core && this.core.absorb) {
        const glow = Math.max(0, 1 - Math.abs(this.t - ABSORB_FRAMES) / 30);
        if (glow > 0) { const r = AV_HALF_H + 18 * glow; TK.oval(x - r, y - r, x + r, y + r, { fill: CORE_GLOW, outline: "", stipple: "gray25" }); }
        fill = mix(fill, "#ffffff", glow * 0.8);
      }
      // [本家106] ドット絵で。黒い玉に包まれている間は描かない
      let white = this.recolorFlash > 0 ? this.recolorFlash / RECOLOR_FLASH : 0;
      if (this.phase === 7 && this.core && this.core.absorb) white = Math.max(white, Math.max(0, 1 - Math.abs(this.t - ABSORB_FRAMES) / 30) * 0.8);
      if (this.phase === 7 && this.tf) { const t = this.t - TF_START; if (TF_ORB_AT + TF_ORB_GROW * 0.6 <= t && t < TF_BURST_AT) return; }
      if (this.sprite(p.who, this.playerState(), p.face, x, y, 0, 0, white)) return;
      this.avatarRect(x, y, fill, p.outline, p.w);
    }
    drawArrow() {
      if (this.phase !== 6 || this.idle < ARROW_IDLE_FRAMES) return;
      const gx = (this.P.rect[2] + this.C.rect[0]) / 2, y = this.floorY - 150 + ARROW_BOB_PX * Math.sin((this.frame + FX.alpha) * 0.08);
      const col = mix(BG, "#ffffff", Math.min(1, (this.idle - ARROW_IDLE_FRAMES) / 20)), w = 120, h = 70;
      TK.polygon([gx - w / 2, y - h * 0.22, gx + w * 0.08, y - h * 0.22, gx + w * 0.08, y - h / 2, gx + w / 2, y, gx + w * 0.08, y + h / 2, gx + w * 0.08, y + h * 0.22, gx - w / 2, y + h * 0.22], { fill: col, outline: "" });
    }
    authInfo() {   // [Web版] スマホモード: 「認証サレマシタ」をスマホの盤面の真ん中に描くための情報
      if (this.phase !== 7) return null;
      const t = this.t - AUTH_AT;
      if (t < 0 || t >= AUTH_FRAMES) return null;
      const k = t < 10 ? easeOut(t / 10) : t > AUTH_FRAMES - 10 ? easeOut((AUTH_FRAMES - t) / 10) : 1;
      return { k, text: AUTH_TEXT, color: Math.floor(t / 20) % 2 === 0 ? "#66ff99" : "#ccffdd" };
    }
    drawAuth() {
      if (this.phase !== 7) return;
      if (window.MOBILE && MOBILE.playView()) return;   // [Web版] スマホモードでは mobile_mode.js が描く
      const t = this.t - AUTH_AT;
      if (t < 0 || t >= AUTH_FRAMES) return;
      const cx = this.W / 2, cy = this.H / 2;
      const k = t < 10 ? easeOut(t / 10) : t > AUTH_FRAMES - 10 ? easeOut((AUTH_FRAMES - t) / 10) : 1;
      const w = 760 * k, h = 170 * Math.min(1, k * 1.3);
      TK.rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, { fill: "#001a08", outline: "#00ff66", width: 3 });
      if (k >= 1) TK.text(cx, cy, { text: AUTH_TEXT, fill: Math.floor(t / 20) % 2 === 0 ? "#66ff99" : "#ccffdd", font: AUTH_FONT });
    }
    drawClear() {
      if (this.phase !== 9) return;
      const t = this.t, cx = this.W / 2;
      TK.rect(0, 170, this.W, 820, { fill: "#000000", outline: "", stipple: "gray50" });   // 文字を読みやすくする帯
      const i = Math.min(CLEAR_POP_SIZES.length - 1, Math.trunc(t * CLEAR_POP_SIZES.length / CLEAR_POP_FRAMES));
      const font = [CLEAR_FONT[0], CLEAR_POP_SIZES[i], CLEAR_FONT[2]];
      TK.text(cx + 5, 285, { text: CLEAR_TEXT, fill: "#332200", font });
      TK.text(cx, 280, { text: CLEAR_TEXT, fill: CLEAR_COLOR, font });
      const st = this.stats, secs = Math.trunc(st.time), p2 = (n) => String(n).padStart(2, "0");
      const tstr = secs >= 3600 ? `${Math.floor(secs / 3600)}:${p2(Math.floor(secs / 60) % 60)}:${p2(secs % 60)}` : `${Math.floor(secs / 60)}:${p2(secs % 60)}`;
      const lines = [["FINAL SCORE", String(st.score)], ["PLAY TIME", tstr], ["DAMAGE TAKEN", String(st.hits)]];
      for (let j = 0; j < lines.length; j++) {
        if (t < STATS_AT[j]) break;
        const y = 410 + j * 56;
        TK.text(cx - 40, y, { text: lines[j][0], fill: "#aaaacc", font: STATS_FONT, anchor: "e" });
        TK.text(cx + 40, y, { text: lines[j][1], fill: "#ffffff", font: STATS_FONT, anchor: "w" });
      }
      if (t >= UNLOCK_AT && !this.noUnlock) {
        const k = easeOut((t - UNLOCK_AT) / 12), w = 720 * k, h = 130 * k, y = 690;
        TK.rect(cx - w / 2, y - h / 2, cx + w / 2, y + h / 2, { fill: "#1a1030", outline: "#cc66ff", width: 3 });
        if (k >= 1) {
          TK.text(cx, y - 24, { text: UNLOCK_TITLE, fill: "#ee99ff", font: ["Arial", 30, "bold"] });
          TK.text(cx, y + 26, { text: UNLOCK_TEXT, fill: "#ffffff", font: ["Arial", 24] });
        }
      }
      if (t >= ANY_KEY_AT && this.skipGuard <= 0 && Math.floor(t / 30) % 2 === 0) TK.text(cx, 790, { text: ANY_KEY_TEXT, fill: "#aaaacc", font: ["Arial", 22, "bold"] });
    }
    draw() {
      this.drawRain();                       // 緑のプログラムの背景は一番奥
      for (const f of this.all) f.draw();    // 盤面の線・ブロック・橋など(作った順)
      this.drawBoss();
      if (this.challenger) {
        const [x, y] = this.pos("challenger", this.challenger);
        if (!this.sprite("player", this.challenger.landed ? "idle" : "fall", "R", x, y))   // [本家106]
          this.avatarRect(x, y, CHALLENGER_FILL, CHALLENGER_OUTLINE, CHALLENGER_OUTLINE_W);
      }
      this.drawCore();                       // [本家93] コアはプレイヤーの後ろ
      this.drawPlayer();
      this.drawTransform();                  // [本家106]
      if (this.tfShards.length) { for (const f of this.tfShards) f.draw(); if (this.frame % 30 === 0) this.tfShards = this.tfShards.filter(f => !f.dead); }
      this.drawArrow();
      FX.drawLandDust();
      this.drawAuth();
      if (this.flash > 0) {
        const k = this.flash / Math.max(HIT_FLASH_FRAMES, BOSS_FLASH_FRAMES);
        TK.rect(0, 0, this.W, this.H, { fill: "#ffffff", outline: "", stipple: k > 0.5 ? "gray50" : (k > 0.25 ? "gray25" : "gray12") });
      }
      this.drawClear();
    }
  }
  Ending100F.AUTH_AT = AUTH_AT; Ending100F.UNLOCK_AT = UNLOCK_AT;   // [Web版] ランキングの名前入力・登録の確認を出すタイミング
  window.Ending100F = Ending100F;
})();
