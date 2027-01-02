// ============================================================
// 描画
// ============================================================
// [本家77/79] ボスの立ち絵(今は仮の枠)。演出の揺れ・赤い点滅・つぶれ(FX.bossPortraitPose)を反映する
function drawBossPortrait(ctx) {
  const [x0, y0, x1, y1] = bossPortraitRect();
  const [dx, dy, hitT, sx, sy] = FX.bossPortraitPose();
  const w = (x1 - x0) * sx, h = (y1 - y0) * sy, cx = (x0 + x1) / 2 + dx, baseY = y1 + dy;   // つぶれるときは下辺を基準にする
  TK.rect(cx - w / 2, baseY - h, cx + w / 2, baseY, { fill: FX.mixColor("#222233", "#ff3333", hitT * 0.8), outline: FX.mixColor("#ff0000", "#ffffff", hitT), width: 2 + 3 * hitT });
  // [本家102] ドット絵の立ち絵(読めていれば)。[本家103] 40Fはレーザーの予告・発射に合わせて攻撃のコマ
  const floor = BOSS_SCENE_FLOORS[scene];
  if (floor && BPORTRAIT.draw(ctx, floor, cx, baseY, hitT, sy, bossPortraitAttack(floor))) return;
  const bossFile = { boss_10f: "boss10.png", boss_20f: "boss20.png", boss_30f: "boss30.png", boss_40f: "boss40.png", boss_50f: "boss50.png", boss_60f: "boss60.png", boss_70f: "boss70.png", boss_80f: "boss80.png", boss_90f: "boss90.png" }[scene] || "boss_default.png";
  ctx.fillStyle = "white"; ctx.font = "bold 14px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("[ BOSS STANDING IMAGE ]", cx, baseY - h / 2 - 5); ctx.fillText(`(assets/${bossFile})`, cx, baseY - h / 2 + 20);
}

// [本家103] 立ち絵の攻撃モーション用。40Fのレーザーの予告・発射と、その進み具合(0〜1)を読むだけ
function bossPortraitAttack(floor) {
  if (floor !== 40 || scene !== "boss_40f") return null;
  const ph = bossSys.boss40LaserPhase, t = bossSys.boss40Timer;
  if (ph === "warning") return ["warning", (120 - t) / 60];   // boss40Timer: 120 → 61
  if (ph === "firing") return ["firing", (60 - t) / 60];      // boss40Timer: 60 → 1
  return null;
}

function drawNextBlock(ctx, state) {
  const ndataSrc = (scene === "boss_70f") ? bossSys.boss70.nextBlockData : state.nextBlockData;
  if (!ndataSrc) return;
  const mapLeftX = GAME_RIGHT + 80; const mapRightX = SCREEN_WIDTH - 80; const mapCenterX = Math.floor((mapLeftX + mapRightX) / 2);
  const areaTop = GAME_TOP + 20; const areaH = 180;
  ctx.fillStyle = "#aaaaaa"; ctx.font = "bold 18px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText("NEXT", mapCenterX, areaTop + 35);

  const ndata = ndataSrc; const cellSize = 32;
  const minDx = Math.min(...ndata.shape.map(([dx]) => dx)), minDy = Math.min(...ndata.shape.map(([,dy]) => dy));
  const maxDx = Math.max(...ndata.shape.map(([dx]) => dx)), maxDy = Math.max(...ndata.shape.map(([,dy]) => dy));
  const blockW = (maxDx - minDx + 1) * cellSize, blockH = (maxDy - minDy + 1) * cellSize;
  const originX = mapCenterX - blockW / 2 - minDx * cellSize, originY = areaTop + 50 + (areaH - 50 - blockH) / 2 - minDy * cellSize;

  if (scene !== "boss_20f" && scene !== "boss_40f" && scene !== "boss_80f") {   // [Web版] 70Fも本家と同じく形を出す
    for (const [dx, dy] of ndata.shape) {
      ctx.fillStyle = ndata.color; ctx.fillRect(originX + dx * cellSize, originY + dy * cellSize, cellSize, cellSize);
      ctx.strokeStyle = ndata.outline; ctx.lineWidth = 1; ctx.strokeRect(originX + dx * cellSize, originY + dy * cellSize, cellSize, cellSize);
    }
  }
  // 次に落ちてくるブロックの属性を、形状の右側に大きく表示(90F・91F以降のみ)
  const nextAttr = (scene === "boss_70f") ? null : state.nextBlockAttribute;
  const nextAttrDef = getAttrDef(nextAttr);
  if (nextAttrDef) {
    const icx = mapCenterX + blockW / 2 + 60, icy = originY + minDy * cellSize + blockH / 2;
    drawBlockAttributeOverlay(ctx, icx, icy, nextAttr, 80 / 0.7 / 1, 1);
  }
  ctx.strokeStyle = "#555555"; ctx.lineWidth = 1; ctx.strokeRect(mapLeftX, areaTop, mapRightX - mapLeftX, areaH);

}

// 60F: 水中戦・水流ギミック背景演出
function drawBoss60UnderwaterBg(ctx, state) {
  if (scene !== "boss_60f") return;
  const isUp = bossSys.isBoss60Upward();
  ctx.fillStyle = isUp ? "#003344" : "#001a2a";
  ctx.fillRect(GAME_LEFT, GAME_TOP, GAME_RIGHT - GAME_LEFT, GAME_BOTTOM - GAME_TOP);

  ctx.strokeStyle = "#005577"; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const waveY = GAME_TOP + (i + 1) * ((GAME_BOTTOM - GAME_TOP) / 6);
    const offset = Math.sin(globalFrameCount * 0.05 + i) * 10;
    ctx.beginPath(); ctx.moveTo(GAME_LEFT, waveY + offset); ctx.lineTo(GAME_RIGHT, waveY - offset); ctx.stroke();
  }

  ctx.strokeStyle = "#88ccff"; ctx.lineWidth = 1;
  const numBubbles = isUp ? 14 : 8;
  for (let i = 0; i < numBubbles; i++) {
    const speed = isUp ? 4.5 : 0.5;
    const baseX = GAME_LEFT + 20 + (i * 73) % (GAME_RIGHT - GAME_LEFT - 40);
    const yOffset = (globalFrameCount * speed + i * 123) % (GAME_BOTTOM - GAME_TOP);
    const by = GAME_BOTTOM - yOffset;
    const bx = baseX + Math.sin(globalFrameCount * 0.03 + i) * 15;
    ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.stroke();
  }

  if (isUp) {
    const streakColors = ["#aaeeff", "#cff5ff", "#eafcff"];
    for (let i = 0; i < 10; i++) {
      const speed = 9.0 + (i % 3) * 1.5;
      const baseX = GAME_LEFT + 15 + (i * 97) % (GAME_RIGHT - GAME_LEFT - 30);
      const yOffset = (globalFrameCount * speed + i * 211) % (GAME_BOTTOM - GAME_TOP + 46);
      const syBottom = GAME_BOTTOM - yOffset;
      ctx.strokeStyle = streakColors[i % streakColors.length]; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(baseX, syBottom); ctx.lineTo(baseX, syBottom - 46); ctx.stroke();
    }
  }
}

// 70F: シーソーの土台・積みブロック・アクティブブロックを描画
// 80F: トゲ・ゴール(文字なし)・生成された足場の描画
// 90F: ミッション進捗と、今クリアすべきミッション(化学反応 or 特定ブロックに乗る)をアイコンで表示
function drawBoss90Ui(ctx, cx) {
  const b = bossSys.boss90, goal = b.currentGoal;
  ctx.textAlign = "center";
  ctx.fillStyle = "cyan"; ctx.font = "bold 20px 'DotGothic16', sans-serif"; ctx.fillText(`MISSION ${b.clearedCount} / ${BOSS90_MISSION_TARGET}`, cx, GAME_TOP + 150);
  if (!goal) return;
  const cy = GAME_TOP + 320;
  const drawIcon = (x, y, attrId, radius) => drawBlockAttributeOverlay(ctx, x, y, attrId, radius / 0.35, 1);
  ctx.font = "13px 'DotGothic16', sans-serif";
  if (goal.type === "reaction") {
    const gap = 60, [a, bb] = goal.attrs;
    drawIcon(cx - gap - 30, cy, a, 50); drawIcon(cx + gap + 30, cy, bb, 50);
    ctx.fillStyle = "white"; ctx.font = "bold 40px 'DotGothic16', sans-serif"; ctx.fillText("×", cx, cy + 14);
    ctx.fillStyle = "#cccccc"; ctx.font = "13px 'DotGothic16', sans-serif";
    ctx.fillText(`${getAttrDef(a).name} × ${getAttrDef(bb).name} を反応させる`, cx, cy + 82);
  } else {
    drawIcon(cx, cy, goal.attr, 60);
    ctx.fillStyle = "#cccccc"; ctx.font = "13px 'DotGothic16', sans-serif";
    ctx.fillText(`${getAttrDef(goal.attr).name}ブロックの上に乗る`, cx, cy + 95);
  }
  if (b.goalClearFlash > 0) { ctx.fillStyle = "#66ff66"; ctx.font = "bold 22px 'DotGothic16', sans-serif"; ctx.fillText("CLEAR!", cx, cy + 138); }
}

