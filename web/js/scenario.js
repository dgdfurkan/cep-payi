import { initial, apply, operation } from './domain.js';
import { newBill } from './bills.js';

// Kurmaca ay yalnızca bellekte oluşturulur. Kayıt, cihaz ve Telegram modüllerini kullanmaz.
export function scenario() {
  let s = initial();
  s.prefs.limits = { all: { month: 4600000 }, market: { month: 850000 }, yemek: { month: 420000 } };
  let n = 0;
  const uid = () => String(++n).padStart(24, '0');
  const stamp = (day) => ({
    date: '2027-01-' + String(day).padStart(2, '0'),
    time: String(9 + (day % 11)).padStart(2, '0') + ':30',
  });
  const post = (kind, value) => {
    s = apply(s, operation(kind, value, uid()));
  };
  for (const [type, title, day, cents, from = day, to = from] of [
    ['elektrik', 'Elektrik Faturası', 2, 78640, 28, 5],
    ['kira', 'Ev Kirası', 5, 1680000, 1, 5],
    ['aidat', 'Apartman Aidatı', 5, 125000, 1, 10],
    ['internet', 'Ev İnterneti', 7, 48990, 7, 12],
    ['su', 'Su Faturası', 10, 29875, 10, 15],
    ['icloud', 'iCloud+', 12, 7999],
    ['dogalgaz', 'Doğal Gaz Faturası', 14, 173850, 12, 18],
    ['telefon', 'Telefon Faturası', 16, 42500, 16, 21],
    ['spotify', 'Spotify Premium', 18, 9990],
    ['kart', 'Kredi Kartı Ekstresi', 22, 856000, 20, 26],
    ['chatgpt', 'ChatGPT Aboneliği', 26, 74990],
  ]) {
    const id = uid(),
      key = type === 'elektrik' ? '2026-12-01' : '2027-01-01';
    post('bill', { ...newBill(type, from, to), id, title, interval: 1, first: key, time: '09:00' });
    const { date, time } = stamp(day);
    post('period', { id, key, patch: { status: 'done', paidOn: date, paidTime: time, cents } });
  }
  const entries = {
    income: [
      [5, 'Maaş', 6480000],
      [19, 'Ek Proje Geliri', 620000],
    ],
    market: [
      [1, 'Migros', 124580],
      [3, 'Semt Pazarı', 61000],
      [6, 'BİM', 82550],
      [8, 'Fırın', 9500],
      [10, 'CarrefourSA', 117975],
      [13, 'Migros', 76430],
      [16, 'Semt Pazarı', 58500],
      [20, 'A101', 63240],
      [23, 'Kasap', 114500],
      [26, 'Migros', 102050],
      [29, 'Manav', 37250],
      [31, 'Fırın', 11500],
    ],
    yemek: [
      [2, 'Kahvaltı', 67000],
      [6, 'Öğle Yemeği', 28500],
      [9, 'Akşam Yemeği', 89000],
      [12, 'Öğle Yemeği', 31000],
      [17, 'Pide', 44500],
      [22, 'Öğle Yemeği', 31500],
      [24, 'Aile Yemeği', 112500],
      [30, 'Çorba', 19000],
    ],
    ulasim: [
      [3, 'İstanbulkart', 75000],
      [8, 'Taksi', 26500],
      [11, 'Akaryakıt', 153625],
      [16, 'Otopark', 16000],
      [21, 'İstanbulkart', 50000],
      [28, 'Taksi', 32000],
    ],
    kahve: [
      [4, 'Filtre Kahve', 10500],
      [9, 'Latte', 14500],
      [13, 'Kahve', 12000],
      [19, 'Türk Kahvesi', 9000],
      [23, 'Kahve', 13000],
      [30, 'Latte', 15500],
    ],
    saglik: [
      [7, 'Eczane', 42650],
      [27, 'Diş Muayenesi', 125000],
    ],
    giyim: [
      [15, 'Kışlık Mont', 245000],
      [25, 'Çorap', 19500],
    ],
    eglence: [
      [9, 'Sinema', 52000],
      [23, 'Tiyatro', 92000],
    ],
    egitim: [
      [11, 'Kitap', 42500],
      [20, 'Çevrim İçi Eğitim', 69000],
    ],
  };
  for (const [category, items] of Object.entries(entries))
    for (const [day, title, cents] of items) post('add', { ...stamp(day), category, title, cents });
  return s;
}
