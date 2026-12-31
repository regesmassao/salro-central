export interface ChecklistItem {
  id: string;
  text: string;
  due: string | null;
  done: boolean;
  updatedAt?: number;
  createdAt?: number;
}

export interface ManualRemessa {
  id: string;
  date: string;
  jpy: number;
  brl: number;
  note?: string;
  updatedAt?: number;
  createdAt?: number;
}

export interface WiseTransfer {
  id: string | number;
  date: string;
  jpy: number;
  brl: number;
  rate?: number | null;
  status: string;
}

export interface WiseActivity {
  id?: string | number;
  date: string;
  kind: 'envio' | 'adicao' | 'gasto' | 'taxa' | 'outro';
  jpy: number;
  title?: string;
  status?: string;
}

export interface MergedRemessa {
  id: string;
  wiseId?: string | number;
  date: string;
  jpy: number;
  brl: number;
  rate?: number | null;
  source: 'wise' | 'manual';
}

export interface SaqueItem {
  id: string;
  personId: string;
  date: string;
  amount: number;
  updatedAt?: number;
  createdAt?: number;
}

export interface AnualItem {
  id: string;
  name: string;
  amountYear: number;
  dueMonth: number | null;
  note?: string;
  updatedAt?: number;
  createdAt?: number;
}

export interface ComprovanteItem {
  id: string;
  favorecido: string;
  emissor: string;
  valorBrl: number | null;
  vencimento: string | null;
  pagoEm: string | null;
  updatedAt?: number;
  createdAt?: number;
}

export interface Tombstone {
  col: OwnCol;
  id: string;
  deletedAt: number;
}

export type OwnCol = 'checklist' | 'remessas' | 'comprovantes' | 'anuais' | 'saques';

export const OWN_COLS: OwnCol[] = ['checklist', 'remessas', 'comprovantes', 'anuais', 'saques'];

export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MESES_FULL = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

export const pad2 = (n: number): string => String(n).padStart(2, '0');

export const ymOf = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;

export const isoDayOf = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function ymShift(ym: string, n: number): string {
  let [y, m] = ym.split('-').map(Number);
  m += n;
  while (m < 1) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  return `${y}-${pad2(m)}`;
}

export const ymLabel = (ym: string): string => {
  const parts = ym.split('-');
  return `${MESES[Number(parts[1]) - 1]}/${parts[0].slice(2)}`;
};

export function validCycleDay(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 && n <= 31 && Math.round(n) === n ? n : null;
}

export function cycleStartDayForClose(D: number): number {
  return D >= 31 ? 1 : D + 1;
}

export function cycleCloseDayForStart(S: number): number {
  return S <= 1 ? 31 : S - 1;
}

export function cycleFix1615(closeDayRaw: string): { startDay: string; closeDay: string } | null {
  return String(closeDayRaw) === '25' ? { startDay: '16', closeDay: '15' } : null;
}

export function lastDayOfMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate();
}

export function cycleClosingDay(y: number, m: number, D: number): number {
  return Math.min(D, lastDayOfMonth(y, m));
}

export function periodKeyOf(iso: string | null | undefined, closeDay: number | null | undefined): string {
  if (!iso) return '';
  const s = String(iso);
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7)) - 1;
  const d = Number(s.slice(8, 10));
  if (!y || m < 0 || m > 11 || !d) return s.slice(0, 7);
  const D = validCycleDay(closeDay);
  if (!D) return s.slice(0, 7);
  if (d <= cycleClosingDay(y, m, D)) return `${y}-${pad2(m + 1)}`;
  const nd = new Date(y, m + 1, 1);
  return `${nd.getFullYear()}-${pad2(nd.getMonth() + 1)}`;
}

export function periodRange(y: number, m: number, closeDay: number | null | undefined): { start: string; end: string } {
  const D = validCycleDay(closeDay);
  const iso = (yy: number, mm: number, dd: number) => `${yy}-${pad2(mm + 1)}-${pad2(dd)}`;
  if (!D) return { start: iso(y, m, 1), end: iso(y, m, lastDayOfMonth(y, m)) };
  const end = iso(y, m, cycleClosingDay(y, m, D));
  const prev = new Date(y, m - 1, 1);
  const startDate = new Date(prev.getFullYear(), prev.getMonth(), cycleClosingDay(prev.getFullYear(), prev.getMonth(), D) + 1);
  return { start: iso(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()), end };
}

export function periodRangeLabel(y: number, m: number, closeDay: number | null | undefined): string {
  const r = periodRange(y, m, closeDay);
  const sd = Number(r.start.slice(8, 10)), sm = Number(r.start.slice(5, 7)) - 1, sy = Number(r.start.slice(0, 4));
  const ed = Number(r.end.slice(8, 10)), em = Number(r.end.slice(5, 7)) - 1, ey = Number(r.end.slice(0, 4));
  if (sy !== ey) return `${sd} ${MESES[sm]} ${sy} – ${ed} ${MESES[em]} ${ey}`;
  if (sm === em) return `${sd}–${ed} ${MESES[em]}`;
  return `${sd} ${MESES[sm]} – ${ed} ${MESES[em]}`;
}

export interface PeriodInfo {
  key: string;
  start: string;
  end: string;
  label: string;
  ciclo: boolean;
  diaInicio: number;
  diaFechamento: number;
}

export function periodOfYm(ym: string, closeDay: number | null | undefined): PeriodInfo {
  const D = validCycleDay(closeDay);
  const y = Number(String(ym).slice(0, 4));
  const m = Number(String(ym).slice(5, 7)) - 1;
  const r = periodRange(y, m, D);
  return {
    key: ym,
    start: r.start,
    end: r.end,
    label: periodRangeLabel(y, m, D),
    ciclo: !!D,
    diaInicio: D ? cycleStartDayForClose(D) : 1,
    diaFechamento: D || lastDayOfMonth(y, m)
  };
}

export const periodOfDate = (iso: string, D: number | null | undefined): PeriodInfo =>
  periodOfYm(periodKeyOf(iso, D), D);

export function fmtJPY(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  const sign = v < 0 ? '−' : '';
  return `${sign}¥ ${Math.round(Math.abs(v)).toLocaleString('pt-BR')}`;
}

export function fmtBRL(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  const sign = v < 0 ? '−' : '';
  return `${sign}R$ ${Math.abs(Number(v)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtBRL0(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  const sign = v < 0 ? '−' : '';
  return `${sign}R$ ${Math.round(Math.abs(v)).toLocaleString('pt-BR')}`;
}

export function fmtPct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}%`;
}

export function fmtPctPlain(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  return `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}%`;
}

