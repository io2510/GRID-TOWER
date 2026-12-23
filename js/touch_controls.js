// ============================================================
// スマホ用タッチ操作パネル
// ・上半分：プレイヤー移動パネル（タップ位置からのスワイプ方向で8方向入力）
// ・下半分：ブロック操作パネル（回転／移動／ハードドロップ／コンボブロック／ソフトドロップ）
// ・ゲーム画面のタップ：Enter と同じ(カットイン・撃破演出・スロー・エンディングを飛ばす)。チュートリアルでは F も兼ねる
//
// [Web版] パネルの操作は「仮想キー」としてキーボードと同じ処理(main.js の handleKeyDown / handleKeyUp)へ渡す。
//   こうすると、チュートリアルの許可キー・止める演出中の扱い・60Fの水流・100Fの対戦も、キーボードと全く同じ動きになる。
// ・ポーズ操作は未対応
// ============================================================
(function setupTouchControls() {
  const playerPad = document.getElementById("playerPad");
  const comboBtn  = document.getElementById("comboBtn");
  const hardDropBtn = document.getElementById("hardDropBtn");
  const softDropBtn = document.getElementById("softDropBtn");
  const padRotL   = document.getElementById("padRotL");
  const padRotR   = document.getElementById("padRotR");
  const padMoveL  = document.getElementById("padMoveL");
  const padMoveR  = document.getElementById("padMoveR");
  const stickBase = document.getElementById("stickBase");
  const stickKnob = document.getElementById("stickKnob");
  const canvasEl  = document.getElementById("gameCanvas");

  // パネルが効くシーン(タイトル・ポーズ・ゲームオーバーなどでは何もしない)
  const PANEL_SCENES = ["game", "tutorial", "boss_10f", "boss_20f", "boss_30f", "boss_40f", "boss_50f", "boss_60f", "boss_70f", "boss_80f", "boss_90f", "boss_100f"];
  const panelActive = () => !!state && PANEL_SCENES.includes(scene);
  // [本家106] エンドロールの積み上げあそびは、ブロック操作のボタン(移動・回転・ソフトドロップ)で遊べる
  const blockPanelActive = () => panelActive() || (scene === "ending_credits" && !!credits100 && !!credits100.stack);

  // ---------- 仮想キー(押している仮想キーを覚えておき、離すときに必ず離す) ----------
  const held = new Set();
  function vkDown(sym) { if (held.has(sym)) return; held.add(sym); handleKeyDown(sym, false); }
  function vkUp(sym) { if (!held.has(sym)) return; held.delete(sym); handleKeyUp(sym); }
  function vkTap(sym) { handleKeyDown(sym, false); handleKeyUp(sym); }
  // パネルが効かないシーン(タイトル・ゲームオーバーなど)へ移ったら、押しっぱなしの仮想キーを離す
  setInterval(() => { if (!blockPanelActive() && scene !== "ending_100f" && held.size) { for (const k of [...held]) vkUp(k); hideStick(); playerPointerId = null; } }, 100);
  // 60Fの水流が上向きのときは、↓がハードドロップ・↑が加速になる(キーボードと同じ)
  const upward = () => scene === "boss_60f" && bossSys.isBoss60UpwardActive();
  window.TOUCH = { vkDown, vkUp, vkTap, upward, panelActive, blockPanelActive };   // [Web版] スマホモード(mobile_mode.js)も同じ仮想キーを使う

  // ---------- プレイヤー移動パネル（8方向スワイプ） ----------
  const SWIPE_THRESHOLD = 16; // px（パネル内座標系）
  const STICK_MAX_R = 42;
  const STICK_KEYS = ["a", "d", "s", "space"];
  let playerPointerId = null, startX = 0, startY = 0;

  function setStickKeys(keys) {
    for (const k of STICK_KEYS) if (!keys.includes(k)) vkUp(k);
    for (const k of keys) vkDown(k);
  }
  function applyPlayerDirection(dx, dy) {
    const dist = Math.hypot(dx, dy);
    if (dist < SWIPE_THRESHOLD) { setStickKeys([]); return; }
    const deg = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const sector = Math.round(deg / 45) % 8; // 0:E 1:SE 2:S 3:SW 4:W 5:NW 6:N 7:NE
    setStickKeys([["d"], ["d", "s"], ["s"], ["a", "s"], ["a"], ["a", "space"], ["space"], ["d", "space"]][sector]);
    const clamped = Math.min(dist, STICK_MAX_R), ang = Math.atan2(dy, dx);
    stickKnob.style.left = (startX + Math.cos(ang) * clamped) + "px";
    stickKnob.style.top  = (startY + Math.sin(ang) * clamped) + "px";
  }
  function showStick(x, y) {
    stickBase.style.display = "block"; stickKnob.style.display = "block";
    stickBase.style.left = x + "px"; stickBase.style.top = y + "px";
    stickKnob.style.left = x + "px"; stickKnob.style.top = y + "px";
  }
  function hideStick() { stickBase.style.display = "none"; stickKnob.style.display = "none"; }

  playerPad.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (!panelActive()) return;
    playerPad.setPointerCapture(e.pointerId);
    playerPointerId = e.pointerId;
    const r = playerPad.getBoundingClientRect();
    startX = e.clientX - r.left; startY = e.clientY - r.top;
    showStick(startX, startY);
    setStickKeys([]);
  });
  playerPad.addEventListener("pointermove", e => {
    if (e.pointerId !== playerPointerId) return;
    const r = playerPad.getBoundingClientRect();
    applyPlayerDirection((e.clientX - r.left) - startX, (e.clientY - r.top) - startY);
  });
  function endPlayerTouch(e) {
    if (e.pointerId !== playerPointerId) return;
    playerPointerId = null;
    setStickKeys([]);
    hideStick();
  }
  playerPad.addEventListener("pointerup", endPlayerTouch);
  playerPad.addEventListener("pointercancel", endPlayerTouch);

  // ---------- ブロック操作パネル ----------
  // 押した瞬間だけのボタン(回転・ハードドロップ・コンボブロック)
  function bindTap(el, symFn) {
    el.addEventListener("pointerdown", e => { e.preventDefault(); if (blockPanelActive()) vkTap(symFn()); });
  }
  bindTap(padRotL, () => "q");
  bindTap(padRotR, () => "e");
  bindTap(comboBtn, () => "w");
  bindTap(hardDropBtn, () => (upward() ? "down" : "up"));
  // 押している間だけのボタン(ブロックの移動・ソフトドロップ)
  function bindHold(el, symFn) {
    let sym = null;
    el.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (!blockPanelActive()) return;
      el.setPointerCapture(e.pointerId);
      sym = symFn(); vkDown(sym);
    });
    const end = () => { if (sym) { vkUp(sym); sym = null; } };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }
  bindHold(padMoveL, () => "left");
  bindHold(padMoveR, () => "right");
  bindHold(softDropBtn, () => (upward() ? "up" : "down"));

  // ---------- ゲーム画面のタップ = Enter(チュートリアルでは F も) ----------
  // タイトル・ポーズ・ゲームオーバー・結果画面は、今までどおりボタンを押す(マウスと同じ処理)
  const TAP_SCENES = PANEL_SCENES.concat(["ending_100f", "ending_credits"]);
  canvasEl.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" || !TAP_SCENES.includes(scene)) return;
    e.preventDefault();   // 続けて起きるマウスの操作(左クリック = ブロックを左へ)を起こさない
    handleKeyDown("enter", false); handleKeyUp("enter");
    if (scene === "tutorial") vkTap("f");
  });
})();
