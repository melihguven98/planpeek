# planpeek nasıl kullanılır

[English](guide.md) | **Türkçe**

Plan, Claude'un yapılacak işleri sıraladığı bir metin dosyasıdır. **Fazlara** (`FAZ 1` gibi büyük bölümler) ve **maddelere** (tek tek işler) ayrılır. Her maddenin `A1` ya da `B4` gibi kısa bir numarası vardır. planpeek bu dosyayı sohbetin yanındaki bir panelde gösterir; böylece “B4'ü yapayım mı?” sorusuna cevap vermeden önce B4'ün ne olduğunu görürsünüz.

Bu rehberdeki `B4` yalnızca bir örnektir. Siz kendi planınızdaki numaraları kullanın.

## Hızlı başlangıç

1. Sohbete `/plan-peek` yazın. Panel, planınızla birlikte açılır.
2. **Liste** sekmesinde bir maddeye basın. Durumu ve tam metniyle bir çerçeve içinde açılır.
3. Metin ağır geldiyse çerçevedeki **Sade anlat** düğmesine basın.
4. Maddeden önce ve sonra ne geldiğini görmek için **Grafik** sekmesine basın.
5. Claude bir maddeyi sorduğunda panel o maddede kendiliğinden açılır. Okuyun, cevabınızı sohbete yazın.

## Paneli kendiniz açmak

| Görmek istediğiniz | Yazın |
| --- | --- |
| Planın tamamı | `/plan-peek` |
| Tek bir madde | `/plan-peek B4` |
| Bir faz | `/plan-peek FAZ 1` |
| Çizim | `/plan-peek grafik` (`graph` da olur) |
| Dosyanın yazıldığı hâli | `/plan-peek ham` |
| Bulunan bütün planlar | `/plan-peek planlar` |
| O listedeki ikinci plan | `/plan-peek planlar 2` |
| Bu rehber, panelin içinde | `/plan-peek rehber` (ya da **Rehber** sekmesi) |

Fazın adını planda nasıl geçiyorsa öyle yazın: planda `PHASE 1` yazıyorsa `/plan-peek PHASE 1`.

## Planlar sekmesi

Başka bir plana geçmek için **Planlar** sekmesini açın ve planın başlığına basın.

- **Bu proje**: içinde bulunduğunuz projenin planları.
- **Genel**: başka proje klasörlerindeki ve Claude'un kendi plan klasöründeki planlar.
- Her satırda kaç maddenin bittiği yazar. Baktığınız planın yanında **şu an açık** yazar.

## Sade sekmesi

Planın tamamını bir bakışta görmek içindir. En üstte, planın ne kurduğunu söyleyen tek cümle durur. Altında fazlar sıralanır; her birinin altında ne işe yaradığını anlatan birkaç kelime vardır.

- **Bir fazın maddelerini görmek için** faza basın. Her madde birkaç kelimelik tek satırdır. Planın geldiği faz açık gelir; kapatmak için faza yeniden basın.
- Satırları, sekmeyi ilk açtığınızda küçük bir model yazar. Birkaç saniye sürer; sonra saklanır.
- Bir maddeyi işaretlemek ya da altına not düşmek hiçbir şeyi yeniden yazdırmaz. Yalnızca başlığı değişen madde yeni satır alır.
- Sekmelerin altında durumu yazar: bütün satırlar yazıldıysa **✓ Özetlendi**, satırı olmayan madde varsa **Özetle** düğmesi.
- **Bir madde hakkında biraz daha okumak için** satırına basın. Altında birkaç cümle açılır: madde ne yapıyor ve plan buna neden ihtiyaç duyuyor. Dayandığı madde ya da karar adıyla anılır, numarası parantez içinde durur; örneğin “işlem sırası kararı (K1)”. Yeniden basınca kapanır.
- **Maddenin kendi metnini okumak için** **Listede aç** düğmesine basın. Madde, bağlantıları ve sorularıyla birlikte **Liste** sekmesinde açılır.
- Satırlar ve açıklamalar küçük bir modelin kısa okumasıdır, planın kendisi değildir. Maddenin nasıl doğrulanacağını içermezler. Önemli yerde maddenin kendi metnini okuyun.

