# Maun: what we're building

## Purpose

Win the Beta Testers track. Sarvam asks for three things there: push the new model, build something creative or a test harness, and give hands-on feedback. Maun does all three at once. It's a game people want to finish, and playing it measures the model.

**Success means:**
- A judge alone with a laptop and headphones finishes in about five minutes, or gets the idea in 90 seconds with Quick Play.
- Betaal catches a player's real contradiction and says so in his own voice.
- At least 30 people play, and the report card shows counts with honest ranges.
- Sarvam gets a two-page report with failing clips and workarounds.

**It fails, even if it runs, if:**
- it accuses a silent player of speaking;
- it says a player contradicted themselves when they didn't;
- a judge gets stuck without a microphone;
- the secret model name leaks.

## The game

The player wears headphones. The story plays out in a 3D night forest behind the words, with three torches and English subtitles under his words.

| # | Scene | Rule | What happens |
|---|---|---|---|
| 1 | `intro` | none | Betaal whispers the rules |
| 2 | `heads` | silent | Tale: two friends' heads are switched. Two tricks. |
| 3 | `headsRiddle` | speak | "Which one is the husband? Why?" |
| 4 | `whisper` | touch | He whispers a word behind you. Touch it, from six. |
| 5 | `suitors` | silent | Tale: three men loved Maya |
| 6 | `grief` | touch | All three say the same sentence with different feelings. Touch the one whose grief is real. |
| 7 | `suitorsDeeds` | silent | What each man did. One trick. |
| 8 | `suitorsRiddle` | speak | "Who has earned her hand? Why?" |
| 9 | `attack` | silent | You walk. Then he uses your two answers against you. |
| 10 | `defence` | speak | You answer him |
| 11 | `finale` | silent | Tale: the father, the son, the daughter and the mother |
| 12 | `finalRiddle` | silent | The riddle has no answer. Twelve seconds of silence wins. |
| 13 | `won` or `lost` | none | Ending, then what your ears got right |

**Torches.** Start with three.
- Speaking in a silent or touch scene costs one. He laughs at you, and the tale goes on.
- Losing the last one restarts that act with one torch. The game never ends early.
- A weak answer costs one, but never the last.
- The right whispered word relights one, up to three.
- **The grief choice never changes torches.** A wrong choice may be the model's fault, so it mustn't be punished, and punishing it would spoil the data.
- In `finalRiddle`, the first word spoken gets a second chance. The second loses.

**Quick Play** (90 seconds, no microphone needed): lines `i1` and `i4`, then `z1` and `z2` with typed or spoken answers, then the attack.

**The second night** (added on 26 December, when Manish asked for it). Players who win the first night can carry him again. It takes about three minutes. It counts as a new play, so its choices are saved beside the first night's.

| # | Scene | Rule | What happens |
|---|---|---|---|
| 1 | `secondIntro` | none | He lied about not flying away |
| 2 | `promise` | silent | Tale: Tara keeps a promise, and three people let her go. Two tricks. |
| 3 | `promiseRiddle` | speak | "Who gave up the most, and why?" |
| 4 | `rhyme` | touch | A harder whisper: six words that differ only in their first sound |
| 5 | `attack`, `defence` | silent, speak | He sets tonight's answer against last night's |
| 6 | `warning` | silent | He tells the King who is waiting for him. One trick. |
| 7 | `freed` | none | Ending |

The torch rules are the same, and there's no way to lose. Last night's belief stays in the page and is gone after a reload.

**Without a microphone,** the full game still works. Answers are typed, the silence rule is off, and the screen says so. In the final riddle a text box tempts them, and leaving it empty for 12 seconds wins. Anyone can go on without answering the browser's microphone question.

**If the player leaves the page or goes offline,** he waits, then goes on from the same line. Nothing said while the page is hidden counts, and the final 12 seconds start again.

**If he hears himself through the speakers,** nobody loses a torch, and the screen asks for headphones.

## Listening for speech

