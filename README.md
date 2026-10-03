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

## Multiplayer demo opponent

Create a private multiplayer room in the browser, then run the development-only
opponent with the displayed room code:

```bash
npm run demo:opponent -- ABC123
```

After a three-second delay, the opponent joins as `Demo Rival`, types at about 42
WPM, and disconnects when the match ends. Keep `npm run dev` running in a separate
terminal while using it.

If port 3000 is occupied, run both processes on another local port:

```bash
PORT=3100 npm run dev
TYPE_ROYALE_URL=http://localhost:3100 npm run demo:opponent -- ABC123
```

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Analytics

PostHog starts in `instrumentation-client.ts` and sends page views, page leaves,
and automatic interaction events to the Type Royale project (US Cloud, project
643977). Anonymous visitors do not create identified person profiles. Input
values are masked in session replay; recording availability follows the project's
PostHog settings and billing limit.

The public, write-only project token is included so deployment needs no extra
configuration. To use another project, set `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`
and `NEXT_PUBLIC_POSTHOG_HOST` before building. Set the token to an empty string
to disable PostHog. Never use a personal or secret API key here.

Events include `environment` (`development` or `production`) so local verification
can be filtered out. This setup follows the
[PostHog Next.js integration](https://posthog.com/docs/libraries/next-js).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
