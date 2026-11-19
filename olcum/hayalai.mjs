// Gerçek bir prompt veri setinde çözümleyiciyi sınar.
//   node olcum/hayalai.mjs /yol/prompts.csv     (önce: npm run build)
import { readFileSync } from 'node:fs';
import { csvAyristir } from './csv.mjs';
import { bul, doldur } from '../dist/src/index.js';

const yol = process.argv[2];
if (!yol) { console.error('Kullanım: node olcum/hayalai.mjs prompts.csv'); process.exit(2); }

const satirlar = csvAyristir(readFileSync(yol, 'utf8'));
const sayac = { prompt: satirlar.length, degiskenli: 0, dolar: 0, argument: 0, mustache: 0, varsayilanli: 0, varsayilansiz: 0, secenekli: 0, kacisliArgument: 0 };
const ihlal = { ortusen: 0, sirasiz: 0, kimlikBozuldu: 0, varsayilanKalinti: 0, hata: 0 };
const veri = { bozukEtiket: 0 }; // kapanışı bozuk yazılmış etiketler: çözümleyicinin değil kaynak verinin hatası
const ornek = { ihlal: [] };

for (const { title, prompt } of satirlar) {
  let d;
  try { d = bul(prompt); } catch { ihlal.hata++; continue; }
  if (d.length) sayac.degiskenli++;

  for (let i = 0; i < d.length; i++) {
    sayac[d[i].bicim]++;
    d[i].varsayilan !== undefined ? sayac.varsayilanli++ : sayac.varsayilansiz++;
    if (d[i].secenekler) sayac.secenekli++;
    if (d[i].bicim === 'argument' && d[i].ham.includes('\\"')) sayac.kacisliArgument++;
    if (i > 0 && d[i].baslangic < d[i - 1].bitis) ihlal.ortusen++;
    if (prompt.slice(d[i].baslangic, d[i].bitis) !== d[i].ham) ihlal.sirasiz++;
  }

  // hiçbir şey doldurulmuyorsa metin birebir aynı kalmalı
  if (doldur(prompt, {}, { varsayilanKullan: false }).metin !== prompt) { ihlal.kimlikBozuldu++; if (ornek.ihlal.length < 3) ornek.ihlal.push(title); }

  // hiçbir çözümlenmiş değişkenin içinde kalmayan "{argument name=" bozuk etikettir
  const bozuk = [...prompt.matchAll(/\{argument\s+name=/g)].some((m) => !d.some((x) => m.index >= x.baslangic && m.index < x.bitis));
  if (bozuk) veri.bozukEtiket++;

  // bütün değişkenlerin varsayılanı varsa doldurunca ${...} ve {argument ...} kalmamalı
  if (!bozuk && d.length && d.every((x) => x.varsayilan !== undefined && x.bicim !== 'mustache')) {
    const s = doldur(prompt).metin;
    if (/\$\{|\{argument\s+name=/.test(s)) { ihlal.varsayilanKalinti++; if (ornek.ihlal.length < 3) ornek.ihlal.push(title); }
  }
}

console.log(JSON.stringify({ sayac, veri, ihlal, ornek }, null, 2));
process.exit(Object.values(ihlal).some((n) => n > 0) ? 1 : 0);
