// 100Fボス戦を本体(main.js)へつなぐ薄い層: シーン開始・結果画面
let battle100f = new Battle100F();
let b100Result = null; // "victory" | "defeat"
let b100FromGame = false; // 通常プレイの100F到達から入った戦闘か(タイトルの「100F BOSS に挑戦」では false)

function startBoss100F(playerHp) {
  b100FromGame = false;
  resetGame();
  runStats.rankOk = false;   // [Web版] タイトルからの100F挑戦はランキングの対象外
  battle100f.start(playerHp);
  FX100.attach(battle100f);   // [本家88] 演出のつなぎ
  captureScreen("intro");   // [本家104]
  FX.startBossIntro("100F BOSS", [], BOSS_GOALS[100]);   // [本家88] 突入のカットイン
  b100Result = null;
  scene = "boss_100f";
}

// 通常プレイで100Fに到達した時の突入処理。プレイヤーの体力は100F前の値をそのまま引き継ぐ(本家と同じ)。
// セーブポイントは「100F突入時点」に更新する(負けた後のLOADが99F以前に戻らないように)。
function enterBoss100FFromGame() {
  flushLineClearQueue(state);
  checkpoint.floor = state.floor; checkpoint.score = state.score;
  b100FromGame = true; b100Result = null;
  const snapshot = captureStage();   // [本家88] 直前の盤面を写し取る(突入の暗転で見せる)
  captureScreen("intro");            // [本家104] 闇が閉じるまで、今の画面をそのまま見せる
  battle100f.start(player.hp);
  FX100.attach(battle100f);
  FX.startBossIntro("100F BOSS", snapshot, BOSS_GOALS[100]);
  runStats.b100Sec = 0;   // [本家99] エンドロールの「勝つまでの時間」は勝った試合だけの時間
  scene = "boss_100f";
  if (debugEndingArmed) { debugEndingArmed = false; FX.skip(); debugEndingWait = ENDING_SHORTCUT_WAIT; }   // [本家106] 裏コマンド
}

function updateBoss100F() {
  const [r, playerHit] = FX100.step();   // [本家94] 対戦を進める・演出を出す
  if (debugEndingWait !== null) {   // [本家106] 裏コマンド: 少し盤面を出してから「勝った」ことにする
    if (--debugEndingWait <= 0) { debugEndingWait = null; startEnding100(); endingDebug = true; ending100.noUnlock = true; }
    return;
  }
  if (b100FromGame) {   // [本家92][本家99] 記録(数えるだけ)
    if (playerHit) runStats.hits += 1;
    if (battle100f.matchStarted && battle100f.result === null && !FX.isFrozen()) runStats.b100Sec += GAME_STEP_MS / 1000;
  }
  // [本家92] 通常プレイから入った試合でCPUを倒した瞬間に、対戦の処理(CPUの思考)を止めてエンディングへ
  if (battle100f.result === "victory") {
    if (window.MOBILE && MOBILE.victoryHold()) return;   // [Web版] スマホモード: スローとスクロールを見せてから
    const fromTitle = !b100FromGame;
    startEnding100();
    // [Web版] タイトルからの100F挑戦で勝っても、エンディングとエンドロールは見られる(エンドレス解禁・ランキングは無し)
    if (fromTitle) { endingDebug = true; ending100.noUnlock = true; }
    return;
  }
  if (r === "victory" || r === "defeat") {
    b100Result = r;
    const goCells = (b100FromGame && r === "defeat") ? FX100.captureCells() : null;   // 片付ける前に写し取る
    battle100f.stop();
    if (b100FromGame && r === "defeat") {
      player.hp = 0;
      // [本家83] 対戦の画面が片付けられる前に写し取り、ゲームオーバーの演出を始める(画面全体)
      FX.startGameOver(goCells, 0, SCREEN_HEIGHT, null, [SCREEN_WIDTH, SCREEN_HEIGHT], true);
      _gameOnCanvas = false;
      scene = "gameover";
    }   // 通常プレイ中の敗北はゲームオーバー(LOADで100Fから再開できる)
    else scene = "boss100f_end";
  }
}

// 勝利(ゲームクリア・仮の演出)／敗北
function drawBoss100FEnd(ctx) {
  const W = SCREEN_WIDTH, H = SCREEN_HEIGHT, cx = W / 2;
  ctx.textBaseline = "alphabetic";
  _btnRects = {};
  if (b100Result === "victory") {
    ctx.fillStyle = "#0a0a22"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdd00"; ctx.font = "bold 110px 'DotGothic16', sans-serif"; ctx.fillText("GAME CLEAR", cx, H / 2 - 160);
    ctx.fillStyle = "#ffffff"; ctx.font = "36px 'DotGothic16', sans-serif"; ctx.fillText("100F BOSS を撃破した!", cx, H / 2 - 50);
  } else {
    ctx.fillStyle = "#0d0000"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff2200"; ctx.font = "bold 90px 'DotGothic16', sans-serif"; ctx.fillText("DEFEAT...", cx, H / 2 - 160);
    ctx.fillStyle = "#aaaaaa"; ctx.font = "30px 'DotGothic16', sans-serif"; ctx.fillText("100F BOSS に敗れた", cx, H / 2 - 50);
  }
  const btnW = 400, btnH = 80, gap = 24, y0 = H / 2 + 40;
  // 通常プレイからのクリアはHOMEのみ(本家のゲームクリア画面と同じ)。タイトルからの挑戦はRETRYも出す
  const buttons = (b100FromGame && b100Result === "victory") ? [["HOME", "#225588", "btn_home_b100"]] : [["RETRY", "#cc4400", "btn_retry_b100"], ["HOME", "#225588", "btn_home_b100"]];
  buttons.forEach(([label, bg, tag], i) => {
    const by = y0 + i * (btnH + gap);
    ctx.fillStyle = bg; ctx.fillRect(cx - btnW / 2, by, btnW, btnH);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.strokeRect(cx - btnW / 2, by, btnW, btnH);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 32px 'DotGothic16', sans-serif"; ctx.fillText(label, cx, by + btnH / 2 + 11);
    _btnRects[tag] = { x: cx - btnW / 2, y: by, w: btnW, h: btnH };
  });
}

