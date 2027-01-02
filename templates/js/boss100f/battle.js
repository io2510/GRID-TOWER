// 100Fボス戦 (PLAYER vs CPU) の進行・入力・描画 (boss100f_battle.py + test_play.py の draw の移植)
// 本体(main.js)との窓口: start(hp) / update() / draw(ctx) / onKeyDown(sym, repeat) / onKeyUp(sym) / stop()
(function (root) {
"use strict";

const B = root.B100, AI = root.B100AI;

const SCREEN_W = 1920, SCREEN_H = 1080;
const CELL_PX = 40, NEXT_PANEL_W = 180, NEXT_PANEL_GAP = 30, SIDE_GAP = 100, BOARD_TOP = 60;   // [本家89] 40→60(画面下の文字をやめた分、上下の余白をそろえた)
// [本家93/94] 自機の色(boss100f_data.py と同じ)・[本家98] 背景のマス目は点線
const PLAYER_AVATAR_FILL = "#00ff88", PLAYER_AVATAR_OUTLINE = "#005522", PLAYER_AVATAR_OUTLINE_W = 2;
const BOSS_AVATAR_FILL = "#ffcc33", BOSS_AVATAR_OUTLINE = "#ffffff", BOSS_AVATAR_OUTLINE_W = 3;
const GRID_LINE_COLOR = "#333333", GRID_LINE_DASH = [8, 10];
const COUNTDOWN_SECONDS = 5, ASSUMED_FPS = 60, START_HOLD_FRAMES = 30, RESULT_HOLD_FRAMES = 120;
const FONT = "'DotGothic16', sans-serif";
const GENOME_LABEL = "boss100f_trained_genome_v8";

function hexToRgb(c) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || "");
  if (!m) return [51, 51, 51];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
const _darkCache = {};
function darken(color, factor) {
  const key = color + "|" + factor;
  if (_darkCache[key]) return _darkCache[key];
  const [r, g, b] = hexToRgb(color);
  const h = (v) => ("0" + Math.floor(v * factor).toString(16)).slice(-2);
  return (_darkCache[key] = "#" + h(r) + h(g) + h(b));
}

// [Web版] 難易度調整: NORMAL(ストーリーの100F)では、CPUはブロックが出てからこのコマ数(1秒=34コマ)経つまで置かない。
//   仮の値。プレイヤーの置く時間の記録がたまったら、その値に合わせる。
const B100_NORMAL_CPU_MIN_FRAMES = 34;

class Battle100F {
  constructor() { this.active = false; this.hard = false; this._reset(); }
  _reset() {
    this.player = null; this.cpu = null; this.client = null;
    this.countdownFrame = 0; this.matchStarted = false;
    this.result = null; this.resultTimer = 0;
  }

  // [Web版] hard = true で、CPUの置く速さの制限なし(HARD)。false(NORMAL)は B100_NORMAL_CPU_MIN_FRAMES
  start(playerHp, hard) {
    if (this.active) this.stop();
    this.hard = !!hard;
    PSPRITE.reset100();   // [本家104] 盤面の自機の絵の向きを最初に戻す
    const g = AI.GENOME_V8;
    const boardW = B.MAP_WIDTH * CELL_PX + NEXT_PANEL_GAP + NEXT_PANEL_W;
    const totalW = boardW * 2 + SIDE_GAP;
    const marginX = Math.floor((SCREEN_W - totalW) / 2);
    this.client = B.createThinkClient();
    const queue = new B.SharedPieceQueue();
    this.player = new B.TetrisBoard({
      originX: marginX, originY: BOARD_TOP, name: "P", isCpu: false, cellPx: CELL_PX, pieceQueue: queue,
      nextPanelW: NEXT_PANEL_W, nextPanelGap: NEXT_PANEL_GAP,
      avatarHp: Math.max(1, Math.min(B.AVATAR_MAX_HP, Math.ceil(playerHp))),
    });
    this.cpu = new B.TetrisBoard({
      originX: marginX + boardW + SIDE_GAP, originY: BOARD_TOP, name: "C", isCpu: true, cellPx: CELL_PX, pieceQueue: queue,
      nextPanelW: NEXT_PANEL_W, nextPanelGap: NEXT_PANEL_GAP,
      thinkClient: this.client, pieceWeights: AI.toPieceWeights(g), avatarWeights: AI.toAvatarWeights(g),
      cpuMinPieceFrames: this.hard ? 0 : B100_NORMAL_CPU_MIN_FRAMES,
    });
    this.player.opponent = this.cpu; this.cpu.opponent = this.player;
    this.countdownFrame = 0; this.matchStarted = false; this.result = null; this.resultTimer = 0;
    this.active = true;
  }

  stop() {
    if (this.client) { try { this.client.shutdown(); } catch (e) {} }
    this.active = false;
    this._reset();
  }

  // ---------- 入力 ----------
  onKeyDown(sym, repeat) {
    if (!this.active || !this.matchStarted || this.result !== null) return;
    const b = this.player;
    if (b.gameOver) return;
    if (sym === "left") b.setMoveHeld("left", true);
    else if (sym === "right") b.setMoveHeld("right", true);
    else if (sym === "down") b.setFastFallHeld(true);
    else if (sym === "a") b.avatar.setMoveHeld("left", true);
    else if (sym === "d") b.avatar.setMoveHeld("right", true);
    else if (sym === "s") b.avatar.setCrouchHeld(true);
    else if (repeat) return; // 回転・ハードドロップ・ジャンプはキーリピートで連打させない
    else if (sym === "q") b.tryRotate(-1);
    else if (sym === "e") b.tryRotate(1);
    else if (sym === "up") b.hardDrop();
    else if (sym === "space") b.avatar.requestJump();
  }

  onKeyUp(sym) {
    if (!this.active || !this.player) return;
    const b = this.player;
    if (sym === "left") b.setMoveHeld("left", false);
    else if (sym === "right") b.setMoveHeld("right", false);
    else if (sym === "down") b.setFastFallHeld(false);
    else if (sym === "a") b.avatar.setMoveHeld("left", false);
    else if (sym === "d") b.avatar.setMoveHeld("right", false);
    else if (sym === "s") b.avatar.setCrouchHeld(false);
  }

  releaseAll() {
    for (const k of ["left", "right", "down", "a", "d", "s"]) this.onKeyUp(k);
  }

  // ---------- 更新 ----------
  // 戻り値: "running" / "victory" / "defeat"
  update() {
    if (!this.active) return "running";
    // [本家104][本家106] 盤面の自機の絵の向き・走りのコマ(左: 自機 / 右: 影の自機)
    for (const [who, b] of [["player", this.player], ["boss100", this.cpu]]) {
      if (b && b.avatar) { const a = b.avatar; PSPRITE.step100(who, { x: b.originX + a.x, y: b.originY + a.y, vx: a.vx, vy: a.vy, isGrounded: a.isGrounded, isCrouching: a.isCrouching }); }
    }
    if (!this.matchStarted) {
      this.countdownFrame += 1;
      if (this.countdownFrame >= COUNTDOWN_SECONDS * ASSUMED_FPS + START_HOLD_FRAMES) this.matchStarted = true;
      return "running";
    }
    if (this.result === null) {
      this.player.update();
      this.cpu.update();
      if (this.player.gameOver) this.result = "defeat";
      else if (this.cpu.gameOver) this.result = "victory";
      return "running";
    }
    this.resultTimer += 1;
    if (this.resultTimer >= RESULT_HOLD_FRAMES) return this.result;
    return "running";
  }

  playerHp() { return this.player ? this.player.avatar.hp : 0; }

  // ---------- 描画 ----------
  // view(演出側 fx_100f.js が渡す。描画だけ):
  //   rows[name]      … 表示用の盤面(行が消える様子の再生中)。null ならいつもの盤面
  //   flash[name]     … Map(行番号 → 白さ)  / cellOff[name] … マスと壁を下にずらす量(せり上がり)
  //   ghostOff[name]  … 影(と、一緒に押し上げられた自機)をずらす量 / avatarOff[name]
  //   hideAvatar[name]… 自機を描かない(ヒットストップ中)
  draw(ctx, view = {}) {
    if (!this.active) return;
    ctx.save();
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#111122"; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    this._drawBoard(ctx, this.player, view);
    this._drawBoard(ctx, this.cpu, view);
    ctx.restore();
  }

  // カウントダウン・決着の文字(演出より手前に描くため、別に呼ぶ。本家 [100])
  drawTexts(ctx, showResult = true) {
    if (!this.active) return;
    if (!this.matchStarted) {
      const remaining = COUNTDOWN_SECONDS - Math.floor(this.countdownFrame / ASSUMED_FPS);
      if (remaining > 0) TK.text(SCREEN_W / 2, SCREEN_H / 2, { text: String(remaining), fill: "#ffff00", font: ["Arial", 120, "bold"] });
      else TK.text(SCREEN_W / 2, SCREEN_H / 2, { text: "START!", fill: "#00ff88", font: ["Arial", 90, "bold"] });
    }
    if (this.result !== null && showResult) {
      TK.text(SCREEN_W / 2, SCREEN_H / 2, { text: this.result === "victory" ? "VICTORY!" : "DEFEAT...", fill: this.result === "victory" ? "#ffdd00" : "#ff4444", font: ["Arial", 100, "bold"] });
    }
  }

  _drawBoard(ctx, b, view = {}) {
    const cp = b.cellPx, ox = b.originX, oy = b.originY, W = B.MAP_WIDTH, H = B.MAP_HEIGHT;
    const nm = b.name;
    const cellOff = (view.cellOff && view.cellOff[nm]) || 0, ghostOff = (view.ghostOff && view.ghostOff[nm]) || 0;
    const avatarOff = (view.avatarOff && view.avatarOff[nm]) || 0;
    const rows = (view.rows && view.rows[nm]) || null, flash = (view.flash && view.flash[nm]) || null;

    // [本家98] 背景のマス目(点線)。マスより奥
    ctx.save(); ctx.strokeStyle = GRID_LINE_COLOR; ctx.lineWidth = 1; ctx.setLineDash(GRID_LINE_DASH); ctx.beginPath();
    for (let gx = 0; gx <= W; gx++) { ctx.moveTo(ox + gx * cp, oy); ctx.lineTo(ox + gx * cp, oy + H * cp); }
    for (let gy = 0; gy <= H; gy++) { ctx.moveTo(ox, oy + gy * cp); ctx.lineTo(ox + W * cp, oy + gy * cp); }
    ctx.stroke(); ctx.restore();

    // ビーム(帯)。ブロックのあるマスは後から不透明に描かれるので、空きマスにだけ見える。
    for (const beam of b.activeBeams) {
      let bx0, bx1, by0, by1, inner;
      if (beam.axis === "vertical") {
        bx0 = ox + beam.col * cp; bx1 = ox + (beam.col + B.BEAM_WIDTH) * cp; by0 = oy; by1 = oy + H * cp;
        inner = [bx0 + 4, by0, bx1 - 4, by1];
      } else {
        bx0 = ox; bx1 = ox + W * cp; by0 = oy + beam.row * cp; by1 = by0 + cp;
        inner = [bx0, by0 + 4, bx1, by1 - 4];
      }
      if (beam.phase === "warning") {
        if (Math.floor(beam.frames_left / 8) % 2 === 0) { ctx.fillStyle = "#550000"; ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0); }
      } else if (beam.phase === "firing") {
        ctx.fillStyle = "#ff2200"; ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(inner[0], inner[1], inner[2] - inner[0], inner[3] - inner[1]);
      }
    }

    // マス(空のマスは枠を描かない。下の点線のマス目を見せる)
    ctx.lineWidth = 1;
    for (let gy = 0; gy < H; gy++) {
      const amount = flash ? flash.get(gy) : undefined;
      for (let gx = 0; gx < W; gx++) {
        const x0 = ox + gx * cp, y0 = oy + gy * cp + cellOff;
        let fill, outline;
        if (rows) { const c = rows[gy][gx]; if (!c) continue; fill = c[0]; outline = c[1]; }
        else { const c = b.blockMap[gy][gx]; if (!c) continue; fill = c.color; outline = c.outline; }
        if (amount !== undefined) [fill, outline] = FX.flashCellColors(fill, outline, amount);
        ctx.fillStyle = fill; ctx.fillRect(x0, y0, cp, cp);
        ctx.strokeStyle = outline; ctx.strokeRect(x0 + 0.5, y0 + 0.5, cp - 1, cp - 1);
      }
    }

    // 壁の赤い斜線
    if (b.leftWall || b.rightWall) {
      ctx.strokeStyle = "#ff3333"; ctx.lineWidth = 2; ctx.beginPath();
      for (let gy = 0; gy < H; gy++) {
        for (let gx = 0; gx < W; gx++) {
          if (gx < b.leftWall || gx >= W - b.rightWall) {
            const x0 = ox + gx * cp, y0 = oy + gy * cp + cellOff;
            ctx.moveTo(x0, y0); ctx.lineTo(x0 + cp, y0 + cp);
          }
        }
      }
      ctx.stroke();
    }

    // ゴースト・現在の駒(駒はせり上がっても位置が変わらないのでずらさない。影は盤面と一緒にずらす)
    if (b.cur) {
      const ghost = b.getGhostCells();
      if (ghost.length) {
        const gf = darken(b.cur.color, 0.28), go = darken(b.cur.outline || b.cur.color, 0.45);
        const curSet = new Set(b.cur.shape.map(([dx, dy]) => (b.cur.x + dx) + "," + (b.cur.y + dy)));
        ctx.lineWidth = 2;
        for (const [gx, gy] of ghost) {
          if (curSet.has(gx + "," + gy)) continue;
          const x0 = ox + gx * cp, y0 = oy + gy * cp + ghostOff;
          ctx.fillStyle = gf; ctx.fillRect(x0 + 2, y0 + 2, cp - 4, cp - 4);
          ctx.strokeStyle = go; ctx.strokeRect(x0 + 2, y0 + 2, cp - 4, cp - 4);
        }
      }
      ctx.lineWidth = 1;
      for (const [dx, dy] of b.cur.shape) {
        const gx = b.cur.x + dx, gy = b.cur.y + dy;
        if (gy >= 0 && gy < H) {
          const x0 = ox + gx * cp, y0 = oy + gy * cp;
          ctx.fillStyle = b.cur.color; ctx.fillRect(x0, y0, cp, cp);
          ctx.strokeStyle = b.cur.outline; ctx.strokeRect(x0 + 0.5, y0 + 0.5, cp - 1, cp - 1);
        }
      }
    }
    if (view.afterPiece) view.afterPiece(b);   // [本家90] レアブロックの光(落下中の駒の直後)

    // 盤面の下にはみ出した分は、背景色で隠す(下から滑り込んでくるように見せる)
    const maxOff = Math.max(cellOff, ghostOff);
    if (maxOff > 0) { ctx.fillStyle = "#111122"; ctx.fillRect(ox - 2, oy + H * cp + 2, W * cp + 4, maxOff + 2); }
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.strokeRect(ox, oy, W * cp, H * cp);

    // 自機([本家93] ボスは金色+白い縁。無敵中は点滅)
    const av = b.avatar;
    if (!(view.hideAvatar && view.hideAvatar[nm]) && !(av.invincible > 0 && Math.floor(av.invincible / 6) % 2 === 0)) {
      const x0 = ox + av.x - B.P_HALF_W, y0 = oy + av.y - av.halfH + avatarOff;
      // [本家104] 自機・[本家106] ボス(影の自機)はドット絵で(絵が無い時だけ四角)
      if (!PSPRITE.draw100(ctx, b.isCpu ? "boss100" : "player", { x: ox + av.x, y: oy + av.y + avatarOff }, av.halfH, av.invincible > 0))
      TK.rect(x0, y0, x0 + B.P_HALF_W * 2, y0 + av.halfH * 2, b.isCpu
        ? { fill: BOSS_AVATAR_FILL, outline: BOSS_AVATAR_OUTLINE, width: BOSS_AVATAR_OUTLINE_W }
        : { fill: PLAYER_AVATAR_FILL, outline: PLAYER_AVATAR_OUTLINE, width: PLAYER_AVATAR_OUTLINE_W });
    }

    // HUD(本家と同じ文字・位置)
    const label = b.isCpu ? "CPU" : "PLAYER";
    const status = b.gameOver ? "  GAME OVER" : "";
    const combo = b.comboCount >= 2 ? `   ${b.comboCount} COMBO` : "";
    const hearts = "♥".repeat(av.hp) + "♡".repeat(Math.max(0, B.AVATAR_MAX_HP - av.hp));
    TK.text(ox, oy - 30, { anchor: "w", text: `${label}   SCORE:${b.score}   LINES:${b.linesClearedTotal}${combo}  HP:${hearts}${status}`, fill: b.gameOver ? "#ff5555" : "#ffffff", font: ["Arial", 14, "bold"] });

    // NEXT
    const nx0 = ox + W * cp + b.nextPanelGap, panelW = b.nextPanelW, panelH = cp * 5;
    ctx.strokeStyle = "#555577"; ctx.lineWidth = 2; ctx.strokeRect(nx0, oy, panelW, panelH);
    const centerX = nx0 + Math.floor(panelW / 2);
    TK.text(centerX, oy + 24, { text: "NEXT", fill: "#aaaaaa", font: ["Arial", 16, "bold"] });
    const shape = b.nextData.shape, cs = b.nextCellSize;
    let minDx = Infinity, minDy = Infinity, maxDx = -Infinity, maxDy = -Infinity;
    for (const [dx, dy] of shape) { minDx = Math.min(minDx, dx); minDy = Math.min(minDy, dy); maxDx = Math.max(maxDx, dx); maxDy = Math.max(maxDy, dy); }
    const bw = (maxDx - minDx + 1) * cs, bh = (maxDy - minDy + 1) * cs;
    const nox = centerX - Math.floor(bw / 2) - minDx * cs;
    const noy = oy + 50 + Math.floor((panelH - 50 - bh) / 2) - minDy * cs;
    ctx.lineWidth = 1;
    for (const [dx, dy] of shape) {
      const x0 = nox + dx * cs, y0 = noy + dy * cs;
      ctx.fillStyle = b.nextData.color; ctx.fillRect(x0, y0, cs, cs);
      ctx.strokeStyle = b.nextData.outline; ctx.strokeRect(x0 + 0.5, y0 + 0.5, cs - 1, cs - 1);
    }
  }
}

root.Battle100F = Battle100F;
})(typeof self !== "undefined" ? self : globalThis);
