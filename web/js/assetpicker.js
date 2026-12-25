import { logoUrl, logos } from './logos.js';
import { fold } from './domain.js';
import {
  assetKey,
  markets,
  marketIcons,
  metals,
  currencies,
  instrument,
  cryptoMarket,
  quoteUnit,
} from './invest.js';
import { marketCatalog, model } from './store.js';
import { icon } from './icons.js';
import { $, $$, sheet, esc, haptic } from './ui.js';

// Sık kullanılanlar ilk açılışta, çevrimdışı durumda da seçilebilir.
const coins = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  XRP: 'XRP',
  BNB: 'BNB',
  DOGE: 'Dogecoin',
  ADA: 'Cardano',
  AVAX: 'Avalanche',
  TRX: 'TRON',
  LINK: 'Chainlink',
  DOT: 'Polkadot',
  SHIB: 'Shiba Inu',
  PEPE: 'Pepe',
  LTC: 'Litecoin',
  ATOM: 'Cosmos',
  BCH: 'Bitcoin Cash',
  XLM: 'Stellar',
  SUI: 'Sui',
  NEAR: 'NEAR Protocol',
  UNI: 'Uniswap',
  FET: 'Artificial Superintelligence Alliance',
  APT: 'Aptos',
  TON: 'Toncoin',
  USDC: 'USD Coin',
  POL: 'Polygon',
  ARB: 'Arbitrum',
  AAVE: 'Aave',
  ETC: 'Ethereum Classic',
  FIL: 'Filecoin',
  RENDER: 'Render',
  GRT: 'The Graph',
  WLD: 'Worldcoin',
  ICP: 'Internet Computer',
  HBAR: 'Hedera',
};
const local = {
  bist: {
    THYAO: 'Türk Hava Yolları',
    'ALTIN.S1': 'Darphane Altın Sertifikası',
    ASELS: 'Aselsan',
    TUPRS: 'Tüpraş',
    EREGL: 'Ereğli Demir ve Çelik',
    BIMAS: 'BİM Birleşik Mağazalar',
    ISCTR: 'Türkiye İş Bankası C',
    AKBNK: 'Akbank',
    GARAN: 'Garanti BBVA',
    KCHOL: 'Koç Holding',
    SAHOL: 'Sabancı Holding',
    SASA: 'SASA Polyester',
    SISE: 'Şişecam',
    FROTO: 'Ford Otosan',
    YKBNK: 'Yapı Kredi Bankası',
    PGSUS: 'Pegasus Hava Taşımacılığı',
    ASTOR: 'Astor Enerji',
    TCELL: 'Turkcell',
    TOASO: 'Tofaş',
    MGROS: 'Migros Ticaret',
    KRDMD: 'Kardemir D',
    ENKAI: 'Enka İnşaat',
    TRALT: 'Türk Altın İşletmeleri',
    DOAS: 'Doğuş Otomotiv',
    TAVHL: 'TAV Havalimanları',
    TTRAK: 'Türk Traktör',
    TTKOM: 'Türk Telekom',
    AEFES: 'Anadolu Efes',
    PETKM: 'Petkim',
    KONTR: 'Kontrolmatik',
    MAVI: 'Mavi Giyim',
    AKSEN: 'Aksa Enerji',
    BRSAN: 'Borusan Birleşik Boru',
    ALARK: 'Alarko Holding',
    EKGYO: 'Emlak Konut GYO',
    GUBRF: 'Gübre Fabrikaları',
  },
  us: {
    AAPL: 'Apple Inc.',
    NVDA: 'NVIDIA Corporation',
    TSLA: 'Tesla, Inc.',
    MSFT: 'Microsoft Corporation',
    AMZN: 'Amazon.com, Inc.',
    GOOGL: 'Alphabet Inc. Class A',
    GOOG: 'Alphabet Inc. Class C',
    META: 'Meta Platforms, Inc.',
    AMD: 'Advanced Micro Devices',
    NFLX: 'Netflix, Inc.',
    'BRK-B': 'Berkshire Hathaway Class B',
    INTC: 'Intel Corporation',
    AVGO: 'Broadcom Inc.',
    PLTR: 'Palantir Technologies',
    KO: 'The Coca-Cola Company',
    JPM: 'JPMorgan Chase',
    V: 'Visa Inc.',
    BA: 'The Boeing Company',
    DIS: 'The Walt Disney Company',
    QQQ: 'Invesco QQQ Trust',
    SPY: 'SPDR S&P 500 ETF',
    VOO: 'Vanguard S&P 500 ETF',
    COIN: 'Coinbase Global',
    HOOD: 'Robinhood Markets',
    MSTR: 'Strategy Inc.',
  },
  binance: coins,
  binancetr: { ...coins, USDT: 'Tether' },
  gold: metals,
  fx: currencies,
};
const aliases = {
  'ALTIN.S1': 'altins1 altın s1 darphane sertifikası',
  GOOG: 'google',
  GOOGL: 'google',
  META: 'facebook instagram',
  THYAO: 'thy turkish airlines',
  ISCTR: 'isbank',
  TRALT: 'kozal koza altın',
  TUPRS: 'turkiye petrol rafinerileri',
  SISE: 'turkiye sise cam',
  KRDMD: 'karabuk',
  YKBNK: 'yapi kredi',
  USD: 'dolar amerikan',
  EUR: 'euro',
  GRA: 'gram',
  CEYREKALTIN: 'ceyrek',
};
const tidy = (s) =>
  (/^[\x20-\x7e]+$/.test(s) ? s.toLowerCase().replaceAll("'", '') : fold(s))
    .replace(/[^a-z\d]+/g, ' ')
    .trim();