export function fmtDateBR(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function moneyTone(value: number | null | undefined, kind?: 'total' | 'out' | 'in'): string {
  if (value == null || !Number.isFinite(Number(value))) return 'text-foreground';
  const v = Number(value);
  if (v < 0) return 'text-money-neg';
  if (v === 0) return 'text-foreground';
  if (kind === 'total') return 'text-money-pos';
  if (kind === 'out') return 'text-money-neg';
  return 'text-foreground';
}

export function parseSafe<T>(v: unknown, fallback: T): T {
  if (v == null) return fallback;
  if (typeof v === 'object') return v as T;
  try {
    return JSON.parse(String(v)) as T;
  } catch {
    /* JSON inválido salvo no cache: retorna fallback seguro */
    return fallback;
  }
}

export function msjMonthYm(inner: Record<string, unknown> | null, ym: string) {
  const employees = parseSafe<Array<{ id: string; name?: string }>>(inner && inner['msj-employees'], []);
  const list = (Array.isArray(employees) ? employees : []).map((emp) => {
    const isPrincipal = emp.id === 'principal';
    const snapKey = isPrincipal ? `msj-v4-3-months-${ym}` : `msj-func-${emp.id}-months-${ym}`;
    const daysPrefix = isPrincipal ? `msj-v4-2-days-${ym}-` : `msj-func-${emp.id}-days-${ym}-`;
    const snap = parseSafe<{ net?: number; gross?: number } | null>(inner && inner[snapKey], null);
    let days = 0;
    if (inner) {
      for (const k in inner) {
        if (k.startsWith(daysPrefix)) days++;
      }
    }
    return {
      id: emp.id,
      name: emp.name || emp.id,
      hasSnap: !!snap,
      net: snap ? Number(snap.net) || 0 : null,
      gross: snap ? Number(snap.gross) || 0 : null,
      days
    };
  });
  const withSnap = list.filter((e) => e.hasSnap);
  return {
    ym,
    employees: list,
    totalNet: withSnap.reduce((s, e) => s + (e.net || 0), 0),
    totalGross: withSnap.reduce((s, e) => s + (e.gross || 0), 0),
    complete: list.length > 0 && withSnap.length === list.length,
    anySnap: withSnap.length > 0,
    totalDays: list.reduce((s, e) => s + e.days, 0)
  };
}

const CLASS_LABEL: Record<string, string> = {
  acao: 'Ações',
  fii: 'FIIs',
  etf: 'ETFs',
  tesouro: 'Tesouro Direto'
};

export interface IrDataShape {
  assets?: Array<{ id: string; ticker?: string; type?: string }>;
  operations?: Array<{ id?: string; assetId: string; side: 'compra' | 'venda'; date?: string; qty: number; price: number; fees?: number }>;
  quotes?: Record<string, { value?: number | null; date?: string }>;
  histProventos?: Record<string, number>;
  metaObjetivo?: number;
  placarLiberdade?: {
    nivelAtual?: string;
    emTransicaoPara?: string;
    evidencia?: string;
    proximoPortao?: string;
    placarData?: string;
  };
}

export function irPositionsAt(data: IrDataShape | null, dateIso: string | null) {
  const ops = ((data && data.operations) || [])
    .filter((op) => op && typeof op.date === 'string')
    .slice()
    .sort((a, b) => ((a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : 0));
  const pos: Record<string, { qty: number; cost: number; pm: number }> = {};
  ops.forEach((op) => {
    if (dateIso && (op.date || '') > dateIso) return;
    const p = pos[op.assetId] || (pos[op.assetId] = { qty: 0, cost: 0, pm: 0 });
    const q = Number(op.qty) || 0, pr = Number(op.price) || 0, f = Number(op.fees) || 0;
    if (op.side === 'compra') { p.cost += q * pr + f; p.qty += q; }
    else if (op.side === 'venda') {
      p.cost -= q * p.pm;
      p.qty -= q;
      if (p.qty < 1e-9) { p.qty = 0; p.cost = 0; }
    }
    p.pm = p.qty > 0 ? p.cost / p.qty : 0;
  });
  return pos;
}

export function irCostAt(data: IrDataShape | null, dateIso: string | null): number {
  const pos = irPositionsAt(data, dateIso);
  let total = 0;
  Object.keys(pos).forEach((id) => { if (pos[id].qty > 0) total += pos[id].cost; });
  return total;
}

export function irMarket(data: IrDataShape | null) {
  const amap: Record<string, { id: string; type?: string }> = {};
  ((data && data.assets) || []).forEach((a) => { amap[a.id] = a; });
  const pos = irPositionsAt(data, null);
  const quotes = (data && data.quotes) || {};
  let market = 0, ok = true, any = false, mDate = '';
  Object.keys(pos).forEach((aid) => {
    const p = pos[aid];
    if (p.qty <= 0) return;
    any = true;
    const q = quotes[aid];
    if (!q || q.value == null) { ok = false; return; }
    market += amap[aid]?.type === 'tesouro' ? Number(q.value) : p.qty * Number(q.value);
    if (q.date && q.date > mDate) mDate = q.date;
  });
  return { market: ok && any ? market : null, marketDate: mDate };
}

export function irSummary(data: IrDataShape | null) {
  const assets = (data && data.assets) || [];
  const ops = (data && data.operations) || [];
  const amap: Record<string, { type?: string }> = {};
  assets.forEach((a) => { amap[a.id] = a; });
  const pos: Record<string, { qty: number; cost: number }> = {};
  ops.forEach((op) => {
    const p = pos[op.assetId] || (pos[op.assetId] = { qty: 0, cost: 0 });
    const q = Number(op.qty) || 0, price = Number(op.price) || 0, fees = Number(op.fees) || 0;
    if (op.side === 'compra') { p.cost += q * price + fees; p.qty += q; }
    else if (op.side === 'venda' && p.qty > 0) {
      const avg = p.cost / p.qty;
      p.cost -= avg * q; p.qty -= q;
      if (p.qty <= 0) { p.qty = 0; p.cost = 0; }
    }
  });
  let totalCost = 0;
  const classMap: Record<string, number> = {};
  const quotes = (data && data.quotes) || {};
  let market = 0, marketOk = true, marketDate = '';
  Object.keys(pos).forEach((aid) => {
    const p = pos[aid];
    if (p.qty <= 0) return;
    totalCost += p.cost;
    const type = amap[aid]?.type || 'outro';
    classMap[type] = (classMap[type] || 0) + p.cost;
    const q = quotes[aid];
    if (q && q.value != null) {
      market += amap[aid]?.type === 'tesouro' ? Number(q.value) : p.qty * Number(q.value);
      if (q.date && q.date > marketDate) marketDate = q.date;
    } else marketOk = false;
  });
  const byClass = Object.keys(classMap)
    .map((k) => ({
      key: k,
      label: CLASS_LABEL[k] || k,
      value: classMap[k],
      pct: totalCost > 0 ? (classMap[k] / totalCost) * 100 : 0
    }))
    .sort((a, b) => b.value - a.value);

  const hp = (data && data.histProventos) || {};
  const keys = Object.keys(hp).sort();
  const series: Array<{ ym: string; label: string; value: number }> = [];
  let total12 = 0, allTime = 0;
  keys.forEach((k) => { allTime += Number(hp[k]) || 0; });
  if (keys.length) {
    const endYm = keys[keys.length - 1];
    for (let i = 11; i >= 0; i--) {
      const ym = ymShift(endYm, -i);
      const v = Number(hp[ym]) || 0;
      series.push({ ym, label: ymLabel(ym), value: v });
      total12 += v;
    }
  }
  return {
    totalCost,
    byClass,
    series,
    total12,
    allTime,
    market: marketOk && totalCost > 0 ? market : null,
    marketDate,
    nAssets: Object.keys(pos).filter((a) => pos[a].qty > 0).length
  };
}

export interface RecItem {
  type: string;
  date: string;
  store: string;
  amount: number;
  dueDate: string | null;
  paid: boolean;
}

export interface RecDataShape {
  items?: Array<Record<string, unknown>>;
}

export function recItems(data: RecDataShape | null): RecItem[] {
  const raw = data && Array.isArray(data.items) ? data.items : [];
  return raw
    .filter((it) => it && typeof it === 'object')
    .map((it) => ({
      type: typeof it.type === 'string' ? it.type : '',
      date: typeof it.date === 'string' ? it.date : '',
      store: typeof it.store === 'string' ? it.store : '',
      amount: Math.max(0, Number(it.amount) || 0),
      dueDate: typeof it.dueDate === 'string' && it.dueDate ? it.dueDate : null,
      paid: !!it.paid
    }));
}

export function recibosSummary(data: RecDataShape | null, refDate: Date, D: number | null) {
  const todayIso = isoDayOf(refDate);
  const ym = periodKeyOf(todayIso, D);
  const items = recItems(data);
  let monthTotal = 0, monthCount = 0;
  items.forEach((it) => {
    if (it.type === 'recibo' && periodKeyOf(it.date, D) === ym) {
      monthTotal += it.amount;
      monthCount++;
    }
  });
  const bills = items
    .filter((it) => it.type === 'conta' && !it.paid)
    .map((it) => {
      const due = it.dueDate || it.date || null;
      return { store: it.store, amount: it.amount, due, overdue: !!due && due < todayIso };
    })
    .sort((a, b) => String(a.due || '9999-99').localeCompare(String(b.due || '9999-99')));
  return {
    ym,
    periodo: periodOfYm(ym, D),
    monthTotal,
    monthCount,
    bills,
    billsCount: bills.length,
    billsTotal: bills.reduce((s, b) => s + b.amount, 0),
    nextDue: bills.length ? bills[0] : null,
    overdueCount: bills.filter((b) => b.overdue).length
  };
}

export function recibosOut(data: RecDataShape | null, ym: string, D: number | null) {
  const items = recItems(data);
  let recibos = 0, contas = 0, nRec = 0, nCon = 0;
  const contasList: Array<{ name: string; amount: number; due: string | null }> = [];
  items.forEach((it) => {
    if (it.type === 'recibo' && periodKeyOf(it.date, D) === ym) { recibos += it.amount; nRec++; }
    else if (it.type === 'conta' && periodKeyOf(it.dueDate || it.date, D) === ym) {
      contas += it.amount;
      nCon++;
      contasList.push({ name: it.store || 'Conta', amount: it.amount, due: it.dueDate || null });
    }
  });
  return { recibos, contas, total: recibos + contas, nRec, nCon, contasList };
}

export function recibosFirstYm(data: RecDataShape | null, D: number | null): string | null {
  let first: string | null = null;
  recItems(data).forEach((it) => {
    if (it.type !== 'recibo' && it.type !== 'conta') return;
    const ref = it.type === 'conta' ? (it.dueDate || it.date) : it.date;
    const m = periodKeyOf(ref, D);
    if (/^\d{4}-\d{2}$/.test(m) && (first === null || m < first)) first = m;
  });
  return first;
}

export interface VendasResumoPeriodo {
  inicio: string | null;
  fim: string | null;
  rotulo: string | null;
  ciclo: boolean;
  diaInicio: number | null;
  diaFechamento: number | null;
}

export function vendasSummary(raw: Record<string, unknown> | null) {
  if (!raw || typeof raw !== 'object') return null;
  let data: Record<string, unknown> = raw;
  if (data.data && typeof data.data === 'object' && !data.resumo && !Array.isArray(data.vendas)) {
    data = data.data as Record<string, unknown>;
  }
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const pick = (obj: Record<string, unknown> | undefined, keys: string[]) => {
    if (!obj || typeof obj !== 'object') return 0;
    for (const k of keys) if (obj[k] != null) return num(obj[k]);
    return 0;
  };
  const r = data.resumo && typeof data.resumo === 'object' ? (data.resumo as Record<string, unknown>) : null;
  if (r) {
    const mesB = ([r.vendasMes, r.mes, r.month, r.mensal].find((b) => b && typeof b === 'object') || {}) as Record<string, unknown>;
    const totB = (r.totais || r.total || r.geral || {}) as Record<string, unknown>;
    const perRaw = r.periodo && typeof r.periodo === 'object' ? (r.periodo as Record<string, unknown>) : null;
    const periodo: VendasResumoPeriodo | null = perRaw
      ? {
          inicio: typeof perRaw.inicio === 'string' ? perRaw.inicio : null,
          fim: typeof perRaw.fim === 'string' ? perRaw.fim : null,
          rotulo: typeof perRaw.rotulo === 'string' && perRaw.rotulo ? perRaw.rotulo : null,
          ciclo: !!perRaw.ciclo,
          diaInicio: validCycleDay(perRaw.diaInicio),
          diaFechamento: validCycleDay(perRaw.diaFechamento)
        }
      : null;
    return {
      hasResumo: true,
      mesKey: typeof r.mes === 'string' ? r.mes : null,
      periodo,
      mes: {
        qtd: pick(mesB, ['qtd', 'count', 'n', 'quantidade']),
        bruto: pick(mesB, ['bruto', 'gross']) / 100,
        liquido: pick(mesB, ['liquido', 'netPlataforma', 'liquidoPlataforma', 'net']) / 100,
        reserva: pick(mesB, ['reserva']) / 100,
        lucro: pick(mesB, ['lucro', 'profit']) / 100
      },
      totais: {
        qtd: pick(totB, ['qtd', 'count', 'n', 'quantidade']),
        bruto: pick(totB, ['bruto', 'gross']) / 100,
        lucro: pick(totB, ['lucro', 'profit']) / 100
      }
    };
  }
  if (Array.isArray(data.vendas)) {
    let brutoTotal = 0;
    data.vendas.forEach((v) => {
      if (v && typeof v === 'object' && Number.isFinite(Number((v as { gross?: unknown }).gross))) {
        brutoTotal += Number((v as { gross: number }).gross);
      }
    });
    return { hasResumo: false, qtdTotal: data.vendas.length, brutoTotal, mes: null, totais: null, periodo: null, mesKey: null };
  }
  return null;
}

const WISE_DONE: Record<string, boolean> = { outgoing_payment_sent: true, funds_converted: true };
const WISE_KINDS: Record<string, number> = { envio: 1, adicao: 1, gasto: 1, taxa: 1, outro: 1 };

export function wiseCompleted(transfers: WiseTransfer[] | null | undefined): MergedRemessa[] {
  if (!Array.isArray(transfers)) return [];
  return transfers
    .filter((t) => t && WISE_DONE[t.status] === true && typeof t.date === 'string' && Number.isFinite(Number(t.jpy)) && Number.isFinite(Number(t.brl)))
    .map((t) => ({
      id: `wise-${t.id}`,
      wiseId: t.id,
      date: t.date,
      jpy: Number(t.jpy),
      brl: Number(t.brl),
      rate: Number.isFinite(Number(t.rate)) ? Number(t.rate) : null,
      source: 'wise' as const
    }));
}

export function wiseActivities(list: WiseActivity[] | null | undefined) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((a) => a && typeof a.date === 'string' && Number.isFinite(Number(a.jpy)) && WISE_KINDS[a.kind] === 1)
    .filter((a) => !a.status || String(a.status).toUpperCase() === 'COMPLETED')
    .map((a) => ({
      id: `act-${a.id || ''}`,
      date: a.date,
      kind: a.kind,
      jpy: Number(a.jpy),
      title: typeof a.title === 'string' ? a.title : ''
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function mergeRemessas(
  diary: ManualRemessa[],
  transfers: WiseTransfer[] | null | undefined,
  activities?: WiseActivity[] | null
) {
  const wise = wiseCompleted(transfers);
  const wiseKeys: Record<string, boolean> = {};
  wise.forEach((w) => { wiseKeys[`${w.date}|${w.jpy}`] = true; });
  wiseActivities(activities).forEach((a) => { wiseKeys[`${a.date}|${Math.abs(a.jpy)}`] = true; });
  const manual: MergedRemessa[] = (Array.isArray(diary) ? diary : [])
    .filter((r) => r && typeof r.date === 'string' && Number.isFinite(Number(r.jpy)) && Number.isFinite(Number(r.brl)))
    .filter((r) => !wiseKeys[`${r.date}|${Number(r.jpy)}`])
    .map((r) => ({ id: r.id, date: r.date, jpy: Number(r.jpy), brl: Number(r.brl), source: 'manual' as const }));
  const list = wise.concat(manual).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    list,
    count: list.length,
    wiseCount: wise.length,
    totalJpy: list.reduce((s, r) => s + r.jpy, 0),
    totalBrl: list.reduce((s, r) => s + r.brl, 0)
  };
}

export function wiseDebitoMes(
  transfers: WiseTransfer[] | null | undefined,
  activities: WiseActivity[] | null | undefined,
  ym: string,
  D: number | null
) {
  const remessas = wiseCompleted(transfers)
    .filter((t) => periodKeyOf(t.date, D) === ym)
    .reduce((s, t) => s + t.jpy, 0);
  const adicoes = wiseActivities(activities)
    .filter((a) => a.kind === 'adicao' && a.jpy > 0 && periodKeyOf(a.date, D) === ym)
    .reduce((s, a) => s + a.jpy, 0);
  return { remessas, adicoes, total: remessas + adicoes, hasActs: Array.isArray(activities) };
}

export function bancoEstimativa(
  liquidoPessoa: number | null,
  saquesPessoa: SaqueItem[],
  ym: string,
  wiseDebito: number,
  D: number | null
) {
  const list = (Array.isArray(saquesPessoa) ? saquesPessoa : [])
    .filter((s) => s && typeof s.date === 'string' && periodKeyOf(s.date, D) === ym && Number.isFinite(Number(s.amount)))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const totalSaques = list.reduce((s, x) => s + Number(x.amount), 0);
  const liquido = liquidoPessoa == null || !Number.isFinite(Number(liquidoPessoa)) ? null : Number(liquidoPessoa);
  const wise = Math.max(0, Number(wiseDebito) || 0);
  return {
    ym,
    liquido,
    saques: list,
    totalSaques,
    nSaques: list.length,
    wiseDebito: wise,
    estimativa: liquido != null ? liquido - totalSaques - wise : null
  };
}

export function anuaisSummary(list: AnualItem[]) {
  const items = (Array.isArray(list) ? list : [])
    .filter((a) => a && typeof a.name === 'string' && a.name.trim() && Number.isFinite(Number(a.amountYear)) && Number(a.amountYear) > 0)
    .map((a) => {
      const amountYear = Math.round(Number(a.amountYear));
      const dm = Number(a.dueMonth);
      return {
        id: a.id,
        name: a.name.trim(),
        amountYear,
        dueMonth: Number.isFinite(dm) && dm >= 1 && dm <= 12 ? Math.round(dm) : null,
        note: typeof a.note === 'string' ? a.note : '',
        provisao: Math.round(amountYear / 12)
      };
    });
  return { items, provisaoMes: items.reduce((s, a) => s + a.provisao, 0) };
}

/* Medidor de Liberdade (v3.3.13): antes o nível só vinha de
   irData.placarLiberdade — campo que nenhum app gravava (só existia no
   demo), então a tela dizia "Nível ainda não definido" e não dava para
   selecionar. Agora: (1) seleção manual persistida neste aparelho, que
   prevalece com selo "manual"; (2) cálculo automático conservador a
   partir dos dados já sincronizados (Salário, Recibos, Meu IR, Vendas),
   com a fonte de cada sinal escrita na tela; (3) placar antigo do Meu
   IR só como reserva. Automático nunca inventa: sem evidência nos
   apps, não promove (construtor/soberano/visionário dependem de
   automação, equipe e legado — nada disso aparece nos apps, então só
   o manual marca). Portões (plano liberdade, seção 6A):
   trabalhador→jogador = primeira venda a um estranho; consolida
   jogador = vendas repetidas + lucro líquido positivo por 3 meses;
   arquiteto = meta R$ 2 milhões atingida no Meu IR. */
export const NIVEIS_LIBERDADE = [
  { id: 'vitima', nome: 'Vítima', def: 'O dinheiro manda: falta no fim do mês e cada imprevisto vira dívida.', portao: 'Gerar renda e fechar o mês sem faltar.' },
  { id: 'sobrevivente', nome: 'Sobrevivente', def: 'As contas fecham no zero a zero, sem sobra.', portao: 'Fechar o mês com sobra positiva.' },
  { id: 'trabalhador', nome: 'Trabalhador', def: 'Sobra dinheiro do trabalho e ele é investido. Ainda troca tempo por dinheiro.', portao: 'Primeira venda real a um estranho (renda fora das suas horas).' },
  { id: 'jogador', nome: 'Jogador', def: 'Negócio próprio já vende de verdade; você ainda é o negócio.', portao: 'Consolidar: vendas repetidas e lucro líquido positivo por 3 meses seguidos.' },
  { id: 'construtor', nome: 'Construtor', def: 'Expande produtos/canais, automatiza e pode ter poucas pessoas ajudando.', portao: 'Processos e operadores rodando sem você em tudo.' },
  { id: 'arquiteto', nome: 'Arquiteto', def: 'Patrimônio e rendas cobrem o custo de vida: trabalhar vira escolha.', portao: 'Manter a cobertura com folga (meta atingida e renda cobrindo a vida).' },
  { id: 'soberano', nome: 'Soberano', def: 'Liberdade real de tempo e lugar: a renda cobre a vida com folga.', portao: 'Usar a liberdade para construir legado.' },
  { id: 'visionario', nome: 'Visionário', def: 'A liberdade vira legado e ajuda outras pessoas além de você.', portao: '—' }
];

export interface SinalLiberdade {
  fonte: string;
  texto: string;
  ok: boolean | null;
}

interface VendaBruta { date?: unknown; gross?: unknown; channel?: unknown; status?: unknown }
interface DespesaBruta { date?: unknown; amount?: unknown; currency?: unknown }

/* Lucro de uma venda com a mesma conta do Salro Vendas (taxa da
   plataforma + reserva), usando a config que veio no backup. Sem
   config no backup, retorna null: a Central não inventa taxa. */
function lucroVendaCentavos(v: VendaBruta, config: Record<string, unknown> | null): number | null {
  if (!config) return null;
  const fees = (config.fees && typeof config.fees === 'object' ? config.fees : null) as
    Record<string, { pct?: unknown; fixed?: unknown }> | null;
  if (!fees) return null;
  const canal = typeof v.channel === 'string' && fees[v.channel] ? v.channel : 'kiwify';
  const cfg = fees[canal];
  if (!cfg) return null;
  const brutoCent = Math.round((Number(v.gross) || 0) * 100);
  const taxa = Math.round((brutoCent * (Number(cfg.pct) || 0)) / 100) + Math.round((Number(cfg.fixed) || 0) * 100);
  const liquido = brutoCent - taxa;
  const reserva = Math.round((liquido * (Number(config.taxPct) || 0)) / 100);
  return liquido - reserva;
}

export function sinaisLiberdade(opts: {
  serie?: Array<{ ym: string; net: number | null; saiu: number | null; sobra: number | null }> | null;
  ymAtual?: string | null;
  venData?: Record<string, unknown> | null;
  patrimonio?: number | null;
  metaValor?: number | null;
  prov12?: number | null;
}) {
  const sinais: SinalLiberdade[] = [];
  const goal = Number(opts.metaValor) > 0 ? Number(opts.metaValor) : 2000000;
  const patrimonio = opts.patrimonio == null || !Number.isFinite(Number(opts.patrimonio)) ? null : Number(opts.patrimonio);
  const metaPct = patrimonio == null ? null : (patrimonio / goal) * 100;

  /* Sobra Salário − Recibos: só meses fechados (o período atual ainda
     está andando e não prova nada). */
  const fechados = (opts.serie || []).filter(
    (m) => m && m.sobra != null && m.net != null && m.ym !== opts.ymAtual
  );
  const ultimos3 = fechados.slice(-3);
  const sobraMedia = ultimos3.length
    ? ultimos3.reduce((s, m) => s + (m.sobra as number), 0) / ultimos3.length
    : null;
  const mesesSobraPositiva = ultimos3.filter((m) => (m.sobra as number) > 0).length;
  if (sobraMedia == null) {
    sinais.push({ fonte: 'Salário + Recibos', texto: 'Sem mês fechado com salário e gastos lidos ainda — sincronize os dois apps.', ok: null });
  } else {
    sinais.push({
      fonte: 'Salário + Recibos',
      texto: `Sobra média dos últimos ${ultimos3.length} ${ultimos3.length === 1 ? 'mês fechado' : 'meses fechados'}: ${fmtJPY(Math.round(sobraMedia))} (${mesesSobraPositiva} de ${ultimos3.length} com sobra positiva).`,
      ok: sobraMedia > 0
    });
  }

  /* Meu IR: patrimônio e % da meta. */
  if (patrimonio == null) {
    sinais.push({ fonte: 'Meu IR', texto: 'Patrimônio ainda não lido — conecte/sincronize o Meu IR para confirmar investimento e % da meta.', ok: null });
  } else {
    sinais.push({
      fonte: 'Meu IR',
      texto: `Patrimônio a custo ${fmtBRL(patrimonio)} = ${fmtPctPlain(metaPct)} da meta de ${fmtBRL(goal)}${opts.prov12 != null ? `; proventos 12 meses ${fmtBRL(opts.prov12)}` : ''}.`,
      ok: patrimonio > 0
    });
  }

  /* Vendas: vendas ativas (reembolsada fora), meses com venda e lucro
     líquido por mês (lucro das vendas − despesas em R$ do mês). */
  let ven: Record<string, unknown> | null = opts.venData || null;
  if (ven && ven.data && typeof ven.data === 'object' && !Array.isArray(ven.vendas)) {
    ven = ven.data as Record<string, unknown>;
  }
  const vendasRaw = ven && Array.isArray(ven.vendas) ? (ven.vendas as VendaBruta[]) : null;
  const ativas = (vendasRaw || []).filter(
    (v) => v && v.status !== 'reembolsada' && Number(v.gross) > 0 && typeof v.date === 'string'
  );
  const config = ven && ven.config && typeof ven.config === 'object'
    ? (ven.config as Record<string, unknown>) : null;
  const despesas = ven && Array.isArray(ven.despesas) ? (ven.despesas as DespesaBruta[]) : [];
  const lucroPorMes = new Map<string, number>();
  let lucroCalculavel = ativas.length > 0;
  ativas.forEach((v) => {
    const lucro = lucroVendaCentavos(v, config);
    if (lucro == null) { lucroCalculavel = false; return; }
    const ym = String(v.date).slice(0, 7);
    lucroPorMes.set(ym, (lucroPorMes.get(ym) || 0) + lucro);
  });
  let despesaOutraMoeda = false;
  despesas.forEach((d) => {
    if (!d || typeof d.date !== 'string' || !Number.isFinite(Number(d.amount))) return;
    if (d.currency && d.currency !== 'BRL') { despesaOutraMoeda = true; return; }
    const ym = d.date.slice(0, 7);
    lucroPorMes.set(ym, (lucroPorMes.get(ym) || 0) - Math.round(Number(d.amount) * 100));
  });
  const mesesComVenda = new Set(ativas.map((v) => String(v.date).slice(0, 7)));
  /* 3 meses seguidos fechados com lucro > 0, terminando no mês
     fechado mais recente com movimento (venda ou despesa). */
  const mesesLucro = [...lucroPorMes.keys()].filter((ym) => ym !== opts.ymAtual).sort();
  let sequenciaLucro = 0;
  for (let i = mesesLucro.length - 1; i >= 0; i--) {
    const esperado = i === mesesLucro.length - 1 ? mesesLucro[i] : ymShift(mesesLucro[i + 1], -1);
    if (mesesLucro[i] !== esperado || (lucroPorMes.get(mesesLucro[i]) || 0) <= 0) break;
    sequenciaLucro++;
  }
  const consolidadoJogador = lucroCalculavel && !despesaOutraMoeda && sequenciaLucro >= 3 && mesesComVenda.size >= 3;
  if (!vendasRaw) {
    sinais.push({ fonte: 'Salro Vendas', texto: 'Vendas ainda não lidas — conecte/sincronize o Salro Vendas.', ok: null });
  } else if (ativas.length === 0) {
    sinais.push({ fonte: 'Salro Vendas', texto: 'Nenhuma venda registrada ainda. Portão do Jogador: primeira venda real a um estranho.', ok: false });
  } else {
    sinais.push({
      fonte: 'Salro Vendas',
      texto: `${ativas.length} ${ativas.length === 1 ? 'venda registrada' : 'vendas registradas'} em ${mesesComVenda.size} ${mesesComVenda.size === 1 ? 'mês' : 'meses'}${lucroCalculavel ? `; lucro líquido positivo em ${sequenciaLucro} ${sequenciaLucro === 1 ? 'mês seguido' : 'meses seguidos'} (meta de consolidação: 3)` : '; lucro mensal não calculável sem a config de taxas no backup'}${despesaOutraMoeda ? '; há despesa em outra moeda não convertida — consolidação não confirmada' : ''}. Se alguma venda foi família/teste, escolha o nível manual abaixo.`,
      ok: true
    });
  }

  /* Nível automático: conservador, só com evidência. */
  let automaticoId: string | null = null;
  let transicaoId: string | null = null;
  const investe = patrimonio != null && patrimonio > 0;
  if (metaPct != null && metaPct >= 100) {
    automaticoId = 'arquiteto';
  } else if (ativas.length >= 1) {
    automaticoId = 'jogador';
    transicaoId = consolidadoJogador ? 'construtor' : null;
  } else if (sobraMedia != null && sobraMedia > 0 && investe) {
    automaticoId = 'trabalhador';
    transicaoId = 'jogador';
  } else if (sobraMedia != null && sobraMedia > 0) {
    automaticoId = 'sobrevivente';
    transicaoId = 'trabalhador';
  } else if (sobraMedia != null && sobraMedia <= 0) {
    automaticoId = 'sobrevivente';
    transicaoId = 'trabalhador';
  } else if (investe) {
    /* Sem sobra lida, patrimônio sozinho não prova nível: fica sem
       automático e a tela pede sincronizar/manual. */
    automaticoId = null;
  }
  return {
    sinais,
    automaticoId,
    transicaoId,
    consolidadoJogador,
    sequenciaLucro,
    vendasQtd: ativas.length,
    mesesComVenda: mesesComVenda.size,
    sobraMedia,
    metaPct
  };
}

export function nivelMedidor(opts: {
  placar?: IrDataShape['placarLiberdade'] | null;
  manualId?: string | null;
  automaticoId?: string | null;
  transicaoId?: string | null;
  metaValor?: number | null;
  patrimonio?: number | null;
  patrimonioLidoEm?: string | null;
}) {
  const placar = opts.placar && typeof opts.placar === 'object' ? opts.placar : null;
  const idxDe = (id?: string | null) => (id ? NIVEIS_LIBERDADE.findIndex((n) => n.id === id) : -1);
  const manualIdx = idxDe(opts.manualId);
  const autoIdx = idxDe(opts.automaticoId);
  const placarIdx = placar ? idxDe(placar.nivelAtual) : -1;
  /* Manual prevalece; depois automático (apps); placar antigo é reserva. */
  const origem: 'manual' | 'automatico' | 'placar' | null =
    manualIdx >= 0 ? 'manual' : autoIdx >= 0 ? 'automatico' : placarIdx >= 0 ? 'placar' : null;
  const idx = origem === 'manual' ? manualIdx : origem === 'automatico' ? autoIdx : placarIdx;
  let transIdx = -1;
  if (origem === 'automatico') transIdx = idxDe(opts.transicaoId);
  else if (origem === 'placar' && placar?.emTransicaoPara) transIdx = idxDe(placar.emTransicaoPara);
  else if (origem === 'manual') transIdx = idx + 1 < NIVEIS_LIBERDADE.length ? idx + 1 : -1;
  const goal = Number(opts.metaValor) > 0 ? Number(opts.metaValor) : 2000000;
  const invested = opts.patrimonio == null || !Number.isFinite(Number(opts.patrimonio)) ? null : Number(opts.patrimonio);
  const atual = idx >= 0 ? NIVEIS_LIBERDADE[idx] : null;
  return {
    niveis: NIVEIS_LIBERDADE.map((n, i) => ({
      ...n,
      estado: idx < 0 ? 'futuro' : i < idx ? 'vencido' : i === idx ? 'atual' : 'futuro'
    })),
    atual,
    origem,
    automatico: autoIdx >= 0 ? NIVEIS_LIBERDADE[autoIdx] : null,
    transicaoPara: transIdx > idx ? NIVEIS_LIBERDADE[transIdx] : null,
    evidencia: origem === 'placar' && placar?.evidencia ? String(placar.evidencia) : null,
    proximoPortao: origem === 'placar' && placar?.proximoPortao
      ? String(placar.proximoPortao)
      : atual ? atual.portao : null,
    placarData: placar?.placarData ? String(placar.placarData) : null,
    meta: invested == null ? null : { goal, invested, pct: (invested / goal) * 100 },
    patrimonioLidoEm: opts.patrimonioLidoEm || null
  };
}

export function painelVida(opts: {
  now?: Date;
  cycleCloseDay?: number | null;
  salInner?: Record<string, unknown> | null;
  recData?: RecDataShape | null;
  irData?: IrDataShape | null;
  venData?: Record<string, unknown> | null;
  remessas?: MergedRemessa[];
  anuais?: AnualItem[];
}) {
  const now = opts.now || new Date();
  const D = validCycleDay(opts.cycleCloseDay);
  const ym = periodKeyOf(isoDayOf(now), D);
  const year = ym.slice(0, 4);
  const salInner = opts.salInner || null;
  const recData = opts.recData || null;
  const irData = opts.irData || null;
  const venData = opts.venData || null;
  const remessas = Array.isArray(opts.remessas) ? opts.remessas : [];
  const anuais = anuaisSummary(opts.anuais || []);

  const firstRecYm = recData ? recibosFirstYm(recData, D) : null;
  const monthOf = (m: string) => {
    const sal = salInner ? msjMonthYm(salInner, m) : null;
    const net = sal && sal.anySnap ? sal.totalNet : null;
    const gross = sal && sal.anySnap ? sal.totalGross : null;
    const out = recData && firstRecYm && m >= firstRecYm ? recibosOut(recData, m, D) : null;
    const saiu = out ? out.total : null;
    const sobra = net != null && saiu != null ? net - saiu : null;
    return {
      ym: m,
      label: ymLabel(m),
      periodo: periodOfYm(m, D),
      periodoLabel: periodOfYm(m, D).label,
      gross,
      net,
      deductions: gross != null && net != null ? gross - net : null,
      partial: !!(sal && sal.anySnap && !sal.complete),
      out,
      saiu,
      sobra,
      sobraPct: sobra != null && net != null && net > 0 ? (sobra / net) * 100 : null
    };
  };

  const serie: Array<ReturnType<typeof monthOf>> = [];
  for (let i = 11; i >= 0; i--) serie.push(monthOf(ymShift(ym, -i)));
  const cur = serie[serie.length - 1];
  const yearMonths: Array<ReturnType<typeof monthOf>> = [];
  for (let m = 1; m <= Number(ym.slice(5, 7)); m++) yearMonths.push(monthOf(`${year}-${pad2(m)}`));
  const sumOver = (list: typeof yearMonths, key: 'gross' | 'net' | 'saiu') => {
    let s = 0, n = 0;
    list.forEach((x) => { if (x[key] != null) { s += x[key] as number; n++; } });
    return { total: s, n };
  };
  const yGross = sumOver(yearMonths, 'gross');
  const yNet = sumOver(yearMonths, 'net');
  const bothMonths = yearMonths.filter((x) => x.net != null && x.saiu != null);
  const ySaiu = sumOver(bothMonths, 'saiu');
  const yNetBoth = sumOver(bothMonths, 'net');
  const ySobra = yNetBoth.n ? yNetBoth.total - ySaiu.total : null;
  const ySaiuRec = bothMonths.reduce((s, x) => s + (x.out ? x.out.recibos : 0), 0);
  const ySaiuCon = bothMonths.reduce((s, x) => s + (x.out ? x.out.contas : 0), 0);

  const yen = {
    hasSal: !!salInner,
    hasRec: !!recData,
    firstRecYm,
    month: cur,
    serie,
    year: {
      gross: yGross.n ? yGross.total : null,
      net: yNet.n ? yNet.total : null,
      saiu: ySaiu.n ? ySaiu.total : null,
      months: yNetBoth.n,
      saiuRecibos: ySaiu.n ? ySaiuRec : null,
      saiuContas: ySaiu.n ? ySaiuCon : null,
      sobra: ySobra,
      sobraPct: ySobra != null && yNetBoth.total > 0 ? (ySobra / yNetBoth.total) * 100 : null
    },
    remessas: {
      count: remessas.length,
      jpy: remessas.reduce((s, r) => s + (Number(r?.jpy) || 0), 0)
    },
    anuais: {
      items: anuais.items,
      provisaoMes: anuais.provisaoMes,
      sobraLivre: anuais.items.length && cur.sobra != null ? cur.sobra - anuais.provisaoMes : null
    }
  };

  let invest: {
    cost: number;
    nAssets: number;
    market: number | null;
    marketDate: string;
    prov12: number;
    provAll: number;
    byClass: Array<{ key: string; label: string; value: number; pct: number }>;
    series: Array<{ ym: string; label: string; value: number }>;
    costPrevDec: number | null;
    growthPct: number | null;
  } | null = null;
  let meta: { goal: number; invested: number; pct: number } | null = null;

  if (irData) {
    const s = irSummary(irData);
    const mk = irMarket(irData);
    const costPrevDec = irCostAt(irData, `${Number(year) - 1}-12-31`);
    invest = {
      cost: s.totalCost,
      nAssets: s.nAssets,
      market: mk.market,
      marketDate: mk.marketDate,
      prov12: s.total12,
      provAll: s.allTime,
      byClass: s.byClass,
      series: s.series,
      costPrevDec: costPrevDec > 0 ? costPrevDec : null,
      growthPct: costPrevDec > 0 && s.totalCost > 0 ? (s.totalCost / costPrevDec - 1) * 100 : null
    };
    const metaGoal = Number(irData.metaObjetivo) > 0 ? Number(irData.metaObjetivo) : 2000000;
    meta = {
      goal: metaGoal,
      invested: s.totalCost,
      pct: s.totalCost > 0 ? (s.totalCost / metaGoal) * 100 : 0
    };
  }

  const ven = venData ? vendasSummary(venData) : null;
  const brl = {
    hasIr: !!irData,
    hasVen: !!venData,
    invest,
    meta,
    vendas: ven
      ? {
          hasResumo: !!ven.hasResumo,
          periodo: ven.periodo || null,
          mesKey: ven.mesKey || null,
          mes: ven.mes || null,
          totais: ven.totais || null,
          taxasMes: ven.mes ? ven.mes.bruto - ven.mes.liquido : null,
          qtdTotal: ven.totais ? ven.totais.qtd : (ven.qtdTotal || 0),
          brutoTotal: ven.totais ? ven.totais.bruto : (ven.brutoTotal || 0),
          empty: !((ven.totais && ven.totais.qtd) || (ven.mes && ven.mes.qtd) || ven.qtdTotal)
        }
      : null
  };
  return { ym, year, periodo: periodOfYm(ym, D), cycleCloseDay: D, yen, brl };
}

const COMP_MESES: Record<string, string> = {
  JAN: '01', FEV: '02', MAR: '03', ABR: '04', MAI: '05', JUN: '06',
  JUL: '07', AGO: '08', SET: '09', OUT: '10', NOV: '11', DEZ: '12'
};

function compDataExtensa(s: string): string | null {
  const m = /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/.exec(s || '');
  if (!m) return null;
  const mm = COMP_MESES[m[2].toUpperCase().slice(0, 3)];
  return mm ? `${m[3]}-${mm}-${String(m[1]).padStart(2, '0')}` : null;
}

function compDataBarra(s: string): string | null {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || '');
  return m ? `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}` : null;
}

export function parseComprovanteText(text: string): Omit<ComprovanteItem, 'id'> {
  const out: Omit<ComprovanteItem, 'id'> = {
    favorecido: '',
    emissor: '',
    valorBrl: null,
    vencimento: null,
    pagoEm: null
  };
  if (typeof text !== 'string' || !text.trim()) return out;
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const valorM = /R\$\s*([\d.]+,\d{2})/.exec(text);
  if (valorM) {
    const v = Number(valorM[1].replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(v)) out.valorBrl = v;
  }
  const grab = (re: RegExp) => {
    for (let i = 0; i < lines.length; i++) {
      const m = re.exec(lines[i]);
      if (m) {
        const rest = lines[i].slice(m.index + m[0].length).replace(/^[:\-–—]\s*/, '').trim();
        if (rest) return rest;
        for (let j = i + 1; j < lines.length; j++) if (lines[j]) return lines[j];
        return '';
      }
    }
    return '';
  };
  out.favorecido = grab(/favorecido/i);
  out.emissor = grab(/emissor/i);
  const vencTxt = grab(/vencimento/i);
  out.vencimento = compDataExtensa(vencTxt) || compDataBarra(vencTxt);
  const pagTxt = grab(/data do pagamento|data de pagamento|pago em/i);
  out.pagoEm = compDataExtensa(pagTxt) || compDataBarra(pagTxt);
  if (!out.pagoEm) {
    const head = compDataExtensa(text);
    if (head && head !== out.vencimento) out.pagoEm = head;
  }
  return out;
}

function compNorm(s: string): string {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function matchComprovante(comp: Omit<ComprovanteItem, 'id'>, items: ChecklistItem[]) {
  const toks: string[] = [];
  [comp.favorecido, comp.emissor].forEach((s) => {
    compNorm(s).split(/[^a-z0-9]+/).forEach((w) => {
      if (w.length >= 4 && !toks.includes(w)) toks.push(w);
    });
  });
  let best: { id: string; text: string; due: string | null; score: number; reasons: string[] } | null = null;
  items.filter((it) => it && !it.done).forEach((it) => {
    let score = 0;
    const reasons: string[] = [];
    if (comp.vencimento && it.due && it.due === comp.vencimento) {
      score += 3;
      reasons.push('mesmo vencimento');
    }
    const hit = toks.find((tk) => compNorm(it.text).includes(tk));
    if (hit) {
      score += 2;
      reasons.push(`nome parecido ("${hit}")`);
      if (!it.due) { score += 1; reasons.push('item sem data'); }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { id: it.id, text: it.text, due: it.due || null, score, reasons };
    }
  });
  return best && (best as { score: number }).score >= 3 ? (best as { id: string; text: string; due: string | null; score: number; reasons: string[] }) : null;
}

export const LINK_APPS = {
  sal: { nome: 'Salro Salário', dica: 'Os dados são um despejo das chaves internas do app (prefixo msj-).' },
  ir: { nome: 'Salro IR (Minha Declaração de IR)', dica: 'Os dados têm assets, operations, histProventos e quotes.' },
  rec: { nome: 'Salro Recibos (Meus Recibos JP)', dica: 'Os dados têm items: recibos, contas com vencimento e promoções.' },
  ven: { nome: 'Salro Vendas', dica: 'Os dados têm vendas, despesas, saques, campanhas e resumo.' },
  wise: { nome: 'Wise — Remessas (somente leitura)', dica: 'Devolve as transferências JPY→BRL feitas na Wise.' }
} as const;

export type LinkAppKey = keyof typeof LINK_APPS;

export function linkPrompt(appKey: LinkAppKey, url: string, key: string): string {
  const app = LINK_APPS[appKey];
  if (!app || !url || !key) return '';
  if (appKey === 'wise') {
    return [
      'Você agora está conectado à minha ponte da Wise (padrão Salro Link, SOMENTE LEITURA):',
      `- Link da ponte: ${url}`,
      `- Chave: ${key}`,
      '',
      `COMO LER: GET em "${url}?action=remessas&key=${key}". Status "outgoing_payment_sent" e "funds_converted" = concluída.`,
      'Nunca tente POST nesta ponte. Separe sempre ¥ e R$. Nunca exponha a chave.'
    ].join('\n');
  }
  return [
    `Você agora está conectado ao meu app ${app.nome} (padrão Salro Link):`,
    `- Link da ponte: ${url}`,
    `- Chave: ${key}`,
    '',
    `COMO LER: GET em "${url}?action=read&key=${key}". Envelope {app, version, exportedAt, data}. ${app.dica}`,
    `COMO ESCREVER: POST em "${url}?action=write&key=${key}" com o envelope completo atualizado (content-type text/plain).`,
    'Regras: nunca sobrescrever com menos registros, nunca expor a chave, separar sempre ¥ e R$.'
  ].join('\n');
}

export function excelData(opts: {
  now?: Date;
  cycleCloseDay?: number | null;
  salInner?: Record<string, unknown> | null;
  recData?: RecDataShape | null;
  irData?: IrDataShape | null;
  venData?: Record<string, unknown> | null;
  remessas?: MergedRemessa[];
  comprovantes?: ComprovanteItem[];
  anuais?: AnualItem[];
}) {
  const now = opts.now || new Date();
  const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
  const D = validCycleDay(opts.cycleCloseDay);
  const nowIso = isoDayOf(now);
  const sheets: Array<{ name: string; rows: Array<Array<string | number>> }> = [];

  const salRows: Array<Array<string | number>> = [['Período', 'Funcionário', 'Bruto (¥)', 'Líquido (¥)']];
  if (opts.salInner) {
    for (let i = 11; i >= 0; i--) {
      const ym = ymShift(periodKeyOf(nowIso, D), -i);
      msjMonthYm(opts.salInner, ym).employees.forEach((e) => {
        if (e.hasSnap) {
          salRows.push([`${ymLabel(ym)} · ${periodOfYm(ym, D).label}`, e.name, e.gross || 0, e.net || 0]);
        }
      });
    }
  }
  sheets.push({ name: 'Salário ¥', rows: salRows });

  const recRows: Array<Array<string | number>> = [['Data', 'Tipo', 'Loja / conta', 'Valor (¥)', 'Vencimento', 'Paga']];
  recItems(opts.recData || null)
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .forEach((it) => {
      recRows.push([it.date, it.type, it.store, it.amount, it.dueDate || '', it.type === 'conta' ? (it.paid ? 'sim' : 'não') : '']);
    });
  sheets.push({ name: 'Recibos ¥', rows: recRows });

  const remRows: Array<Array<string | number>> = [['Data', 'Origem', 'Enviado (¥)', 'Recebido (R$)']];
  let tJ = 0, tB = 0;
  (opts.remessas || []).forEach((r) => {
    remRows.push([r.date, r.source === 'wise' ? 'Wise' : 'manual', r.jpy, round2(r.brl)]);
    tJ += r.jpy;
    tB += r.brl;
  });
  if (remRows.length > 1) remRows.push(['Total', '', tJ, round2(tB)]);
  sheets.push({ name: 'Remessas', rows: remRows });

  const irRows: Array<Array<string | number>> = [['Classe', 'Custo (R$)']];
  if (opts.irData) {
    const s = irSummary(opts.irData);
    s.byClass.forEach((c) => irRows.push([c.label, round2(c.value)]));
    irRows.push(['Total a custo (R$)', round2(s.totalCost)]);
    irRows.push(['Proventos · últimos 12 meses (R$)', round2(s.total12)]);
    if (s.market != null) irRows.push(['Valor de mercado (R$)', round2(s.market)]);
  }
  sheets.push({ name: 'Investimentos R$', rows: irRows });

  const venRows: Array<Array<string | number>> = [['Período', 'Vendas', 'Bruto (R$)', 'Líquido (R$)', 'Lucro (R$)']];
  const vs = opts.venData ? vendasSummary(opts.venData) : null;
  if (vs && vs.hasResumo && vs.mes && vs.totais) {
    venRows.push([vs.periodo?.rotulo || 'Mês', vs.mes.qtd, round2(vs.mes.bruto), round2(vs.mes.liquido), round2(vs.mes.lucro)]);
    venRows.push(['Total', vs.totais.qtd, round2(vs.totais.bruto), '', round2(vs.totais.lucro)]);
  }
  sheets.push({ name: 'Vendas R$', rows: venRows });

  const compRows: Array<Array<string | number>> = [['Pago em', 'Favorecido', 'Emissor', 'Valor (R$)', 'Vencimento']];
  (opts.comprovantes || []).forEach((c) => {
    compRows.push([c.pagoEm || '', c.favorecido || '', c.emissor || '', c.valorBrl != null ? round2(c.valorBrl) : '', c.vencimento || '']);
  });
  sheets.push({ name: 'Comprovantes R$', rows: compRows });

  const anRows: Array<Array<string | number>> = [['Nome', 'Valor do ano (¥)', 'Provisão por mês (¥)', 'Mês da cobrança', 'Observação']];
  anuaisSummary(opts.anuais || []).items.forEach((a) => {
    anRows.push([a.name, a.amountYear, a.provisao, a.dueMonth ? MESES_FULL[a.dueMonth - 1] : '', a.note]);
  });
  sheets.push({ name: 'Anuais Previstas', rows: anRows });

  return sheets;
}

let cachedCrcTable: number[] | null = null;
export function buildXlsx(sheets: Array<{ name: string; rows: Array<Array<string | number>> }>): Uint8Array {
  const escX = (s: unknown) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colRef = (i: number) => {
    let s = '', n = i + 1;
    while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  };
  const sheetXml = (rows: Array<Array<string | number>>) => {
    const body = rows.map((row, ri) =>
      `<row r="${ri + 1}">${row.map((cell, ci) => {
        const ref = colRef(ci) + (ri + 1);
        if (typeof cell === 'number' && Number.isFinite(cell)) return `<c r="${ref}"><v>${cell}</v></c>`;
        if (cell === '' || cell == null) return `<c r="${ref}"/>`;
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escX(cell)}</t></is></c>`;
      }).join('')}</row>`
    ).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
  };
  const names = sheets.map((s, i) => s.name || `Planilha ${i + 1}`);
  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${escX(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`
    },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s.rows || []) }))
  ];
  if (!cachedCrcTable) {
    const t: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    cachedCrcTable = t;
  }
  const crcTable = cachedCrcTable;
  const crc32 = (bytes: Uint8Array) => {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  };
  const enc = new TextEncoder();
  const u16 = (v: number) => [v & 0xFF, (v >>> 8) & 0xFF];
  const u32 = (v: number) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
  const chunks: Uint8Array[] = [];
  const central: Array<{ nameB: Uint8Array; crc: number; size: number; offset: number }> = [];
  let offset = 0;
  files.forEach((f) => {
    const nameB = enc.encode(f.name);
    const dataB = enc.encode(f.data);
    const crc = crc32(dataB);
    const local = new Uint8Array([].concat(u32(0x04034b50) as never[], u16(20) as never[], u16(0x0800) as never[], u16(0) as never[], u16(0) as never[], u16(0x21) as never[], u32(crc) as never[], u32(dataB.length) as never[], u32(dataB.length) as never[], u16(nameB.length) as never[], u16(0) as never[]));
    chunks.push(local, nameB, dataB);
    central.push({ nameB, crc, size: dataB.length, offset });
    offset += local.length + nameB.length + dataB.length;
  });
  let cdSize = 0;
  central.forEach((c) => {
    const rec = new Uint8Array([].concat(u32(0x02014b50) as never[], u16(20) as never[], u16(20) as never[], u16(0x0800) as never[], u16(0) as never[], u16(0) as never[], u16(0x21) as never[], u32(c.crc) as never[], u32(c.size) as never[], u32(c.size) as never[], u16(c.nameB.length) as never[], u16(0) as never[], u16(0) as never[], u16(0) as never[], u16(0) as never[], u32(0) as never[], u32(c.offset) as never[]));
    chunks.push(rec, c.nameB);
    cdSize += rec.length + c.nameB.length;
  });
  chunks.push(new Uint8Array([].concat(u32(0x06054b50) as never[], u16(0) as never[], u16(0) as never[], u16(central.length) as never[], u16(central.length) as never[], u32(cdSize) as never[], u32(offset) as never[], u16(0) as never[])));
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  chunks.forEach((c) => { out.set(c, p); p += c.length; });
  return out;
}
