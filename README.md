# ANIMESIA

アニメ作品ガチャ・コレクションサービス。

- Public site: https://the-rascal-of-sakurasou.github.io/animesia/
- Supabase project: `njertlohdpqdskhiftkw` (Tokyo)
- Frontend: GitHub Pages / HTML / CSS / JavaScript
- Backend: Supabase

## Current implementation

- ガチャはポイント消費なし・回数制限なし。
- 1回引き・10回引きに対応。ボタンを繰り返せば何度でも引けます。
- 排出確率: Common 30%, Uncommon 24%, Rare 20%, Super Rare 16%, Ultra Rare 8%, Legendary Rare 5%, Mythic Rare 1%.
- 抽選はDB関数内で行い、ユーザーごとのコレクションと履歴を保存。
- 重複時のポイントはレアリティ順に 1 / 2 / 3 / 5 / 8 / 13 / 21 pt（初期仮設定）。
- 初期作品データ33件を登録済み。作品ごとのレアリティはゲーム用の仮設定で、作品の優劣を示すものではありません。

## Remaining setup

1. Supabase Dashboard → Authentication → Sign In / Providers で Anonymous Sign-Ins を有効にする。
2. 実際のブラウザでゲストログイン・1回引き・10回引き・重複ポイント・コレクション保存をテストする。
3. 作品データを追加し、作品画像は利用条件を確認できたものだけ登録する。
4. 必要に応じて重複ポイントと各作品のレアリティを調整する。

## Data source and security notes

- AniList APIは大量収集・データ保管目的の利用などに制限があるため、このリポジトリへの一括取り込みには使用しません。
- 画像の権利・利用条件が確認できるまでは、画像URLを登録しません。
- 公開フロントエンドにはSupabase publishable keyのみを使用します。secret key / service_role keyをリポジトリへ登録しないでください。
- `draw_animesia_gacha()` は認証済みユーザーに限定しています。関数はユーザーIDをJWTから取得し、クライアント側からポイント残高や抽選結果を指定できない構成です。
