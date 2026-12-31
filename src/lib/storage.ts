import {
  type AnualItem,
  type ChecklistItem,
  type ComprovanteItem,
  type IrDataShape,
  type ManualRemessa,
  type RecDataShape,
  type SaqueItem,
  type WiseActivity,
  type WiseTransfer,
  cycleFix1615,
  isoDayOf,
  periodOfYm,
  ymOf,
  ymShift
} from './salroCalc';

export const LS = {
  salUrl: 'central-conn-salario-url',
  salKey: 'central-conn-salario-key',
  irUrl: 'central-conn-ir-url',
  irKey: 'central-conn-ir-key',
  recUrl: 'central-recibosUrl',
  recKey: 'central-recibosKey',
  venUrl: 'central-conn-vendas-url',
  venKey: 'central-conn-vendas-key',
  wiseUrl: 'central-conn-wise-url',
  wiseKey: 'central-conn-wise-key',
  cenUrl: 'central-conn-central-url',
  cenKey: 'central-conn-central-key',
  brapiKey: 'central-brapi-token',
  cacheSal: 'central-cache-salario',
  cacheIr: 'central-cache-ir',
  cacheRec: 'central-cache-recibos',
  cacheVen: 'central-cache-vendas',
  cacheWise: 'central-wise',
  checklist: 'central-checklist',
  demo: 'central-demo',
  remessas: 'central-remessas',
  saques: 'central-saques',
  comprovantes: 'central-comprovantes',
  anuais: 'central-anuais',
  seedsAplicadas: 'central-seeds-aplicadas',
  tombstones: 'central-tombstones',
  lastSyncOk: 'central-last-sync-ok',
  cycleStartDay: 'central-cycleStartDay',
  cycleCloseDay: 'central-cycleCloseDay',
  valoresOcultos: 'salro-valores-ocultos',
  nivelManual: 'central-nivel-liberdade-manual',
  conta: 'sm-conta',
  theme: 'salro-central-theme'
} as const;

export const GATE_DATA_KEYS = [
  LS.checklist,
  LS.remessas,
  LS.cacheSal,
  LS.cacheRec,
  LS.cacheIr,
  LS.cacheVen,
  LS.salUrl,
  LS.recUrl,
  'central-diario-snapshot'
];

export type ConnId = 'sal' | 'ir' | 'rec' | 'ven' | 'wise' | 'cen';

export const CONN_KEYS: Record<ConnId, { url: string; key: string; label: string; desc: string }> = {
  sal: { url: LS.salUrl, key: LS.salKey, label: 'Salário JP', desc: 'Leitura dos holerites e meses fechados' },
  rec: { url: LS.recUrl, key: LS.recKey, label: 'Recibos JP', desc: 'Leitura de gastos e contas a vencer' },
  ir: { url: LS.irUrl, key: LS.irKey, label: 'Meu IR', desc: 'Leitura da carteira, proventos e meta' },
  ven: { url: LS.venUrl, key: LS.venKey, label: 'Salro Vendas', desc: 'Leitura de faturamento e lucro' },
  wise: { url: LS.wiseUrl, key: LS.wiseKey, label: 'Wise (Remessas)', desc: 'Somente leitura das transferências JPY → BRL' },
  cen: { url: LS.cenUrl, key: LS.cenKey, label: 'Ponte da Central', desc: 'Sincroniza checklist, remessas, anuais e saques' }
};

export const APP_URLS = {
  sal: 'https://regesmassao.github.io/meu-salario-japao/',
  rec: 'https://regesmassao.github.io/-meus-recibos-jp/',
  ir: 'https://regesmassao.github.io/minha-declaracao-ir/',
  ven: 'https://regesmassao.github.io/salro-vendas/'
} as const;

