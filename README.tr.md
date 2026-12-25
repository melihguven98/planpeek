<p align="center"><img src=".claude-plugin/icon.png" alt="planpeek" width="128"></p>

# planpeek

[English](README.md) | **Türkçe**

![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue) ![Sürüm](https://img.shields.io/badge/s%C3%BCr%C3%BCm-0.2.0-informational)

Planı sohbetin yanında tutan bir Claude Code modu. Claude “A13 maddesini uygulayayım mı?” diye sorduğunda panel planı açar ve A13'ü yerinde çerçeveyle gösterir: ne olduğu, durumu, önce bitmesi gerekenler ve onu bekleyenler. İstediğiniz an `/plan-peek` yazarak kendiniz de açabilirsiniz.

## Gereksinimler

- Claude Code **2.1.353 ya da sonrası**. `claude --version` ile bakılır.
- Panel, Claude masaüstü uygulamasında (Code sekmesi), VS Code'da ve terminalde çizilir. Terminal resim çizemez; grafiği çizmek yerine planı listeler.

## Kurulum

Bir Claude Code oturumunda şu iki satırı yazın:

```
/plugin marketplace add melihguvendev/planpeek
```

```
/plugin install planpeek@planpeek
```

Sonra açık olan oturuma yükleyin:

```
/reload-plugins
```

Bu kadar. Çalıştığını görmek için `/plan-peek` yazın.

<details>
<summary>Terminalden kurmak isterseniz</summary>

```bash
claude plugin marketplace add melihguvendev/planpeek
claude plugin install planpeek@planpeek
```

</details>

Paneli Türkçe yapmak için aşağıdaki [Ayarlar](#ayarlar) bölümüne bakın.

## Kullanım

Bir şey yapmanız gerekmez: Claude bir maddeyi sorduğunda panel kendiliğinden açılır; o maddenin kısa kartı sorunun üstünde ve cevabın altında görünür. Bütün bir faz sorulduğunda (“Faz 1'e başlayayım mı?”) kart kaçıncı faz olduğunu, ilerlemesini ve başlamaya hazır olup olmadığını söyler; panel kapsadığı her şeyi listeler.

Kendiniz açmak için:

| İstediğiniz | Yazın | Ya da basın |
| --- | --- | --- |
| Planın tamamı | `/plan-peek` | **Liste** sekmesi |
| Tek madde, hangi plandaysa orada | `/plan-peek A13` | listedeki madde |
| Planın grafiği | `/plan-peek grafik` | **Grafik** sekmesi |
| Plan dosyasının yazıldığı hâli | `/plan-peek ham` | **Ham metin** sekmesi |
| Bulunan bütün planlar | `/plan-peek planlar` | **Planlar** sekmesi |
| O listedeki ikinci plan | `/plan-peek planlar 2` | listedeki plan |

Plan dosyalarına yabancıysanız [kullanım rehberi](docs/guide.tr.md) her sekmeyi ve çizimi adım adım anlatır.

## Ne görürsünüz

Panelde altı sekme vardır. Projede plan varken mesaj kutusunun üstündeki bir satır planın ne kadar ilerlediğini gösterir ve **Planı aç** düğmesini taşır; panel tek basış uzaktadır.

- **Planlar**: bulunan bütün plan dosyaları, iki grupta. **Bu proje**, projenin kendi planlarıdır. **Genel**, bir alt klasördeki başka projelerin planları ve Claude Code'un kendi plan klasörüdür (`~/.claude/plans`); siz basmadıkça açılmazlar. Her satırda planın başlığı, yolu ve ilerlemesi yazar.
- **Sade**: plana bir bakışta. Planın ne kurduğunu söyleyen tek cümle, ardından fazlar; her birinin altında ne işe yaradığını anlatan birkaç kelime. Bir faza basınca maddeleri açılır, her madde birkaç kelimelik tek satırdır; planın geldiği faz açık gelir. Bir maddeye basınca altında birkaç cümlelik açıklaması açılır: ne yaptığı ve planın buna neden ihtiyaç duyduğu; dayandığı madde ya da karar adıyla, numarası parantez içinde anılır. Satırları, sekmeyi ilk açtığınızda küçük bir model yazar; saklanır ve yalnızca başlığı değişen madde yeniden yazılır. Bütün satırlar yazılınca sekmede **✓ Özetlendi** yazar; eksik varsa **Özetle** düğmesi çıkar.
- **Kararlar**: planda bir karar tablosu varsa Liste ve Sade sekmelerinin sonunda yer alır: her kararın konusu, planın önerisi ve etkilediği maddeler.
- **Liste**: plan, fazlar ve maddeler ağacı olarak. İşaretler: ✓ bitti, ◐ sürüyor, ○ başlanmadı. Bir maddeye basınca olduğu yerde çerçeve içinde açılır: durumu, neyi beklediği, onu neyin beklediği ve tam metni. Bir faza basınca çerçeve kaçıncı faz olduğunu, ilerlemesini, başlamaya hazır olup olmadığını, kapsadığı maddeleri, faz dışında beklediklerini ve bitince neyin açılacağını gösterir. **Sade anlat**, maddeyi sade bir dille yeniden yazar. Altında üç hazır soru (**Neden gerekli?**, **Neyi bekliyor, neden?**, **Bitince ne değişir?**) ve kendi kısa sorunuzu yazacağınız bir alan vardır; cevaplar panelde kalır, konuşmaya eklenmez.
- **Grafik**: planın çizimi; listede bir bakışta görülmeyeni göstermek için. **Odak** tek bir maddeyi ve çevresini gösterir: neyi beklediğini, hangi karara bağlı olduğunu ve o bitmeden nelerin başlayamayacağını; bir karta basınca o maddeye geçersiniz, mavi karta basınca tam metni açılır. **Metro** planın tamamını gösterir: her faz bir hat, her madde bir durak; bir durağa basınca neyi açtığını gösteren bir yol çizilir. **Yol** fazları ve maddeleri yukarıdan aşağı sıralar, şimdi başlanabilecek olanları işaretler. **Diğer** altında iki çizim daha vardır: **Duvar** ve **Çizelge**. **−** ve **+** çizimi küçültür ve büyütür.
- **Ham metin**: plan dosyasının yazıldığı hâli.
- **Rehber**: [kullanım rehberi](docs/guide.tr.md), panelin içinde. `/plan-peek rehber` de açar.

Plan sohbetin içine de yazılır (`/plan-peek` yazar, `/plan-peek grafik` çizer); böylece oturumu telefondan ya da başka bir bilgisayardan izlerken, yan panelin çizilmediği yerde de çalışır.

## Plan nasıl bulunur ve okunur

- **Nerede**: projedeki `docs/plans`, `plans`, `.claude/plans` klasörleri ve adı plan gibi olan Markdown dosyaları (`plan`, `roadmap`, `faz`…). Claude'un oturum sırasında yazdığı plan da yakalanır. Bunlardan numaralı maddesi olan en yenisi önce açılır.
- **Maddelerin** bir numarası olmalıdır: `FAZ 0`, `Adım 3`, `A13`, `T-12`; başlık, liste satırı ya da tablo satırı olarak.
- **Durum**: `- [x]`, `- [ ]`, `- [~]`, ✅, 🚧, ya da `Durum: tamamlandı` satırı.
- **Bağlantılar**: `Bağımlı: A12`, `Depends on: A12`, `Requires: A11`, `Blocked by: A9` gibi bir satır.
- **Numaralı maddesi olmayan plan** başlıklarından okunur: her bölüm bir faz, altındaki küçük başlıklar (yoksa liste satırları) maddeler olur ve `1`, `1.1`, `1.2`… diye numaralanır. Bütün sekmeler bu planlarda çalışır. Hiç bölümü olmayan dosya da açılır: metnin tamamı gösterilir.

## Ayarlar

`/plugin` yazın, planpeek'i seçin ve **Configure**'a basın.

| Ayar | Değerler | Ne yapar |
| --- | --- | --- |
| **Language** | `en` (varsayılan), `tr` | Panelin dili. |
| **Plan format** | `free` (varsayılan), `structured` | `free`, planı Claude nasıl yazdıysa öyle okur. `structured`, ayrıca Claude'dan planı tek biçimde yazmasını ister (numaralı fazlar, her madde için kimlikli bir onay kutusu satırı, `Depends on:` satırı); durum ve bağlantılar böylece güvenilir olur. Projenize kural eklemeniz gerekmez. |
| **Plan row above the prompt** | `on` (varsayılan), `off` | `on`, mesaj kutusunun üstünde planın ilerlemesini ve **Planı aç** düğmesini gösteren tek satırı açar. `off` gizler. |

## Güncelleme ve kaldırma

Anthropic'in kendisine ait olmayan bir market kendiliğinden güncellenmez.

```bash
claude plugin marketplace update planpeek
claude plugin update planpeek@planpeek
```

```bash
claude plugin uninstall planpeek@planpeek
claude plugin marketplace remove planpeek
```

Açık bir oturum varsa ardından `/reload-plugins` çalıştırın.

## Sorun giderme

- **`/plan-peek` önerilmiyor.** `/reload-plugins` çalıştırın ve `claude --version` çıktısının 2.1.353 ya da sonrası olduğuna bakın.
- **“Bu projede plan dosyası bulunamadı.”** Projede, yukarıda sayılan yerlerde plan yok. Başka yerde ne bulunduğunu görmek için **Planlar** sekmesini açın, ya da Claude'a planı `docs/plans/` altına yazdırın.
- **“Bu planda numaralı madde yok.”** Maddelerin kimliği yok. **Plan format** ayarını `structured` yapın ya da maddeleri numaralayın.
- **Bir şeye bastıktan sonra fare tekerleği paneli kaydırmıyor** (Claude masaüstü uygulaması, 2.1.353'te görüldü). Kaydırma çubuğunu sürükleyin ya da Esc'e basın; tekerlek yeniden çalışır. Sorun uygulamadan kaynaklanır, planpeek'ten değil.
- **Grafik çizilmiyor.** Terminal çizemez; masaüstü uygulamasını ya da VS Code'u kullanın.

## Gizlilik

- planpeek, projenizdeki ve `~/.claude/plans` içindeki Markdown plan dosyalarını **okur**. Dosya yazmaz, program çalıştırmaz.
- **Kendi başına ağa çıkmaz.** Bilgisayarınızdan iki şey çıkar; ikisi de kendi Claude Code oturumunuz üzerinden küçük bir Claude modeline, herhangi bir mesaj gibi gider. **Sade** sekmesini açtığınızda plandaki maddelerin ve kararların başlıkları ile her maddenin metninin ilk satırları, kısaltılmak üzere bir kez gönderilir. Ayrıca **Sade anlat**'a ya da hazır sorulardan birine bastığınızda, ya da bir madde hakkında kendi sorunuzu gönderdiğinizde, o maddenin metni, bağlı olduğu maddelerin ve kararın başlıkları ve sorunuz, kendi Claude Code oturumunuz üzerinden küçük bir Claude modeline gönderilir; herhangi bir mesaj gibi. Basmadıkça ya da sormadıkça hiçbir şey gönderilmez.
- Bir mod, oturumunuzun erişimiyle çalışır. Kurmadan önce bu modun neye bağlandığını ve neyi çağırdığını `claude plugin validate` ile görebilirsiniz.

## Geliştirme

Derleme adımı yoktur: Claude Code, TypeScript'i olduğu gibi yükler.

```bash
git clone https://github.com/melihguvendev/planpeek
cd planpeek
```

Claude Code'u mod klasörden yüklenmiş olarak başlatın. Bir dosyayı değiştirdiğinizde kendiliğinden yeniden yüklenir:

```bash
claude --plugin-dir .
```

Manifesti ve modülün neye bağlandığını denetleyin, sonra testleri çalıştırın:

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

Tip denetimi, Claude Code modu en az bir kez yükledikten sonra (tipleri `.claude-plugin/types/` altına o yazar):

```bash
npx -p typescript tsc -p .
```

Ne nerede:

| Dosya | İçinde ne var |
| --- | --- |
| `.claude-plugin/plugin.json` | Manifest: ad, sürüm, iki ayar. |
| `hooks/plan.ts` | Planı okuma (maddeler, durum, bağlantılar) ve yol haritasını çizme. Motor çağrısı yok: düz fonksiyonlar. |
| `hooks/register.tsx` | Claude Code'a dokunan her şey: plan dosyalarını bulma, `/plan-peek` komutu, panel, kartlar. Paneldeki bütün yazılar `WORDS` içinde, İngilizce ve Türkçe. |
| `types/index.d.ts` | Modun tuttuğu değerlerin biçimi. |
| `tests/plan.test.tsx` | Testler. |

## Katkı

Sorun bildirimleri ve değişiklik istekleri memnuniyetle karşılanır.

- Bir düzeltmeden büyük her şey için önce bir sorun kaydı açın; fikir, kod yazılmadan önce konuşulsun.
- Her istekte tek değişiklik olsun ve o değişiklik olmadan başarısız olan bir test içersin.
- `claude plugin test .` ve `claude plugin validate .` geçsin.
- Panele eklenen her yazı `WORDS` içine iki dilde girsin.
- Kullanıcının görebildiği bir değişiklik hem `README.md` hem `README.tr.md` içinde anlatılsın.

## Yazar

[Melih Güven](https://github.com/melihguvendev) tarafından yapıldı ve sürdürülüyor. İlk yayın: Aralık 2026.

## Lisans

[MIT](LICENSE) © 2026 Melih Güven. Kopyalar ve çatallar bu bildirimi korumak zorundadır.
