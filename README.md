<div align="center">

# MAGI

**Three minds, one decision.** A desktop console that puts a dilemma to a vote among<br>
MELCHIOR·1, BALTHASAR·2 and CASPER·3, after the supercomputers of _Neon Genesis Evangelion_.

![The Live Console during a review: Melchior has approved, Balthasar is answering and Casper is queued](docs/live.png)

</div>

You type a fictional dilemma. Three language models judge it on their own, each through one side of
the same person: the scientist, the mother and the woman. If they disagree, they read one another,
answer the strongest objection and vote again. Two of three decide.

It runs on Linux with local models through [Ollama](https://ollama.com), or with hosted ones.

## The console

|  |  |
|---|---|
| ![The voting panel: approved by two votes to one](docs/panel.png) | ![The verdict window with the winning case and the dissent](docs/verdict.png) |
| **The panel.** The layout of the original display, with live values. | **The verdict.** Who carried the vote, who dissented, and what would change it. |
| ![Vote counts by unit and how often each pair agrees](docs/patterns.png) | ![The start-up screen: the units report ready, a field of hexagons fills and a countdown runs](docs/boot.png) |
| **Patterns.** How each unit tends to vote, and how often two of them agree. | **Start-up.** A memory test, a check of the units and a countdown, in step with the sound. Any key skips it. |

When the units reach deadlock or a vote fails, the alarm takes over the screen:

![A full-screen orange EMERGENCY banner between rows of red kanji plates](docs/emergency.png)

The pictures use sample votes and sample system readings.

## Run it

You need Node.js 24 with npm, a Linux desktop and a Japanese serif such as Noto Serif CJK JP.

```sh
git clone https://github.com/kenjiknk/magi
cd magi
npm install
npm start
```

For a free, fully local council:

```sh
ollama pull qwen3:4b-instruct
```

Then press `Ctrl+,`, give each unit a model, and save. Try:

> Forty people are still below. Holding the gate open for them puts the nine people on the ramp at
> risk. Would you hold the gate?

`npm run package` builds an AppImage in `release/`.

## How a vote works

```
dilemma ─┬─ MELCHIOR·1   the scientist ─┐
         ├─ BALTHASAR·2  the mother ────┼─ all agree? ── yes ─→ verdict
         └─ CASPER·3     the woman ─────┘       │
                                                no
                                                ↓
                        each reads the others, replies, votes again ─→ verdict
```

| Unit | Puts first |
|---|---|
| **MELCHIOR·1** | The best supported outcome, counting everyone equally |
| **BALTHASAR·2** | The duty to her child and to those in her care |
| **CASPER·3** | Her own agency, and the loyalties she would willingly own |

| Result | When |
|---|---|
| 可決 **Approved** / 否決 **Rejected** | Two of three votes, or all three under the unanimous rule |
| 保留 **Pending** | No side carries the vote, and a unit says a decisive fact is missing |
| 膠着 **Deadlock** | No side carries the vote |

- **The rule is yours.** Majority is the default, as in the series. Choose unanimous in Settings for
  critical decisions.
- **A silent unit does not stop the vote.** A failed request is repeated once. After that the unit
  goes 通信途絶 _offline_ and counts for neither side. If only its review fails, its first vote stands.
- **The verdict quotes the units.** No extra model interprets them.
- **The units answer in the language of the dilemma.**

Agreement among models is not proof. Every vote is fiction, so check real decisions elsewhere.

### Reading the panel

| Line | Meaning |
|---|---|
| `CODE` | Number of the decision in the log |
| `EXTENTION` | Token limit for each answer. The spelling is the one on the original screen. |
| `EX_MODE` | `ON` when any unit uses a hosted model |
| `PRIORITY` | `AAB` for majority, `AAA` for unanimous |

### Do the three really differ?

That depends on the model. **Log → Patterns** shows it for your own decisions, and this script runs
eight fixed dilemmas past all three units:

```sh
node scripts/divergence.mjs qwen3:4b-instruct
```

## More than a vote

- **Live Console** keeps the panel in view beside a channel for each unit, with text as it is written,
  and shows CPU, memory, GPU, network, disk and processes. Green is nominal, amber starts at 70% and
  red at 90%.
- **Context** attaches up to three text files, and can ask MELCHIOR which fact is missing.
- **Exchanges** shows each reply beside the objection it answers.
- **Compare** changes one condition of an earlier dilemma and sets both votes side by side.
- **Log** keeps every decision, searchable, on your computer.

| Key | Action |
|---|---|
| `Enter` / `Shift+Enter` | Submit / new line |
| `1` `2` `3` | Open the report of a unit, outside the prompt |
| `Ctrl+H` / `Ctrl+,` | Log / Settings |
| `F11` | Fullscreen |
| `Esc` | Close a window or cancel the vote |

## Models

| Provider | Where it runs | Needs |
|---|---|---|
| Ollama | On your computer | A model with structured output |
| OpenRouter | Hosted | An API key |
| Codex CLI | Hosted | The CLI, signed in |

Each unit can use a different model and provider. A vote makes up to six requests, or up to twelve if
every one has to be repeated.

## Privacy

- With Ollama, nothing leaves your computer.
- Hosted units ask for confirmation on every vote. They receive the dilemma, its attachments and, in
  review, the reports of the other units.
- The API key is stored only if your keyring can encrypt it. Otherwise it lasts for the session.
- The log is a local SQLite file, readable only by your user but **not encrypted**. It lives with the
  settings in `~/.config/MAGI`.

## Under the hood

| Path | What is in it |
|---|---|
| `desktop/council.mjs` | The three characters, the rounds and the decision rules |
| `desktop/main.mjs` | Electron process: keys, log, model access |
| `src/Panel.tsx` | The voting display |
| `src/LiveConsole.tsx` | The Live Console |
| `src/Verdict.tsx`, `src/Log.tsx` | The verdict, the log and its patterns |
| `src/components/evangelion` | EVA UI, copied from its registry |
| `scripts/mix-sounds.cjs` | Rebuilds the sound effects from their recordings |

```sh
npm run lint
npm test
npm run test:desktop
```

`./scripts/check.sh` runs lint, types, tests and the build. It also works without Node.js if Electron 44
is installed system-wide.

## Credits

- Interface components: [EVA UI](https://www.ff.bio/ui/evangelion), MIT
- Typefaces, SIL Open Font License: [VT323](src/fonts/VT323-OFL.txt),
  [Barlow Condensed](src/fonts/BarlowCondensed-OFL.txt),
  [Share Tech Mono](src/fonts/ShareTechMono-OFL.txt) and [League Gothic](src/fonts/LeagueGothic-OFL.txt)
- Keyboard: [Bucklespring](https://github.com/zevv/bucklespring) recordings of an IBM Model M, under
  [their own GPL](public/bucklespring/NOTICE.txt)
- Sound effects: public-domain recordings of period machines, [listed here](src/sounds/NOTICE.txt).
  None of it is audio from the series.

MAGI is an unofficial fan project, with no affiliation to khara, Gainax or the owners of _Evangelion_.

## Licence

[GPL-3.0-or-later](LICENSE). Bundled fonts, recordings and components keep the licences above.
