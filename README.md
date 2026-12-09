# lean-pekopuzzle | ぺこらを探せ

**Live Demo: https://pekopuzzle.conao3.com**

1-Star Star Battle（LinkedIn Queens 互換）パズルにおいて、**複数解による運ゲーや、不健全な推論規則による誤判定を数学的に排除する** Lean 4 形式検証エンジンと、[leanfran](https://github.com/conao3/lean-leanfran) で TypeScript へ直接コンパイルして動かす 9×9 将棋盤サイズの Web デモ（『ぺこらを探せ』）です。

> 本リポジトリの Web デモは、カバー株式会社 [ホロライブプロダクション 二次創作ガイドライン](https://hololivepro.com/terms/) に基づく非公式・無償・広告なしのファンメイドパズルです（自作 SVG アイコンのみを使用）。先行するファンメイドパズル作品への敬意を込めて制作しています。

## 消す痛点

1-Star Star Battle パズルの生成器では、次の 2 つの問題が「理詰めで解けない運ゲー盤面」を生み出します。

1. **ランダム生成の低唯一解率と無チェックフォールバック**: 8×8 盤面でランダムに 8 領域を塗るだけでは唯一解率が低く、試行上限に達して唯一解検証なしの盤面を出題すると複数解（当てずっぽう必須）が混入します。
2. **推論規則のわずかな条件漏れによる不健全性**: たとえば「あるグループの残り候補すべてに 8 近傍隣接するマスを除外する」規則（Level 3）で `q ≠ p` を忘れると、隣接 2 マスに絞られた瞬間に候補自身を除外して偽の矛盾を起こします。

## 1 コマンド実行

Lean 4 の全定理検証、公理監査、Vite 本番ビルド、および `leanfran` コンパイル済み TypeScript ソルバーと Lean ネイティブ CLI 間の 30 盤面一致検証をまとめて実行します。

```bash
nix develop -c make check
```

Web デモをローカルで確認するには次を実行します。

```bash
cd web && npm install && npm run dev
```

## Before / After

| 指標 | 素朴なランダム生成 + 自己隣接バグあり | `lean-pekopuzzle`（局所修復 + Lean 4 & `leanfran` 証明済みエンジン） |
|---|---|---|
| 唯一解率 | 約 90%（試行上限時の無チェックフォールバックで複数解混入） | **100%（30 / 30、定理 `solveFlat_unique` で保証）** |
| 仮定法ゼロ完全可解率 | 約 60%（自己隣接バグによる誤棄却＋背理法必須盤面の混入） | **100%（30 / 30、`hard` は 10 / 10 が Lv4 Hall 除外使用）** |
| ブラウザ実行コード | 手書き二重実装 | **Lean 4 から `leanfran` で直接生成した TypeScript（Vite バンドル gzip 26.1 KB）** |
| 推論規則の健全性保証 | なし（自己隣接バグが実行時に偽の矛盾を起こす） | **Lean 4 全称定理 `step_sound` / `solveFlat_unique` で保証** |

## Web デモ『ぺこらを探せ』

※ 以下は生成された仮盤面・自作 SVG テーマ（ぺこらモチーフ＆にんじんライフ）での実行画面です。

| 初期盤面（9×9 将棋盤・9色領域） | 論理ヒント（飛躍ゼロ・将棋記法解説） | クリア演出（CLEAR! スタンプ＋論理ポイント） |
|---|---|---|
| <img src="images/board-initial.png" width="260" alt="初期盤面" /> | <img src="images/board-playing-hint.png" width="260" alt="論理ヒント表示" /> | <img src="images/board-cleared.png" width="260" alt="クリア画面" /> |

主な機能:

- **軽快な操作**: シングルタップで × 除外、ドラッグなぞりで連続 × 塗り／連続解除、ダブルタップ（PC は右クリックでも可）でぺこら配置、1 手もどす (`Z`)、未クリア途中盤面の破棄確認モーダル
- **9×9 将棋記法の盤面座標と飛躍ゼロヒント**: 上辺 `9〜1` 筋・右辺 `一〜九` 段で位置を直感表示。Lean 4 (`findHintAction_sound`) が実盤面から飛躍ゼロの 1 手を導き、やさしい日本語で解説 (`H`)
- **厳密な難易度 3 段階＋Web Worker 裏プリフェッチ**: かんたん（必ず Lv2 しぼりこみを使用）、ふつう（必ず Lv3 となり合いを使用）、むずかしい（必ず Lv4 組み合わせ / Hall 理論を使用）。Web Worker が裏で次問を先読み生成するため体感待ち時間ほぼゼロ
- **論理レベル別のリアルタイム採点＆テクニック図鑑**: Lean 4 (`classifyMoveFlat` / `classifyExclude_sound`) が自力の 1 手ごとに論理レベル（Lv1〜Lv4）を採点し、累計ポイント・フローティング加点・ランク称号を保存。ポイント画面から Lv1〜Lv4 のミニ図解と Hall の結婚定理の解説を閲覧可能
- **完全無料・スクリプトなし静的配信**: Cloudflare へ `web/cloudflare.config.ts`（`main` なし・assets-only、`Total Upload: 0.00 KiB`）でデプロイし、アクセスごとの Worker 実行ゼロで配信

## Lean 4 で証明した全称定理

Mathlib なしの純粋 Lean 4 (`v4.35.0`) で、任意の盤面サイズ `n : Nat` と任意の領域分割 `b : Board n` に対して以下を証明しています（`Audit.lean` で `sorryAx`・`Lean.ofReduceBool` 不使用を機械検査済み）。

| 定理 | ファイル | 主張（全称 / 反例） |
|---|---|---|
| `step_sound` | `Pekopuzzle/Soundness.lean` | Level 1（単独確定・干渉除外）、Level 2（群包含）、Level 3（共通 8 近傍除外）、Level 4（任意 $k$ の Hall / 集合除外）の 1 ステップが、任意の有効解との整合性を保存する |
| `steps_sound` | `Pekopuzzle/Soundness.lean` | 上記推論規則の任意の有限列が、任意の有効解との整合性を保存する |
| `solved_implies_unique` | `Pekopuzzle/Soundness.lean` | 初期盤面から健全な推論列だけで配置 `cand` が確定し、`ValidSolution b cand` が成り立つならば、`cand` はその盤面の **唯一解** である |
| `deduction_contradiction_unsat` | `Pekopuzzle/Soundness.lean` | 健全な推論列が矛盾（あるグループの全マス除外）に達した場合、その盤面に有効解は存在しない |
| `buggy_common_neighbor_unsound` | `Pekopuzzle/Soundness.lean` | Level 3 で `q ≠ p` を欠落させたバグ版規則 (`isAdjacentBuggy`) が、正当な 4×4 盤面と解に対して整合性を破壊する反例を構成して証明 |
| `checkActionB_sound` | `Pekopuzzle/Solver.lean` | 実行可能 Boolean 検証器 `checkActionB` の通過が `Step` 命題を含意する |
| `solveBoard_unique` | `Pekopuzzle/Solver.lean` | `Array CellMark` ベースの O(1) 実行可能ソルバー `solveBoard` が `some cand` を返せば、`HasUniqueSolution b cand` が成り立つ |
| `solveFlat_unique` | `Pekopuzzle/Api.lean` | `leanfran` がブラウザ向けに公開する `solveFlat` が `solved = true` を返せば、その盤面に唯一解が存在する |
| `findHintAction_sound` | `Pekopuzzle/Api.lean` | ヒント関数 `findHintAction` が返す 1 手は、実盤面 `st` からの飛躍ない厳密な健全ステップ `Step` である |
| `classifyExclude_sound` | `Pekopuzzle/Api.lean` | プレイヤーの × 採点関数 `classifyExclude` が正のレベル（Lv1〜4）を付与したとき、その × は厳密な健全ステップ `Step` である |

### 証明外で信頼する要素

- **Lean 4 カーネルと標準公理**: `[propext, Classical.choice, Quot.sound]`（`audit.expected` で固定）。
- **`leanfran` トランスパイラとランタイム (`leanfran@0.17.0`)**: Lean 4 IR から TypeScript への変換は TCB として信頼し、`web/verify.ts` で 30 盤面（easy / normal / hard 各 10 盤面）について `leanfran` 生成 TS と Lean ネイティブ C バイナリ (`pekopuzzle-verify`) の完全一致を検証しています。
- **盤面生成ヒューリスティック**: `web/src/generator.ts` の領域成長と別解ガイド付き局所修復は高速探索用であり、最終的な唯一解・仮定法ゼロ可解性は `leanfran` 生成の `Pekopuzzle.solveFlat` 側で保証します。

## ディレクトリ構成

- `Pekopuzzle/Model.lean`: 盤面・解・厳密 8 近傍 (`isAdjacent`)・バグ版隣接 (`isAdjacentBuggy`)・グループ定義
- `Pekopuzzle/State.lean`: 推論状態 (`CellMark`, `BoardState`) と解との整合性 (`Compatible`)
- `Pekopuzzle/Rules.lean`: Level 1〜4 推論ステップ `Step` とバグ版 `BuggyCommonNeighborStep`
- `Pekopuzzle/Soundness.lean`: 健全性定理・鳩の巣補題による Hall 除外証明・唯一解の系・反例定理
- `Pekopuzzle/Solver.lean`: `Array CellMark` ベースの検証器付き実行可能ソルバー `solveBoard` と `solveBoard_unique`
- `Pekopuzzle/Api.lean`: `leanfran` 公開 API (`solveFlat`, `findHintFlat`, `isValidSolutionFlat`) と `solveFlat_unique`
- `leanfran.toml`: `Pekopuzzle.Api` → `web/src/_lean/Pekopuzzle/Api.ts` 生成設定
- `VerifyCli.lean`: Lean ネイティブ検証 CLI (`pekopuzzle-verify`)
- `Audit.lean` / `audit.expected`: 使用公理の機械監査
- `web/`: Vite + TypeScript Web デモ（`src/_lean/Pekopuzzle/Api.ts`, `src/generator.ts`, `src/icons.ts`, `src/main.ts`, `src/styles.css`, `cloudflare.config.ts`, `verify.ts`）

## ライセンス

Apache-2.0
