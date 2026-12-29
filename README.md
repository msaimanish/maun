<p align="center">
  <a href="https://maun-five.vercel.app/"><img src="docs/images/hero.jpg" alt="Betaal the ghost hangs upside down from a banyan tree, in front of the word Maun carved in glowing stone. Title: Maun. Stay silent while the ghost tells his tales. Answer only when he asks."></a>
</p>

<h3 align="center">A five-minute voice game in Hindi, English and Telugu, played with your voice and your silence</h3>

<p align="center">
  <a href="https://maun-five.vercel.app/"><b>Play Maun</b></a> or <a href="https://youtu.be/xJ-yL2t3_94"><b>watch the two-minute video</b></a><br>
  Wear headphones and allow the microphone. Subtitles are in English.<br>
  Short on time, or no microphone? Quick Play takes 90 seconds, and you can type.
</p>

You are King Vikram. The ghost Betaal is on your back, and he has one rule: **stay silent while he tells his tales, and answer when he asks.** He will do his best to make you talk.

The old Vikram and Betaal stories turn out to be a very good test of a voice model. The ghost has to whisper, laugh, shout, tease and grieve, and you have to believe him. So while you play, the game quietly measures whether he succeeded.

<p align="center">
  <img src="docs/images/head-swap.webp" width="800" alt="Two heads fly past each other in the dark and land on the wrong bodies.">
  <br><sub>In the dark, she joins each head to the wrong body. Now, King: which one is her husband?</sub>
</p>

## What you can play

<p align="center">
  <img src="docs/images/home.jpg" width="800" alt="The home screen. Betaal hangs from a banyan in front of the word Maun carved in stone, and King Vikram walks past with a torch that lights the letters. The choices are Begin, Quick Play, The second night, Chapters, Settings and About.">
  <br><sub>Wait a moment on the home screen, and King Vikram walks past with a torch. Betaal notices.</sub>
</p>

| Choice | What it is |
|---|---|
| **Begin** | The whole first night, in about five minutes, with your voice |
| **Quick Play** | 90 seconds, with no microphone needed |
| **The second night** | A harder three minutes, for anyone who wins the first |
| **Chapters** | Go back to any part you've reached |
| **Settings** | A headphone check, volumes, subtitles, larger words, full screen, brightness, graphics and a calmer camera |

Betaal speaks Hindi, English or Telugu. His lips follow the sound of his voice, and quiet, uneasy music plays underneath. When a night ends, the game tells you how many torches he put out and remembers your best night.

<p align="center">
  <img src="docs/images/loading.jpg" width="800" alt="The loading screen. The word Maun, written in Hindi, is half filled with fire above three torches, one of them lit, and a bar at 58 percent.">
  <br><sub>While it loads, fire climbs the word as far as the loading has really got.</sub>
</p>

## The story

