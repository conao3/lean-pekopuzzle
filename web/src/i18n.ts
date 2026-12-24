import type { ClearStyle } from "./generator.ts";

export type Lang = "ja" | "en";
export type RelationKind = "diag" | "ortho" | "row" | "col" | "region";

export interface HintStrings {
  highlightedCell: (coord: string) => string;
  highlightedCells: (count: number) => string;
  regionGroup: (name: string | undefined, idx: number) => string;
  box2Group: (tl: string, br: string) => string;
  joinList: (items: string[]) => string;
  legendExclude: string;
  legendPlace: string;
  mistake: (here: string) => { tag: string; message: string; applyLabel: string };
  relation: (kind: RelationKind, regionName?: string) => string;
  forced: (group: string | undefined, target: string) => { tag: string; message: string; applyLabel: string };
  conflict: (fromCoord: string, rel: string, target: string, count: number) => { tag: string; message: string; applyLabel: string };
  lockedLine: (g1: string | undefined, g2: string | undefined, target: string, count: number) => { tag: string; message: string; applyLabel: string };
  touching: (group: string | undefined, target: string, count: number) => { tag: string; message: string; applyLabel: string };
  commonConflict: (group: string | undefined, target: string, count: number) => { tag: string; message: string; applyLabel: string };
  hallGroup: (s1: string, s2: string, groupCount: number, target: string, targetCount: number) => { tag: string; message: string; applyLabel: string };
  mixedHall: (s1: string, s2: string, groupCount: number, target: string, targetCount: number) => { tag: string; message: string; applyLabel: string };
}

