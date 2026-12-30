// Portföy karşılaştırması için yalnızca herkese açık semboller ve dönem başı gerekir.
import { nextSession } from '../web/js/sessions.js';
import { add, now, short, validDate } from '../web/js/domain.js';
import { assetKey, certificate, cryptoMarket, instrument } from '../web/js/invest.js';
import { coinQuote } from '../web/js/coinquotes.js';
import { symbolForHistory } from './history.js';

const day = 86400000;
const valid = (n) => Number.isFinite(n) && n > 0 && n < 1e10;
const ticker = (a) =>
  a.market === 'fx' && a.symbol !== 'USD' ? a.symbol + 'TRY=X' : symbolForHistory(a);
const options = {
  headers: { 'User-Agent': 'CepPayi/0.15 (https://dgdfurkan.github.io/cep-payi/)' },
  cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '400-599': 0 } },
};
async function fetchData(url, html = false) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(7000) });
  if (res.ok) return html ? res.text() : res.json();
}
export function referenceBar(a, result, cutoff) {
  const { meta, timestamp, indicators } = result || {};
  if (
    !meta ||
    (meta.symbol !== ticker(a) &&
      !(a.market === 'fx' && a.symbol === 'USD' && meta.symbol === 'USDTRY=X')) ||
    meta.currency !== (a.market === 'us' ? 'USD' : 'TRY') ||
    !(a.market === 'fx'
      ? meta.instrumentType === 'CURRENCY'
      : ['EQUITY', 'ETF'].includes(meta.instrumentType))
  )
    return;
  const data = indicators?.quote?.[0];
  // Sağlayıcı bazen son noktaya bugünkü fiyatı ekler. Referans anından
  // sonraki her değeri atla. Henüz tamamlanmamış mumun kapanışını kullanma.
  for (let i = (timestamp?.length || 0) - 1; i >= 0; i--) {
    const at = timestamp[i] * 1000;
    if (!Number.isSafeInteger(at) || at > cutoff || at < cutoff - 7 * day) continue;
    const closed = at + 300000 <= cutoff && valid(data?.close?.[i]);
    const price = closed ? data.close[i] : data?.open?.[i];
    if (valid(price))
      return {
        price: Number(price.toFixed(8)),
        at: closed ? at + 300000 : at,
        source: 'Yahoo Finance · 5 dk.',
      };
  }
}
async function stockOrFX(a, cutoff) {
  const end = Math.floor(cutoff / 300000) * 300 + 300;
  const url =
    'https://query1.finance.yahoo.com/v8/finance/chart/' +
    ticker(a) +
    '?period1=' +
    (end - 7 * 86400) +
    '&period2=' +
    end +
    '&interval=5m';
  const data = await fetchData(url).catch(() => null);
  const primary = referenceBar(a, data?.chart?.result?.[0], cutoff);
  if (primary || a.market !== 'fx' || a.symbol !== 'USD') return primary;
  const retry = await fetchData(url.replace('/TRY=X?', '/USDTRY=X?'));
  return referenceBar(a, retry?.chart?.result?.[0], cutoff);
}

const names = {
  GRA: 'gram-altin',
  CEYREKALTIN: 'ceyrek-altin',
  YARIMALTIN: 'yarim-altin',
  TAMALTIN: 'tam-altin',
  CUMHURIYETALTINI: 'cumhuriyet-altini',
};
export function goldReference(html, symbol, date) {
  if (!html || !Object.hasOwn(names, symbol)) return;
  // Hafta sonunda arşiv en son yayımlanan güne dönebilir. Fiyatı kendi
  // gününde bırak ve hedef günden sonraki bir kaydı asla geriye taşıma.
  let index = -1;
  for (let n = 0; n <= 3; n++) {
    const day = add(date, -n);
    const key = '/arsiv-fiyat/' + names[symbol] + '/' + day.replaceAll('-', '/') + '"';
    index = html.indexOf(key);
    if (index !== -1) {
      date = day;
      break;
    }
  }
  if (index === -1) return;
  const price = Number(
    html
      .slice(index, index + 335)
      .match(/^[^<]+<\/a><\/h2><\/li>\s*<li class="midrow alis"[^>]*>(\d+(?:\.\d+)?)<\/li>/i)?.[1],
  );
  if (valid(price))
    return {
      price,
      at: Date.parse(date + 'T23:59:59+03:00'),
      source: 'Altin.in · Günlük alış',
      daily: true,
    };
}
// Sertifikayı gram altından ayrı tut. Seans bitmeden o günün kapanışını kullanma.
const certificateURL =
  'https://canlidoviz.com/borsa/darphane-altin-sertifikasi/gecmis-veriler?donem=3ay';
