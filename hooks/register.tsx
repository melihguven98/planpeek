import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement } from 'claude-code'

import type { Decision, Item, PlanData, Status } from '../types'
import { planFocus, planMetro, planSteps, planWall } from './focus'
import { askedIn, idsIn, keyOf, parseDecisions, parsePlan, phaseFacts, planRoad, ROAD_WIDTH, stepsFirst } from './plan'

const PANE = 'plan'

const EMPTY: PlanData = { path: null, mtimeMs: 0, files: [], shared: [], extra: [], items: [], decisions: [] }
const plan = atom({ plugin: 'planpeek', key: 'plan' } as const, EMPTY, { shape: 'plan-3' })
const selected = atom({ plugin: 'planpeek', key: 'selected' } as const, null)
const view = atom({ plugin: 'planpeek', key: 'view' } as const, 'list')
const pinned = atom({ plugin: 'planpeek', key: 'pinned' } as const, null)
const notes = atom({ plugin: 'planpeek', key: 'notes' } as const, {})
const busy = atom({ plugin: 'planpeek', key: 'busy' } as const, null)
/** What was asked about each step and what was answered, by the step's key. */
const answers = atom({ plugin: 'planpeek', key: 'answers' } as const, {})
/** How wide the drawing is, in pixels. */
const zoom = atom({ plugin: 'planpeek', key: 'zoom' } as const, 300)
/** Which drawing the graph tab shows: one step and what stands around it, or the whole road. */
const graph = atom({ plugin: 'planpeek', key: 'graph' } as const, 'focus')
/** The steps the focus drawing was moved away from, the last one last. */
const trail = atom({ plugin: 'planpeek', key: 'trail' } as const, [])
/** The phase whose steps the focus drawing lists to pick from. */
const opened = atom({ plugin: 'planpeek', key: 'opened' } as const, null)
/** The plan and its steps said short, by a mark of the text each was written from. */
const plain = atom({ plugin: 'planpeek', key: 'plain' } as const, {})
/** The phases unfolded in the plain tab; until one is pressed, the phase the plan has reached. */
const folds = atom({ plugin: 'planpeek', key: 'folds' } as const, null)
/** Counts up while the short lines are being written, to turn the mark on their button. */
const beat = atom({ plugin: 'planpeek', key: 'beat' } as const, 0)
const TURNING = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
/** Whether the decisions under the list and the plain tab are folded away: they are, until their heading is pressed. */
const shut = atom({ plugin: 'planpeek', key: 'shut' } as const, true)
/** What `busy` holds while the short lines are being written, and the key of a failed writing. */
const PLAIN = '*plain'
const PLAIN_FAILED = '*failed'
/** Whether the drawings kept behind the first three are offered. */
const more = atom({ plugin: 'planpeek', key: 'more' } as const, false)
const wider = (now: number): number => Math.min(560, now + 60)
const narrower = (now: number): number => Math.max(180, now - 60)

// Where plans usually live, relative to the project.
const PLAN_DIRS = ['docs/plans', 'docs/plan', 'docs/planlar', 'plans', 'plan', 'planlar', '.claude/plans']
// Folders that hold other things too: only files named like a plan count.
const MIXED_DIRS = ['.', 'docs']
const PLAN_NAME = /plan|roadmap|yol.?harita|todo|task|görev|gorev|faz|phase/iu

const MARK: Record<Status, string> = { done: '✓', doing: '◐', todo: '○' }
const COLOR: Record<Status, 'success' | 'warning' | 'inactive'> = {
  done: 'success',
  doing: 'warning',
  todo: 'inactive',
}

