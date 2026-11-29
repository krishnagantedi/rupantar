This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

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

## Saving AI-assistant tokens with Graphify

`graphify-out/` holds a map of this codebase (functions, files, who calls what). Claude Code looks things up in the map instead of reading and searching raw files, which is where most of the token usage goes when changing the app. The map is built from the code on your own machine: no AI calls and no cost.

One-time setup on each computer (needs Python 3.11+):

```
pipx install graphifyy        # the package is named graphifyy; the command is graphify
pipx inject graphifyy tree-sitter-sql
graphify install --platform windows     # on Mac/Linux: graphify install
graphify hook install         # optional: rebuild the map after every git commit
```

After changing code, run `graphify update .` (a few seconds). Ask code questions with `graphify query "…"`, `graphify path "A" "B"` or `graphify explain "X"`. The rules Claude follows are in AGENTS.md; `.graphifyignore` lists what the map skips.