1. A speech detector in the browser (`@ricky0123/vad-web`) finds clips that contain a voice. Everything else never leaves the player's computer, which protects privacy and saves credits.
2. The torches shiver as soon as a voice starts. After 0.6 seconds of speech, and again at 1.5, what's been said so far goes to Saaras V4, so Betaal can cut in mid-sentence. The whole clip goes when the voice stops, unless he has already reacted. This check asks for the language Betaal is speaking, because short snippets of Betaal's own voice otherwise come back in other scripts and can't be recognised.
3. It counts as speaking only if there's at least one real word (laughs and hums aren't words) and it isn't Betaal's own voice coming back through the microphone.

If Saaras fails or is slow, the player isn't punished. **When in doubt, they stayed silent.**

## The contradiction engine

1. Saaras turns the spoken answer into English. Typed answers skip this.
2. Sarvam 105B extracts one belief, as a single plain sentence.
3. Prism scores whether the two beliefs pull against each other, from 0 to 1. Each belief comes with the player's words, as `belief (He said: answer)`, because a short belief loses details like the ashes. On the 20 pairs in `scripts/pairs.json`, this caught 9 of 10 clashes with 1 false accusation, against 7 and 2 for beliefs alone.
4. At 0.4 or more, Betaal attacks the contradiction. Below that, he challenges the weaker reason and never claims a contradiction. Manish lowered this from 0.6 on 25 December. Adjust it using `scripts/contradiction_test.py`.
5. Sarvam 105B writes four lines in Betaal's language, with English for the subtitle. For a contradiction he works from the player's own answers, with names taken out. For a challenge he sees only the beliefs. Prism checks each one: is it true to both beliefs, is the clash clear, is the language right, and does the subtitle match? Code checks it can be performed. The line with the best weakest score wins. If none reaches 0.5, he writes again, up to three times in all, then a saved line plays. A challenge is checked differently (is it fair to one belief, does it raise a real doubt, does it avoid accusing him?) and needs 0.6. `web/lib/attack.ts` is the game's version, and `scripts/attack_writer.py` was the first.
6. The performed voice records it while the player walks (lines `k3` and `k4`, then wind and footsteps). The game matches its loudness to the recorded lines.
7. If that takes more than 20 seconds or fails, Bulbul V4 Flash says it without tags. If that fails too, play saved line `b1` or `b2`.

Step 7 also keeps the game alive after the hackathon, when access to the performed voice ends.

Beliefs and answers stay in the browser as text and are sent back when needed. The server doesn't store it.

## The take engine

For each line in `story/story.json`, record a take, check it, and stop at the first clean one, with at most three takes.

| Check | How | Passes when |
|---|---|---|
| Words | Saaras transcript against the script | 85% similar or better |
| Tag read aloud | English tag words in the transcript | None found |
| Laugh, cry, sigh, cough | YAMNet sound classifier | Matching sound scores 0.10 or more |
| Whisper | How much of the speech is voiced | Under half is |
| Happy, sad, angry, fear, confused, shout | Manish listens | He approves it |

The sound classifier misses many laughs, cries and coughs that a person hears, so a missing sound is a reason to listen, not proof of a fault.

Nothing here can judge the last group, so the code never claims to. YAMNet has classes for whispers and shouts, but on 25 December it scored this voice's real whispers and shouts at about 0, while voicing told whispers apart clearly (10 to 35% voiced, against 66 to 96% for the rest). Manish approves every clip before it goes in the game. Record how often he agrees with the automatic checks.

The four `story/matrix.json` voices also perform 11 of the model's 12 tags in Hindi and English, three takes each: 264 clips. The romance tag is left out. This gives the "what works where" table.

## Measuring with players

- **Whisper:** six words, one played at random. Guessing gets 1 in 6.
- **Rhyme** (second night): six words again, all ending the same way. It asks how clear a whispered consonant is. The report counts it apart from the easier words.
- **Grief:** three voices and three feelings, dealt at random every game, so no voice or position is tied to a feeling. Guessing gets 1 in 3.
- Players choose by touch, so a speech recognition mistake can't spoil the data.
- Store only: test name, clips shown, target, choice, time, and a random play ID. No voices, names or answers. Tell players this before they start.
- Show counts with a 95% range, such as "21 of 30 (52% to 83%)". With few players, the range is wide, and that's fine.
- The report page needs a private key. Don't make results public unless Sarvam agrees.