| ![King Vikram walks through the forest with Betaal on his shoulder](docs/images/walk.jpg) | ![A goddess with four arms appears before a weeping woman](docs/images/goddess.jpg) |
|---|---|
| **The walk.** You carry him through the forest. He moves around you in 3D sound, so his whisper can come from right behind your ear. | **The tales.** Stay silent. He cuts in while you're still speaking, and a torch goes out. |
| ![Three identical men hide their faces in their hands](docs/images/grief.jpg) | ![A man carries bones to the river while another guards the ashes](docs/images/ganga.jpg) |
| **The grief test.** Three men say the same sentence, but only one of them is really sad. They look exactly alike, so you have only your ears. | **The riddles.** Answer aloud and say why. An answer without a reason costs a torch. |
| ![Betaal glares at the player over the King's shoulder](docs/images/caught.jpg) | ![The sun rises behind the King in the clearing](docs/images/dawn.jpg) |
| **You spoke.** Fewer torches means a darker forest. Lose the last one and that part of the night starts again. | **Morning.** The final riddle has no answer. Only silence wins. |

Everything you see is drawn by code in the browser. The bark, soil, clothes and jewellery are made in code. The people start from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s free models, and the floor is a muggu, drawn in rice flour.

**How it is lit.** Each place has one fire and one moon that never move. The camera goes around them, so shadows stay where they belong from one shot to the next. When a torch goes out, that light is really gone.

**How it stays smooth.** A graphics card needs a small program for every kind of surface, and a new visitor's browser has to make each one. The game asks for them all early, in the background, so the page never freezes to wait for one. The menu opens once the home screen is ready, and the people for the tales are finished behind it. Then the game times a few frames on your computer and picks a sharpness it can draw smoothly.

## How it hears you

```mermaid
flowchart LR
    A[Microphone] --> B{Is it a voice?<br/>checked in your browser}
    B -- no --> C[Nothing leaves<br/>your computer]
    B -- yes --> D[Saaras V4<br/>turns it into words]
    D --> E{Real words, and not<br/>his own echo?}
    E -- no --> F[You stayed silent]
    E -- yes, during a tale --> G[A torch goes out]
    E -- yes, after a riddle --> H[Sarvam 105B finds the belief<br/>Prism checks for a reason]
```

- **It gives you the benefit of the doubt.** When it isn't sure, you stayed silent. It filters out coughs, laughs and his own voice from your speakers, and a slow network never costs you a torch.
- **It doesn't wait for you to finish.** It checks after 0.6 seconds of speech and again at 1.5, so he can interrupt you.
- **He uses your answers against you.** Prism compares your two answers and the beliefs behind them. Sarvam 105B writes four replies, Prism checks each one is fair, and the best is performed while you walk. If your answers don't clash, he questions one of them instead of accusing you.
- **He shows you what he learned.** The ending has a card with the beliefs he found in your answers. Your browser draws it, and you choose whether to share it.
- **Your voice isn't stored.** Only clips with a voice in them are sent to Sarvam. The game saves which word or figure you touched, and nothing about who you are.

## How it measures the voice

Two scenes are also listening tests. Players answer by touch, so a speech recognition mistake can't spoil the data.

| Test | What you do | Guessing gets |
|---|---|---|
| Whisper | Touch the word he whispered, from six | 1 in 6 |
| Grief | Touch the man whose grief is real, from three | 1 in 3 |

The second night, for anyone who wins, makes the whisper test harder: all six words rhyme.

Voices, feelings and positions are dealt again every game, so no voice is tied to a feeling. A private report page shows the counts with a 95% range, because "21 of 30" means little without one.

## Built with

| Job | Tool |
|---|---|
| Betaal's performance | Sarvam's latest TTS model |
| Speech to text | Saaras V4 |
| Understanding answers | Sarvam 105B and Prism |
| 3D world | three.js |
| Finding voices in the browser | `@ricky0123/vad-web` |
| Site and server | Next.js on Vercel, with Neon Postgres |

All the voices are AI-generated. A Python tool, the **take engine**, recorded them. It performs a line, transcribes it, checks the words, listens for the laugh or whisper that was asked for, and tries again if something is missing. A person then approves every clip.

## Run it yourself

You need Node 20.9 or newer and a [Sarvam](https://www.sarvam.ai) key. The database is only used on the live site.

```bash
git clone https://github.com/msaimanish/maun.git
cd maun
cp .env.example .env.local
cd web && npm install
npm run dev
```

Put your key in `.env.local`, then open <http://localhost:3000>. While developing, `N` skips to the next line, and `/world-test` shows any moment of the story in 3D.

| Check | Command |
|---|---|
| Game tests | `cd web && npx vitest run` |
| Take engine tests | `cd studio && python -m pytest -q` |
| Types | `cd web && npx tsc --noEmit` |

The tests never call Sarvam, so they're free to run.

## Where things are

| Folder | What's in it |
|---|---|
| [`web/lib/game.ts`](web/lib/game.ts) | The rules, with no screen or sound |
| [`web/lib/staging.ts`](web/lib/staging.ts) | Who stands where, line by line |
| [`web/components/world/warmer.ts`](web/components/world/warmer.ts) | Gets the graphics ready before you see them |
| [`web/components/world/`](web/components/world) | The forest, people, fire and camera |
| [`web/story/story.json`](web/story/story.json) | The script |
| [`studio/`](studio) | The take engine |
| [`docs/SPEC.md`](docs/SPEC.md) | The full design, and the reasons behind it |

## License

The code is free to use under the [MIT License](LICENSE). The recorded voices in `web/public/audio/` were made with Sarvam's models, so Sarvam's own terms also apply to them. The human models in `web/public/people/` come from MakeHuman and are [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

Maun means silence. It was made for the Sarvam Year-End Hackathon, Beta Testers track.