export function assetTitle(a) {
  return local[a.market]?.[a.symbol] || a.name || a.q?.name || '';
}
export function assetMark(a) {
  const palette = ['#147e62', '#4b66cb', '#a14a89', '#3c7da3', '#ae6813', '#8350c3'];
  const hue = palette[[...a.symbol].reduce((n, c) => n + c.charCodeAt(0), 0) % palette.length];
  const stock = a.symbol !== 'ALTIN.S1' && (a.market === 'bist' || a.market === 'us');
  const url = logoUrl(a);
  return `<span class="asset-mark${url ? ' logo-loading' : ''}" ${url ? `data-logo="${url}"` : ''} style="--tint:${hue}" aria-hidden="true">${stock ? esc(a.symbol.slice(0, 2)) : icon(a.symbol === 'ALTIN.S1' ? 'bullion' : marketIcons[a.market])}</span>`;
}
export function searchIndex(market, list = [], held = [], starred = []) {
  const known = new Map(list),
    starter = local[market] || {},
    previous = new Map(
      held
        .slice()
        .reverse()
        .map((t) => [t.symbol, t.name]),
    );
  const symbols = new Set([
    ...starred.filter((k) => k.startsWith(market + ':')).map((k) => k.split(':')[1]),
    ...held.map((t) => t.symbol),
    ...Object.keys(starter),
    ...known.keys(),
  ]);
  const result = [];
  for (const symbol of symbols) {
    if (market === 'bist' && symbol === 'ALTINS1') continue;
    if (symbol !== 'ALTIN.S1' && !/^[A-Z0-9][A-Z0-9-]{0,18}$/.test(symbol)) continue;
    const name = starter[symbol] || known.get(symbol) || previous.get(symbol) || '';
    const extra = known.get(symbol) || '';
    const code = tidy(symbol),
      company = tidy(name);
    const text =
      code +
      ' ' +
      company +
      ' ' +
      (extra && extra !== name ? tidy(extra) : '') +
      ' ' +
      (aliases[symbol] ? tidy(aliases[symbol]) : '');
    result.push({ market, symbol, name, text, code, company });
  }
  return result;
}
export function searchAssets(index, query) {
  const q = tidy(query);
  if (!q) return index;
  const tokens = q.split(' ');
  const buckets = [[], [], [], [], []];
  for (const a of index) {
    if (!tokens.every((t) => a.text.includes(t))) continue;
    const priority =
      a.code === q
        ? 0
        : a.company === q
          ? 1
          : a.code.startsWith(q)
            ? 2
            : a.company.startsWith(q)
              ? 3
              : 4;
    buckets[priority].push(a);
  }
  return buckets.flat();
}
const cache = new Map();
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}
const storage = (m) => 'cep-payi-assets-v1-' + m;
function cached(m) {
  if (!cache.has(m)) cache.set(m, read(storage(m), {}));
  return cache.get(m);
}
const inflight = new Map();
async function loadDirectory(m) {
  if (!inflight.has(m))
    inflight.set(
      m,
      marketCatalog(m)
        .then(({ rows, asOf }) => {
          if (!Array.isArray(rows) || !rows.length) throw Error();
          const record = { rows, asOf, at: Date.now() };
          cache.set(m, record);
          try {
            localStorage.setItem(storage(m), JSON.stringify(record));
          } catch {}
        })
        .finally(() => inflight.delete(m)),
    );
  return inflight.get(m);
}
const groups = { bist: 'BIST', us: 'ABD', binance: 'Kripto', gold: 'Altın', fx: 'Döviz' };
export function chooseAsset(onSelect, start = 'bist') {
  let market = start,
    limit = 40,
    index = [],
    busy = false,
    offline = false;
  const pinned = read('cep-payi-favorites', []);
  const stars = new Set(Array.isArray(pinned) ? pinned.filter((s) => typeof s === 'string') : []);
  const held = [...(model().investments || [])].sort((a, b) =>
    (b.date + b.time).localeCompare(a.date + a.time),
  );
  const ownedKeys = new Set(held.map(assetKey));
  const sh = sheet({
    title: 'Varlık Seç',
    left: 'Vazgeç',
    cls: 'asset-sheet',
    body: `<div class="asset-browser">
  <div class="asset-switches">${Object.entries(groups)
    .map(
      ([m, v]) =>
        `<button data-market="${m}" aria-label="${m === 'binance' ? 'Kripto Para' : markets[m]}">${icon(marketIcons[m])}${v}</button>`,
    )
    .join('')}</div>
  <div class="asset-exchanges"><button data-exchange="binance">Binance · USDT</button><button data-exchange="binancetr">Binance TR · TL</button></div>
  <div class="asset-query">${icon('search')}<input type="text" enterkeyhint="search" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="72" aria-label="Varlık Ara"><button aria-label="Aramayı Temizle" data-clear hidden>${icon('x')}</button></div>
  </div>
  <div class="asset-results"></div>`,
  });
  const find = (s) => $(s, sh.body),
    input = find('input'),
    results = find('.asset-results');
  const stocks = () => market === 'bist' || market === 'us';
  function build() {
    const list = cached(market).rows || [];
    index = searchIndex(
      market,
      list,
      held.filter((t) => t.market === market),
      [...stars],
    );
  }
  function paint() {
    const q = input.value.trim(),
      rows = searchAssets(index, q);
    find('[data-clear]').hidden = !q;
    const title = stocks()
      ? market === 'bist'
        ? 'Hisseler ve Sertifikalar'
        : 'Hisseler'
      : cryptoMarket(market)
        ? 'Kripto Paralar'
        : market === 'gold'
          ? 'Altın Türleri'
          : 'Dövizler';
    let prev = '';
    let html = `<div class="asset-meta"><strong>${q ? 'Arama Sonuçları' : title}</strong><span role="status">${busy ? 'Liste güncelleniyor…' : (offline || cached(market).asOf ? 'Kayıtlı Liste · ' : '') + numCount(rows.length) + ' varlık'}</span></div>`;
    for (const a of rows.slice(0, limit)) {
      const key = assetKey(a),
        fav = stars.has(key),
        owned = ownedKeys.has(key);
      const group = fav
        ? 'Favorilerim'
        : owned
          ? 'İşlem Yaptıklarım'
          : Object.hasOwn(local[market], a.symbol)
            ? 'Hızlı Seçim'
            : 'Diğer Varlıklar';
      if (!q && group !== prev && (index.length > 40 || fav || owned || prev))
        html += `<div class="asset-divider">${group}</div>`;
      prev = group;
      const main = market === 'gold' ? a.name : a.symbol;
      const desc =
        market === 'gold'
          ? a.symbol === 'GRA'
            ? 'Gram'
            : 'Adet'
          : a.name || a.symbol + ' / ' + (market === 'binancetr' ? 'TRY' : 'USDT');
      html += `<div class="asset-result"><button data-pick-asset="${a.symbol}">${assetMark(a)}<span><strong>${esc(main)}</strong><small>${esc(desc)}</small></span><em>${quoteUnit(market)}</em></button><button class="asset-star" data-star="${a.symbol}" aria-label="${esc(main)} Favorisi" aria-pressed="${fav}">${icon('star')}</button></div>`;
    }
    if (rows.length > limit)
      html += '<button class="pill-btn large" data-more>Daha Fazla Göster</button>';
    if (!rows.length) {
      html += `<p>${busy ? 'Varlık listesi alınıyor.' : offline ? 'Kayıtlı listede eşleşme bulunamadı.' : 'Bu piyasada eşleşme bulunamadı.'}</p>`;
      if (!busy && (stocks() || cryptoMarket(market)) && /^[a-zA-Z0-9.-]+$/.test(q)) {
        try {
          const a = instrument(market, q);
          html += `<button class="pill-btn large" data-symbol-manual="${a.symbol}">${a.symbol} Sembolünü Kullan</button>`;
        } catch {}
      }
    }
    if (offline) html += '<button class="pill-btn large" data-retry>Listeyi Yenile</button>';
    results.innerHTML = html;
    logos(results);
  }
  async function switchTo(m, force = false) {
    const changed = market !== m;
    market = m;
    limit = 40;
    if (changed) {
      input.value = '';
      sh.body.scrollTop = 0;
    }
    const crypto = cryptoMarket(m);
    input.placeholder = stocks()
      ? 'Şirket adı veya sembol'
      : crypto
        ? 'Kripto para adı veya sembol'
        : m === 'gold'
          ? 'Altın türü ara'
          : 'Döviz ara';
    for (const b of $$('[data-market]', sh.body))
      b.setAttribute('aria-pressed', b.dataset.market === (crypto ? 'binance' : m));
    find('.asset-exchanges').hidden = !crypto;
    for (const b of $$('[data-exchange]', sh.body))
      b.setAttribute('aria-pressed', b.dataset.exchange === m);
    offline = false;
    busy = (crypto || stocks()) && (force || !cached(m).at || Date.now() - cached(m).at > 86400000);
    build();
    paint();
    if (!busy) return;
    try {
      await loadDirectory(m);
    } catch {
      if (market === m) offline = true;
    }
    if (sh.closed || market !== m) return;
    busy = false;
    build();
    paint();
  }
  function select(symbol) {
    const found = index.find((a) => a.symbol === symbol);
    const selected = { ...instrument(market, symbol), name: found?.name || '' };
    haptic();
    sh.close();
    onSelect(selected);
  }
  input.oninput = () => {
    limit = 40;
    sh.body.scrollTop = 0;
    paint();
  };
  input.onkeydown = (e) => {
    if (e.key !== 'Enter' || !input.value.trim() || e.isComposing) return;
    const rows = searchAssets(index, input.value);
    if (rows.length === 1 || rows[0]?.code === tidy(input.value)) select(rows[0].symbol);
    else input.blur();
  };
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.market || d.exchange) return switchTo(d.market || d.exchange);
    if (d.pickAsset || d.symbolManual) return select(d.pickAsset || d.symbolManual);
    if ('retry' in d) return switchTo(market, true);
    if ('clear' in d) {
      input.value = '';
      input.oninput();
      input.focus();
      return;
    }
    if ('more' in d) {
      limit += 60;
      paint();
      return;
    }
    if (d.star) {
      const key = market + ':' + d.star;
      if (stars.has(key)) stars.delete(key);
      else stars.add(key);
      try {
        localStorage.setItem('cep-payi-favorites', JSON.stringify([...stars]));
      } catch {}
      b.setAttribute('aria-pressed', stars.has(key));
      haptic();
    }
  };
  switchTo(market);
}
const numCount = (n) => n.toLocaleString('tr-TR');
