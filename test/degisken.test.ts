import test from 'node:test';
import assert from 'node:assert/strict';
import { bul, adlar, doldur, EksikDegiskenHatasi } from '../src/index.js';

const ozet = (m: string) => bul(m).map((d) => [d.bicim, d.ad, d.varsayilan]);

test('${ad} ve ${ad:varsayılan}', () => {
  assert.deepEqual(ozet('Merhaba ${isim}, ${ton:samimi} bir mektup'), [
    ['dolar', 'isim', undefined],
    ['dolar', 'ton', 'samimi'],
  ]);
});

test('${} kenar boşlukları kırpılır, boş varsayılan boş metindir', () => {
  assert.deepEqual(ozet('${ ad : değer }'), [['dolar', 'ad', 'değer']]);
  assert.deepEqual(ozet('${x:}'), [['dolar', 'x', '']]);
  assert.deepEqual(ozet('${Footballer Name}'), [['dolar', 'Footballer Name', undefined]]);
});

test('${}: ad ilk iki noktaya kadar, varsayılan kalanı', () => {
  const d = bul('${Aspect Ratio: 16:9 | 4:3 | 1:1}');
  assert.equal(d[0].ad, 'Aspect Ratio');
  assert.equal(d[0].varsayilan, '16:9 | 4:3 | 1:1');
  assert.deepEqual(d[0].secenekler, ['16:9', '4:3', '1:1']);
});

test('boş ${} değişken sayılmaz', () => {
  assert.deepEqual(bul('a ${} b ${ } c'), []);
});

test('{argument name default}', () => {
  assert.deepEqual(ozet('{argument name="city" default="Rome"}'), [['argument', 'city', 'Rome']]);
});

test('{argument}: varsayılan yoksa ve boşsa', () => {
  assert.deepEqual(ozet('{argument name="x"}'), [['argument', 'x', undefined]]);
  assert.deepEqual(ozet('{argument name="x" default=""}'), [['argument', 'x', '']]);
});

test('{argument}: kaçışlı tırnak', () => {
  const m = 'a {argument name=\\"city\\" default=\\"Rome\\"} b';
  assert.deepEqual(ozet(m), [['argument', 'city', 'Rome']]);
  assert.equal(doldur(m, { city: 'Paris' }).metin, 'a Paris b');
});

test('{argument}: varsayılanın içinde } ve {{...}} olabilir', () => {
  const d = bul('x {argument name="t" default="{{YEAR}} plans {a} b"} y');
  assert.equal(d.length, 1);
  assert.equal(d[0].varsayilan, '{{YEAR}} plans {a} b');
});

test('{argument}: iç içe etiketler tek değişken olarak döner', () => {
  const m = '{argument name="scene" default="Two people. {argument name="hair" default="Blonde"} and more."} sonra';
  const d = bul(m);
  assert.equal(d.length, 1);
  assert.equal(d[0].ad, 'scene');
  assert.equal(d[0].varsayilan, 'Two people. {argument name="hair" default="Blonde"} and more.');
});

test('{argument}: kapanışı bozuk etiket atlanır, ötekiler bulunur', () => {
  const m = '{argument name="a" default="x"} ve {argument name="b" default="yarım}" ve {argument name="c" default="z"}';
  assert.deepEqual(bul(m).map((d) => d.ad).sort(), ['a', 'c']);
});

test('{{ad}} mustache', () => {
  assert.deepEqual(ozet('Merhaba {{ isim }} ve {{ad}}'), [
    ['mustache', 'isim', undefined],
    ['mustache', 'ad', undefined],
  ]);
  assert.deepEqual(bul('{{}} {{ }}'), []);
});

test('çift sarılmış değişkenler tek değişkendir', () => {
  assert.deepEqual(ozet('${${ad:değer}}'), [['dolar', 'ad', 'değer']]);
  assert.equal(doldur('x ${${ad:değer}} y').metin, 'x değer y');
  assert.deepEqual(ozet('{{argument name="s" default="Sydney"}}'), [['argument', 's', 'Sydney']]);
  assert.equal(doldur('a {{argument name="s" default="Sydney"}} b').metin, 'a Sydney b');
});

