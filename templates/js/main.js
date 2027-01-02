// ============================================================
// メインループ ＆ イベント
// ============================================================
let state, tutState, fb, player, beam, bms;
// セーブポイント: 直近まで居たフロアとスコアだけを毎フレーム記録する(盤面やコンボは保存しない)。ゲームオーバーの LOAD で使う。
const checkpoint = { floor: 1, score: 0 };

// 開始階より下のボスは撃破済みにする(隠しコマンド・LOAD用。でないと階層上限でボス階へ引き戻される)。
// 開始階そのものがボス階なら、そのボス戦は最初から始まる。
function markBossesClearedBelow(n) {
  if (n > 10) bossSys.cursedBeamActive = true;
  if (n > 20) bossSys.targetReached = true;
  if (n > 30) bossSys.boss30Cleared = true;
  if (n > 40) bossSys.boss40Cleared = true;
  if (n > 50) bossSys.boss50Cleared = true;
  if (n > 60) bossSys.boss60Cleared = true;
  if (n > 70) bossSys.boss70.cleared = true;
  if (n > 80) bossSys.boss80.cleared = true;
  if (n > 90) bossSys.boss90.cleared = true;
}

// セーブポイントからの再開
function loadCheckpoint() {
  const f = checkpoint.floor, sc = checkpoint.score;
  const keepStats = runStats;   // [本家99] ロードで再開しても、記録はそのプレイの続きとして数え続ける
  resetGame();
  runStats = keepStats;
  markBossesClearedBelow(f);
  state.floor = f; state.score = sc; state.notifiedFloor = f;
  if (f >= ATTR_FIRST_NORMAL_FLOOR) state.nextBlockAttribute = fb._pickAttribute(state);
  scene = "game";
}

function resetGame() {
  checkpoint.floor = 1; checkpoint.score = 0;
  state = new GameState(); tutState = new TutorialState(); fb = new FallingBlock(state); player = new Player(); beam = new BeamState(); bms = new BlockMoveState(); bossSys.reset_all();
  setSpawnHold(false);   // [本家84]
  deathPending = false;   // [本家98]
  FX.reset();   // [演出] 前のプレイの演出を残さない
  runStats = newRunStats();   // [本家92][本家99] エンドロールに出す記録
  PSPRITE.reset();   // [本家101] 自機の絵の向き・走りのコマを最初に戻す
  debugEndingWait = null;   // [本家106]
}
resetGame();

const canvas = document.getElementById("gameCanvas"); const ctx = canvas.getContext("2d");
// [本家に合わせる] 1秒にゲームを進める回数。本家(tkinter)の実測値に合わせる(fps_probe.py で測る)
const GAME_FPS = 34;   // 本家の実測: 通常フロア 33.7回/秒(Python 3.8・作者のPC、2026-12-17)
const GAME_STEP_MS = 1000 / GAME_FPS;
let _lastTime = null, _accumulator = 0;

// ---- メインループ: 計算(gameStep)は1秒に GAME_FPS 回、描画(renderFrame)は画面のリフレッシュごと ----
// どの環境でも同じ速さで進むよう、遅れた分は計算だけ追いつかせる(1回の描画につき最大 MAX_CATCHUP_STEPS 回)。
// それでも追いつけないほど遅い環境では、ゲームがゆっくりになる(一気に進んで理不尽に死なないように)。
const MAX_CATCHUP_STEPS = 4;
const JUMP_SOUND_MIN_VY = 10;   // [本家95] これより速く上へ動き出したらジャンプの音
// 演出で使うシーンの区分(本家 PLAYABLE_SCENES / FX_COMBO_BG_SCENES)
const FX_PLAYABLE_SCENES = ["game", "tutorial", "boss_10f", "boss_20f", "boss_30f", "boss_40f", "boss_50f", "boss_60f", "boss_70f", "boss_80f", "boss_90f"];
const FX_COMBO_BG_SCENES = ["game", "tutorial", "boss_50f"];
const drawInfo = { hideFallingBlock: false, isBeamStep: false };
function mainProc(timestamp) {
  requestAnimationFrame(mainProc);
  if (_lastTime === null) _lastTime = timestamp;
  _accumulator += timestamp - _lastTime; _lastTime = timestamp;
  let steps = 0;
  while (_accumulator >= GAME_STEP_MS && steps < MAX_CATCHUP_STEPS) { gameStep(); _accumulator -= GAME_STEP_MS; steps++; }
  if (_accumulator >= GAME_STEP_MS) _accumulator = 0;   // 追いつけない分は捨てる
  renderFrame(Math.min(1, _accumulator / GAME_STEP_MS));
  if (window.MOBILE) MOBILE.afterRender();   // [Web版] スマホモード(横画面)
}

// ---- 補間(見た目だけ): 計算と計算の間のコマは、前回と今回の位置の間に描く ----
const INTERP_MAX_JUMP = GRID_SIZE * 2;   // これより大きく動いたらワープとみなして補間しない
const _prevPos = { player: null, b100: [] };
function savePrevPositions() {
  _prevPos.player = player ? { x: player.x, y: player.y } : null;
  _prevPos.b100 = (battle100f.active && battle100f.player) ? [battle100f.player.avatar, battle100f.cpu.avatar].map(a => ({ a, x: a.x, y: a.y })) : [];
}
function withInterpolated(alpha, fn) {
  const saved = [];
  const lerp = (obj, px, py) => {
    if (!obj || px === undefined) return;
    const dx = obj.x - px, dy = obj.y - py;
    if (Math.abs(dx) > INTERP_MAX_JUMP || Math.abs(dy) > INTERP_MAX_JUMP) return;
    saved.push([obj, obj.x, obj.y]);
    obj.x = px + dx * alpha; obj.y = py + dy * alpha;
  };
  if (_prevPos.player && player) lerp(player, _prevPos.player.x, _prevPos.player.y);
  for (const p of _prevPos.b100) lerp(p.a, p.x, p.y);
  try { fn(); } finally { for (const [o, x, y] of saved) { o.x = x; o.y = y; } }
}