**The harder test.** `studio/edge.py` makes 152 clips from `web/story/edge.json`: numbers, names, mixed languages, long lines, odd tags, punctuation and repeats. 40 of them are "empty": words that suit a laugh or a cry, with no tag. `studio/measure.py` measures how long a tag lasts and how much ten readings differ. `studio/blind.py` mixes the empty clips with tagged ones, so a listener's yes can be trusted.

## Technical design

One Next.js site on Vercel's free plan. No other server.

| Route | Takes | Returns |
|---|---|---|
| `POST /api/play` | JSON: `mode` (`full`, `quick` or `second`) | `{playId}` or `{full: true}` |
| `POST /api/listen` | form: `audio`, `playId`, `recent` (JSON list of lines from the last 6 seconds), `language` (`hi`, `en` or `te`) | `{spoke, text}`, plus `failed` when it couldn't check |
| `POST /api/answer` | form: `audio` or `text`, `playId`, `riddle` (`heads`, `suitors`, `promise`, `defence` or Quick Play's two), and for a defence the `accusation` it answers | `{ok, belief, english}` |
| `POST /api/attack` | JSON: `playId`, `earlier`, `now`, `saidEarlier`, `saidNow`, `language` (the same three) | `{said, en, audio, voice, kind}`, with `said` empty in English, or `{saved: true}` |
| `POST /api/choice` | JSON: `playId`, `test`, `shown`, `target`, `picked` | `{ok: true}` |
| `GET /api/report` | private key in the `Authorization` header, which stays out of logs | rows for each test |

**Sarvam's web API.** Base `https://api.sarvam.ai`, header `api-subscription-key`.

| Use | Request |
|---|---|
| Voice | `POST /text-to-speech`, JSON `{text, language_code, speaker, model, output_audio_codec}`. Audio is base64, in `audios[]`. |
| Speech to text | `POST /speech-to-text`, form `model=saaras:v4`, `mode` (`transcribe` or `translate`), `language_code=unknown` (for the silence check, the language Betaal is speaking, and for Telugu recordings, `te-IN`), `file`. At most 30 seconds. |
| Writing | `POST /v1/chat/completions`, `model=sarvam-105b`, with `response_format` JSON schema |
| Judging | `POST /v2/systemone`, `model=sarvam-prism`, `{state, questions}`. Read `answers.q.noul`. |

The performed voice accepts 500 characters per request, tags included, and can take many seconds. Give it a 90-second timeout in the studio. Its tags fade after a sentence, which is why story lines are short. The fast voice would read tags aloud, so always send it plain text.

**Database** (Neon, free plan):

```sql
create table plays (id uuid primary key default gen_random_uuid(), mode text not null default 'full',
  calls int not null default 0, created_at timestamptz not null default now());
create table choices (id bigserial primary key, play_id uuid not null references plays(id),
  test text not null check (test in ('whisper','grief')), shown jsonb not null, target text not null,
  picked text not null, created_at timestamptz not null default now(), unique (play_id, test));
```

**Limits:** 40 plays a day, 60 calls a play (a clip over 10 seconds counts as two, over 20 as three, and judging an answer adds two), answers cut at 300 characters. After the daily limit, people can still play with saved lines.

## Look and sound

- A 3D night forest from start to end, where the characters act out each line as he says it. Manish asked for this on 25 December, in place of the first plan's black page.
- The characters began as Kondapalli dolls. On 26 December Manish asked for a more realistic look, so they now have sculpted faces, eyes that blink, woven cloth and hair, and the forest has bark, leaves and soil. Later that day Manish found the doll faces offputting and asked for realistic people. Their bodies, faces and skin now come from MakeHuman, whose models are CC0, so anyone may use them freely. `scripts/build_people.py` shapes them into nine bodies. Clothes, hair, jewellery, props and the forest are still made in code with three.js.
- `lib/staging.ts` says who stands where for every line. It has no 3D code in it, so it can be tested.
- **The picture must never give away a test.** The three grieving men are identical, and every whispered word gets the same scene.
- Losing a torch makes the whole forest darker. Winning brings the morning.
- White words with torchlight as their only colour. Titles and choices are in Yatra One, drawn like hand-painted signs. What Betaal says is in Tiro, like a printed storybook. Everything else is in Mukta, which stays clear when small. Manish asked for better fonts on 27 December. The night behind them is indigo and wine red, like dyed cloth. Manish asked for richer colours on 27 December. The tales get half of it, so faces and clothes keep their own. If a browser can't draw 3D, the words appear on a black page and the game still works.
- **One light for each place.** Manish noticed on 27 December that the light changed from shot to shot. `components/world/rig.ts` now fixes where the fire and the moon stand in each place, and the camera moves around them, so a shadow never changes sides. The silver moonlight comes from the moon in the sky. The rangoli catches light and shadow like the ground it lies on, everyone has a soft shadow at their feet, and every flame lights the ground below it.
- People who are only listening stand in their own way, with their hands together, behind them or on a hip. They shift their weight and nod.
- The screen doesn't repeat the rules. Betaal gives them in the intro, and Manish removed "Stay silent" and "Speak now" on 26 December. A line at the bottom appears only for what the player couldn't know, such as being offline, needing headphones or having no microphone.
- Slow devices get fewer pixels, and anyone who asks for reduced motion gets a still camera.
- One settings panel, which Manish asked for on 26 December: the volume of the voices, the forest and the music, Betaal's words with English or English only, larger words, brightness, graphics and camera. The tale waits while it's open, and nothing said then counts. The voices can't be turned down to nothing, because the game measures them. Settings stay in the player's browser and are never sent.
- Betaal's place in 3D: `behindLeft`, `behindRight`, `left`, `right`, `front`, `back`, `far`. Use the browser's `PannerNode` with `HRTF`.
- Quiet wind and footsteps while walking. Make these in code or use sounds with a clear licence.
- **Lips.** `lib/lips.ts` reads the shape of Betaal's mouth from the sound itself, 60 times a second: strength near 800 Hz opens the jaw, above 1800 Hz stretches the lips, and neither rounds them. So it works for live attacks too. His lips stay still for the whispered, rhyming and grieving clips, or players could read the answers from them.
- **One voice.** `lib/tone.ts` measures each story line's bass and treble and turns them up to 4.5 decibels towards his usual tone, then gives them all the same soft echo. The test clips play exactly as they were made.
- **Music.** `lib/music.ts` makes a low drone with far temple bells. It has its own volume, leaves when he asks a riddle, and is silent in the listening tests.
- Never play a sudden sound louder than the tale. Shouts are level-matched.
- Say on screen, in About, that the voices are AI-generated.

## The home screen

On 26 December Manish asked for a home screen that feels like a game's title screen, not a slide. The 3D forest is the picture, and the interface is only words in its four corners. `lib/home.ts` holds the menu's choices and says what the world shows for each. The world reads that as `moment.home`.

1. **Loading.** The word मौन fills with fire as far as the loading has really got, a bar says the same in numbers, and three torches light on the way. One line at a time says how to play. Every movement here is a change of position or opacity, which the browser can animate while the page is busy. The menu opens as soon as the home screen can be drawn. The people for the tales are finished behind it.
2. **The gate.** When everything is ready, the torches stay lit and the screen invites the player in: "Put on headphones, then touch anywhere or press any key." Browsers allow no sound before a tap, so this one starts it. The black lifts over 1.5 seconds. Someone coming back from a tale doesn't see the gate again.
3. **The menu.** The title is at the top left and the nights are below it: Begin, Quick Play and The second night. Chapters, Settings and About are at the top right, with the languages and the credit below them. On a phone they are all in one list under the picture. A small flame marks one choice and a few words beside it say what it is. The mouse, the arrow keys, Tab and Enter all work, and a finger needs one tap. The world answers whatever the player points at and rests when they stop. Until the first night is won, the second is shown closed, with the reason. Chapters appear once one is reached.
4. **Leaving.** The menu fades and the scene goes black over 1.2 seconds, then the tale starts from the black. If the browser asks for the microphone, that step waits over the scene first, and "Play without it" is always there.

**The King walks past.** Seven seconds after the menu settles, and then every 27 seconds, King Vikram walks between the tree and the stone word with a torch. The letters light up as he passes, and Betaal turns, reaches for him and grins. The camera glides slowly around them all. With a still camera, neither happens.

**Small life.** Marigold petals fall, fireflies blink and fire wakes in the cracks of the stone word. Every 7 to 11 seconds something small happens: a shooting star, a bat, a gust, far lightning or a tilt of his head. The cold second night has no petals and no fire.

**What the player is told, and where.**

| Fact | Where |
|---|---|
| The voices are AI-generated | in About. Manish took it off the menu on 27 December |
| The game saves which words and figures they touch, never who they are | in About |
| Only clips with a voice leave the device, Sarvam turns them into words, and the game doesn't store them | when the browser asks for the microphone, and in About |
| Wear headphones | at the gate, and in About |

**Sound.** Quiet wind and the music begin at the gate, at the volumes in the settings. Betaal laughs once as his eyes light, 3.8 seconds after the first tap, or sooner if another tap hurries him down. That is the end of the approved line `r1`, played from the pause after his words, so no new audio was made. A soft ember sound, made in code, marks each move of the flame. Everything stops while the page is hidden.

**Loading ahead.** While the player looks at the menu, the browser fetches the first lines in the chosen language and the speech detector's files, unless it has been asked to save data.

If 3D doesn't work, the same gate and menu appear on black.

**Credits.** Manish asked for his name in the game on 26 December. It comes from one line in `lib/brand.ts`, so changing that line changes every credit. "Manish presents" stands above the title while the game loads. "A game by Manish" is on the menu, under both endings and on the picture players share. About says who made the game and links to its code, and the page's own details name him as the author. There's no logo, only type.

## Languages

Betaal speaks Hindi, English or Telugu, chosen on the first screen. Manish asked for Telugu on 26 December. The scenes, timing and staging are shared, and players may answer in any language.

| Language | Words and tags | Clips and saved choices | Shown to players when |
|---|---|---|---|
| Hindi | `web/story/story.json` | `<line>` | always |
| English | `web/story/english.json` | `en_<line>` | `ENGLISH_READY` is true |
| Telugu | `web/story/telugu.json` | `te_<line>` | `TELUGU_READY` is true |

- Both switches are in `web/lib/story.ts`. Each stays off until Manish has approved every clip in that language. While developing, all three show.
- The mark on a saved choice keeps the languages apart in the report.
- In Hindi and Telugu, the subtitle is his own words with English beneath. In English there is only one line.
- The words that rhyme in Telugu aren't the Hindi ones, so `web/lib/story.ts` also says what they mean.
- A live attack in Telugu follows the Hindi rules: Telugu script only, the familiar "నువ్వు", the same lengths and the same checks. The code also refuses the polite "మీరు".
- Telugu letters come from Tiro Telugu, the sister of the Hindi typeface. The browser fetches it only when there is Telugu on the screen.

## Small upgrades

Manish asked for more on 27 December. None of these sends anything.

- **Your best night.** The ending says how many torches he put out, next to the player's best night. A torch counts whether a voice or an answer without a reason lost it. Only whole nights count, and the record stays in the browser.
- **Headphone check.** In Settings on the home screen, a knock by the left ear and then the right, while the screen says which. The game is played by ear, and he whispers on one side.
- **Full screen.** In Settings, wherever the browser allows it.

## Chapters and the ending card

- **Chapters.** Anyone who has reached a chapter can start from it. What they've reached is kept in their browser and never sent. Choices made in a replay aren't saved, because someone who has heard the clips before would spoil the results.
- **Ending card.** When Betaal has learned at least one belief, the ending offers a picture with the last three, and his reply if he made one. The browser draws it, so nothing leaves the device unless the player shares it.

## Not in scope

User accounts, multiplayer, more tales after the second night, voice cloning, languages other than Hindi, English and Telugu, adaptive difficulty, and an app store version.
