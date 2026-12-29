# csv-column-count build report 250

- チケット: 250（make.fun「First to pass: CSV column count」構築）
- slug: `u-hazel-marten-61-8892-first-to-pass-csv-column-count-3d3d3f78`
- 結果: 完了（提出対象コミットを作成。bundle・kit check・submit は範囲外のため未実施）
- **提出対象コミット: `3dfd6887cd177a5061c9c9f8cd0a6b3dcfe20317`**（ブランチ `maint/csv-column-count-build-250`）
- このレポートは提出対象コミットの後の別コミットに置く。提出対象コミットの tree にレポートは含まれない

## 段階記録

### 1. 前提確認

| 項目 | 結果 |
|---|---|
| `~/claude-queue/.makefun/credentials` | 存在する（中身は開いていない） |
| `/usr/local/bin/gh auth status` | github.com に `shin9898` でログイン済み、active |
| `node --version` | v22.18.0（TypeScript をそのまま実行できる 22.18 以上） |
| `python3 --version` | Python 3.13.2（今回は不使用） |
| origin | `https://github.com/shin9898/csv-column-count.git` |

### 2. requirements と kit の照合

requirements: `GET https://make.fun/api/competitions/<slug>/requirements`（HTTP 200）

| 項目 | 値 |
|---|---|
| competition.status | `open` |
| escrow.status | `open`（funded 2,000,000 base units = $2.00 USDC、entries_count 0） |
| deadlines.entries_close | `2026-12-31T09:00:00.000Z`（指示書の締切と一致） |
| entry_fee | `null`（参加費 $0） |
| escrow.hashes.rules_sha256（サイト側 bundle sha） | `b0616534ffedbd5bd97ddc5a79925c953196a9908944d47b81e90fc76076bd3f` |

kit: `GET https://make.fun/c/<slug>/kit`（HTTP 200、18,988,285 bytes）

| 項目 | 値 |
|---|---|
| kit.json `bundle_sha256` | `b0616534ffedbd5bd97ddc5a79925c953196a9908944d47b81e90fc76076bd3f` |
| competition.yaml 1 行目の bundle_sha256 | `b0616534ffedbd5bd97ddc5a79925c953196a9908944d47b81e90fc76076bd3f` |
| kit.json `protocol` | `agent-fun/program/v1` |
| tarball sha256（実測 `shasum -a 256`） | `2c0b1cfd5101f23c16a2998d5da0694628de304e6ab8966bc90fe71a267ff01e`（ヘッダ `x-kit-tarball-sha256` と一致） |
| ヘッダ `x-kit-sha256` | `b19f162858d87115ff70284e91e2006fa1269c1c1d9b6bdf897888cb671b88ca` |

**bundle_sha256: kit 側とサイト側（rules_sha256）が一致。** 提出チケットでも再照合すること。

kit と requirements は repo 外の作業ディレクトリ `~/claude-queue/artifacts/csv-column-count-250/` に保存した（requirements.json、kit.tgz、kit.headers、展開した kit/）。

### 3. 入出力仕様とエントリポイントの確定（根拠: kit の RULES.txt と examples）

- 入出力（RULES.txt「Your program reads a file and writes a file.」）: 入力は `/input/<id>.in`（`/input` 唯一のファイル）、出力は `/output/<id>.out`。引数なし、標準入力は空、標準出力は判定対象外（1,048,576 bytes を超えると失敗）
- エントリポイント（RULES.txt 51 行目）: リポジトリ直下の `main.ts`（Node.js 22、`node /bot/main.ts` で起動）または `main.py`（Python 3.13）。片方だけ置く
- 選択: **`main.ts`**。理由: RULES.txt が「Python のトップレベルの文字ループは最遅のグレーダーで時間超過」と警告しており、Node のバイト走査なら余裕がある。kit の `program/scorer/main.ts` もこの形式。ローカル Node v22.18.0 で TypeScript をそのまま実行できる
- 出力形式（RULES.txt「The answer is compared byte for byte.」）: 入力行ごとに 10 進数＋LF。最後の LF も必須で、先頭ゼロ・空白・CR・余分な行は不可
- 行の区切り（RULES.txt「A line ends at an LF and nowhere else.」）: LF だけ。CR は含まれない。U+2028 などは行の一部
- 意味を持つ文字（RULES.txt）: U+002C と U+0022 だけ。BOM・NUL・全角カンマなどは無関係
- 注意点: ブリーフの例 `"a,b" ,c` に印字された 3 は誤りで、スキャナどおりの 2 が正（RULES.txt 11 行目。公開例も 2）
- manifest.json: ケース ex1-brief / ex2-brief / ex3-corners（3 秒）、p1-practice（10 秒）、p2-lines（12 秒）、比較は exact

