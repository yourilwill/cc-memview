# cc-memview

Claude Code の永続メモリ（`~/.claude/projects/*/memory/*.md`）を全プロジェクト横断で一覧・検索できるローカルビューア。

## 使い方

```bash
npm link   # 初回のみ。グローバルコマンド memview を有効化
memview    # ローカルサーバーを起動してブラウザを開く
```

`memview` を実行すると `http://127.0.0.1:5321`（使用中なら別ポート）でサーバーが立ち上がり、既定のブラウザが自動で開く。

## できること

- 全プロジェクトのメモリを横断して一覧表示
- 名前・説明・本文の全文検索
- `type`（user / feedback / project / reference）でフィルタ
- プロジェクトでフィルタ
- メモリ本文中の `[[wikilink]]` をクリックすると、対応するメモリへジャンプ

v1 は閲覧・検索のみで、編集・削除機能はない。

## しくみ

- `src/scan.js` — `~/.claude/projects/*/memory/` を走査し、各 `.md` の frontmatter（`name` / `description` / `metadata.type`）と本文を読み取ってインデックスを作る。プロジェクト名は同ディレクトリの `.jsonl` セッションログから `cwd` を拾って人間が読める実パスに解決している。
- `src/server.js` — Node標準の `http` のみで構成した最小サーバー。`/api/memories` でインデックスをJSON配信し、`public/` を静的配信する。
- `public/` — ビルド不要の素のHTML/CSS/JS。Markdownレンダリングと `[[wikilink]]` の解決はここで行う。

外部npm依存はゼロ。Node.js 18+ があれば `npm install` すら不要で動く。

## 制約

- frontmatterは `name` / `description` / `metadata.type` という固定の形のみサポート（メモリファイルの実際の構造に合わせた最小実装）。
- Markdownレンダラーは見出し・太字・インラインコード・リスト・リンク・`[[wikilink]]` のみ対応の簡易実装。
