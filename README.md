# YAMATO

592年から1869年まで、人物と城の動きを日本地図の上で再生する静的サイトです。データは `public/data/` の CSV です。

```bash
npm install
npm run dev
```

開発サーバは `http://localhost:5173/YAMATO/` です。人物一覧は同じサイトの `people.html` で、カードから略歴と年表を開けます。`npm test` で月送りと城の表示を確認し、`npm run validate` で CSV の参照を確認します。

## GitHub Pages

リポジトリ名は `YAMATO` を想定しています。違う場合は `vite.config.ts` の `base` を `/リポジトリ名/` に変えます。

Settings の Pages で、Build and deployment の Source を **GitHub Actions** にします。この設定は一度だけです。以降は `main` へのマージ、または `main` への push のたびに `.github/workflows/pages.yml` がサイトを更新します。

海岸線は Natural Earth（パブリックドメイン）の `public/geo/japan.geojson` です。
