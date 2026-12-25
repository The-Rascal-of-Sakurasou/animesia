# Animesia

**アニメを、自分のペースで。**

Animesiaは、アニメ作品を検索し、自分の視聴リストを整理・管理するための個人用ライブラリです。

- Website: https://the-rascal-of-sakurasou.github.io/animesia/
- Repository: https://github.com/The-Rascal-of-Sakurasou/animesia

## ブランド

- 表記：Animesia
- ロゴ：四隅のフレームと中央の光を組み合わせたオリジナルシンボル
- メインカラー：コーラルレッド（#D85F4B）
- 基本文字色：チャコール（#242629）
- 背景：ウォームホワイト（#F8F7F4）
- タグライン：アニメを、自分のペースで。

## 主な機能

- 日本語・英語タイトル検索
- ジャンル・作品形式・公開年による絞り込み
- タイトル順・公開年順の並び替え
- 視聴状況を「見たい」「視聴中」「視聴済み」「保留」に分類
- ブラウザ内に視聴リストを保存（会員登録不要）
- JSON形式でリストを書き出し・読み込み、手動でバックアップ・移行
- PC・スマートフォン・タブレットに対応

## データ

Supabase の `public.anime_works` から `is_active=true` の作品のみ取得します。現在の有効作品数や各メタデータの充実度は、データベースの登録状況に依存します。未登録の画像・あらすじ・配信先などを推測で表示しません。

公開フロントエンドでは Supabase の publishable key を使用します。secret key / service_role key は公開リポジトリへ登録しないでください。

## 保存とプライバシー

視聴リストは利用中のブラウザの localStorage に保存されます。サーバーには同期されないため、別端末とは自動同期されません。ブラウザデータを消去するとリストが失われる可能性があります。JSON書き出し機能でバックアップしてください。

## 今後の改善方針

- 作品画像・あらすじ・出典・更新日の整備
- 作品データの不足や表記ゆれの改善
- 配信先など、更新頻度の高い情報を扱う場合の確認日時・出典表示
- 利用者の要望に基づく機能検証


## カタログ拡張

- `scripts/sync-anime-catalog.mjs` は、ODbL 1.0 / DbCL 1.0 の anime-offline-database から作品メタデータを最大10,000件まで追加します。
- AniListを出典に含むレコードは取り込み対象から除外します。
- 画像URLは権利未確認の候補として保存し、`image_rights_status = approved` になるまで表示しません。
- 取り込みにはGitHub Actions Secretsの `SUPABASE_URL` と `SUPABASE_SERVICE_ROLE_KEY` が必要です。Service Role Keyは公開リポジトリ、ブラウザーコード、コミットに記載しないでください。
- カタログの派生データはODbL 1.0 / DbCL 1.0の条件に従います。詳細は `data-sources.html` を参照してください。