export const store = {
  get<T>(k: string, fallback: T): T {
    try {
      const v = localStorage.getItem(k);
      return v == null ? fallback : (JSON.parse(v) as T);
    } catch {
      /* armazenamento indisponível ou JSON inválido: usa valor padrão */
      return fallback;
    }
  },
  set(k: string, v: unknown): boolean {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      /* Sem espaço/indisponível: quem chama decide avisar — nunca
         fingir que salvou (bug Recibos v3.3.12). */
      return false;
    }
  },
  getRaw(k: string, fallback = ''): string {
    try {
      const v = localStorage.getItem(k);
      return v == null ? fallback : v;
    } catch {
      /* armazenamento indisponível: usa valor padrão */
      return fallback;
    }
  },
  setRaw(k: string, v: string): void {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* armazenamento indisponível: segue sem travar a interface */
    }
  }
};

/* Importar deste aparelho (v3.3.8, #13): os apps Salro moram na mesma
   origem (regesmassao.github.io), entao o localStorage e compartilhado
   entre os caminhos. A Central le link+chave ja salvos pelo outro app
   neste aparelho e preenche so o que estiver vazio — nunca sobrescreve,
   nunca exibe nem loga o valor; a tela confirma so com selo. */
export const FONTES_APARELHO: Partial<Record<ConnId, { url: string; key: string }>> = {
  sal: { url: 'msj-driveUrl', key: 'msj-driveKey' },
  rec: { url: 'rec-driveUrl', key: 'rec-driveKey' },
  ven: { url: 'ven-driveUrl', key: 'ven-driveKey' }
};

export function lerFonteAparelho(id: ConnId): { url: string; key: string } {
  if (id === 'ir') {
    try {
      const cfg = JSON.parse(store.getRaw('mdi-nuvem', '{}')) as { url?: string; key?: string };
      return { url: (cfg.url || '').trim(), key: (cfg.key || '').trim() };
    } catch {
      /* config do Meu IR ilegivel neste aparelho: nada a importar */
      return { url: '', key: '' };
    }
  }
  const fonte = FONTES_APARELHO[id];
  if (!fonte) return { url: '', key: '' };
  return { url: store.getRaw(fonte.url).trim(), key: store.getRaw(fonte.key).trim() };
}

export function importarDoAparelho(
  atuais: Record<ConnId, { url: string; key: string }>
): { valores: Record<ConnId, { url: string; key: string }>; importados: ConnId[] } {
  const valores = { ...atuais };
  const importados: ConnId[] = [];
  (Object.keys(atuais) as ConnId[]).forEach((id) => {
    const fonte = lerFonteAparelho(id);
    if (!fonte.url || !fonte.key) return;
    const url = atuais[id].url.trim() || fonte.url;
    const key = atuais[id].key.trim() || fonte.key;
    if (url !== atuais[id].url || key !== atuais[id].key) {
      valores[id] = { url, key };
      importados.push(id);
    }
  });
  return { valores, importados };
}


/* Chave brapi (v3.3.10, #17): cotações automáticas da carteira lida do
   Meu IR. Fica só neste aparelho, fora de backup/exportação; nasce
   mascarada na tela, nunca é exibida em confirmação nem logada.
   Importa do Meu IR neste aparelho (mdi-brapi-token, mesma origem) sem
   sobrescrever chave já salva na Central; ao salvar aqui, grava também
   na chave do Meu IR para os dois apps compartilharem neste aparelho. */
export const BRAPI_FONTE_MEUI_R = 'mdi-brapi-token';

export function lerChaveBrapi(): string {
  return store.getRaw(LS.brapiKey).trim();
}

export function importarChaveBrapiDoAparelho(): { chave: string; importada: boolean } {
  const atual = lerChaveBrapi();
  if (atual) return { chave: atual, importada: false };
  const doMeuIr = store.getRaw(BRAPI_FONTE_MEUI_R).trim();
  if (!doMeuIr) return { chave: '', importada: false };
  store.setRaw(LS.brapiKey, doMeuIr);
  return { chave: doMeuIr, importada: true };
}

