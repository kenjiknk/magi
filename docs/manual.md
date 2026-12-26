# MAGI operations manual

## Quick start

1. Press `F5`. The console finds the models that are ready on this computer and suggests a free one.
2. Keep it, or choose another for each unit. Then save.
3. Type a proposal that can be answered with yes or no. End it with the question.
4. Press `Enter`. The three units vote, and the result appears at the upper right.
5. Press `F3` to read who decided, who disagreed and why.

> Forty people are still below. Holding the gate open for them puts the nine people on the ramp at risk. Would you hold the gate?

A good proposal names one action, says what each choice costs, and leaves nothing decisive out. If you ask "A or B?", the units cannot tell which one a yes would mean.

## The three units

Dr. Naoko Akagi copied her own personality into the MAGI and divided it in three. She left the conflict between the parts in place on purpose.

| Unit | Part of Naoko | Puts first |
|---|---|---|
| **MELCHIOR·1** | The scientist | The result: odds, evidence and the larger gain |
| **BALTHASAR·2** | The mother | Those in her care, before any goal or number |
| **CASPER·3** | The woman | Her own heart: love, desire and pride |

Click a unit on the panel, or press `Ctrl+1`, `Ctrl+2` or `Ctrl+3`, to read its full report or change its model.

## Votes and results

| Vote | Meaning |
|---|---|
| 可決 **Approve** | Yes |
| 条件付 **Conditional** | Yes, if the condition it names is met. It counts as a yes. |
| 否決 **Reject** | No |
| 保留 **Pending** | A fact that nobody stated would decide it |
| 通信途絶 **Offline** | The unit failed twice. It counts for neither side. |

If all units that answered are on the same side, the vote ends there. If not, each one reads the other reports, answers the strongest objection and votes again. That second vote is final.

| Result | When |
|---|---|
| 可決 **Approved** / 否決 **Rejected** | Two of three votes, or all three under the unanimous rule |
| 保留 **Pending** | No side has enough votes, and at least one unit is pending |
| 膠着 **Deadlock** | No side has enough votes |

Choose the rule in Settings. Majority is the default. Use unanimous for what cannot be undone.

## Reading the panel

| Line | Meaning |
|---|---|
| `CODE` | Number of the decision in the log |
| `FILE` | Always `MAGI_SYS` |
| `EXTENTION` | Longest answer allowed, in tokens. The spelling is the one on the original screen. |
| `EX_MODE` | `ON` when a unit uses a hosted model |
| `PRIORITY` | `AAB` for majority, `AAA` for unanimous |

The colour of a unit is its state: blue at rest, blinking green while it answers, then green for yes, yellow for conditional, red for no, white for pending and dark for offline. An arrow between two units is the latest reply. Click it to read the exchange.

## Screens

- **Live Console** `F2`. Shows each unit as it writes, beside the load of the computer. Green is normal, amber starts at 70% and red at 90%.
- **Deliberation** `F3`. **Verdict** quotes the winning side, the dissent and what would change the result. **Context** attaches up to three text files of 4,000 characters each, and can ask MELCHIOR which fact is missing. **Exchanges** shows each reply beside the objection it answers. **Compare** repeats an earlier vote with one thing changed.
- **Log** `F4`. Every decision, with the three votes. **Patterns** shows how each unit tends to vote and how often two of them agree.
- **Settings** `F5`. Models, decision rule, screen filter, motion, volume and sounds. You can replace any sound with your own WAV, MP3 or OGG file of up to 5 MB.
- **Alarm**. Deadlock and system failure take over the whole screen. Any key silences them.
- **Start-up**. A memory test, a check of each unit and a countdown. Any key skips it.

## Models

| Provider | Runs | What it needs |
|---|---|---|
| Ollama | On this computer | A downloaded model. Found automatically. |
| Local server | On this computer | LM Studio, Jan, llama.cpp, vLLM or KoboldCpp, with its server running on its usual port |
| Claude CLI | Hosted | Claude Code, installed and signed in |
| Codex CLI | Hosted | Codex, installed and signed in |
| OpenCode | Hosted | OpenCode, installed. It uses the accounts connected in it, or its free models, which have a usage limit. |
| Your server | Where you run it | Any server that speaks the OpenAI format without a key. Enter its address in Settings. |
| OpenRouter | Hosted | An API key |

One list holds every model that was found, grouped by where it runs. Type to search it, for example `qwen` or `claude haiku`. A name that is not in the list can be used too: type it in full and choose its provider. OpenRouter models appear once its key is entered.

**Effort** is how long a model thinks before it votes. It appears for models that offer it, with the levels each one has. More effort takes longer and uses more of an account. `automatic` leaves the choice to the model.

**Test** asks the unit one short question and shows how long the answer took. Use it before a vote to see whether a model works.

Each unit can use a different provider. Local units answer one after another, and hosted ones answer together. A vote makes three to six requests, and repeats each failed one once.

Larger models keep the characters apart much better than small ones, which may also answer in English whatever the language of the proposal. Check **Log → Patterns**: units that nearly always agree add little to a vote.

## Keys

| Key | Action |
|---|---|
| `Enter` / `Shift+Enter` | Submit / new line |
| `↑` / `↓` | Earlier proposals, while the prompt is empty or shows one of them |
| `F1` | This manual |
| `F2` | Live Console |
| `F3` | Deliberation |
| `F4` or `Ctrl+H` | Log |
| `F5` or `Ctrl+,` | Settings |
| `F11` | Fullscreen |
| `Ctrl+1` `Ctrl+2` `Ctrl+3` | Report and model of a unit |
| `Esc` | Close a window, or cancel the vote |

## Privacy

- Units on Ollama or a local server send nothing out of this computer.
- Hosted units ask for permission at every vote. They receive the proposal, its attachments and, in the second round, the reports of the other units.
- The command-line tools run without access to your files, tools or saved sessions.
- The API key is stored only if your keyring can encrypt it. Otherwise it lasts until you close MAGI.
- The log is a file in `~/.config/MAGI`. Only your user can read it, but it is **not encrypted**.

## Troubleshooting

| Problem | What to do |
|---|---|
| The AppImage does not start | Run it in a terminal. If it asks for FUSE, install FUSE or add `--appimage-extract-and-run`. If it reports the sandbox, your system blocks user namespaces: allow them for this file, or start MAGI from source. |
| No models found | Start Ollama or your local server, then press **Search again** in Settings |
| A unit goes offline | Open its report to see the cause. Often the model is too small for structured answers, or its token limit is too low. |
| The units always agree | Use a larger model, or a different model for each unit |
| Votes are slow | On a laptop, plug it in and leave the power saving mode. Lower the effort, or use smaller local models or hosted ones |
| Claude, Codex or OpenCode fails | Run it once in a terminal and check that you are signed in |
| OpenCode reports a usage limit | Its free models are used up for now. Wait, connect an account in OpenCode, or choose another model. |
| Kanji look wrong | Install Noto Serif CJK JP |

The MAGI perform characters. Their agreement is not proof, so check real decisions elsewhere.