// [演出] ゲームオーバーの演出用: 画面に描かれていた盤面(置いたブロック・落下ブロック)とプレイヤー
let _gameOnCanvas = false, _lastBlockCount = 0;
// ---- [本家79] 画面に描かれている盤面を写し取る(ボスのステージを崩す・突入前の盤面を見せる) ----
// [本家107] 70F: ラインより上にいる間、何ステップごとにボスへブロックを飛ばすか・何個に1回当たった音を鳴らすか
const BOSS70_FLY_EVERY = 15, BOSS70_FLY_SOUND_EVERY = 4, BOSS70_FLY_COLORS = ["#66ff99", "#00eeff", "#ffcc00", "#ff66cc"];
const boss70Fly = { above: 0 };
const BOSS_SCENE_FLOORS = { boss_10f: 10, boss_20f: 20, boss_30f: 30, boss_40f: 40, boss_50f: 50, boss_60f: 60, boss_70f: 70, boss_80f: 80, boss_90f: 90 };
function cellPiece(x, y, fill, outline) {
  const x0 = GAME_LEFT + x * GRID_SIZE, y0 = GAME_TOP + y * GRID_SIZE;
  return { pts: [[x0, y0], [x0 + GRID_SIZE, y0], [x0 + GRID_SIZE, y0 + GRID_SIZE], [x0, y0 + GRID_SIZE]], fill, outline: outline || "" };
}
function captureStage() {
  const pieces = [];
  if (scene === "boss_70f") {   // 70F: 物理エンジンの剛体の形
    const r = bossSys.getBoss70RenderData();
    if (r) for (const poly of [...(r.seesawPolygons || []), ...(r.placedPolygons || [])]) {
      const pts = []; for (let i = 0; i < poly.points.length; i += 2) pts.push([poly.points[i], poly.points[i + 1]]);
      pieces.push({ pts, fill: poly.fill, outline: poly.outline });
    }
  } else {
    for (let y = 0; y < MAP_HEIGHT; y++) for (let x = 0; x < MAP_WIDTH; x++) {
      const fill = cellDisplayFill(state, x, y);
      if (fill) pieces.push(cellPiece(x, y, fill, "#444444"));
    }
    if (scene === "boss_80f") for (const [x0, y0, x1, y1] of bossSys.getBoss80Platforms()) pieces.push({ pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill: "#2eaa8a", outline: "#7affdc" });
  }
  if (!drawInfo.hideFallingBlock && !["boss_20f", "boss_40f", "boss_70f", "boss_80f"].includes(scene)) {
    for (const [gx, gy] of fb.getCells()) if (gx >= 0 && gx < MAP_WIDTH && gy >= 0 && gy < MAP_HEIGHT) pieces.push(cellPiece(gx, gy, fb.color, fb.outline));
  }
  return FX.limitPieces(pieces);
}
// ボス突入の直前の盤面(突入で置き換わった盤面は bossSys に保存されている)
function captureSavedStage() {
  const bm = bossSys.savedBlockMap;
  if (!bm) return [];
  const pieces = [];
  const tmp = { blockMap: bm, attrMap: bossSys.savedAttrMap || state.attrMap };
  for (let y = 0; y < MAP_HEIGHT; y++) for (let x = 0; x < MAP_WIDTH; x++) {
    const fill = cellDisplayFill(tmp, x, y);
    if (fill) pieces.push(cellPiece(x, y, fill, "#444444"));
  }
  return FX.limitPieces(pieces);
}

function startGameOverFx() {
  const cells = [];
  for (let y = 0; y < MAP_HEIGHT; y++) for (let x = 0; x < MAP_WIDTH; x++) {
    const fill = cellDisplayFill(state, x, y);
    if (fill) cells.push({ x0: GAME_LEFT + x * GRID_SIZE, y0: GAME_TOP + y * GRID_SIZE, x1: GAME_LEFT + (x + 1) * GRID_SIZE, y1: GAME_TOP + (y + 1) * GRID_SIZE, fill });
  }
  if (!drawInfo.hideFallingBlock) for (const [gx, gy] of fb.getCells()) {
    if (gx < 0 || gx >= MAP_WIDTH || gy < 0 || gy >= MAP_HEIGHT) continue;
    const vis = getBlockVisual(fb.attribute);
    cells.push({ x0: GAME_LEFT + gx * GRID_SIZE, y0: GAME_TOP + gy * GRID_SIZE, x1: GAME_LEFT + (gx + 1) * GRID_SIZE, y1: GAME_TOP + (gy + 1) * GRID_SIZE, fill: vis ? vis.fill : fb.color });
  }
  FX.startGameOver(cells, GAME_TOP, GAME_BOTTOM, [player.x, player.y, P_HALF_W, player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H], [SCREEN_WIDTH, SCREEN_HEIGHT]);
}

function renderFrame(alpha) {
  if (!(scene === "tutorial" && window.TOUCH_LAYOUT)) setTouchTutorial(null, null, null);   // [Web版] スマホのチュートリアルの箱は、チュートリアル中だけ
  ctx.fillStyle = "#111122"; ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  FX.beginRender(ctx, alpha);   // [演出] 画面の揺れ(ずらして描く)・補間の進み具合
  try { renderScene(alpha); } finally { FX.endRender(ctx); }
}

// [本家104][本家107] 画面の写し(ボス突入の暗転中・ポーズ中に、その瞬間の画面をそのまま見せる)
const _screenShots = {};
function captureScreen(name) {
  let c = _screenShots[name];
  if (!c) { c = _screenShots[name] = document.createElement("canvas"); c.width = SCREEN_WIDTH; c.height = SCREEN_HEIGHT; }
  const g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height); g.drawImage(canvas, 0, 0);
  c.valid = true;
}
function drawScreenShot(g, name) {
  const c = _screenShots[name];
  if (!c || !c.valid) return false;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();   // 揺れのずらしは掛けない(写した時の見た目のまま)
  return true;
}

function renderScene(alpha) {
  if (FX.introHoldPrevious() && (FX_PLAYABLE_SCENES.includes(scene) || scene === "boss_100f") && drawScreenShot(ctx, "intro")) {
    FX.drawSequenceOverlay(SCREEN_WIDTH, SCREEN_HEIGHT);   // [本家104] 闇が閉じるところだけ描く
    return;
  }
  if (scene === "title") drawTitle(ctx);
  else if (scene === "quit") drawQuit(ctx);
  else if (scene === "boss_100f") withInterpolated(alpha, () => FX100.draw(ctx, SCREEN_WIDTH, SCREEN_HEIGHT));   // [Web版] スマホの縦画面でも遊べるようにした(操作パネルは touch_controls.js)
  else if (scene === "boss100f_end") drawBoss100FEnd(ctx);
  else if (scene === "ending_100f") { if (ending100) ending100.draw(); }
  else if (scene === "ending_credits") { if (credits100) credits100.draw(ctx); }
  else if (sceneover(scene)) {
    if (FX.gameOverActive()) {   // [演出] 盤面が灰色になって崩れる → GAME OVER
      if (!FX.gameOverFullBg()) { FX.suppressBoard = true; try { drawGame(ctx, state, fb, player, beam, true, false); } finally { FX.suppressBoard = false; } }
      FX.drawGameOver();
    } else drawGameover(ctx, state.score, state.floor);
  }
  else if (scene === "pause") {   // [本家107] ポーズ中は、ポーズした瞬間の画面をそのまま止めて見せる(盤面は描き直さない)
    if (!drawScreenShot(ctx, "pause")) { if (prevScene === "boss_100f") battle100f.draw(ctx); else drawGame(ctx, state, fb, player, beam); }
    drawPause(ctx);
  }
  else {
    // [本家81] 化学反応の再生中は、写し取った途中の盤面を描く(描く間だけ差し替え、すぐ戻す)
    const shown = FX.reactionDisplay();
    const saved = shown ? [state.blockMap, bossSys.attrMap] : null;
    if (shown) { state.blockMap = shown[0]; bossSys.attrMap = shown[1]; }
    try { withInterpolated(alpha, () => drawGame(ctx, state, fb, player, beam, drawInfo.hideFallingBlock || FX.hideBoard(), drawInfo.isBeamStep)); }
    finally { if (saved) { state.blockMap = saved[0]; bossSys.attrMap = saved[1]; } }
    if (scene === "tutorial") tutDrawOverlay(ctx, tutState, SCREEN_WIDTH, SCREEN_HEIGHT, GAME_LEFT, GAME_TOP, GAME_RIGHT, GAME_BOTTOM);
  }
}

