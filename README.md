# Type Royale

**English** · [Português (Brasil)](README.pt-BR.md)

Type Royale is a browser typing game. You have 15 seconds to type as much of a passage as you can. Practice on your own or race another player on the same text.

- **Practice** shows your speed in words per minute (WPM), accuracy, and a keyboard heatmap of the keys you used most.
- **Multiplayer → Random** pairs you with the next available player.
- **Multiplayer → Private Room** lets you invite a friend with a six-character code.

## Run locally

With Node.js and npm installed, run these commands from the repository root.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development command starts Next.js and Socket.IO together.

## Try a race with a demo opponent

Choose **Multiplayer → Private Room → Create Room**. Keep the server running and open a second terminal. Replace `ABC123` with the code on your screen.

```bash
npm run demo:opponent -- ABC123
```

After three seconds, [Demo Rival](scripts/demo-opponent.ts) joins the room, types at about 42 WPM, and disconnects when the race ends.

If port 3000 is busy, start the server on another port and point the opponent at the same address. Run each command in a separate terminal.

```bash
PORT=3100 npm run dev
TYPE_ROYALE_URL=http://localhost:3100 npm run demo:opponent -- ABC123
```

## How multiplayer works

The [React client](app/page.tsx) measures speed and accuracy as you type. The [Node.js server](server.ts) keeps the matchmaking queue and rooms in memory. Once both players join, it sends them the same passage and starts a three-second countdown.

During the race, each client sends its character count, speed, and accuracy to the server, which relays them to the opponent. The race ends when time runs out or both players finish. The player with the highest WPM wins. Equal scores mean a draw.

The client and server share [TypeScript event definitions and timing constants](lib/socket-events.ts).

## Production

```bash
npm run build
npm start
```

Multiplayer needs a running Node.js process for Socket.IO. Use `npm start` to launch the custom server. Restarting it clears active rooms and the matchmaking queue.

## Analytics

[PostHog](https://posthog.com/docs/libraries/next-js) starts in [`instrumentation-client.ts`](instrumentation-client.ts). It records page views, page exits, and interaction events in the Type Royale project (US Cloud, project 643977). Anonymous visitors do not get identified profiles. Session replay masks input values and depends on the project's recording settings and billing limit.

The included project token is public and write-only. To use another project, set `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and `NEXT_PUBLIC_POSTHOG_HOST` before building. Set the token to an empty string to disable analytics. Never put a personal or secret API key in these variables.

Each event includes an `environment` property so you can filter out development traffic.
