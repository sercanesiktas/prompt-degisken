# prompt-degisken

Prompt şablonlarındaki değişkenleri bulan ve dolduran küçük bir kütüphane. Hazır prompt koleksiyonlarında yaygın olan üç yazımı tanır: `${ad:varsayılan}`, `{argument name="ad" default="değer"}` ve `{{ad}}`. TypeScript ile yazılmıştır, çalışma zamanı bağımlılığı yoktur.

Bu yazımlar bir şablon motoru standardı değildir, koleksiyonlardan koleksiyona farklıdır. Gerçek veride kaçışlı tırnaklar, iç içe şablonlar ve bozuk etiketler çıkar. Bu kütüphane bunları gerçek bir prompt veri setinde (17.086 prompt) sınanarak yazılmıştır.

## Kurulum

Paket henüz npm'e yayımlanmamıştır.

```bash
git clone https://github.com/sercanesiktas/prompt-degisken.git
cd prompt-degisken
npm install
npm run build
```

Node.js 18 veya üzeri gerekir.

## Kullanım

```ts
import { bul, adlar, doldur } from 'prompt-degisken';

const sablon = 'A ${renk:red} car in {argument name="city" default="Rome"}, for {{musteri}}';

adlar(sablon);
// ['renk', 'city', 'musteri']

doldur(sablon, { city: 'Paris', musteri: 'Ali' });
// { metin: 'A red car in Paris, for Ali', doldurulan: ['renk', 'city', 'musteri'], eksik: [] }
```

`bul(metin)` her değişken için biçimi, adı, varsayılan değeri, metindeki konumunu ve ham halini döner:

```ts
bul('${ton:resmi|samimi}');
// [{ bicim: 'dolar', ad: 'ton', varsayilan: 'resmi|samimi', secenekler: ['resmi', 'samimi'],
//    ham: '${ton:resmi|samimi}', baslangic: 0, bitis: 19 }]
```

### Yazımlar

| Yazım | Örnek | Ad | Varsayılan |
|---|---|---|---|
| `${ad}` | `${isim}` | `isim` | yok |
| `${ad:varsayılan}` | `${ton:resmi}` | `ton` | `resmi` |
| `{argument name="ad" default="değer"}` | `{argument name="city" default="Rome"}` | `city` | `Rome` |
| `{{ad}}` | `{{ musteri }}` | `musteri` | yok |

`${...}` içinde ad, ilk iki noktaya kadardır: `${Aspect Ratio: 16:9}` için ad `Aspect Ratio`, varsayılan `16:9`. Kaçışlı tırnak biçimi (`name=\"x\" default=\"y\"`) da tanınır.

### Doldurma

Bir değişkenin değeri şu sırayla belirlenir: verdiğin değer, sonra varsayılan, sonra `eksik` seçeneği.

| Seçenek | Varsayılan | Açıklama |
|---|---|---|
| `varsayilanKullan` | `true` | Değer yoksa varsayılanı yaz. |
| `ilkSecenek` | `false` | Varsayılan `a \| b` biçimindeyse ilk seçeneği yaz. |
| `eksik` | `'birak'` | Değeri ve varsayılanı olmayan değişken: `'birak'` olduğu gibi bırakır, `'bos'` boş metin yazar, `'hata'` `EksikDegiskenHatasi` atar. |
| `icIce` | `true` | Varsayılan değerin içindeki değişkenleri de doldur. |
| `maksDerinlik` | `5` | İç içe doldurmanın üst sınırı. |

Doldurma yalnızca değişkenlerin kapladığı aralığı değiştirir, metnin geri kalanına dokunmaz. Senin verdiğin değerler olduğu gibi yazılır, içleri yeniden taranmaz. Varsayılandan gelen değerler ise taranır, çünkü gerçek veride bir değişkenin varsayılanı başka değişkenler içeren bir şablon olabiliyor.

## Gerçek veride ölçüm

[HayalAI](https://github.com/sercanesiktas/hayalai) veri setinin 17.086 promptunda (`olcum/hayalai.mjs`):

| | |
|---|---:|
| Değişken içeren prompt | 8.318 |
| `${...}` değişkeni | 2.365 |
| `{argument ...}` değişkeni | 16.414 |
| `{{...}}` değişkeni | 172 |
| Varsayılanı olan / olmayan | 17.165 / 1.786 |
| Kaçışlı tırnaklı `{argument}` | 432 |
| Çözümlenemeyen (kapanışı bozuk) etiket içeren prompt | 3 |

Aynı çalıştırmada şu değişmezler tüm promptlarda denetlenir ve hiçbiri ihlal edilmez:

- Bulunan değişkenlerin aralıkları çakışmaz ve sıralıdır.
- Hiçbir şey doldurulmuyorsa (`varsayilanKullan: false`) metin birebir aynı kalır.
- Bozuk etiketi olmayan ve bütün değişkenlerin varsayılanı olan her promptta, varsayılanlarla doldurunca `${...}` ya da `{argument ...}` kalmaz.

Çalıştırmak için:

```bash
npm run build
node olcum/hayalai.mjs /yol/prompts.csv
```

Ölçüm yazılırken gerçek veri üç köşe durumu ortaya çıkardı ve bunlar testlerde sabitlendi: iç içe `{argument}` etiketleri, `${${ad:değer}}` ve `{{argument ...}}` gibi çift sarılmış değişkenler, ve değeri `}` ya da `{{YEAR}}` içeren varsayılanlar.

## Sınırlar

- **`|` belirsizdir.** `${ton:resmi|samimi}` yazımının bir seçenek listesi mi yoksa harfi harfine varsayılan mı olduğunu kaynak biçim söylemiyor (veri setinde yalnızca 18 değişkende geçiyor). Bu yüzden varsayılan harfi harfine kullanılır, `secenekler` alanı ve `ilkSecenek` bir ipucu olarak sunulur.
- **Bu bir şablon motoru değildir.** Koşul, döngü, filtre ya da kaçış sözdizimi yoktur. Yalnızca "değişken bul, yerine değer yaz" yapar.
- **Bozuk etiketler çözümlenmez.** Kapanışı bozuk yazılmış bir `{argument ...}` (örneğin `default="..."}` yerine `default="...}"`) değişken sayılmaz ve metinde olduğu gibi kalır.
- **Tırnak belirsizliği.** Kaçışsız tırnak içeren uzun varsayılanlarda etiketin sonu tırnak ve `}` kalıbıyla aranır. Değerin içinde de aynı kalıp varsa etiket erken kapanmış sayılabilir.
- **Tek geçiş.** `doldur` varsayılan değerleri sınırlı derinlikte yeniden tarar, ama kullanıcı değerlerinde bunu yapmaz. Çıktıda kalan bir `{{ad}}` ikinci bir çağrıyla doldurulabilir.

## Test

```bash
npm test
```

## Lisans

MIT, bkz. [LICENSE](LICENSE).