export function salvarChaveBrapi(chave: string): void {
  const v = chave.trim();
  store.setRaw(LS.brapiKey, v);
  store.setRaw(BRAPI_FONTE_MEUI_R, v);
}

/* Busca cotações na brapi.dev para os ativos de bolsa da carteira do
   Meu IR (Tesouro fica manual) e devolve as quotes atualizadas por id
   do ativo. Falha de rede/token não apaga cotação anterior: quem chama
   mantém o cache como estava. A chave vai só na chamada à brapi. */
export async function buscarCotacoesBrapi(
  irData: IrDataShape | null,
  chave: string
): Promise<{ quotes: Record<string, { value: number; date: string; time: string; source: string; nome?: string }>; aplicadas: number } | null> {
  const token = chave.trim();
  const assets = ((irData && irData.assets) || []).filter(
    (a) => a && a.id && a.type !== 'tesouro' && /^[A-Z0-9]{4,8}$/.test(String(a.ticker || '').trim().toUpperCase())
  );
  if (!token || !assets.length) return null;
  const tickers = Array.from(new Set(assets.map((a) => String(a.ticker).trim().toUpperCase())));
  const res = await fetch(
    `https://brapi.dev/api/quote/${tickers.map((t) => encodeURIComponent(t)).join(',')}?token=${encodeURIComponent(token)}`
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as {
    results?: Array<{ symbol?: string; regularMarketPrice?: number; regularMarketTime?: string; longName?: string; shortName?: string }>;
  };
  const porTicker = new Map<string, { value: number; date: string; time: string; nome?: string }>();
  (Array.isArray(json.results) ? json.results : []).forEach((r) => {
    const symbol = String(r.symbol || '').trim().toUpperCase();
    const value = Number(r.regularMarketPrice);
    if (!symbol || !Number.isFinite(value) || value <= 0) return;
    const when = r.regularMarketTime ? new Date(r.regularMarketTime) : new Date();
    const valid = !Number.isNaN(when.getTime());
    porTicker.set(symbol, {
      value,
      date: valid ? isoDayOf(when) : isoDayOf(new Date()),
      time: valid ? when.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '',
      nome: r.longName || r.shortName || undefined
    });
  });
  const quotes: Record<string, { value: number; date: string; time: string; source: string; nome?: string }> = {};
  let aplicadas = 0;
  assets.forEach((a) => {
    const q = porTicker.get(String(a.ticker).trim().toUpperCase());
    if (!q) return;
    const anterior = irData?.quotes?.[a.id] as { nome?: string } | undefined;
    quotes[a.id] = { ...q, source: 'brapi', nome: q.nome || anterior?.nome };
    aplicadas += 1;
  });
  return aplicadas ? { quotes, aplicadas } : null;
}

export function runCycleMigration1615(): void {
  try {
    if (!store.getRaw('central-cycleFix1615', '')) {
      const fix = cycleFix1615(store.getRaw(LS.cycleCloseDay, ''));
      if (fix) {
        store.setRaw(LS.cycleCloseDay, fix.closeDay);
        store.setRaw(LS.cycleStartDay, fix.startDay);
      }
      store.setRaw('central-cycleFix1615', '1');
    }
  } catch {
    /* armazenamento indisponível: segue com ciclo atual */
  }
}

export const SEED_CHECKLIST: ChecklistItem[] = [
  { id: 'seed-gensen', text: 'Levar os dois Gensen à fábrica', due: null, done: false },
  { id: 'seed-holerite-out', text: 'Holerite de outubro da Creative — chega 30/11', due: '2026-11-30', done: false },
  { id: 'seed-ebina', text: 'Boletos do juminzei de Ebina — aguardar chegada (1ª parcela do casal ¥42.350)', due: null, done: false },
  { id: 'seed-aluguel', text: 'Aluguel de dezembro — ¥90.000 (confirmar dia e forma de pagamento)', due: null, done: false },
  { id: 'seed-contrato', text: 'Documento de correção do contrato — aguardando a administradora', due: null, done: false }
];

export const SEED_NOVOS: ChecklistItem[] = [
  { id: 'seed-jum-samukawa-2', text: 'Juminzei de Samukawa — 2ª parcela do casal ¥42.350 (referente à renda de 2025)', due: '2026-12-31', done: false },
  { id: 'seed-jum-samukawa-3', text: 'Juminzei de Samukawa — 3ª parcela do casal ¥42.350 (referente à renda de 2025)', due: '2027-01-31', done: false },
  { id: 'seed-jum-samukawa-4', text: 'Juminzei de Samukawa — 4ª parcela do casal ¥42.350 (referente à renda de 2025)', due: '2027-02-28', done: false },
  { id: 'seed-jum-2027', text: 'Juminzei 2027 — referente à renda de 2026: a cobrança chega ~junho/2027; guardar ¥30.000/mês (estimativa)', due: null, done: false }
];

export const ANUAIS_SEED: AnualItem[] = [
  {
    id: 'anual-juminzei-2027',
    name: 'Juminzei — referente à renda de 2026 (estimativa)',
    amountYear: 360000,
    dueMonth: 6,
    note: 'ESTIMATIVA (¥30.000/mês) — refinar com o Gensen; a cobrança chega em junho de 2027'
  },
  {
    id: 'anual-renovacao-contrato',
    name: 'Renovação do contrato — taxa + seguro incêndio (estimativa)',
    amountYear: 53500,
    dueMonth: 10,
    note: 'Pacote de 2 anos estimado em ¥107.000, dividido por ano pra provisão mensal. ESTIMATIVA.'
  },
  {
    id: 'anual-limpeza-saida',
    name: 'Limpeza de saída do apartamento — pior caso (estimativa)',
    amountYear: 39000,
    dueMonth: 10,
    note: 'Meta total ¥78.000 (limpeza + ar-condicionado). Provisão de metade por ano. ESTIMATIVA.'
  }
];

export function loadInitialChecklist(): ChecklistItem[] {
  let items = store.get<ChecklistItem[] | null>(LS.checklist, null);
  if (!Array.isArray(items)) {
    items = SEED_CHECKLIST.slice();
    store.set(LS.checklist, items);
  }
  const aplicadas = store.get<string[]>(LS.seedsAplicadas, []);
  const seen = new Set(Array.isArray(aplicadas) ? aplicadas : []);
  let changed = false;
  SEED_NOVOS.forEach((s) => {
    if (seen.has(s.id)) return;
    if (!items!.some((i) => i.id === s.id)) {
      items!.push({ ...s });
    }
    seen.add(s.id);
    changed = true;
  });
  if (changed) {
    store.set(LS.checklist, items);
    store.set(LS.seedsAplicadas, Array.from(seen));
  }
  return items;
}

export function loadInitialAnuais(): AnualItem[] {
  const items = store.get<AnualItem[] | null>(LS.anuais, null);
  if (!Array.isArray(items)) {
    store.set(LS.anuais, ANUAIS_SEED.slice());
    return ANUAIS_SEED.slice();
  }
  return items;
}

export function loadInitialRemessas(): ManualRemessa[] {
  const items = store.get<ManualRemessa[]>(LS.remessas, []);
  return Array.isArray(items) ? items : [];
}

export function loadInitialSaques(): SaqueItem[] {
  const items = store.get<SaqueItem[]>(LS.saques, []);
  return Array.isArray(items) ? items : [];
}

export function loadInitialComprovantes(): ComprovanteItem[] {
  const items = store.get<ComprovanteItem[]>(LS.comprovantes, []);
  return Array.isArray(items) ? items : [];
}

export function hasExistingUserData(): boolean {
  for (const key of GATE_DATA_KEYS) {
    const v = store.getRaw(key, '').trim();
    if (v && v !== '{}' && v !== '[]' && v !== 'null') return true;
  }
  return false;
}

export function getSavedAccount(): { email: string; token: string; liberados?: string[] } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(LS.conta) || 'null');
    return raw && raw.token ? raw : null;
  } catch {
    /* conta local ausente ou inválida */
    return null;
  }
}

