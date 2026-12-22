# planpeek

Keeps the plan beside the chat, so you never have to go looking for it.

When Claude asks “Should I do A13?”, the panel opens the plan with A13 framed in place: what it is, its status, what has to finish first and what is waiting on it. Switch to the graph and the plan becomes a road map, read top to bottom: a band for each phase, its steps beneath in the order they are done. It is redrawn whenever the plan changes.

Works in the Claude desktop app, the Claude Code terminal and VS Code. *(Türkçe açıklama aşağıda.)*

## Install

```
/plugin install planpeek --marketplace OWNER/planpeek
```

Nothing else to set up.

## Use

You do not have to do anything: the panel opens by itself when Claude asks about a step, and a short card for that step appears above the question.

| You want | Do this |
| --- | --- |
| The whole plan | `/plan-peek`, or the **List** button |
| One step | `/plan-peek A13`, or press it in the list |
| The plan as a graph | `/plan-peek graph`, or the **Graph** button |
| Every plan in the project | `/plan-peek plans`, or the **Plans** button; press one to open it |
| The plan file as written | `/plan-peek raw`, or the **Raw** button |
| A step in plain words | **Explain simply** inside its frame |

Marks: ✓ done, ◐ in progress, ○ not started.

### The graph

The graph is for what a list does not show at a glance.

- Each phase is a band with its count (`2/5`), colored by how far it is.
- Each step is a card on one line under its phase. A step says what it waits on only when that is not simply the step above it.
- **NEXT** marks the steps that can be started now.
- Press a step and the drawing answers two questions: the steps it waits on are marked **FIRST**, the steps that wait on it **THEN**, and everything else fades. Press it again to clear.
- **−** and **+** make the drawing smaller and larger.

### Away from the computer

The plan is also written into the chat itself: `/plan-peek` prints it, `/plan-peek graph` draws it, and when Claude asks about a step, that step's card appears under the reply. So it works on a phone or another computer following the session, where the side panel may not be drawn.

## Settings

Open `/config` and look for planpeek.

- **Language**: `en` or `tr`.
- **Plan format**:
  - `free` (default): plans are read however Claude writes them. Steps need a number of some kind: `PHASE 0`, `Step 3`, `A13`, `T-12`, as a heading, a list line or a table row.
  - `structured`: planpeek also asks Claude to write plans one way (numbered phases, a checkbox line with an ID per step, a `Depends on:` line), which makes status and links reliable. You add no rules to your project.

## How a plan is read

- **Where**: `docs/plans`, `plans`, `.claude/plans` and Markdown files named like a plan (`plan`, `roadmap`, `phase`…) in the project. A plan Claude writes during the session is picked up too. The newest of these with numbered steps opens first.
- **Plans tab**: lists every plan found, in two groups. *This project* holds the project's own. *Elsewhere* holds plans in other project folders one level down and in Claude Code's own plan folder (`~/.claude/plans`); these are never opened unless you press one.
- **Status**: `- [x]`, `- [ ]`, `- [~]`, ✅, 🚧, or a `Status: done` line.
- **Links**: a line such as `Depends on: A12`, `Requires: A11`, `Blocked by: A9`.
- A plan with no numbered steps still opens: the whole file is shown.

## Limits

- A terminal cannot draw pictures, so it lists the plan instead of drawing the graph.
- Past 60 steps, the graph opens only the phase of the selected step.
- **Explain simply** makes one small model call each time it is pressed.
- The graph's pressable steps need Claude Code 2.1.353 or later.
- In the Claude desktop app, after you press anything in the panel the mouse wheel stops scrolling it (seen in 2.1.353). Drag the scrollbar, or press Escape and the wheel works again. This comes from the app, not from planpeek.

## Türkçe

planpeek, planı sohbetin yanında tutar. Claude “A13 maddesini uygulayayım mı?” diye sorduğunda panel planı açar ve A13'ü yerinde çerçeveyle gösterir: ne olduğu, durumu, önce bitmesi gerekenler ve onu bekleyenler.

- **Kurulum:** yukarıdaki tek komut.
- **Dil:** `/config` içinde planpeek > Language > `tr`.
- **Görünümler:** panelin üstündeki düğmelerle **Liste**, **Grafik** ve **Ham metin** (plan dosyasının yazıldığı hâli) arasında geçilir.
- **Planlar:** **Planlar** sekmesi bulunan plan dosyalarını başlığı, yolu ve ilerlemesiyle iki grupta listeler. **Bu proje**: projenin kendi planları. **Genel**: bir alt klasördeki başka projelerin planları ve Claude Code'un kendi plan klasörü (`~/.claude/plans`). Genel planlar siz basmadıkça açılmaz. Sohbette `/plan-peek planlar` listeler, `/plan-peek planlar 2` ikincisini açar.
- **Komutlar:** `/plan-peek` (planın tamamı), `/plan-peek A13` (tek madde), `/plan-peek grafik` (çizim), `/plan-peek ham` (dosyanın yazıldığı hâli).
- **Grafik:** yukarıdan aşağı okunan bir yol haritasıdır. Her faz bir bant, maddeler altında yapılış sırasıyla dizili kartlardır. **SIRADA** şimdi başlanabilecek maddeyi gösterir. Bir maddeye basınca onun beklediği maddeler **ÖNCE**, onu bekleyenler **SONRA** diye işaretlenir, gerisi soluklaşır; tekrar basınca kalkar. **−** ve **+** çizimi küçültür ve büyütür. Plan değiştikçe çizim de yenilenir.
- **Başka cihazdan bakarken:** plan sohbetin içine de yazılır; Claude bir maddeyi sorduğunda maddenin kartı cevabın altında görünür.
- **Plan biçimi:** `free` seçiliyken Claude'un yazdığı plan olduğu gibi okunur; `FAZ 0`, `Adım 3`, `A13` gibi numaralar ve `Bağımlı: A12`, `Durum: tamamlandı` gibi satırlar tanınır. `structured` seçiliyken planpeek Claude'dan planı sabit bir biçimde yazmasını ister.
- **Bilinen sorun:** Claude masaüstü uygulamasında panelde bir şeye bastıktan sonra fare tekerleği paneli kaydırmaz. Kaydırma çubuğunu sürükleyin ya da Esc'e basın. Sorun uygulamadan kaynaklanır.

## License

MIT