// 端数HP(0.5ダメージ等)対応のハート描画。左から hp ぶんだけ赤く塗る
// ---- 本家と同じハート(多角形)。被弾の演出(ハートが割れる)と形を合わせる ----
const HP_HEART_SIZE = 44;
function heartPoints(cx, cy, size, steps = 32) {
  const scale = size / 34, pts = [];
  for (let i = 0; i < steps; i++) {
    const t = 2 * Math.PI * i / steps;
    const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([cx + x * scale, cy - y * scale]);
  }
  return pts;
}
function displayMaxHpNow() { return scene === "boss_80f" ? BOSS80_MAX_HP : MAX_HP; }
function hpHeartPositions(displayMaxHp) {
  const cx = Math.floor((40 + GAME_LEFT - 40) / 2), hpY = GAME_BOTTOM - 120, perRow = 5, rowGap = 45;
  const rows = Math.ceil(displayMaxHp / perRow), startY = hpY - (rows - 1) * rowGap / 2, out = [];
  for (let i = 0; i < displayMaxHp; i++) {
    const row = Math.floor(i / perRow), col = i % perRow, inRow = Math.min(perRow, displayMaxHp - row * perRow);
    out.push([cx - (inRow - 1) * 25 + col * 50, startY + row * rowGap]);
  }
  return out;
}
function drawHeartPoly(cx, cy, size, ratio) {
  const pts = heartPoints(cx, cy, size), flat = pts.flat();
  TK.polygon(flat, { fill: "#3a3a3a", outline: "" });
  if (ratio > 0.001) {
    const xs = pts.map(p => p[0]), l = Math.min(...xs), r = Math.max(...xs);
    const clipped = ratio >= 1 ? pts : FX.clipX(pts, l + (r - l) * ratio, true);
    if (clipped.length >= 3) TK.polygon(clipped.flat(), { fill: "#ff3333", outline: "" });
  }
  TK.polygon(flat, { fill: "", outline: "#8a8a86", width: 2 });
}

function drawHeartRatio(ctx, x, y, ratio) {
  ctx.font = "bold 38px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  ctx.fillStyle = "#444444"; ctx.fillText("♥", x, y);
  if (ratio <= 0) return;
  if (ratio >= 1) { ctx.fillStyle = "#ff3333"; ctx.fillText("♥", x, y); return; }
  ctx.save(); ctx.beginPath(); ctx.rect(x - 25, y - 40, 50 * ratio, 60); ctx.clip();
  ctx.fillStyle = "#ff3333"; ctx.fillText("♥", x, y); ctx.restore();
}

function drawBoss80Stage(ctx, state) {
  if (scene !== "boss_80f") return;
  const flash = Math.floor(Date.now() / 250) % 2 === 0;
  for (let gy = 0; gy < MAP_HEIGHT; gy++) {
    for (let gx = 0; gx < MAP_WIDTH; gx++) {
      const val = state.blockMap[gy][gx];
      if (val === 0) continue;
      const x0 = GAME_LEFT + gx * GRID_SIZE, y0 = GAME_TOP + gy * GRID_SIZE, x1 = x0 + GRID_SIZE, y1 = y0 + GRID_SIZE;
      if (val === SPIKE_ID) {
        ctx.fillStyle = "#4a101b"; ctx.fillRect(x0 + 1, y0 + 1, GRID_SIZE - 2, GRID_SIZE - 2);
        ctx.strokeStyle = "#d93d59"; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, y0 + 1, GRID_SIZE - 2, GRID_SIZE - 2);
        ctx.fillStyle = flash ? "#ff3d5a" : "#d92848";
        ctx.beginPath(); ctx.moveTo(x0 + 3, y1 - 3); ctx.lineTo(x0 + GRID_SIZE / 2, y0 + 5); ctx.lineTo(x1 - 3, y1 - 3); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#ffb0bc"; ctx.lineWidth = 1; ctx.stroke();
      } else if (val === 9999) {
        // [Web版] ゴールは黄色いマスを描かず、下のジャンプ台だけ(20Fと同じ)
      } else if (is_fixed_terrain(val)) {
        ctx.fillStyle = "#4b5368"; ctx.fillRect(x0, y0, GRID_SIZE, GRID_SIZE);
        ctx.strokeStyle = "#9ba8c4"; ctx.lineWidth = 2; ctx.strokeRect(x0, y0, GRID_SIZE, GRID_SIZE);
      }
    }
  }
  const plats = bossSys.getBoss80Platforms(), hasStart = bossSys.hasBoss80StartPlatform();
  plats.forEach(([px0, py0, px1, py1], i) => {
    const isStart = i === 0 && hasStart;
    ctx.fillStyle = isStart ? "#3b9d72" : "#2eaa8a"; ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
    ctx.strokeStyle = isStart ? "#b8ffcf" : "#7affdc"; ctx.lineWidth = 2; ctx.strokeRect(px0, py0, px1 - px0, py1 - py0);
  });
  // [本家79] ゴールの位置にジャンプ台(判定の位置はゴールのマスのまま)
  const gr80 = goalRect(state);
  if (gr80) FX.drawJumpPad(...gr80);
}