const WORDS = {
  en: {
    title: 'Plan',
    command: 'Open the plan, show one step (/plan-peek A13) or draw it (/plan-peek graph)',
    hint: '[step | graph]',
    status: { done: 'Done', doing: 'In progress', todo: 'Not started' },
    noPlan: 'No plan file was found in this project.',
    noPlanHelp:
      'Ask Claude to write a plan. Once its steps are numbered, like “PHASE 1” or “A13”, they show up here by themselves.',
    noItems: 'This plan has no numbered steps (like “PHASE 1” or “A13”), so the whole file is shown.',
    unreadable: 'The file could not be read.',
    rescan: 'Scan again',
    file: 'Plan file',
    progress: (done: number, all: number) => `${done} of ${all} steps done`,
    list: 'List',
    close: 'Close',
    raw: 'Raw',
    bandOpen: 'Open plan',
    bandSaid: (done: number, all: number, next: string | undefined) =>
      `Plan · ${done}/${all} done${next ? ` · next ${next}` : ''}`,
    guide: 'Guide',
    guideFile: 'docs/guide.md',
    guideMissing: 'The guide could not be read. It is also in the README of the project.',
    guideOpened: 'The guide is open in the panel, under the **Guide** tab.',
    plans: 'Plans',
    found: (count: number) => `${count} plan file${count === 1 ? '' : 's'} found. Press one to open it.`,
    steps: (done: number, all: number) => `${done}/${all} steps`,
    noNumbers: 'no numbered steps',
    openNow: 'open now',
    plansTip: '_To open one: `/plan-peek plans 2`_',
    ownPlans: 'This project',
    sharedPlans: 'Elsewhere (other project folders, Claude\u2019s own plan folder)',
    noneHere: 'none',
    elsewhere: 'This project has no plan of its own. Plans found elsewhere: `/plan-peek plans`',
    smaller: 'Smaller',
    larger: 'Larger',
    graph: 'Graph',
    explain: 'Explain simply',
    explaining: 'Writing…',
    explained: 'In plain words',
    explainFailed: 'The explanation could not be fetched. Try again.',
    askWhy: 'Why is it needed?',
    askWaits: 'What does it wait on, and why?',
    askThen: 'What changes once it is done?',
    askHint: 'Ask a short question about this step',
    askSend: 'ask',
    askNote: 'Answered from the plan file alone. Not added to the conversation.',
    askFailed: 'The answer could not be fetched. Ask again.',
    askQuestion: 'Question',
    askBefore: 'Waits on',
    askAfter: 'Waited on by',
    askDecision: 'Decision it hangs on',
    askSystem:
      'You answer one short question about one step of a software project plan, for someone with no technical background. Write in English. ' +
      'At most four short sentences. Use only what the plan says below; where it does not say, say so plainly instead of guessing. ' +
      'Avoid jargon; where a term is needed, explain it in a few words. No headings or bullets.',
    plain: 'Plain',
    plainFailed: 'The short version could not be written.',
    plainMissing: (count: number) =>
      count === 0 ? 'Not summarized yet.' : `${count} ${count === 1 ? 'step is' : 'steps are'} not summarized yet and ${count === 1 ? 'shows its' : 'show their'} own title.`,
    plainAgain: 'Summarize',
    plainDone: '✓ Summarized',
    plainBusy: 'Summarizing…',
    plainList: 'Open in the list',
    decisionsTitle: 'Decisions',
    decisionsAdvice: 'Advised',
    decisionsOn: 'Bears on',
    plainOutline: 'The whole plan',
    plainDecisions: 'Decisions the steps may name by number',
    plainSteps: 'Steps to write a line for',
    plainAsk: (wantsWhole: boolean): string =>
      wantsWhole
        ? 'Write the PLAN line first, then one line for each step above.'
        : 'Write one line for each step above. No PLAN line.',
    plainSystem:
      'You say a software project plan short, for the developer who carries it out and wants its outline at a glance. Write in English. ' +
      'Answer with one line per step you are asked about, as `KEY: line || about`, with the KEY exactly as given after ###. ' +
      'The line is at most 8 words and says the one thing the step does, as a plain statement: no semicolons, no lists, no second clause, and no number of another step, decision or table. ' +
      'After the two bars, the about: two or three short sentences, 45 words at most, on what the step does and why the plan needs it. ' +
      'Where it leans on another step or on a decision, say that one by its name with its number in brackets after it, as in “the order of operations decision (K1)”: never a bare number. Take the names from the plan and the decisions given. ' +
      'Leave out how the step is checked, counts and thresholds. ' +
      'A step that holds other steps gets only the line, at most 10 words on what that part of the plan is for, and no bars. ' +
      'When asked for it, begin with one line `PLAN: ` of a single sentence, at most 20 words: what is built and the order of its parts. No other text.',
    open: 'Show in plan',
    waiting: (ids: string) => `Heads up: ${ids} should be finished first and is not done yet.`,
    before: 'Finish these first',
    phaseAt: (at: number, of: number) => `Phase ${at} of ${of}`,
    ready: 'Ready to start: nothing outside this phase holds it up.',
    notReady: (ids: string) => `Not ready yet: ${ids} must be finished first.`,
    covers: 'What it covers',
    needsOutside: 'Waits on, outside this phase',
    opens: 'Finishing it opens',
    after: 'Waiting on this',
    related: 'Other steps its text mentions',
    first: 'First',
    pick: 'Press a step, or type /plan-peek A13.',
    graphHint: 'Read top to bottom. ✓ done · half-filled in progress · empty not started. NEXT marks what can be started now. Press a step: FIRST marks what it waits on, THEN what waits on it; press it again to clear.',
    next: 'NEXT',
    graphTip: '_For the drawing: `/plan-peek graph`_',
    needs: 'needs',
    roadBefore: 'FIRST',
    roadAfter: 'THEN',
    noGraph: 'A terminal cannot draw the graph; the plan is listed instead.',
    focus: 'Focus',
    road: 'Road',
    more: 'Other',
    wall: 'Wall',
    wallHint: 'The plan as a wall laid from the ground up: the first phase at the bottom, a brick to a step. Press a brick: the purple ones cannot be laid without it, solid for those that rest on it, dashed for those that follow. Press it again to clear.',
    wallWords: {
      top: 'Finish',
      laid: (done: number, all: number) => `${done} of ${all} bricks laid`,
      without: (id: string, count: number) => `Without ${id}, ${count} brick${count === 1 ? '' : 's'} cannot be laid`,
      none: (id: string) => `Nothing rests on ${id}.`,
      soon: 'Right on top of it:',
      then: 'After those:',
      under: 'Beneath it:',
      decision: 'Decision:',
    },
    chart: 'Timeline',
    chartHint: 'Left to right: the earliest turn each step can take. Steps in one column can go on side by side. Press a step: its column is marked and the purple ones cannot start without it, solid for those that wait on it, dashed for those that follow. Press it again to clear.',
    chartWords: {
      path: (done: number, all: number, longest: number) => `${done} of ${all} steps done; the longest way through is ${longest} turns`,
      before: 'First:',
      decision: 'Decision:',
      opens: 'Opens:',
      chain: (id: string, count: number) => `Once ${id} is done, at least ${count} more step${count === 1 ? '' : 's'} follow one after another`,
      last: (id: string) => `Nothing waits on ${id}.`,
    },
    metro: 'Metro',
    metroHint: 'Each phase is a line, each step a stop, in the order the phase names them. Press a stop: the ringed ones cannot be reached without it, solid for those that wait on it, dashed for those that follow; the purple route leads to those of later phases. Press it again to clear.',
    metroWords: {
      path: (done: number, all: number) => `${done} of ${all} stops passed`,
      from: 'The way in:',
      without: (id: string, ids: string) => `Without ${id} there is no way on to ${ids}.`,
      none: (id: string) => `No stop waits on ${id}.`,
      then: 'After those:',
      decision: 'Decision:',
    },
    focusHint: 'The blue card is the step you are looking at; above it what it waits on, below it what waits on it. Press a card above or below to move to that step, and “back” to return. Press the blue card to open its full text. To jump further, press a phase in the strip at the top and pick one of its steps. With no step asked about, it shows the one the plan has reached.',
    back: (id: string) => `‹ Back to ${id}`,
    focusWords: {
      asked: 'NOW ASKED',
      next: 'NEXT UP',
      here: 'you are here',
      before: 'WHAT MUST FINISH FIRST?',
      decides: 'WHICH DECISION DOES IT HANG ON?',
      after: 'CANNOT START UNTIL THIS IS DONE',
      later: 'THEN, IN TURN',
      clear: 'Nothing in its way: all it waits on is done.',
      free: 'Waits on nothing.',
      blocked: 'Must finish first:',
      also: 'Also waits on:',
      advice: 'Advice',
      decision: 'decision',
      brief: 'In short:',
      go: 'go here ›',
      open: 'open full text ›',
      more: (count: number) => `and ${count} more`,
    },
    unknown: (text: string) => `No plan here has a step “${text}”.`,
    foundIn: (path: string) => `Found in another plan, now open: \`${path}\``,
    system:
      'You explain one step of a software project plan to someone with no technical background. Write in English. ' +
      'At most four short sentences: what this step does, why it is needed, and what changes if it is approved. ' +
      'Avoid jargon; where a term is needed, explain it in a few words. No headings or bullets.',
    step: 'Step',
    under: 'Part of',
    text: 'Its text in the plan',
    noText: '(no details written)',
  },
  tr: {
    title: 'Plan',
    command: 'Planı aç, bir maddeyi göster (/plan-peek A13) ya da grafiğini çiz (/plan-peek grafik)',
    hint: '[madde | grafik]',
    status: { done: 'Tamamlandı', doing: 'Sürüyor', todo: 'Bekliyor' },
    noPlan: 'Bu projede plan dosyası bulunamadı.',
    noPlanHelp:
      'Claude’dan bir plan yazmasını isteyin. Maddeleri “FAZ 1”, “A13” gibi numaralarsa burada kendiliğinden görünür.',
    noItems: 'Bu planda numaralı madde yok (“FAZ 1”, “A13” gibi); dosyanın tamamı gösteriliyor.',
    unreadable: 'Dosya okunamadı.',
    rescan: 'Yeniden tara',
    file: 'Plan dosyası',
    progress: (done: number, all: number) => `${done} / ${all} madde tamamlandı`,
    list: 'Liste',
    close: 'Kapat',
    raw: 'Ham metin',
    bandOpen: 'Planı aç',
    bandSaid: (done: number, all: number, next: string | undefined) =>
      `Plan · ${done}/${all} bitti${next ? ` · sıradaki ${next}` : ''}`,
    guide: 'Rehber',
    guideFile: 'docs/guide.tr.md',
    guideMissing: 'Rehber okunamadı. Projenin README dosyasında da bulunur.',
    guideOpened: 'Rehber panelde, **Rehber** sekmesinde açıldı.',
    plans: 'Planlar',
    found: (count: number) => `${count} plan dosyası bulundu. Açmak için birine basın.`,
    steps: (done: number, all: number) => `${done}/${all} madde`,
    noNumbers: 'numaralı madde yok',
    openNow: 'şu an açık',
    plansTip: '_Birini açmak için: `/plan-peek planlar 2`_',
    ownPlans: 'Bu proje',
    sharedPlans: 'Genel (başka proje klasörleri, Claude\u2019un kendi plan klasörü)',
    noneHere: 'yok',
    elsewhere: 'Bu projenin kendi planı yok. Başka yerde bulunan planlar: `/plan-peek planlar`',
    smaller: 'Küçült',
    larger: 'Büyüt',
    graph: 'Grafik',
    explain: 'Sade anlat',
    explaining: 'Yazılıyor…',
    explained: 'Sade anlatım',
    explainFailed: 'Açıklama şu an alınamadı. Yeniden deneyin.',
    askWhy: 'Neden gerekli?',
    askWaits: 'Neyi bekliyor, neden?',
    askThen: 'Bitince ne değişir?',
    askHint: 'Bu madde hakkında kısa bir soru yaz',
    askSend: 'sor',
    askNote: 'Yalnızca plan dosyasına bakılarak yazıldı. Konuşmaya eklenmedi.',
    askFailed: 'Cevap şu an alınamadı. Yeniden sorun.',
    askQuestion: 'Soru',
    askBefore: 'Beklediği',
    askAfter: 'Onu bekleyen',
    askDecision: 'Bağlı olduğu karar',
    askSystem:
      'Bir yazılım projesi planının tek bir maddesi hakkında, teknik bilgisi olmayan birinin kısa sorusunu cevaplıyorsun. Türkçe yaz. ' +
      'En çok dört kısa cümle. Yalnızca aşağıda planın söylediklerini kullan; plan söylemiyorsa tahmin yürütme, bunu açıkça belirt. ' +
      'Terimlerden kaçın; gerekirse birkaç kelimeyle açıkla. Başlık ya da madde işareti kullanma.',
    plain: 'Sade',
    plainFailed: 'Sade hali şu an yazılamadı.',
    plainMissing: (count: number) =>
      count === 0 ? 'Henüz özetlenmedi.' : `${count} madde henüz özetlenmedi; kendi başlığıyla görünüyor.`,
    plainAgain: 'Özetle',
    plainDone: '✓ Özetlendi',
    plainBusy: 'Özetleniyor…',
    plainList: 'Listede aç',
    decisionsTitle: 'Kararlar',
    decisionsAdvice: 'Öneri',
    decisionsOn: 'Etkilediği maddeler',
    plainOutline: 'Planın tamamı',
    plainDecisions: 'Maddelerin numarasıyla anabileceği kararlar',
    plainSteps: 'Satırı yazılacak maddeler',
    plainAsk: (wantsWhole: boolean): string =>
      wantsWhole
        ? 'Önce PLAN satırını, sonra yukarıdaki her madde için bir satır yaz.'
        : 'Yukarıdaki her madde için bir satır yaz. PLAN satırı yazma.',
    plainSystem:
      'Bir yazılım projesinin planını, o işi yapacak ve ana hatlarını bir bakışta görmek isteyen geliştirici için kısaltıyorsun. Türkçe yaz. ' +
      'Sorulan her madde için tek satır yaz: `ANAHTAR: satır || açıklama`; ANAHTAR, ### işaretinden sonra verilenin aynısı olsun. ' +
      'Satır en çok 8 kelimedir ve maddenin yaptığı tek işi düz bir cümleyle söyler: noktalı virgül yok, sıralama yok, ikinci yan cümle yok, başka bir maddenin, kararın ya da tablonun numarası yok. ' +
      'İki dik çizgiden sonra açıklama gelir: iki üç kısa cümle, en çok 45 kelime; madde ne yapıyor ve plan buna neden ihtiyaç duyuyor. ' +
      'Başka bir maddeye ya da karara dayanıyorsa onu adıyla an, numarasını hemen ardından parantez içinde ver: “işlem sırası kararı (K1)” gibi. Numarayı asla tek başına yazma. Adları plandan ve verilen kararlardan al. ' +
      'Maddenin nasıl doğrulanacağını, sayıları ve eşikleri bırak. ' +
      'İçinde başka maddeler bulunan bir madde yalnızca satır alır: planın o bölümünün ne işe yaradığını anlatan en çok 10 kelime; dik çizgi koyma. ' +
      'İstendiğinde, ilk satır `PLAN: ` ile başlasın ve en çok 20 kelimelik tek cümle olsun: ne kuruluyor ve bölümleri hangi sırayla. Başka hiçbir şey yazma.',
    open: 'Planda göster',
    waiting: (ids: string) => `Dikkat: önce bitmesi gereken ${ids} henüz tamamlanmadı.`,
    before: 'Önce bunlar bitmeli',
    phaseAt: (at: number, of: number) => `Faz sırası: ${at} / ${of}`,
    ready: 'Başlamaya hazır: faz dışında beklediği bir şey yok.',
    notReady: (ids: string) => `Henüz hazır değil: önce ${ids} bitmeli.`,
    covers: 'Kapsadığı maddeler',
    needsOutside: 'Faz dışında bekledikleri',
    opens: 'Bitince açılanlar',
    after: 'Bunu bekleyenler',
    related: 'Metinde geçen diğer maddeler',
    first: 'Önce',
    pick: 'Bir maddeye basın, ya da /plan-peek A13 yazın.',
    graphHint: 'Yukarıdan aşağı okunur. ✓ bitti · yarım dolu sürüyor · boş başlanmadı. SIRADA, şimdi başlanabilecek maddeyi gösterir. Bir maddeye bas: ÖNCE onun beklediklerini, SONRA onu bekleyenleri işaretler; bırakmak için tekrar bas.',
    next: 'SIRADA',
    graphTip: '_Çizim için: `/plan-peek grafik`_',
    needs: 'önce:',
    roadBefore: 'ÖNCE',
    roadAfter: 'SONRA',
    noGraph: 'Terminal grafiği çizemez; plan liste olarak gösteriliyor.',
    focus: 'Odak',
    road: 'Yol',
    more: 'Diğer',
    wall: 'Duvar',
    wallHint: 'Plan alttan üste örülen bir duvar: ilk faz en altta, her madde bir tuğla. Bir tuğlaya bas: mor olanlar o konmadan örülemez; düz çizgili hemen üstüne gelir, kesik çizgili onların ardından. Bırakmak için tekrar bas.',
    wallWords: {
      top: 'Bitiş',
      laid: (done: number, all: number) => `${all} tuğladan ${done} tanesi örüldü`,
      without: (id: string, count: number) => `${id} konmazsa ${count} tuğla örülemez`,
      none: (id: string) => `${id} üstüne gelen tuğla yok.`,
      soon: 'Hemen üstüne gelen:',
      then: 'Sonra:',
      under: 'Altındaki:',
      decision: 'Karar:',
    },
    chart: 'Çizelge',
    chartHint: 'Soldan sağa: her maddenin yapılabileceği en erken sıra. Aynı sütundaki maddeler yan yana yürüyebilir. Bir maddeye bas: sütunu işaretlenir, mor olanlar o bitmeden başlayamaz; düz çizgili onu bekler, kesik çizgili onların ardından gelir. Bırakmak için tekrar bas.',
    chartWords: {
      path: (done: number, all: number, longest: number) => `${all} maddeden ${done} tanesi bitti; en uzun yol ${longest} sıra`,
      before: 'Önce:',
      decision: 'Karar:',
      opens: 'Açar:',
      chain: (id: string, count: number) => `${id} bitince ardından art arda en az ${count} adım daha gelir`,
      last: (id: string) => `${id} maddesini bekleyen yok.`,
    },
    metro: 'Metro',
    metroHint: 'Her faz bir hat, her madde bir durak; duraklar fazdaki sırasıyla dizilir. Bir durağa bas: halkalı olanlara o yapılmadan geçilemez; düz halka onu bekler, kesik halka onların ardından gelir. Mor yol, sonraki fazlarda açtığı duraklara iner. Bırakmak için tekrar bas.',
    metroWords: {
      path: (done: number, all: number) => `${all} duraktan ${done} tanesi geçildi`,
      from: 'Geldiği yer:',
      without: (id: string, ids: string) => `${id} yapılmadan şu duraklara geçilemez: ${ids}.`,
      none: (id: string) => `${id} durağını bekleyen yok.`,
      then: 'Onların ardından:',
      decision: 'Karar:',
    },
    focusHint: 'Mavi kart baktığın madde; üstünde beklediği, altında onu bekleyen maddeler durur. Üstteki ya da alttaki bir karta basınca o maddeye geçersin, “dön” ile geri gelirsin. Mavi karta basınca maddenin tam metni açılır. Uzağa atlamak için en üstteki şeritte bir faza bas, açılan numaralardan maddeyi seç. Sorulan bir madde yokken planın geldiği maddeyi gösterir.',
    back: (id: string) => `‹ ${id} maddesine dön`,
    focusWords: {
      asked: 'ŞİMDİ SORULAN',
      next: 'SIRADAKİ',
      here: 'buradayız',
      before: 'BUNDAN ÖNCE NE BİTMELİ?',
      decides: 'HANGİ KARARA BAĞLI?',
      after: 'BU BİTMEDEN BAŞLAYAMAYANLAR',
      later: 'ONLARIN ARDINDAN SIRASI GELENLER',
      clear: 'Önünde engel yok: beklediği her şey bitti.',
      free: 'Hiçbir şeyi beklemiyor.',
      blocked: 'Önce bitmeli:',
      also: 'Ayrıca beklediği:',
      advice: 'Öneri',
      decision: 'karar',
      brief: 'Yani:',
      go: 'buna geç ›',
      open: 'tam metni aç ›',
      more: (count: number) => `ve ${count} madde daha`,
    },
    unknown: (text: string) => `Buradaki hiçbir planda “${text}” diye bir madde yok.`,
    foundIn: (path: string) => `Başka bir planda bulundu, şimdi o açık: \`${path}\``,
    system:
      'Bir yazılım projesinin planındaki tek bir maddeyi, teknik bilgisi olmayan birine anlatıyorsun. Türkçe yaz. ' +
      'En çok dört kısa cümle: bu madde ne yapıyor, neden gerekli, onaylanırsa ne değişir. ' +
      'Jargon kullanma; bir terim gerekiyorsa birkaç kelimeyle açıkla. Başlık ya da madde imi kullanma.',
    step: 'Madde',
    under: 'Bağlı olduğu bölüm',
    text: 'Plandaki metni',
    noText: '(ayrıntı yazılmamış)',
  },
}