export function makeDemoData(ref: Date): {
  salInner: Record<string, unknown>;
  irData: IrDataShape;
  recData: RecDataShape;
  venData: Record<string, unknown>;
  wiseTransfers: WiseTransfer[];
  wiseActivities: WiseActivity[];
  updatedAt: string;
} {
  const ym = ymOf(ref);
  const msjInner: Record<string, unknown> = {
    'msj-employees': JSON.stringify([
      { id: 'principal', name: 'Ana (demo)' },
      { id: 'demo2', name: 'Bruno (demo)' }
    ])
  };
  msjInner[`msj-v4-3-months-${ym}`] = JSON.stringify({ gross: 286000, net: 212400 });
  msjInner[`msj-func-demo2-months-${ym}`] = JSON.stringify({ gross: 243000, net: 178900 });
  [
    [278000, 205100, 236000, 172300],
    [291000, 216800, 240000, 175900],
    [283000, 209400, 238000, 174100],
    [295000, 219900, 246000, 180200]
  ].forEach((v, i) => {
    const m = ymShift(ym, -(i + 1));
    msjInner[`msj-v4-3-months-${m}`] = JSON.stringify({ gross: v[0], net: v[1] });
    msjInner[`msj-func-demo2-months-${m}`] = JSON.stringify({ gross: v[2], net: v[3] });
  });
  for (let d = 1; d <= 9; d++) msjInner[`msj-v4-2-days-${ym}-0${d}`] = JSON.stringify({ in: '09:00', out: '17:45' });
  for (let d = 1; d <= 8; d++) msjInner[`msj-func-demo2-days-${ym}-0${d}`] = JSON.stringify({ in: '09:00', out: '17:45' });

  const hp: Record<string, number> = {};
  const base = [95, 130, 110, 160, 140, 175, 150, 190, 170, 205, 185, 220];
  for (let i = 11; i >= 0; i--) hp[ymShift(ym, -i)] = base[11 - i];

  const irData: IrDataShape = {
    assets: [
      { id: 'd1', ticker: 'DEMO3', type: 'acao' },
      { id: 'd2', ticker: 'DEMF11', type: 'fii' },
      { id: 'd3', ticker: 'DEME11', type: 'etf' },
      { id: 'd4', ticker: 'Tesouro Demo', type: 'tesouro' }
    ],
    operations: [
      { id: 'o1', assetId: 'd1', side: 'compra', date: `${ymShift(ym, -14)}-12`, qty: 100, price: 100, fees: 0 },
      { id: 'o2', assetId: 'd2', side: 'compra', date: `${ymShift(ym, -13)}-08`, qty: 200, price: 85, fees: 0 },
      { id: 'o3', assetId: 'd3', side: 'compra', date: `${ymShift(ym, -3)}-15`, qty: 50, price: 130, fees: 0 },
      { id: 'o4', assetId: 'd4', side: 'compra', date: `${ymShift(ym, -1)}-20`, qty: 1, price: 9000, fees: 0 }
    ],
    quotes: {},
    histProventos: hp,
    metaObjetivo: 2000000,
    placarLiberdade: {
      nivelAtual: 'trabalhador',
      emTransicaoPara: 'jogador',
      evidencia: 'Exemplo de demonstração: sobra todo mês e investe.',
      proximoPortao: 'Primeira venda real recorrente.',
      placarData: ym
    }
  };

  const DAY = 86400000;
  const recData: RecDataShape = {
    items: [
      { id: 'r1', type: 'recibo', date: isoDayOf(ref), store: 'Supermercado (demo)', amount: 12480, dueDate: null, paid: false },
      { id: 'r2', type: 'recibo', date: isoDayOf(ref), store: 'Konbini (demo)', amount: 1360, dueDate: null, paid: false },
      { id: 'r3', type: 'conta', date: isoDayOf(new Date(ref.getTime() - 5 * DAY)), store: 'Conta de luz (demo)', amount: 6540, dueDate: isoDayOf(new Date(ref.getTime() + 4 * DAY)), paid: false },
      { id: 'r4', type: 'conta', date: isoDayOf(new Date(ref.getTime() - 9 * DAY)), store: 'Conta de água (demo)', amount: 3280, dueDate: isoDayOf(new Date(ref.getTime() - 2 * DAY)), paid: false },
      { id: 'r5', type: 'conta', date: isoDayOf(new Date(ref.getTime() - 6 * DAY)), store: 'Internet (demo)', amount: 4180, dueDate: isoDayOf(new Date(ref.getTime() + 9 * DAY)), paid: true },
      { id: 'r6', type: 'recibo', date: `${ymShift(ym, -1)}-10`, store: 'Supermercado (demo)', amount: 86400, dueDate: null, paid: false },
      { id: 'r7', type: 'conta', date: `${ymShift(ym, -1)}-02`, store: 'Aluguel (demo)', amount: 90000, dueDate: `${ymShift(ym, -1)}-27`, paid: true },
      { id: 'r8', type: 'recibo', date: `${ymShift(ym, -2)}-11`, store: 'Supermercado (demo)', amount: 91200, dueDate: null, paid: false },
      { id: 'r9', type: 'conta', date: `${ymShift(ym, -2)}-03`, store: 'Aluguel (demo)', amount: 90000, dueDate: `${ymShift(ym, -2)}-27`, paid: true },
      { id: 'r10', type: 'recibo', date: `${ymShift(ym, -3)}-09`, store: 'Supermercado (demo)', amount: 79800, dueDate: null, paid: false },
      { id: 'r11', type: 'conta', date: `${ymShift(ym, -3)}-04`, store: 'Aluguel (demo)', amount: 90000, dueDate: `${ymShift(ym, -3)}-27`, paid: true },
      { id: 'r12', type: 'recibo', date: `${ymShift(ym, -4)}-12`, store: 'Supermercado (demo)', amount: 88300, dueDate: null, paid: false },
      { id: 'r13', type: 'conta', date: `${ymShift(ym, -4)}-05`, store: 'Aluguel (demo)', amount: 90000, dueDate: `${ymShift(ym, -4)}-27`, paid: true }
    ]
  };

  const per = periodOfYm(ym, null);
  const venData: Record<string, unknown> = {
    config: { taxPct: 20, fees: { kiwify: { pct: 8.99, fixed: 2.49 } } },
    despesas: [],
    vendas: [1, 2, 3].map((i) => ({
      id: `dv${i}`, date: isoDayOf(ref), product: 'Miniguia Japão (demo)', channel: 'kiwify', gross: 47
    })),
    resumo: {
      periodo: { inicio: per.start, fim: per.end, rotulo: per.label, ciclo: false, diaInicio: 1, diaFechamento: per.diaFechamento },
      mes: { qtd: 3, bruto: 14100, liquido: 12084, reserva: 2418, lucro: 9666 },
      totais: { qtd: 3, bruto: 14100, lucro: 9666 }
    }
  };

  const wiseTransfers: WiseTransfer[] = [
    { id: 101, date: isoDayOf(new Date(ref.getTime() - 4 * DAY)), jpy: 50000, brl: 1845.2, rate: 0.0369, status: 'outgoing_payment_sent' },
    { id: 102, date: `${ymShift(ym, -1)}-19`, jpy: 60000, brl: 2190.5, rate: 0.0365, status: 'funds_converted' }
  ];

  const wiseActivities: WiseActivity[] = [
    { id: 201, date: isoDayOf(new Date(ref.getTime() - 7 * DAY)), kind: 'adicao', jpy: 20000, title: 'Adição Yucho (demo)', status: 'COMPLETED' }
  ];

  return { salInner: msjInner, irData, recData, venData, wiseTransfers, wiseActivities, updatedAt: ref.toISOString() };
}