const BOSS30_BLUE = "#00f0ff", BOSS30_BLUE_DIM = "#005266",   /* [Web版] 暗い側をもっと暗く(点滅を強く) */ BOSS30_BLUE_LINE = "#aaffff";   // [本家108] 30Fの「うめるマス」(ネオンの水色)
const BOSS30_RED = "#ff1f6e", BOSS30_RED_DIM = "#5c0828", BOSS30_RED_LINE = "#ffa0c8";      // [本家108] 30Fの「うめてはいけないマス」(ネオンの赤)
const BOSS30_AREA_BLINK_FRAMES = 90;
const BOSS30_AREA_ALPHA_MIN = 0.4, BOSS30_AREA_ALPHA_MAX = 0.85;   // [Web版] 透け具合も明るさに合わせて変える(今までは 0.5 のまま)
const BOSS70_LINE_BRIGHT = "#66ff99", BOSS70_LINE_DIM = "#1f7a40", BOSS70_LINE_BLINK_FRAMES = 120;   // [本家107]
// [本家107] ボス戦の左の文字(大事な数字だけ)
const BOSS_GOAL_Y = 50, BOSS_GOAL_FONT = "bold 26px 'DotGothic16', sans-serif";   // [Web版] ボス戦の左上の目標
const BOSS_UI_Y = 260, BOSS_UI_GAP = 50, BOSS_UI_FONT = "bold 32px 'DotGothic16', sans-serif", BOSS_UI_ALERT_FONT = "bold 24px 'DotGothic16', sans-serif";   // 本家の 24 / 18 ポイント
function drawBoss70Stage(ctx, state) {
  if (scene !== "boss_70f") return;
  const targetY = (bossSys.boss70.phase === 1) ? GAME_TOP + 7 * GRID_SIZE : GAME_TOP + 5 * GRID_SIZE;
  // [本家107] 目標ライン: 緑の線を、ゆっくり明るく・暗く点滅させる(文字は出さない)
  const k = 0.5 + 0.5 * Math.sin((globalFrameCount + FX.alpha) * 2 * Math.PI / BOSS70_LINE_BLINK_FRAMES);
  ctx.strokeStyle = FX.mixColor(BOSS70_LINE_DIM, BOSS70_LINE_BRIGHT, k); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(GAME_LEFT, targetY); ctx.lineTo(GAME_RIGHT, targetY); ctx.stroke();

  // 支柱
  ctx.fillStyle = "#222222"; ctx.strokeStyle = "white"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SEESAW_PIVOT_X, SEESAW_PIVOT_Y);
  ctx.lineTo(SEESAW_PIVOT_X - 40, GAME_BOTTOM);
  ctx.lineTo(SEESAW_PIVOT_X + 40, GAME_BOTTOM);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // 板・置いたブロックは、物理エンジン上の剛体の形(頂点)をそのまま描く。
  // 置いたブロックはテトリミノ1個が1つの剛体なので、塊のまま傾き、滑り、落ちる。
  const render = bossSys.getBoss70RenderData();
  if (render) {
    const drawPoly = (poly) => {
      const p = poly.points;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.closePath(); ctx.fillStyle = poly.fill; ctx.fill();
      ctx.strokeStyle = poly.outline; ctx.lineWidth = 1.5; ctx.stroke();
    };
    for (const poly of render.seesawPolygons) drawPoly(poly);
    for (const poly of render.placedPolygons) drawPoly(poly);
  }

  // アクティブブロック（落下中、自身の角度で回転）
  const active = bossSys.boss70.activeBlock;
  if (active && bossSys.boss70.spawnDelayTimer === 0) {
    const rad = active.angleDeg * Math.PI / 180.0, cA = Math.cos(rad), sA = Math.sin(rad);
    for (const [lx, ly] of active.getCellLocalCenters()) {
      const rx = lx * cA - ly * sA + active.x, ry = lx * sA + ly * cA + active.y;
      const hw = GRID_SIZE / 2.0, hh = GRID_SIZE / 2.0;
      const corners = [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(([dx,dy]) => [dx*cA - dy*sA + rx, dx*sA + dy*cA + ry]);
      ctx.beginPath(); ctx.moveTo(corners[0][0], corners[0][1]);
      for (let i=1;i<corners.length;i++) ctx.lineTo(corners[i][0], corners[i][1]);
      ctx.closePath(); ctx.fillStyle = active.color; ctx.fill(); ctx.strokeStyle = active.outline; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
}

function drawGame(ctx, state, fb, player, beam, hideFallingBlock = false, forceBeamActive = false) {
  drawBoss60UnderwaterBg(ctx, state);
  if (state.bgAnim && state.bgAnim.active) {
    ctx.save(); ctx.beginPath(); ctx.rect(GAME_LEFT, GAME_TOP, GAME_RIGHT - GAME_LEFT, GAME_BOTTOM - GAME_TOP); ctx.clip();
    ctx.fillStyle = state.bgAnim.color; ctx.font = "bold 130px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(state.bgAnim.text, (GAME_LEFT + GAME_RIGHT) / 2, state.bgAnim.y); ctx.restore();
  }

  // [演出] コンボ数の背景表示(フロア表示と同じく、グリッド線より奥に描く)
  FX.drawComboBg();
  FX.drawWater(scene === "boss_60f");   // [本家83] 60Fのプレイヤーの泡・下向きの流れ・切り替えの波紋

  // グリッド
  ctx.strokeStyle = "#333333"; ctx.lineWidth = 1; ctx.setLineDash([8, 10]);
  for (let gx = 0; gx <= MAP_WIDTH; gx++) { ctx.beginPath(); ctx.moveTo(GAME_LEFT + gx * GRID_SIZE, GAME_TOP); ctx.lineTo(GAME_LEFT + gx * GRID_SIZE, GAME_BOTTOM); ctx.stroke(); }
  for (let gy = 0; gy <= MAP_HEIGHT; gy++) { ctx.beginPath(); ctx.moveTo(GAME_LEFT, GAME_TOP + gy * GRID_SIZE); ctx.lineTo(GAME_RIGHT, GAME_TOP + gy * GRID_SIZE); ctx.stroke(); }
  ctx.setLineDash([]);

  // ビーム
  if (scene !== "boss_20f" && scene !== "boss_40f" && scene !== "boss_70f" && scene !== "boss_80f") {
    let currentCycle = getBeamCycle(state.floor); if (scene === "boss_10f") currentCycle = 1800;
    if (forceBeamActive || currentCycle !== Infinity || bossSys.isBossActive) {
      if (beam.phase === "warning" && beam.blinkOn) { ctx.fillStyle = "#550000"; ctx.fillRect(GAME_LEFT + beam.col * GRID_SIZE, GAME_TOP, BEAM_WIDTH * GRID_SIZE, GAME_BOTTOM - GAME_TOP); }
      if (beam.phase === "firing") {
        ctx.fillStyle = "#ff2200"; ctx.fillRect(GAME_LEFT + beam.col * GRID_SIZE, GAME_TOP, BEAM_WIDTH * GRID_SIZE, GAME_BOTTOM - GAME_TOP);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(GAME_LEFT + beam.col * GRID_SIZE + 4, GAME_TOP, BEAM_WIDTH * GRID_SIZE - 8, GAME_BOTTOM - GAME_TOP);
      }
    }
  }

  // 30F ビーム
  if (scene === "boss_30f") {
    if (bossSys.bigBeamPhase === "warning" && Math.floor(bossSys.bigBeamTimer / 4) % 2 === 0) { ctx.fillStyle = "#661111"; ctx.fillRect(GAME_LEFT + GRID_SIZE, GAME_TOP, (MAP_WIDTH - 2) * GRID_SIZE, GAME_BOTTOM - GAME_TOP); }
    if (bossSys.bigBeamPhase === "firing") {
      ctx.fillStyle = "#ff2200"; ctx.fillRect(GAME_LEFT + GRID_SIZE, GAME_TOP, (MAP_WIDTH - 2) * GRID_SIZE, GAME_BOTTOM - GAME_TOP);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(GAME_LEFT + GRID_SIZE + 6, GAME_TOP, (MAP_WIDTH - 2) * GRID_SIZE - 12, GAME_BOTTOM - GAME_TOP);
    }
  }

  // 40F ビーム
  if (scene === "boss_40f") {
    let blink = Math.floor(Date.now() / 130) % 2 === 0;
    for (let cx of bossSys.boss40ActiveCols) {
      if (bossSys.boss40LaserPhase === "warning" && blink) { ctx.fillStyle = "#550000"; ctx.fillRect(GAME_LEFT + cx * GRID_SIZE, GAME_TOP, GRID_SIZE, GAME_BOTTOM - GAME_TOP); }
      else if (bossSys.boss40LaserPhase === "firing") { ctx.fillStyle = "#ff2200"; ctx.fillRect(GAME_LEFT + cx * GRID_SIZE, GAME_TOP, GRID_SIZE, GAME_BOTTOM - GAME_TOP); ctx.fillStyle = "#ffffff"; ctx.fillRect(GAME_LEFT + cx * GRID_SIZE + 6, GAME_TOP, GRID_SIZE - 12, GAME_BOTTOM - GAME_TOP); }
    }
    for (let cy of bossSys.boss40ActiveRows) {
      if (bossSys.boss40LaserPhase === "warning" && blink) { ctx.fillStyle = "#550000"; ctx.fillRect(GAME_LEFT, GAME_TOP + cy * GRID_SIZE, GAME_RIGHT - GAME_LEFT, GRID_SIZE); }
      else if (bossSys.boss40LaserPhase === "firing") { ctx.fillStyle = "#ff2200"; ctx.fillRect(GAME_LEFT, GAME_TOP + cy * GRID_SIZE, GAME_RIGHT - GAME_LEFT, GRID_SIZE); ctx.fillStyle = "#ffffff"; ctx.fillRect(GAME_LEFT + 6, GAME_TOP + cy * GRID_SIZE + 6, GAME_RIGHT - GAME_LEFT - 12, GRID_SIZE - 12); }
    }
  }

  // 盤面ブロック
  let goalFlash = Math.floor(Date.now() / 250) % 2 === 0;
  // [演出] 消える行の点滅(キューには詰めた後の空の行が残ることがあるので、そろっている行だけ光らせる)
  const flashQueue = state.lineClearQueue.filter(r => r >= 0 && r < MAP_HEIGHT && !state.blockMap[r].includes(0));
  const flashRows = FX.lineFlashRows(flashQueue, state.lineClearTimer, LINE_CLEAR_INTERVAL);
  const boardMode = FX.boardMode();   // [本家79] null=いつもどおり / "hide"=全部隠す / Set=組み直したマスだけ見せる
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      let val = state.blockMap[y][x];
      if (scene === "boss_80f") continue; // 80Fは drawBoss80Stage で描く
      if (FX.suppressBoard) continue;   // [演出] ゲームオーバーの演出が盤面を描く
      if (boardMode !== null && (boardMode === "hide" || !boardMode.has(x + "," + y))) continue;
      if (val === 9999 && scene === "boss_20f") continue;   // [本家79] ゴールはジャンプ台として描く(下)
      if (val === 9999) {
        ctx.fillStyle = goalFlash ? "#ffff33" : "#cccc00"; ctx.fillRect(GAME_LEFT + x * GRID_SIZE, GAME_TOP + y * GRID_SIZE, GRID_SIZE, GRID_SIZE);
        ctx.strokeStyle = "#ffffbb"; ctx.lineWidth = 1; ctx.strokeRect(GAME_LEFT + x * GRID_SIZE, GAME_TOP + y * GRID_SIZE, GRID_SIZE, GRID_SIZE);
      } else if (val >= 1) {
        let shapeId = Math.floor(val / 1000);
        const cellAttr = is_fixed_terrain(val) ? null : state.attrMap[y][x];   // 属性ブロック(90F・91F以降のみ)
        let col = is_fixed_terrain(val) ? { fill:"gray", outline:"#444444" } : (getBlockVisual(cellAttr) || BLOCK_COLOR_MAP[shapeId] || { fill:"#888888", outline:"#444444" });
        const flashAmount = flashRows.get(y);
        if (flashAmount !== undefined) { const [ff, fo] = FX.flashCellColors(col.fill, col.outline, flashAmount); col = { fill: ff, outline: fo }; }
        ctx.fillStyle = col.fill; ctx.fillRect(GAME_LEFT + x * GRID_SIZE, GAME_TOP + y * GRID_SIZE, GRID_SIZE, GRID_SIZE);
        ctx.strokeStyle = col.outline; ctx.lineWidth = 1; ctx.strokeRect(GAME_LEFT + x * GRID_SIZE, GAME_TOP + y * GRID_SIZE, GRID_SIZE, GRID_SIZE);
        
        // 【50Fボス専用追加分】固定盤面の反転ブロックに対しても渦巻き模様を描写
        if (!is_fixed_terrain(val) && (shapeId === 19 || shapeId === 20 || shapeId === 21)) {
          let cellCx = GAME_LEFT + x * GRID_SIZE + GRID_SIZE / 2;
          let cellCy = GAME_TOP + y * GRID_SIZE + GRID_SIZE / 2;
          drawSwirlCell(ctx, cellCx, cellCy, shapeId, globalFrameCount);
        }
        if (cellAttr) drawBlockAttributeOverlay(ctx, GAME_LEFT + x * GRID_SIZE + GRID_SIZE / 2, GAME_TOP + y * GRID_SIZE + GRID_SIZE / 2, cellAttr, GRID_SIZE);
      }
    }
  }

  // 30F パズルお題オーバーレイ
  if (scene === "boss_30f" && bossSys.puzzleMap) {
    let blink = Math.floor(Date.now() / 100) % 2 === 0;
    // [本家108] 青・赤のマスはネオンの色にして、ゆっくり明るく・暗くする(透け具合はそのまま)
    const k = 0.5 + 0.5 * Math.sin((globalFrameCount + FX.alpha) * 2 * Math.PI / BOSS30_AREA_BLINK_FRAMES);
    const blueFill = FX.mixColor(BOSS30_BLUE_DIM, BOSS30_BLUE, k), redFill = FX.mixColor(BOSS30_RED_DIM, BOSS30_RED, k);
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        let pval = bossSys.puzzleMap[y][x]; if (pval === 0 || state.blockMap[y][x] >= 1) continue;
        ctx.save(); ctx.globalAlpha = BOSS30_AREA_ALPHA_MIN + (BOSS30_AREA_ALPHA_MAX - BOSS30_AREA_ALPHA_MIN) * k;
        if (pval === PUZZLE_BLUE_ID) { ctx.fillStyle = blueFill; ctx.fillRect(GAME_LEFT + x * GRID_SIZE + 2, GAME_TOP + y * GRID_SIZE + 2, GRID_SIZE - 4, GRID_SIZE - 4); ctx.strokeStyle = BOSS30_BLUE_LINE; ctx.strokeRect(GAME_LEFT + x * GRID_SIZE + 2, GAME_TOP + y * GRID_SIZE + 2, GRID_SIZE - 4, GRID_SIZE - 4); }
        else if (pval === PUZZLE_RED_ID) { if (!bossSys.trapActive || blink) { ctx.fillStyle = !bossSys.trapActive ? redFill : "#ffffff"; ctx.fillRect(GAME_LEFT + x * GRID_SIZE + 2, GAME_TOP + y * GRID_SIZE + 2, GRID_SIZE - 4, GRID_SIZE - 4); ctx.strokeStyle = BOSS30_RED_LINE; ctx.strokeRect(GAME_LEFT + x * GRID_SIZE + 2, GAME_TOP + y * GRID_SIZE + 2, GRID_SIZE - 4, GRID_SIZE - 4); } }
        ctx.restore();
      }
    }
  }

  // [本家79] 20F: ゴールの位置にジャンプ台(判定の位置はゴールのマスのまま)
  if (scene === "boss_20f" && boardMode === null) { const gr = goalRect(state); if (gr) FX.drawJumpPad(...gr); }
  if (FX.boardMode() !== "hide") { drawBoss70Stage(ctx, state); drawBoss80Stage(ctx, state); }

  // 落下ブロック
  if (!hideFallingBlock && !FX.suppressBoard && scene !== "boss_20f" && scene !== "boss_40f" && scene !== "boss_70f" && scene !== "boss_80f") {
    let gc = fb.getGhostCells(state);
    if (gc.length > 0) {
      let gf = darkenColor(fb.color, 0.28), go = darkenColor(fb.outline || fb.color, 0.45), fbc = new Set(fb.getCells().map(([x,y]) => `${x},${y}`));
      for (const [gx,gy] of gc) {
        if (fbc.has(`${gx},${gy}`)) continue; ctx.fillStyle = gf; ctx.fillRect(GAME_LEFT + gx * GRID_SIZE + 2, GAME_TOP + gy * GRID_SIZE + 2, GRID_SIZE - 4, GRID_SIZE - 4);
        ctx.strokeStyle = go; ctx.lineWidth = 2; ctx.strokeRect(GAME_LEFT + gx * GRID_SIZE + 2, GAME_TOP + gy * GRID_SIZE + 2, GRID_SIZE - 4, GRID_SIZE - 4);
      }
    }
    for (const [gx,gy] of fb.getCells()) { 
      const fbVis = getBlockVisual(fb.attribute);
      ctx.fillStyle = fbVis ? fbVis.fill : fb.color; ctx.fillRect(GAME_LEFT + gx * GRID_SIZE, GAME_TOP + gy * GRID_SIZE, GRID_SIZE, GRID_SIZE); ctx.strokeStyle = fbVis ? fbVis.outline : fb.outline; ctx.lineWidth = 1; ctx.strokeRect(GAME_LEFT + gx * GRID_SIZE, GAME_TOP + gy * GRID_SIZE, GRID_SIZE, GRID_SIZE);
      if (fb.attribute) drawBlockAttributeOverlay(ctx, GAME_LEFT + gx * GRID_SIZE + GRID_SIZE / 2, GAME_TOP + gy * GRID_SIZE + GRID_SIZE / 2, fb.attribute, GRID_SIZE);
      
      // 【50Fボス専用追加分】落下中の反転ブロック(19〜21)への渦巻き描画
      if (fb.shapeId === 19 || fb.shapeId === 20 || fb.shapeId === 21) {
        let cellCx = GAME_LEFT + gx * GRID_SIZE + GRID_SIZE / 2;
        let cellCy = GAME_TOP + gy * GRID_SIZE + GRID_SIZE / 2;
        drawSwirlCell(ctx, cellCx, cellCy, fb.shapeId, globalFrameCount);
      }
    }
    // [演出] レアブロック: 出た瞬間の光と「RARE!」、落ちている間のキラキラ
    FX.drawRare(fb.getCells(), RARE_BLOCK_IDS.includes(fb.shapeId), GRID_SIZE, GAME_LEFT, GAME_TOP);
  }

  // [演出] 行が消えたときの破片 / ハードドロップの残像と砂ぼこり、ビームの火花、コンボの「+1F」
  FX.drawShards();
  FX.drawWorldFx();

  // [演出] 40Fの溜め: プレイヤーのまわりの光の輪と、吸い込まれる光の粒
  FX.drawCharge(player.x, player.y);

  // プレイヤー([演出] ヒットストップ中は、ワープ後のプレイヤーを隠す)
  if (player.blinkVisible && !FX.hidePlayer() && !FX.suppressBoard) {
    const drawHalfH = player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H;
    // [本家101] 自機はドット絵で描く(当たり判定は今まで通りの四角)。絵が読めていない時だけ四角を描く
    if (!PSPRITE.draw(ctx, player, drawHalfH, player.invincible > 0)) {
      ctx.fillStyle = player.invincible > 0 ? "#ffaaaa" : "lightgreen"; ctx.fillRect(player.x - P_HALF_W, player.y - drawHalfH, P_HALF_W * 2, drawHalfH * 2);
      ctx.strokeStyle = "white"; ctx.lineWidth = 1; ctx.strokeRect(player.x - P_HALF_W, player.y - drawHalfH, P_HALF_W * 2, drawHalfH * 2);
    }
    drawPlayerAttributeIcons(ctx, player.x, player.y - drawHalfH - 16, player.attrState.activeIds());   // 付着中の属性(頭上)
  }

  FX.drawAura();   // [本家83] 90Fでプレイヤーに付いた属性の粒

  // [演出] 被弾位置のシルエットと火花(ヒットストップ中だけ)
  FX.drawHitOverlay();

  // [Web版] ビームの警告ポップアップ(盤面の上の箱)は出さない(盤面のビームの予告線はそのまま)

  // HUD 左側
  const canvasX = Math.floor((40 + GAME_LEFT - 40) / 2); ctx.fillStyle = "white"; ctx.font = "bold 28px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  if (!scene.startsWith("boss_")) { ctx.fillText("SCORE", canvasX, GAME_TOP + 80); ctx.fillText(state.score, canvasX, GAME_TOP + 120); }   // [本家107] スコアはメインステージだけ

  // [本家107] ボス戦の左の文字は、大事な数字だけを1〜3行に(ルールの説明は突入時の目標カードで伝える)
  const uiLine = (row, text, color = "white", alert = false) => {
    ctx.fillStyle = color; ctx.font = alert ? BOSS_UI_ALERT_FONT : BOSS_UI_FONT; ctx.textAlign = "center";
    ctx.fillText(text, canvasX, GAME_TOP + BOSS_UI_Y + row * BOSS_UI_GAP + 11);
  };
  // [Web版] ボス戦の左上に、突入のカットインで出した目標を出したままにする(下の数字の行・90Fのミッションより上)
  if (scene.startsWith("boss_") && scene !== "boss_100f") {
    const goal = BOSS_GOALS[parseInt(scene.slice(5), 10)];
    if (goal) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#8888aa"; ctx.font = "bold 18px 'DotGothic16', sans-serif"; ctx.fillText("GOAL", canvasX, GAME_TOP + BOSS_GOAL_Y);
      ctx.fillStyle = "#ffee88"; ctx.font = BOSS_GOAL_FONT;
      goal.split("\n").forEach((line, i) => ctx.fillText(line, canvasX, GAME_TOP + BOSS_GOAL_Y + 38 + i * 34));
    }
  }
  if (scene === "boss_10f") uiLine(0, `BOSS HP  ${bossSys.bossHp} / 8`, "#ff6666");
  else if (scene === "boss_20f") { const t = bossSys.bossTimer / BOSS20_STEPS_PER_SEC; uiLine(0, `TIME  ${t.toFixed(2)}s`, t < 5 ? "red" : "white"); }
  else if (scene === "boss_30f") {
    uiLine(0, `BOSS HP  ${bossSys.boss30Hp} / 3`, "#ff6666");
    const t = bossSys.boss30Timer / 60; uiLine(1, `TIME  ${t.toFixed(2)}s`, t < 5 ? "red" : "yellow");
    if (bossSys.trapActive) uiLine(2, `⚠ TRAP  ${(bossSys.trapTimer / 60).toFixed(2)}s`, "#ff3333", true);
  } else if (scene === "boss_40f") { const t = bossSys.bossTimer / 60; uiLine(0, `SURVIVE  ${t.toFixed(2)}s`, t < 5 ? "red" : "white"); }
  else if (scene === "boss_50f") {
    const effects = bossSys.getPlayerStatusEffects(state);
    uiLine(0, `PHASE  ${bossSys.boss50Phase} / 3`, "white");
    if (bossSys.boss50PhaseBlockLocked) uiLine(1, `TARGET  ${bossSys.boss50TargetRemaining}`, "#00eeff");
    if ((effects.blockReversed || effects.playerReversed) && Math.floor(globalFrameCount / 15) % 2 === 0) {
      const what = (effects.blockReversed && effects.playerReversed) ? "ALL" : (effects.blockReversed ? "BLOCK" : "PLAYER");
      uiLine(2, `⚠ ${what} REVERSED`, what === "BLOCK" ? "#0055ff" : "red", true);
    }
    // [Web版] コンボブロックの数は、メインステージと同じく大きな数字で
    ctx.fillStyle = "#ffcc00"; ctx.font = "bold 24px 'DotGothic16', sans-serif"; ctx.fillText("COMBO BLOCKS", canvasX, GAME_TOP + 470);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 85px 'DotGothic16', sans-serif"; ctx.fillText(`${state.boss50ComboBlocks}`, canvasX, GAME_TOP + 560);
    ctx.fillStyle = "#00eeff"; ctx.font = "bold 20px 'DotGothic16', sans-serif"; ctx.fillText("[W] コンボブロック使用", canvasX, GAME_TOP + 620);
  } else if (scene === "boss_60f") {
    uiLine(0, `FLOW  ${bossSys.getBoss60FlowDisplay()}`, bossSys.boss60Flow === "down" ? "#00eeff" : "#ff8800");
    uiLine(1, `PHASE  ${bossSys.getBoss60PhaseDisplay()}`, "white");
    uiLine(2, `LINES  ${bossSys.getBoss60LinesDisplay()}`, "#00eeff");
    if (bossSys.isBoss60Transition()) uiLine(3, "⚠ CURRENT SHIFTING", "#ff3333", true);
  } else if (scene === "boss_90f") {
    drawBoss90Ui(ctx, canvasX);
  } else if (scene === "boss_80f") { /* [Web版] 80Fの左の数字(PLATFORMS)は出さない */ }
  else if (scene === "boss_70f") {
    uiLine(0, `PHASE  ${bossSys.boss70.phase} / 2`, "white");
    uiLine(1, `HOLD  ${Math.max(0, bossSys.boss70.winTimer / 60).toFixed(2)}s`, bossSys.boss70.winTimer < 180 ? "#00eeff" : "white");
    const tiltDeg = bossSys.boss70.angle * 180 / Math.PI;
    if (Math.abs(tiltDeg) >= 20) uiLine(2, `⚠ ANGLE  ${tiltDeg >= 0 ? "+" : ""}${tiltDeg.toFixed(0)}°`, "#ff3333", true);   // 傾きは危ない時だけ
  }

  if (!scene.startsWith("boss_") && state.comboEverActivated) {
    // [本家108] 文字の大きさを本家にそろえた(本家の tk のポイント ×4/3 = ピクセル)。位置は本家の文字の真ん中に合わせる
    if (state.comboCount >= 1) { ctx.fillStyle = "#ff4400"; ctx.font = "bold 53px 'DotGothic16', sans-serif"; ctx.fillText(`${state.comboCount} COMBO!!`, canvasX, GAME_TOP + 260 + 18); }
    ctx.fillStyle = "#ffcc00"; ctx.font = "bold 24px 'DotGothic16', sans-serif"; ctx.fillText("COMBO BLOCKS", canvasX, GAME_TOP + 340 + 8);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 85px 'DotGothic16', sans-serif"; ctx.fillText(`${state.comboBlocks}`, canvasX, GAME_TOP + 410 + 29);
    if (state.comboCount >= 1) { ctx.fillStyle = "#aaffaa"; ctx.font = "bold 27px 'DotGothic16', sans-serif"; ctx.fillText(`REMAIN: ${(state.comboTimer / 60).toFixed(1)}s`, canvasX, GAME_TOP + 510 + 9); }   // [本家] コンボの残り時間
    ctx.fillStyle = "#00eeff"; ctx.font = "bold 20px 'DotGothic16', sans-serif"; ctx.fillText("[W] コンボブロック使用", canvasX, GAME_TOP + 570 + 7);
  } else if (!scene.startsWith("boss_")) {
    ctx.fillStyle = "#aaaaaa"; ctx.font = "bold 13px 'DotGothic16', sans-serif";
    let ct = ["CONTROLS","", "[A]/[D]: プレイヤー移動", "[Space]: ジャンプ", "[S]: しゃがみ", "[↓]: ブロック加速", "[↑]: ハードドロップ", "[←]/[→]: ブロック移動", "[Q]/[E]: ブロック回転", "[W]: コンボブロック使用", "[Esc]: ポーズ"];
    ct.forEach((l, i) => ctx.fillText(l, canvasX, GAME_TOP + 240 + i * 22));
  }

  // HP表示(本家 _draw_heart と同じ多角形のハート。80Fは HP20 を 5個×4行)
  const hpY = GAME_BOTTOM - 120, displayMaxHp = displayMaxHpNow();
  const hpPos = hpHeartPositions(displayMaxHp);
  ctx.fillStyle = "cyan"; ctx.font = "bold 16px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("PLAYER HEALTH", canvasX, Math.min(...hpPos.map(p => p[1]), hpY) - 40);   // [本家107] いちばん上の段のハートの上(80Fで重ならない)
  const shownHp = FX.healDisplayHp(player.hp);   // [本家91] 回復の演出中は、満ちていく途中のHPを見せる
  hpPos.forEach(([hx, hy], i) => {
    let size = HP_HEART_SIZE * FX.healHeartScale(i);   // [本家91] 満たした瞬間にポンと膨らむ
    if (i === 0 && shownHp <= 1) size *= FX.heartPulseScale();   // [演出] 残りHP1: 最後のハートが脈打つ
    drawHeartPoly(hx, hy, size, Math.max(0, Math.min(1, shownHp - i)));
  });
  FX.drawHeartBreaks();   // [演出] 失ったハートが割れて落ちる
  FX.drawHeal();          // [本家91] 満たしたハートの光と「HP 全回復!」

  // HUD 右側 (階層マップ)
  const mapLeftX = GAME_RIGHT + 80, mapRightX = SCREEN_WIDTH - 80, mapCenterX = Math.floor((mapLeftX + mapRightX) / 2);
  const baseY = 960, floorGap = 140, startF = Math.max(1, state.floor - 1), endF = startF + 5;
  for (let f = startF; f <= endF; f++) {
    const fy = baseY - (f - startF) * floorGap; if (fy < GAME_TOP + 230) continue;
    let lineCol = f === state.floor ? "yellow" : "#444444", textCol = f === state.floor ? "yellow" : "gray";
    ctx.strokeStyle = lineCol; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mapLeftX + 80, fy); ctx.lineTo(mapRightX - 100, fy); ctx.stroke();
    // [本家108] 文字の大きさを本家にそろえた(本家の tk のポイント ×4/3 = ピクセル)。ボスの階は「10 F (BOSS)」〜「90 F (BOSS)」
    ctx.fillStyle = textCol; ctx.font = "bold 32px 'DotGothic16', sans-serif"; ctx.textAlign = "left";
    const fText = (f % 10 === 0 && f <= 90) ? `${f} F (BOSS)` : `${f} F`;
    ctx.fillText(fText, mapLeftX + 30, fy + 11);
    if (f === state.floor) {
      // [本家] 「◆ NOW」は、その階の中で消したライン数のぶん上へ進む。下に「ASCENT PROGRESS」
      const progressY = fy - Math.trunc((state.floorLines / LINES_PER_FLOOR) * floorGap);
      ctx.fillStyle = "#ff3333"; ctx.font = "bold 21px 'DotGothic16', sans-serif"; ctx.textAlign = "right"; ctx.fillText("◆ NOW", mapRightX - 40, progressY + 7);
      if (!scene.startsWith("boss_")) { ctx.fillStyle = "lightgreen"; ctx.font = "italic 16px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText(`ASCENT PROGRESS: ${state.floorLines} / ${LINES_PER_FLOOR} LINES`, mapCenterX, fy + 36); }
    }
  }

  drawNextBlock(ctx, state);
  if (scene.startsWith("boss_")) drawBossPortrait(ctx);   // [本家79] 落下ブロックの無い20F・40F・80Fでも描く
  FX.drawBossFx();          // [演出] ボスへ飛んでいくブロックと、当たった瞬間の破片
  FX.drawSequenceWorld();   // [本家79] 崩れる破片・組み直し・光の泡・踏みつけ・特大ビーム・爆発
  ctx.strokeStyle = "white"; ctx.lineWidth = 2; ctx.strokeRect(GAME_LEFT, GAME_TOP, GAME_RIGHT - GAME_LEFT, GAME_BOTTOM - GAME_TOP);
  ctx.strokeStyle = "cyan"; ctx.lineWidth = 1; ctx.strokeRect(40, GAME_TOP, GAME_LEFT - 80, GAME_BOTTOM - GAME_TOP);
  ctx.strokeStyle = "yellow"; ctx.lineWidth = 2; ctx.strokeRect(GAME_RIGHT + 40, GAME_TOP, SCREEN_WIDTH - GAME_RIGHT - 80, GAME_BOTTOM - GAME_TOP);

  // 闇に触れた後の視界暗転(他の描画すべてより後、最後に重ねる)
  if (player.darknessFrames > 0) drawDarknessOverlay(ctx, state, player);

  // [演出] SAVED・画面のふちの赤い光(被弾・継続ダメージ・残りHP1)・スローモーションの暗さ
  FX.drawSaved();
  FX.drawScreenOverlay(SCREEN_WIDTH, SCREEN_HEIGHT);
  FX.drawSlowmo(SCREEN_WIDTH, SCREEN_HEIGHT);
  FX.drawSequenceOverlay(SCREEN_WIDTH, SCREEN_HEIGHT);   // [本家79] 暗転・WARNING・白フラッシュ・BOSS CLEAR
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const paragraphs = text.split("\n"); const totalLines = paragraphs.length; const startY = y - ((totalLines - 1) * lineHeight) / 2;
  paragraphs.forEach((line, i) => ctx.fillText(line, x, startY + i * lineHeight));
}

