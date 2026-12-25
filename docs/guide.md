# How to use planpeek

**English** | [Türkçe](guide.tr.md)

A plan is a text file in which Claude lists the work ahead. It is split into **phases** (large parts, such as `PHASE 1`) and **steps** (single jobs). Each step has a short number, such as `A1` or `B4`. planpeek shows that file in a panel beside the chat, so you can see what “Shall I do B4?” means before you answer.

`B4` in this guide is only an example. Use the numbers in your own plan.

## Quick start

1. Type `/plan-peek` in the chat. The panel opens with your plan.
2. In the **List** tab, press a step. It opens in a frame with its status and full text.
3. If the text is hard to follow, press **Explain simply** in that frame.
4. To see what comes before and after the step, press the **Graph** tab.
5. When Claude asks about a step, the panel opens at that step by itself. Read it, then answer in the chat.

## Opening the panel yourself

| To see | Type |
| --- | --- |
| The whole plan | `/plan-peek` |
| One step | `/plan-peek B4` |
| One phase | `/plan-peek PHASE 1` |
| The drawing | `/plan-peek graph` |
| The file as written | `/plan-peek raw` |
| Every plan that was found | `/plan-peek plans` |
| The second plan in that list | `/plan-peek plans 2` |
| This guide, inside the panel | `/plan-peek help` (or the **Guide** tab) |

Write a phase the way your plan does: if the plan says `FAZ 1`, type `/plan-peek FAZ 1`.

## Plans tab

To switch to another plan: open **Plans** and press its title.

- **This project** holds the plans of the project you are in.
- **Elsewhere** holds plans from other project folders and from Claude's own plan folder.
- Each line shows how many steps are done. The plan you are viewing says **open now**.

## Plain tab

Use it to see the whole plan at a glance. At the top, one sentence says what the plan builds. Under it stand the phases, each with a few words on what it is for.

- **To see a phase's steps:** press the phase. Each step is a line of a few words. The phase the plan has reached comes unfolded; press a phase again to fold it.
- The lines are written by a small model the first time you open the tab. This takes a few seconds; they are then kept.
- Ticking a step off, or adding a note to it, writes nothing again. Only a step whose title changes gets a new line.
- Under the tabs the tab says where it stands: **✓ Summarized** when every line is written, or a **Summarize** button when some steps have none yet.
- **To read more on a step:** press its line. A few sentences open under it: what the step does and why the plan needs it. A step or decision it leans on is said by name, with its number in brackets, as in “the order of operations decision (K1)”. Press the line again to close it.
- **To read the step's own text:** press **Open in the list**. The step opens in the **List** tab, with its links and questions.
- The lines and the sentences are a small model's short reading, not the plan itself. They leave out how a step is checked. Where it matters, read the step's own text.

## List tab

To read a step: press its line. It opens in a frame, in its place in the plan.

- The mark in front of a step is its status: ✓ **Done**, ◐ **In progress**, ○ **Not started**.
- An arrow at the end of a line, such as `← A3`, means the step waits on A3.
- **Finish these first** lists what the step waits on. **Waiting on this** lists the steps that wait on it. Press any of them to go there.
- **Heads up** warns you that something the step needs is not done yet.

To see a whole phase: press the phase line. The frame shows the steps it covers and whether it is ready to start.

To close the frame: press **Close**.

### Decisions

If the plan has a table of decisions (rows such as K1, K2), a **Decisions** heading stands at the bottom of the **List** and **Plain** tabs. It comes folded; press it to open. For each decision it gives what it is about, what the plan advises, and the steps it bears on. Press the number of a step to go there. When an explanation says something like “the order of operations decision (K1)”, this is where to find it.

## Graph tab

The Graph tab draws the plan. Choose a drawing at the top: **Focus**, **Metro**, **Road** or **Other**. The **−** and **+** buttons change its size.

| Colour | Meaning |
| --- | --- |
| Green | Done |
| Amber | In progress |
| Grey | Not started |
| Blue | The step you are looking at |
| Purple | Steps that depend on it |
| Pink | A decision |

### Focus: one step and what surrounds it

Use Focus to answer “can this step start, and what is held up until it is done?” Read it from top to bottom.

- **The blue card in the middle** is the step you are looking at. It is labelled **NOW ASKED** if you or Claude picked it. If no step is picked, planpeek shows the one the plan has reached, labelled **NEXT UP**.
- **Cards above it** are what it waits on, under “What must finish first?”. Here a green edge means finished and an amber edge means not finished yet.
- **A pink card** is a decision the step hangs on. You only read this card; pressing it does nothing.
- **Cards below it** are the steps that cannot start until this one is done. Smaller cards further down are the ones that follow in turn.

Where to press:

- **To move to another step:** press a card above or below, marked **go here ›**. That step becomes the blue card and the drawing changes around it.
- **To jump to a step far off:** press a phase in the strip at the top; the numbers of its steps open, and you press the one you want. Press the phase again to close them.
- **To return:** press the back button above the drawing, for example **‹ Back to B4**.
- **To read the full text:** press the blue card, marked **open full text ›**. The step opens in the **List** tab.

### Metro: the whole plan at once

Use Metro to answer “where does this step sit in the whole plan?” Each phase is a line, and each step is a stop on it.

- **To see what a stop opens:** press it. The stops that depend on it get a purple ring, and a purple route leads to those in later phases.
- **A solid ring** means the stop waits on it directly.
- **A dashed ring** means the stop comes after those, so it is held up indirectly.
- **To clear the marks:** press the same stop again.

A card with the drawing says the same in words: what the stop waits on and which stops cannot be reached without it.

### Road: the plan top to bottom

The phases and their steps run from top to bottom, with **NEXT** on what can start now. Press a step: **FIRST** marks what it waits on, **THEN** what waits on it; press it again to clear.

### Other: two more drawings

Press **Other** to show these. In each one, press a step to mark what is linked to it, and press it again to clear.

- **Wall:** each step is a brick, and the first phase is at the bottom.
  Use it to see what cannot be built if one brick is missing.
- **Timeline:** steps run from left to right by the earliest turn each can take, not by date.
  Use it to see which steps can go on side by side: they share a column.

## Raw tab

To see the plan file exactly as it was written: open **Raw**. Nothing is shortened or rearranged here.

## Asking about a step

Open the step in the **List** tab. At the bottom of its frame you can:

- **Use a ready question:** press **Why is it needed?**, **What does it wait on, and why?** or **What changes once it is done?**
- **Ask your own:** type a short question in the text field and press Enter.
- **Get a plain version:** press **Explain simply**.

What happens to your question:

- A small, separate Claude model answers it. It sees only that step and what is linked to it, not your conversation or your code.
- The answer stays in the panel and is not added to the main conversation. Claude does not know you asked.
- To change the plan or approve a step, write to Claude in the chat instead.

## If something goes wrong

- **The mouse wheel stops scrolling the panel after you press something.** Drag the scrollbar, or press Esc.
- **“No plan file was found in this project.”** Ask Claude to write a plan, or look in the **Plans** tab.
- **“No plan here has a step …”** Check the number in the **List** tab. It may have been written differently.
- **The wrong plan is open.** Open **Plans** and press the right one.
- **The graph is not drawn.** A terminal cannot draw it and shows the list instead. Use the desktop app or VS Code.
- **An answer could not be fetched.** Press the button or ask the question again.
- **The panel is in the wrong language.** Type `/plugin`, choose planpeek, then **Configure**, and set **Language** to `en` or `tr`.
