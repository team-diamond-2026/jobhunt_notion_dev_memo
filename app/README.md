This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## タスク・締切管理（Issue #20）

既存MVPマイグレーションの後に、リポジトリルートの `supabase/migrations/202611280001_task_management_access.sql` を適用してください。`/tasks` で登録・編集・削除・完了切替、企業/状態別の絞り込みができます。ホームと月/週カレンダーにも未完了タスクを反映します。既存の企業締切タスクと同じ保存元・期限形式を利用します。

仕様・DB権限・検証手順は [タスク・締切管理](../docs/22_タスク・締切管理.md) を参照してください。`npm test` はフォーム/認証/集計/月週連携と、実際のSQLを使ったタスクRLSの検証を含みます。

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## UI checks

Run `npm test` for component and interaction tests, `npm run lint` for lint checks,
and `npm run build` for the production build. See [画面設計](../docs/05_画面設計.md)
for responsive layout and theme checks.

## 選考ボードの検証

対象Supabaseでマイグレーション適用後、`supabase/checks/selection_board_access.sql` をSQL Editorで実行し、8項目すべてが `true` になることを確認します。

`npm test` で、ステータス更新の認証・所有者制限・入力検証と、ボードの移動・保存失敗時の復元を検証できます。Supabaseへの接続はモックされるため、テストで実際の企業情報は変更しません。

実環境では、ログイン後に「企業一覧」→「選考ボード」へ進み、次を確認します。

- カードを空の列へドラッグし、移動先が強調されること
- ドロップ後、再読み込みや企業一覧でもステータスが保持されること
- 「移動先」セレクトをスマホ・キーボードで操作できること
- 保存失敗や競合時に、再取得したステータスが表示されること
- 保存応答が通信断で失われた場合は自動で最新状態を確認し、再取得にも失敗した場合は再読み込みまでカード移動を止めること
- 同じ列へのドロップやドラッグのキャンセルでは更新しないこと

PCとスマホ幅での結果、親Issue #6の確認手順は[選考ボードの統合後の確認](../docs/20_選考ボードのモバイル確認.md#統合後の確認)を参照してください。

## 面接ログ（Issue #8）

ログイン後、ホームまたは企業一覧の「面接ログ」から利用できます。企業詳細では、その企業の面接記録の一覧・作成へ進めます。

### Supabaseの準備

1. `../supabase/README.md` に従って既存MVPマイグレーションを適用してください。既存の `interview_logs`（`interview_date: timestamptz`、`questions / answers: jsonb`）と企業・ワークスペースのRLSをそのまま使用します。
2. 続けて `../supabase/migrations/20261114000000_interview_log_access.sql` をSQL Editorまたは既存のSupabase CLI手順で適用してください。追加するのは企業別一覧用インデックスと入力列に絞った書き込み権限です。テーブル・既存データの型や値は変更しません。
3. `app/.env.local` にプロジェクトの `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` を設定し、`npm run dev` を実行してください。サービスロールキーは使用しません。

面接日は日本時間で入力・表示し、質問・回答は改行ごとにJSON配列へ保存します。日時や振り返りがNULLの既存記録も表示できます。新規保存する記録には企業・面接日・形式が必須です。質問、回答、振り返り・改善点、次回までにやることは各10,000文字まで保存でき、未記入でも後から追記できます。

### 検証

`app` ディレクトリで実行します。

```bash
npm ci
npm test
npm run lint
npx tsc --noEmit
npm run build
npx playwright install chromium
npm run test:e2e
```

- `npm test`: 入力検証、認証・所有者確認、保存失敗、一覧・詳細の取得制限を検証します。PGliteのPostgresで既存MVPと追加のマイグレーションを実行し、他人のログの閲覧・更新・企業付け替えの拒否も確認します。
- `npm run test:e2e`: ローカルのSupabase APIモック（54329番）とNext.js（3108番）を起動し、PC・スマホのChromiumで新規保存・再読込・編集・企業絞り込み・空データ・未ログイン・保存失敗からの再試行を確認します。320〜1280pxで横にはみ出さないことも検証します。実際のSupabaseや実データには接続しません。
- 実環境へのマイグレーション適用と接続確認は別途必要です。2つのアカウントで、それぞれの企業・面接ログが相互に表示・変更できないことを確認してください。

## ページ・テンプレート（Issue #21）

既存のMVPスキーマ（`../supabase/migrations/202606270001_mvp_schema_and_rls.sql`）に続けて、SupabaseのSQL Editorで `../supabase/migrations/20261128060000_page_content_access.sql` を適用します。既存のワークスペース所有の `pages` に本文・テンプレート識別子と文字数制約を追加し、本人のページの取得・作成・本文/タイトル更新だけを許可します。テーブルや既存ページ・ブロックは削除せず、繰り返し適用も可能です。実環境への適用はこのPRでは行いません。

- ホームの「ページ・テンプレートを開く」→ `/pages` から一覧・作成・詳細・編集へ移動できます。
- タイトルは必須、本文は空でも保存できます。見出し・箇条書き・チェックリストの入力例と挿入ボタンがあります。
- チェックは編集画面のプレビューで切り替え、保存ボタンで確定します。自動保存ではありません。
- 企業研究・自己分析・面接準備と、自己PR・ガクチカ・志望動機のES下書きテンプレートを選べます。ESも独立したページとして保存します。
- ページは本人のワークスペースだけを表示し、新規作成先は作成日時が最も古い本人のワークスペースです。ワークスペースがない場合は保存エラーにし、未保存の入力を保持します。
- 既存の`page_blocks`は保持しますが、本文への自動変換は今回の対象外です。旧ページのタイトルは移行時に変更せず、編集保存時から1〜200文字の制約を適用します。
- プリセット本文は `src/lib/pages.ts` で管理します。テンプレート編集機能、ページ階層、複雑なブロック、共同編集は含みません。
- `npm test` で本文表示・チェック切替・テンプレート複製・保存失敗時の入力保持・認証・所有者条件・取得エラーを検証します。加えてPGliteで実際のマイグレーションを2回実行し、既存データの保持・ワークスペースのRLS・列権限・文字数制約を検証します。実環境のDBやデータは変更しません。
- `npm run test:e2e -- pages.spec.ts` でPC・スマホの作成・再読み込み・編集・保存失敗の再試行・未ログインの遷移・320〜1280pxの表示を検証できます。ローカルのSupabase APIモックを利用します。

マイグレーション適用後は、実環境の2アカウントで次を確認してください。

1. 空白と各テンプレートからページを作成し、再読み込み後も一覧・詳細にタイトルと本文が表示されること。
2. タイトル・改行・見出し・箇条書き・チェック状態を変更して保存し、再読み込み後も保持されること。
3. 同じテンプレートから2ページを作り、片方を編集しても他方やテンプレートが変わらないこと。
4. 他人のページIDで詳細・編集を開いても閲覧できず、APIを直接操作しても他人のページの取得・更新・所有者の変更がRLSで拒否されること。
5. DB未適用・通信失敗を0件や保存成功として扱わず、保存失敗後も入力を再送できること。
6. 320 / 390 / 768 / 1280px幅で、長いタイトル・URL・本文が横にはみ出さず、入力・保存・チェック切替を操作できること。