function joinListEn(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export const LANG_STORAGE_NAME = "lean-pekopuzzle-lang-v1";

const EN_COL_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I"] as const;
const JA_COL_LABELS = ["9", "8", "7", "6", "5", "4", "3", "2", "1"] as const;
const JA_ROW_LABELS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"] as const;
const EN_ROW_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function detectInitialLang(): Lang {
  try {
    const param = new URLSearchParams(window.location.search).get("lang");
    if (param === "en" || param === "ja") return param;
  } catch {
    // ignore URL parsing issues
  }
  try {
    const saved = localStorage.getItem(LANG_STORAGE_NAME);
    if (saved === "en" || saved === "ja") return saved;
  } catch {
    // ignore storage errors
  }
  try {
    const nav = (navigator.language || "ja").toLowerCase();
    return nav.startsWith("ja") ? "ja" : "en";
  } catch {
    return "ja";
  }
}

export function getCoordHeaders(lang: Lang): { cols: readonly string[]; rows: readonly string[] } {
  return lang === "en"
    ? { cols: EN_COL_LETTERS, rows: EN_ROW_LABELS }
    : { cols: JA_COL_LABELS, rows: JA_ROW_LABELS };
}

export function formatCoordForLang(r: number, c: number, n: number, lang: Lang): string {
  if (lang === "en") {
    const col = EN_COL_LETTERS[c] ?? String(c + 1);
    return `${col}${r + 1}`;
  }
  const suji = String(n - c);
  const dan = JA_ROW_LABELS[r] ?? String(r + 1);
  return `${suji}${dan}`;
}

export function formatColLabel(c: number, n: number, lang: Lang): string {
  if (lang === "en") {
    return `column ${EN_COL_LETTERS[c] ?? String(c + 1)}`;
  }
  return `${n - c}筋`;
}

export function formatRowLabel(r: number, lang: Lang): string {
  if (lang === "en") {
    return `row ${r + 1}`;
  }
  return `${JA_ROW_LABELS[r] ?? String(r + 1)}段`;
}

export interface ExplainStrings {
  markPlace: string;
  markExclude: string;
  legendExclude: string;
  legendPlace: string;
  legendChain: string;
  directTag: (ruleTag: string) => string;
  directMessage: (coord: string, mark: string, detail: string) => string;
  chainTag: string;
  chainMessage: (coord: string, mark: string, stepCount: number) => string;
  mistake: (coord: string) => { tag: string; message: string; removeLabel: string };
  undetermined: (coord: string, mark: string) => { tag: string; message: string };
}

export interface UiStrings {
  pageTitle: string;
  headerTitle: string;
  retryTitle: string;
  undoTitle: string;
  redoTitle: string;
  helpTitle: string;
  menuTitle: string;
  remainingAria: string;
  statusLabelPrefix: string;
  remainingCount: (n: number) => string;
  livesAria: string;
  scoreTitle: string;
  scoreAria: string;
  diffAria: string;
  boardAria: string;
  cellLabel: (coord: string, region: number, mark: "empty" | "placed" | "x" | "revealed") => string;
  clearShareBtn: string;
  clearShareCopiedBtn: string;
  sharePuzzleBtn: string;
  shareCopiedToast: string;
  shareCopyFailedToast: string;
  shareInvalidToast: string;
  shareText: (diffLabel: string, level: number) => string;
  shareClearedText: (
    diffLabel: string,
    level: number,
    timeStr: string,
    clearStyle?: ClearStyle,
  ) => string;
  statusSharedPuzzle: (diffLabel: string, level: number) => string;
  loadingBoard: string;
  loadingDiff: (label: string) => string;
  rulesAria: string;
  ruleColor: string;
  ruleLine: string;
  ruleNoTouch: string;
  hintBtn: string;
  hintLimit: string;
  hintSearching: string;
  hintUnavailable: (maxLevel: number) => string;
  explainLastBtn: string;
  explainLastTitle: string;
  explainSearching: string;
  newPuzzleBtn: string;
  hintCloseBtn: string;
  statusPlaying: string;
  autoAssistTitle: string;
  autoAssistButtonTitle: string;
  autoAssistOff: string;
  autoAssistExcludeOnly: string;
  autoAssistPlaceOnly: string;
  autoAssistBoth: string;
  autoExcludeLabel: string;
  autoExcludeDesc: string;
  autoPlaceLabel: string;
  autoPlaceDesc: string;
  autoPlaceFirstLabel: string;
  autoPlaceChainLabel: (chain: number) => string;
  statusSweeping: string;
  statusCleared: string;
  statusClearedPekoraOnly: string;
  statusClearedXOnly: string;
  clearStyleChip: { pekoraOnly: string; xOnly: string };
  statusGameOver: string;
  nextPuzzleBtn: string;
  retryBtn: string;
  footerAbout: string;
  footerBlog: string;
  footerSites: string;
  footerGithub: string;
  aboutGithubLabel: string;
  aboutSitesLabel: string;
  aboutPortfolioLabel: string;
  aboutAuthorLinksAria: string;
  portfolioUrl: string;
  menuGithubLabel: string;
  hallProofLinkLabel: string;
  proofGithubLabel: string;
  blogUrl: string;
  footerLangToggle: string;
  tutorialTitle: string;
  tutorialItems: { mark: string; cls: string; html: string }[];
  tutorialNote: string;
  tutorialStartBtn: string;
  menuLangLabel: string;
  menuThemeLabel: (themeLabel: string) => string;
  menuPatternLabel: (on: boolean) => string;
  menuProofBtn: string;
  menuAboutBtn: string;
  closeBtn: string;
  aboutTitle: string;
  aboutP1: string;
  aboutP2Html: string;
  aboutP3: string;
  statsCleared: string;
  statsStreak: string;
  statsBestStreak: string;
  statsNextRank: (remain: number) => string;
  statsMaxRank: string;
  statsLevelsTitle: string;
  statsLvLabels: [string, string, string, string, string];
  statsLvCount: (n: number) => string;
  openLogicGuideBtn: string;
  statsNote: string;
  exportBtn: string;
  importBtn: string;
  importDone: string;
  importInvalid: string;
  importFailed: string;
  confirmImportTitle: string;
  confirmImportText: (currentPoints: number, importedPoints: number) => string;
  confirmImportOk: string;
  confirmImportCancel: string;
  saveWarning: string;
  guideTitle: string;
  guideIntro: string;
  guideSections: {
    badge: string;
    pts: string;
    descHtml: string;
  }[];
  hallTitle: string;
  hallTextHtml: string;
  guideBackBtn: string;
  guideBackTutorialBtn: string;
  confirmDefaultText: string;
  confirmSwitchTitle: (label: string) => string;
  confirmSwitchOk: string;
  confirmNewTitle: string;
  confirmNewOk: string;
  confirmRetryTitle: string;
  confirmRetryText: string;
  confirmRetryOk: string;
  confirmCancelBtn: string;
  proofTitle: string;
  proofSummary: (diffLabel: string, steps: number) => string;
  clearBonusLine: (total: number, parts: string[]) => string;
  remainingCellsPart: (pts: number) => string;
  themeLabels: { pastel: string; cud: string };
  difficultyLabels: { peko: string; easy: string; normal: string; hard: string; pekora: string };
  regionNames: { pastel: readonly string[]; cud: readonly string[] };
  rankTitles: readonly string[];
  moveLabels: {
    exclude: { 2: string; 3: string; 4: string; 5: string };
    place: { 1: string; 2: string; 3: string; 4: string; 5: string };
  };
  clearBonus: {
    base: (pts: number) => string;
    noMiss: string;
    noHint: string;
    pekoraOnly: (pts: number) => string;
    xOnly: (pts: number) => string;
  };
  hints: HintStrings;
  explain: ExplainStrings;
}

export const UI_STRINGS: Record<Lang, UiStrings> = {
  ja: {
    pageTitle: "ぺこらを探せ | ひらめき不要のロジックパズル",
    headerTitle: "ぺこらを探せ",
    retryTitle: "最初からやり直す",
    undoTitle: "1手戻す (Z)",
    redoTitle: "1手やり直す (Y または Shift+Z)",
    helpTitle: "遊び方",
    menuTitle: "メニュー",
    remainingAria: "残りのぺこら",
    statusLabelPrefix: "あと",
    remainingCount: (n) => `${n}人`,
    livesAria: "残りライフ",
    scoreTitle: "論理ポイントとランクを見る",
    scoreAria: "累計論理ポイント",
    diffAria: "難易度",
    boardAria: "パズル盤面",
    cellLabel: (coord, region, mark) =>
      `${coord}, エリア${region}, ${({ empty: "空き", placed: "ぺこら", x: "バツ", revealed: "正解のぺこら" })[mark]}`,
    clearShareBtn: "シェア",
    clearShareCopiedBtn: "コピー済み",
    sharePuzzleBtn: "この問題をシェア",
    shareCopiedToast: "共有 URL をコピーしました",
    shareCopyFailedToast: "コピーに失敗しました",
    shareInvalidToast: "共有リンクを読み込めませんでした",
    shareText: (diffLabel, level) => `ぺこらを探せ (${diffLabel} Lv${level}) に挑戦しよう！`,
    shareClearedText: (diffLabel, level, timeStr, clearStyle) =>
      `${clearStyle === "pekora-only" ? "【ぺこらのみ】" : clearStyle === "x-only" ? "【×のみ】" : ""}ぺこらを探せ (${diffLabel} Lv${level}) を ${timeStr} でクリアしました！同じ問題に挑戦しよう！`,
    statusSharedPuzzle: (diffLabel, level) => `共有された問題 (${diffLabel} Lv${level})`,
    loadingBoard: "問題を用意しています…",
    loadingDiff: (label) => `${label}の問題を用意しています…`,
    rulesAria: "ルール",
    ruleColor: "色ごとに1人",
    ruleLine: "縦と横に1人",
    ruleNoTouch: "隣り合わない",
    hintBtn: "ヒント",
    hintLimit: "ヒントの上限",
    hintSearching: "ヒントを探しています…",
    hintUnavailable: (level) => level < 5
      ? `Lv${level} 以下で使えるヒントはありません。上限を上げてみてください。`
      : "今の盤面で使えるヒントはありません。",
    explainLastBtn: "直前の根拠",
    explainLastTitle: "直前に開けた1手の論理根拠を逆推論 (E)",
    explainSearching: "根拠を探しています…",
    newPuzzleBtn: "新しい問題",
    hintCloseBtn: "閉じる",
    statusPlaying: "タップで ×、ダブルタップでぺこら",
    autoAssistTitle: "自動アシスト",
    autoAssistButtonTitle: "自動×と自動ぺこらの設定",
    autoAssistOff: "自動: オフ",
    autoAssistExcludeOnly: "自動×",
    autoAssistPlaceOnly: "自動ぺこら",
    autoAssistBoth: "自動× + ぺこら",
    autoExcludeLabel: "自動×",
    autoExcludeDesc: "ぺこらの段、筋、色、周囲8マスを×にする",
    autoPlaceLabel: "自動ぺこら",
    autoPlaceDesc: "基本ルールだけで決まるぺこらを順に置く",
    autoPlaceFirstLabel: "基本確定",
    autoPlaceChainLabel: (chain) => `${chain}連鎖!`,
    statusSweeping: "✨ クリア！残りマスを集計中…",
    statusCleared: "🎉 クリア！ぺこらを全員見つけました！",
    statusClearedPekoraOnly: "ぺこらのみで全9人を発見!",
    statusClearedXOnly: "×のみで全9人を発見!",
    clearStyleChip: { pekoraOnly: "ぺこらのみ達成!", xOnly: "×のみ達成!" },
    statusGameOver: "惜しい！点線のマスにぺこらがいました",
    nextPuzzleBtn: "次の問題へ",
    retryBtn: "もう一度",
    footerAbout: "このゲームについて（非公式ファンメイド）",
    footerBlog: "解説ブログ",
    footerSites: "他のツール",
    footerGithub: "Lean 4 証明 / GitHub",
    aboutGithubLabel: "Lean 4 証明コードを見る (GitHub)",
    aboutSitesLabel: "公開ツール一覧",
    aboutPortfolioLabel: "ポートフォリオ",
    aboutAuthorLinksAria: "作者のリンク",
    portfolioUrl: "https://s.conao3.com/ja/portfolio/",
    menuGithubLabel: "Lean 4 証明コードを見る (GitHub)",
    hallProofLinkLabel: "Lean 4 の証明を見る (GitHub)",
    proofGithubLabel: "Lean 4 の証明を見る (GitHub)",
    blogUrl: "https://s.conao3.com/blog/2026/2ce74f",
    footerLangToggle: "English",
    tutorialTitle: "遊び方",
    tutorialItems: [
      {
        mark: "ルール",
        cls: "rule",
        html: "どの段、筋、色エリアにも、ぺこらは <strong>1人だけ</strong>。ぺこら同士は斜めも含めて <strong>隣り合いません</strong>。",
      },
      {
        mark: "×",
        cls: "x",
        html: "<strong>タップ</strong> で「ここにはいない」の × を付けます。なぞるとまとめて付けられます。",
      },
      {
        mark: "ぺこら",
        cls: "peko",
        html: "<strong>ダブルタップ</strong>（PC は右クリックでも）で、ぺこらを置きます。",
      },
      {
        mark: "キー",
        cls: "rule",
        html: "矢印キーで移動し、スペースで ×、Enter でぺこらを置きます。",
      },
      {
        mark: "ライフ",
        cls: "life",
        html: "置く場所を間違えると、にんじんが1本減ります。3本なくなると終了です。",
      },
    ],
    tutorialNote: "どの問題も、当てずっぽうなしで解けます。迷ったら「ヒント」を使ってください。",
    tutorialStartBtn: "始める",
    menuLangLabel: "言語 / Language：日本語",
    menuThemeLabel: (themeLabel) => `色のテーマ：${themeLabel}`,
    menuPatternLabel: (on) => `模様表示：${on ? "オン" : "オフ"}`,
    menuProofBtn: "この問題の解き筋を見る",
    menuAboutBtn: "このゲームについて",
    closeBtn: "閉じる",
    aboutTitle: "このゲームについて",
    aboutP1: "「ぺこらを探せ」は、ファンが作った非公式のロジックパズルです。無料かつ広告なしで遊べます。",
    aboutP2Html:
      'カバー株式会社の <a href="https://hololivepro.com/terms/" target="_blank" rel="noopener noreferrer">ホロライブプロダクション 二次創作ガイドライン</a> に沿って制作しています。イラストはすべてベクター SVG です。先行するファンパズル作品に敬意を込めて。',
    aboutP3:
      "問題を解くエンジンは Lean 4 で証明し、leanfran で TypeScript にしてそのままブラウザで動かしています。だから、どの問題も論理だけで必ず解けて、答えは1つだけです。",
    statsCleared: "クリア数",
    statsStreak: "連続クリア",
    statsBestStreak: "最高連続",
    statsNextRank: (remain) => `次のランクまであと ${remain}pt`,
    statsMaxRank: "最高ランク達成！",
    statsLevelsTitle: "使った論理のレベル（タップで解説）",
    statsLvLabels: [
      "Lv1 基本",
      "Lv2 絞り込み",
      "Lv3 共通干渉",
      "Lv4 Hall 理論",
      "Lv5 混合 Hall",
    ],
    statsLvCount: (n) => `${n}回`,
    openLogicGuideBtn: "論理の例と Hall 理論を見る",
    statsNote:
      "高度な論理を使うほど高ポイント。最後まで開かずに残したマスはクリア時に 1 マス +10pt、ノーミスやノーヒントでもボーナスが付きます。",
    exportBtn: "成績と設定を保存する (JSON)",
    importBtn: "成績と設定を復元する (JSON)",
    importDone: "成績と設定を復元しました。",
    importInvalid: "このファイルは復元できません。このゲームで保存した JSON ファイルを選んでください。",
    importFailed: "成績を保存できなかったため、復元を中止しました。",
    confirmImportTitle: "今より低い成績に戻しますか？",
    confirmImportText: (current, imported) =>
      `今の成績（${current}pt）をバックアップの成績（${imported}pt）で置き換えます。クリア数やレベル別の回数も置き換わり、元に戻せません。`,
    confirmImportOk: "置き換える",
    confirmImportCancel: "今の成績を残す",
    saveWarning: "成績や設定を保存できません。ページを閉じる前に、★から記録をダウンロードしてください。",
    guideTitle: "論理のテクニック図鑑",
    guideIntro:
      "各難易度では、その最大レベルの論理が必ず1回以上登場します。自力で使うとレベルに応じた論理ポイントが貯まります。",
    guideSections: [
      {
        badge: "Lv1 基本",
        pts: "× +1pt / 確定 +5pt",
        descHtml:
          "ぺこらを置いた段、筋、色エリア、周囲8マスに × を付けます。エリアや段、筋で空きが <strong>1マスだけ</strong> になったら確定です。",
      },
      {
        badge: "Lv2 絞り込み",
        pts: "× +5pt / 先読み +15pt",
        descHtml:
          "ある色エリアの空きマスがすべて <strong>同じ段（または筋）</strong> にあるとき、その段のぺこらは必ずその色に入ります。よって同じ段の他色は × にできます。",
      },
      {
        badge: "Lv3 共通干渉",
        pts: "× +15pt / 先読み +30pt",
        descHtml:
          "ある色エリアの候補（○）の <strong>どれを選んでも干渉するマス</strong>（すべてに隣り合うマスや、段と筋の交点など）には置けません。そこに置くとそのエリアにぺこらが1人も置けなくなるため × です。",
      },
      {
        badge: "Lv4 Hall 理論",
        pts: "× +40pt / 一撃 +60pt",
        descHtml:
          "<strong>2つの色エリア</strong> の候補が <strong>2つの段</strong> だけに収まっているとき、その2人で2段が満員になります。よって同じ2段の他色はまとめて × にできます（3色×3段なども同様）。",
      },
      {
        badge: "Lv5 混合 Hall（2×2 枠込み）",
        pts: "× +70pt / 一撃 +100pt",
        descHtml:
          "2×2 の4マスにもぺこらは <strong>最大1人</strong> しか入れません。2つの色エリアの候補が「1つの段 + 1つの2×2枠」など <strong>定員1の枠2つ</strong> に収まれば満員になり、枠内の他色をすべて × にできます。",
      },
    ],
    hallTitle: "Hall（ホール）とは？",
    hallTextHtml:
      "数学の <strong>ホールの結婚定理（Hall's Marriage Theorem）</strong> に由来する考え方です。「k 個のグループに 1 人ずつ選ぶとき、もし全員の候補が k 個の枠に収まっていたら、その k 枠は完全に埋まり他のグループは入れない」という鳩の巣の原理の応用で、パズルで仮定法なしに難問を解く切り札になります。",
    guideBackBtn: "論理ポイントへ戻る",
    guideBackTutorialBtn: "遊び方へ戻る",
    confirmDefaultText: "途中の盤面はリセットされます。累計ポイントはそのまま残ります。",
    confirmSwitchTitle: (label) => `「${label}」に変えますか？`,
    confirmSwitchOk: "変える",
    confirmNewTitle: "新しい問題にしますか？",
    confirmNewOk: "新しい問題へ",
    confirmRetryTitle: "最初からやり直しますか？",
    confirmRetryText: "今置いた × やぺこらはリセットされます。累計ポイントはそのまま残ります。",
    confirmRetryOk: "やり直す",
    confirmCancelBtn: "このまま続ける",
    proofTitle: "この問題の解き筋",
    proofSummary: (diffLabel, steps) =>
      `${diffLabel}（全 ${steps} ステップ）。Lean 4 で検証した、当てずっぽうなしの解き筋です。`,
    clearBonusLine: (total, parts) => `合計 +${total}pt（${parts.join("、")}）`,
    remainingCellsPart: (pts) => `残りマス +${pts}`,
    themeLabels: {
      pastel: "パステル",
      cud: "色覚サポート（CUD）",
    },
    difficultyLabels: {
      peko: "ぺこ",
      easy: "簡単",
      normal: "普通",
      hard: "難しい",
      pekora: "ぺこ難",
    },
    regionNames: {
      pastel: ["赤", "オレンジ", "黄色", "黄緑", "緑", "水色", "青紫", "紫", "ピンク"],
      cud: ["赤", "オレンジ", "黄色", "緑", "水色", "青", "紫", "ピンク", "クリーム"],
    },
    rankTitles: [
      "見習い野うさぎ",
      "論理うさぎ",
      "推理うさぎ",
      "領域マスター",
      "Hall の達人",
      "証明王ぺこら",
    ],
    moveLabels: {
      exclude: { 2: "絞り込み", 3: "共通干渉!", 4: "Hall 理論!!", 5: "混合 Hall!!!" },
      place: {
        1: "確定!",
        2: "Lv2 先読み!",
        3: "Lv3 先読み!!",
        4: "Hall 一撃!!",
        5: "混合 Hall 一撃!!!",
      },
    },
    clearBonus: {
      base: (pts) => `クリア +${pts}`,
      noMiss: "ノーミス +15",
      noHint: "ノーヒント +15",
      pekoraOnly: (pts) => `ぺこらのみ +${pts}`,
      xOnly: (pts) => `×のみ +${pts}`,
    },
    hints: {
      highlightedCell: (coord) => `赤い枠のマス（${coord}）`,
      highlightedCells: (count) => `赤い × の ${count}マス`,
      regionGroup: (name, idx) => (name ? `${name}エリア` : `エリア${idx + 1}`),
      box2Group: (tl, br) => `2×2枠（${tl}〜${br}）`,
      joinList: (items) => items.join("、"),
      legendExclude: "青枠: 根拠 / 赤×: 消せるマス",
      legendPlace: "オレンジ枠: 確定マス",
      mistake: (here) => ({
        tag: "見直し",
        message: `${here}の × を外してください。ここにはぺこらがいます。`,
        applyLabel: "× を外す",
      }),
      relation: (kind, regionName) => {
        if (kind === "diag") return "の斜め隣";
        if (kind === "ortho") return "のすぐ隣";
        if (kind === "row") return "と同じ段";
        if (kind === "col") return "と同じ筋";
        return regionName ? `と同じ${regionName}エリア` : "と同じエリア";
      },
      forced: (group, target) => ({
        tag: "ここで確定",
        message: `${group ?? "このエリア"}で空いているのは、${target}だけです。ここにぺこらがいます。`,
        applyLabel: "ぺこらを置く",
      }),
      conflict: (fromCoord, rel, target, count) => ({
        tag: "ぺこらの周囲",
        message:
          count > 1
            ? `${fromCoord} のぺこらと同じ段、筋、エリア、または周囲にある${target}には置けません。`
            : `${fromCoord} のぺこら${rel}なので、${target}には置けません。`,
        applyLabel: count > 1 ? `${count}マスに × を付ける` : "× を付ける",
      }),
      lockedLine: (g1, g2, target, count) => ({
        tag: "絞り込み",
        message: `${g1 ?? ""}のぺこら（青枠）は必ず${g2 ?? ""}のどこかに入ります。そのため、青枠の外にある${target}には置けません。`,
        applyLabel: count > 1 ? `${count}マスに × を付ける` : "× を付ける",
      }),
      touching: (group, target, count) => ({
        tag: "隣り合い",
        message: `${target}に置くと、${group ?? "あるエリア"}（青枠）で置けるマスがなくなります。そのためここには置けません。`,
        applyLabel: count > 1 ? `${count}マスに × を付ける` : "× を付ける",
      }),
      commonConflict: (group, target, count) => ({
        tag: "共通干渉",
        message: `${group ?? "あるエリア"}のぺこら（青枠）がどのマスにいても、${target}と干渉します（同じ段、筋、エリア、または隣り合い）。そのためここには置けません。`,
        applyLabel: count > 1 ? `${count}マスに × を付ける` : "× を付ける",
      }),
      hallGroup: (s1, s2, groupCount, target, targetCount) => ({
        tag: "Hall 理論",
        message: `${s1}のぺこら${groupCount}人（青枠）は、すべて${s2}の中に入ります。これで満員になるため、青枠の外にある${target}には置けません。`,
        applyLabel: targetCount > 1 ? `${targetCount}マスに × を付ける` : "× を付ける",
      }),
      mixedHall: (s1, s2, groupCount, target, targetCount) => ({
        tag: "混合 Hall",
        message: `${s1}のぺこら${groupCount}人（青枠）は、すべて${s2}（各定員1）の中に収まります。これで満員になるため、青枠の外にある${target}には置けません。`,
        applyLabel: targetCount > 1 ? `${targetCount}マスに × を付ける` : "× を付ける",
      }),
    },
    explain: {
      markPlace: "ぺこら配置",
      markExclude: "×",
      legendExclude: "青枠: 根拠 / 赤枠: 対象マス",
      legendPlace: "オレンジ枠: 対象マス",
      legendChain: "青枠: 根拠 / 赤と橙の枠: 各手順の対象",
      directTag: (ruleTag) => `逆推論: ${ruleTag}`,
      directMessage: (coord, mark, detail) => `直前の ${coord}（${mark}）の根拠：${detail}`,
      chainTag: "逆推論: 先読み",
      chainMessage: (coord, mark, stepCount) =>
        `直前の ${coord}（${mark}）は、直前の盤面から次の ${stepCount} ステップで導けます（各手順をタップすると根拠マスを強調表示します）。`,
      mistake: (coord) => ({
        tag: "逆推論: 見直し",
        message: `直前の ${coord} には実はぺこらがいます。ここの × は外す必要があります。`,
        removeLabel: "× を外す",
      }),
      undetermined: (coord, mark) => ({
        tag: "逆推論: 未確定",
        message: `直前の ${coord}（${mark}）は、その時点で見えていた × とぺこらだけでは Lv1〜Lv5 の論理から直接導けませんでした。別の手がかりを先に埋めると根拠が見えてきます。`,
      }),
    },
  },
  en: {
    pageTitle: "Find Pekora | Guess-Free Logic Puzzle",
    headerTitle: "Find Pekora",
    retryTitle: "Restart puzzle",
    undoTitle: "Undo (Z)",
    redoTitle: "Redo (Y or Shift+Z)",
    helpTitle: "How to play",
    menuTitle: "Menu",
    remainingAria: "Remaining Pekoras",
    statusLabelPrefix: "",
    remainingCount: (n) => `${n} left`,
    livesAria: "Remaining lives",
    scoreTitle: "View logic points and rank",
    scoreAria: "Total logic points",
    diffAria: "Difficulty",
    boardAria: "Puzzle board",
    cellLabel: (coord, region, mark) =>
      `${coord}, Region ${region}, ${({ empty: "empty", placed: "Pekora", x: "cross", revealed: "revealed Pekora" })[mark]}`,
    clearShareBtn: "Share",
    clearShareCopiedBtn: "Copied",
    sharePuzzleBtn: "Share This Puzzle",
    shareCopiedToast: "Share link copied!",
    shareCopyFailedToast: "Could not copy link",
    shareInvalidToast: "Could not load shared puzzle link",
    shareText: (diffLabel, level) => `Try this Find Pekora puzzle (${diffLabel} Lv${level})!`,
    shareClearedText: (diffLabel, level, timeStr, clearStyle) =>
      `${clearStyle === "pekora-only" ? "[Pekora Only] " : clearStyle === "x-only" ? "[× Only] " : ""}Cleared Find Pekora (${diffLabel} Lv${level}) in ${timeStr}! Try this same puzzle!`,
    statusSharedPuzzle: (diffLabel, level) => `Shared puzzle (${diffLabel} Lv${level})`,
    loadingBoard: "Preparing puzzle...",
    loadingDiff: (label) => `Preparing ${label} puzzle...`,
    rulesAria: "Rules",
    ruleColor: "1 per color",
    ruleLine: "1 per row & col",
    ruleNoTouch: "No touching",
    hintBtn: "Hint",
    hintLimit: "Hint limit",
    hintSearching: "Looking for a hint...",
    hintUnavailable: (level) => level < 5
      ? `No hint is available at Lv${level} or below. Try raising the limit.`
      : "No hint is available on this board right now.",
    explainLastBtn: "Explain Last",
    explainLastTitle: "Reverse-infer why your last move works (E)",
    explainSearching: "Analyzing your last move...",
    newPuzzleBtn: "New Puzzle",
    hintCloseBtn: "Close",
    statusPlaying: "Tap for ×, double-tap for Pekora",
    autoAssistTitle: "Auto assist",
    autoAssistButtonTitle: "Auto × and Auto Pekora settings",
    autoAssistOff: "Auto: Off",
    autoAssistExcludeOnly: "Auto ×",
    autoAssistPlaceOnly: "Auto Pekora",
    autoAssistBoth: "Auto × + Pekora",
    autoExcludeLabel: "Auto ×",
    autoExcludeDesc: "Marks × on each Pekora's row, column, color, and neighbors",
    autoPlaceLabel: "Auto Pekora",
    autoPlaceDesc: "Places Pekoras forced by the basic rules, one at a time",
    autoPlaceFirstLabel: "Forced",
    autoPlaceChainLabel: (chain) => `Chain ×${chain}`,
    statusSweeping: "✨ Cleared! Counting remaining cells...",
    statusCleared: "🎉 Cleared! You found every Pekora!",
    statusClearedPekoraOnly: "Cleared with Pekora only!",
    statusClearedXOnly: "Cleared with × only!",
    clearStyleChip: { pekoraOnly: "Pekora Only Clear!", xOnly: "× Only Clear!" },
    statusGameOver: "So close! Pekora was in the dashed cells.",
    nextPuzzleBtn: "Next Puzzle",
    retryBtn: "Try Again",
    footerAbout: "About (Unofficial Fan-Made)",
    footerBlog: "Blog",
    footerSites: "More Tools",
    footerGithub: "Lean 4 Proof / GitHub",
    aboutGithubLabel: "Lean 4 Proofs & Code (GitHub)",
    aboutSitesLabel: "More Tools",
    aboutPortfolioLabel: "Portfolio",
    aboutAuthorLinksAria: "Author links",
    portfolioUrl: "https://s.conao3.com/en/portfolio/",
    menuGithubLabel: "Lean 4 Proofs & Code (GitHub)",
    hallProofLinkLabel: "Inspect Lean 4 Proof (GitHub)",
    proofGithubLabel: "Inspect Lean 4 Proof (GitHub)",
    blogUrl: "https://s.conao3.com/blog/2026/968559",
    footerLangToggle: "日本語",
    tutorialTitle: "How to Play",
    tutorialItems: [
      {
        mark: "Rules",
        cls: "rule",
        html: "Place <strong>exactly 1 Pekora</strong> in every row, column, and color region. Pekoras <strong>cannot touch</strong>, even diagonally.",
      },
      {
        mark: "×",
        cls: "x",
        html: "<strong>Tap</strong> to mark × where Pekora cannot be. Drag across cells to mark or clear multiple at once.",
      },
      {
        mark: "Place",
        cls: "peko",
        html: "<strong>Double-tap</strong> (or right-click on desktop) to place Pekora.",
      },
      {
        mark: "Keys",
        cls: "rule",
        html: "Use arrow keys to move, Space to mark × and Enter to place Pekora.",
      },
      {
        mark: "Lives",
        cls: "life",
        html: "A wrong placement costs 1 carrot. Losing all 3 carrots ends the puzzle.",
      },
    ],
    tutorialNote: "Every puzzle has a unique, guess-free logical solution. Use Hint whenever you get stuck.",
    tutorialStartBtn: "Start",
    menuLangLabel: "Language / 言語: English",
    menuThemeLabel: (themeLabel) => `Color Theme: ${themeLabel}`,
    menuPatternLabel: (on) => `Region Patterns: ${on ? "On" : "Off"}`,
    menuProofBtn: "View Proof Log",
    menuAboutBtn: "About This Game",
    closeBtn: "Close",
    aboutTitle: "About This Game",
    aboutP1: "Find Pekora is an unofficial fan-made logic puzzle. It is completely free and ad-free.",
    aboutP2Html:
      'Created in accordance with Cover Corp.\'s <a href="https://hololivepro.com/en/terms/" target="_blank" rel="noopener noreferrer">hololive production Derivative Works Guidelines</a>. All icons are vector SVGs. Made with respect for prior fan-made puzzle games.',
    aboutP3:
      "The deduction engine is formally proved in Lean 4 and compiled to browser TypeScript via leanfran, guaranteeing every board has a unique solution with zero guessing.",
    statsCleared: "Cleared",
    statsStreak: "Streak",
    statsBestStreak: "Best",
    statsNextRank: (remain) => `${remain}pt to next rank`,
    statsMaxRank: "Top rank achieved!",
    statsLevelsTitle: "Deduction Levels Used (tap for guide)",
    statsLvLabels: [
      "Lv1 Basic",
      "Lv2 Locked Line",
      "Lv3 Common Conflict",
      "Lv4 Hall's Theorem",
      "Lv5 Mixed Hall",
    ],
    statsLvCount: (n) => `${n}`,
    openLogicGuideBtn: "Logic Guide & Hall's Theorem",
    statsNote:
      "Higher-level deductions earn more points. Unopened cells left at clear award +10pt each, plus bonuses for no misses and no hints.",
    exportBtn: "Download scores and settings (JSON)",
    importBtn: "Restore scores and settings (JSON)",
    importDone: "Scores and settings restored.",
    importInvalid: "This file cannot be restored. Choose a JSON file downloaded from this game.",
    importFailed: "The scores could not be saved, so nothing was restored.",
    confirmImportTitle: "Restore lower scores?",
    confirmImportText: (current, imported) =>
      `Your current record (${current}pt) will be replaced by the backup (${imported}pt), including clears and level counts. This cannot be undone.`,
    confirmImportOk: "Replace",
    confirmImportCancel: "Keep Current Scores",
    saveWarning: "Scores or settings could not be saved. Download your records from ★ before closing this page.",
    guideTitle: "Logic Technique Guide",
    guideIntro:
      "Each difficulty guarantees its maximum logic level appears at least once. Solving moves on your own earns points by level.",
    guideSections: [
      {
        badge: "Lv1 Basic",
        pts: "× +1pt / Forced +5pt",
        descHtml:
          "Mark × on the same row, column, color region, and 8 surrounding cells of a placed Pekora. When a region, row, or column has <strong>1 open cell left</strong>, Pekora goes there.",
      },
      {
        badge: "Lv2 Locked Line",
        pts: "× +5pt / Read +15pt",
        descHtml:
          "When all open cells of a color region lie in <strong>the same row (or column)</strong>, that row's Pekora must be in that region. Mark × on all other colors in that row.",
      },
      {
        badge: "Lv3 Common Conflict",
        pts: "× +15pt / Read +30pt",
        descHtml:
          "Any cell that <strong>conflicts with every remaining candidate (○)</strong> of a group (by touching all of them, or via a mix of row, column, region, and touching) cannot hold Pekora, because placing there leaves that group with zero valid cells.",
      },
      {
        badge: "Lv4 Hall's Theorem",
        pts: "× +40pt / Strike +60pt",
        descHtml:
          "When <strong>2 color regions</strong> fit inside just <strong>2 rows</strong>, those 2 regions fill both rows completely. Mark × on all other colors in those 2 rows (and likewise for 3x3 or larger).",
      },
      {
        badge: "Lv5 Mixed Hall (with 2×2 Box)",
        pts: "× +70pt / Strike +100pt",
        descHtml:
          "Any 2×2 box holds <strong>at most 1 Pekora</strong>. When 2 color regions fit inside <strong>2 capacity-1 slots</strong> (such as 1 row + 1 2×2 box), both slots are saturated and every other color inside them is ×.",
      },
    ],
    hallTitle: "What is Hall's Theorem?",
    hallTextHtml:
      "Named after <strong>Hall's Marriage Theorem</strong> in mathematics: if k groups each need 1 spot and all their candidates lie within just k lines, those k lines are completely saturated and no other group can enter them. It solves tough boards cleanly without trial-and-error.",
    guideBackBtn: "Back to Logic Points",
    guideBackTutorialBtn: "Back to How to Play",
    confirmDefaultText: "Your progress on this board will be reset. Total points are kept.",
    confirmSwitchTitle: (label) => `Switch to ${label}?`,
    confirmSwitchOk: "Switch",
    confirmNewTitle: "Start a new puzzle?",
    confirmNewOk: "New Puzzle",
    confirmRetryTitle: "Restart from the beginning?",
    confirmRetryText: "All × marks and Pekoras on this board will be cleared. Total points are kept.",
    confirmRetryOk: "Restart",
    confirmCancelBtn: "Keep Playing",
    proofTitle: "Proof Log",
    proofSummary: (diffLabel, steps) =>
      `${diffLabel} (${steps} steps). Verified guess-free deduction path proved in Lean 4.`,
    clearBonusLine: (total, parts) => `Total +${total}pt (${parts.join(", ")})`,
    remainingCellsPart: (pts) => `Remaining +${pts}`,
    themeLabels: {
      pastel: "Pastel",
      cud: "Colorblind-Safe (CUD)",
    },
    difficultyLabels: {
      peko: "Peko",
      easy: "Easy",
      normal: "Normal",
      hard: "Hard",
      pekora: "Pekora",
    },
    regionNames: {
      pastel: ["Coral", "Apricot", "Yellow", "Lime", "Mint", "Sky Blue", "Periwinkle", "Lavender", "Pink"],
      cud: ["Red", "Orange", "Yellow", "Green", "Sky Blue", "Blue", "Purple", "Pink", "Ivory"],
    },
    rankTitles: [
      "Novice Nousagi",
      "Logic Bunny",
      "Deduction Scout",
      "Region Master",
      "Hall's Theorem Adept",
      "Grandmaster Pekora",
    ],
    moveLabels: {
      exclude: { 2: "Locked!", 3: "Common Conflict!", 4: "Hall's Theorem!!", 5: "Mixed Hall!!!" },
      place: {
        1: "Forced!",
        2: "Lv2 Read!",
        3: "Lv3 Read!!",
        4: "Hall's Theorem Strike!!",
        5: "Mixed Hall Strike!!!",
      },
    },
    clearBonus: {
      base: (pts) => `Clear +${pts}`,
      noMiss: "No miss +15",
      noHint: "No hint +15",
      pekoraOnly: (pts) => `Pekora Only +${pts}`,
      xOnly: (pts) => `× Only +${pts}`,
    },
    hints: {
      highlightedCell: (coord) => `the highlighted cell (${coord})`,
      highlightedCells: (count) => `the ${count} cells marked in red`,
      regionGroup: (name, idx) => (name ? `the ${name} region` : `region ${idx + 1}`),
      box2Group: (tl, br) => `the 2×2 box (${tl}-${br})`,
      joinList: joinListEn,
      legendExclude: "Blue: premise / Red ×: eliminate",
      legendPlace: "Orange: forced spot",
      mistake: (here) => ({
        tag: "Double Check",
        message: `Remove × from ${here}. Pekora actually belongs there.`,
        applyLabel: "Remove ×",
      }),
      relation: (kind, regionName) => {
        if (kind === "diag") return "diagonally adjacent to";
        if (kind === "ortho") return "directly next to";
        if (kind === "row") return "in the same row as";
        if (kind === "col") return "in the same column as";
        return regionName ? `in the same ${regionName} region as` : "in the same region as";
      },
      forced: (group, target) => ({
        tag: "Forced",
        message: `${group ? capitalize(group) : "This group"} has only ${target} left open. Pekora must go there.`,
        applyLabel: "Place Pekora",
      }),
      conflict: (fromCoord, rel, target, count) => ({
        tag: "Around Pekora",
        message:
          count > 1
            ? `${capitalize(target)} conflict with the Pekora at ${fromCoord} (same row, column, region, or neighbor), so they cannot have Pekora.`
            : `${capitalize(target)} is ${rel} the Pekora at ${fromCoord}, so it cannot have Pekora.`,
        applyLabel: count > 1 ? `Mark ${count} ×` : "Mark ×",
      }),
      lockedLine: (g1, g2, target, count) => {
        const a = g1 ?? "this group";
        const b = g2 ?? "that line";
        return {
          tag: "Locked Line",
          message: `Pekora in ${a} (blue) must be inside ${b}, so ${target} (outside ${a} in ${b}) can be marked ×.`,
          applyLabel: count > 1 ? `Mark ${count} ×` : "Mark ×",
        };
      },
      touching: (group, target, count) => ({
        tag: "Touching",
        message:
          count > 1
            ? `Placing Pekora in any of ${target} would touch every remaining cell in ${group ?? "a region"} (blue), leaving it with zero spots.`
            : `Placing Pekora at ${target} would touch every remaining cell in ${group ?? "a region"} (blue), leaving it with zero spots.`,
        applyLabel: count > 1 ? `Mark ${count} ×` : "Mark ×",
      }),
      commonConflict: (group, target, count) => ({
        tag: "Common Conflict",
        message: `Whichever remaining cell of ${group ?? "a region"} (blue) holds Pekora, it conflicts with ${target} (same row, column, region, or touching). So ${target} must be ×.`,
        applyLabel: count > 1 ? `Mark ${count} ×` : "Mark ×",
      }),
      hallGroup: (s1, s2, groupCount, target, targetCount) => ({
        tag: "Hall's Theorem",
        message: `All ${groupCount} Pekoras from ${s1} (blue) must fit inside ${s2}, filling them completely so ${target} must be ×.`,
        applyLabel: targetCount > 1 ? `Mark ${targetCount} ×` : "Mark ×",
      }),
      mixedHall: (s1, s2, groupCount, target, targetCount) => ({
        tag: "Mixed Hall",
        message: `All ${groupCount} Pekoras from ${s1} (blue) fit inside ${s2} (each holds at most 1), saturating them so ${target} must be ×.`,
        applyLabel: targetCount > 1 ? `Mark ${targetCount} ×` : "Mark ×",
      }),
    },
    explain: {
      markPlace: "Pekora",
      markExclude: "×",
      legendExclude: "Blue: premise / Red: target cell",
      legendPlace: "Orange: target cell",
      legendChain: "Blue: premise / Highlighted: step target",
      directTag: (ruleTag) => `Why: ${ruleTag}`,
      directMessage: (coord, mark, detail) => `Why ${coord} (${mark}) works: ${detail}`,
      chainTag: "Why: Lookahead",
      chainMessage: (coord, mark, stepCount) =>
        `Your last ${mark} at ${coord} follows in ${stepCount} steps from the previous board (tap a step to highlight its cells).`,
      mistake: (coord) => ({
        tag: "Why: Double Check",
        message: `Pekora actually belongs at ${coord}. You should remove this ×.`,
        removeLabel: "Remove ×",
      }),
      undetermined: (coord, mark) => ({
        tag: "Why: Not Deducible Yet",
        message: `Your last ${mark} at ${coord} could not yet be deduced by Lv1 through Lv5 logic from the marks visible at that moment. Fill in another clue first to uncover the chain.`,
      }),
    },
  },
};
