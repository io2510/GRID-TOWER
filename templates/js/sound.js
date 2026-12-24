// ============================================================
// 効果音(SE)とBGM ― 本家 sound.py の移植(Web Audio / audio 要素)
//
// 役割分担(本家と同じ):
//   ・このファイル  : 音のファイルを読み込み、名前を指定されたら鳴らすだけ。ゲームのことは知らない。
//   ・演出(fx/*.js): 音は鳴らさない。「今、着地した」などの合図(キューの名前)を貯めるだけ。
//   ・本体(main.js): ステップごとに、貯まった合図を取り出して SOUND.playAll() に渡す。シーンに合わせて BGM を選ぶ。
//
// ブラウザは、最初に画面をクリック・タップするかキーを押すまで音を鳴らせない(自動再生の制限)。
// その最初の操作で音の準備をする(SOUND.unlock)。それまでは鳴らさないだけで、ゲームはそのまま動く。
//
// 音のファイルの置き場所(index.html から見て):
//   sounds/se/<名前>.mp3            効果音(本家の sounds/se/*.wav を mp3 にしたもの)
//   sounds/bgm/<名前>.mp3 / .ogg    BGM(無ければ鳴らさない)
// ============================================================
(function () {
  "use strict";

  // ---------------- 音量(0〜1。本家と同じ) ----------------
  const MASTER_VOLUME = 0.8, SE_VOLUME = 0.8, BGM_VOLUME = 0.5, BGM_PAUSE_VOLUME = 0.2, BGM_FADE_MS = 600;

  // ---------------- [Web版] 音量の調整(ポーズ画面) ----------------
  // BGM と効果音それぞれ 0〜10 段階。5 = 本家と同じ音量、0 = 無音、10 = 本家の2倍。ブラウザに保存して、次に開いた時も同じにする
  const LEVEL_MAX = 10, LEVEL_DEFAULT = 5, LEVEL_KEY = "grid_tower_volume";
  const levels = { bgm: LEVEL_DEFAULT, se: LEVEL_DEFAULT };
  try {
    const saved = JSON.parse(localStorage.getItem(LEVEL_KEY) || "{}");
    for (const k of ["bgm", "se"]) if (Number.isInteger(saved[k])) levels[k] = Math.max(0, Math.min(LEVEL_MAX, saved[k]));
  } catch (e) { /* 保存できない環境では毎回 5 から */ }
  const seGain = () => MASTER_VOLUME * SE_VOLUME * levels.se / LEVEL_DEFAULT;

  // 効果音の表: 名前 → [ファイル名, 音量, 同じ音を続けて鳴らさない間隔(秒)](本家と同じ)
  const SE = {
    select: ["select", 0.6, 0.05], pause_open: ["pause_open", 0.6, 0.1], pause_close: ["pause_close", 0.6, 0.1],
    jump: ["jump", 0.35, 0.05], land: ["land", 0.5, 0.08], damage: ["damage", 0.9, 0.1], attr_damage: ["attr_damage", 0.4, 0.25], heal: ["heal", 0.6, 0.05],
    rotate: ["rotate", 0.3, 0.03], lock: ["lock", 0.45, 0.05], harddrop: ["harddrop", 0.75, 0.05], harddrop_cpu: ["harddrop", 0.25, 0.05],
    line_clear: ["line_clear", 0.6, 0.03], line_clear_cpu: ["line_clear", 0.25, 0.03], floor_up: ["floor_up", 0.7, 0.2], rare: ["rare", 0.6, 0.3],
    beam: ["beam", 0.9, 0.1], beam_warn: ["beam_warn", 0.22, 0.3], laser: ["laser", 0.5, 0.1], laser_warn: ["beam_warn", 0.18, 0.3],
    charge: ["charge", 0.6, 0.3], big_charge: ["big_charge", 0.8, 0.3], water_flow: ["water_flow", 0.7, 0.5], reaction: ["reaction", 0.6, 0.1], saved: ["saved", 0.5, 0.5],
    boss_hit: ["boss_hit", 0.45, 0.08], boss_damage: ["boss_damage", 0.9, 0.12], final_hit: ["final_hit", 1.0, 1.0],
    intro: ["intro", 0.7, 0.3], intro_slam: ["intro_slam", 0.9, 0.3], goal_slam: ["goal_slam", 0.8, 0.3], stomp: ["stomp", 0.9, 0.3], big_beam: ["big_beam", 0.9, 0.3],
    boss_defeat: ["boss_defeat", 1.0, 0.5], crumble: ["crumble", 0.6, 0.5], rebuild_rev: ["rebuild_rev", 0.6, 0.5], gameover: ["gameover", 0.8, 1.0],
    count: ["count", 0.6, 0.3], start: ["start", 0.8, 0.5], enemy_hit: ["enemy_hit", 0.8, 0.1], phase_change: ["phase_change", 1.0, 0.5],
    garbage_send: ["garbage_send", 0.5, 0.1], garbage_rise: ["garbage_rise", 0.6, 0.1],
    end_boom: ["end_boom", 1.0, 0.5], rumble: ["rumble", 0.7, 0.5], boss_explode: ["boss_explode", 1.0, 0.5], core_appear: ["core_appear", 0.8, 0.5],
    core_touch: ["core_touch", 0.9, 0.5], code_rain: ["code_rain", 0.6, 0.5], auth: ["auth", 0.9, 0.5], rebuild: ["rebuild", 0.6, 0.5],
    recolor: ["recolor", 0.8, 0.5], game_clear: ["game_clear", 0.9, 1.0], unlock: ["unlock", 0.8, 1.0],
  };
  // この音が鳴った直後(秒)は、左の音を鳴らさない(大きい音で小さい音を上書きする)
  const SUPPRESS = { lock: [["harddrop", 0.15]], land: [["damage", 0.3]] };

  // シーン → BGM の名前。null は無音。表に無いシーンは今の曲のまま(本家と同じ)
  const BGM_FOR_SCENE = { title: "title", tutorial: "stage", game: "stage", boss_100f: "boss100f", ending_100f: "ending", ending_credits: "credits", gameover: "gameover" };
  const BGM_NO_LOOP = ["gameover"];   // [本家106] エンドロールの曲はループする
  const BGM_BOSS = "boss";
  const BGM_EXTS = [".mp3", ".ogg"];          // iPhone でも鳴るように mp3 を先に探す
  const BGM_FALLBACK = { boss100f: "boss" };  // 曲が無いときに代わりに流す曲
  const SE_DIR = "sounds/se/", BGM_DIR = "sounds/bgm/";

  const S = {};
  window.SOUND = S;
  let ac = null, master = null, unlocked = false;
  const buffers = new Map();          // ファイル名 → AudioBuffer
  const lastPlayed = new Map();       // 名前 → 最後に鳴らした時刻(秒)
  let bgmName = undefined, bgmEl = null, bgmPaused = false, bgmTarget = 0;
  const fading = [];                  // フェードアウト中の audio 要素
  const bgmSrcCache = new Map();      // 曲の名前 → 見つかったファイルの場所(無ければ null)

  S.unlocked = () => unlocked;
  S.bgmState = () => (bgmEl ? { src: bgmEl.src.split("/").pop(), paused: bgmEl.paused, volume: +bgmEl.volume.toFixed(2), loop: bgmEl.loop } : { name: bgmName || null });   // 確認用

  // 最初のクリック・タップ・キーで呼ぶ(ブラウザの自動再生の制限のため)
  S.unlock = function () {
    if (unlocked) return;
    unlocked = true;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = seGain(); master.connect(ac.destination);
      if (ac.state === "suspended") ac.resume();
    } catch (e) { ac = null; }
    if (ac) {
      const files = new Set(Object.values(SE).map(v => v[0]));
      for (const f of files) {
        // [Web版] ロード画面で先に読んでおいた中身があれば、それを使う(無ければここで読む)
        const raw = rawSe.has(f) ? Promise.resolve(rawSe.get(f)) : fetch(SE_DIR + f + ".mp3").then(r => (r.ok ? r.arrayBuffer() : Promise.reject()));
        raw.then(b => { if (!b) return Promise.reject(); return ac.decodeAudioData(b.slice(0)); })
          .then(buf => buffers.set(f, buf)).catch(() => { /* ファイルが無い音は鳴らさない */ });
      }
    }
    if (bgmName) { const n = bgmName; bgmName = undefined; S.setBgm(n); }   // 待っていた曲を流し始める
  };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) window.addEventListener(ev, () => S.unlock(), { capture: true });

  // [Web版] ロード画面(loading.js)で使う: 効果音の中身と、よく使う曲を先に読んでおく。読み終わるたびに onEach() を呼ぶ
  const rawSe = new Map();
  const PRELOAD_BGM = ["title", "stage", "boss"];
  S.preloadList = function () {
    const jobs = [];
    for (const f of new Set(Object.values(SE).map(v => v[0]))) {
      jobs.push(() => fetch(SE_DIR + f + ".mp3").then(r => (r.ok ? r.arrayBuffer() : null)).then(b => { rawSe.set(f, b); }).catch(() => { rawSe.set(f, null); }));
    }
    for (const n of PRELOAD_BGM) {
      jobs.push(() => fetch(BGM_DIR + n + ".mp3").then(r => { if (r.ok) { bgmSrcCache.set(n, BGM_DIR + n + ".mp3"); return r.arrayBuffer(); } }).catch(() => {}));   // 中身を読んでブラウザに覚えさせる
    }
    return jobs;
  };

  S.LEVEL_MAX = LEVEL_MAX;
  S.level = (kind) => levels[kind];
  S.setLevel = function (kind, n) {
    levels[kind] = Math.max(0, Math.min(LEVEL_MAX, n));
    try { localStorage.setItem(LEVEL_KEY, JSON.stringify(levels)); } catch (e) { }
    if (kind === "se" && master) master.gain.value = seGain();
  };

  S.play = function (name) {
    if (!ac) return;
    const entry = SE[name];
    if (!entry) return;
    const [fname, vol, gap] = entry;
    const buf = buffers.get(fname);
    if (!buf) return;
    const now = performance.now() / 1000;
    if (now - (lastPlayed.get(name) ?? -9) < gap) return;
    for (const [other, win] of (SUPPRESS[name] || [])) if (now - (lastPlayed.get(other) ?? -9) < win) return;
    lastPlayed.set(name, now);
    try {
      const src = ac.createBufferSource(); src.buffer = buf;
      const g = ac.createGain(); g.gain.value = vol;
      src.connect(g); g.connect(master); src.start();
    } catch (e) { /* 鳴らせなくてもゲームは続ける */ }
  };
  S.playAll = function (names) { for (const n of names) S.play(n); };

  // ---- BGM ----
  function findBgm(name, cb) {
    if (bgmSrcCache.has(name)) { cb(bgmSrcCache.get(name)); return; }
    const cands = [];
    for (const n of [name, BGM_FALLBACK[name]]) if (n) for (const ext of BGM_EXTS) cands.push(BGM_DIR + n + ext);
    const tryNext = (i) => {
      if (i >= cands.length) { bgmSrcCache.set(name, null); cb(null); return; }
      fetch(cands[i], { method: "HEAD" }).then(r => { if (r.ok) { bgmSrcCache.set(name, cands[i]); cb(cands[i]); } else tryNext(i + 1); }).catch(() => tryNext(i + 1));
    };
    tryNext(0);
  }
  // 曲を切り替える(同じ曲なら何もしない)。null で止める。ファイルが無ければ無音
  S.setBgm = function (name) {
    if (name === bgmName) return;
    bgmName = name;
    if (bgmEl) { fading.push(bgmEl); bgmEl = null; }
    if (!name || !unlocked) return;
    findBgm(name, (src) => {
      if (!src || bgmName !== name) return;
      const el = new Audio(src);
      el.loop = !BGM_NO_LOOP.includes(name);
      el.volume = 0;
      el.play().catch(() => { /* 自動再生の制限: 次の操作の後で流れる */ });
      bgmEl = el;
    });
  };
  // 曲の長さ(秒)。分からなければ null(エンドロールの長さ合わせに使う)
  S.bgmLength = function (name, cb) {
    findBgm(name, (src) => {
      if (!src) { cb(null); return; }
      const el = new Audio(); el.preload = "metadata"; el.src = src;
      el.addEventListener("loadedmetadata", () => cb(isFinite(el.duration) ? el.duration : null), { once: true });
      el.addEventListener("error", () => cb(null), { once: true });
    });
  };
  // ステップごとに呼ぶ。シーンに合った曲にする。ポーズ中は今の曲を小さくする。音量をなめらかに寄せる(フェード)
  S.updateBgm = function (scene, stepMs) {
    const paused = scene === "pause";
    bgmPaused = paused;
    if (!paused) {
      if (Object.prototype.hasOwnProperty.call(BGM_FOR_SCENE, scene)) S.setBgm(BGM_FOR_SCENE[scene]);
      else if (scene.startsWith("boss_")) S.setBgm(BGM_BOSS);
    }
    const k = Math.min(1, (stepMs || 30) / BGM_FADE_MS);
    bgmTarget = Math.min(1, MASTER_VOLUME * (paused ? BGM_PAUSE_VOLUME : BGM_VOLUME) * levels.bgm / LEVEL_DEFAULT);   // [Web版] 音量の段階を掛ける
    const fadeStep = MASTER_VOLUME * BGM_VOLUME * k * 2;   // 音量の段階に関係なく、同じ速さで近づける(0にした時も止まらないように)
    if (bgmEl) bgmEl.volume = Math.max(0, Math.min(1, bgmEl.volume + Math.sign(bgmTarget - bgmEl.volume) * Math.min(Math.abs(bgmTarget - bgmEl.volume), fadeStep)));
    for (let i = fading.length - 1; i >= 0; i--) {
      const el = fading[i];
      el.volume = Math.max(0, el.volume - MASTER_VOLUME * BGM_VOLUME * k);
      if (el.volume <= 0.001) { el.pause(); el.src = ""; fading.splice(i, 1); }
    }
  };
  // タブを隠したときは BGM を止め、戻ったら再開する(画面を閉じた後も鳴り続けないように。本家 [100] と同じ考え方)
  document.addEventListener("visibilitychange", () => {
    if (!bgmEl) return;
    if (document.hidden) bgmEl.pause(); else bgmEl.play().catch(() => {});
  });
})();
