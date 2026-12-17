// [本家92/94] セーブデータ(ブラウザを閉じても残す情報)。本家 savefile.py に合わせた入れ物。
// 中身はブラウザの localStorage("grid_tower_save")に JSON で保存する。
// 今入っているもの: endless_unlocked … 通常プレイで100Fをクリアしてエンドレスモードが解禁された
// 読み書きに失敗してもゲームは止めない(プライベートモードなどで保存できない場合がある)。
const SAVE_KEY = "grid_tower_save";

function saveLoad() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return (data && typeof data === "object" && !Array.isArray(data)) ? data : {};
  } catch (e) { return {}; }
}

function saveWrite(data) {
  try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(data)); }
  catch (e) { console.warn("[save] 保存できませんでした:", e); }
}

const saveState = saveLoad();
let endlessToast = 0;   // [本家92] ENDLESSボタンを押したときの「COMING SOON」の残りフレーム