// What "structured" asks of Claude, so status and links never have to be guessed.
const FORMAT_RULE = [
  'When you write or update a project plan, keep it as a Markdown file under docs/plans/ in this structure, which the planpeek panel reads:',
  '- A phase is a heading with a number: `## PHASE 1: Title`.',
  '- A step is one checkbox line with a short unique ID: `- [ ] A13 — Title`. Use `[x]` when it is done and `[~]` while it is in progress.',
  '- Under a step, indented, write `Depends on: A11, A12` when other steps must finish first, then `In short: …`, one plain sentence a non-technical reader understands, then any details.',
  '- Keep IDs stable once written, and update the checkbox whenever a step starts or finishes.',
  'When you ask the user about a step, name it by its ID.',
].join('\n')

const GRAPH = /^(graph|grafik|map|harita)$/iu
const RAW = /^(raw|ham|md|markdown)$/iu
const GUIDE = /^(guide|help|rehber|yardım|yardim|\?)$/iu
const PLANS = /^(?:plans|planlar|files|dosyalar)(?:\s+(\d+))?$/iu
// Folders of a project that hold no plans of its own.
const SKIPPED = /^(?:\..*|node_modules|dist|build|vendor|target)$/u
/** The drawings already answered for chat rows, by row. */
const rows = new Map<string, { stamp: string; tree: RenderElement }>()
/** The pane as last drawn. */
let pane: { stamp: string; tree: RenderElement } | null = null

type Found = { path: string; mtimeMs: number }

const markdownIn = async (
  $: EngineInterface,
  dir: string,
  isNamedOnly: boolean,
  isDeep: boolean,
): Promise<Found[]> => {
  const entries = await $.fs.list(dir).catch(() => [])
  const found: Found[] = []

  for (const entry of entries) {
    const path = dir === '.' ? entry.name : `${dir}/${entry.name}`

    if (entry.kind === 'file' && /\.md$/iu.test(entry.name)) {
      if (!isNamedOnly || PLAN_NAME.test(entry.name)) {
        found.push({ path, mtimeMs: entry.mtimeMs })
      }
    } else if (entry.kind === 'dir' && isDeep) {
      found.push(...(await markdownIn($, path, isNamedOnly, false)))
    }
  }

  return found
}

/** Finds the plan files, picks one, and reads it again when it changed. */
const refresh = async ($: EngineInterface, written?: string): Promise<PlanData> => {
  const now = await read($, plan)
  const pin = await read($, pinned)
  const extra = [...now.extra]

  if (written && !extra.includes(written)) {
    extra.push(written)
  }

  const found: Found[] = []

  for (const dir of PLAN_DIRS) {
    found.push(...(await markdownIn($, dir, false, true)))
  }

  for (const dir of MIXED_DIRS) {
    found.push(...(await markdownIn($, dir, true, false)))
  }

  for (const path of extra) {
    const stat = await $.fs.stat(path).catch(() => null)

    if (stat?.kind === 'file' && !found.some(one => path.endsWith(`/${one.path}`))) {
      found.push({ path, mtimeMs: stat.mtimeMs })
    }
  }

  // A folder of several projects: each one's plans are the project's too.
  const inside = (await $.fs.list('.').catch(() => []))
    .filter(entry => entry.kind === 'dir' && !SKIPPED.test(entry.name))
    .slice(0, 40)
  const deeper = await Promise.all(
    inside.flatMap(entry => [
      ...PLAN_DIRS.map(dir => markdownIn($, `${entry.name}/${dir}`, false, false)),
      ...MIXED_DIRS.map(dir => markdownIn($, dir === '.' ? entry.name : `${entry.name}/${dir}`, true, false)),
    ]),
  )

  // Not the project's own: they are listed apart and never opened unasked.
  const home = await $.env.get('HOME').catch(() => undefined)
  const outside = [
    ...deeper.flat(),
    // Claude Code's own plan mode keeps its plans here, whatever the project.
    ...(home ? await markdownIn($, `${home}/.claude/plans`, false, false) : []),
  ]
  const newest = (list: readonly Found[]): Found[] =>
    [...new Map(list.map(one => [one.path, one])).values()].sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 30)
  const own = newest(found)
  const shared = newest(outside.filter(one => !own.some(other => other.path === one.path)))
  const files = [...own, ...shared]
  const order = [...files.filter(one => one.path === pin), ...own.filter(one => one.path !== pin)]
  let next: PlanData = {
    path: null,
    mtimeMs: 0,
    files: files.map(one => one.path),
    shared: shared.map(one => one.path),
    extra,
    items: [],
    decisions: [],
  }

  // The newest file that holds numbered items; a pinned one comes first.
  for (const one of order.slice(0, 8)) {
    if (one.path === now.path && one.mtimeMs === now.mtimeMs) {
      next = { ...next, path: now.path, mtimeMs: now.mtimeMs, items: now.items, decisions: now.decisions }
      break
    }

    const text = await $.fs.read(one.path).catch(() => '')
    const items = parsePlan(text)

    if (items.length > 0 || one.path === pin) {
      next = { ...next, path: one.path, mtimeMs: one.mtimeMs, items, decisions: parseDecisions(text, items) }
      break
    }
  }

  // No file has numbered items: the newest is still the plan to read.
  if (next.path === null && order[0] && (own.length > 0 || order[0].path === pin)) {
    next = { ...next, path: order[0].path, mtimeMs: order[0].mtimeMs }
  }

  // A file Claude wrote that turned out to be no plan is forgotten.
  if (written && next.path !== written && parsePlan(await $.fs.read(written).catch(() => '')).length < 3) {
    next = { ...next, extra: next.extra.filter(path => path !== written) }
  }

  await update($, plan, () => next)

  return next
}