test('bul: sıralı, çakışmasız, ham metin aralığa uyar', () => {
  const m = 'a ${x} b {argument name="y" default="1"} c {{z}} d ${w:2}';
  const d = bul(m);
  assert.equal(d.length, 4);
  for (let i = 0; i < d.length; i++) {
    assert.equal(m.slice(d[i].baslangic, d[i].bitis), d[i].ham);
    if (i > 0) assert.ok(d[i].baslangic >= d[i - 1].bitis);
  }
});

test('adlar: benzersiz, ilk görünme sırasıyla', () => {
  assert.deepEqual(adlar('${a} ${b:1} ${a} {{c}} ${b}'), ['a', 'b', 'c']);
});

test('doldur: değer varsayılanı ezer', () => {
  assert.equal(doldur('Selam ${isim:Dünya}', { isim: 'Ali' }).metin, 'Selam Ali');
});

test('doldur: değer yoksa varsayılan kullanılır', () => {
  const s = doldur('Selam ${isim:Dünya}');
  assert.equal(s.metin, 'Selam Dünya');
  assert.deepEqual(s.doldurulan, ['isim']);
  assert.deepEqual(s.eksik, []);
});

test('doldur: varsayilanKullan kapalıysa varsayılan yazılmaz', () => {
  assert.equal(doldur('Selam ${isim:Dünya}', {}, { varsayilanKullan: false }).metin, 'Selam ${isim:Dünya}');
});

test('doldur: ilkSecenek', () => {
  assert.equal(doldur('${ton:resmi|samimi}').metin, 'resmi|samimi');
  assert.equal(doldur('${ton:resmi|samimi}', {}, { ilkSecenek: true }).metin, 'resmi');
});

test('doldur: eksik değişken: bırak, boş, hata', () => {
  assert.equal(doldur('a ${x} b').metin, 'a ${x} b');
  assert.deepEqual(doldur('a ${x} b').eksik, ['x']);
  assert.equal(doldur('a ${x} b', {}, { eksik: 'bos' }).metin, 'a  b');
  assert.throws(() => doldur('a ${x} b', {}, { eksik: 'hata' }), (e: unknown) => e instanceof EksikDegiskenHatasi && e.adlar[0] === 'x');
});

test('doldur: değişken dışındaki metne dokunmaz', () => {
  const m = 'Satır 1\n  Satır "2" {süslü} $5 ${x:1}  \tson';
  assert.equal(doldur(m).metin, 'Satır 1\n  Satır "2" {süslü} $5 1  \tson');
});

test('doldur: kullanıcı değeri olduğu gibi yazılır, içi yeniden taranmaz', () => {
  assert.equal(doldur('a ${x}', { x: '${y:z}' }).metin, 'a ${y:z}');
});

test('doldur: varsayılanın içindeki değişkenler de doldurulur', () => {
  const m = '{argument name="s" default="Merhaba ${isim:Dünya}"}';
  assert.equal(doldur(m).metin, 'Merhaba Dünya');
  assert.equal(doldur(m, { isim: 'Ali' }).metin, 'Merhaba Ali');
  assert.equal(doldur(m, {}, { icIce: false }).metin, 'Merhaba ${isim:Dünya}');
});

test('doldur: iç içe derinlik sınırlı, sonsuz döngü yok', () => {
  // kendini içeren varsayılan: ${a:${a:${a:x}}} tek geçişte çözülemez ama çökmemeli
  const m = '${a:b ${a:c}}';
  assert.doesNotThrow(() => doldur(m, {}, { maksDerinlik: 3 }));
});

test('doldur: nesne özellik adları değişken adı olarak sorun çıkarmaz', () => {
  assert.equal(doldur('${constructor:x} ${__proto__:y} ${toString}').metin, 'x y ${toString}');
});

test('doldur: değer verilmedikçe metin değişmez', () => {
  const m = 'a ${x} {{y}} {argument name="z"}';
  assert.equal(doldur(m, {}, { varsayilanKullan: false }).metin, m);
});

test('doldur: dönüş alanları', () => {
  const s = doldur('${a:1} ${b} ${a:1}', { b: '2' });
  assert.equal(s.metin, '1 2 1');
  assert.deepEqual(s.doldurulan.sort(), ['a', 'b']);
});