function gameStep() {
  savePrevPositions();   // 補間用: このステップの前の位置
  gameStepInner();
  if (scene === "gameover" && lastLiveScene === "tutorial") tutRestartAfterDeath();   // [Web版] ゲームオーバーの画面を1コマも出さない
  // [本家101][本家105] 自機の絵の向き・走りのコマ(60Fで水流が上向きの間は上下反転)。[本家102] ボスの待機モーション
  if (FX_PLAYABLE_SCENES.includes(scene)) {
    PSPRITE.step(player, scene === "boss_60f" && bossSys.isBoss60UpwardActive() && !bossSys.isBoss60Transition());
    if (scene.startsWith("boss_")) BPORTRAIT.step();
    else BPORTRAIT.preload(Math.ceil(state.floor / 10) * 10);   // [本家104][本家107] 次のボスの絵を先に読んでおく
  }
  // [演出] 画面の揺れ(プレイ中のシーン以外では揺らさない)と、このステップに貯まった音の合図
  FX.computeView(FX_PLAYABLE_SCENES.includes(scene) || scene === "boss_100f" || scene === "ending_100f");
  playCues(FX.popCues());
  // [本家95] 駒を置いた(ハードドロップと同時なら sound 側で鳴らさない)
  if (state && state.nextSerial !== _lastLockSerial) { if (state.nextSerial > _lastLockSerial) SOUND.play("lock"); _lastLockSerial = state.nextSerial; }
  SOUND.updateBgm(scene, GAME_STEP_MS);   // シーンに合った BGM にする
  trackRunStats();   // [本家99]
  // アンケート用: 一番上まで行った階(タイトルの「100F BOSS に挑戦」は数えない)
  if ((FX_PLAYABLE_SCENES.includes(scene) && scene !== "tutorial") || (scene === "boss_100f" && b100FromGame)) surveyMaxFloor = Math.max(surveyMaxFloor, state.floor);
  if (scene === "ending_100f" && !endingDebug) surveyCleared = true;
}

// [本家99] ステップごとに1回。エンドロールに出す数のうち、見ているだけで数えられるもの
let _statsPrevScene = null;
function trackRunStats() {
  if (FX_PLAYABLE_SCENES.includes(scene) && scene !== "tutorial") runStats.maxCombo = Math.max(runStats.maxCombo, state.comboCount);
  // ボス戦に入った(ポーズから戻ったときは数え直さない)。ロードでやり直したときは、そこから測り直す
  if (BOSS_SCENE_FLOORS[scene] && _statsPrevScene !== scene && _statsPrevScene !== "pause") runStats.bossEnter = runStats.time;
  _statsPrevScene = scene;
}
let _lastLockSerial = 0;

// [本家95] このステップに貯まった音の合図を鳴らす
function playCues(cues) { SOUND.playAll(cues); }

// [Web版] チュートリアルで力尽きた(または積み上がった)ら、ゲームオーバーにせず、体力を戻して今のステップからやり直す
let lastLiveScene = null;
function tutRestartAfterDeath() {
  const idx = tutState.stepIdx, bi = tutState.blockIndex;
  resetGame();
  tutState.stepIdx = idx; tutState.blockIndex = bi;
  tutSetupStep(tutState, state, player, fb, beam);
  _gameOnCanvas = false; deathPending = false;
  scene = "tutorial"; lastLiveScene = "tutorial";
}

