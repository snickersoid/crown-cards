# Crown Cards

[Русская версия](README.ru.md)

Crown Cards is a card game for Telegram: poker tables (cash and tournaments), PvP, seasons, a card NFT collection and CROWN payments. Contains the game engine, the bot, the table server and the web client.

## Stack

Node.js, Telegram Bot API, TON, Express

## Run

```bash
npm install
cp .env.example .env   # fill in your own values
node server.mjs
```

The repository does not contain any secrets, player data, databases or logs. Every runtime secret is read from environment variables (see `.env.example`).

## Links

- (none)

## Status

This is a snapshot of a live production game. Changes made by the game's autopilot and developers are synchronized here once a day as real code changes.

## License

All rights reserved (see `LICENSE`).
