# Annex A. Technical reference

`DOCUMENT NERV-TD1-MAGI-01-A` · [Main document](../README.md) · [Operator manual](manual.md) · [Service record](service-record.md)

## Deliberation

```
 PROPOSAL ─┬─ MELCHIOR·1 ──┐
           ├─ BALTHASAR·2 ─┼─ same side? ── yes ──────────────→ DECISION
           └─ CASPER·3 ────┘       │
                                   no
                                   ↓
              each unit reads the others, answers the strongest
              objection and votes again ──────────────────────→ DECISION
```

**Votes**

| Vote | Meaning | Counts as |
|---|---|---|
| 可決 Approve | Yes | In favour |
| 条件付 Conditional | Yes, if the condition it names is met | In favour |
| 否決 Reject | No | Against |
| 保留 Pending | A fact that nobody stated would decide it | Neither |
| 通信途絶 Offline | No valid answer in two attempts | Neither |

**Decisions**

| Decision | Majority rule | Unanimous rule |
|---|---|---|
| 可決 Approved / 否決 Rejected | Two votes on one side | Three votes on one side |
| 保留 Pending | Neither side has enough, and a unit is pending | Same |
| 膠着 Deadlock | Neither side has enough | Same |

The second vote is final. If a unit fails during review only, its first vote stands.

**Verified divergence.** On 26 December 2026 the units were given eight fixed dilemmas through Claude
Haiku. They divided on five. Small models separate the characters less clearly, so the measurement
should be repeated after any change of model.

## Model interfaces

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

## Security and records

- Units on this computer transmit nothing outside it.
- Hosted units require authorisation at **every** vote. They receive the proposal, its attachments and,
  during review, the reports of the other units.
- Claude CLI, Codex CLI and OpenCode run in an empty folder. Claude CLI and OpenCode get no tools. Codex
  CLI keeps a few of its own that cannot be removed, without access to the shell, the network or the
  services connected to the account. The operator's own instructions are left out. No
  session is kept. OpenCode saves each one, so MAGI deletes it after the answer.
- The API key is stored only if the system keyring can encrypt it. Otherwise it lasts for the session.
- The log is a local SQLite file in `~/.config/MAGI`. Only the operator's account can read it, but it
  is **not encrypted**.

## Start-up

A memory test, a check of each unit and a countdown to activation, in step with the sound.

![The start-up screen: the units report ready and a countdown runs](boot.png)

## Start from source

With Node.js 24 and npm:

```sh
git clone https://github.com/kenjiknk/magi
cd magi
npm install
npm start
```

To build a single executable file, run `npm run package`. The AppImage is written to `release/`.

## Maintenance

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
