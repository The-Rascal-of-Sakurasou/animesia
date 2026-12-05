# ANIMESIA

アニメ作品ガチャ・コレクションサービス。

- Public site: https://the-rascal-of-sakurasou.github.io/animesia/
- Supabase project: `njertlohdpqdskhiftkw` (Tokyo)
- Frontend: GitHub Pages / HTML / CSS / JavaScript
- Backend: Supabase

## Current behavior and rules

- ガチャはポイント消費なし・回数制限なしの設計です。
- 排出確率: Common 30%, Uncommon 24%, Rare 20%, Super Rare 16%, Ultra Rare 8%, Legendary Rare 5%, Mythic Rare 1%.
- 抽選はブラウザ側ではなく、データベース関数で実行します。
- コレクションとガチャ履歴はユーザーごとに分離します。
- 重複ポイントの具体的な付与数は未確定のため、現在の設定値は各レアリティ0ポイントです。

## Remaining setup

1. 全レアリティの作品データを `public.anime_works` に登録する。
2. Supabase AuthでAnonymous Sign-Insを有効にする。
3. 重複ポイントの付与数を決定して `public.duplicate_point_rewards` を更新する。
4. 画像の利用条件を確認してから作品画像を取り込む。
5. 公開前に認証・コレクション分離・連続抽選をテストする。

公開フロントエンドにはpublishable keyのみを使用します。secret key / service_role keyをリポジトリへ登録しないでください。
