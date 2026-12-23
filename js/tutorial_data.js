// ============================================================
// チュートリアルステップ定義 (tutorial_data.py 由来)
// ============================================================
const TUTORIAL_STEPS = [
  { step: 1, text: "中央がゲームエリア、左パネルにスコアとHP、\n右パネルに現在の階層が表示されます。", touch_text: "真ん中が盤面。左上に階・HP、\n右上にNEXTとコンボブロックの数", condition_type: "wait_input", allowed_keys: ["f"], highlight: "ui" },
  { step: 2, text: "「A」「D」キーで左右移動", touch_text: "左パネルを左右にスワイプして移動\n(指をはなすまで動き続ける)", condition_type: "player_move", allowed_keys: ["a", "d"], highlight: "player" },
  { step: 3, text: "「Space」キーでジャンプ", touch_text: "左パネルを上にスワイプでジャンプ", condition_type: "player_jump", allowed_keys: ["a", "d", "space"], highlight: "player" },
  { step: 4, text: "「S」キーでしゃがむ", touch_text: "左パネルを下にスワイプでしゃがむ", condition_type: "player_crouch", allowed_keys: ["a", "d", "space", "s"], highlight: "player" },
  { step: 5, text: "「←」「→」キーで落下中のブロックを左右に動かす", touch_text: "右パネルを左右にスワイプして\n落下中のブロックを左右に動かす", condition_type: "block_move", allowed_keys: ["a", "d", "space", "s", "left", "right"], highlight: "block" },
  { step: 6, text: "「Q」「E」キーでブロックの左右回転", touch_text: "右パネルをタップで回転\n(左半分＝左回転・右半分＝右回転)", condition_type: "block_rotate", allowed_keys: ["a", "d", "space", "s", "left", "right", "q", "e"], highlight: "block" },
  { step: 7, text: "「↓」キーでブロックの落下速度上昇", touch_text: "右パネルを下にスワイプしている間\nブロックの落下速度上昇", condition_type: "block_speed", allowed_keys: ["a", "d", "space", "s", "left", "right", "q", "e", "down"], highlight: "block" },
  { step: 8, text: "「↑」キーでハードドロップ", touch_text: "右パネルを真上にはらってハードドロップ", condition_type: "hard_drop", allowed_keys: ["a", "d", "space", "s", "left", "right", "q", "e", "down", "up"], highlight: "block" },
  { step: 9, text: "ラインを埋めて消してみましょう", condition_type: "line_clear", allowed_keys: ["all"], highlight: "none" },
  { step: 10, text: "「W」キーでコンボブロックを使用", touch_text: "「コンボ」ボタンでコンボブロックを使用", condition_type: "combo_use", allowed_keys: ["all"], highlight: "none" },
  { step: 11, text: "ビームを避けましょう", condition_type: "beam_evade", allowed_keys: ["all"], highlight: "warning" },
  { step: 12, text: "チュートリアル完了！\n100Fまで登ってみましょう", condition_type: "wait_input", allowed_keys: ["f"], highlight: "none" }
];