## Liste sekmesi

Bir maddeyi okumak için satırına basın. Plandaki yerinde, çerçeve içinde açılır.

- Maddenin başındaki işaret durumunu gösterir: ✓ **Tamamlandı**, ◐ **Sürüyor**, ○ **Bekliyor** (henüz başlanmadı).
- Satırın sonundaki ok, örneğin `← A3`, o maddenin A3'ü beklediğini söyler.
- **Önce bunlar bitmeli** maddenin beklediklerini, **Bunu bekleyenler** ise onu bekleyen maddeleri sıralar. Birine basınca ona geçersiniz.
- **Dikkat** ile başlayan satır, maddenin beklediği bir işin henüz bitmediğini haber verir.

Bir fazın bütününü görmek için faz satırına basın. Çerçevede kapsadığı maddeler ve başlamaya hazır olup olmadığı yazar.

Çerçeveyi kapatmak için **Kapat**'a basın.

### Kararlar

Planda bir karar tablosu varsa (K1, K2 gibi satırlar), **Liste** ve **Sade** sekmelerinin en altında **Kararlar** başlığı çıkar. Kapalı gelir; açmak için başlığa basın. Her karar için konusu, planın önerisi ve etkilediği maddeler yazar. Etkilediği bir maddenin numarasına basınca o maddeye geçersiniz. Bir açıklamada “işlem sırası kararı (K1)” gibi bir gönderme görürseniz karşılığı buradadır.

## Grafik sekmesi

Grafik sekmesi planı çizer. Hangi çizimi istediğinizi üstten seçin: **Odak**, **Metro**, **Yol** ya da **Diğer**. **−** ve **+** düğmeleri çizimi küçültür ve büyütür.

| Renk | Anlamı |
| --- | --- |
| Yeşil | Bitti |
| Turuncuya çalan sarı | Sürüyor |
| Gri | Başlanmadı |
| Mavi | Baktığınız madde |
| Mor | Ona bağlı olan maddeler |
| Pembe | Bir karar |

### Odak: tek bir madde ve çevresi

“Bu maddeye başlanabilir mi, bitmezse neler bekler?” sorusunun cevabı buradadır. Yukarıdan aşağı okunur.

- **Ortadaki mavi kart** baktığınız maddedir. Maddeyi siz ya da Claude seçtiyse üstünde **ŞİMDİ SORULAN** yazar. Seçili madde yoksa planın geldiği madde gösterilir ve üstünde **SIRADAKİ** yazar.
- **Üstteki kartlar** maddenin beklediği işlerdir; “Bundan önce ne bitmeli?” başlığı altında dururlar. Burada yeşil kenar bitmiş, sarı kenar henüz bitmemiş demektir.
- **Pembe kart** maddenin bağlı olduğu karardır. Yalnızca okumak içindir, basınca bir şey olmaz.
- **Alttaki kartlar** bu madde bitmeden başlayamayan maddelerdir. Daha aşağıdaki küçük kartlar, onların ardından sırası gelenlerdir.

Nereye basmalı:

- **Başka bir maddeye geçmek için** üstteki ya da alttaki, **buna geç ›** yazan bir karta basın. O madde mavi kart olur, çizim onun çevresine göre değişir.
- **Uzaktaki bir maddeye atlamak için** en üstteki faz şeridinde bir faza basın; o fazın madde numaraları açılır, istediğinize basın. Aynı faza yeniden basınca numaralar kapanır.
- **Geri dönmek için** çizimin üstündeki düğmeye basın; örneğin **‹ B4 maddesine dön**.
- **Tam metni okumak için** **tam metni aç ›** yazan mavi karta basın. Madde **Liste** sekmesinde açılır.

