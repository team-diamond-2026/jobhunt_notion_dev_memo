# MVP実装トラッキング（Issue #22）

確認日: 2026-11-28（JST）。基準: main `fdab8fe` と同日に取得したGitHub Issue / PRの状態。

[Parent Issue #22](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/22) で、[MVP定義](./11_MVP定義.md) とREADMEの実装対象を横断管理する。#22の担当者は `khayato2369`。この記録は確認日時点の一覧であり、最新の担当者・状態はリンク先のIssueを正とする。

## Parent / Child構成

GitHubのSub-issuesで #22 → 機能Parent → 実装Childを辿れる。#3 / #4 / #6 / #7 / #9も #22 の直接の子として紐付け、元の担当者・状態・子Issueは維持した。#22の直接の子は16件、孫を含む機能・確認Issueは31件（closed 24件、open 7件）。関連バグ修正や後続拡張は下表の関連リンクで区別する。

| 機能Parent | 実装Child（確認時の状態） | 担当者 |
| --- | --- | --- |
| [#3 認証](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/3)（closed） | [#25](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/25) / [#26](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/26) / [#27](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/27)（すべてclosed） | Yumi-Tom0 |
| [#4 ダッシュボード](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/4)（closed） | [#28](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/28) / [#29](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/29) / [#30](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/30)（すべてclosed） | Yumi-Tom0 |
| [#6 選考管理](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/6)（open） | [#31](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/31)（open）、[#32](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/32) / [#33](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/33)（closed） | n4tadecoco |
| [#7 ES管理](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/7)（open） | [#34](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/34) / [#35](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/35) / [#39](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/39)（すべてclosed） | n4tadecoco |
| [#9 カレンダー](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/9)（open） | [#36](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/36) / [#37](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/37) / [#38](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/38)（すべてclosed） | n4tadecoco |

## 必須機能と確認根拠

closedはGitHubで完了扱いになっていることを示す。過去の記録にはローカルfixtureのみの確認や対象Supabaseでの未確認項目もあるため、closed件数から公開可否を判断しない。この作業でアプリの実環境確認を新たに実施したものではない。

| MVP必須機能 | 対応Issue・状態 | 関連PR / 記録 | 残る確認 |
| --- | --- | --- | --- |
| ログイン / 新規登録 | #3、[#11](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/11)、[#18](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/18)、[#52](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/52) closed | [PR #83](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/83)、[認証完了記録](./03_auth-parent-verification.md)、[認証テスト記録](./27_auth-test-record.md) | 公開版の横断回帰は #23 |
| ダッシュボード | #4、#28 / #29 / #30 closed | [PR #84](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/84)、[完了記録](./04_dashboard-parent-verification.md)、[表示・導線確認](./30_dashboard-verification.md) | 最新タスク・予定との公開版連携は #23 |
| 企業一覧 / 詳細 | [#5](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/5)、[#12](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/12) closed | [PR #44](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/44)、[PR #43](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/43) | 最新権限SQLとの組合せを #23 で確認 |
| 選考ステータス管理 | #6 / #31 open、#32 / #33 closed | [PR #72](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/72)、[PR #75](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/75) merged、[PR #88](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/88) open、[保存方針](./21_選考ステータス保存方針.md)、[モバイル確認](./20_選考ボードのモバイル確認.md) | #31の権限修正レビュー、対象Supabaseで保存・再読込・失敗時の状態を確認して #6 を判定 |
| ES保存 | #7 open、#34 / #35 / #39 closed | [PR #66](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/66)、[PR #67](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/67)、[PR #68](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/68) merged、[CRUD検証](./19_ES_CRUD検証.md)、[テンプレート検証](./18_ESテンプレート仕様・検証.md)、[更新検証](./17_ES更新状態の検証.md) | 子のclosed状態と過去記録の実環境未確認を照合し、#7に最終確認結果を残す。提出版履歴 #61 は不要 |
| 面接ログ保存 | [#8](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/8) closed | [PR #73](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/73) merged | 公開版の保存・再表示・企業導線は #23 |
| カレンダー表示 | #9 open、#36 / #37 / #38 closed | [PR #56](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/56)、[PR #57](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/57)、[PR #64](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/64)、[PR #78](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/78) merged、[結合確認](./16_カレンダー結合確認.md) | 対象Supabaseの権限SQL、予定CRUD・再読込・別ユーザー拒否を確認して #9 を判定。タスク期限は #20 の追加実装も合わせて確認 |

## READMEの追加機能と横断作業

| 対象 | Issue・担当者 | 状態・根拠 |
| --- | --- | --- |
| テンプレート / チェックリスト付きページ | [#21](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/21)・khayato2369 | open、[PR #85](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/85) レビュー待ち。固定6種類から独立したページを作成。企業別ESの固定3種類は #35 の担当範囲 |
| タスク・締切管理 | [#20](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/20)・khayato2369 | closed、[PR #82](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/82) merged。[タスク管理仕様](./22_タスク・締切管理.md)。公開Supabaseへの適用・実機操作は #23 |
| 設定画面 | [#10](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/10)・Yumi-Tom0 | closed、[PR #81](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/81)、[確認記録](./10_settings-verification.md) |
| DBスキーマ・RLS基盤 | [#19](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/19)・akito64 | closed、[PR #41](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/41)、[再現手順](../supabase/README.md)。後続機能の追加SQL適用まで保証するものではない |
| スマホ・公開前確認 | [#23](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/23)・Yumi-Tom0 | open、[PR #86](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/86) open。公開URL到達性と未認証リダイレクトの記録。実ログイン・保存・RLS・スマホ実機の横断確認は残る |
| Issueテンプレート整備 | [#24](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/24)・Yumi-Tom0 | open、[PR #87](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/87) レビュー待ち |

## MVPから除外する範囲

- リアルタイム共同編集、高度な権限管理、複雑なブロック、高度な通知、大規模AI自動化は [MVP定義](./11_MVP定義.md) のとおり後回し。
- ES提出版履歴は [#61](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/issues/61) / [PR #76](https://github.com/team-diamond-2026/jobhunt_notion_dev_memo/pull/76) で別途追跡し、MVP完了条件に含めない。
- 選考ステータス変更履歴は #32 の方針でMVP対象外。現在値の正本は `companies.selection_status`。
- #21の固定テンプレートを対象とし、利用者独自テンプレートの管理、ページ階層、ページから企業別ESへの自動変換は今回のMVP完了条件に追加しない。ESの作成は既存 `/es` の導線を使う。

## 次の作業と完了条件

1. 各担当者が #31 / #21 / #24 の既存PRをレビュー・統合し、必要なマイグレーションと確認結果をIssueへ残す。
2. #6 / #7 / #9 は子のclosed状態だけで閉じず、親に定義された保存・再表示・連携の確認結果を揃えて完了を判断する。完了済みの子はreopenしない。
3. #23で対象Supabase、検証専用の2アカウント、PC・スマホ実機を使った認証→企業→選考→ES→面接ログ→予定・タスクの横断確認を行う。#21を含む公開対象のテンプレート導線も確認し、公開URL・対象コミット・環境・手順・結果・重大バグの追跡先を残す。
4. `jobhunt` Projectへの全Issue登録を照合する。これはMVP機能の子だけでなく、closedや後続拡張も含むリポジトリの全Issueが対象。
5. 必須機能が完了または明示的にスコープ調整済みとなり、#23の公開判定とProject登録確認が揃ってから #22 を閉じる。

確認時点の #22 の判定:

- [x] MVPに必要なChild Issueが紐付いている（GitHub Sub-issuesを取得して確認）
- [ ] MVP必須機能のIssueが完了またはスコープ調整済み（#6 / #7 / #9 がopen）
- [x] 後回し機能をMVP範囲と区別している
- [x] スマホ確認・公開前確認を #23 で追跡している
- [ ] すべてのIssueが `jobhunt` Projectに入っている（権限不足で未確認）

## Project登録の確認方法と制約

今回のGitHub CLI認証には `read:project` / `project` スコープがなく、`gh project list --owner team-diamond-2026 --format json` とProject項目のGraphQL参照は権限エラーとなった。未ログインの公開ブラウザにもProjectは表示されなかったため、Projectの有無・登録済みかどうかは判断できない。未確認のまま完了チェックを付けない。

Projectにアクセスできる担当者はGitHubで `team-diamond-2026` の `jobhunt` を開き、全IssueのURLと照合する。CLIを使う場合は、参照に `read:project`、不足Issueの追加に `project` と対象Projectへの書込権限が必要。認証情報をIssueやPRに貼らない。

```sh
gh issue list --repo team-diamond-2026/jobhunt_notion_dev_memo --state all --limit 1000 --json number,url,state,assignees
gh project list --owner team-diamond-2026 --format json
```

`jobhunt` の番号を取得した後、`gh project item-list <番号> --owner team-diamond-2026 --limit 1000 --format json` と照合し、不足がある場合に限り `gh project item-add <番号> --owner team-diamond-2026 --url <IssueのURL>` で追加する。件数が取得上限を超える場合はページネーションを使い、部分取得を全件と扱わない。

## 更新時の確認

- GitHub APIで #22 の直接の子と機能Parentの子を取得し、本文リンクだけでなく実際の階層を確認する。
- Issue状態・担当者と関連PRのマージ先・状態を照合する。担当者付きの子はその担当者を維持する。
- 実装、ローカル検証、対象Supabase、公開版・スマホ実機の結果を分け、残る確認と追跡先を明記する。
- この記録と #22 本文の状態・チェックを同時に更新する。公開確認が残るPRには `Refs #22` を使い、自動closeしない。