// ============================================================
// [本家92] 100Fクリア後のエンディング(fx/ending100f.js)と、[本家99] エンドロール(fx/credits100f.js)のつなぎ
// ============================================================
let ending100 = null, credits100 = null, endingRecord = null, creditsSeconds = null;

// CPUを倒した瞬間に呼ぶ。盤面の情報を写し取ってから、対戦の処理(CPUの思考)を止める
function startEnding100() {
  endingDebug = false;   // [本家107] 本当に勝った時(裏コマンドの時は、呼んだ後で true にする)
  const pb = battle100f.player;
  const boards = FX100.captureForEnding();
  const stats = { score: state.score + pb.score, time: runStats.time, hits: runStats.hits };
  endingRecord = Object.assign({}, stats, {   // [本家99] エンドロールに出すプレイ情報
    lines: runStats.lines + pb.linesClearedTotal, blocks: runStats.blocks + pb.piecesPlacedTotal,
    max_combo: runStats.maxCombo, jumps: runStats.jumps, continues: runStats.continues,
    boss_times: Object.assign({}, runStats.bossTimes), b100_score: pb.score, b100_time: runStats.b100Sec });
  battle100f.stop();   // ここでCPUの思考を止める
  FX.reset();
  ending100 = new Ending100F({ screen: [SCREEN_WIDTH, SCREEN_HEIGHT], boards, stats });
  rankAsk = { nameAsked: false, submitAsked: false, waiting: false, name: null };
  // エンドロールの長さは credits の曲に合わせる(曲の長さは読み込みに時間がかかるので、今のうちに調べておく)
  creditsSeconds = CREDITS.CREDITS_SECONDS;
  if (!creditsSeconds) SOUND.bgmLength("credits", (sec) => { if (sec) creditsSeconds = sec; });
  _gameOnCanvas = false;
  _btnRects = {};   // 前の画面のボタンを押せないように
  scene = "ending_100f";
}

// [Web版] ランキング: 認証の前に名前を入力 → エンドレス解禁の後に「刻みますか?」(1Fから普通に遊んだときだけ)
let rankAsk = { nameAsked: false, submitAsked: false, waiting: false, name: null };
const RANK_ASK_AFTER_UNLOCK = 50;   // 解禁の表示が出てから、確認を出すまで(フレーム)
function rankEligible() { return typeof RANKING !== "undefined" && b100FromGame && !endingDebug && runStats.rankOk; }

function updateEnding100() {
  if (!ending100) { scene = "title"; return; }
  FX.update({});   // 揺れ・砂ぼこり
  if (rankAsk.waiting) { ending100.done = false; return; }   // 入力・確認の間は止めて待つ
  if (rankEligible()) {
    if (!rankAsk.nameAsked && ending100.phase === 7 && ending100.t >= Ending100F.AUTH_AT - 1) {
      rankAsk.nameAsked = true; rankAsk.waiting = true;
      ending100.keys.clear();
      RANKING.askName((name) => { rankAsk.name = name; rankAsk.waiting = false; });
      return;
    }
    if (rankAsk.name && !rankAsk.submitAsked && ending100.phase === 9 && ending100.t >= Ending100F.UNLOCK_AT + RANK_ASK_AFTER_UNLOCK) {
      rankAsk.submitAsked = true; rankAsk.waiting = true;
      RANKING.askSubmit({ name: rankAsk.name, time: endingRecord.time, score: endingRecord.score }, () => { rankAsk.waiting = false; ending100.done = false; });
      return;
    }
  }
  ending100.update();
  if (ending100.phase === 9 && !saveState.endless_unlocked && !endingDebug) { saveState.endless_unlocked = true; saveWrite(saveState); }   // エンドレス解禁
  if (ending100.done) {
    ending100 = null;
    FX.reset();
    startCredits100();   // [本家99] タイトルの前にエンドロール
  }
}

function startCredits100() {
  credits100 = new Credits100F({ screen: [SCREEN_WIDTH, SCREEN_HEIGHT], record: endingRecord, seconds: creditsSeconds });
  scene = "ending_credits";
}

function updateCredits100() {
  if (credits100) {
    credits100.update();
    if (!credits100.done) return;
    credits100 = null;
  }
  scene = "title";
}

window.addEventListener("blur", () => { if (battle100f.active) battle100f.releaseAll(); });