function gameStepInner() {
  globalFrameCount++; // 【50F追加】渦巻きの回転用インクリメントカウンタ
  if (scene === "tutorial" || scene === "game" || scene.startsWith("boss_")) lastLiveScene = scene;
  if (scene === "gameover" && lastLiveScene === "tutorial") tutRestartAfterDeath();
  // [本家92] プレイ時間(チュートリアル・ポーズ・エンディングは数えない)。1ステップ = 1/GAME_FPS 秒
  if (scene === "boss_100f" || (FX_PLAYABLE_SCENES.includes(scene) && scene !== "tutorial")) runStats.time += GAME_STEP_MS / 1000;

  // 100F戦から離れたら、CPU思考のWorkerを止める
  if (battle100f.active && !(scene === "boss_100f" || (scene === "pause" && prevScene === "boss_100f"))) battle100f.stop();

  if (scene === "title") { if (endlessToast > 0) endlessToast -= 1; }   // [本家92] COMING SOON の表示時間
  else if (scene === "quit") { }
  else if (scene === "boss_100f") updateBoss100F();
  else if (scene === "boss100f_end") { }
  else if (scene === "ending_100f") updateEnding100();   // [本家92] 100Fクリア後のエンディング
  else if (scene === "ending_credits") updateCredits100();   // [本家99] エンドロール
  else if (scene === "game" && state.floor >= 100) enterBoss100FFromGame();   // 100Fに到達したらボス戦(CPU対戦)へ
  else if (sceneover(scene)) {
    // [演出] ゲームオーバーになった直後: 最後の盤面を写し取り、演出を始める
    if (_gameOnCanvas) { _gameOnCanvas = false; startGameOverFx(); }
    FX.stepGameOver();
  }
  else if (scene === "pause") { }
  else {
    const isTut = (scene === "tutorial"); let tutorialPaused = false, blockFrozen = false, isBeamStep = false;
    if (!isTut) { checkpoint.floor = state.floor; checkpoint.score = state.score; FX.onCheckpoint(checkpoint.floor); /* [演出] 階が上がったときだけ「SAVED」 */ }
    _gameOnCanvas = true;   // [演出] ゲームオーバーの演出で、最後の盤面を使えるか   // このフレーム開始時点の到達地点を保存
    if (isTut) {
      if (tutState._needsSetup) tutSetupStep(tutState, state, player, fb, beam);
      let sd = tutState.currentStepData();
      if (sd) { if (sd.condition_type !== "beam_evade") beam.timer = 0; else { isBeamStep = true; if (beam.phase === "firing" && beam.showTimer === 1) tutState.flags.beam_fired = true; } }
      tutorialPaused = tutState.isWaitingForAck(); blockFrozen = tutState.isBlockFrozen();
    }

    // [演出] ヒットストップ中・止める演出中は、ゲームの更新をすべて止める(描画だけ続ける)
    const hitstop = FX.isFrozen() || FX.slowmoSkip();
    const sceneBeforeLogic = scene;   // [本家79] ボス突入の検出用
    if (deathPending && !FX.slowmoActive() && !FX.isFrozen()) { deathPending = false; scene = "gameover"; }   // [本家98] スローモーションが終わった
    if (!tutorialPaused && !hitstop) {
      if (state.comboTimer > 0 && --state.comboTimer <= 0) { if (state.pendingComboBlocks > 0) { state.comboBlocks += state.pendingComboBlocks; state.pendingComboBlocks = 0; } state.comboTimer = 0; state.comboCount = 0; }
      // 【50Fボス専用】50Fボス戦専用コンボプールのタイマー減衰
      if (state.boss50ComboTimer > 0 && --state.boss50ComboTimer <= 0) { if (state.boss50PendingComboBlocks > 0) { state.boss50ComboBlocks += state.boss50PendingComboBlocks; state.boss50PendingComboBlocks = 0; } state.boss50ComboTimer = 0; state.boss50ComboCount = 0; }
      
      // ボス空間移行判定 (10F / 20F / 30F / 40F / 50F)
      // 【修正箇所】「and」によるSyntaxErrorを回避し、「&&」に完全置換
      if (state.floor === 10 && !bossSys.isBossActive && scene === "game" && !bossSys.cursedBeamActive) { flushLineClearQueue(state); bossSys.generateBossStage(state, 10); scene = "boss_10f"; teleportPlayerBossStart(player, state); /* [本家85] 盤面の中央から */ player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0; }
      else if (state.floor === 20 && !bossSys.isBossActive && scene === "game" && !bossSys.targetReached) { flushLineClearQueue(state); bossSys.generateBossStage(state, 20); scene = "boss_20f"; teleportPlayerBoss20(player); player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0; }
      else if (state.floor === 30 && !bossSys.isBossActive && scene === "game" && !bossSys.boss30Cleared) { flushLineClearQueue(state); bossSys.generateBossStage(state, 30); scene = "boss_30f"; teleportPlayerBossStart(player, state); /* [本家85] 盤面の中央から */ player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0; }
      else if (state.floor === 40 && !bossSys.isBossActive && scene === "game" && !bossSys.boss40Cleared) { flushLineClearQueue(state); bossSys.generateBossStage(state, 40); scene = "boss_40f"; teleportPlayerBoss20(player); player.invincible = INVINCIBLE_FRAMES; }
      else if (state.floor === 50 && !bossSys.isBossActive && scene === "game" && !bossSys.boss50Cleared) {
        // 【50Fボス専用追加分】50Fボスシーンへの遷移処理割り込み
        flushLineClearQueue(state);
        bossSys.generateBossStage(state, 50);
        scene = "boss_50f";
        let fid = bossSys.getForcedSpawnShapeId();
        if (fid) fb.spawnBlockForced(fid);
        teleportPlayerBossStart(player, state); /* [本家85] 盤面の中央から */ player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0;
      }
      else if (state.floor === 60 && !bossSys.isBossActive && scene === "game" && !bossSys.boss60Cleared) {
        flushLineClearQueue(state);
        bossSys.generateBossStage(state, 60);
        scene = "boss_60f";
        teleportPlayerBossStart(player, state); /* [本家85] 盤面の中央から */ player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0;
      }
      else if (state.floor === 70 && !bossSys.isBossActive && scene === "game" && !bossSys.boss70.cleared) {
        flushLineClearQueue(state);
        bossSys.generateBossStage(state, 70);
        scene = "boss_70f";
        teleportPlayerBossStart(player, state); /* [本家85] 盤面の中央から */ player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0;
      }
      else if (state.floor === 90 && !bossSys.isBossActive && scene === "game" && !bossSys.boss90.cleared) {
        flushLineClearQueue(state);
        bossSys.saveCurrentAttrMap(state.attrMap);
        bossSys.generateBossStage(state, 90);
        scene = "boss_90f";
        teleportPlayerBossStart(player, state); /* [本家85] 盤面の中央から */ player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0;
      }
      else if (state.floor === 80 && !bossSys.isBossActive && scene === "game" && !bossSys.boss80.cleared) {
        flushLineClearQueue(state);
        bossSys.generateBossStage(state, 80);
        scene = "boss_80f";
        player.hp = BOSS80_MAX_HP;
        teleportPlayerBoss80(player); player.invincible = INVINCIBLE_FRAMES; beam.phase = "wait"; beam.timer = 0;
      }

      // ボス固有更新処理
      if (scene === "boss_90f") {
        // 90F: ミッション達成判定。規定回数クリアで撃破(化学反応・属性付着は下の毎フレーム処理が担当)
        const countBefore = bossSys.boss90.clearedCount;
        bossSys.updateBoss90Goal(state, player, player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H);
        if (bossSys.boss90.cleared) requestBossVictory(91, 90);
        else if (bossSys.boss90.clearedCount > countBefore) FX.onBossHit(FX.burstOrigins(player.x, player.y, "#ff88ff"), bossPortraitRect());   // [演出] ミッションを1つこなした
      }
      if (scene === "boss_20f") { bossSys.bossTimer--; if (bossSys.bossTimer <= 0) scene = "gameover"; }
      else if (scene === "boss_30f") {
        let pGx = Math.floor((player.x - GAME_LEFT) / GRID_SIZE);
        const beamBefore = bossSys.bigBeamPhase;
        let res = bossSys.update_boss30_logic(state, pGx, player.invincible);
        // [本家105] 盤面全体の大ビーム: 予告の音、発射の光(壁の列を除く全部)と音
        if (beamBefore === "none" && bossSys.bigBeamPhase === "warning") FX.cue("beam_warn");
        else if (beamBefore === "warning" && bossSys.bigBeamPhase === "firing") {
          FX.onLaserFire(Array.from({ length: MAP_WIDTH - 2 }, (_, i) => i + 1), [], GRID_SIZE, GAME_LEFT, GAME_TOP, GAME_RIGHT, GAME_BOTTOM);
          FX.cue("beam");
        }
        if (res === "damage") { applyPlayerDamage(player); flushLineClearQueue(state, false); }
        else if (res === "beam_clear") { flushLineClearQueue(state, false); }
        else if (res === "victory") requestBossVictory(31, 30);
        else if (res === "advance") { flushLineClearQueue(state, false); FX.onBossHit(FX.burstOrigins((GAME_LEFT + GAME_RIGHT) / 2, (GAME_TOP + GAME_BOTTOM) / 2, "#ffcc33"), bossPortraitRect()); /* [演出] パズルを解いた */ }
      } else if (scene === "boss_40f") {
        const phaseBefore = bossSys.boss40LaserPhase;
        let res = bossSys.update_boss40_logic(player);
        if (phaseBefore !== "warning" && bossSys.boss40LaserPhase === "warning" && (bossSys.boss40ActiveCols.length || bossSys.boss40ActiveRows.length)) FX.cue("laser_warn");   // [本家96]
        if (phaseBefore !== "firing" && bossSys.boss40LaserPhase === "firing") FX.onLaserFire(bossSys.boss40ActiveCols, bossSys.boss40ActiveRows, GRID_SIZE, GAME_LEFT, GAME_TOP, GAME_RIGHT, GAME_BOTTOM);   // [演出]
        if (res === "clear") requestBossVictory(41, 40, "beam");
        else if (bossSys.boss40LaserPhase === "firing" && player.invincible === 0) {
          let pGx = Math.floor((player.x - GAME_LEFT) / GRID_SIZE), pGy = Math.floor((player.y - GAME_TOP) / GRID_SIZE);
          if (bossSys.boss40ActiveCols.includes(pGx) || bossSys.boss40ActiveRows.includes(pGy)) applyPlayerDamage(player);
        }
      } else if (scene === "boss_50f") {
        // 【50Fボス専用追加分】毎フレームのターゲット全消去走査・破砕チェック
        let res = bossSys.update_boss50_logic(state);
        if (res === "phase_advance") {
          let fid = bossSys.getForcedSpawnShapeId();
          if (fid) fb.spawnBlockForced(fid);
          flushLineClearQueue(state, false);
          FX.onBossHit(FX.burstOrigins((GAME_LEFT + GAME_RIGHT) / 2, (GAME_TOP + GAME_BOTTOM) / 2, "#66ddff"), bossPortraitRect());   // [演出] フェーズを越えた
        } else if (res === "victory") requestBossVictory(51, 50);
      } else if (scene === "boss_60f") {
        let res = bossSys.updateBoss60Frame(state, player, fb, beam);
        if (res === "victory") requestBossVictory(61, 60);
        else if (res === "update_beam") {
          updateBeam(beam, player, 360);
        }
      } else if (scene === "boss_70f") {
        const timerBefore = bossSys.boss70.winTimer;
        let res = bossSys.updateBoss70Logic(state, player);
        // [本家107] 緑のラインより上にいる間は、自機からボスへ小さなブロックを飛ばす(演出だけ)
        if (res === "running" && bossSys.boss70.winTimer < timerBefore) {
          const n = ++boss70Fly.above;
          if (n % BOSS70_FLY_EVERY === 1) {
            const hh = player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H;
            FX.onBossHit([[player.x, player.y - hh, FX.pick(BOSS70_FLY_COLORS)]], bossPortraitRect(), null,
              Math.floor(n / BOSS70_FLY_EVERY) % BOSS70_FLY_SOUND_EVERY === 0 ? "boss_damage" : null);
          }
        }
        if (res === "damage") { applyPlayerDamage(player); flushLineClearQueue(state, false); }
        else if (res === "victory") requestBossVictory(71, 70);
        else if (res === "phase_advance") { flushLineClearQueue(state, false); }
      }

      // 階層背景演出
      if (state.floor > state.notifiedFloor && state.comboTimer <= 0 && state.lineClearQueue.length === 0 && !scene.startsWith("boss_")) {
        state.notifiedFloor = state.floor; let colors = ["hsla(0,40%,25%,0.4)","hsla(120,40%,25%,0.4)","hsla(210,40%,25%,0.4)"];
        state.bgAnim = { active: true, y: GAME_TOP - 150, text: `${state.floor}${getOrdinal(state.floor)} FLOOR`, color: colors[Math.floor(Math.random()*colors.length)] };
      }
      if (state.bgAnim && state.bgAnim.active) { state.bgAnim.y += 4; if (state.bgAnim.y > GAME_BOTTOM + 200) state.bgAnim.active = false; }

      processLineClearQueue(state); updateBlockMove(state, fb, bms);
      // [Web版] 60F: 水流が切り替わり終わったら、落ちてくるブロックを新しい向きの出口(積まれていない側)から出し直す
      if (scene === "boss_60f" && bossSys.boss60RespawnFb && !bossSys.isBoss60Transition()) {
        bossSys.boss60RespawnFb = false;
        const maxDx = Math.max(...fb.shape.map(([dx]) => dx));
        fb.x = Math.floor((MAP_WIDTH - maxDx) / 2); fb.y = bossSys.getBoss60SpawnY(fb.shape, 0); fb.timer = 0;
      }
      if (!blockFrozen && !(scene === "boss_60f" && bossSys.isBoss60Transition()) && !spawnHoldUntilLanded) updateFallingBlock(state, fb, isTut, isTut ? tutState : null);
      if (!blockFrozen && !spawnHoldUntilLanded && !FX.hideBoard()) pushPlayerByFallingBlock(state, fb, player);   // [Web版] 落ちてくるブロックは自機を押す
      const wasGrounded = player.isGrounded, vyBefore = player.vy;   // [演出] 着地の検出用(読むだけ)
      updatePlayer(state, fb, player);
      if (!blockFrozen && !spawnHoldUntilLanded && !FX.hideBoard() && scene !== "gameover") pushPlayerByFallingBlock(state, fb, player);   // [Web版] ジャンプでブロックに入り込んだときも押し戻す
      if (wasGrounded && !player.isGrounded && Math.abs(player.vy) >= JUMP_SOUND_MIN_VY) {
        SOUND.play("jump");   // [本家95] 足場から落ちただけのときは鳴らさない
        if (!isTut) runStats.jumps += 1;   // [本家99] ジャンプ回数(記録だけ)
      }
      if (!wasGrounded && player.isGrounded && !player.onWind) {
        const upLand = vyBefore < 0, lh = player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H;   // 60Fの天井への着地
        FX.onPlayerLand(player.x, player.y + (upLand ? -lh : lh), P_HALF_W, Math.abs(vyBefore), upLand);
      }
      updateSpawnHold(state, fb, player);   // [本家84] 着地したら落下ブロックを出す
      const attrActive = isAttrActive(state);
      if (attrActive) { updateSandSink(state, player, player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H); updateSandGravity(state); }
      applyGravityPushOnly(state, fb); applyGravityToBlocks(state);
      // その回の重力・落下が確定した後に、反応判定→接触判定の順で行う
      if (attrActive) { updateBoss90BlockReactions(state, fb); updateBoss90AttributeContact(state, player); }
      checkCrush(state, fb, player);
      // [本家] 落下ブロックの無い階・60F(専用のビームは上で撃つ)・70F・90Fでは、通常のビームは撃たない
      if (!["boss_20f", "boss_40f", "boss_60f", "boss_70f", "boss_80f", "boss_90f"].includes(scene)) updateBeam(beam, player, isBeamStep ? 1800 : null);
    }
    if (isTut) tutCheckStepCondition(tutState, state, player, fb, beam);
    // [本家79] ボス突入: 元の盤面を写し取ってから、暗転とカットインを始める
    if (sceneBeforeLogic === "game" && scene !== "game" && BOSS_SCENE_FLOORS[scene]) {
      const f = BOSS_SCENE_FLOORS[scene];
      captureScreen("intro");   // [本家104] 闇が閉じるまで、今の画面をそのまま見せる
      FX.startBossIntro(BOSS_NAMES[f], captureSavedStage(), BOSS_GOALS[f] || null);
    }
    // [演出] 演出の時間を1ステップ進める(ポーズ中はここを通らないので止まる)
    if (state.blockCount !== _lastBlockCount) {   // [演出] レアブロックが出た瞬間(ハードドロップで出た場合もここで拾う)
      if (state.blockCount > _lastBlockCount && RARE_BLOCK_IDS.includes(fb.shapeId)) FX.onRareSpawn();
      _lastBlockCount = state.blockCount;
    }
    const is40f = scene === "boss_40f";
    FX.update({ comboCount: state.comboCount, comboEnabled: FX_COMBO_BG_SCENES.includes(scene), comboTimer: state.comboTimer, hp: player.hp,
      chargeRemaining: is40f ? bossSys.bossTimer : null, chargeTotal: is40f ? 3600 : null });
    // [本家83] 60Fの泡・90Fの属性の粒(ゲームが止まっている間は増やさない)
    if (!hitstop && !tutorialPaused) {
      const fxHalfH = player.isCrouching ? CROUCH_P_HALF_H : P_HALF_H;
      if (scene === "boss_60f") FX.updateWater(player.x, player.y, fxHalfH, !bossSys.isBoss60Upward(), bossSys.isBoss60Transition());
      if (scene === "boss_90f") FX.updateAura(player.x, player.y, P_HALF_W, fxHalfH, player.attrState.activeIds());
    }
    // [本家79] 撃破演出が「撃破処理をして」と言ったステップ: ボスのステージを写し取ってから撃破処理 → 崩れて組み直す
    if (FX.pollVictoryTransition() && pendingVictory) {
      const stagePieces = captureStage();
      const v = pendingVictory; pendingVictory = null;
      FX.prepareHeal(player.hp, MAX_HP, hpHeartPositions(MAX_HP));   // [本家91] 撃破処理でHPが戻る前のHPを覚えておく
      bossVictoryTransition(v.nextFloor, v.bossFloor);
      const rebuild = [];
      for (let y = 0; y < MAP_HEIGHT; y++) for (let x = 0; x < MAP_WIDTH; x++) { const c = cellDisplayFill(state, x, y); if (c) rebuild.push([x, y, c]); }
      FX.beginReturn(stagePieces, [player.x, player.y], rebuild, GRID_SIZE, GAME_LEFT, GAME_TOP, GAME_BOTTOM);
    }
    // [本家79] 戻る演出が終わったら、ハートが満ちる演出とフロア表示(色は演出専用の乱数で選ぶ)
    if (FX.pollReturnFinished()) {
      FX.beginHeal();
      state.bgAnim = { active: true, y: GAME_TOP - 150, text: `${state.floor}${getOrdinal(state.floor)} FLOOR`, color: FX.pick(["hsla(0,40%,25%,0.4)", "hsla(120,40%,25%,0.4)", "hsla(210,40%,25%,0.4)"]) };
    }
    // 描くときに使う情報を残す(描くのは renderFrame)
    drawInfo.hideFallingBlock = blockFrozen || (scene === "boss_60f" && bossSys.isBoss60Transition()) || spawnHoldUntilLanded || FX.hideBoard();
    drawInfo.isBeamStep = isBeamStep;
    if (isTut) { const show = !tutState.started || tutState.isCleared; tutPromptBlinkFrame = show ? tutPromptBlinkFrame + 1 : 0; }   // [本家100] 点滅はステップで数える
  }
}