// Sertifikanın gün sonu tablosunda başlığı, tarihi ve fiyatların aralığını birlikte doğrula.
export function certificateSession(html, date) {
  if (!/<h1[^>]*>\s*ALTINS1 Tarihsel Veriler\s*<\/h1>/i.test(html || '')) return;
  const day = short(date, true);
  for (const table of html.split('</table>')) {
    const flat = (s) =>
      s
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const [header, body] = table.split('<tbody>');
    if (!body || !flat(header).endsWith('Tarih Açılış Yüksek Düşük Kapanış')) continue;
    for (const row of body.split('</tr>')) {
      const cells = [...row.matchAll(/<td\b[^>]*>([^<]*)<\/td>/gi)].map((m) => m[1].trim());
      if (cells.length !== 5 || cells[0] !== day) continue;
      const [open, hi, lo, price] = cells
        .slice(1)
        .map((s) => (/^\d+,\d+$/.test(s) ? Number(s.replace(',', '.')) : NaN));
      if (
        [open, hi, lo, price].every(valid) &&
        lo <= Math.min(open, price) &&
        hi >= Math.max(open, price)
      )
        return { open, price, openDate: date, source: 'Döviz.com · Sertifika kapanışı' };
    }
  }
}
export async function certificateClose(at) {
  const date = now(at).date,
    close = nextSession('bist-close', Date.parse(date + 'T00:00:00+03:00'));
  if (at < close) return;
  const url = 'https://borsa.doviz.com/hisseler/altins1-darphane-altin-sertifikasi/tarihsel-veri';
  const result = certificateSession(await fetchData(url, true).catch(() => null), date);
  if (result) return { ...result, at: close };
  const html = await fetchData(certificateURL, true).catch(() => null);
  return certificateReference(html, at);
}
export function certificateReference(html, cutoff) {
  if (!html?.includes('>ALTINS1</span>')) return;
  const months = 'Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara'.split(' ');
  let best;
  for (const chunk of html.split('</table>')) {
    const rows = chunk.split(/<tr\b[^>]*>/i).map((row) =>
      row
        .split('</tr>')[0]
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    const header = rows.findIndex((r) => r.startsWith('Tarih Kapanış Değişim Açılış'));
    if (header < 0) continue;
    for (const text of rows.slice(header + 1)) {
      const m = /^(\d{1,2}) (\S+) (\d{4}) \S+ ([\d.]+,\d+) /.exec(text);
      if (!m) continue;
      const date =
        m[3] + '-' + String(months.indexOf(m[2]) + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0');
      if (!validDate(date) || date > now(cutoff).date) continue;
      const at = nextSession('bist-close', Date.parse(date + 'T00:00:00+03:00'));
      if (at > cutoff || now(at).date !== date || cutoff - at >= 7 * day || at <= (best?.at || 0))
        continue;
      const price = Number(m[4].replaceAll('.', '').replace(',', '.'));
      if (valid(price)) best = { at, price, daily: true, source: 'Canlı Döviz · Sertifika kapanışı' };
    }
  }
  return best;
}
export async function references({ assets, compareAt }) {
  const ts = Date.now();
  if (
    !Number.isSafeInteger(compareAt) ||
    compareAt < ts - 33 * day ||
    compareAt > ts - 23 * 3600000 ||
    !Array.isArray(assets) ||
    !assets.length ||
    assets.length > 12
  )
    throw Error('Geçmiş fiyat isteğini kontrol et.');
  const list = new Map();
  for (const item of assets) {
    const a = instrument(item?.market, item?.symbol);
    list.set(assetKey(a), a);
  }
  // Gün sonu arşivinde hedef anın ilerisine bakmamak için tamamlanmış son günü al.
  const goldDay = add(now(compareAt).date, -1);
  let gold;
  const prices = {};
  await Promise.all(
    [...list].map(async ([id, a]) => {
      try {
        let q;
        if (cryptoMarket(a.market)) q = await coinQuote(a, compareAt, (url) => fetchData(url));
        else if (a.market === 'gold') {
          gold ??= fetchData('https://altin.in/arsiv/' + goldDay.replaceAll('-', '/'), true);
          q = goldReference(await gold, a.symbol, goldDay);
        } else if (certificate(a))
          q = certificateReference(await fetchData(certificateURL, true), compareAt);
        else q = await stockOrFX(a, compareAt);
        if (valid(q?.price) && q.at <= compareAt) prices[id] = q;
      } catch {
        // Bir veri kaynağının kesintisi diğer varlıkları etkilemez.
      }
    }),
  );
  return { prices };
}
