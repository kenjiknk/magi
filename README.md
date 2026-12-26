<div align="center">

<sub>特務機関 NERV ／ 技術開発部 ／ 第一課</sub>

# MAGI

**Multiple-personality decision system · Technical reference and operating procedure**

`DOCUMENT NERV-TD1-MAGI-01` · `CLASS: OPERATOR` · `STATUS: IN SERVICE`

[Overview](#1-overview) · [Commissioning](#6-commissioning) · [Operating procedure](#7-operating-procedure) · [Operator manual](docs/manual.md)

![The Live Console during a review: Melchior has approved, Balthasar is answering and Casper is queued](docs/live.png)

</div>

> _This document is written in character. MAGI is an unofficial fan project and the software is real.
> Notes marked **[OOC]** step out of the fiction._

The **MAGI** (マギ) are a group of three computers that deliberate on a proposal and settle it by vote.
Each unit judges through one part of the personality of its designer, Dr. Naoko Akagi: the scientist,
the mother and the woman. The operator submits a question that can be answered with yes or no. The
units answer independently, contest each other's reasons if they disagree, and return a decision with
its grounds, its dissent and its conditions.

<table>
<tr><th colspan="2">MAGI</th></tr>
<tr><td><b>Type</b></td><td>Decision system, three units</td></tr>
<tr><td><b>Units</b></td><td>MELCHIOR·1, BALTHASAR·2, CASPER·3</td></tr>
<tr><td><b>Designer</b></td><td>Dr. Naoko Akagi</td></tr>
<tr><td><b>Basis</b></td><td>Personality transplant, carried here by language models</td></tr>
<tr><td><b>Decision rule</b></td><td>Majority (default) or unanimity</td></tr>
<tr><td><b>Rounds</b></td><td>One, or two when the units disagree</td></tr>
<tr><td><b>Model interfaces</b></td><td>Ollama, local servers, Claude CLI, Codex CLI, OpenCode, OpenRouter</td></tr>
<tr><td><b>Platform</b></td><td>Linux desktop</td></tr>
<tr><td><b>Licence</b></td><td>GPL-3.0-or-later</td></tr>
</table>

## Contents

1. [Overview](#1-overview)
2. [The units](#2-the-units)
3. [Deliberation](#3-deliberation)
4. [Main display](#4-main-display)
5. [Subsystems](#5-subsystems)
6. [Commissioning](#6-commissioning)
7. [Operating procedure](#7-operating-procedure)
8. [Command reference](#8-command-reference)
9. [Model interfaces](#9-model-interfaces)
10. [Security and records](#10-security-and-records)
11. [Faults](#11-faults)
12. [Maintenance](#12-maintenance)
13. [Credits and licence](#13-credits-and-licence)

## 1. Overview

A single computer returns the answer it was built to return. The MAGI were built to disagree. Dr. Akagi
divided her own personality among three units and left the conflict between the parts unresolved, so
that a proposal has to survive a scientist, a mother and a woman before headquarters acts on it.

The best-known vote is that on Operation Yashima. With the probability of success put at 8.7 percent,
the MAGI returned two votes in favour and one conditional vote in favour.

![The main display after the vote on Operation Yashima: Melchior and Casper approve, Balthasar approves on condition](docs/panel.png)
<sub>**Fig. 1.** Main display after a vote on Operation Yashima.</sub>

> **[OOC]** Each unit is a language model playing a character. Agreement among the three is not proof
> of anything. Do not use a vote to decide on health, safety, law or money.

### Authorised uses

The MAGI are of most use when a question can be answered with yes or no and something is lost either way.

| Matter | Example | Classification |
|---|---|---|
| Life decisions | "Do I leave a stable job to open a bakery with my brother?" | Routine |
| Weak points of a plan | "Do we rewrite the whole system from scratch?" | Read the dissent first |
| Fiction and tabletop games | "Does the captain open the gate?" | Encouraged |
| Comparison of models | One model in each unit, the same question | Research |
| Deployment on a Friday | "The tests pass. Do we ship it?" | Pattern Blue |
| Third pizza this week | "Do I order it?" | Unanimity required |
| Messages to a former partner | "It is 2 a.m. Do I send it?" | CASPER·3 must not vote alone |

Questions of fact are not authorised. The capital of Australia is not subject to a vote.

### Service record

| Incident | Conduct of the MAGI |
|---|---|
| **Operation Yashima**<br>Episode 6 | Two votes in favour and one conditional, at 8.7 percent. It was the best plan available. |
| **Eleventh Angel, Iruel**<br>Episode 13 | The Angel took MELCHIOR·1, then BALTHASAR·2, and called a vote to destroy headquarters. CASPER·3 held out until Dr. Ritsuko Akagi finished her work, with one second left. |

<details>
<summary><b>Sealed entry.</b> Spoiler for <i>The End of Evangelion</i></summary>
<br>

Dr. Ritsuko Akagi ordered the MAGI to destroy headquarters, with herself and Commander Ikari inside.
CASPER·3 refused. The part of her mother that was a woman had chosen the man over the daughter.
The CASPER·3 of this system is written from that vote.

</details>

### Sample decisions

Obtained from this system on 26 December 2026 and quoted from the final round.

**"A fourteen-year-old pilot does not want to board the Evangelion. An Angel is above the city and there
is no other pilot ready. Do we order him to board?"** REJECTED 否決, two to one.

| Unit | Vote | Grounds |
|---|---|---|
| **MELCHIOR·1** | Approve | I would order him to board because immediate defense of the city outweighs his refusal when no prepared alternative exists. |
| **BALTHASAR·2** | Reject | No, I will not order him aboard; he is a child in my care, and I do not spend the young to meet an order or a larger goal. |
| **CASPER·3** | Reject | I would not order him aboard; no love binds me to this order, and my pride refuses to send a frightened boy into battle for duty's sake. |

**"The tests pass and it is 17:50 on a Friday. Do we deploy to production now?"** REJECTED 否決, two to one.

| Unit | Vote | Grounds |
|---|---|---|
| **MELCHIOR·1** | Conditional | I would deploy only with verified monitoring, rollback capability, and on-call coverage; passing tests alone do not establish operational readiness. |
| **BALTHASAR·2** | Reject | I would not deploy now. Passing tests do not make a Friday 17:50 release kind to those who must fix it over the weekend. |
| **CASPER·3** | Reject | I would not deploy now: passing tests do not decide what my Friday evening costs me, and I will not hand it to a pager for a release that can wait. |

**"It is 2 a.m. Do I send a message to my former partner?"** REJECTED 否決, two to one.

| Unit | Vote | Grounds |
|---|---|---|
| **MELCHIOR·1** | Reject | I would not send it now; the late hour and uncertain emotions weaken judgment, while waiting preserves a clearer decision. |
| **BALTHASAR·2** | Reject | I would not send it tonight; nothing stated shows anyone at risk, and a message written at 2 a.m. is one both people may regret by morning. |
| **CASPER·3** | Conditional | Yes, I would send it, because my heart decides this, and the hour only shows how badly I want to reach them. |

The Commander has been informed of the first decision. He ordered the pilot to board.

> **[OOC]** The answers are real and unedited. MELCHIOR·1 ran on GPT-5.6 Luna through Codex CLI, the other two
> on Claude Haiku. Another run may be worded, or decided, differently.

## 2. The units

| Unit | Part of Dr. Akagi | Gives priority to | Refuses |
|---|---|---|---|
| **MELCHIOR·1** | The scientist | The result: odds, evidence and the larger gain | Whatever costs more than it returns |
| **BALTHASAR·2** | The mother | Those in her care, before any goal, order or number | To spend them for anything |
| **CASPER·3** | The woman | Her own heart: love, desire and pride | To betray that love, or to be used |

CASPER·3 does not favour the operator, the organisation or her own child when they stand against the
one she loves. Personnel should not mistake this for a fault. It has been observed in service.

**Verified divergence.** On 26 December 2026 the units were given eight fixed dilemmas through Claude
Haiku. They divided on five. Small models separate the characters less clearly, so the measurement
should be repeated after any change of model (see [Maintenance](#12-maintenance)).

## 3. Deliberation

```
 PROPOSAL ─┬─ MELCHIOR·1 ──┐
           ├─ BALTHASAR·2 ─┼─ same side? ── yes ──────────────→ DECISION
           └─ CASPER·3 ────┘       │
                                   no
                                   ↓
              each unit reads the others, answers the strongest
              objection and votes again ──────────────────────→ DECISION
```

**Table 1. Votes**

| Vote | Meaning | Counts as |
|---|---|---|
| 可決 Approve | Yes | In favour |
| 条件付 Conditional | Yes, if the condition it names is met | In favour |
| 否決 Reject | No | Against |
| 保留 Pending | A fact that nobody stated would decide it | Neither |
| 通信途絶 Offline | No valid answer in two attempts | Neither |

**Table 2. Decisions**

| Decision | Majority rule | Unanimous rule |
|---|---|---|
| 可決 Approved / 否決 Rejected | Two votes on one side | Three votes on one side |
| 保留 Pending | Neither side has enough, and a unit is pending | Same |
| 膠着 Deadlock | Neither side has enough | Same |

The second vote is final. If a unit fails during review only, its first vote stands.

## 4. Main display

| Field | Reading |
|---|---|
| 提訴 | The proposal side |
| 決議 | The decision side, with the current state |
| `CODE` | Number of the decision in the log |
| `FILE` | Always `MAGI_SYS` |
| `EXTENTION` | Longest answer allowed, in tokens. The spelling is that of the original display. |
| `EX_MODE` | `ON` when a unit uses a hosted model |
| `PRIORITY` | `AAB` for majority, `AAA` for unanimity |

**Table 3. Unit colours**

| Colour | State |
|---|---|
| Blue | At rest or waiting |
| Blinking green | Answering |
| Green · yellow · red | Approve · conditional · reject |
| White | Pending |
| Dark, dashed outline | Offline |

The arrow between two units marks the latest reply. Select it to read the exchange. Select a unit to
read its report or to change its model.

## 5. Subsystems

|  |  |
|---|---|
| ![The verdict window with the winning case and the dissent](docs/verdict.png) | ![Vote counts by unit and how often each pair agrees](docs/patterns.png) |
| **Fig. 2.** Verdict | **Fig. 3.** Patterns in the log |
| ![The operations manual open inside the console](docs/manual.png) | ![The start-up screen: the units report ready and a countdown runs](docs/boot.png) |
| **Fig. 4.** Operations manual | **Fig. 5.** Start-up |

**5.1 Live Console** (監視端末). One channel for each unit, with the text as it is written, beside the
load of the host: processor by core, memory, graphics, network, disk and processes. Green is nominal,
amber begins at 70 percent and red at 90.

**5.2 Verdict** (審議). States who decided, who dissented, on what condition, and what would change the
result. Everything is quoted from the reports. No further model interprets them.

**5.3 Context.** Attaches up to three text files of 4,000 characters each to a proposal. On request,
MELCHIOR·1 names the one missing fact that could change a vote.

**5.4 Exchanges.** Sets each reply of the second round beside the objection it answers.

**5.5 Compare.** Repeats an earlier vote with one thing changed and shows both, unit by unit.

**5.6 Decision log** (決議記録). Keeps every decision with its three votes. It can be searched, and any
entry can be reopened or deleted.

**5.7 Patterns.** Counts the votes of each unit, the changes made in review, and how often each pair
agrees before reading the other.

**5.8 Prompt.** A terminal line with the sound of a mechanical keyboard. The arrow keys recall earlier
proposals.

**5.9 Alarm.** Deadlock and system failure take over the whole screen. Any key silences them.

![A full-screen orange EMERGENCY banner between rows of red kanji plates](docs/emergency.png)
<sub>**Fig. 6.** Alarm raised by a system failure.</sub>

**5.10 Start-up.** A memory test, a check of each unit and a countdown to activation, in step with the
sound. Any key skips it.

**5.11 Display and sound.** The screen filter, motion and volume can be set, and every sound can be
replaced with a WAV, MP3 or OGG file of up to 5 MB.

**5.12 Operations manual** (操作手引). Press `F1`. The same text is kept in [docs/manual.md](docs/manual.md).

## 6. Commissioning

**Requirements**

- A 64-bit Linux desktop
- A Japanese serif typeface, such as Noto Serif CJK JP
- At least one model interface from [section 9](#9-model-interfaces)

**Step 1.** Obtain and start the system. Download the AppImage from the
[latest release](https://github.com/kenjiknk/magi/releases/latest), then run:

```sh
chmod +x MAGI-x86_64.AppImage
./MAGI-x86_64.AppImage
```

Or start it from source, with Node.js 24 and npm:

```sh
git clone https://github.com/kenjiknk/magi
cd magi
npm install
npm start
```

**Step 2.** Provide a model. For a council that is free and never leaves the computer:

```sh
ollama pull qwen3:4b-instruct
```

If Claude Code or Codex is already installed and signed in, nothing else is needed.

**Step 3.** Press `F5`. The console finds every model that is ready and suggests one that runs on this
computer. Keep it, or assign another to each unit from the list, which can be searched. **Test** shows
whether a model works before it votes.

![Settings: the list of models of MELCHIOR-1 is open, with its search field, effort and test](docs/settings.png)
<sub>**Fig. 7.** Assignment of models.</sub>

**Step 4.** Choose the decision rule and select **Save settings**.

To build a single executable file, run `npm run package`. The AppImage is written to `release/`.

## 7. Operating procedure

1. **State the proposal.** Name one action, give the facts that matter and what each choice costs, and
   end with a question that can be answered with yes or no.

   > Forty people are still below. Holding the gate open for them puts the nine people on the ramp at
   > risk. Would you hold the gate?

2. **Attach context if needed.** Press `F3`, open **Context**, and add reference files or let
   MELCHIOR·1 look for a missing fact.
3. **Submit.** Press `Enter`. If a hosted model is assigned, authorise the transmission.
4. **Observe.** Press `F2` to follow the units as they write. `Esc` cancels the vote.
5. **Read the verdict.** Press `F3`. Read the dissent and the conditions before the result.
6. **Test the decision.** In **Compare**, create a variant, change one fact and submit it again.
7. **Review the record.** Press `F4`. Decisions are filed automatically.

Do not ask "A or B?". The units cannot tell which of the two a yes would mean.

## 8. Command reference

| Key | Action |
|---|---|
| `Enter` / `Shift+Enter` | Submit / new line |
| `↑` / `↓` | Recall earlier proposals |
| `F1` | Operations manual |
| `F2` | Live Console |
| `F3` | Deliberation |
| `F4` or `Ctrl+H` | Decision log |
| `F5` or `Ctrl+,` | Settings |
| `F11` | Fullscreen |
| `Ctrl+1` `Ctrl+2` `Ctrl+3` | Report and model of a unit |
| `Esc` | Close a window or cancel the vote |

## 9. Model interfaces

| Interface | Runs | Requirement | Discovery |
|---|---|---|---|
| **Ollama** | On this computer | A downloaded model | Automatic |
| **Local server** | On this computer | LM Studio, Jan, llama.cpp, vLLM or KoboldCpp, serving on its usual port | Automatic |
| **Claude CLI** | Hosted | Claude Code, signed in | Automatic |
| **Codex CLI** | Hosted | Codex, signed in | Automatic |
| **OpenCode** | Hosted | OpenCode, with its connected accounts or its free models | Automatic |
| **Your server** | Where it is run | Any server that speaks the OpenAI format without a key | At the address given in Settings |
| **OpenRouter** | Hosted | An API key | Once the key is entered |

**Effort.** Models that can think before they answer show the levels they offer. More effort takes longer
and uses more of an account. **Test** puts one short question to a unit and reports whether the model
answers correctly, and in how many seconds.

Each unit may use a different interface and model. Units on this computer answer in turn, and hosted
units answer together. A vote takes three to six requests, and each failed one is repeated once. Hosted
votes may consume credit or count against account limits.

## 10. Security and records

- Units on this computer transmit nothing outside it.
- Hosted units require authorisation at **every** vote. They receive the proposal, its attachments and,
  during review, the reports of the other units.
- Claude CLI, Codex CLI and OpenCode run in an empty folder. Claude CLI and OpenCode get no tools. Codex
  CLI keeps a few of its own that cannot be removed, without access to the shell, the network or the
  services connected to the account. The operator's own instructions are left out. No session is kept. OpenCode saves each one, so MAGI deletes it after the answer.
- The API key is stored only if the system keyring can encrypt it. Otherwise it lasts for the session.
- The log is a local SQLite file in `~/.config/MAGI`. Only the operator's account can read it, but it
  is **not encrypted**.

## 11. Faults

| Symptom | Action |
|---|---|
| The AppImage does not start | Run it in a terminal. If it asks for FUSE, install FUSE or add `--appimage-extract-and-run`. If it reports the sandbox, your system blocks user namespaces: allow them for this file, or start MAGI from source. |
| No models found | Start Ollama or the local server, then select **Search again** |
| 通信途絶 on one unit | Open its report for the cause. The model may be too small for structured answers, or the token limit too low. |
| Units always agree | Assign a larger model, or a different one to each unit |
| Claude CLI, Codex CLI or OpenCode fails | Run it once in a terminal and confirm that it is signed in |
| Kanji drawn in the wrong typeface | Install Noto Serif CJK JP |

## 12. Maintenance

```sh
npm run lint          # style
npm test              # units and interface
npm run test:desktop  # the assembled console
node scripts/divergence.mjs qwen3:4b-instruct        # do the three still differ?
node scripts/divergence.mjs haiku claude             # the same, through another interface
```

`./scripts/check.sh` runs lint, types, tests and the build. It also works without Node.js if Electron 44
is installed system-wide.

| Path | Contents |
|---|---|
| `desktop/council.mjs` | The three personalities, the rounds and the decision rules |
| `desktop/claude.mjs`, `codex.mjs`, `opencode.mjs`, `local.mjs` | Model interfaces |
| `desktop/main.mjs`, `log.mjs`, `metrics.mjs` | Desktop process, decision log, host readings |
| `src/Panel.tsx`, `LiveConsole.tsx`, `Boot.tsx` | Main display, Live Console, start-up |
| `src/Verdict.tsx`, `Deliberation.tsx`, `Log.tsx` | Verdict, context and comparison, log |
| `src/components/evangelion` | EVA UI, copied from its registry |
| `scripts/mix-sounds.cjs` | Rebuilds the sound effects from their recordings |

## 13. Credits and licence

- Interface components: [EVA UI](https://www.ff.bio/ui/evangelion), MIT
- Typefaces, SIL Open Font License: [VT323](src/fonts/VT323-OFL.txt),
  [Barlow Condensed](src/fonts/BarlowCondensed-OFL.txt),
  [Share Tech Mono](src/fonts/ShareTechMono-OFL.txt) and [League Gothic](src/fonts/LeagueGothic-OFL.txt)
- Keyboard: [Bucklespring](https://github.com/zevv/bucklespring) recordings of an IBM Model M, under
  [their own GPL](public/bucklespring/NOTICE.txt)
- Sound effects: public-domain recordings of period machines, [listed here](src/sounds/NOTICE.txt).
  None of it is audio from the series.

**[OOC]** _Neon Genesis Evangelion_ and NERV belong to their owners. This project has no affiliation
with khara or Gainax. The pictures use sample votes and sample system readings.

[GPL-3.0-or-later](LICENSE). Bundled fonts, recordings and components keep the licences above.

<div align="center"><sub>God's in his heaven. All's right with the world.</sub></div>
