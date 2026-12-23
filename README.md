This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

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

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## Zennと個人ブログへの同時掲載

Zenn と Cloudflare の既存の Git 連携で同じ `main` の `articles/*.md` を読み込みます。
専用ブランチや GitHub Actions は不要です。

1. Front Matter の `published` を `true` にします。初稿執筆日は日本時間で `date` から取得します。
   公開日と異なる場合は `written_at: '2026-10-30'` を指定します。
2. 記事の公開前や日付の修正後に `npm run zenn:sync` を実行します（Node.js 24）。
   公開原稿の冒頭に原文リンクと初稿執筆日の注記を追加・更新します。
   ローカルの原稿だけを更新するので、差分を確認して注記ごとコミットしてください。
3. Zenn には原稿がそのまま反映され、個人ブログでは読み込み時に先頭の定型注記だけを除去します。
   Zenn の公開日時は変更しません。

記事間リンクは `[前回](https://zenn.dev/milkcocoa0902/articles/ktor_application_01)` のように
Zenn の URL で記述します。リンクカードは同じ URL を単独の段落にします。
個人ブログでは公開済みの自分の記事に限り、リンクとカードをブログ内に切り替えます。

既存のブログ URL を維持するため、原稿名 `k8s-upgrade-notes` と `gitea-upgrade-1-17-to-1-26` は
個人ブログではそれぞれ `k8s-upgrade` と `gitea-upgrade-1.17-to-1.26` に対応します。
対応表は `src/lib/articleLinks.mjs`、動作確認は `npm run test:zenn` です。
