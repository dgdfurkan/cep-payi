import { classify } from './classify.js';
// Simge önerileri kategori oluşturmaz. Kişi dilerse başka bir simge ve renk seçebilir.
export const COLORS = [
  '#007e76',
  '#23814c',
  '#3174ce',
  '#6453c1',
  '#a44186',
  '#ca435e',
  '#bc6716',
  '#805b41',
  '#637586',
];
export const SYMBOLS = {
  cart: ['Market', '', /\b(market|gida|manav|bakkal)/, 0],
  stall: ['Semt Pazarı', '', /\bpazar(i|dan|da)?\b/, 0],
  food: ['Yemek', '', /\b(yemek|lokanta|restoran)/, 6],
  coffee: ['Kahve', '', /\b(kahve|kafe|cay)/, 7],
  bag: ['Alışveriş', '', /\b(alisveris|magaza|avm|trendyol|amazon)/, 4],
  gift: ['Hediye', '', /\b(hediye|dogum gunu|dugun|nisan)/, 4],
  car: ['Araç', '', /\b(arac|oto|yakit|benzin|taksi|ulasim)/, 2],
  parking: ['Otopark', '', /\b(otopark|ispark)/, 2],
  fuel: ['Akaryakıt', '', /\b(akaryakit|benzin|mazot|yakit)/, 2],
  bus: ['Toplu Taşıma', '', /\b(toplu tasima|otobus|metro|dolmus)/, 2],
  plane: ['Seyahat', '', /\b(gezi|tatil|ucak|seyahat|otel)/, 2],
  shield: ['Güvence', '', /\b(sigorta|kasko|vergi)/, 8],
  home: ['Ev', '', /\b(ev|kira|aidat|mobilya)/, 7],
  bolt: ['Elektrik', '', /\b(elektrik|enerji)/, 6],
  drop: ['Su', '', /\bsu\b/, 2],
  flame: ['Doğal Gaz', '', /\b(dogal ?gaz|isinma)/, 6],
  wifi: ['İnternet', '', /\b(internet|fiber|wifi)/, 2],
  mobile: ['Telefon', '', /\b(hat|telefon faturasi)/, 0],
  shirt: ['Giyim', '', /\b(giyim|kiyafet|gomlek|tisort)/, 4],
  coat: ['Dış Giyim', '', /\b(mont|kaban|palto)\b/, 4],
  shoe: ['Ayakkabı', '', /\b(ayakkabi|terlik|cizme)/, 4],
  heart: ['Sağlık', '', /\b(sevgi|sevgili|es\b|romantik|yildonumu)/, 5],
  pill: ['Eczane', '', /\b(saglik|eczane|doktor|ilac)/, 5],
  sparkle: ['Keyif', '', /\b(keyif|keyfi|hobi|kendim|kisisel|sosyal)/, 3],
  users: ['Aile', '', /\b(aile|esim|anne|baba|kardes|cocuk|akraba|harclik)/, 2],
  charity: ['Yardımlaşma', '', /\b(zekat|sadaka|fitre|bagis|yardim|hayir|infak|kurban|dernek)/, 1],
  mosque: ['İbadet', '', /\b(ibadet|cami|dini|umre|hac\b)/, 0],
  paw: ['Evcil Hayvan', '', /\b(evcil|hayvan|kedi|kopek|veteriner|mama)/, 7],
  leaf: ['Doğa', '', /\b(bahce|bitki|cicek|doga|kamp)/, 1],
  run: ['Spor', '', /\b(spor|fitness|yuzme|futbol|kosu)/, 1],
  book: ['Kitap', '', /\b(kitap|egitim|okul|kurs)/, 2],
  notes: ['Kırtasiye', '', /\b(kirtasiye|defter|kalem)/, 2],
  film: ['Sinema', '', /\b(sinema|film|eglence)/, 3],
  music: ['Müzik', '', /\b(muzik|konser|enstruman)/, 3],
  game: ['Oyun', '', /\b(oyun|konsol|playstation)/, 3],
  sub: ['Abonelik', '', /\b(abonelik|platform|dijital)/, 3],
  work: ['İş', '', /\b(is\b|ofis|proje|ekip|meslek)/, 8],
  phone: ['Teknoloji', '', /\b(telefon|teknoloji|elektronik|bilgisayar)/, 2],
  card: ['Kart', '', /\b(kart|banka|nakit|birikim)/, 0],
  income: ['Gelir', '', /\b(gelir|maas)/, 1],
  loan: ['Alacak', '', /\balacak/, 0],
  debt: ['Borç', '', /\bborc/, 6],
};
export function suggestIcon(normalized) {
  const hit = classify(normalized);
  const glyph =
    hit?.glyph ||
    {
      kahve: 'coffee',
      market: 'cart',
      ulasim: 'car',
      egitim: 'book',
      giyim: 'shirt',
      yemek: 'food',
      ev: 'home',
      saglik: 'heart',
      fatura: 'bolt',
      eglence: 'film',
      abonelik: 'sub',
    }[hit?.category];
  if (Object.hasOwn(SYMBOLS, glyph)) return glyph;
  return Object.keys(SYMBOLS).find((key) => SYMBOLS[key][2].test(normalized)) || 'card';
}
