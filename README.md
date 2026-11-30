# ChadGPT

An iMessage-style chat with Chad, the blissfully oblivious SNL character. The world spins out; Chad says "Okay."

## Running it

```bash
npm install
npm run dev
```

Open http://localhost:3000. That's it — Chad works out of the box.

### Optional: local LLM

Most messages are understood with keyword rules in `lib/chad-brain.ts`. For ambiguous messages the API asks a local [Ollama](https://ollama.com) model to classify the intent, if one is running:

```bash
ollama pull phi3:mini
ollama serve
```

Override with `OLLAMA_URL` and `OLLAMA_MODEL`. If Ollama isn't reachable, Chad silently falls back to keywords.

### Optional: voice clips

Chad speaks when these files exist in `public/` (they are gitignored): `okay.mp3`, `all good.mp3`, `sure.mp3`, `word.mp3`, `haha.mp3`, `nah.mp3`. Lines without a clip are silent.

## How Chad works

- `lib/chad-brain.ts` classifies a message into an intent (greeting, breakup, high stakes, forbidden button, monologue, ...) and plans a timed reply script: read receipt, typing bursts and false starts, lines, stage directions like *(wanders toward fridge)*, and events like the big red button alarm.
- `lib/scenes.ts` defines the scenes (Mars Colony, The Breakup, Villain's Lair, ...) with suggested lines for the user to play.
- `app/api/chat/route.ts` picks the intent (keywords, optionally refined by Ollama) and returns the plan; `app/page.tsx` plays it out.
- `chadgpt_character_context.md` is the character bible the reply tables are written from.

## Tests

```bash
npm test
```
