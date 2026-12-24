// ============================================================
// [Web版] ロード画面(本家の NOW LOADING... と同じ見た目)
//   リンクを開いたとき、絵・フォント・効果音・よく使う曲を読み終わるまで、この画面を出す。
//   読み終わったら「タップ / クリックでスタート」。そのタップで音が鳴らせるようになり(ブラウザの決まり)、タイトルの曲が流れる。
//   通信が遅くても、LOAD_TIMEOUT_MS たったら先へ進める(残りはあとから読み込む)。
// ゲームの処理は変えない(画面の上に重ねる HTML の箱だけ)。
// ============================================================
(function () {
  "use strict";
  const LOAD_TIMEOUT_MS = 25000;
  const css = document.createElement("style");
  css.textContent = `
  #loadingScreen{position:fixed;inset:0;z-index:100;background:#111122;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:'DotGothic16',Arial,sans-serif;color:#fff;touch-action:manipulation;user-select:none;cursor:default;}
  #loadingScreen .lTitle{font-family:Arial,sans-serif;font-weight:bold;font-size:clamp(34px,8vw,64px);}
  #loadingScreen .lNow{font-family:Arial,sans-serif;font-weight:bold;font-size:clamp(16px,3.4vw,24px);color:#00eeff;}
  #loadingScreen .lBar{width:min(400px,76vw);height:16px;border:2px solid #00eeff;box-sizing:border-box;padding:2px;}
  #loadingScreen .lFill{height:100%;width:0;background:#00eeff;transition:width .15s;}
  #loadingScreen .lText{font-size:clamp(12px,2.6vw,16px);color:#8899aa;min-height:1.4em;}
  #loadingScreen .lStart{display:none;font-size:clamp(18px,4vw,26px);color:#ffee88;animation:lBlink 1.2s ease-in-out infinite;margin-top:10px;}
  #loadingScreen.done{cursor:pointer;}
  @keyframes lBlink{0%,100%{opacity:1}50%{opacity:.3}}
  @media (prefers-reduced-motion: reduce){#loadingScreen .lStart{animation:none;}}
  `;
  document.head.appendChild(css);
  const box = document.createElement("div");
  box.id = "loadingScreen";
  box.innerHTML = '<div class="lTitle">GRID TOWER</div><div class="lNow">NOW LOADING...</div><div class="lBar"><div class="lFill"></div></div><div class="lText">PREPARING GAME...</div><div class="lStart">タップ / クリックでスタート</div>';
  document.body.appendChild(box);
  const fill = box.querySelector(".lFill"), label = box.querySelector(".lText"), start = box.querySelector(".lStart");
  let finished = false;

  // 1つずつではなく、まとめて並べて読む。読み終わった数でバーを進める
  const jobs = [];   // [表示名, () => Promise]
  jobs.push(["PREPARING FONTS...", () => (document.fonts && document.fonts.load ? Promise.all([document.fonts.load("bold 24px 'DotGothic16'"), document.fonts.load("24px 'DotGothic16'")]) : Promise.resolve())]);
  const waitImg = (name) => new Promise((res) => {
    const e = SPRITES.load(name);
    const tick = () => (e.ok || e.failed ? res() : setTimeout(tick, 50));
    tick();
  });
  for (const name of Object.keys(window.SPRITE_ATLAS || {})) jobs.push(["PREPARING IMAGES...", () => waitImg(name)]);
  if (typeof ATTRIBUTES !== "undefined") {
    for (const id of Object.keys(ATTRIBUTES)) jobs.push(["PREPARING IMAGES...", () => new Promise((res) => {
      const im = getAttrIconImage(id);
      if (!im) return res();
      const tick = () => (im.complete ? res() : setTimeout(tick, 50));
      tick();
    })]);
  }
  for (const j of (window.SOUND && SOUND.preloadList ? SOUND.preloadList() : [])) jobs.push(["PREPARING SOUND...", j]);

  let doneCount = 0;
  const total = jobs.length;
  const progress = (text) => { fill.style.width = `${Math.round(100 * doneCount / Math.max(1, total))}%`; if (text) label.textContent = text; };
  progress();
  const all = jobs.map(([text, fn]) => Promise.resolve().then(fn).catch(() => {}).then(() => { doneCount += 1; progress(text); }));
  Promise.race([Promise.all(all), new Promise((r) => setTimeout(r, LOAD_TIMEOUT_MS))]).then(ready);

  function ready() {
    if (finished) return;
    finished = true;
    fill.style.width = "100%";
    label.textContent = "READY!";
    box.querySelector(".lNow").textContent = "COMPLETE!";
    start.style.display = "block";
    box.classList.add("done");
  }
  // スタート: このタップ・クリック・キーで音が使えるようになる(sound.js の unlock が先に動く)
  let started = false;
  const go = (e) => {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    if (!finished || started) return;
    started = true;
    if (window.SOUND) SOUND.unlock();
    // すぐ消すと、同じタップがタイトルのボタンに届いてしまうので、少しの間は透明にして残す
    box.style.transition = "opacity .3s"; box.style.opacity = "0";
    setTimeout(() => { box.remove(); window.removeEventListener("keydown", onKey, true); }, 450);
  };
  const onKey = (e) => { if (box.isConnected) { e.stopPropagation(); if (finished && (e.key === "Enter" || e.key === " ")) go(e); } };
  box.addEventListener("pointerdown", go);
  box.addEventListener("click", (e) => { e.stopPropagation(); });
  window.addEventListener("keydown", onKey, true);
  window.LOADING = { active: () => box.isConnected, ready: () => finished };
})();