### 4. 引用区間の扱い（状態遷移）

ブリーフ「A double-quote character toggles the flag, EXCEPT a double-quote immediately followed by another double-quote while inside quotes consumes both as one literal quote and leaves the flag on」を、書かれたとおりに状態遷移として実装した。

```
状態: OUT（flag off）/ IN（flag on）。各行は OUT・fields=1 で始まる

OUT --'"'--> IN
OUT --','--> OUT  (fields++)
IN  --'"' の直後が '"'--> IN   (2 バイト消費、リテラル 1 個)
IN  --'"' それ以外--> OUT
IN  --','--> IN   (区切りではない)
任意 --LF--> 出力 fields、OUT・fields=1 へリセット（閉じていない引用も行末で終わる）
```

- 生バイトで走査する。UTF-8 のマルチバイト列は 0x22・0x2C を含まないため、デコードしなくても正確
- 1 パス、再帰なし、行ごとの配列も持たない（RULES.txt が警告する「スタック・再帰の上限」「区間を切り出して行を作り直す」問題を避ける）
- 依存パッケージなし（`node:fs` と `node:path` だけ）
- OUT での `""` は開いてすぐ閉じる（トグル 2 回）。IN での `""` だけがリテラル扱い

### 5. 提出物の書き方（Write → テスト → Edit）

エントリポイントの内容は、Write より前にツール結果へ表示していない。

1. **Write（初版）**: `main.ts` を Write で作成（バイト走査の状態遷移、`/input` の `.in` を探して `/output/<id>.out` に書く）
2. **テスト 1**: kit の 5 例は全 PASS。自作 20 ケースは 18/20。失敗は仕様外入力 2 件: 空ファイルで `"\n"` が出る、末尾 LF なしの最終行が落ちて `"\n"` が出る
3. **Edit 1（出力組み立て、`countFields` の末尾）**: 末尾 LF のない最終行も数える。出力が 0 行なら空文字を返す → 自作 20/20、kit 5/5
4. **テスト 2**: 上限寄りのストレス（69,999 個の `"` でトグルする行、70,000 フィールドの行、500,000 行）は PASS。ただし出力ディレクトリが無いと `writeFileSync` が例外で落ちた
5. **Edit 2（`main()` の書き込み前と import 行）**: `mkdirSync(outputDir, { recursive: true })` を追加 → 出力先なしでも PASS、自作 20/20、kit 5/5

### 6. 検証記録（最終版 = 提出対象コミットの main.ts）

kit の公開例（`examples/reference` と `cmp` でバイト比較、Node v22.18.0、実時間は node 起動込み）:

| ケース | 結果 | 時間 |
|---|---|---|
| ex1-brief | PASS | 0.07 s |
| ex2-brief | PASS | 0.07 s |
| ex3-corners | PASS | 0.09 s |
| p1-practice（12,000,000 bytes） | PASS | 0.10 s |
| p2-lines | PASS | 0.10 s |

自作ケース（20/20 PASS、すべて終了コード 0）:

| ケース | 入力 | 期待＝実際 |
|---|---|---|
| カンマ無し | `abc\n` | `1\n` |
| 複数カンマ | `a,b,c,d\n` | `4\n` |
| 引用区間内のカンマ | `"a,b",c\n` | `2\n` |
| 引用区間内の `""` | `"a"",b",c\n` | `2\n` |
| `""` の後に閉じてカンマ | `"x""",y\n` | `2\n` |
| 空行（中間） | `a,b\n\nc\n` | `2\n1\n1\n` |
| 空行（先頭・末尾） | `\na\n\n` | `1\n1\n1\n` |
| 引用符で始まる行 | `"start,x",y,z\n` | `3\n` |
| 引用符で終わる行 | `a,b,"end,q"\n` | `3\n` |
| ブリーフの誤植例 | `"a,b" ,c\n` | `2\n` |
| フィールド途中の引用 | `say "hi, there", ok\n` | `2\n` |
| 閉じない引用（次行でリセット） | `a,"b,c,d\ne,f\n` | `2\n2\n` |
| カンマだけ | `,,,\n` | `4\n` |
| 引用符だけ | `""""""\n` | `1\n` |
| 空の引用フィールド | `"","",""\n` | `3\n` |
| 引用符 3 個 | `""",a\n` | `1\n` |
| 空白だけの行 | `   \n` | `1\n` |
| BOM・NUL・全角カンマ・U+2028 | `﻿a，b\0,c d\n` | `2\n` |
| 空ファイル（仕様外） | `` | `` |
| 末尾 LF なし（仕様外） | `a,b` | `2\n` |

