// ============================================================
// 100Fボス戦(CPU対戦)の演出 ― 本家 fx100f.py(つなぎ)と effects.py [88] の移植
//   ・対戦の処理(boss100f/engine.js)には触れない。盤面からの通知(fxListener)と、
//     1ステップ進める前後の値(HP・ビーム・着地)を読んで、演出を呼ぶ。
//   ・描画だけをずらす: 行が消える様子の再生(通常フロアと同じ消え方)・せり上がりのなめらかな表示
//   E. CPUへの被弾  F. 消えた行の光  U. せり上がり  I. おじゃま・ビームの予告ゲージ
// ============================================================
(function () {
  "use strict";
  const BG = FX.BG_COLOR, mix = FX.mixColor, rng = FX.rng, easeOut = FX.easeOut;
  const between = (a, b) => rng.uniform(a, b);
  const MAP_W = 16, MAP_H = 25;

  // ---------------- 定数(本家と同じ) ----------------
  const ENEMY_HIT_SHAKE_PX = 7, ENEMY_HIT_SHAKE_FRAMES = 10, ENEMY_PHASE_SHAKE_PX = 16, ENEMY_PHASE_SHAKE_FRAMES = 24;
  const ENEMY_SPARK_COUNT = 18, ENEMY_SPARK_SPEED = [4.0, 11.0], ENEMY_SPARK_LIFE = [12, 22];
  const ENEMY_SPARK_COLORS = ["#ffffff", "#ffe066", "#ff8844"], ENEMY_SPARK_MAX = 80, WHITE_FLASH_FRAMES = 10;
  const ROW_FLASH_FRAMES = 12, ROW_FLASH_MAX = 12, RISE_FRAMES = 9;
  const GAUGE_W = 14, GAUGE_GAP = 6, GAUGE_COLOR = "#ff4444", GAUGE_WARN_COLOR = "#ffdd33", GAUGE_BG = "#2a1418";
  const GAUGE_TEXT_PX = 18, GAUGE_BEAM_COLOR = "#ff6644";
  const MAX_GARBAGE_LANDING_PER_LOCK = 6;   // engine.js と同じ(1回で着地する上限。超えるとゲージが点滅)
  const AVATAR_GRAVITY = 0.8, COUNTDOWN_SECONDS = 5, ASSUMED_FPS = 60;
  const LINE_CLEAR_INTERVAL_100F = 6;       // 通常フロアの LINE_CLEAR_INTERVAL と同じ

  // ---------------- effects [88] の部品 ----------------
  let sparks = [], rowFlashes = [], whiteFlash = 0;
  const rise = new Map();
  FX.addPart({
    reset() { sparks = []; rowFlashes = []; whiteFlash = 0; rise.clear(); },
    update() {
      for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vy += 0.35; p.age += 1; }
      sparks = sparks.filter(p => p.age < p.life);
      for (const f of rowFlashes) f.left -= 1;
      rowFlashes = rowFlashes.filter(f => f.left > 0);
      if (whiteFlash > 0) whiteFlash -= 1;
      for (const [k, r] of [...rise]) { r.age += 1; if (r.age >= RISE_FRAMES) rise.delete(k); }
    },
  });
  FX.onEnemyHit = function (x, y, strong = false) {
    FX.cue(strong ? "phase_change" : "enemy_hit");
    if (strong) { FX.shake(ENEMY_PHASE_SHAKE_PX, ENEMY_PHASE_SHAKE_FRAMES); whiteFlash = WHITE_FLASH_FRAMES; }
    else FX.shake(ENEMY_HIT_SHAKE_PX, ENEMY_HIT_SHAKE_FRAMES);
    for (let i = 0; i < ENEMY_SPARK_COUNT * (strong ? 2 : 1); i++) {
      const ang = between(0, Math.PI * 2), sp = between(...ENEMY_SPARK_SPEED);
      sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2, age: 0, life: rng.randint(...ENEMY_SPARK_LIFE), color: rng.choice(ENEMY_SPARK_COLORS) });
    }
    FX.capList(sparks, ENEMY_SPARK_MAX);
  };
  FX.onRowFlash = function (x0, y0, x1, y1) { rowFlashes.push({ rect: [x0, y0, x1, y1], left: ROW_FLASH_FRAMES }); if (rowFlashes.length > ROW_FLASH_MAX) rowFlashes.shift(); };
  FX.riseOffset = function (key) {
    const r = rise.get(key);
    if (!r) return 0;
    return r.from * (1 - easeOut(Math.min(1, (r.age + FX.alpha) / RISE_FRAMES)));
  };
  FX.onBoardRise = function (key, dy) { const cur = FX.riseOffset(key); rise.set(key, { from: cur + dy, age: 0 }); FX.cue("garbage_rise"); };
  FX.gaugeRect = (left, right, top, bottom, side) => (side === "right" ? [right + GAUGE_GAP, top, right + GAUGE_GAP + GAUGE_W, bottom] : [left - GAUGE_GAP - GAUGE_W, top, left - GAUGE_GAP, bottom]);
  FX.drawIncomingGauge = function (rect, cellSize, rows, beams, warnRows) {
    const [x0, top, x1, bottom] = rect;
    TK.rect(x0, top, x1, bottom, { fill: GAUGE_BG, outline: "#553333" });
    if (rows > 0) {
      const h = Math.min(bottom - top, rows * cellSize);
      const color = rows > warnRows && Math.floor(FX.frame / 6) % 2 === 0 ? GAUGE_WARN_COLOR : GAUGE_COLOR;
      TK.rect(x0, bottom - h, x1, bottom, { fill: color, outline: "" });
      for (let i = 1; i < rows; i++) { const yy = bottom - i * cellSize; if (yy <= top) break; TK.line([x0, yy, x1, yy], { fill: GAUGE_BG }); }
      TK.text((x0 + x1) / 2, bottom - h - 14, { text: String(rows), fill: color, font: ["Arial", -GAUGE_TEXT_PX, "bold"] });
    }
    if (beams > 0) TK.text((x0 + x1) / 2, top - 14, { text: `BEAM×${beams}`, fill: GAUGE_BEAM_COLOR, font: ["Arial", -14, "bold"] });
  };
  FX.draw100fFx = function (w, h) {
    for (const f of rowFlashes) {
      const t = f.left / ROW_FLASH_FRAMES, [x0, y0, x1, y1] = f.rect, grow = (1 - t) * 6;
      TK.rect(x0, y0 - grow, x1, y1 + grow, { fill: mix(BG, "#ffffff", t), outline: "" });
    }
    for (const p of sparks) {
      const t = 1 - p.age / p.life, x = p.x + p.vx * FX.alpha, y = p.y + p.vy * FX.alpha;
      TK.line([x, y, x - p.vx * 1.8, y - p.vy * 1.8], { fill: mix(BG, p.color, t), width: 3 });
    }
    if (whiteFlash > 0) {
      const k = whiteFlash / WHITE_FLASH_FRAMES;
      TK.rect(0, 0, w, h, { fill: "#ffffff", outline: "", stipple: k > 0.75 ? undefined : (k > 0.5 ? "gray75" : (k > 0.25 ? "gray50" : "gray25")) });
    }
  };

  // ============================================================
  // つなぎ(本家 fx100f.Fx100F)
  // ============================================================
  const F = {};
  window.FX100 = F;
  let battle = null, st = null;
  function resetState() { st = { lastClear: {}, beamPhase: new Map(), riseAvatarBefore: {}, riseAvatarFollow: {}, replay: {}, count: null }; }
  resetState();

  const boardRect = (b) => [b.originX, b.originY, b.originX + b.cellPx * MAP_W, b.originY + b.cellPx * MAP_H];
  const gaugeSide = (b) => (b === battle.player ? "right" : "left");
  F.gaugeRect = (b) => { const [x0, y0, x1, y1] = boardRect(b); return FX.gaugeRect(x0, x1, y0, y1, gaugeSide(b)); };
  const avatarScreenPos = (b) => [b.originX + b.avatar.x, b.originY + b.avatar.y];

  // battle.start() の直後に呼ぶ(100Fに入るたび)
  F.attach = function (bt) {
    battle = bt;
    resetState();
    for (const b of [battle.player, battle.cpu]) b.fxListener = listener;
  };

  function listener(kind, board, ev) {
    const cell = board.cellPx;
    if (kind === "rows_cleared") {
      // 100Fは行が一瞬で消える処理なので、見た目だけ通常フロアと同じ消え方を再生する
      if (st.replay[board.name]) finishReplay(board);
      const rows = {}; for (const [gy] of ev.rows) rows[gy] = ev.grid[gy];
      st.replay[board.name] = { rows, queue: ev.rows.map(r => r[0]).sort((a, b) => a - b), timer: 0, rise: 0 };
      st.lastClear[board.name] = ev.rows[ev.rows.length - 1];
    } else if (kind === "garbage_queued") {
      const sender = board.opponent;
      if (!sender) return;
      const [gy, colors] = st.lastClear[sender.name] || [MAP_H - 1, new Array(MAP_W).fill("#ff6666")];
      const origins = FX.rowOrigins(gy, colors, sender.cellPx, sender.originX, sender.originY, Math.min(12, 3 + ev.n * 2));
      const [gx0, , gx1, gy1] = F.gaugeRect(board);
      FX.onBossHit(origins, [gx0, gy1 - 120, gx1, gy1], "garbage_send", null);
    } else if (kind === "hard_drop") {
      FX.onHardDrop(ev.before, ev.after, ev.color, cell, board.originX, board.originY, false, board === battle.player);
    } else if (kind === "rare_spawn") {
      FX.onRareSpawn(board.name);
    } else if (kind === "garbage_landed") {
      const rp = st.replay[board.name];
      if (rp) rp.rise += ev.n; else FX.onBoardRise(board.name, ev.n * cell);
      st.riseAvatarBefore[board.name] = board.avatar.y;
    }
  }

  // 対戦を1ステップ進め、その前後を比べて演出を出す。戻り値: [status, プレイヤーが被弾したか]
  F.step = function () {
    const pb = battle.player, cb = battle.cpu;
    let status = "running", playerHit = false;
    if (!FX.isFrozen() && !FX.slowmoSkip()) {
      const pHp = pb.avatar.hp, pPos = avatarScreenPos(pb);
      const landing = {}; for (const b of [pb, cb]) landing[b.name] = [b.avatar.isGrounded, b.avatar.vy];
      const pPlaced = pb.piecesPlacedTotal;
      const cHp = cb.avatar.hp, cPos = avatarScreenPos(cb), cPhase = cb.bossPhase;
      const resBefore = battle.result;
      status = battle.update();
      if (pb.avatar.hp < pHp) {
        FX.onPlayerHit(pPos[0], pPos[1], 15, pb.avatar.halfH);
        playerHit = true;
        if (pb.avatar.hp <= 0) FX.startSlowmo();   // [本家98] 最後の一撃: スローモーション
      }
      if (cb.avatar.hp < cHp) FX.onEnemyHit(cPos[0], cPos[1], cb.bossPhase !== cPhase);
      if (window.MOBILE && MOBILE.active() && !FX.slowmoActive() && ((cb.avatar.hp < cHp && cb.avatar.hp <= 0) || (resBefore === null && battle.result === "victory")))
        FX.startSlowmo();   // [Web版] スマホモード: ボスを倒した瞬間もスローモーション(PC版は今まで通り)
      if (cb.bossPhase !== cPhase) { finishReplay(pb); finishReplay(cb); }
      checkBeams(pb); checkBeams(cb);
      updateReplay(pb); updateReplay(cb);
      for (const b of [pb, cb]) {
        const [wasG, vyB] = landing[b.name], av = b.avatar;
        if (!wasG && av.isGrounded && vyB > 0) {
          const [x, y] = avatarScreenPos(b);
          FX.onPlayerLand(x, y + av.halfH, 15, vyB + AVATAR_GRAVITY, false, b === pb ? "land" : null);
        }
      }
      if (landing[pb.name][0] && !pb.avatar.isGrounded && pb.avatar.vy < 0) FX.cue("jump");
      if (pb.piecesPlacedTotal > pPlaced) FX.cue("lock");
      if (!battle.matchStarted || (st.count !== null && st.count !== 0)) {
        let remaining = Math.max(0, COUNTDOWN_SECONDS - Math.floor(battle.countdownFrame / ASSUMED_FPS));
        if (battle.matchStarted) remaining = 0;
        if (remaining !== st.count) { FX.cue(remaining > 0 ? "count" : "start"); st.count = remaining; }
      }
      for (const b of [pb, cb]) {
        const before = st.riseAvatarBefore[b.name];
        if (before !== undefined) { delete st.riseAvatarBefore[b.name]; st.riseAvatarFollow[b.name] = b.avatar.y < before - b.cellPx * 0.5; }
      }
    }
    FX.update({ comboCount: 0, comboEnabled: false, comboTimer: 0, hp: pb.avatar.hp });
    return [status, playerHit];
  };

  function checkBeams(b) {
    const seen = new Map();
    for (const beam of b.activeBeams) {
      seen.set(beam, beam.phase);
      if (beam.phase === "firing" && st.beamPhase.get(beam) === "warning") {
        if (beam.axis === "vertical") FX.onBeamFire(beam.col, 3, b.cellPx, b.originX, b.originY, b.originY + MAP_H * b.cellPx);
        else FX.onLaserFire([], [beam.row], b.cellPx, b.originX, b.originY, b.originX + MAP_W * b.cellPx, b.originY + MAP_H * b.cellPx);
      }
    }
    for (const [k, v] of seen) st.beamPhase.set(k, v);
    const live = new Set([...battle.player.activeBeams, ...battle.cpu.activeBeams]);
    for (const k of [...st.beamPhase.keys()]) if (!live.has(k)) st.beamPhase.delete(k);
  }

  // ---- 行が消える様子の再生(描画だけ) ----
  function shards(b, gy, cells) {
    const colors = cells.map(c => (c && !c[2] ? c[0] : null));
    FX.onRowCleared(gy, colors, b.cellPx, b.originX, b.originY, b === battle.player ? "line_clear" : "line_clear_cpu");
  }
  function endReplay(b, rp) { delete st.replay[b.name]; if (rp.rise) FX.onBoardRise(b.name, rp.rise * b.cellPx); }
  function finishReplay(b) {
    const rp = st.replay[b.name];
    if (rp) { for (const gy of rp.queue) shards(b, gy, rp.rows[gy]); endReplay(b, rp); }
  }
  function updateReplay(b) {
    const rp = st.replay[b.name];
    if (!rp) return;
    rp.timer += 1;
    if (rp.timer < LINE_CLEAR_INTERVAL_100F) return;
    rp.timer = 0;
    const gy = rp.queue.shift();
    shards(b, gy, rp.rows[gy]);
    if (!rp.queue.length) endReplay(b, rp);
  }
  // 今の盤面に、まだ消える様子を見せていない行を差し戻した、表示用の盤面
  function displayRows(b, rp) {
    let rows = b.blockMap.map(row => row.map(c => (c ? [c.color, c.outline, !!c.is_wall] : null)));
    if (rp.rise) {
      const blank = rows[0].map(c => (c && c[2] ? c : null));
      rows = Array.from({ length: rp.rise }, () => blank.slice()).concat(rows.slice(0, rows.length - rp.rise));
    }
    rows = rows.slice(rp.queue.length);
    for (const gy of rp.queue) rows.splice(gy, 0, rp.rows[gy]);
    return rows;
  }

  // 対戦の画面を描き、その上に演出を重ねる(本家 Fx100F.draw)
  F.draw = function (ctx, w, h) {
    const pb = battle.player, cb = battle.cpu;
    const view = { rows: {}, flash: {}, cellOff: {}, ghostOff: {}, avatarOff: {}, hideAvatar: {} };
    for (const b of [pb, cb]) {
      const rp = st.replay[b.name];
      if (rp) { view.rows[b.name] = displayRows(b, rp); view.flash[b.name] = FX.lineFlashRows(rp.queue, rp.timer, LINE_CLEAR_INTERVAL_100F); }
      const off = FX.riseOffset(b.name), held = rp ? rp.rise * b.cellPx : 0;
      view.cellOff[b.name] = off;
      view.ghostOff[b.name] = off + held;
      view.avatarOff[b.name] = st.riseAvatarFollow[b.name] ? off + held : 0;
    }
    view.hideAvatar[pb.name] = FX.hidePlayer();   // ヒットストップ中は、ワープした後の自機を隠す
    view.afterPiece = (b) => {   // [本家90] レアブロック: 出た瞬間の光と「RARE!」、落ちている間のキラキラ
      const cur = b.cur;
      if (cur && !b.gameOver) FX.drawRare(cur.shape.map(([dx, dy]) => [cur.x + dx, cur.y + dy]), getRareIds100().includes(cur.shape_id), b.cellPx, b.originX, b.originY, b.name);
    };
    battle.draw(ctx, view);
    for (const b of [pb, cb]) {
      const beams = b.pendingBeamStarts.length + b.activeBeams.filter(x => x.phase === "warning").length;
      FX.drawIncomingGauge(F.gaugeRect(b), b.cellPx, b.pendingGarbage, beams, MAX_GARBAGE_LANDING_PER_LOCK);
    }
    FX.drawShards();
    FX.drawWorldFx();
    FX.draw100fFx(w, h);
    FX.drawBossFx();
    FX.drawHitOverlay();
    if (FX.boardMode() === "hide") TK.rect(0, 0, w, h, { fill: BG, outline: "" });   // 突入の暗転中は、写し取った元の盤面を見せる
    FX.drawSequenceWorld();
    FX.drawScreenOverlay(w, h, boardRect(pb));
    // [本家100] カウントダウン・「DEFEAT」の文字は、予告ゲージなどの演出より手前(突入の暗転・カットインよりは奥)
    // 「VICTORY!」は出さない(エンディングに任せる)。[本家98] スローモーション中は「DEFEAT」も出さない
    if (!(window.MOBILE && MOBILE.playView())) battle.drawTexts(ctx, !(battle.result === "victory" || (battle.result === "defeat" && FX.slowmoActive())));
    FX.drawSlowmo(w, h);
    FX.drawSequenceOverlay(w, h);
  };
  const getRareIds100 = () => (typeof RARE_BLOCK_IDS !== "undefined" ? RARE_BLOCK_IDS : []);

  // ゲームオーバーの演出用: 両方の盤面のマス(本家は100Fで画面全体を写し取る)
  // [本家92] エンディング(Ending100F)に渡す、両方の盤面の写しを作る(読むだけ)。本家 capture_for_ending と同じ形
  //   NEXT と HUD は battle.draw が描くものと同じ図形・文字を、ここで並べ直す
  F.captureForEnding = function () {
    const boards = {};
    for (const [key, b] of [["P", battle.player], ["C", battle.cpu]]) {
      const [x0, y0, x1, y1] = boardRect(b), cp = b.cellPx, cells = [];
      b.blockMap.forEach((row, gy) => row.forEach((c, gx) => { if (c) cells.push([gx, gy, c.color, c.outline, !!c.is_wall]); }));
      const cur = b.cur;
      if (cur && !b.gameOver) {   // 落下中の駒も一緒に崩す
        for (const [dx, dy] of cur.shape) {
          const gx = cur.x + dx, gy = cur.y + dy;
          if (gx >= 0 && gx < MAP_W && gy >= 0 && gy < MAP_H && !b.blockMap[gy][gx]) cells.push([gx, gy, cur.color, cur.outline || cur.color, false]);
        }
      }
      const [ax, ay] = avatarScreenPos(b), foot = ay + b.avatar.halfH;   // しゃがんでいても、足もとの位置で立たせる
      const nx0 = x1 + b.nextPanelGap, panelW = b.nextPanelW, panelH = cp * 5, centerX = nx0 + Math.floor(panelW / 2);
      const next = [{ kind: "rect", coords: [nx0, y0, nx0 + panelW, y0 + panelH], fill: "", outline: "#555577" },
        { kind: "text", x: centerX, y: y0 + 24, text: "NEXT", fill: "#aaaaaa", font: ["Arial", 16, "bold"], anchor: "center" }];
      const shape = b.nextData.shape, cs = b.nextCellSize;
      let minDx = Infinity, minDy = Infinity, maxDx = -Infinity, maxDy = -Infinity;
      for (const [dx, dy] of shape) { minDx = Math.min(minDx, dx); minDy = Math.min(minDy, dy); maxDx = Math.max(maxDx, dx); maxDy = Math.max(maxDy, dy); }
      const bw = (maxDx - minDx + 1) * cs, bh = (maxDy - minDy + 1) * cs;
      const nox = centerX - Math.floor(bw / 2) - minDx * cs, noy = y0 + 50 + Math.floor((panelH - 50 - bh) / 2) - minDy * cs;
      for (const [dx, dy] of shape) next.push({ kind: "rect", coords: [nox + dx * cs, noy + dy * cs, nox + (dx + 1) * cs, noy + (dy + 1) * cs], fill: b.nextData.color, outline: b.nextData.outline });
      const av = b.avatar, label = b.isCpu ? "CPU" : "PLAYER", status = b.gameOver ? "  GAME OVER" : "";
      const combo = b.comboCount >= 2 ? `   ${b.comboCount} COMBO` : "";
      const hearts = "\u2665".repeat(Math.max(0, av.hp)) + "\u2661".repeat(Math.max(0, 5 - Math.max(0, av.hp)));
      const hud = [{ x: x0, y: y0 - 30, anchor: "w", text: `${label}   SCORE:${b.score}   LINES:${b.linesClearedTotal}${combo}  HP:${hearts}${status}`, fill: b.gameOver ? "#ff5555" : "#ffffff", font: ["Arial", 14, "bold"] }];
      boards[key] = { rect: [x0, y0, x1, y1], cell: cp, cells, avatar: [ax, foot - 30], next, hud, gauge: F.gaugeRect(b), nextRect: [nx0, y0, nx0 + panelW, y0 + panelH] };
    }
    return boards;
  };

  F.captureCells = function () {
    const cells = [];
    for (const b of [battle.player, battle.cpu]) {
      const cp = b.cellPx;
      b.blockMap.forEach((row, gy) => row.forEach((c, gx) => { if (c) cells.push({ x0: b.originX + gx * cp, y0: b.originY + gy * cp, x1: b.originX + (gx + 1) * cp, y1: b.originY + (gy + 1) * cp, fill: c.color }); }));
      if (b.cur) for (const [dx, dy] of b.cur.shape) { const gx = b.cur.x + dx, gy = b.cur.y + dy; if (gy >= 0) cells.push({ x0: b.originX + gx * cp, y0: b.originY + gy * cp, x1: b.originX + (gx + 1) * cp, y1: b.originY + (gy + 1) * cp, fill: b.cur.color }); }
    }
    return cells;
  };
})();