const TUT_PROMPT_BLINK_ON = 30, TUT_PROMPT_BLINK_OFF = 15;   // [本家100]
let tutPromptBlinkFrame = 0;

function tutDrawOverlay(ctx, tutState, width, height, gameLeft, gameTop, gameRight, gameBottom) {
  const sd = tutState.currentStepData(); if (!sd) return; const cx = width / 2;
  if (sd.highlight === "ui" && Math.floor(tutState.stepTimer / 20) % 2 === 0) {
    ctx.strokeStyle = "yellow"; ctx.lineWidth = 6; ctx.strokeRect(40, gameTop, gameLeft - 80, gameBottom - gameTop); ctx.strokeRect(gameRight + 40, gameTop, width - gameRight - 80, gameBottom - gameTop);
  } else if (sd.highlight === "warning") { ctx.strokeStyle = "yellow"; ctx.lineWidth = 4; ctx.setLineDash([10, 10]); ctx.strokeRect(cx - 300, gameTop + 20, 600, 90); ctx.setLineDash([]); }
  else if (sd.highlight === "player") { ctx.strokeStyle = "#00ff88"; ctx.lineWidth = 4; ctx.setLineDash([12, 8]); ctx.strokeRect(gameLeft, gameTop, gameRight - gameLeft, gameBottom - gameTop); ctx.setLineDash([]); }
  else if (sd.highlight === "block") { ctx.strokeStyle = "#ffaa00"; ctx.lineWidth = 4; ctx.setLineDash([12, 8]); ctx.strokeRect(gameLeft, gameTop, gameRight - gameLeft, 200); ctx.setLineDash([]); }

  // [Web版] スマホモード(横画面)では、文章を左上の箱に出す(ゲーム画面の中だと小さすぎて読めないため)
  if (window.TOUCH_LAYOUT) {
    const blink = (tutPromptBlinkFrame - 1) % (TUT_PROMPT_BLINK_ON + TUT_PROMPT_BLINK_OFF) < TUT_PROMPT_BLINK_ON;
    const prompt = !tutState.started ? "▶ 盤面をタップでOK" : !tutState.isCleared ? "" : sd.condition_type === "wait_input" ? "▶ 盤面をタップで次へ" : "▶ 達成！ 盤面をタップで次へ";
    setTouchTutorial(`STEP ${sd.step} / ${TUTORIAL_STEPS.length}`, sd.touch_text || sd.text, blink ? prompt : "");
    return;
  }
  const panelW = 820, panelH = 170, panelX0 = cx - panelW / 2, panelY0 = gameTop + 130, panelY1 = panelY0 + panelH;
  ctx.fillStyle = "rgba(0,0,0,0.85)"; ctx.fillRect(panelX0, panelY0, panelW, panelH);
  ctx.strokeStyle = "#00eeff"; ctx.lineWidth = 2; ctx.strokeRect(panelX0, panelY0, panelW, panelH);
  ctx.fillStyle = "#00eeff"; ctx.font = "bold 14px 'DotGothic16', sans-serif"; ctx.textAlign = "left"; ctx.fillText(`STEP ${sd.step} / ${TUTORIAL_STEPS.length}`, panelX0 + 16, panelY0 + 24);

  let showPrompt = !tutState.started || tutState.isCleared;
  let promptText = !tutState.started ? "▶ FキーでOK" : sd.condition_type === "wait_input" ? "▶ Fキーで次へ" : "▶ 達成！ Fキーで次へ";
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 18px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  wrapText(ctx, sd.text, cx, panelY0 + panelH / 2 - (showPrompt ? 18 : 0), panelW - 40, 24);
  // [本家100] 「FキーでOK」「Fキーで次へ」を点滅させる(見えている30フレーム・消えている15フレーム)
  // tutPromptBlinkFrame はゲームのステップ側(main.js gameStep)で数える
  const blinkOn = (tutPromptBlinkFrame - 1) % (TUT_PROMPT_BLINK_ON + TUT_PROMPT_BLINK_OFF) < TUT_PROMPT_BLINK_ON;
  if (showPrompt && blinkOn) { ctx.fillStyle = "#ffff00"; ctx.font = "bold 15px 'DotGothic16', sans-serif"; ctx.fillText(promptText, cx, panelY1 - 18); }
}