type Summary = { path: string; title: string; done: number; total: number }

/** What the list of plans says of each file: its own title and how far it is. */
const summaries = async ($: EngineInterface, files: readonly string[]): Promise<Summary[]> =>
  Promise.all(
    files.map(async path => {
      const text = await $.fs.read(path).catch(() => '')
      const steps = stepsOf(parsePlan(text))

      return {
        path,
        title: /^#\s+(.+)$/mu.exec(text)?.[1]?.trim() ?? fileName(path),
        done: steps.filter(one => one.status === 'done').length,
        total: steps.length,
      }
    }),
  )

const fileName = (path: string): string => path.split('/').slice(-2).join('/')

const squeeze = (text: string, most: number): string => {
  const flat = text.replace(/\s+/gu, ' ').trim()

  return flat.length > most ? `${flat.slice(0, most - 1)}…` : flat
}

type Words = (typeof WORDS)['en']

/** The steps themselves: a phase is counted by its steps, not beside them. */
const stepsOf = (items: readonly Item[]): Item[] =>
  items.filter(one => !items.some(other => other.parent === one.key))


/** One step as Markdown: what any surface shows, a remote one too, where no pane is drawn. */
const cardText = (item: Item, items: readonly Item[], t: Words): string => {
  const named = (list: readonly Item[]): string =>
    list.map(one => `${MARK[one.status]} ${one.id} ${squeeze(one.title, 40)}`).join(' · ')
  const before = items.filter(other => item.deps.includes(other.key))
  const after = items.filter(other => other.deps.includes(item.key))
  const waiting = before.filter(other => other.status !== 'done')
  const phase = phaseFacts(item, items)

  if (phase) {
    // A phase is said short here: what it holds is in the pane.
    const held = phase.needs.filter(one => one.status !== 'done')
    const done = phase.steps.filter(one => one.status === 'done').length

    return [
      `**${item.id} · ${item.title}** — ${MARK[item.status]} ${t.status[item.status]}`,
      [phase.at > 0 ? t.phaseAt(phase.at, phase.of) : '', t.steps(done, phase.steps.length)].filter(Boolean).join(' · '),
      item.status === 'done' ? '' : held.length > 0 ? t.notReady(held.map(one => one.id).join(', ')) : t.ready,
    ]
      .filter(Boolean)
      .map(line => `> ${line}`)
      .join('\n>\n')
  }

  return [
    `**${item.id} · ${item.title}** — ${MARK[item.status]} ${t.status[item.status]}`,
    waiting.length > 0 && item.status !== 'done' ? t.waiting(waiting.map(one => one.id).join(', ')) : '',
    before.length > 0 ? `${t.before}: ${named(before)}` : '',
    after.length > 0 ? `${t.after}: ${named(after)}` : '',
    item.body !== '' ? squeeze(item.body, 600) : '',
  ]
    .filter(Boolean)
    .map(line => `> ${line}`)
    .join('\n>\n')
}

/** The whole plan as Markdown, the asked step marked and its card on top. */
const planText = (plan: PlanData, key: string | null, t: Words): string => {
  const { items } = plan
  const item = items.find(one => one.key === key)
  const steps = stepsOf(items)
  const done = steps.filter(one => one.status === 'done').length
  const lines: string[] = []

  const walk = (parent: string | null, depth: number): void => {
    for (const one of items) {
      const isHere =
        parent === null
          ? one.parent === null || !items.some(other => other.key === one.parent)
          : one.parent === parent

      if (!isHere) {
        continue
      }

      const inside = items.filter(other => other.parent === one.key)
      const count =
        inside.length > 0 ? ` (${inside.filter(o => o.status === 'done').length}/${inside.length})` : ''
      const deps = one.deps.map(dep => items.find(other => other.key === dep)?.id).join(', ')

      lines.push(
        `${'  '.repeat(depth)}- ${one.key === key ? '➤ ' : ''}${MARK[one.status]} **${one.id}** · ${squeeze(one.title, 70)}${count}${deps ? ` ← ${deps}` : ''}`,
      )
      walk(one.key, depth + 1)
    }
  }

  walk(null, 0)

  return [
    item ? cardText(item, items, t) : '',
    `**${t.title}** · ${fileName(plan.path ?? '')} · ${t.progress(done, steps.length)}`,
    lines.join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Asks a small model to say one step in plain words and keeps the answer for the pane. */
const explain = async ($: EngineInterface, one: Item, items: readonly Item[], t: Words): Promise<void> => {
  const before = items.filter(other => one.deps.includes(other.key))
  const parent = items.find(other => other.key === one.parent)

  await update($, busy, () => one.key)

  const answer = await $.model
    .complete({
      model: 'haiku',
      maxTokens: 400,
      system: t.system,
      prompt: [
        `${t.step}: ${one.id} — ${one.title}`,
        parent ? `${t.under}: ${parent.id} — ${parent.title}` : '',
        before.length > 0 ? `${t.before}: ${before.map(other => `${other.id} ${other.title}`).join('; ')}` : '',
        `${t.text}:\n${one.body.slice(0, 6000) || t.noText}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    })
    .catch(() => null)

  await update($, notes, all => ({
    ...all,
    [one.key]: answer?.isAnswered ? answer.text.trim() : t.explainFailed,
  }))
  await update($, busy, () => null)
}

/**
 * Asks a small model one question about one step, with the step's text and its
 * neighbours and nothing of the conversation, and keeps the answer for the
 * pane alone. A question already answered is not asked again.
 */
const ask = async (
  $: EngineInterface,
  one: Item,
  items: readonly Item[],
  decisions: readonly Decision[],
  typed: string,
  t: Words,
): Promise<void> => {
  const question = typed.trim().slice(0, 300)
  const had = (await read($, answers))[one.key] ?? []

  if (question === '' || had.some(pair => pair.question === question && pair.answer !== t.askFailed)) {
    return
  }

  const said = (list: readonly Item[]): string =>
    list.map(other => `${other.id} ${other.title} (${t.status[other.status]})`).join('; ')
  const before = items.filter(other => one.deps.includes(other.key))
  const after = items.filter(other => other.deps.includes(one.key))
  const parent = items.find(other => other.key === one.parent)
  const hanging = decisions.filter(other => other.affects.includes(one.key))

  await update($, busy, () => one.key)

  const answer = await $.model
    .complete({
      model: 'haiku',
      maxTokens: 400,
      system: t.askSystem,
      prompt: [
        `${t.step}: ${one.id} — ${one.title} (${t.status[one.status]})`,
        parent ? `${t.under}: ${parent.id} — ${parent.title}` : '',
        before.length > 0 ? `${t.askBefore}: ${said(before)}` : '',
        after.length > 0 ? `${t.askAfter}: ${said(after)}` : '',
        hanging.length > 0
          ? `${t.askDecision}: ${hanging.map(other => `${other.id} ${other.title}${other.advice ? ` — ${other.advice}` : ''}`).join('; ')}`
          : '',
        `${t.text}:\n${one.body.slice(0, 6000) || t.noText}`,
        `${t.askQuestion}: ${question}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    })
    .catch(() => null)

  await update($, answers, all => ({
    ...all,
    [one.key]: [
      ...(all[one.key] ?? []).filter(pair => pair.question !== question),
      { question, answer: answer?.isAnswered ? answer.text.trim() : t.askFailed },
    ],
  }))
  await update($, busy, () => null)
}

/** A short mark of a text, to tell whether it has changed. */
const markOf = (text: string): string => {
  let mark = 5381

  for (let at = 0; at < text.length; at++) {
    mark = ((mark * 33) ^ text.charCodeAt(at)) >>> 0
  }

  return mark.toString(36)
}

/**
 * Where the short line of a step is kept: under its key and a mark of its
 * title, less the marks of how far it is. A step ticked off, or given a note
 * on how it went, keeps its line; a step that says something else gets a new one.
 */
const plainKey = (one: Item): string =>
  `4:${one.key}:${markOf(one.title.replace(/[✅✔☑🟢🚧🔄⏳🟡⬜🔲🔴~*_`\s]/gu, '').toLowerCase())}`
/** Where the few sentences on a step are kept, beside its line. */
const moreKey = (one: Item): string => `${plainKey(one)}+`
/** The steps still to be written: without a line, or, holding no steps of their own, without their few sentences. */
const unwritten = (items: readonly Item[], had: Readonly<Record<string, string>>): Item[] =>
  items.filter(
    one =>
      had[plainKey(one)] === undefined ||
      (had[moreKey(one)] === undefined && !items.some(other => other.parent === one.key)),
  )
/** Where the short reading of the whole plan is kept. */
const wholeKey = (items: readonly Item[]): string =>
  `4*:${markOf(items.map(one => `${one.id} ${one.title}`).join('\n'))}`

/**
 * Asks a small model to say the plan and each of its steps short, twenty
 * steps to a call, and keeps the lines. Only what has no line yet is asked
 * for: a step ticked off costs nothing, a step retitled costs its own line.
 */
const simplify = async ($: EngineInterface, t: Words): Promise<void> => {
  const { items, decisions } = await read($, plan)
  const had = await read($, plain)
  const whole = wholeKey(items)
  const missing = unwritten(items, had)

  if (items.length === 0 || (missing.length === 0 && had[whole] !== undefined) || (await read($, busy)) === PLAIN) {
    return
  }

  await update($, busy, () => PLAIN)
  const wrote: Record<string, string> = { [PLAIN_FAILED]: '' }
  // A mark turns on the button for as long as the writing takes; a surface that will not turn it leaves it still.
  let turning: { cancel: () => void } | null = null

  // Whatever goes wrong on the way, the pane is not left saying that the writing goes on.
  try {
    turning = $.clock.every(200, () => void update($, beat, now => (now + 1) % TURNING.length))
    const outline = items
      .map(one => `${one.parent === null ? '' : '  '}${one.id} ${one.title}`)
      .join('\n')
      .slice(0, 6000)

    // What a step may point at by number, so that the model can say it by name.
    const named = decisions.map(one => `${one.id} — ${one.title}`).join('\n').slice(0, 3000)

    for (let at = 0; at === 0 || at < missing.length; at += 20) {
      const part = missing.slice(at, at + 20)
      const wantsWhole = at === 0 && had[whole] === undefined
      const answer = await $.model
        .complete({
          model: 'haiku',
          maxTokens: 400 + part.length * 220,
          system: t.plainSystem,
          prompt: [
            `${t.plainOutline}:\n${outline}`,
            named ? `${t.plainDecisions}:\n${named}` : '',
            part.length > 0
              ? `${t.plainSteps}:\n${part.map(one => `### ${one.key}\n${one.id} — ${one.title}\n${one.body.slice(0, 1200)}`).join('\n\n')}`
              : '',
            t.plainAsk(wantsWhole),
          ]
            .filter(Boolean)
            .join('\n\n'),
        })
        .catch(() => null)

      if (!answer?.isAnswered) {
        wrote[PLAIN_FAILED] = '1'
        break
      }

      for (const line of answer.text.split('\n')) {
        const said = /^[\s>*-]*`?([^:`]+?)`?\s*:\s*(\S.*)$/u.exec(line)
        const of = said && part.find(one => one.key === said[1]!.trim())

        if (said && said[1]!.trim() === 'PLAN' && wantsWhole) {
          wrote[whole] = said[2]!.trim()
        } else if (said && of) {
          // The line, then after two bars the few sentences on the step.
          const [short = '', ...more] = said[2]!.split('||')

          wrote[plainKey(of)] = short.trim()
          // Kept even when the model wrote none: the step is not asked for again each time the tab opens.
          wrote[moreKey(of)] = more.join(' ').trim()
        }
      }
    }
  } catch {
    wrote[PLAIN_FAILED] = '1'
  } finally {
    turning?.cancel()
    await update($, plain, all => ({ ...all, ...wrote }))
    await update($, busy, () => null)
  }
}

