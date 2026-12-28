# JS/TS Linter & Formatter Benchmark (ESLint + Prettier vs Biome vs Oxlint + Oxfmt)

601ファイル（約31,000行）のTypeScript / Reactコードベースに対して、以下の3系統のLint・Format処理時間およびバグ検知挙動を比較する再現用リポジトリです。

- **ESLint v10 + Prettier v3** (`typescript-eslint`, `eslint-plugin-react-hooks`)
- **Biome v2** (`biome check` — Lint + Format + Import整理を1プロセスで実行)
- **Oxlint + Oxfmt** (`oxlint` + `oxlint-tsgolint` `--type-aware` + `oxfmt`)

## 再現手順（Docker隔離環境）

ホスト環境を汚さず、外部通信を遮断した状態で再現できます。

```bash
# 1. パッケージ導入（postinstallスクリプト無効）
docker run --rm --cap-drop=ALL --security-opt=no-new-privileges \
  -v "$PWD:/work" -w /work node:22-slim \
  npm install --ignore-scripts

# 2. 601ファイルの生成とベンチマーク実行（ネットワーク遮断）
docker run --rm --network=none --cap-drop=ALL --security-opt=no-new-privileges \
  -v "$PWD:/work" -w /work node:22-slim \
  sh -c 'node scripts/generate-app.mjs && ./node_modules/.bin/prettier --write "app/src/**/*.{ts,tsx}" >/dev/null && node scripts/run-benchmark.mjs'
```

## バグ検知検証用フィクスチャ（`fixtures/`）

- `01-unused.tsx`: 未使用変数
- `02-hook-deps.tsx`: `useEffect` の依存配列漏れ・Effect内の同期 `setState`
- `03-floating-promise.ts`: `await` 忘れの非同期呼び出し
- `04-misused-promise.ts`: `if (asyncFn())` の真偽値誤用
- `05-explicit-any.ts`: `any` 型の使用
- `06-format-drift.tsx`: フォーマット崩れ
- `07-crossfile-floating-promise.ts`: 別ファイルからインポートした非同期関数の `await` 忘れ
