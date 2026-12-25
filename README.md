<p align="center"><img src=".claude-plugin/icon.png" alt="planpeek" width="128"></p>

# planpeek

**English** | [Türkçe](README.tr.md)

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Version](https://img.shields.io/badge/version-0.2.0-informational)

A Claude Code mod that keeps the plan beside the chat. When Claude asks “Should I do A13?”, the panel opens the plan with A13 framed in place: what it is, its status, what has to finish first and what is waiting on it. Open it yourself any time with `/plan-peek`.

## Requirements

- Claude Code **2.1.353 or later**. Check with `claude --version`.
- The panel is drawn in the Claude desktop app (Code tab), in VS Code and in the terminal. A terminal draws no pictures, so it lists the plan instead of drawing the graph.

## Install

In a Claude Code session, type these two lines:

```
/plugin marketplace add melihguvendev/planpeek
```

```
/plugin install planpeek@planpeek
```

Then load it into the session you have open:

```
/reload-plugins
```

That is all. Type `/plan-peek` to see it work.

<details>
<summary>From a terminal instead</summary>

```bash
claude plugin marketplace add melihguvendev/planpeek
claude plugin install planpeek@planpeek
```

</details>

## Use

You do not have to do anything: the panel opens by itself when Claude asks about a step, and a short card for that step appears above the question and under the reply. Asked about a whole phase (“Shall I start Phase 1?”), the card says which phase it is, how far it is and whether it is ready to start; the panel lists everything it covers.

To open it yourself:

| You want | Type | Or press |
| --- | --- | --- |
| The whole plan | `/plan-peek` | the **List** tab |
| One step, in whichever plan holds it | `/plan-peek A13` | the step in the list |
| The plan as a graph | `/plan-peek graph` | the **Graph** tab |
| The plan file as written | `/plan-peek raw` | the **Raw** tab |
| Every plan that was found | `/plan-peek plans` | the **Plans** tab |
| The second plan of that list | `/plan-peek plans 2` | the plan in the list |

New to plan files? The [step-by-step guide](docs/guide.md) explains every tab and drawing.

## What you see

The panel has six tabs. While the project has a plan, a row above the message box shows how far it is and carries an **Open plan** button, so the panel is a press away.

- **Plans**: every plan file found, in two groups. *This project* holds the project's own plans. *Elsewhere* holds plans in other project folders one level down and in Claude Code's own plan folder (`~/.claude/plans`); these are never opened unless you press one. Each line shows the plan's title, its path and how far it is.
- **Plain**: the plan at a glance. One sentence on what it builds, then the phases, each with a few words on what it is for. Press a phase to unfold its steps, each said in a line of a few words; the phase the plan has reached comes unfolded. Press a step to open a few sentences on it: what it does and why the plan needs it, with any step or decision it leans on said by name, its number in brackets. A small model writes the lines the first time you open the tab; they are kept, and only a step whose title changes is written again. The tab says **✓ Summarized** when every line is written, and offers **Summarize** when some are not.
- **Decisions**: when the plan has a table of decisions, the List and Plain tabs end with them: what each is about, what the plan advises, and the steps it bears on.
- **List**: the plan as a tree of phases and steps. Marks: ✓ done, ◐ in progress, ○ not started. Press a step and it opens in a frame where it stands: its status, what it waits on, what waits on it and its full text. Press a phase and the frame shows which phase it is, how far it is, whether it is ready to start, the steps it covers, what it waits on outside itself and what finishing it opens. **Explain simply** rewrites the step in plain words. Under it are three ready questions (**Why is it needed?**, **What does it wait on, and why?**, **What changes once it is done?**) and a field for a short question of your own; the answers stay in the panel and are not added to the conversation.
- **Graph**: the plan drawn, for what a list does not show at a glance. **Focus** shows one step and what stands around it: what it waits on, the decision it hangs on, and what cannot start until it is done; press a card to move there, the blue card to open its full text. **Metro** shows the whole plan, a line to a phase and a stop to a step; press a stop and a route shows what it opens. **Road** lists the phases and steps top to bottom and marks what can be started now. **Other** holds two more drawings: **Wall** and **Timeline**. **−** and **+** resize the drawing.
- **Raw**: the plan file exactly as it is written.
- **Guide**: the [step-by-step guide](docs/guide.md), inside the panel. `/plan-peek help` opens it too.

The plan is also written into the chat itself (`/plan-peek` prints it, `/plan-peek graph` draws it), so it works on a phone or another computer following the session, where the side panel may not be drawn.

## How a plan is found and read

- **Where**: `docs/plans`, `plans`, `.claude/plans` and Markdown files named like a plan (`plan`, `roadmap`, `phase`…) in the project. A plan Claude writes during the session is picked up too. The newest of these with numbered steps opens first.
- **Steps** need a number of some kind: `PHASE 0`, `Step 3`, `A13`, `T-12`, as a heading, a list line or a table row.
- **Status**: `- [x]`, `- [ ]`, `- [~]`, ✅, 🚧, or a `Status: done` line.
- **Links**: a line such as `Depends on: A12`, `Requires: A11`, `Blocked by: A9`.
- **A plan with no numbered steps** is read by its headings: each section is a phase, and its smaller headings (or else its list lines) are the steps, numbered `1`, `1.1`, `1.2`… Every tab works on it. A file with no sections at all still opens: the whole text is shown.

## Settings

Open `/plugin`, pick planpeek and choose **Configure**.

| Setting | Values | What it does |
| --- | --- | --- |
| **Language** | `en` (default), `tr` | The language of the panel. |
| **Plan format** | `free` (default), `structured` | `free` reads plans however Claude writes them. `structured` also asks Claude to write plans one way (numbered phases, a checkbox line with an ID per step, a `Depends on:` line), which makes status and links reliable. You add no rules to your project. |
| **Plan row above the prompt** | `on` (default), `off` | `on` shows a one-line row above the message box with the plan's progress and an **Open plan** button. `off` hides it. |

## Update and uninstall

A marketplace that is not Anthropic's own does not update by itself.

```bash
claude plugin marketplace update planpeek
claude plugin update planpeek@planpeek
```

```bash
claude plugin uninstall planpeek@planpeek
claude plugin marketplace remove planpeek
```

Run `/reload-plugins` afterwards in a session that is open.

## Troubleshooting

- **`/plan-peek` is not offered.** Run `/reload-plugins`, and check `claude --version` is 2.1.353 or later.
- **“No plan file was found.”** The project has no plan in the places listed above. Open the **Plans** tab to see what was found elsewhere, or have Claude write the plan to `docs/plans/`.
- **“This plan has no numbered steps.”** The steps have no IDs. Set **Plan format** to `structured`, or number the steps.
- **The mouse wheel stops scrolling the panel after a press** (Claude desktop app, seen in 2.1.353). Drag the scrollbar, or press Escape and the wheel works again. This comes from the app, not from planpeek.
- **The graph is not drawn.** A terminal cannot draw it; use the desktop app or VS Code.

## Privacy

- planpeek **reads** Markdown plan files in your project and in `~/.claude/plans`. It writes no files and runs no programs.
- It makes **no network calls of its own**. Two things leave your computer, both through your own Claude Code session to a small Claude model, like any other message. When you open the **Plain** tab, the titles of the plan's steps and decisions and the first lines of each step's text are sent, once, to be said short. And when you press **Explain simply**, press one of the ready questions or send a question of your own about a step, the text of that step, the titles of the steps and the decision it is tied to, and your question are sent to a small Claude model through your own Claude Code session, like any other message. Nothing is sent unless you press or ask.
- A mod runs with your session's access. Before installing, you can see everything this one hooks and calls with `claude plugin validate`.

## Development

There is no build step: Claude Code loads the TypeScript as it is.

```bash
git clone https://github.com/melihguvendev/planpeek
cd planpeek
```

Run Claude Code with the mod loaded from the folder. It reloads by itself when you change a file:

```bash
claude --plugin-dir .
```

Check the manifest and what the module hooks, then run the tests:

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

Type-check, once Claude Code has loaded the mod at least once (it writes the types into `.claude-plugin/types/`):

```bash
npx -p typescript tsc -p .
```

Where things are:

| File | What it holds |
| --- | --- |
| `.claude-plugin/plugin.json` | The manifest: name, version, the two settings. |
| `hooks/plan.ts` | Reading a plan (steps, status, links) and drawing the road map. No engine calls: plain functions. |
| `hooks/register.tsx` | Everything that touches Claude Code: finding plan files, the `/plan-peek` command, the panel, the cards. All panel text is in `WORDS`, in English and Turkish. |
| `types/index.d.ts` | The shape of the values the mod keeps. |
| `tests/plan.test.tsx` | The tests. |

## Contributing

Issues and pull requests are welcome.

- Open an issue first for anything larger than a fix, so the idea can be talked over before code is written.
- One change per pull request, with a test that fails without it.
- `claude plugin test .` and `claude plugin validate .` pass.
- New panel text goes into `WORDS` in both languages.
- A change the user can see is described in both `README.md` and `README.tr.md`.

## Author

Created and maintained by [Melih Güven](https://github.com/melihguvendev). First published in December 2026.

## License

[MIT](LICENSE) © 2026 Melih Güven. Copies and forks must keep this notice.
