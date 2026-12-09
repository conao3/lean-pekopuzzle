# AGENTS.md

`lean-pekopuzzle` は、1-Star Star Battle パズルの推論規則と唯一解を Lean 4 で証明し、`leanfran` (`conao3/lean-leanfran`) で TypeScript へコンパイルして Web デモ『ぺこらを探せ』（https://pekopuzzle.conao3.com）として公開するリポジトリです。

## 構成と原則

- デフォルトブランチは `master`。
- 推論ロジック・唯一解検証・論理ヒントは `Pekopuzzle/`（Lean 4）を単一の正とし、`leanfran generate` で `web/src/_lean/Pekopuzzle/Api.ts` を生成する。TypeScript 側で推論ロジックを手書き二重実装しない。
- `web/src/_lean/` 配下は自動生成物のため手編集禁止。Lean 変更時は `make generate` で再生成する。
- デプロイは `web/cloudflare.config.ts`（`main` なし・スクリプトなし静的アセットのみ）を用いて `cf --profile personal deploy dist` で実行する。

## 検証コマンド

```bash
make check    # Lean ビルド + 公理監査 + Vite 本番ビルド + leanfran TS 対 Lean ネイティブ一致検証
make generate # leanfran generate で web/src/_lean/Pekopuzzle/Api.ts を再生成
make deploy   # Vite ビルド + cf --profile personal deploy dist
```
