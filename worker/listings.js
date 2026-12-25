import snapshot from './coins.json' with { type: 'json' };
import { cleanText } from '../web/js/domain.js';

// Sabit adresler. Arama cihazdaki dizinde çalışır, sorgu metni sağlayıcılara gitmez.
const sources = {
  bist: ['https://www.kap.org.tr/tr/bist-sirketler'],
  us: [
    'https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt',
    'https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt',
  ],
  binance: ['https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI'],
  binancetr: ['https://www.binance.tr/open/v1/common/symbols'],
};
export function readListing(market, text) {
  const map = new Map();
  const add = (symbol, name) => {
    if (!symbol || map.has(symbol)) return;
    map.set(
      symbol,
      cleanText(name)
        .replace(/[\u2013\u2014]/g, '-')
        .slice(0, 120),
    );
  };
  if (market === 'bist') {
    // KAP şirket tablosundaki her kayıt birden fazla işlem kodu içerebilir.
    const data = text.replaceAll('\\"', '"');
    for (const item of data.matchAll(
      /"kapMemberTitle"\s*:\s*"([^"{}]{1,250})"[^{}]{0,700}?"stockCode"\s*:\s*"([^"{}]+)"/g,
    )) {
      for (const code of item[2].split(/[,;\s]+/)) {
        if (/^[A-Z][A-Z0-9]{1,11}$/.test(code)) add(code, item[1].replace(/ A\.Ş\.$/u, ''));
      }
    }
  } else if (market === 'us') {
    const nasdaq = text.startsWith('Symbol|');
    for (const line of text.split(/\r?\n/)) {
      const cells = line.split('|'),
        ticker = cells[0].replace('.', '-');
      if (cells[nasdaq ? 3 : 6] !== 'N' || !/^[A-Z][A-Z0-9]{0,8}(-[A-Z])?$/.test(ticker)) continue;
      const name = cells[1].replace(
        /\s+(?:-\s+)?(?:Common Stock|Ordinary Shares|American Depositary Shares).*$/i,
        '',
      );
      add(ticker, name);
    }
  } else if (market === 'binancetr') {
    for (const r of JSON.parse(text).data.list) {
      if (r.quoteAsset === 'TRY' && /^[A-Z0-9]{1,18}$/.test(r.baseAsset)) add(r.baseAsset, '');
    }
  } else if (market === 'binance') {
    for (const r of JSON.parse(text)) {
      if (/^[A-Z0-9]{1,18}USDT$/.test(r.symbol) && Number(r.volume) > 0) add(r.symbol.slice(0, -4), '');
    }
  }
  return [...map];
}
export async function catalog(market) {
  try {
    const result = await listings(market);
    if (result.rows.length) return result;
  } catch {}
  if (market === 'binance' || market === 'binancetr')
    return { asOf: snapshot.asOf, rows: snapshot[market].split(' ').map((symbol) => [symbol, '']) };
  throw Error('Liste alınamadı.');
}
export async function listings(market) {
  if (typeof market !== 'string' || !Object.hasOwn(sources, market)) throw Error('Geçersiz piyasa.');
  const groups = await Promise.all(
    sources[market].map(async (url) => {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'CepPayi/0.9 (https://dgdfurkan.github.io/cep-payi/)' },
        cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 21600, '400-599': 0 } },
        signal: AbortSignal.timeout(9500),
      });
      if (!res.ok) throw Error('Liste alınamadı.');
      return readListing(market, await res.text());
    }),
  );
  return { rows: groups.flat() };
}