function sceneover(s) { return s === "gameover"; }

function getKey(code) {
  const map = { "KeyW":"w","KeyA":"a","KeyS":"s","KeyD":"d","KeyE":"e","ArrowLeft":"left","ArrowRight":"right","ArrowDown":"down","ArrowUp":"up","Space":"space","Escape":"escape","KeyF":"f" };
  return map[code] || code.toLowerCase().replace("key","");
}

// ---- 隠しコマンド: タイトル画面で階数(例: 80)を入力して Enter → その階から開始(ボス階ならボス戦へ直行) ----
let titleCmd = "";
function startFromFloor(n) {
  if (n === 100) { startBoss100F(MAX_HP, false); return; }   // [Web版] ショートカットの100FはNORMAL
  resetGame();
  runStats.rankOk = false;   // [Web版] ショートカットで始めたプレイはランキングに登録できない
  // 開始階より下のボスは撃破済み扱い(でないと階層上限でボス階へ引き戻される)
  markBossesClearedBelow(n);
  state.floor = n; state.notifiedFloor = n; state.floorLines = 0;
  if (n >= ATTR_FIRST_NORMAL_FLOOR) { state.nextBlockAttribute = fb._pickAttribute(state); fb.attribute = fb._pickAttribute(state); }
  scene = "game";
}
// [本家106] 動作確認用の裏コマンド:「101」+ Enter = 100Fに入ってすぐ勝ったことにしてエンディング /「102」+ Enter = エンドロールだけ
//   [本家107] 裏コマンドのエンディングでは、エンドレスモードを解禁しない(アンケートの「100Fクリア」にも数えない)
const ENDING_SHORTCUT = 101, CREDITS_SHORTCUT = 102, ENDING_SHORTCUT_WAIT = 20;
var debugEndingArmed = false, debugEndingWait = null, endingDebug = false;   // var: resetGame() より前に使えるように
function startEndingShortcut() {
  resetGame(); markBossesClearedBelow(100);
  state.floor = 100; state.notifiedFloor = 100; state.floorLines = 0;
  scene = "game";
  debugEndingArmed = true;   // 100Fに入った時(enterBoss100FFromGame)に、カットインを飛ばして待ち始める
}
function startCreditsShortcut() {
  resetGame(); FX.reset();
  endingRecord = null; endingDebug = true;
  if (!creditsSeconds) creditsSeconds = CREDITS.CREDITS_SECONDS;
  startCredits100();
}
function handleTitleCommandKey(e) {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (m) { if (titleCmd.length < 3) titleCmd += m[1]; return; }
  if (e.code === "Backspace") { titleCmd = titleCmd.slice(0, -1); return; }
  if (e.code === "Enter" || e.code === "NumpadEnter") {
    const n = parseInt(titleCmd, 10); titleCmd = "";
    if (n >= 1 && n <= 100) startFromFloor(n);
    else if (n === ENDING_SHORTCUT) startEndingShortcut();     // [本家106] エンディングだけを見る
    else if (n === CREDITS_SHORTCUT) startCreditsShortcut();   // [本家106] エンドロールだけを見る
    return;
  }
  if (e.code === "Escape") titleCmd = "";
}

