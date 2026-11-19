export type Bicim = 'dolar' | 'argument' | 'mustache';

export interface Degisken {
  bicim: Bicim;
  /** Değişken adı, kenar boşlukları kırpılmış. */
  ad: string;
  /** Varsayılan değer. Yoksa tanımsız. Boş varsayılan ("") boş metin olarak gelir. */
  varsayilan?: string;
  /**
   * Varsayılan değer `|` içeriyorsa bölünmüş hali (`Sıcak | Soğuk` → `['Sıcak', 'Soğuk']`).
   * Bunun bir seçenek listesi mi yoksa harfi harfine varsayılan mı olduğu kaynak biçimde belirsiz,
   * bkz. README. Bu alan yalnızca bir ipucudur.
   */
  secenekler?: string[];
  /** Metindeki ham hali. */
  ham: string;
  baslangic: number;
  bitis: number;
}

// {argument name="ad" default="değer"}  ya da  {argument name=\"ad\" default=\"değer\"} (kaçışlı tırnak).
// Varsayılan değerin içinde } ve başka {argument ...} etiketleri olabilir; bu yüzden regex yerine tarayıcı kullanılır.
const ARGUMENT_BASI = /\{argument\s+name=(\\?")/g;
// ${ad}  ya da  ${ad:varsayılan}. Varsayılan ilk iki noktadan sonrasıdır ("Aspect Ratio: 16:9" → ad "Aspect Ratio", varsayılan "16:9").
const DOLAR = /\$\{([^{}]*)\}/g;
// {{ad}}
const MUSTACHE = /\{\{\s*([^{}]*?)\s*\}\}/g;


interface ArgumentEtiketi {
  ad: string;
  varsayilan?: string;
  baslangic: number;
  bitis: number;
}

/**
 * {argument name="..." default="..."} etiketlerini bulur. Varsayılan değerin içinde başka argument etiketleri
 * varsa bunları sayarak doğru kapanışı bulur. Kapanışı bulunamayan (bozuk) etiketler atlanır.
 */
function argumentleriTara(metin: string): ArgumentEtiketi[] {
  const sonuc: ArgumentEtiketi[] = [];
  let ileri = 0;

  for (const m of metin.matchAll(ARGUMENT_BASI)) {
    const bas = m.index!;
    if (bas < ileri) continue; // önceki etiketin (varsayılanının) içinde
    const tirnak = m[1];

    const adBas = bas + m[0].length;
    const adSon = metin.indexOf(tirnak, adBas);
    if (adSon === -1) continue;
    const ad = metin.slice(adBas, adSon);

    let konum = adSon + tirnak.length;
    const bosluk = /^\s*/.exec(metin.slice(konum))![0].length;
    const sonrasi = metin.slice(konum + bosluk);

    if (sonrasi.startsWith('}')) {
      sonuc.push({ ad, baslangic: bas, bitis: konum + bosluk + 1 });
      ileri = konum + bosluk + 1;
      continue;
    }

    const varsayilanAnahtari = `default=${tirnak}`;
    if (!sonrasi.startsWith(varsayilanAnahtari)) continue;
    const degerBas = konum + bosluk + varsayilanAnahtari.length;

    // değerin sonunu bul: tırnak + boşluk + } kapanıştır, iç içe açılan etiketler sayılır
    let derinlik = 0;
    let i = degerBas;
    let bitis = -1;
    while (i < metin.length) {
      if (metin.startsWith('{argument', i) && /^\{argument\s+name=/.test(metin.slice(i, i + 32))) {
        derinlik++;
        i += 9;
        continue;
      }
      if (metin.startsWith(tirnak, i)) {
        const kapanis = /^\s*\}/.exec(metin.slice(i + tirnak.length));
        if (kapanis) {
          if (derinlik === 0) {
            bitis = i + tirnak.length + kapanis[0].length;
            sonuc.push({ ad, varsayilan: metin.slice(degerBas, i), baslangic: bas, bitis });
            break;
          }
          derinlik--;
          i += tirnak.length + kapanis[0].length;
          continue;
        }
      }
      i++;
    }
    if (bitis !== -1) ileri = bitis;
  }
  return sonuc;
}

function secenekleriAyir(deger: string): string[] | undefined {
  if (!deger.includes('|')) return undefined;
  const parcalar = deger.split('|').map((s) => s.trim()).filter((s) => s !== '');
  return parcalar.length > 1 ? parcalar : undefined;
}

/** Metindeki bütün değişkenleri, metindeki sırayla döner. */
export function bul(metin: string): Degisken[] {
  const bulunanlar: Degisken[] = [];
  const kapsanan: [number, number][] = [];
  // yeni bir aday, daha önce bulunan herhangi bir değişkenle kesişiyorsa atlanır
  const icinde = (bas: number, bit: number) => kapsanan.some(([a, b]) => bas < b && bit > a);

  // önce argument: varsayılan değeri içinde {{...}} ya da iç içe {argument ...} olabilir, onlar ayrıca değişken sayılmaz
  for (const e0 of argumentleriTara(metin)) {
    // {{argument ...}}: dıştaki süslü parantezler de değişkenin parçası sayılır
    const sarili = metin[e0.baslangic - 1] === '{' && metin[e0.bitis] === '}';
    const e = sarili ? { ...e0, baslangic: e0.baslangic - 1, bitis: e0.bitis + 1 } : e0;
    bulunanlar.push({
      bicim: 'argument',
      ad: e.ad.trim(),
      varsayilan: e.varsayilan,
      secenekler: e.varsayilan !== undefined ? secenekleriAyir(e.varsayilan) : undefined,
      ham: metin.slice(e.baslangic, e.bitis),
      baslangic: e.baslangic,
      bitis: e.bitis,
    });
    kapsanan.push([e.baslangic, e.bitis]);
  }

  for (const m of metin.matchAll(DOLAR)) {
    let bas = m.index!;
    let bit = bas + m[0].length;
    if (icinde(bas, bit)) continue;
    // ${${ad:varsayılan}}: çift sarılmış değişken tek değişken sayılır
    if (metin.slice(bas - 2, bas) === '${' && metin[bit] === '}' && !icinde(bas - 2, bit + 1)) {
      bas -= 2;
      bit += 1;
    }
    const icerik = m[1];
    const ayrac = icerik.indexOf(':');
    const ad = (ayrac === -1 ? icerik : icerik.slice(0, ayrac)).trim();
    if (ad === '') continue;
    const varsayilan = ayrac === -1 ? undefined : icerik.slice(ayrac + 1).trim();
    bulunanlar.push({
      bicim: 'dolar',
      ad,
      varsayilan,
      secenekler: varsayilan !== undefined ? secenekleriAyir(varsayilan) : undefined,
      ham: metin.slice(bas, bit),
      baslangic: bas,
      bitis: bit,
    });
    kapsanan.push([bas, bit]);
  }

  for (const m of metin.matchAll(MUSTACHE)) {
    const bas = m.index!;
    const bit = bas + m[0].length;
    if (icinde(bas, bit) || m[1] === '') continue;
    bulunanlar.push({ bicim: 'mustache', ad: m[1], ham: m[0], baslangic: bas, bitis: bit });
    kapsanan.push([bas, bit]);
  }

  return bulunanlar.sort((a, b) => a.baslangic - b.baslangic);
}

/** Metindeki benzersiz değişken adları, ilk görünme sırasıyla. */
export function adlar(metin: string): string[] {
  return [...new Set(bul(metin).map((d) => d.ad))];
}

export interface DolduraSecenek {
  /** Değer verilmemiş değişken için varsayılan değeri kullan. Varsayılan true. */
  varsayilanKullan?: boolean;
  /** Varsayılan `|` ile bölünebiliyorsa ilk seçeneği kullan. Varsayılan false: varsayılan harfi harfine kullanılır. */
  ilkSecenek?: boolean;
  /**
   * Değeri ve varsayılanı olmayan değişken için ne yapılsın:
   * 'birak' değişkeni olduğu gibi bırakır (varsayılan), 'hata' hata fırlatır, 'bos' boş metinle değiştirir.
   */
  eksik?: 'birak' | 'hata' | 'bos';
  /**
   * Varsayılan değerin içindeki değişkenleri de doldur (iç içe şablonlar). Varsayılan true.
   * Sizin verdiğiniz değerler olduğu gibi yazılır, içleri yeniden taranmaz.
   */
  icIce?: boolean;
  /** İç içe doldurmanın en fazla derinliği. Varsayılan 5. */
  maksDerinlik?: number;
}

export interface DolduraSonuc {
  metin: string;
  /** Değer ya da varsayılanla doldurulan benzersiz adlar. */
  doldurulan: string[];
  /** Doldurulamayan benzersiz adlar. */
  eksik: string[];
}

export class EksikDegiskenHatasi extends Error {
  constructor(public readonly adlar: string[]) {
    super(`Doldurulmayan değişken: ${adlar.join(', ')}`);
    this.name = 'EksikDegiskenHatasi';
  }
}

/**
 * Değişkenleri doldurur. Değişkenlerin dışındaki metne dokunmaz.
 * Değer önceliği: `degerler[ad]`, sonra varsayılan (açıksa), sonra `eksik` seçeneği.
 */
export function doldur(metin: string, degerler: Record<string, string> = {}, secenek: DolduraSecenek = {}): DolduraSonuc {
  const doldurulan = new Set<string>();
  const eksik = new Set<string>();
  const sonuc = doldurIc(metin, degerler, secenek, 0, doldurulan, eksik);

  if ((secenek.eksik ?? 'birak') === 'hata' && eksik.size > 0) throw new EksikDegiskenHatasi([...eksik]);
  return { metin: sonuc, doldurulan: [...doldurulan], eksik: [...eksik] };
}

function doldurIc(
  metin: string,
  degerler: Record<string, string>,
  secenek: DolduraSecenek,
  derinlik: number,
  doldurulan: Set<string>,
  eksik: Set<string>,
): string {
  const varsayilanKullan = secenek.varsayilanKullan ?? true;
  const eksikDavranisi = secenek.eksik ?? 'birak';
  const icIce = secenek.icIce ?? true;
  const maksDerinlik = secenek.maksDerinlik ?? 5;

  let sonuc = '';
  let imlec = 0;
  for (const d of bul(metin)) {
    sonuc += metin.slice(imlec, d.baslangic);
    imlec = d.bitis;

    let deger: string | undefined;
    let varsayilandan = false;
    if (Object.prototype.hasOwnProperty.call(degerler, d.ad)) {
      deger = degerler[d.ad];
    } else if (varsayilanKullan && d.varsayilan !== undefined) {
      deger = secenek.ilkSecenek && d.secenekler ? d.secenekler[0] : d.varsayilan;
      varsayilandan = true;
    }

    if (deger !== undefined) {
      if (varsayilandan && icIce && derinlik < maksDerinlik) {
        deger = doldurIc(deger, degerler, secenek, derinlik + 1, doldurulan, eksik);
      }
      sonuc += deger;
      doldurulan.add(d.ad);
    } else if (eksikDavranisi === 'bos') {
      eksik.add(d.ad);
    } else {
      sonuc += d.ham;
      eksik.add(d.ad);
    }
  }
  return sonuc + metin.slice(imlec);
}