/* Cache leve das pontes (v3.3.12): o backup do Recibos carrega foto
   (data:image) e texto OCR de cada item — vários MB. Guardar isso no
   localStorage da Central estourava a cota, a gravação falhava em
   silêncio e a tela dizia "Recibos JP ✓" com o cartão vazio
   ("Sem conexão / Configure a ponte"). A Central só lê números:
   o cache guarda só os campos que ela usa, sem foto/OCR/linhas. */
const CAMPOS_RECIBO_CACHE = ['id', 'type', 'date', 'store', 'place', 'amount', 'category', 'dueDate', 'validUntil', 'paid'] as const;

export function compactarCachePonte(id: ConnId, raw: unknown): unknown {
  const semPesados = (v: unknown): unknown => {
    if (typeof v === 'string') return v.startsWith('data:') && v.length > 2000 ? '' : v;
    if (Array.isArray(v)) return v.map(semPesados);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      Object.entries(v as Record<string, unknown>).forEach(([k, val]) => {
        if (k === 'photo' || k === 'foto' || k === 'ocrText') return;
        out[k] = semPesados(val);
      });
      return out;
    }
    return v;
  };
  if (id !== 'rec' || !raw || typeof raw !== 'object') return semPesados(raw);
  const r = raw as Record<string, unknown>;
  const payload = (r.data && typeof r.data === 'object' ? r.data : r) as Record<string, unknown>;
  const items = Array.isArray(payload.items) ? payload.items : [];
  const leves = items
    .filter((it) => it && typeof it === 'object')
    .map((it) => {
      const src = it as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      CAMPOS_RECIBO_CACHE.forEach((k) => { if (src[k] !== undefined) out[k] = src[k]; });
      return out;
    });
  const leve = {
    app: payload.app, version: payload.version, exportedAt: payload.exportedAt,
    items: leves, deleted: Array.isArray(payload.deleted) ? payload.deleted : []
  };
  return r.data && typeof r.data === 'object'
    ? { exists: r.exists, updatedAt: r.updatedAt, data: leve }
    : leve;
}