/**
 * Looks for a step in other plan files, in the order given, and opens the
 * first plan that holds it. Steps numbered here ("2.1"), not by the plan,
 * name nothing across plans and are left out.
 */
const findElsewhere = async (
  $: EngineInterface,
  paths: readonly string[],
  pick: (items: Item[]) => string | undefined,
): Promise<{ path: string; key: string } | null> => {
  for (const path of paths.slice(0, 12)) {
    const key = pick(parsePlan(await $.fs.read(path).catch(() => '')))

    if (key && /\p{L}/u.test(key)) {
      await openPlan($, path)

      return { path, key }
    }
  }

  return null
}

/** Changes what the pane shows, from its top. */
const setView = async ($: EngineInterface, to: 'plain' | 'list' | 'graph' | 'raw' | 'plans' | 'guide'): Promise<void> => {
  await update($, view, () => to)
}

/** Makes one of the found files the plan that is shown. */
const openPlan = async ($: EngineInterface, path: string): Promise<void> => {
  await update($, pinned, () => path)
  await update($, selected, () => null)
  await refresh($)
  await update($, view, () => 'list')
}

/** Shows the plan with one step framed, without taking the keyboard. */
const show = async ($: EngineInterface, key: string | null, title: string): Promise<void> => {
  await update($, selected, () => key)
  await $.ui.open({ id: PANE, title })

  if (key !== null) {
    // The whole plan stays listed, so the frame may be far down: bring it into view.
    await $.ui.scroll({ to: { key: 'frame' }, in: PANE, block: 'start' }).catch(() => null)
  }
}

