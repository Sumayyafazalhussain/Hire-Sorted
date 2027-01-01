# HireSorted

HireSorted is a web app for HR teams at small and mid-size companies. HR connects the inbox where CVs arrive, imports the CVs for one job, and gets a ranked shortlist in which every score points to the line in the CV that proves it. The AI ranks and drafts; HR makes every decision.

- [PLAN.md](PLAN.md): what the app must do, the security rules and the database tables
- [PROGRESS.md](PROGRESS.md): everything built so far, screen by screen
- [CLAUDE.md](CLAUDE.md): how the work is done, step by step

## Run it on your computer

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000 and sign up. The "Invented data" switch at the bottom of the menu fills every screen with invented people. It works on your own computer and in a demo (see below). Changes to the invented data are gone when the page is reloaded.

## Show it to someone

A copy on Vercel can have the "Invented data" switch too. Add this to its environment variables, then deploy again:

```bash
NEXT_PUBLIC_DEMO=on
```

It isn't a secret. It only brings back the switch: importing and opening real CVs stay off until a virus scanner is connected. Settings are real, also with the switch on: a new name or password is saved, and "Delete workspace" really deletes it. Remove it, and deploy again, before customers use the app.

## Keys

The Supabase project address and its two keys go in `.env.local`, which is never committed:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
```

`SUPABASE_SECRET_KEY` is for the server only. It is needed to read the inbox and to import, upload and open CVs. Never put a secret key in this file under a `NEXT_PUBLIC_` name: anything named that way is sent to the browser.

The key for the AI that reads and scores CVs (OpenAI, Claude or Gemini) doesn't go in this file. Each company adds its own in **Settings, AI provider**, where it's stored encrypted in the database.

## Checks

```bash
npx tsc --noEmit   # types
npm run lint       # code rules
npm run build      # production build
```