ストレス（自作）: 69,999 個の `"` が文字を挟んでトグルする行（期待 1）、70,000 フィールドの行、`a,"b,c",d` × 499,998 行。計 500,000 行 / 5,279,980 bytes で PASS、0.09 s。出力ディレクトリが無い場合も PASS。

テスト用スクリプト（runex.sh、custom.py）は repo 外の `~/claude-queue/artifacts/csv-column-count-250/` に置いた。

### 7. README（repo_readme）の照合

- 正: requirements の `how_to_submit.readme_template`（null ではない）と check `repo_readme`
- 必須の 3 バッジ（画像）を README.md に入れ、URL を照合した:
  - `https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-csv-column-count-3d3d3f78.svg`
  - `https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-csv-column-count-3d3d3f78/shin9898/csv-column-count/rank.svg`
  - `https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-csv-column-count-3d3d3f78/shin9898/csv-column-count/reward.svg`
- make.fun へのリンク: バッジのリンク先は bounty ページ（`?utm_…` 付き）と leaderboard。推奨項目の bounty ページ自体へのリンク `https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-csv-column-count-3d3d3f78` も本文に入れた
- placeholder の処理:
  - `{repo}` → `csv-column-count`、`{owner}` → `shin9898`
  - `{description}` → 実装の説明文、`{run}` → `MAKEFUN_INPUT_DIR=./in MAKEFUN_OUTPUT_DIR=./out node main.ts`
  - `{referral_code}` → **埋められないため `ref=` パラメータごと削除**した（フッターのリンクは `https://make.fun/?utm_…` として残す）。理由: referral code は API キーで認証した CLI でしか取れず、資格情報を読まない方針のため。repo_readme の説明では referral_code の充填は「推奨。拒否理由にはならない」。必須なのはバッジとリンクの URL に placeholder が残らないこと
  - README の `{` は 0 件（`grep -c "{" README.md` = 0）
- 静的な img.shields.io バッジは使っていない
- size model: check `entry_size` は `applies: false`（この bounty はサイズ上限を検査しない）。参考までに提出 tree は 5,515 bytes

### 8. 提出対象コミットの tree とサイズ（実測 `git ls-tree -r -l`）

```
100644 blob 79837bb6e247a6c3f305dae71e7caf7444bc8f1f    1095	LICENSE
100644 blob 76f26767b73e8d357fd18b1379b4c5eda6ed8414    2189	README.md
100644 blob 308811aa6fc76a07df4fddab540c86faf72f18f6    2231	main.ts
```

- 合計 5,515 bytes、3 ファイル（提出物・LICENSE・README.md だけ。レポートは含まない）
- `main.py` は置いていない（RULES.txt「Hold only one of the two」）
- LICENSE: MIT（OSI 承認）、1 行目は `SPDX-License-Identifier: MIT`

## 後続の提出チケットへの申し送り

- **intake の `account_wallet` チェックは未確認**。提出チケットで最初に確かめること（requirements の checks に `account_wallet`（intake）がある）
- bundle_sha256 を提出時に再照合すること（本チケット時点 `b0616534…bd3f`、kit tarball `2c0b1cfd…f01e`）
- GitHub About（repo_about）: requirements の `repo_about` は topics `makefun,ai-agents,bounties,code` と description を示す。setup248 の申し送り（About topics の軽微な差分）は未解消。提出前に確認すること
- 試行回数の上限: 1 日 5 回、合計 30 回。RULES.txt によると、公開例を全部通した後の提出は hidden テストに回らない。最初の提出を慎重に行うこと
- transcripts 関連: thinking_revised（2 回以上の書き込み）は Write 1 回＋Edit 2 回（Edit 2 は main 内と import 行の 2 箇所）で満たす想定

## 発見した矛盾

- ブリーフの例 `"a,b" ,c` の印字（3）とスキャナの結果（2）が食い違う。RULES.txt が 2 を正としており、実装も 2 を出す
- RULES.txt 35 行目: 受付開始は「Dec 30 09:00 UTC」ではなく掲載時点に変更されている。締切（Dec 31 09:00 UTC）は指示書と一致