export const register: Register = (on, options) => {
  const t = WORDS[options.language === 'tr' ? 'tr' : 'en']
  const labels = { next: t.next, needs: t.needs, before: t.roadBefore, after: t.roadAfter }

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'plan-peek', description: t.command, argumentHint: t.hint })
    // A reload ends whatever was being written and keeps the state that said so: nothing is being written now.
    await update($, busy, () => null)
    await refresh($)

    return next(e)
  })

  if (options.planFormat === 'structured') {
    on('prompt.compose', async ($, e, next) => {
      const { sections } = await next(e)

      return {
        sections: [...sections, { id: 'planpeek:format', text: FORMAT_RULE, scope: 'session' }],
      }
    })
  }

  on('command.run', { command: 'plan-peek' }, async ($, e) => {
    const { items, path, files, shared } = await refresh($)
    const wanted = e.args.trim()
    const listed = PLANS.exec(wanted)

    if (listed) {
      const pick = listed[1] ? files[Number(listed[1]) - 1] : undefined

      if (pick) {
        await openPlan($, pick)
        await show($, null, t.title)

        const now = await read($, plan)

        return { text: now.items.length > 0 ? planText(now, null, t) : t.noItems }
      }

      await update($, view, () => 'plans')
      await show($, null, t.title)

      if (files.length === 0) {
        return { text: t.noPlan }
      }

      const all = await summaries($, files)
      const line = (one: Summary): string =>
        `${files.indexOf(one.path) + 1}. **${one.title}** · \`${one.path}\` · ${one.total > 0 ? t.steps(one.done, one.total) : t.noNumbers}${one.path === path ? ` · ${t.openNow}` : ''}`
      const group = (label: string, list: readonly Summary[]): string =>
        `**${label}**\n${list.length > 0 ? list.map(line).join('\n') : `_${t.noneHere}_`}`

      return {
        text: [
          `**${t.plans}** · ${t.found(files.length)}`,
          group(t.ownPlans, all.filter(one => !shared.includes(one.path))),
          group(t.sharedPlans, all.filter(one => shared.includes(one.path))),
          t.plansTip,
        ].join('\n\n'),
      }
    }

    const isGraph = GRAPH.test(wanted)
    const isRaw = RAW.test(wanted)
    const isGuide = GUIDE.test(wanted)
    const isStep = wanted !== '' && !isGraph && !isRaw && !isGuide
    const pick = (list: readonly Item[]): string | undefined =>
      idsIn(wanted, list)[0] ?? list.find(item => item.key === keyOf(wanted))?.key
    // A step the open plan does not have is looked for in the others: the project's own first.
    const moved =
      isStep && !pick(items) ? await findElsewhere($, files.filter(file => file !== path), pick) : null
    const key = isStep ? (moved?.key ?? pick(items)) : undefined
    const now = await read($, plan)

    await update($, view, () => (isGuide ? 'guide' : isGraph ? 'graph' : isRaw ? 'raw' : 'list'))
    await show($, isGraph || isGuide ? await read($, selected) : (key ?? null), t.title)

    if (isGuide) {
      // The guide is long and for the person alone: it opens in the pane, not in the chat.
      return { text: t.guideOpened }
    }

    if (now.path === null) {
      return { text: files.length > 0 ? t.elsewhere : t.noPlan }
    }

    if (isRaw) {
      // The file as it is written, unrendered.
      return { text: `\`\`\`\`markdown\n${await $.fs.read(now.path).catch(() => t.unreadable)}\n\`\`\`\`` }
    }

    if (now.items.length === 0) {
      return { text: t.noItems }
    }

    // The plan is written into the chat as well: a device that follows the
    // session from elsewhere draws no pane.
    return {
      text: [
        isStep && !key ? t.unknown(wanted) : '',
        moved ? t.foundIn(moved.path) : '',
        planText(now, key ?? null, t),
        isGraph ? '' : t.graphTip,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  })

  // The row of `/plan-peek graph` in the chat is the drawing, on a remote device
  // too. The engine asks for a row again as the chat scrolls, and a tree that
  // changes under the finger holds the scroll there: the list stays the
  // engine's own text row, and the drawing is answered as the same tree until
  // the plan changes.
  on('ui.render', { component: 'CommandOutput', props: { command: 'plan-peek' } }, async ($, e, next) => {
    const { items, mtimeMs, path } = await read($, plan)

    if (e.surface === 'terminal' || items.length === 0 || !GRAPH.test(e.props.args.trim())) {
      return next(e)
    }

    const key = await read($, selected)
    const size = await read($, zoom)
    const stamp = `${e.surface}|${path}|${mtimeMs}|${key}|${size}`
    const drawn = rows.get(e.requestId)

    if (drawn?.stamp === stamp) {
      return drawn.tree
    }

    const { Box, Button, Svg, Text } = $.ui.resolve(e)
    const road = planRoad(items, key, labels)!
    const item = items.find(one => one.key === key)
    // Each step is its own picture in a button: a press frames it and opens its card.
    const tree = (
      <Box flexDirection="column" gap="sm">
        <Box gap="sm">
          <Button key="smaller" label={`− ${t.smaller}`} onPress={() => update($, zoom, narrower)} />
          <Button key="larger" label={`+ ${t.larger}`} onPress={() => update($, zoom, wider)} />
        </Box>
        <Box flexDirection="column" alignItems="flex-start">
          {road.parts.map(one => (
            <Button
              key={`road-${one.key}`}
              plain
              label={one.label}
              onPress={() => update($, selected, now => (now === one.key ? null : one.key))}
            >
              <Svg
                source={one.source}
                alt={one.label}
                width={size}
                height={Math.round((one.height * size) / ROAD_WIDTH)}
              />
            </Button>
          ))}
        </Box>
        <Text dimColor>{t.graphHint}</Text>
      </Box>
    )

    rows.set(e.requestId, { stamp, tree })

    return tree
  })

  // Claude wrote or changed a Markdown file: it may be the plan.
  on('tool.call', { tool: ['Write', 'Edit'] }, async ($, e, next) => {
    const ran = await next(e)

    if (/\.md$/iu.test(e.file_path)) {
      await refresh($, e.file_path)
    }

    return ran
  }).catch(($, e, next) => next(e))

  // Claude asks with its question dialog: show what the question is about.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const { items, files, shared, path } = await refresh($)
    const asked = (list: readonly Item[]): string | undefined =>
      stepsFirst(idsIn(JSON.stringify(e.questions), list), list)[0]
    const key =
      asked(items) ??
      (await findElsewhere($, files.filter(file => file !== path && !shared.includes(file)), asked))?.key

    if (key) {
      await show($, key, t.title)
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  // Claude ends its reply with a question in plain words.
  on('turn.complete', async ($, e, next) => {
    const ended = await next(e)

    if (e.agentId !== undefined || e.reason !== 'answer') {
      return ended
    }

    const { items: open, files, shared, path } = await refresh($)
    const asked = (list: readonly Item[]): string | undefined => askedIn(e.answer, list)[0]
    // Asked about a step of another plan of the project: that plan is opened. Plans from elsewhere are not.
    const moved = asked(open)
      ? null
      : await findElsewhere($, files.filter(file => file !== path && !shared.includes(file)), asked)
    const items = moved ? (await read($, plan)).items : open
    const key = moved?.key ?? asked(open)
    const item = items.find(one => one.key === key)

    if (!item) {
      return ended
    }

    await show($, item.key, t.title)

    // Shown beneath the answer, on every device that follows the session.
    return { ...ended, text: cardText(item, items, t) }
  })

  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    const { items } = await read($, plan)
    const asked = stepsFirst(idsIn(JSON.stringify(e.props.questions), items), items).map(
      key => items.find(item => item.key === key)!,
    )

    if (asked.length === 0) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const dialog = await next(e)

    return (
      <Box flexDirection="column" gap="sm">
        {asked.slice(0, isTerminal ? 1 : 2).map((item, at) => {
          const before = items.filter(other => item.deps.includes(other.key))

          return (
            <Box flexDirection="column" borderStyle="round" borderColor="suggestion" paddingX={1}>
              <Text bold>
                {item.id} · {squeeze(item.title, 70)}
              </Text>
              <Text color={COLOR[item.status]}>
                {MARK[item.status]} {t.status[item.status]}
                {before.length > 0 &&
                  `  ·  ${t.first}: ${squeeze(before.map(one => `${MARK[one.status]} ${one.id}`).join(', '), 60)}`}
              </Text>
              {item.body !== '' && (
                <Text dimColor>{squeeze(item.body, isTerminal ? 200 : at === 0 ? 480 : 240)}</Text>
              )}
              <Button key={`open-${item.key}`} label={t.open} onPress={() => show($, item.key, t.title)} />
            </Box>
          )
        })}
        {dialog}
      </Box>
    )
  })

  // A row above the prompt while the project has a plan: how far it is, and the pane a press away.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { items, path } = await read($, plan)

    if (options.band === 'off' || e.props.hasSurvey || path === null || items.length === 0) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const steps = stepsOf(items)
    const reached = steps.find(one => one.status === 'doing') ?? steps.find(one => one.status === 'todo')

    return (
      <Box gap="sm" alignItems="center">
        <Text dimColor>
          {t.bandSaid(steps.filter(one => one.status === 'done').length, steps.length, reached?.id)}
        </Text>
        <Button key="band-open" label={t.bandOpen} onPress={async () => show($, await read($, selected), t.title)} />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    // The engine asks for the pane again at every scroll. A tree made anew each
    // time is drawn anew, and the app then goes back to the button last
    // pressed: the scroll sticks there. Nothing the pane shows changes with
    // the scroll, so the same tree is answered until something it shows does.
    const stamp = JSON.stringify([
      e.surface,
      e.props.placement,
      e.props.bodyColumns,
      await read($, plan),
      await read($, selected),
      await read($, view),
      await read($, zoom),
      await read($, graph),
      await read($, more),
      await read($, trail),
      await read($, opened),
      await read($, plain),
      await read($, folds),
      await read($, beat),
      await read($, shut),
      await read($, notes),
      await read($, answers),
      await read($, busy),
    ])

    // The list of plans reads every file: it is made anew each time.
    if (pane?.stamp === stamp && (await read($, view)) !== 'plans') {
      return pane.tree
    }

    const tree = await (async () => {
    const { Box, Button, Code, Input, Markdown, Progress, Text } = $.ui.resolve(e)
    // A terminal draws no picture.
    const Svg = e.surface === 'terminal' ? null : $.ui.resolve(e).Svg
    const { items, path, files, shared, decisions } = await read($, plan)
    const shown = await read($, view)
    // The guide the plugin ships, in the panel's language, less its line of links to the other language.
    const guide = async () => (
      <Markdown
        text={(await $.fs.read(`${$.plugin.root}/${t.guideFile}`).catch(() => t.guideMissing)).replace(
          /^\[[^\]]*\]\(guide[^)]*\).*\n/mu,
          '',
        )}
      />
    )

    if (path === null && files.length === 0) {
      return (
        <Box flexDirection="column" gap="md">
          <Text>{t.noPlan}</Text>
          <Text dimColor>{t.noPlanHelp}</Text>
          <Box gap="sm">
            <Button key="again" label={t.rescan} onPress={() => refresh($)} />
            <Button key="guide" label={t.guide} onPress={() => setView($, 'guide')} />
          </Box>
          {shown === 'guide' && (await guide())}
        </Box>
      )
    }

    const key = await read($, selected)
    const item = items.find(one => one.key === key)
    // With no plan of the project's own, the list of the others is what there is to show.
    const now = path === null && shown !== 'guide' ? 'plans' : shown
    const isGraph = now === 'graph'
    const size = await read($, zoom)
    const steps = stepsOf(items)
    const done = steps.filter(one => one.status === 'done').length
    const childrenOf = (parent: string): Item[] => items.filter(one => one.parent === parent)
    // The decisions the plan names: what each is about, what the plan advises, and the steps it bears on, each a press away.
    const isShut = await read($, shut)
    const decided = decisions.length > 0 && (
      // Set apart from the phases above: they are another kind of thing.
      <Box key="decisions" flexDirection="column" gap="sm" marginTop={2}>
        <Button key="decisions-fold" plain label={t.decisionsTitle} onPress={() => update($, shut, was => !was)}>
          <Text>
            {isShut ? '▷' : '▽'}{' '}
            <Text bold>{t.decisionsTitle}</Text> <Text dimColor>({decisions.length})</Text>
          </Text>
        </Button>
        {!isShut && decisions.map(one => {
          const bears = items.filter(step => one.affects.includes(step.key))

          return (
            <Box key={`decision-${one.key}`} flexDirection="column" paddingLeft={2}>
              <Text>
                <Text bold>{one.id}</Text> · {one.title}
              </Text>
              {one.advice !== '' && (
                <Text dimColor>
                  {t.decisionsAdvice}: {one.advice}
                </Text>
              )}
              {bears.length > 0 && (
                <Box gap="sm" alignItems="center" flexWrap="wrap">
                  <Text dimColor>{t.decisionsOn}:</Text>
                  {bears.map(step => (
                    <Button
                      key={`decision-${one.key}-${step.key}`}
                      plain
                      label={step.id}
                      onPress={() => update($, selected, () => step.key)}
                    >
                      <Text underline>{step.id}</Text>
                    </Button>
                  ))}
                </Box>
              )}
            </Box>
          )
        })}
      </Box>
    )

    // The views as tabs: all of them stay in place, the open one is marked.
    const tab = (to: 'plain' | 'list' | 'graph' | 'raw' | 'plans' | 'guide', key: string, label: string) => (
      <Button
        key={key}
        plain
        label={label}
        onPress={async () => {
          await setView($, to)

          // The short version writes itself when its tab is opened: apart from the press, which may not wait that long.
          if (to === 'plain') {
            $.clock.after(0, () => void simplify($, t))
          }
        }}
      >
        <Box paddingX={1}>
          {now === to ? (
            <Text bold underline color="suggestion">
              {label}
            </Text>
          ) : (
            <Text dimColor>{label}</Text>
          )}
        </Box>
      </Button>
    )

    const head = (
      <Box flexDirection="column" gap="sm">
        <Box justifyContent="space-between" alignItems="center" gap="sm">
          <Box alignItems="center">
            {tab('plans', 'plans', `${t.plans} (${files.length})`)}
            {items.length > 0 && path !== null && tab('plain', 'plain', t.plain)}
            {tab('list', 'list', t.list)}
            {items.length > 0 && tab('graph', 'view', t.graph)}
            {path !== null && tab('raw', 'raw', t.raw)}
            {tab('guide', 'guide', t.guide)}
          </Box>
          {isGraph && Svg !== null && (
            <Box gap="sm">
              <Button key="smaller" label="−" onPress={() => update($, zoom, narrower)} />
              <Button key="larger" label="+" onPress={() => update($, zoom, wider)} />
            </Box>
          )}
        </Box>
        {items.length > 0 && now !== 'plans' && (
          <Progress label={t.progress(done, steps.length)} value={done} max={steps.length} />
        )}
      </Box>
    )

    if (now === 'guide') {
      return (
        <Box flexDirection="column" gap="md">
          {head}
          {await guide()}
        </Box>
      )
    }

    if (now === 'plain' && path !== null && items.length > 0) {
      // The plan said short: what it builds, then a line to a phase and to a step, each a press from its own text.
      const had = await read($, plain)
      const isWriting = (await read($, busy)) === PLAIN
      const missing = unwritten(items, had).length
      const said = had[wholeKey(items)]
      // The phase the plan has reached is the one unfolded until the person folds and unfolds for themself.
      const reached = steps.find(one => one.status !== 'done') ?? steps[0]
      const top = (one: Item | undefined): string[] => {
        const parent = one && items.find(other => other.key === one.parent)

        return parent ? [...top(parent), parent.key] : []
      }
      // The phase of the selected step is unfolded too: what is selected is never out of sight.
      const unfolded = [...new Set([...((await read($, folds)) ?? top(reached)), ...top(item)])]
      const short = (one: Item, depth: number): JSX.Element => {
        const inside = childrenOf(one.key)
        const line = had[plainKey(one)]

        if (inside.length > 0) {
          const isOpen = unfolded.includes(one.key)

          return (
            <Box key={`plain-at-${one.key}`} flexDirection="column" paddingLeft={depth * 2}>
              <Button
                key={`plain-${one.key}`}
                plain
                label={one.id}
                onPress={async () => {
                  // Folded, a phase takes the step selected inside it along: it would be unfolded for that step otherwise.
                  if (isOpen && top(item).includes(one.key)) {
                    await update($, selected, () => null)
                  }

                  await update($, folds, () => (isOpen ? unfolded.filter(other => other !== one.key) : [...unfolded, one.key]))
                }}
              >
                <Text>
                  <Text>{isOpen ? '▽' : '▷'}</Text> <Text color={COLOR[one.status]}>{MARK[one.status]}</Text>{' '}
                  <Text bold>
                    {one.id} · {one.title}
                  </Text>
                  <Text dimColor>
                    {'  '}
                    {inside.filter(child => child.status === 'done').length}/{inside.length}
                  </Text>
                </Text>
              </Button>
              {line !== undefined && (
                <Box paddingLeft={2}>
                  <Text dimColor>{line}</Text>
                </Box>
              )}
              {isOpen && inside.map(child => short(child, 1))}
            </Box>
          )
        }

        const press = (
          <Button
            key={`plain-${one.key}`}
            plain
            label={one.id}
            onPress={() => update($, selected, was => (was === one.key ? null : one.key))}
          >
            {one.key === key ? (
              <Text bold color="suggestion">
                ➤ {one.id} · {line ?? one.title}
              </Text>
            ) : (
              <Text>
                <Text color={COLOR[one.status]}>{MARK[one.status]}</Text> <Text bold>{one.id}</Text>
                {' · '}
                {line ?? one.title}
              </Text>
            )}
          </Button>
        )

        if (one.key !== key) {
          return (
            <Box key={`plain-at-${one.key}`} paddingLeft={depth * 2}>
              {press}
            </Box>
          )
        }

        // The selected step in a frame, as the list frames it: its line, then its own words, the list a press away.
        return (
          <Box key={`plain-at-${one.key}`} paddingLeft={depth * 2}>
            <Box key="plain-own" flexDirection="column" gap="xs" borderStyle="round" borderColor="suggestion" paddingX={1}>
              {press}
              <Box flexDirection="column" gap="xs">
                {/* What the step is about, in a few sentences of the model's; its own words stand in until those are written. */}
                {had[moreKey(one)] ? (
                  <Text>{had[moreKey(one)]}</Text>
                ) : one.body !== '' ? (
                  <Markdown text={one.body} />
                ) : (
                  <Text dimColor>{t.noText}</Text>
                )}
                <Box>
                  <Button
                    key="plain-list"
                    label={t.plainList}
                    onPress={async () => {
                      await setView($, 'list')
                      await $.ui.scroll({ to: { key: 'frame' }, in: PANE, block: 'start' }).catch(() => null)
                    }}
                  />
                </Box>
              </Box>
            </Box>
          </Box>
        )
      }

      return (
        <Box flexDirection="column" gap="md">
          {head}
          {/* Where the short version stands, on one button that stays: to press, being written, or written. */}
          <Box flexDirection="column" gap="xs">
            <Box gap="sm" alignItems="center">
              {isWriting ? (
                <Button
                  key="plain-again"
                  dimColor
                  label={`${TURNING[await read($, beat)] ?? TURNING[0]} ${t.plainBusy}`}
                  onPress={() => undefined}
                />
              ) : missing > 0 || said === undefined ? (
                <Button
                  key="plain-again"
                  variant="primary"
                  label={t.plainAgain}
                  onPress={() => void $.clock.after(0, () => void simplify($, t))}
                />
              ) : (
                <Button key="plain-again" dimColor label={t.plainDone} onPress={() => undefined} />
              )}
              {!isWriting && (missing > 0 || said === undefined) && (
                <Text dimColor>{had[PLAIN_FAILED] === '1' ? t.plainFailed : t.plainMissing(missing)}</Text>
              )}
            </Box>
          </Box>
          {said !== undefined && <Text>{said}</Text>}
          <Box flexDirection="column" gap="sm">
            {items.filter(one => one.parent === null).map(one => short(one, 0))}
          </Box>
          {decided}
        </Box>
      )
    }

    if (now === 'plans' || path === null) {
      // Every plan file found, a press away: the project's own, then the others.
      const all = await summaries($, files)
      const group = (label: string, list: readonly Summary[]) => (
        <Box flexDirection="column" gap="sm">
          <Text bold>
            {label} <Text dimColor>({list.length})</Text>
          </Text>
          {list.length === 0 && <Text dimColor>{t.noneHere}</Text>}
          {list.map(one => (
            <Button key={`plan-${files.indexOf(one.path) + 1}`} plain onPress={() => openPlan($, one.path)}>
              <Text color={one.path === path ? 'suggestion' : undefined} bold>
                {one.path === path ? '● ' : '○ '}
                {one.title}
              </Text>
              <Text dimColor>
                {'  '}
                {one.path} · {one.total > 0 ? t.steps(one.done, one.total) : t.noNumbers}
                {one.path === path ? ` · ${t.openNow}` : ''}
              </Text>
            </Button>
          ))}
        </Box>
      )

      return (
        <Box flexDirection="column" gap="md">
          {head}
          <Text dimColor>{t.found(all.length)}</Text>
          {group(t.ownPlans, all.filter(one => !shared.includes(one.path)))}
          {group(t.sharedPlans, all.filter(one => shared.includes(one.path)))}
        </Box>
      )
    }

    if (now === 'raw') {
      // The plan file as it is written, unrendered.
      return (
        <Box flexDirection="column" gap="md">
          {head}
          <Code source={await $.fs.read(path).catch(() => t.unreadable)} language="markdown" />
        </Box>
      )
    }

    if (items.length === 0) {
      // A plan with no numbered items is still worth reading.
      return (
        <Box flexDirection="column" gap="md">
          {head}
          <Text dimColor>{t.noItems}</Text>
          <Markdown text={await $.fs.read(path).catch(() => t.unreadable)} />
        </Box>
      )
    }

    const row = (one: Item, depth: number) => {
      const inside = childrenOf(one.key)

      return (
        <Box paddingLeft={depth * 2}>
          <Button key={`go-${one.key}`} plain onPress={() => update($, selected, () => one.key)}>
            <Text color={COLOR[one.status]}>{MARK[one.status]}</Text> <Text bold>{one.id}</Text>
            {' · '}
            {squeeze(one.title, 80)}
            {inside.length > 0 && (
              <Text dimColor>
                {'  '}
                {inside.filter(child => child.status === 'done').length}/{inside.length}
              </Text>
            )}
            {one.deps.length > 0 && (
              <Text dimColor>
                {'  '}← {one.deps.map(dep => items.find(other => other.key === dep)?.id).join(', ')}
              </Text>
            )}
          </Button>
        </Box>
      )
    }

    const links = (label: string, list: readonly Item[]) =>
      list.length > 0 && (
        <Box flexDirection="column">
          <Text dimColor>{label}</Text>
          {list.map(one => row(one, 0))}
        </Box>
      )

    /** The selected step, in a frame, where it stands in the plan. */
    const framed = async (one: Item, depth: number) => {
      const before = items.filter(other => one.deps.includes(other.key))
      const after = items.filter(other => other.deps.includes(one.key))
      const related = items.filter(other => one.refs.includes(other.key))
      const waiting = before.filter(other => other.status !== 'done')
      const phase = phaseFacts(one, items)
      const held = phase?.needs.filter(other => other.status !== 'done') ?? []
      const note = (await read($, notes))[one.key]
      const pairs = (await read($, answers))[one.key] ?? []
      const put = (key: string, question: string) => (
        <Button key={key} label={question} onPress={() => ask($, one, items, decisions, question, t)} />
      )
      const isBusy = (await read($, busy)) === one.key

      return (
        <Box
          key="frame"
          marginLeft={depth * 2}
          flexDirection="column"
          gap="sm"
          borderStyle="round"
          borderColor="suggestion"
          paddingX={1}
        >
          <Text size="heading" bold>
            {one.id} · {one.title}
          </Text>
          <Text color={COLOR[one.status]}>
            {MARK[one.status]} {t.status[one.status]}
          </Text>
          {phase && (
            <Text dimColor>
              {phase.at > 0 ? `${t.phaseAt(phase.at, phase.of)} · ` : ''}
              {t.steps(phase.steps.filter(other => other.status === 'done').length, phase.steps.length)}
            </Text>
          )}
          {phase && one.status !== 'done' && (
            <Text color={held.length > 0 ? 'warning' : 'success'}>
              {held.length > 0 ? t.notReady(held.map(other => other.id).join(', ')) : t.ready}
            </Text>
          )}
          {!phase && waiting.length > 0 && one.status !== 'done' && (
            <Text color="warning">{t.waiting(waiting.map(other => other.id).join(', '))}</Text>
          )}
          {note !== undefined && (
            <Box flexDirection="column">
              <Text dimColor>{t.explained}</Text>
              <Text>{note}</Text>
            </Box>
          )}
          {phase && one.body !== '' && <Markdown text={one.body} />}
          {phase && links(t.covers, phase.steps)}
          {phase && links(t.needsOutside, phase.needs)}
          {phase && links(t.opens, phase.opens)}
          {!phase && links(t.before, before)}
          {!phase && links(t.after, after)}
          {links(t.related, related)}
          {!phase && one.body !== '' && <Markdown text={one.body} />}
          {pairs.map((pair, at) => (
            <Box key={`answer-${at}`} flexDirection="column">
              <Text bold>{pair.question}</Text>
              <Text>{pair.answer}</Text>
            </Box>
          ))}
          {pairs.length > 0 && <Text dimColor>{t.askNote}</Text>}
          <Box gap="sm" flexWrap="wrap">
            {put('ask-why', t.askWhy)}
            {put('ask-waits', t.askWaits)}
            {put('ask-then', t.askThen)}
          </Box>
          <Input
            key="ask"
            value=""
            placeholder={t.askHint}
            submitLabel={t.askSend}
            onSubmit={value => ask($, one, items, decisions, value, t)}
          />
          <Box gap="sm">
            <Button
              key="explain"
              label={isBusy ? t.explaining : t.explain}
              variant="primary"
              onPress={() => explain($, one, items, t)}
            />
            <Button key="close" label={t.close} onPress={() => update($, selected, () => null)} />
          </Box>
        </Box>
      )
    }

    const tree = async (parent: string | null, depth: number): Promise<ReturnType<typeof row>[]> => {
      const rows: ReturnType<typeof row>[] = []
      const level = items.filter(one =>
        parent === null
          ? one.parent === null || !items.some(other => other.key === one.parent)
          : one.parent === parent,
      )

      for (const one of level) {
        rows.push(one.key === key ? await framed(one, depth) : row(one, depth))

        // A framed phase lists what it covers inside its frame.
        if (one.key !== key || !items.some(other => other.parent === one.key)) {
          rows.push(...(await tree(one.key, depth + 1)))
        }
      }

      return rows
    }


    const mode = await read($, graph)
    // One of the drawings behind stays in sight while it is the one shown.
    const isMore = (await read($, more)) || (mode !== 'focus' && mode !== 'metro' && mode !== 'road')
    const whole = isGraph && Svg !== null ? planRoad(items, key, labels) : null
    const near =
      whole !== null && mode === 'focus' ? planFocus(items, decisions, key, { ...t.focusWords, status: t.status }, await read($, opened)) : null
    const wall = whole !== null && mode === 'wall' ? planWall(items, decisions, key, t.wallWords) : null
    const chart = whole !== null && mode === 'steps' ? planSteps(items, decisions, key, t.chartWords) : null
    const metro = whole !== null && mode === 'metro' ? planMetro(items, decisions, key, t.metroWords) : null
    const laid = wall ?? chart ?? metro
    const last = (await read($, trail)).at(-1)
    const cameFrom = items.find(one => one.key === last)
    const shownAs = near !== null ? 'focus' : wall !== null ? 'wall' : chart !== null ? 'steps' : metro !== null ? 'metro' : 'road'

    if (whole !== null && Svg !== null) {
      const picture = (one: { source: string; label: string; height: number; width?: number }) => (
        <Svg
          source={one.source}
          alt={one.label}
          width={Math.round(((one.width ?? ROAD_WIDTH) * size) / ROAD_WIDTH)}
          height={Math.round((one.height * size) / ROAD_WIDTH)}
        />
      )
      // The drawings of the graph, as tabs of their own under the pane's.
      const kind = (to: 'focus' | 'wall' | 'steps' | 'metro' | 'road', label: string) => (
        <Button key={`mode-${to}`} plain label={label} onPress={() => update($, graph, () => to)}>
          <Box paddingX={1}>
            {shownAs === to ? (
              <Text bold color="suggestion">
                {`● ${label}`}
              </Text>
            ) : (
              <Text dimColor>{`○ ${label}`}</Text>
            )}
          </Box>
        </Button>
      )

      return (
        <Box flexDirection="column" gap="md">
          {head}
          <Box alignItems="center">
            {kind('focus', t.focus)}
            {kind('metro', t.metro)}
            {kind('road', t.road)}
            <Button key="mode-more" plain label={t.more} onPress={() => update($, more, was => !was)}>
              <Box paddingX={1}>
                <Text dimColor>{`${isMore ? '▾' : '▸'} ${t.more}`}</Text>
              </Box>
            </Button>
            {isMore && kind('wall', t.wall)}
            {isMore && kind('steps', t.chart)}
          </Box>
          {near !== null && cameFrom !== undefined && (
            <Box>
              <Button
                key="near-back"
                label={t.back(cameFrom.id)}
                onPress={async () => {
                  await update($, trail, was => was.slice(0, -1))
                  await update($, selected, () => cameFrom.key)
                }}
              />
            </Box>
          )}
          {near !== null && near.strip.length > 0 && (
            <Box flexDirection="column" gap="xs">
              <Box>
                {near.strip.map(one => (
                  <Button
                    key={`near-${one.key}`}
                    plain
                    label={one.label}
                    onPress={() => update($, opened, was => (was === one.press ? null : one.press))}
                  >
                    {picture(one)}
                  </Button>
                ))}
              </Box>
              {near.picks.length > 0 && (
                <Box gap="xs" flexWrap="wrap" alignItems="center">
                  {near.picks.map(one => (
                    <Button
                      key={`near-pick-${one.key}`}
                      label={one.key === near.key ? `● ${one.id}` : one.id}
                      variant={one.key === near.key ? 'primary' : undefined}
                      onPress={async () => {
                        if (one.key !== near.key) {
                          await update($, trail, was => [...was, near.key].slice(-20))
                          await update($, selected, () => one.key)
                        }

                        await update($, opened, () => null)
                      }}
                    />
                  ))}
                </Box>
              )}
            </Box>
          )}
          <Box flexDirection="column" alignItems="flex-start">
            {near !== null
              ? near.parts.map(one =>
                  one.key === `focus-${near.key}` ? (
                    // The step itself opens where its whole text and the questions are.
                    <Button
                      key={`near-${one.key}`}
                      plain
                      label={one.label}
                      onPress={async () => {
                        await update($, selected, () => near.key)
                        await setView($, 'list')
                        await $.ui.scroll({ to: { key: 'frame' }, in: PANE, block: 'start' }).catch(() => null)
                      }}
                    >
                      {picture(one)}
                    </Button>
                  ) : one.press === null ? (
                    <Box key={`near-${one.key}`}>{picture(one)}</Box>
                  ) : (
                    <Button
                      key={`near-${one.key}`}
                      plain
                      label={one.label}
                      onPress={async () => {
                        await update($, trail, was => [...was, near.key].slice(-20))
                        await update($, selected, () => one.press)
                      }}
                    >
                      {picture(one)}
                    </Button>
                  ),
                )
              : laid !== null
                ? laid.rows.map(row => (
                    <Box key={`row-${row[0]!.key}`}>
                      {row.map(one =>
                        one.press === null ? (
                          <Box key={`${shownAs}-${one.key}`}>{picture(one)}</Box>
                        ) : (
                          <Button
                            key={`${shownAs}-${one.key}`}
                            plain
                            label={one.label}
                            onPress={() => update($, selected, was => (was === one.press ? null : one.press))}
                          >
                            {picture(one)}
                          </Button>
                        ),
                      )}
                    </Box>
                  ))
                : whole.parts.map(one => (
                  <Button
                    key={`road-${one.key}`}
                    plain
                    label={one.label}
                    onPress={() => update($, selected, was => (was === one.key ? null : one.key))}
                  >
                    {picture(one)}
                  </Button>
                ))}
          </Box>
          <Text dimColor>{near !== null ? t.focusHint : wall !== null ? t.wallHint : chart !== null ? t.chartHint : metro !== null ? t.metroHint : t.graphHint}</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="md">
        {head}
        {isGraph && <Text dimColor>{t.noGraph}</Text>}
        <Box flexDirection="column">{await tree(null, 0)}</Box>
        {!item && <Text dimColor>{t.pick}</Text>}
        {!isGraph && decided}
      </Box>
    )
    })()

    pane = { stamp, tree }

    return tree
  })
}