document.addEventListener("keydown", e => {
  if (scene === "title") handleTitleCommandKey(e);
  const sym = getKey(e.code); if (["space","down","up","left","right"].includes(sym)) e.preventDefault();
  handleKeyDown(sym, e.repeat);
});

// キーを押したときの処理。[Web版] スマホの操作パネル(touch_controls.js)も、ここを通す(キーボードと全く同じ動きにするため)
function handleKeyDown(sym, repeat = false) {
  if (scene === "gameover" && FX.gameOverActive() && FX.SEQ_SKIP_KEYS.includes(sym)) { FX.skipGameOver(); return; }   // [演出] Enterで飛ばす
  if (scene === "title" || scene === "gameover" || scene === "quit" || scene === "boss100f_end") return;
  // [本家92][本家99] エンディング(Enterで飛ばす・場面6の移動・最後の任意のキー)とエンドロール(押している間は早送り)。ポーズは開かない
  if (scene === "ending_100f") { if (ending100 && !repeat) ending100.onKey(sym, true); return; }
  if (scene === "ending_credits") { if (credits100 && !repeat) credits100.onKey(sym, true); return; }
  if (scene === "pause") { if (sym === "escape") { scene = prevScene; SOUND.play("pause_close"); /* [本家96] ピポッ */ } return; }
  if (sym === "escape") { captureScreen("pause"); prevScene = scene; scene = "pause"; SOUND.play("pause_open"); /* [本家96] ポピッ */ if (battle100f.active) battle100f.releaseAll(); return; }
  if (scene === "boss_100f") { if (FX.isFrozen() && FX.SEQ_SKIP_KEYS.includes(sym)) { FX.skip(); return; } const pcur = battle100f.player && battle100f.player.cur, before = (pcur && (sym === "q" || sym === "e")) ? JSON.stringify(pcur.shape) : null; battle100f.onKeyDown(sym, repeat); if (before !== null && battle100f.player.cur && JSON.stringify(battle100f.player.cur.shape) !== before) SOUND.play("rotate"); return; }
  // [演出] ヒットストップ中: 押しっぱなしの状態(移動・しゃがみ・高速落下)だけ記録し、
  // ハードドロップ・回転・ジャンプ・コンボブロック等の「押した瞬間」の操作は捨てる(本家と同じ)
  // [本家98] 最後の一撃のスローモーション中は操作しない(Enter でゲームオーバーへ飛ばす)
  if (FX_PLAYABLE_SCENES.includes(scene) && deathPending) { if (FX.SEQ_SKIP_KEYS.includes(sym)) FX.endSlowmo(); return; }
  if (FX_PLAYABLE_SCENES.includes(scene) && FX.isFrozen()) {
    if (FX.SEQ_SKIP_KEYS.includes(sym)) { FX.skip(); return; }
    if (scene === "tutorial") { const sd = tutState.currentStepData(); const allowed = sd ? (sd.allowed_keys || []) : []; if (!allowed.includes("all") && !allowed.includes(sym)) return; }
    if (sym in state.keyStates && !(sym === "up" || sym === "space" || sym === "w")) state.keyStates[sym] = true;
    if (sym === "a" || sym === "d") state.lastHkey = sym;
    const nfb = (scene === "boss_20f" || scene === "boss_40f" || scene === "boss_70f" || scene === "boss_80f");
    if (!nfb) {
      if (sym === "left") { if (!bms.leftHeld) { bms.leftHeld = true; bms.holdFrames = 0; bms.repeatAcc = 0; } bms.rightHeld = false; }
      if (sym === "right") { if (!bms.rightHeld) { bms.rightHeld = true; bms.holdFrames = 0; bms.repeatAcc = 0; } bms.leftHeld = false; }
    }
    return;
  }

  if (scene === "tutorial") {
    let sd = tutState.currentStepData(); if (!sd) return;
    if (!tutState.started) { if (sym === "f") { tutState.started = true; if (sd.condition_type === "wait_input") tutState.setCleared(); } return; }
    if (tutState.isCleared && sym === "f") { tutState.advance(); if (!tutState.currentStepData()) { resetGame(); scene = "game"; } else tutSetupStep(tutState, state, player, fb, beam); return; }
    if (sd.allowed_keys && !sd.allowed_keys.includes("all") && !sd.allowed_keys.includes(sym)) return;
    if (sym === "space") { state.spaceTriggered = true; tutState.flags.jumped = true; }
    if (sym === "q" || sym === "e") tutState.flags.rotated = true;
  }

  const noFallingBlock = (scene === "boss_20f" || scene === "boss_40f" || scene === "boss_70f" || scene === "boss_80f");

  if (scene === "boss_70f") bossSys.handleBoss70Input(sym);

  if (sym === "w") { useComboBlock(state, fb); return; }

  const isBoss60Upward = bossSys.isBoss60UpwardActive();

  if (sym === "down") {
    if (scene === "tutorial") tutState.flags.down_pressed = true;
  }

  // ハードドロップのトリガーキー：
  // 通常時（60Fボスの水流が下向きのときも含む）は↑キー、
  // 60Fボスの水流が上向きのときだけ↓キーがハードドロップになる
  const hardDropKeyPressed = isBoss60Upward ? (sym === "down") : (sym === "up");

  // [本家75] 出現位置がふさがって止まっている間はハードドロップで置かせない / [本家84] 着地待ちの間も
  if (hardDropKeyPressed && !noFallingBlock && !isBlockOut(state, fb) && !spawnHoldUntilLanded) {
    // ハードドロップ：ワンプッシュで即座に落下・固定
    const isUpward = isBoss60Upward;
    const cellsBefore = fb.getCells().map(c => [...c]);   // [演出] 落とす前の位置
    let hitPlayerDuringDrop = false;
    if (isUpward) {
      while (!checkCollision(state, fb, fb.x, fb.y - 1)) fb.y--;
    } else {
      while (!checkCollision(state, fb, fb.x, fb.y + 1)) {
        fb.y++;
        if (!hitPlayerDuringDrop && checkCrushHarddropSweep(state, fb, player)) hitPlayerDuringDrop = true;
      }
    }
    FX.onHardDrop(cellsBefore, fb.getCells(), fb.color, GRID_SIZE, GAME_LEFT, GAME_TOP, isUpward);   // [演出] 残像と砂ぼこり
    lockBlock(state, fb);

    // 【50Fボス専用追加分】ハードドロップ固定時の割り込み・強制ロードトリガー
    let forcedId = bossSys.getForcedSpawnShapeId();
    if (forcedId) {
      fb.spawnBlockForced(forcedId);
    } else {
      fb.spawnBlock(state, scene === "tutorial" ? tutState : null, false, scene === "tutorial");
    }

    checkLineClear(state, true);
    if (checkBlockOut(state, fb)) return;   // [本家75] 積み上がりによるゲームオーバー
    checkCrushHarddrop(state, player);
    if (scene === "tutorial") tutState.flags.hard_dropped = true;

    // 【50F追加】固定直後の走査判定
    if (scene === "boss_50f") _flush_line_clear_queue_50f();
  }

  if (sym === "s") state.sTriggered = true;

  if (sym in state.keyStates) state.keyStates[sym] = true;
  if (sym === "a" || sym === "d") state.lastHkey = sym;
  if (sym === "space") state.spaceTriggered = true;
  const shapeBefore = JSON.stringify(fb.shape);
  if (sym === "q" && !noFallingBlock) fb.rotateLeft(state);
  if (sym === "e" && !noFallingBlock) fb.rotateRight(state);
  if ((sym === "q" || sym === "e") && JSON.stringify(fb.shape) !== shapeBefore) SOUND.play("rotate");   // [本家95] 回転できたときだけ
  if (sym === "left" && !noFallingBlock) { if (!bms.leftHeld) { bms.leftHeld = true; bms.holdFrames = 0; bms.repeatAcc = 0; } bms.rightHeld = false; }
  if (sym === "right" && !noFallingBlock) { if (!bms.rightHeld) { bms.rightHeld = true; bms.holdFrames = 0; bms.repeatAcc = 0; } bms.leftHeld = false; }
}

