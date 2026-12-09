# lean-pekopuzzle — ぺこらを探せ

1-Star Star Battle（LinkedIn Queens 互換）パズルにおいて、**複数解による運ゲーや、不健全な推論規則による誤判定を数学的に排除する** Lean 4 形式検証エンジンと Web デモ（『ぺこらを探せ』）です。

> 本リポジトリの Web デモは、カバー株式会社 [ホロライブプロダクション 二次創作ガイドライン](https://hololivepro.com/terms/) に基づく非公式・無償・広告なしのファンメイドパズルです（自作 SVG アイコンのみを使用）。先行するファンメイドパズル作品への敬意を込めて制作しています。

## 消す痛点

1-Star Star Battle パズルの生成器では、次の 2 つの問題が「理詰めで解けない運ゲー盤面」を生み出します。

1. **ランダム生成の低唯一解率と無チェックフォールバック**: 8×8 盤面でランダムに 8 領域を塗るだけでは唯一解率が低く、試行上限に達して唯一解検証なしの盤面を出題すると複数解（当てずっぽう必須）が混入します。
2. **推論規則のわずかな条件漏れによる不健全性**: たとえば「あるグループの残り候補すべてに 8 近傍隣接するマスを除外する」規則（Level 3）で `q ≠ p` を忘れると、隣接 2 マスに絞られた瞬間に候補自身を除外して偽の矛盾を起こします。

## 1 コマンド実行

Lean 4 の全定理検証、公理監査、および Lean 証明済みソルバーと Web エンジン間の 120 盤面 1 ステップ単位差分テストをまとめて実行します。

```bash
nix develop -c make check
```

Web デモ『ぺこらを探せ』をローカルで開くには次を実行します。

```bash
make serve
# http://127.0.0.1:8765/ をブラウザで開く
```

## Before / After

| 指標 | 素朴なランダム生成 + 自己隣接バグあり | `lean-pekopuzzle`（局所修復 + Lean 4 検証済み推論器） |
|---|---|---|
| 唯一解率 | 約 90%（試行上限時の無チェックフォールバックで複数解混入） | **100%（120 / 120）** |
| 仮定法ゼロ完全可解率 | 約 60%（自己隣接バグによる誤棄却＋背理法必須盤面の混入） | **100%（120 / 120）** |
| 平均生成時間（8×8） | 約 300ms 以上（1,200 回リトライ空振り時） | **約 10ms / 盤面** |
| 推論規則の健全性保証 | なし（自己隣接バグが実行時に偽の矛盾を起こす） | **Lean 4 全称定理 `step_sound` / `solveBoard_unique` で保証** |

## Web デモ『ぺこらを探せ』

※ 以下は生成された仮盤面・自作 SVG テーマ（ぺこらモチーフ＆にんじんライフ）での実行画面です。

| 初期盤面（8色領域・3ルール図解） | 論理ヒント（Lv2 領域絞り込みの根拠ハイライト） | クリア演出（CLEAR! スタンプ） |
|---|---|---|
| <img src="images/board-initial.png" width="260" alt="初期盤面" /> | <img src="images/board-playing-hint.png" width="260" alt="論理ヒント表示" /> | <img src="images/board-cleared.png" width="260" alt="クリア画面" /> |

主な UX 機能:

- **軽快な操作**: シングルタップで × 除外、ドラッグなぞりで連続 × 塗り／連続解除、ダブルタップ（PC は右クリックでも可）でぺこら配置、1 手戻す (`Z`)
- **難易度 3 段階**: かんたん（Lv1–2）、ふつう（Lv1–3）、むずかしい（Lv1–4 Hall 集合除外必須）
- **証明付き 1 手ヒント (`H`)**: 現在の盤面から仮定法ゼロで必ず導ける 1 手を、根拠グループハイライト＋日本語理由付きで提示し、そのまま盤面へ適用可能
- **推論証明ログ**: 各盤面が何手・どの規則で唯一解へ到達するかを全ステップ閲覧可能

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
| `solveBoard_unique` | `Pekopuzzle/Solver.lean` | 実行可能ソルバー `solveBoard maxLevel b` が `some cand` を返せば、任意の `n` と `b` について `HasUniqueSolution b cand`（存在かつ一意）が成り立つ |

### 証明外で信頼する要素

- **Lean 4 カーネルと標準公理**: `[propext, Classical.choice, Quot.sound]`（`audit.expected` で固定）。
- **Web 実装 (`web/engine.js`) との一致**: Lean 実装と JS 実装の等価性は定理ではなく、`web/diff-test.mjs` による 120 盤面（easy / normal / hard 各 40 盤面）の 1 ステップ単位差分ランダムテストで検証しています。
- **盤面生成の連結性・美観ヒューリスティック**: `generateConnectedRegions` と `repairTowardUnique` は高速化のための探索であり、最終的な唯一解・仮定法ゼロ可解性は `solveBoard` 側で保証します。

## ディレクトリ構成

- `Pekopuzzle/Model.lean`: 盤面・解・厳密 8 近傍 (`isAdjacent`)・バグ版隣接 (`isAdjacentBuggy`)・グループ定義
- `Pekopuzzle/State.lean`: 推論状態 (`CellMark`, `BoardState`) と解との整合性 (`Compatible`)
- `Pekopuzzle/Rules.lean`: Level 1〜4 推論ステップ `Step` とバグ版 `BuggyCommonNeighborStep`
- `Pekopuzzle/Soundness.lean`: 健全性定理・鳩の巣補題による Hall 除外証明・唯一解の系・反例定理
- `Pekopuzzle/Solver.lean`: 検証器付き実行可能ソルバー `solveBoard` とエンドツーエンド定理 `solveBoard_unique`
- `VerifyCli.lean`: 差分テスト用の Lean 検証 CLI (`pekopuzzle-verify`)
- `Audit.lean` / `audit.expected`: 使用公理の機械監査
- `web/`: Web デモ『ぺこらを探せ』(`index.html`, `styles.css`, `engine.js`, `icons.js`, `app.js`, `diff-test.mjs`)

## ライセンス

Apache-2.0