### Metro: planın tamamı bir arada

“Bu madde planın neresinde duruyor?” sorusu için Metro'ya bakın. Her faz bir hat, her madde o hattaki bir duraktır.

- **Bir durağın neyin önünü açtığını görmek için** durağa basın. Ona bağlı duraklar mor halkayla işaretlenir; mor bir yol da sonraki fazlardaki duraklara iner.
- **Düz halka**: o durak, bastığınız durağı doğrudan bekler.
- **Kesik halka**: o durak, düz halkalıların ardından gelir; yani dolaylı olarak bekler.
- **İşaretleri kaldırmak için** aynı durağa yeniden basın.

Çizimle birlikte gelen kart aynı şeyi yazıyla da söyler: durağın neyi beklediğini ve o yapılmadan hangi duraklara geçilemeyeceğini.

### Yol: plan yukarıdan aşağı

Fazlar ve maddeler yukarıdan aşağı sıralanır, şimdi başlanabilecek olanlarda **SIRADA** yazar. Bir maddeye basınca bekledikleri **ÖNCE**, onu bekleyenler **SONRA** diye işaretlenir; yeniden basınca işaretler kalkar.

### Diğer: iki çizim daha

Bunları görmek için **Diğer**'e basın. İkisinde de bir maddeye basınca bağlantıları işaretlenir, yeniden basınca işaretler kalkar.

- **Duvar:** her madde bir tuğladır, ilk faz en alttadır.
  Bir tuğla eksik kalırsa nelerin örülemeyeceğini gösterir.
- **Çizelge:** maddeler, yapılabilecekleri en erken sıraya göre soldan sağa dizilir; tarih göstermez.
  Aynı sütundaki maddeler yan yana yürüyebilir.

## Ham metin sekmesi

Plan dosyasını yazıldığı gibi görmek için **Ham metin** sekmesini açın. Burada hiçbir şey kısaltılmaz, yeri değiştirilmez.

## Bir madde hakkında soru sormak

Maddeyi **Liste** sekmesinde açın. Çerçevenin altında şunları yapabilirsiniz:

- **Hazır bir soru sormak:** **Neden gerekli?**, **Neyi bekliyor, neden?** ya da **Bitince ne değişir?** düğmesine basın.
- **Kendi sorunuzu sormak:** metin alanına kısa bir soru yazın ve Enter'a basın.
- **Daha sade bir anlatım istemek:** **Sade anlat**'a basın.

Sorunuza ne olur:

- Cevabı küçük ve ayrı bir Claude modeli verir. Yalnızca o maddeyi ve ona bağlı olanları görür; konuşmanızı da kodunuzu da görmez.
- Cevap panelde kalır, ana konuşmaya eklenmez. Sohbetteki Claude bu soruyu sorduğunuzu bilmez.
- Planı değiştirmek ya da bir maddeyi onaylamak için sohbete, Claude'a yazın.

## Bir sorun çıkarsa

- **Panelde bir şeye bastıktan sonra fare tekerleği kaydırmıyor.** Kaydırma çubuğunu sürükleyin ya da Esc'e basın.
- **“Bu projede plan dosyası bulunamadı.”** Claude'dan bir plan yazmasını isteyin ya da **Planlar** sekmesine bakın.
- **“Buradaki hiçbir planda … diye bir madde yok.”** Numarayı **Liste** sekmesinden kontrol edin; planda başka türlü yazılmış olabilir.
- **Yanlış plan açık.** **Planlar** sekmesinde doğru olana basın.
- **Grafik çizilmiyor.** Terminal çizim yapamaz, yerine listeyi gösterir. Masaüstü uygulamasını ya da VS Code'u kullanın.
- **Cevap alınamadı.** Düğmeye yeniden basın ya da soruyu yeniden sorun.
- **Panel yanlış dilde.** `/plugin` yazın, planpeek'i seçin, **Configure**'a basın ve **Language** ayarını `tr` ya da `en` yapın.