document.addEventListener("keyup", e => handleKeyUp(getKey(e.code)));
function handleKeyUp(sym) {
  if (scene === "ending_100f") { if (ending100) ending100.onKey(sym, false); return; }
  if (scene === "ending_credits") { if (credits100) credits100.onKey(sym, false); return; }
  if (battle100f.active) battle100f.onKeyUp(sym); if (sym in state.keyStates) state.keyStates[sym] = false;
  if (sym === "left") { bms.leftHeld = false; bms.holdFrames = 0; bms.repeatAcc = 0; }
  if (sym === "right") { bms.rightHeld = false; bms.holdFrames = 0; bms.repeatAcc = 0; }
}

function getCanvasPos(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (SCREEN_WIDTH / r.width), y: (e.clientY - r.top) * (SCREEN_HEIGHT / r.height) }; }

// [本家] マウスでのブロック操作は、プレイ中の落下ブロックがある階だけ(チュートリアルは許可されたステップだけ)
const MOUSE_NO_BLOCK_SCENES = ["boss_20f", "boss_40f", "boss_70f", "boss_80f"];
function mouseTutorialAllows(keys) {
  if (scene !== "tutorial") return true;
  const sd = tutState.currentStepData(), allowed = sd ? (sd.allowed_keys || []) : [];
  return allowed.includes("all") || keys.some(k => allowed.includes(k));
}
function mouseBlockMoveAllowed(dir) { return FX_PLAYABLE_SCENES.includes(scene) && !MOUSE_NO_BLOCK_SCENES.includes(scene) && mouseTutorialAllows([dir]); }

