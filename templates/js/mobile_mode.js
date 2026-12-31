// ============================================================
// [Web版] スマホモード(横画面)
//
// 縦画面の下の「スマホモード」ボタンで切りかえる。横画面にすると:
//   ・真ん中に盤面を、画面の高さいっぱいに出す(1920×1080 の画面から盤面の所だけを切り出して大きく描く)
//   ・左: 階・HP(♥×N)・ボスの体力(赤いゲージ)と大事な数字1行 / 下はプレイヤー操作(スワイプ・ホールド)
//   ・右: NEXT・持っているコンボブロック(◆×N)・ボスの立ち絵・コンボボタン / 下はブロック操作
//       ブロック操作: 触った所からスワイプ。横・斜め上 = 左右移動 / 真下 = ソフトドロップ /
//       斜め下 = ソフトドロップしながら左右移動 / 真上(±20°)に長めにはらう = ハードドロップ(1回触るごとに1回)
//       指を動かさずにタップ: パネルの左半分 = 左回転、右半分 = 右回転
//   ・100F: 盤面1つぶんを見せる。カウントダウンの間はボスの盤面 → 2つ進んだら自分の盤面へスクロール。
//       撃破後はボスの盤面へスクロールして爆散を見せ、矢印が出たら自機に合わせてスクロール。
//       ボスの姿になったら左の盤面へスクロールして、次の挑戦者が降ってくる
//   ・タイトル・ポーズ・ゲームオーバー・ボス突入のカットイン・クリア画面・エンドロールは、今まで通り画面全体を縮めて見せる
// ゲームの処理・描画は何も変えない(描き終わった 1920×1080 の画面を、スマホ用に並べ直すだけ)。
// ============================================================
(function () {
  "use strict";
  const KEY = "gridtower_mobile_mode";
  const PLAY_SCENES = ["game", "tutorial", "boss_10f", "boss_20f", "boss_30f", "boss_40f", "boss_50f", "boss_60f", "boss_70f", "boss_80f", "boss_90f", "boss_100f"];
  const BOARD_SRC = [GAME_LEFT, GAME_TOP, GAME_RIGHT - GAME_LEFT, GAME_BOTTOM - GAME_TOP];   // 普通の盤面(切り出す所)
  const B100_TOP = 60, B100_W = 640, B100_H = 1000;                                          // 100Fの盤面(battle.js と同じ)
  const COUNT_SCROLL_AT = 2 * 60;     // 100F: カウントダウンが2つ進んだら自分の盤面へ
  const COUNT_SCROLL_LEN = 2 * 60;    // 100F: カウントダウン2つぶん(「3」「2」の間)かけて、ゆっくりスクロール
  const PAUSE_PANEL = [680, 215, 560, 650];   // PC版のポーズの枠(draw.js drawPause と同じ位置)
  const GAUGE_W_CELLS = 1 / 5;        // 100F: お邪魔ブロックのゲージの幅(マス)
  const GAUGE_MIN_PX = 3;
  // ブロック操作のスワイプ
  const SWIPE_DEAD = 14, TAP_MOVE = 12, TAP_MS = 280, HARD_CONE = 20, HARD_DIST = 32, SOFT_CONE = 25, SIDE_DOWN = 100;

  let enabled = false;
  try { enabled = localStorage.getItem(KEY) === "1"; } catch (e) {}
  const isTouch = () => ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
  const landscape = () => window.innerWidth > window.innerHeight;
  const active = () => enabled && landscape() && isTouch();
  let view = "full";   // "play" = スマホ用に並べた画面 / "full" = 画面全体
  let camX = null, lastCamScene = null;

  // ---------------- 部品を作る ----------------
  const css = document.createElement("style");
  css.textContent = `
  #mobileView{display:none;position:absolute;left:0;top:0;width:100%;height:100%;background:#0a0a12;touch-action:none;}
  #mobileCanvas{position:absolute;left:0;top:0;width:100%;height:100%;background:#0a0a12;}
  .mPad{position:absolute;touch-action:none;}
  #mStickBase,#mStickKnob{display:none;position:absolute;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;}
  #mStickBase{width:76px;height:76px;background:rgba(255,255,255,0.06);border:2px solid rgba(255,255,255,0.25);}
  #mStickKnob{width:30px;height:30px;background:rgba(120,200,255,0.55);border:2px solid rgba(200,240,255,0.85);}
  #mBlockBase{display:none;position:absolute;width:76px;height:76px;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;background:rgba(255,200,80,0.06);border:2px solid rgba(255,200,80,0.3);}
  .mBtn{position:absolute;display:flex;align-items:center;justify-content:center;color:#cfd6ff;font-family:'DotGothic16',sans-serif;font-size:13px;border:1px solid #4a4a66;border-radius:6px;background:rgba(20,20,40,0.85);touch-action:none;}
  #mComboHit{position:absolute;touch-action:none;}
  #mComboBtn{pointer-events:none;color:#ffcc33;border-color:#806020;}
  #mPause{font-size:12px;}
  #mobileSwitch{display:none;position:absolute;left:50%;white-space:nowrap;transform:translate(-50%,-50%);padding:14px 28px;font-family:'DotGothic16',sans-serif;font-size:20px;color:#ffffff;background:#1d2a55;border:2px solid #5a7cff;border-radius:8px;z-index:20;}
  #mobileRotate{display:none;position:absolute;inset:0;z-index:30;background:#0a0a12;color:#ffffff;font-family:'DotGothic16',sans-serif;font-size:20px;text-align:center;flex-direction:column;align-items:center;justify-content:center;gap:18px;}
  #mobileRotate button,#mobileExit{font-family:'DotGothic16',sans-serif;font-size:14px;color:#cfd6ff;background:#14141f;border:1px solid #4a4a66;border-radius:6px;padding:8px 14px;}
  #mobileExit{display:none;position:absolute;right:10px;top:10px;z-index:20;}
  #mobileHint{display:none;position:absolute;left:50%;transform:translate(-50%,-100%);white-space:nowrap;font-family:'DotGothic16',sans-serif;font-size:17px;color:#ffff66;text-align:center;z-index:20;pointer-events:none;animation:mHintBlink 1.2s ease-in-out infinite;}
  @keyframes mHintBlink{0%,100%{opacity:1;}50%{opacity:0.35;}}
  #mobileCmd{display:none;position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:40;background:rgba(10,10,20,0.95);border:2px solid #5a7cff;border-radius:8px;padding:10px 14px;font-family:'DotGothic16',sans-serif;color:#ffffff;text-align:center;}
  #mobileCmd .cHelp{font-size:12px;color:#aab;margin-bottom:6px;}
  #mobileCmd input{font-family:'DotGothic16',sans-serif;font-size:22px;width:90px;text-align:center;background:#000;color:#fff;border:1px solid #5a7cff;border-radius:4px;padding:4px;}
  #mobileCmd button{font-family:'DotGothic16',sans-serif;font-size:15px;margin-left:8px;padding:6px 12px;color:#fff;background:#1d2a55;border:1px solid #5a7cff;border-radius:6px;}
  #mobileView #touchTutorial{top:auto;left:8px;right:auto;font-size:13px;padding:6px 8px;}
  `;
  document.head.appendChild(css);
  const el = (tag, id, parent, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; (parent || document.body).appendChild(e); return e; };
  const mv = el("div", "mobileView");
  const mc = el("canvas", "mobileCanvas", mv);
  const leftPad = el("div", "mLeftPad", mv, "mPad");
  const rightPad = el("div", "mRightPad", mv, "mPad");
  const stickBase = el("div", "mStickBase", mv), stickKnob = el("div", "mStickKnob", mv), blockBase = el("div", "mBlockBase", mv);
  const comboHit = el("div", "mComboHit", mv), comboBtn = el("div", "mComboBtn", comboHit, "mBtn");
  comboBtn.textContent = "コンボ";
  const pauseBtn = el("div", "mPause", mv, "mBtn");
  pauseBtn.textContent = "II";
  const switchBtn = el("button", "mobileSwitch");
  switchBtn.textContent = "スマホモードに変更";
  const rotate = el("div", "mobileRotate");
  rotate.innerHTML = "<div>スマホを横向きにしてください</div>";
  const rotateBack = el("button", null, rotate);
  rotateBack.textContent = "縦画面に戻す";
  const hint = el("div", "mobileHint");
  hint.textContent = "スマホの人はここをタップ ▼";
  // [Web版] ショートカット入力(スマホモードのタイトルで、画面の右側を下に3回スワイプ)。PCで数字を打って Enter と同じ
  const cmdBox = el("div", "mobileCmd");
  cmdBox.innerHTML = '<div class="cHelp">ショートカット(1〜100 = その階から)<br>101 = エンディング / 102 = エンドロール</div>';
  const cmdInput = el("input", null, cmdBox);
  Object.assign(cmdInput, { type: "text", inputMode: "numeric", maxLength: 3, pattern: "[0-9]*", autocomplete: "off" });
  const cmdOk = el("button", null, cmdBox), cmdCancel = el("button", null, cmdBox);
  cmdOk.textContent = "OK"; cmdCancel.textContent = "やめる";
  const closeCmd = () => { cmdBox.style.display = "none"; cmdInput.value = ""; cmdInput.blur(); };
  function runCmd() {
    const n = parseInt(cmdInput.value.replace(/[^0-9]/g, ""), 10);
    closeCmd();
    if (scene !== "title") return;
    if (n >= 1 && n <= 100) startFromFloor(n);
    else if (n === ENDING_SHORTCUT) startEndingShortcut();
    else if (n === CREDITS_SHORTCUT) startCreditsShortcut();
  }
  cmdOk.addEventListener("click", runCmd);
  cmdCancel.addEventListener("click", closeCmd);
  cmdInput.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") runCmd(); });   // ゲームのキー操作には渡さない
  cmdInput.addEventListener("keyup", e => e.stopPropagation());
  const CMD_SWIPES = 3, CMD_SWIPE_DY = 50, CMD_WINDOW_MS = 3000;
  let cmdSwipe = null, cmdCount = 0, cmdFirstAt = 0;
  window.addEventListener("pointerdown", e => {
    if (!active() || scene !== "title" || cmdBox.style.display === "block") { cmdSwipe = null; return; }
    cmdSwipe = e.clientX > window.innerWidth / 2 ? { x: e.clientX, y: e.clientY } : null;
  }, true);
  window.addEventListener("pointerup", e => {
    if (!cmdSwipe) return;
    const dx = e.clientX - cmdSwipe.x, dy = e.clientY - cmdSwipe.y;
    cmdSwipe = null;
    if (dy < CMD_SWIPE_DY || Math.abs(dx) > dy * 0.6) return;   // 下向きのスワイプだけ数える
    const now = performance.now();
    if (now - cmdFirstAt > CMD_WINDOW_MS) { cmdCount = 0; cmdFirstAt = now; }
    if (++cmdCount >= CMD_SWIPES) { cmdCount = 0; cmdBox.style.display = "block"; cmdInput.value = ""; cmdInput.focus(); }
  }, true);
  const exitBtn = el("button", "mobileExit");
  exitBtn.textContent = "縦画面に戻す";
  const mctx = mc.getContext("2d");

  function setEnabled(on) {
    enabled = on;
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {}
    if (on) {   // 全画面にして横向きに固定(できる端末だけ。iPhone の Safari などは、手で横向きにしてもらう)
      const de = document.documentElement;
      const p = de.requestFullscreen ? de.requestFullscreen() : null;
      const lock = () => { try { const r = screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape"); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
      if (p && p.then) p.then(lock).catch(() => {}); else lock();
    } else {
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
    }
    layoutScreen();
  }
  switchBtn.addEventListener("click", () => setEnabled(true));
  rotateBack.addEventListener("click", () => setEnabled(false));
  exitBtn.addEventListener("click", () => setEnabled(false));

  // ---------------- 画面の配置 ----------------
  let L = null;   // 今の配置(CSS ピクセル)
  function computeLayout() {
    const W = window.innerWidth, H = window.innerHeight, m = 4;
    const bh = H - m * 2, bw = Math.round(bh * 0.64), bx = Math.round((W - bw) / 2), by = m;
    const sideW = bx - 10;
    const rx = bx + bw + 6;                  // 右の欄の左端
    const nextW = Math.min(Math.round(sideW * 0.36), 70), portW = sideW - nextW - 6, boxH = Math.round(Math.min(H * 0.2, portW / 1.6));
    const comboTop = 6 + boxH + 4, comboH = Math.max(28, Math.round(H * 0.085));
    return { W, H, bx, by, bw, bh, sideW, lx: 6, rx, nextW, portW, boxH, comboTop, comboH,
             leftPadTop: Math.round(H * 0.3), rightPadTop: comboTop + comboH + 6 };
  }
  function applyLayout() {
    L = computeLayout();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    mc.width = Math.round(L.W * dpr); mc.height = Math.round(L.H * dpr);
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(leftPad.style, { left: "0px", top: L.leftPadTop + "px", width: L.bx + "px", bottom: "0px" });
    Object.assign(rightPad.style, { left: (L.bx + L.bw) + "px", top: L.rightPadTop + "px", right: "0px", bottom: "0px" });
    // コンボボタン: 見た目はボスの立ち絵のすぐ下。押せる範囲は、立ち絵の下半分まで上に広げる
    const px = L.rx + L.nextW + 6;
    Object.assign(comboHit.style, { left: px + "px", top: Math.round(6 + L.boxH / 2) + "px", width: L.portW + "px", height: Math.round(L.comboTop + L.comboH - (6 + L.boxH / 2)) + "px" });
    Object.assign(comboBtn.style, { left: "0px", right: "0px", bottom: "0px", height: L.comboH + "px" });
    Object.assign(pauseBtn.style, { left: (L.bx + 4) + "px", top: (L.by + 4) + "px", width: "30px", height: "24px" });
    const tt = document.getElementById("touchTutorial");
    if (tt) Object.assign(tt.style, { top: "6px", width: (L.bx - 16) + "px", maxHeight: (L.leftPadTop - 10) + "px", overflow: "hidden" });
  }

  // main.js の layoutScreen の後に呼ぶ
  function layout() {
    const wrapper = document.getElementById("wrapper"), touchEl = document.getElementById("touchControls");
    const tt = document.getElementById("touchTutorial"), playerPad = document.getElementById("playerPad");
    const portraitPhone = !landscape() && isTouch();
    switchBtn.style.display = (!enabled && portraitPhone) ? "block" : "none";
    hint.style.display = switchBtn.style.display;
    if (portraitPhone) {   // 縦画面では今までの操作パネルは出さず、「スマホモードに変更」ボタンだけにする
      touchEl.style.display = "none";
      window.TOUCH_LAYOUT = false;   // チュートリアルの文章は、ゲーム画面の中に出す(PCと同じ)
      const canvasH = SCREEN_HEIGHT * window.innerWidth / SCREEN_WIDTH;
      switchBtn.style.top = (canvasH + Math.max(0, window.innerHeight - canvasH) / 2) + "px";
      hint.style.top = (canvasH + Math.max(0, window.innerHeight - canvasH) / 2 - 46) + "px";   // ボタンの上に「ここをタップ」
    }
    rotate.style.display = (enabled && !landscape() && isTouch()) ? "flex" : "none";
    if (active()) {
      window.TOUCH_LAYOUT = true;   // チュートリアルの文章は、スマホ用の箱に出す
      touchEl.style.display = "none";
      const scale = Math.min(window.innerWidth / SCREEN_WIDTH, window.innerHeight / SCREEN_HEIGHT);
      wrapper.style.transform = `scale(${scale})`;
      wrapper.style.left = ((window.innerWidth - SCREEN_WIDTH * scale) / 2) + "px";
      wrapper.style.top = ((window.innerHeight - SCREEN_HEIGHT * scale) / 2) + "px";
      if (tt && tt.parentNode !== mv) mv.appendChild(tt);
      applyLayout();
    } else {
      if (tt && playerPad && tt.parentNode !== playerPad) playerPad.appendChild(tt);
      setView("full");
    }
  }
  function setView(v) {
    if (v === view && (v === "full" || mv.style.display === "block")) return;
    view = v;
    const wrapper = document.getElementById("wrapper");
    mv.style.display = v === "play" ? "block" : "none";
    wrapper.style.visibility = v === "play" ? "hidden" : "visible";
    if (v !== "play") releaseAll();
  }

  // ---------------- どちらの見せ方にするか ----------------
  function wantPlayView() {
    if (!active()) return false;
    if (scene === "pause") return PLAY_SCENES.includes(prevScene);   // ポーズ: 止めた盤面の上に、大きくポーズの枠を出す
    if (scene === "ending_100f") return !!ending100 && ending100.phase < 9;
    if (!PLAY_SCENES.includes(scene)) return false;
    const seq = FX.seqKind ? FX.seqKind() : null;
    if (seq === "intro") return !FX.introDark();   // ボス突入: 真っ暗になってからのカットイン・目標カードだけ画面全体で
    return true;
  }

  // ---------------- 100F のカメラ ----------------
  const b100Center = (b) => b.originX + B100_W / 2;
  // カメラの行き先: [x, 種類]。種類が変わったら、今の位置から CAM_PAN_MS かけてゆっくりスクロールする。
  //   種類 "follow"(自機に合わせる)は、スクロールし終わったらそのまま自機を追いかける
  const CAM_PAN_MS = 1800;
  const REBUILD_DONE_T = 126;   // エンディング場面8: 盤面の組み直しが終わるころ(ending100f.js REBUILD_DELAY + REBUILD_STAGGER + 6 + REBUILD_FLY_FRAMES)
  const cpuDown = () => battle100f.result === "victory" || (battle100f.cpu && battle100f.cpu.avatar.hp <= 0);
  function camTarget() {
    if (scene === "boss_100f" && battle100f && battle100f.player) {
      if (cpuDown()) return [b100Center(battle100f.cpu), "C"];   // ボスのHPが0: スローモーションの間にボスの盤面へ
      return [b100Center(battle100f.player), "P"];
    }
    if (scene === "ending_100f" && ending100) {
      const e = ending100, pc = (e.P.rect[0] + e.P.rect[2]) / 2, cc = (e.C.rect[0] + e.C.rect[2]) / 2;
      const follow = [Math.max(pc, Math.min(cc, e.player.x)), "follow"];
      if (e.phase <= 5) return [cc, "C"];                              // 撃破〜爆散〜壁が崩れる: ボスの盤面
      if (e.phase <= 7) return follow;                                 // 矢印が出たら、自機に合わせて(認証・変身もそのまま)
      if (e.phase === 8 && e.t < REBUILD_DONE_T) return follow;        // 盤面が組み直されるまで待つ
      return [pc, "P"];                                                // それから左の盤面へ(次の挑戦者が降ってくる)
    }
    return null;
  }
  const smooth = (k) => k * k * (3 - 2 * k);
  let pan = null;   // { kind, from, t0 }
  function updateCam() {
    if (scene === "boss_100f" && battle100f && battle100f.player && !battle100f.matchStarted) {   // カウントダウン中: ボスの盤面 → 自分の盤面へ、ゆっくり
      const k = smooth(Math.max(0, Math.min(1, (battle100f.countdownFrame - COUNT_SCROLL_AT) / COUNT_SCROLL_LEN)));
      const c = b100Center(battle100f.cpu), pl = b100Center(battle100f.player);
      camX = c + (pl - c) * k; lastCamScene = scene; pan = { kind: "P", from: pl, t0: -1e9 }; return;
    }
    if (scene === "pause") return;   // ポーズ中はカメラも止める
    const tg = camTarget();
    lastCamScene = scene;
    if (tg === null) { camX = null; pan = null; return; }
    const [t, kind] = tg, now = performance.now();
    if (camX === null) { camX = t; pan = { kind, from: t, t0: -1e9 }; return; }
    if (!pan || pan.kind !== kind) pan = { kind, from: camX, t0: now };
    const k = smooth(Math.min(1, (now - pan.t0) / CAM_PAN_MS));
    camX = pan.from + (t - pan.from) * k;
  }
  // 100F(通常プレイから)でボスを倒したとき: スローモーションと、ボスの盤面へのスクロールが終わるまで、エンディングを待ってもらう
  function victoryHold() {
    if (!active()) return false;
    return FX.slowmoActive() || !pan || pan.kind !== "C" || performance.now() - pan.t0 < CAM_PAN_MS;
  }

  // ---------------- 描く ----------------
  const FONT = (px, bold = true) => `${bold ? "bold " : ""}${px}px 'DotGothic16', sans-serif`;
  function text(t, x, y, color, px, align = "left", bold = true) { mctx.fillStyle = color; mctx.font = FONT(px, bold); mctx.textAlign = align; mctx.textBaseline = "middle"; mctx.fillText(t, x, y); }
  function bossGauge() {   // [割合 0〜1, 小さい文字(なければ null), 小さい文字の色]
    const b = bossSys;
    switch (scene) {
      case "boss_10f": return [b.bossHp / 8, null];
      case "boss_20f": return [b.bossTimer / BOSS20_TIME_LIMIT, `${(b.bossTimer / BOSS20_STEPS_PER_SEC).toFixed(1)}s`];
      case "boss_30f": return [b.boss30Hp / 3, b.trapActive ? `⚠ TRAP ${(b.trapTimer / 60).toFixed(1)}s` : `TIME ${(b.boss30Timer / 60).toFixed(1)}s`, b.trapActive ? "#ff5555" : "#ffee88"];
      case "boss_40f": return [b.bossTimer / 3600, `${(b.bossTimer / 60).toFixed(1)}s`];
      case "boss_50f": {
        const ef = b.getPlayerStatusEffects(state);
        const sub = (ef.blockReversed || ef.playerReversed) ? "⚠ REVERSED" : (b.boss50PhaseBlockLocked ? `TARGET ${b.boss50TargetRemaining}` : null);
        return [(4 - b.boss50Phase) / 3, sub, ef.blockReversed || ef.playerReversed ? "#ff5555" : "#66eeff"];
      }
      case "boss_60f": return [(4 - b.boss60PhaseCount) / 4, b.isBoss60Transition() ? "⚠ SHIFTING" : `FLOW ${b.getBoss60FlowDisplay()}`, b.isBoss60Transition() ? "#ff5555" : "#66eeff"];
      case "boss_70f": {
        const tilt = b.boss70.angle * 180 / Math.PI;
        return [((2 - b.boss70.phase) * BOSS70_WIN_TIMER_MAX + Math.max(0, b.boss70.winTimer)) / (2 * BOSS70_WIN_TIMER_MAX),
                Math.abs(tilt) >= 20 ? `⚠ ANGLE ${tilt >= 0 ? "+" : ""}${tilt.toFixed(0)}°` : null, "#ff5555"];
      }
      case "boss_90f": return [(BOSS90_MISSION_TARGET - b.boss90.clearedCount) / BOSS90_MISSION_TARGET, null];
      case "boss_100f": return battle100f && battle100f.cpu ? [battle100f.cpu.avatar.hp / 5, null] : null;
      default: return null;
    }
  }
  function drawLeftInfo() {
    if (scene === "tutorial") return;   // チュートリアルは、左上に文章の箱を出す
    const x0 = L.lx, x1 = L.bx - 8, w = x1 - x0;
    const floor = scene === "boss_100f" || scene === "ending_100f" ? 100 : state.floor;
    const hp = scene === "boss_100f" && battle100f && battle100f.player ? battle100f.player.avatar.hp : FX.healDisplayHp(player.hp);
    const fs = Math.max(13, Math.round(L.H * 0.05));
    text(`${floor}F`, x0 + 2, 6 + fs * 0.6, "#ffffff", fs);
    text(`♥×${hp}`, x1, 6 + fs * 0.6, "#ff5566", fs, "right");
    const g = scene === "ending_100f" ? null : bossGauge();
    if (!g) {
      if (!scene.startsWith("boss_") && scene !== "ending_100f") {   // 普通の階: その階の進み具合
        const y = 6 + fs * 1.5;
        mctx.fillStyle = "#33334a"; mctx.fillRect(x0, y, w, 5);
        mctx.fillStyle = "#66dd88"; mctx.fillRect(x0, y, w * Math.min(1, state.floorLines / LINES_PER_FLOOR), 5);
      }
      return;
    }
    const y = 6 + fs * 1.5, sf = Math.max(11, Math.round(fs * 0.7));
    text("BOSS", x0 + 2, y + sf * 0.5, "#aaaacc", sf);
    const gy = y + sf * 1.1;
    mctx.fillStyle = "#33334a"; mctx.fillRect(x0, gy, w, 7);
    mctx.fillStyle = "#ee3344"; mctx.fillRect(x0, gy, w * Math.max(0, Math.min(1, g[0])), 7);
    if (g[1]) text(g[1], x0 + 2, gy + 7 + sf * 0.8, g[2] || "#ffffff", sf);
    if (scene === "boss_90f") drawMission90(x0, gy + 7 + sf * 0.4 + (g[1] ? sf : 0), w, L.leftPadTop - 4);   // 90F: 今のミッションをスマホ用に描き直す(絵がつぶれないように)
  }
  // 90F のミッション: 左に説明(折り返し)、右に属性の絵(縦横の比はそのまま、欄の高さいっぱい)
  function drawMission90(x0, top, w, bottom) {
    const b = bossSys.boss90, goal = b.currentGoal;
    if (!goal) return;
    const h = bottom - top;
    if (h < 24) return;
    const icon = (x, y, id, size) => drawBlockAttributeOverlay(mctx, x, y, id, size / 0.7, 1);   // 0.7 = セルに対する絵の大きさ(attribute_data.js)
    const right = x0 + w, cy = top + h / 2;
    let lines, iconsW;
    if (goal.type === "reaction") {
      const [a, bb] = goal.attrs, size = Math.min(h * 0.95, w * 0.24), xw = size * 0.45;
      iconsW = size * 2 + xw;
      icon(right - size / 2, cy, bb, size);
      text("×", right - size - xw / 2, cy, "#ffffff", Math.round(size * 0.45), "center");
      icon(right - size - xw - size / 2, cy, a, size);
      lines = [`${getAttrDef(a).name} × ${getAttrDef(bb).name}`, "を反応させる"];
    } else {
      const size = Math.min(h * 0.95, w * 0.3);
      iconsW = size;
      icon(right - size / 2, cy, goal.attr, size);
      lines = [`${getAttrDef(goal.attr).name}ブロック`, "の上に乗る"];
    }
    const tw = w - iconsW - 8;
    let px = Math.max(10, Math.min(16, Math.round(h / 3)));
    mctx.font = FONT(px, false);
    while (px > 9 && Math.max(...lines.map(l => mctx.measureText(l).width)) > tw) { px -= 1; mctx.font = FONT(px, false); }
    lines.forEach((l, i) => text(l, x0 + 2, cy + (i - (lines.length - 1) / 2) * px * 1.3, "#dddddd", px, "left", false));
    if (b.goalClearFlash > 0) text("CLEAR!", x0 + tw / 2, cy, "#66ff66", Math.round(px * 1.5), "center");
  }
  function nextData() {
    if (scene === "boss_100f") return battle100f && battle100f.player ? battle100f.player.nextData : null;
    if (["boss_20f", "boss_40f", "boss_80f", "ending_100f"].includes(scene)) return null;   // PC版と同じく、この階は形を出さない
    if (scene === "boss_70f") return bossSys.boss70.nextBlockData;
    return state.nextBlockData;
  }
  function drawRightInfo() {
    if (scene === "ending_100f") return;   // エンディングは盤面だけ
    const x = L.rx, y = 6, nw = L.nextW, bh = L.boxH;
    // NEXT
    mctx.strokeStyle = "#555577"; mctx.lineWidth = 1; mctx.strokeRect(x + 0.5, y + 0.5, nw - 1, bh - 1);
    text("NEXT", x + nw / 2, y + 8, "#8888aa", 10, "center");
    const nd = nextData();
    const nextAttr = (scene === "boss_70f" || scene === "boss_100f") ? null : (getAttrDef(state.nextBlockAttribute) ? state.nextBlockAttribute : null);
    if (nd && nd.shape) {
      const xs = nd.shape.map(c => c[0]), ys = nd.shape.map(c => c[1]);
      const cw = Math.max(...xs) - Math.min(...xs) + 1, ch = Math.max(...ys) - Math.min(...ys) + 1;
      const cs = Math.min((nw - 10) / Math.max(cw, 3), (bh - 20) / Math.max(ch, 2));
      const ox = x + nw / 2 - cw * cs / 2, oy = y + 14 + (bh - 16) / 2 - ch * cs / 2;
      for (const [dx, dy] of nd.shape) {
        const px = ox + (dx - Math.min(...xs)) * cs, py = oy + (dy - Math.min(...ys)) * cs;
        const vis = nextAttr ? getBlockVisual(nextAttr) : null;   // 属性ブロックは盤面と同じ色
        mctx.fillStyle = vis ? vis.fill : nd.color; mctx.fillRect(px, py, cs, cs);
        mctx.strokeStyle = vis ? vis.outline : (nd.outline || "#ffffff"); mctx.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
        if (nextAttr) drawBlockAttributeOverlay(mctx, px + cs / 2, py + cs / 2, nextAttr, cs);   // 90F・91F以降: 属性の絵(盤面と同じく各マスに)
      }
    }
    // 持っているコンボブロック
    const nCombo = scene === "boss_50f" ? state.boss50ComboBlocks : (scene === "boss_100f" ? null : state.comboBlocks);
    if (nCombo !== null && nCombo !== undefined) text(`◆×${nCombo}`, x + nw / 2, y + bh + L.comboH / 2 + 4, "#ffcc33", Math.max(12, Math.round(L.comboH * 0.5)), "center");
    // ボスの立ち絵(PCの右の欄の立ち絵を切り出す。100Fは影の自機)
    const px = x + nw + 6, pw = L.portW;
    if (scene.startsWith("boss_")) {
      mctx.fillStyle = "#151524"; mctx.fillRect(px, y, pw, bh);
      if (scene === "boss_100f") {
        const s = bh / 110;
        mctx.save(); mctx.translate(px + pw / 2, y + bh - 2); mctx.scale(s, s);
        PSPRITE.drawPose(mctx, "boss100", "idle", "L", 0, 0);
        mctx.restore();
      } else {
        const [rx0, ry0, rx1, ry1] = bossPortraitRect(), sw = rx1 - rx0, sh = ry1 - ry0;
        const k = Math.min(pw / sw, bh / sh), dw = sw * k, dh = sh * k;
        mctx.drawImage(canvas, rx0 - 10, ry0 - 10, sw + 20, sh + 20, px + (pw - dw) / 2 - 10 * k, y + (bh - dh) / 2 - 10 * k, dw + 20 * k, dh + 20 * k);
      }
      mctx.strokeStyle = "#553344"; mctx.strokeRect(px + 0.5, y + 0.5, pw - 1, bh - 1);
    }
  }
  function drawBoard() {
    let sx, sy, sw, sh;
    if ((scene === "boss_100f" || scene === "ending_100f") && camX !== null) { sx = camX - B100_W / 2; sy = B100_TOP; sw = B100_W; sh = B100_H; }
    else [sx, sy, sw, sh] = BOARD_SRC;
    mctx.imageSmoothingEnabled = true;
    // エンディングの認証(プログラムの雨)の間は、盤面の外(スマホの画面の左右)にも同じ倍率で広げて見せる
    const rain = scene === "ending_100f" && ending100 && ending100.rain ? ending100.rain.level : 0;
    if (rain > 0) {
      const k = L.bw / sw;
      mctx.globalAlpha = Math.min(1, rain);
      const wx = sx - L.bx / k, ww = L.W / k, over = wx + ww - SCREEN_WIDTH;
      mctx.drawImage(canvas, wx, sy - L.by / k, ww, L.H / k, 0, 0, L.W, L.H);
      if (over > 0) mctx.drawImage(canvas, 0, sy - L.by / k, over, L.H / k, L.W - over * k, 0, over * k, L.H);   // 画面の右はしより先は、左はしのプログラムをつなげる
      mctx.globalAlpha = 1;
    }
    mctx.drawImage(canvas, sx, sy, sw, sh, L.bx, L.by, L.bw, L.bh);
    mctx.strokeStyle = "#5a5a7a"; mctx.lineWidth = 1; mctx.strokeRect(L.bx - 0.5, L.by - 0.5, L.bw + 1, L.bh + 1);
    return [sx, sy, sw, sh];
  }
  // 100F: お邪魔ブロックのゲージ(盤面の右の内側、ブロックより手前)・カウントダウンと決着の文字(盤面の真ん中に固定)
  function draw100fOverlay(src) {
    if (scene !== "boss_100f" || !battle100f || !battle100f.player) return;
    const pb = battle100f.player, k = L.bw / src[2];
    const onPlayer = Math.abs((src[0] + src[2] / 2) - b100Center(pb)) < 4;
    if (onPlayer) {
      const cell = pb.cellPx * k, gw = Math.max(GAUGE_MIN_PX, cell * GAUGE_W_CELLS);
      const gx = L.bx + L.bw - gw, bottom = L.by + L.bh, rows = pb.pendingGarbage;
      if (rows > 0) {
        const h = Math.min(L.bh, rows * cell), warn = rows > 6 && Math.floor(FX.frame / 6) % 2 === 0;
        const col = warn ? "#ffee44" : "#ff3344";
        mctx.fillStyle = col; mctx.fillRect(gx, bottom - h, gw, h);
        mctx.fillStyle = "#111122";
        for (let i = 1; i < rows; i++) { const yy = bottom - i * cell; if (yy <= L.by) break; mctx.fillRect(gx, yy, gw, 1); }
        text(String(rows), gx - 2, bottom - h - 8, col, 11, "right");
      }
      const beams = pb.pendingBeamStarts.length + pb.activeBeams.filter(x => x.phase === "warning").length;
      if (beams > 0) text(`BEAM×${beams}`, L.bx + L.bw - 4, L.by + 12, "#ff66ff", 11, "right");
    }
    const cx = L.bx + L.bw / 2, cy = L.by + L.bh / 2;
    if (!battle100f.matchStarted) {
      const rem = 5 - Math.floor(battle100f.countdownFrame / 60);
      if (rem > 0) text(String(rem), cx, cy, "#ffff00", Math.round(L.bh * 0.22), "center");
      else text("START!", cx, cy, "#00ff88", Math.round(L.bh * 0.12), "center");
    }
    if (battle100f.result === "defeat" && !FX.slowmoActive()) text("DEFEAT...", cx, cy, "#ff4444", Math.round(L.bh * 0.1), "center");   // PC版と同じく、勝ったときは文字を出さない
  }
  // エンディング: 「認証サレマシタ」は盤面の真ん中に
  function drawEndingOverlay() {
    if (scene !== "ending_100f" || !ending100) return;
    const a = ending100.authInfo ? ending100.authInfo() : null;
    if (!a) return;
    const cx = L.bx + L.bw / 2, cy = L.by + L.bh / 2, w = (L.bw - 10) * a.k, h = L.bh * 0.12 * Math.min(1, a.k * 1.3);
    mctx.fillStyle = "#001a08"; mctx.fillRect(cx - w / 2, cy - h / 2, w, h);
    mctx.strokeStyle = "#00ff66"; mctx.lineWidth = 2; mctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
    if (a.k >= 1) text(a.text, cx, cy, a.color, Math.round(L.bw * 0.085), "center");
  }
  // チュートリアル: 今のステップで使う場所を点滅する枠で示す(PC版の枠はスマホの画面の外になるため)
  function drawTutorialHighlight() {
    if (scene !== "tutorial" || !tutState) return;
    const sd = tutState.currentStepData();
    if (!sd || Math.floor(tutState.stepTimer / 20) % 2 !== 0) return;
    const frame = (x0, y0, x1, y1, col) => { mctx.strokeStyle = col; mctx.lineWidth = 3; mctx.setLineDash([8, 5]); mctx.strokeRect(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4); mctx.setLineDash([]); };
    const rx0 = L.bx + L.bw, px = L.rx + L.nextW + 6;
    if (sd.highlight === "ui") { frame(L.bx, L.by, L.bx + L.bw, L.by + L.bh, "#ffff00"); frame(rx0, 0, L.W, L.comboTop + L.comboH + 4, "#ffff00"); }
    else if (sd.highlight === "player") frame(0, L.leftPadTop, L.bx, L.H, "#00ff88");
    else if (sd.highlight === "block") frame(rx0, L.rightPadTop, L.W, L.H, "#ffaa00");
    else if (sd.condition_type === "combo_use") frame(px - 4, L.comboTop - 4, px + L.portW + 4, L.comboTop + L.comboH + 4, "#ffcc33");
  }
  // ポーズ: ポーズした瞬間のスマホの画面を止めて残し、その上に PC版のポーズの枠を大きく切り出して出す
  let pauseShot = null, pauseRect = null;
  function composePause() {
    if (!pauseShot) {
      pauseShot = document.createElement("canvas"); pauseShot.width = mc.width; pauseShot.height = mc.height;
      pauseShot.getContext("2d").drawImage(mc, 0, 0);
    }
    mctx.save(); mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.drawImage(pauseShot, 0, 0); mctx.restore();
    mctx.fillStyle = "rgba(0,0,0,0.55)"; mctx.fillRect(0, 0, L.W, L.H);
    const [sx, sy, sw, sh] = PAUSE_PANEL, k = Math.min((L.H - 12) / sh, (L.W - 12) / sw), w = sw * k, h = sh * k;
    pauseRect = [(L.W - w) / 2, (L.H - h) / 2, k];
    mctx.drawImage(canvas, sx, sy, sw, sh, pauseRect[0], pauseRect[1], w, h);
  }
  function compose() {
    if (scene === "pause") { composePause(); return; }
    pauseShot = null; pauseRect = null;
    mctx.fillStyle = "#0a0a12"; mctx.fillRect(0, 0, L.W, L.H);
    const src = drawBoard();
    draw100fOverlay(src);
    drawEndingOverlay();
    drawLeftInfo();
    drawRightInfo();
    drawTutorialHighlight();
    // 操作パネルの小さな案内(うすく)
    const hy = L.H - 12, hs = Math.max(10, Math.round(L.H * 0.03));
    const rainOn = scene === "ending_100f" && ending100 && ending100.rain;
    if (scene !== "tutorial" && !rainOn) text("スワイプ・長押しで 移動 / ジャンプ", L.bx / 2, hy, "rgba(180,190,255,0.35)", hs, "center", false);
    if (scene !== "ending_100f") text("スワイプ: 移動・落下 / タップ: 回転(左・右)", (L.bx + L.bw + L.W) / 2, hy, "rgba(255,220,140,0.35)", hs, "center", false);
    const comboOk = scene !== "boss_100f" && scene !== "ending_100f";
    comboHit.style.display = comboOk ? "block" : "none";
    leftPad.style.display = rightPad.style.display = "block";
    pauseBtn.style.display = scene === "ending_100f" ? "none" : "flex";
  }

  // main.js の renderFrame の後に毎回呼ぶ
  function afterRender() {
    if (scene === "pause" && view === "play") { leftPad.style.display = rightPad.style.display = comboHit.style.display = pauseBtn.style.display = "none"; }
    exitBtn.style.display = (active() && scene === "title") ? "block" : "none";
    if (cmdBox.style.display === "block" && !(active() && scene === "title")) closeCmd();
    if (!active()) { if (view !== "full") setView("full"); return; }
    updateCam();
    const want = wantPlayView() ? "play" : "full";
    setView(want);
    if (want === "play") { if (!L) applyLayout(); compose(); }
  }

  // ---------------- 操作 ----------------
  const T = () => window.TOUCH;
  const ok = () => T() && (T().panelActive() || scene === "ending_100f");
  const okBlock = () => T() && T().blockPanelActive();
  // 左: プレイヤー(今のスマホの縦画面と同じ 8方向のスワイプ・ホールド)
  const STICK_KEYS = ["a", "d", "s", "space"];
  let lp = null;
  function setKeys(keys, all) { for (const k of all) if (!keys.includes(k)) T().vkUp(k); for (const k of keys) T().vkDown(k); }
  leftPad.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (!ok()) return;
    leftPad.setPointerCapture(e.pointerId);
    lp = { id: e.pointerId, x: e.clientX, y: e.clientY };
    Object.assign(stickBase.style, { display: "block", left: e.clientX + "px", top: e.clientY + "px" });
    Object.assign(stickKnob.style, { display: "block", left: e.clientX + "px", top: e.clientY + "px" });
  });
  leftPad.addEventListener("pointermove", e => {
    if (!lp || e.pointerId !== lp.id) return;
    const dx = e.clientX - lp.x, dy = e.clientY - lp.y, d = Math.hypot(dx, dy);
    if (d < 16) setKeys([], STICK_KEYS);
    else {
      const deg = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, s = Math.round(deg / 45) % 8;
      setKeys([["d"], ["d", "s"], ["s"], ["a", "s"], ["a"], ["a", "space"], ["space"], ["d", "space"]][s], STICK_KEYS);
    }
    const c = Math.min(d, 34), a = Math.atan2(dy, dx);
    Object.assign(stickKnob.style, { left: (lp.x + Math.cos(a) * c) + "px", top: (lp.y + Math.sin(a) * c) + "px" });
  });
  const endLeft = e => { if (!lp || e.pointerId !== lp.id) return; lp = null; if (T()) setKeys([], STICK_KEYS); stickBase.style.display = stickKnob.style.display = "none"; };
  leftPad.addEventListener("pointerup", endLeft);
  leftPad.addEventListener("pointercancel", endLeft);

  // 右: ブロック(スワイプ・ホールド、タップで回転)
  const upward = () => T() && T().upward();
  const softKey = () => (upward() ? "up" : "down"), hardKey = () => (upward() ? "down" : "up");
  const BLOCK_KEYS = ["left", "right", "down", "up"];
  // 最初に触った指 = スワイプ(押している間ずっと)。スワイプ中に別の指でタップ = 回転(スワイプはそのまま続く)
  let rp = null;
  const taps = new Map();   // スワイプ以外の指(タップの候補)
  const rotateAt = (x) => { const r = rightPad.getBoundingClientRect(); T().vkTap(x < r.left + r.width / 2 ? "q" : "e"); };   // 左半分 = 左回転、右半分 = 右回転
  rightPad.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (!okBlock()) return;
    try { rightPad.setPointerCapture(e.pointerId); } catch (err) {}
    if (rp) { taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), maxD: 0 }); return; }
    rp = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), maxD: 0, hardDone: false };
    Object.assign(blockBase.style, { display: "block", left: e.clientX + "px", top: e.clientY + "px" });
  });
  rightPad.addEventListener("pointermove", e => {
    const tp = taps.get(e.pointerId);
    if (tp) { tp.maxD = Math.max(tp.maxD, Math.hypot(e.clientX - tp.x, e.clientY - tp.y)); return; }
    if (!rp || e.pointerId !== rp.id) return;
    let dx = e.clientX - rp.x, dy = e.clientY - rp.y;
    const d = Math.hypot(dx, dy);
    rp.maxD = Math.max(rp.maxD, d);
    if (d < SWIPE_DEAD) { setKeys([], BLOCK_KEYS); return; }
    if (upward()) dy = -dy;   // 60Fで水流が上向きの間は上下が入れかわる(キーボードと同じ)
    const ang = Math.atan2(dx, -dy) * 180 / Math.PI;   // 0 = 真上、+90 = 右、±180 = 真下
    const side = dx > 0 ? "right" : "left", a = Math.abs(ang);
    if (a <= HARD_CONE) {   // 真上: 長めにはらったら、ハードドロップ(1回触るごとに1回)
      setKeys([], BLOCK_KEYS);
      if (d >= HARD_DIST && !rp.hardDone) { rp.hardDone = true; T().vkTap(hardKey()); }
    } else if (a < SIDE_DOWN) setKeys([side], BLOCK_KEYS);                   // 斜め上・横: 左右移動
    else if (a < 180 - SOFT_CONE) setKeys([side, softKey()], BLOCK_KEYS);     // 斜め下: 左右移動 + ソフトドロップ
    else setKeys([softKey()], BLOCK_KEYS);                                     // 真下: ソフトドロップ
  });
  const endRight = e => {
    const tp = taps.get(e.pointerId);
    if (tp) {   // スワイプ中の別の指: 動かさずに離したら回転
      taps.delete(e.pointerId);
      if (T() && okBlock() && e.type === "pointerup" && tp.maxD < TAP_MOVE && performance.now() - tp.t < TAP_MS) rotateAt(e.clientX);
      return;
    }
    if (!rp || e.pointerId !== rp.id) return;
    const tap = rp.maxD < TAP_MOVE && performance.now() - rp.t < TAP_MS;
    rp = null; blockBase.style.display = "none";
    if (!T()) return;
    setKeys([], BLOCK_KEYS);
    if (tap && okBlock() && e.type === "pointerup") rotateAt(e.clientX);   // 1本指のタップ: 回転
  };
  rightPad.addEventListener("pointerup", endRight);
  rightPad.addEventListener("pointercancel", endRight);
  comboHit.addEventListener("pointerdown", e => { e.preventDefault(); if (okBlock()) T().vkTap("w"); });
  pauseBtn.addEventListener("pointerdown", e => { e.preventDefault(); if (PLAY_SCENES.includes(scene)) { handleKeyDown("escape", false); handleKeyUp("escape"); } });
  // 盤面のタップ = Enter(チュートリアルでは F も)。縦画面のゲーム画面のタップと同じ
  mc.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (scene === "pause") {   // ポーズの枠のボタン: PC版の画面の位置に直して、マウスのクリックと同じ処理へ
      if (!pauseRect) return;
      const [x0, y0, k] = pauseRect, cx = PAUSE_PANEL[0] + (e.clientX - x0) / k, cy = PAUSE_PANEL[1] + (e.clientY - y0) / k;
      const r = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true, cancelable: true, clientX: r.left + cx * r.width / SCREEN_WIDTH, clientY: r.top + cy * r.height / SCREEN_HEIGHT }));
      return;
    }
    handleKeyDown("enter", false); handleKeyUp("enter");
    if (scene === "tutorial" && T()) T().vkTap("f");
  });
  function releaseAll() {
    if (!T()) return;
    setKeys([], STICK_KEYS.concat(BLOCK_KEYS));
    lp = rp = null; taps.clear();
    stickBase.style.display = stickKnob.style.display = blockBase.style.display = "none";
  }

  window.MOBILE = { layout, afterRender, active, victoryHold, playView: () => active() && view === "play" };
})();