/* Leitura válida ou erro visível (v3.3.12): ponte que responde sem
   backup, ou Recibos sem items, NÃO é sucesso — nada de ✓ silencioso. */
export function validarLeituraPonte(id: ConnId, raw: unknown): void {
  if (!raw || typeof raw !== 'object') throw new Error('resposta vazia da ponte');
  const r = raw as Record<string, unknown>;
  if (r.exists === false) throw new Error('ainda sem backup na nuvem — abra o app e sincronize');
  if (id === 'rec') {
    const payload = (r.data && typeof r.data === 'object' ? r.data : r) as Record<string, unknown>;
    if (!Array.isArray(payload.items)) throw new Error('backup do Recibos sem itens legíveis');
  }
}

export function extractInnerData<T>(raw: unknown): T | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const level1 = r.data && typeof r.data === 'object' ? (r.data as Record<string, unknown>) : r;
  if (level1.data && typeof level1.data === 'object' && !Array.isArray(level1.data)) {
    return level1.data as T;
  }
  return level1 as T;
}

export async function fetchBridgeJson(url: string, key: string, action = 'read'): Promise<unknown> {
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}key=${encodeURIComponent(key)}&action=${encodeURIComponent(action)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data && typeof data === 'object' && (data as { ok?: boolean }).ok === false) {
    throw new Error(String((data as { error?: string }).error || 'erro da ponte'));
  }
  return data;
}