// [Web版] スマホのチュートリアルの文章の箱(index.html の #touchTutorial)。中身が変わったときだけ書き換える。text が null なら隠す
let _touchTutKey;
function setTouchTutorial(stepLabel, text, prompt) {
  const el = document.getElementById("touchTutorial");
  if (!el) return;
  const key = text === null ? null : `${stepLabel}|${text}|${prompt}`;
  if (key === _touchTutKey) return;
  _touchTutKey = key;
  if (key === null) { el.style.display = "none"; return; }
  el.textContent = "";
  for (const [cls, t] of [["tStep", stepLabel], ["tText", text], ["tPrompt", prompt]]) { const d = document.createElement("div"); d.className = cls; d.textContent = t; el.appendChild(d); }
  el.style.display = "block";
}

function drawTitle(ctx) {
  const W = SCREEN_WIDTH, H = SCREEN_HEIGHT, cx = W / 2; ctx.fillStyle = "#111122"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#334455"; ctx.lineWidth = 2; ctx.strokeRect(cx - 480, 60, 960, H - 120);
  ctx.fillStyle = "#00eeff"; ctx.font = "bold 72px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText("GRID TOWER", cx, 230);
  ctx.fillStyle = "#aaaacc"; ctx.font = "24px 'DotGothic16', sans-serif"; ctx.fillText("～目指せ100F～", cx, 300);
  if (typeof titleCmd === "string" && titleCmd) { ctx.fillStyle = "#667788"; ctx.font = "20px 'DotGothic16', sans-serif"; ctx.fillText(`> ${titleCmd}F  [Enter]`, cx, 335); }
  const buttons = [["PLAY", "#22aa55", "#ffffff", "btn_play"],["HARD MODE (未実装)", "#444444", "#aaaaaa", "btn_hard"],["TUTORIAL", "#225588", "#ffffff", "btn_tutorial"],["QUIT GAME", "#444444", "#aaaaaa", "btn_quit"]];
  // [本家92] 100Fをクリアすると出る。[Web版] 100F BOSS HARD(CPUの置く速さの制限なし)も一緒に解放(以前の「100F BOSS に挑戦」と差し替え)
  if (saveState.endless_unlocked) buttons.splice(1, 0, ["ENDLESS", "#7a2ab0", "#ffffff", "btn_endless"], ["100F BOSS HARD", "#aa2244", "#ffffff", "btn_100f_hard"]);
  const btnW = 400, btnH = 70, gap = buttons.length > 5 ? 16 : 24, nB = buttons.length;
  const startY = (H - (nB * btnH + (nB - 1) * gap)) / 2 + 80;
  _btnRects = {};
  buttons.forEach(([label, bg, fg, tag], i) => {
    const y0 = startY + i * (btnH + gap); ctx.fillStyle = bg; ctx.fillRect(cx - btnW / 2, y0, btnW, btnH);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.strokeRect(cx - btnW / 2, y0, btnW, btnH);
    ctx.fillStyle = fg; ctx.font = "bold 24px 'DotGothic16', sans-serif"; ctx.fillText(label, cx, y0 + btnH / 2 + 10);
    _btnRects[tag] = { x: cx - btnW / 2, y: y0, w: btnW, h: btnH };
  });
  const tutRect = _btnRects["btn_tutorial"];
  if (tutRect) {
    const labelX = tutRect.x + tutRect.w + 220; // 画面右側の余白部分
    const labelY = tutRect.y + tutRect.h / 2;
    const arrowStartX = labelX - 20;
    const arrowEndX = tutRect.x + tutRect.w + 20; // ボタン右端の少し外側
    const blink = Math.floor(performance.now() / 500) % 2 === 0;

    if (blink) {
      // テキスト「まずはチュートリアル」
      ctx.fillStyle = "#ffee00";
      ctx.font = "bold 26px 'DotGothic16', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("まずはチュートリアル", labelX, labelY - 30);

      // 矢印（テキストからボタンへ向かって左向き）
      ctx.strokeStyle = "#ffee00";
      ctx.fillStyle = "#ffee00";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(arrowStartX, labelY);
      ctx.lineTo(arrowEndX, labelY);
      ctx.stroke();
      // 矢印の先端（三角形）
      ctx.beginPath();
      ctx.moveTo(arrowEndX, labelY);
      ctx.lineTo(arrowEndX + 18, labelY - 10);
      ctx.lineTo(arrowEndX + 18, labelY + 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  // アンケートに回答ボタン（パネル左側の余白）
  const surveyBtnW = 300, surveyBtnH = 60;
  const surveyBtnX = (cx - 480 - surveyBtnW) / 2;
  const surveyBtnY = startY + (nB * btnH + (nB - 1) * gap) / 2 - surveyBtnH / 2;
  ctx.fillStyle = "#aa3377";
  ctx.fillRect(surveyBtnX, surveyBtnY, surveyBtnW, surveyBtnH);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1;
  ctx.strokeRect(surveyBtnX, surveyBtnY, surveyBtnW, surveyBtnH);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 20px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("アンケートに回答", surveyBtnX + surveyBtnW / 2, surveyBtnY + surveyBtnH / 2 + 7);
  _btnRects["btn_survey_title"] = { x: surveyBtnX, y: surveyBtnY, w: surveyBtnW, h: surveyBtnH };
  // [Web版] ランキングボタン(パネル右側の余白。アンケートと左右対称)
  const rankBtnX = cx + 480 + (W - (cx + 480) - surveyBtnW) / 2, rankBtnY = surveyBtnY;
  ctx.fillStyle = "#b8860b"; ctx.fillRect(rankBtnX, rankBtnY, surveyBtnW, surveyBtnH);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.strokeRect(rankBtnX, rankBtnY, surveyBtnW, surveyBtnH);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 22px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("ランキング", rankBtnX + surveyBtnW / 2, rankBtnY + surveyBtnH / 2 + 8);
  _btnRects["btn_ranking"] = { x: rankBtnX, y: rankBtnY, w: surveyBtnW, h: surveyBtnH };
  // [Web版だけ] ブラウザは、最初にクリック・タップかキーを押すまで音を鳴らせない
  if (!SOUND.unlocked()) { ctx.fillStyle = "#8899aa"; ctx.font = "bold 20px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText("♪ クリック・タップかキーを押すと音が鳴ります", cx, H - 100); }
  if (endlessToast > 0) {   // [本家92] エンドレスモードは、まだ中身がない
    ctx.fillStyle = "#ee99ff"; ctx.font = "bold 22px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("ENDLESS MODE : COMING SOON", cx, startY - 30);
  }
}

function drawPause(ctx) {
  const W = SCREEN_WIDTH, H = SCREEN_HEIGHT, cx = W / 2; ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(0, 0, W, H);
  const pw = 560, ph = 650, px0 = cx - pw / 2, py0 = H / 2 - ph / 2; ctx.fillStyle = "#1a1a2e"; ctx.fillRect(px0, py0, pw, ph);   // [Web版] 音量の行のぶん広げた
  ctx.strokeStyle = "#00eeff"; ctx.lineWidth = 3; ctx.strokeRect(px0, py0, pw, ph);
  ctx.fillStyle = "#00eeff"; ctx.font = "bold 48px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText("PAUSE", cx, py0 + 90);
  const btnW = 360, btnH = 65, gap = 20, startY = py0 + 160;
  const buttons = [["RESUME", "#22aa55", "#ffffff", "btn_resume"],["RETRY", "#cc8800", "#ffffff", "btn_retry_pause"],["HOME", "#225588", "#ffffff", "btn_home_pause"],["QUIT GAME", "#553333", "#ffaaaa", "btn_quit_pause"]];
  _btnRects = {};
  buttons.forEach(([label, bg, fg, tag], i) => {
    const y0 = startY + i * (btnH + gap); ctx.fillStyle = bg; ctx.fillRect(cx - btnW / 2, y0, btnW, btnH);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.strokeRect(cx - btnW / 2, y0, btnW, btnH);
    ctx.fillStyle = fg; ctx.font = "bold 24px 'DotGothic16', sans-serif"; ctx.fillText(label, cx, y0 + btnH / 2 + 9);
    _btnRects[tag] = { x: cx - btnW / 2, y: y0, w: btnW, h: btnH };
  });
  // [Web版] 音量の調整:「BGM − ■■■■■□□□□□ ＋」「効果音 − ■■■■■□□□□□ ＋」
  [["BGM", "bgm"], ["効果音", "se"]].forEach(([label, kind], i) => {
    const y = startY + 4 * (btnH + gap) + 30 + i * 62, lv = SOUND.level(kind);
    ctx.textAlign = "left"; ctx.fillStyle = "#aaaacc"; ctx.font = "bold 22px 'DotGothic16', sans-serif"; ctx.fillText(label, px0 + 30, y + 8);
    const bw = 44, minusX = px0 + 140, plusX = px0 + pw - 30 - bw;
    for (const [bx, sign, tag] of [[minusX, "−", `btn_vol_${kind}_minus`], [plusX, "＋", `btn_vol_${kind}_plus`]]) {
      ctx.fillStyle = "#2a2a4a"; ctx.fillRect(bx, y - bw / 2, bw, bw); ctx.strokeStyle = "#00eeff"; ctx.lineWidth = 1; ctx.strokeRect(bx, y - bw / 2, bw, bw);
      ctx.fillStyle = "#ffffff"; ctx.font = "bold 26px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText(sign, bx + bw / 2, y + 9);
      _btnRects[tag] = { x: bx, y: y - bw / 2, w: bw, h: bw };
    }
    const barX0 = minusX + bw + 16, cell = (plusX - 16 - barX0) / SOUND.LEVEL_MAX;
    for (let k = 0; k < SOUND.LEVEL_MAX; k++) {
      ctx.fillStyle = k < lv ? "#00eeff" : "#333355"; ctx.fillRect(barX0 + k * cell + 2, y - 14, cell - 4, 28);
    }
  });
  ctx.textAlign = "center";
}

function drawGameover(ctx, score, floorReached) {
  const W = SCREEN_WIDTH, H = SCREEN_HEIGHT, cx = W / 2; ctx.fillStyle = "#0d0000"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ff2200"; ctx.font = "bold 80px 'DotGothic16', sans-serif"; ctx.textAlign = "center"; ctx.fillText("GAME OVER", cx, H / 2 - 230);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 36px 'DotGothic16', sans-serif"; ctx.fillText(`SCORE  :  ${score}`, cx, H / 2 - 110);
  ctx.fillStyle = "#aaaaaa"; ctx.font = "28px 'DotGothic16', sans-serif"; ctx.fillText(`FLOOR REACHED  :  ${floorReached} F`, cx, H / 2 - 50);
  const btnW = 400, btnH = 70, gap = 24, startY = H / 2 + 50;
  const buttons = [["RETRY", "#cc4400", "#ffffff", "btn_retry_go"],["HOME", "#225588", "#ffffff", "btn_home_go"],["QUIT GAME", "#333333", "#aaaaaa", "btn_quit_go"]];
  _btnRects = {};
  buttons.forEach(([label, bg, fg, tag], i) => {
    const y0 = startY + i * (btnH + gap); ctx.fillStyle = bg; ctx.fillRect(cx - btnW / 2, y0, btnW, btnH);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.strokeRect(cx - btnW / 2, y0, btnW, btnH);
    ctx.fillStyle = fg; ctx.font = "bold 28px 'DotGothic16', sans-serif"; ctx.fillText(label, cx, y0 + btnH / 2 + 10);
    _btnRects[tag] = { x: cx - btnW / 2, y: y0, w: btnW, h: btnH };
  });

  // セーブポイントからの再開ボタン。画面左側に単独で配置する(本家と同じ)
  const loadW = 320, loadH = 80, loadX = 120, loadY = H / 2 - loadH / 2;
  ctx.fillStyle = "#116633"; ctx.fillRect(loadX, loadY, loadW, loadH);
  ctx.strokeStyle = "#66ff99"; ctx.lineWidth = 2; ctx.strokeRect(loadX, loadY, loadW, loadH);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 30px 'DotGothic16', sans-serif"; ctx.fillText("LOAD", loadX + loadW / 2, loadY + loadH / 2 - 4);
  ctx.fillStyle = "#aaffcc"; ctx.font = "16px 'DotGothic16', sans-serif"; ctx.fillText(`FLOOR ${checkpoint.floor}`, loadX + loadW / 2, loadY + loadH / 2 + 24);
  _btnRects.btn_load_go = { x: loadX, y: loadY, w: loadW, h: loadH };

  // アンケートに回答ボタン（ボタン列の下に追加）
  const surveyBtnW = 400, surveyBtnH = 60, surveyBtnY = startY + buttons.length * (btnH + gap) + 10;
  ctx.fillStyle = "#aa3377";
  ctx.fillRect(cx - surveyBtnW / 2, surveyBtnY, surveyBtnW, surveyBtnH);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1;
  ctx.strokeRect(cx - surveyBtnW / 2, surveyBtnY, surveyBtnW, surveyBtnH);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 22px 'DotGothic16', sans-serif"; ctx.textAlign = "center";
  ctx.fillText("アンケートに回答", cx, surveyBtnY + surveyBtnH / 2 + 8);
  _btnRects["btn_survey_go"] = { x: cx - surveyBtnW / 2, y: surveyBtnY, w: surveyBtnW, h: surveyBtnH };
}

function hitBtn(tag, cx, cy) { if (!_btnRects[tag]) return false; let r = _btnRects[tag]; return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h; }

function quitGame() {
  scene = "quit";
  try { window.close(); } catch (e) { }
}

function drawQuit(ctx) {
  ctx.fillStyle = "#000000"; ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 40px 'DotGothic16', sans-serif";
  ctx.fillText("プレイありがとうございました", SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 - 20);
  ctx.fillStyle = "#aaaaaa"; ctx.font = "22px 'DotGothic16', sans-serif";
  ctx.fillText("このタブを閉じてゲームを終了してください", SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 + 30);
}