// ---------------- アンケート ----------------
// このページを開いてから一番上まで行った階(チュートリアルは数えない)と、100Fをクリアしたか
let surveyMaxFloor = 0, surveyCleared = false;
function surveyDevice() {
  const ua = navigator.userAgent || "";
  if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "タブレット";
  if (/iPhone|iPod|Android.*Mobile|Mobile/i.test(ua)) return "スマホ";
  return "PC";
}
function surveyFloorChoice() {
  if (surveyCleared || saveState.endless_unlocked) return "100Fクリア";
  const f = surveyMaxFloor;
  if (f <= 0 || f >= 100) return null;   // まだ遊んでいない・100Fで負けた(選択肢に無い)は、本人に選んでもらう
  if (f <= 9) return "〜9F";
  if (f <= 29) return "10〜29F";
  if (f <= 49) return "30〜49F";
  if (f <= 69) return "50〜69F";
  if (f <= 89) return "70〜89F";
  return "90〜99F";
}
function surveyUrl() {
  const p = new URLSearchParams({ usp: "pp_url" });
  p.set(SURVEY_ENTRY_ENV, surveyDevice());
  const fl = surveyFloorChoice();
  if (fl) p.set(SURVEY_ENTRY_FLOOR, fl);
  return `${SURVEY_FORM_URL}?${p.toString()}`;
}

canvas.addEventListener("mousedown", e => {
  e.preventDefault(); const { x, y } = getCanvasPos(e);
  if (scene === "ending_100f") { if (ending100) ending100.onClick(); return; }   // [本家92] 最後の「PRESS ANY KEY」はクリックでも
  if (scene === "ending_credits") { if (credits100) credits100.onClick(); return; }
  if (e.button === 0 && scene === "pause") {
    // [Web版] 音量の −/＋。効果音は変えた後の音量で「ピッ」と鳴らす(BGMはそのまま聞こえる)
    for (const kind of ["bgm", "se"]) for (const [d, tag] of [[-1, `btn_vol_${kind}_minus`], [1, `btn_vol_${kind}_plus`]]) {
      if (hitBtn(tag, x, y)) { SOUND.setLevel(kind, SOUND.level(kind) + d); SOUND.play("select"); return; }
    }
  }
  if (e.button === 0) {
    // [本家95/96] ボタンの音(ポーズを閉じるボタンだけ「ピポッ」)
    if (hitBtn("btn_resume", x, y)) SOUND.play("pause_close");
    else if (Object.keys(_btnRects).some(t => hitBtn(t, x, y))) SOUND.play("select");
    if (scene === "title") { if (hitBtn("btn_play", x, y)) { resetGame(); scene = "game"; } else if (hitBtn("btn_100f_hard", x, y)) { startBoss100F(MAX_HP, true); } else if (hitBtn("btn_endless", x, y)) { endlessToast = 120; /* [本家92] 中身はまだ */ } else if (hitBtn("btn_tutorial", x, y)) { resetGame(); tutState.reset(); tutSetupStep(tutState, state, player, fb, beam); scene = "tutorial"; } else if (hitBtn("btn_quit", x, y)) { quitGame(); } else if (hitBtn("btn_survey_title", x, y)) { window.open(surveyUrl(), "_blank"); } else if (hitBtn("btn_ranking", x, y)) { RANKING.openBoard(); } return; }
    if (scene === "pause") { if (hitBtn("btn_resume", x, y)) scene = prevScene; else if (hitBtn("btn_retry_pause", x, y)) { if (prevScene === "boss_100f") { if (b100FromGame) { resetGame(); scene = "game"; } else startBoss100F(MAX_HP); return; } resetGame(); if (prevScene === "tutorial") { tutState.reset(); tutSetupStep(tutState, state, player, fb, beam); scene = "tutorial"; } else scene = "game"; } else if (hitBtn("btn_home_pause", x, y)) scene = "title"; else if (hitBtn("btn_quit_pause", x, y)) { quitGame(); } return; }
    if (scene === "gameover" && FX.gameOverActive()) { FX.skipGameOver(); return; }   // [演出] 演出中のクリックは、演出を飛ばすだけ
    if (scene === "gameover") { if (hitBtn("btn_retry_go", x, y)) { resetGame(); scene = "game"; } else if (hitBtn("btn_load_go", x, y)) { loadCheckpoint(); runStats.continues += 1; /* [本家99] コンティニュー回数 */ } else if (hitBtn("btn_home_go", x, y)) scene = "title"; else if (hitBtn("btn_quit_go", x, y)) { quitGame(); } else if (hitBtn("btn_survey_go", x, y)) { window.open(surveyUrl(), "_blank"); } return; }
    if (scene === "boss100f_end") { if (hitBtn("btn_retry_b100", x, y)) startBoss100F(MAX_HP); else if (hitBtn("btn_home_b100", x, y)) scene = "title"; return; }
    if (scene === "boss_100f") return;
    if (mouseBlockMoveAllowed("left")) { if (!bms.leftHeld) { bms.leftHeld = true; bms.holdFrames = 0; bms.repeatAcc = 0; } bms.rightHeld = false; }
  }
  // [本家] 中クリック: 押している間ブロックの落下を速く(↓と同じ)
  if (e.button === 1 && FX_PLAYABLE_SCENES.includes(scene) && mouseTutorialAllows(["down", "s"]) && !MOUSE_NO_BLOCK_SCENES.includes(scene)) {
    e.preventDefault(); state.keyStates.down = true; if (scene === "tutorial") tutState.flags.down_pressed = true;
  }
  if (e.button === 2 && mouseBlockMoveAllowed("right")) { if (!bms.rightHeld) { bms.rightHeld = true; bms.holdFrames = 0; bms.repeatAcc = 0; } bms.leftHeld = false; }
});

canvas.addEventListener("mouseup", e => {
  if (e.button === 0) { bms.leftHeld = false; bms.holdFrames = 0; bms.repeatAcc = 0; }
  if (e.button === 1) state.keyStates.down = false;
  if (e.button === 2) { bms.rightHeld = false; bms.holdFrames = 0; bms.repeatAcc = 0; }
});
canvas.addEventListener("contextmenu", e => e.preventDefault());

// ============================================================
// レイアウト（横画面：従来通り中央表示／縦画面：上部にゲーム、下部に操作パネル）
// ============================================================
function layoutScreen() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const portrait = vh > vw;
  window.TOUCH_LAYOUT = portrait;   // [Web版] 縦画面 = 操作パネルを出す(チュートリアルの文章もパネル用にする)
  const wrapper = document.getElementById("wrapper");
  const touchEl = document.getElementById("touchControls");

  if (portrait) {
    const scale = vw / SCREEN_WIDTH;
    const canvasH = SCREEN_HEIGHT * scale;
    wrapper.style.transform = `scale(${scale})`;
    wrapper.style.left = "0px";
    wrapper.style.top = "0px";

    const panelH = Math.max(0, vh - canvasH);
    touchEl.style.display = "flex";
    touchEl.style.top = canvasH + "px";
    touchEl.style.height = panelH + "px";
  } else {
    const scale = Math.min(vw / SCREEN_WIDTH, vh / SCREEN_HEIGHT);
    const canvasW = SCREEN_WIDTH * scale, canvasH = SCREEN_HEIGHT * scale;
    wrapper.style.transform = `scale(${scale})`;
    wrapper.style.left = ((vw - canvasW) / 2) + "px";
    wrapper.style.top = ((vh - canvasH) / 2) + "px";

    touchEl.style.display = "none";
  }
  if (window.MOBILE) MOBILE.layout();   // [Web版] スマホモード(横画面)
}
window.addEventListener("resize", layoutScreen);
window.addEventListener("orientationchange", layoutScreen);
layoutScreen();
