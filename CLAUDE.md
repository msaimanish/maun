# Maun

A five-minute voice game for the Sarvam Year-End Hackathon, Beta Testers track. The player is King Vikram, carrying the ghost Betaal. Stay silent during his tales, answer his riddles aloud, and he turns your own answers against you. Every choice also measures how well a new text-to-speech model performs.

Read `docs/SPEC.md` first, then work through `docs/PLAN.md` one task at a time. `web/story/story.json` is the script.

**Deadline:** submitted by 8 pm IST on 29 December 2026. The hackathon closes at midnight that night. Manish is building alone, with your help.

## Secrets: the most important rule

This repository is public. The new voice model is unreleased, and Sarvam asked us not to share its name or the link to its guide.

- In code, comments, docs, commit messages, file names, screenshots and the web page, call it **"Sarvam's latest TTS model"** or the **performed voice**. Its ID exists only in `TTS_MODEL` in `.env.local` and in Vercel's settings.
- Don't install Sarvam's early-access package. Call the web API directly, as `docs/SPEC.md` describes.
- Never print, log or commit anything from `.env.local`. Never send the model ID to the browser, including inside error messages.
- `scripts/check-secrets.sh` blocks unsafe commits. If it stops you, fix the cause. Never use `--no-verify`.

## Spending

Sarvam credits are limited to about 1,000 rupees' worth.

- Automated tests never call Sarvam. Use fakes.
- Before a script that will make more than 20 real calls, tell Manish the number of calls and estimated cost, and wait for his yes.
- Never regenerate audio that already passed.

## How to work

- Do one task at a time, tests first. Run the whole test suite before each commit.
- Commit after every task, and at least once on each day from 25 to 29 December, because daily commits earn points.
- When a task needs Manish's ears, voice or accounts, stop and ask. You can't judge how a voice sounds.
- After each task, explain in five plain sentences or fewer what now works, how to try it, and the one idea in it he should be able to explain to a judge.
- Don't add features that aren't in the spec. If you're behind, use the cut list in the plan.
- Don't change Hindi lines without asking. Suggest changes instead.
- If Sarvam's API behaves differently from the spec, show the response and ask. Don't guess.

## Commands

| What | Command |
|---|---|
| Web tests | `cd web && npx vitest run` |
| Studio tests | `cd studio && python -m pytest -q` |
| Run the game | `cd web && npm run dev` |
| Check types | `cd web && npx tsc --noEmit` |

## Layout

| Folder | Job |
|---|---|
| `web/` | The game, its server routes and the report page (Next.js, on Vercel) |
| `web/story/` | The script, the voices, and the lines for the voice test |
| `studio/` | Records, checks and keeps the best take of every line (Python, runs on Manish's Mac) |
| `scripts/` | Two early tests and the secret check |
