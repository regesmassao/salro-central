'use strict';
/* Salro Central — dashboard pessoal.
   Lê os backups que os apps Salário, IR, Recibos e Vendas guardam
   no Drive (via as pontes Apps Script que o dono configura em
   ⚙️ Conexões) e as transferências da ponte Wise (só leitura) —
   nos outros apps a Central nunca escreve. Os registros PRÓPRIOS
   da Central (checklist, diário de remessas, comprovantes, anuais,
   saques) sincronizam pela ponte própria da Central (v3.1.3),
   quando configurada. Link e chave das pontes ficam só no
   localStorage deste aparelho — nunca no código, nunca em
   exportações. */

/* ================= Cálculos puros (testáveis) ================= */
const SalroCalc = (() => {
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  function ymShift(ym, n) {
    let [y, m] = ym.split('-').map(Number);
    m += n;
    while (m < 1) { m += 12; y--; }
    while (m > 12) { m -= 12; y++; }
    return y + '-' + pad2(m);
  }
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const ymLabel = (ym) => MESES[Number(ym.split('-')[1]) - 1] + '/' + ym.split('-')[0].slice(2);

  /* ---- Ciclo do mês editável (v3.2.1, correção dele 2026-12-20 —
     mesmo padrão dos outros apps publicados) ----
     Cada pessoa começa e fecha o mês num dia diferente (autônomo
     também): quem fecha dia 25 vive de 26 a 25. Os DOIS dias são
     editáveis e ligados — início é sempre o dia seguinte ao
     fechamento (26→25, 1→31, 31→30) — garantindo o ano inteiro
     sem buraco nem dobra. Sem configuração, período = mês do
     calendário (dia 1 ao último), como sempre foi. A chave do
     período continua 'AAAA-MM' (mês em que o ciclo FECHA); mês
     curto fecha no último dia (31 em fevereiro → 28/29) e o
     seguinte começa no dia seguinte.
     Na Central o ciclo vale onde ELA agrupa por mês a partir de
     datas (Recibos/saiu/sobra, saques, Wise do mês, comprovantes
     pagos, diário). Resumo pronto de outro app (Salário fechado,
     Vendas, proventos do Meu IR) NÃO é recortado aqui: a tela
     rotula o período/recorte do app dono. Nada é apagado nem
     movido; ¥ e R$ seguem separados. D null/omitido = calendário
     (quem chama passa o ciclo salvo neste aparelho). */
  function validCycleDay(v) { const n = Number(v); return (n >= 1 && n <= 31 && Math.round(n) === n) ? n : null; }
  function cycleStartDayForClose(D) { return D >= 31 ? 1 : D + 1; }
  function cycleCloseDayForStart(S) { return S <= 1 ? 31 : S - 1; }
  /* Correção única do ciclo (v3.3.3): o holerite fecha dia 15 (paga
     dia 25); quem tinha o ciclo salvo como 26→25 passa a 16→15.
     Só o fechamento salvo "25" migra; qualquer outro valor (ou
     nenhum) fica intacto. A flag no aparelho garante rodar uma vez
     só: quem fecha dia 25 de verdade volta nos Ajustes e fica. */
  function cycleFix1615(closeDayRaw) {
    return String(closeDayRaw) === '25' ? { startDay: '16', closeDay: '15' } : null;
  }
  function lastDayOfMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function cycleClosingDay(y, m, D) { return Math.min(D, lastDayOfMonth(y, m)); }
  function periodKeyOf(iso, D) {
    if (!iso) return '';
    const s = String(iso);
    const y = +s.slice(0, 4), m = (+s.slice(5, 7)) - 1, d = +s.slice(8, 10);
    if (!y || m < 0 || m > 11 || !d) return s.slice(0, 7);
    D = validCycleDay(D);
    if (!D) return s.slice(0, 7);
    if (d <= cycleClosingDay(y, m, D)) return y + '-' + pad2(m + 1);
    const nd = new Date(y, m + 1, 1);
    return nd.getFullYear() + '-' + pad2(nd.getMonth() + 1);
  }
  function periodRange(y, m, D) {
    D = validCycleDay(D);
    const iso = (yy, mm, dd) => yy + '-' + pad2(mm + 1) + '-' + pad2(dd);
    if (!D) return { start: iso(y, m, 1), end: iso(y, m, lastDayOfMonth(y, m)) };
    const end = iso(y, m, cycleClosingDay(y, m, D));
    const prev = new Date(y, m - 1, 1);
    const startDate = new Date(prev.getFullYear(), prev.getMonth(), cycleClosingDay(prev.getFullYear(), prev.getMonth(), D) + 1);
    return { start: iso(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()), end };
  }
  function periodRangeLabel(y, m, D) {
    const r = periodRange(y, m, D);
    const sd = +r.start.slice(8, 10), sm = +r.start.slice(5, 7) - 1, sy = +r.start.slice(0, 4);
    const ed = +r.end.slice(8, 10), em = +r.end.slice(5, 7) - 1, ey = +r.end.slice(0, 4);
    if (sy !== ey) return sd + ' ' + MESES[sm] + ' ' + sy + ' – ' + ed + ' ' + MESES[em] + ' ' + ey;
    if (sm === em) return sd + '–' + ed + ' ' + MESES[em];
    return sd + ' ' + MESES[sm] + ' – ' + ed + ' ' + MESES[em];
  }
  function periodOfYm(ym, D) {
    D = validCycleDay(D);
    const y = +String(ym).slice(0, 4), m = (+String(ym).slice(5, 7)) - 1;
    const r = periodRange(y, m, D);
    return { key: ym, start: r.start, end: r.end, label: periodRangeLabel(y, m, D),
      ciclo: !!D, diaInicio: D ? cycleStartDayForClose(D) : 1, diaFechamento: D || lastDayOfMonth(y, m) };
  }
  function periodOfDate(iso, D) { return periodOfYm(periodKeyOf(iso, D), D); }

  function fmtJPY(v) {
    if (v == null || isNaN(v)) return '—';
    return '¥ ' + Math.round(v).toLocaleString('pt-BR');
  }
  function fmtBRL(v) {
    if (v == null || isNaN(v)) return '—';
    return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtBRL0(v) {
    if (v == null || isNaN(v)) return '—';
    return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  }
  /* ---- Cores do dinheiro (regra do Reges, 2026-11-28) ----
     Devolve a classe CSS de um valor monetário conforme o papel
     dele: negativo é SEMPRE vermelho ('mneg'); positivo só é
     verde ('mpos') quando é total/saldo (kind 'total'); saída
     (kind 'out': gasto, conta, saque, taxa) é vermelha; entrada
     (kind 'in') e qualquer outro positivo ficam na cor padrão
     (classe vazia). Zero e valor ausente/inválido: cor padrão. */
  function moneyClass(value, kind) {
    if (value == null || !isFinite(Number(value))) return '';
    const v = Number(value);
    if (v < 0) return 'mneg';
    if (v === 0) return '';
    if (kind === 'total') return 'mpos';
    if (kind === 'out') return 'mneg';
    return '';
  }
  function parseSafe(v, fallback) {
    if (v == null) return fallback;
    if (typeof v === 'object') return v;
    try { return JSON.parse(v); } catch (e) { return fallback; }
  }

  /* ---- Salário: wrapper.data.data = dump do localStorage do app ---- */
  function msjMonth(inner, refDate) { return msjMonthYm(inner, ymOf(refDate)); }
  function msjMonthYm(inner, ym) {
    const employees = parseSafe(inner && inner['msj-employees'], []);
    const list = (Array.isArray(employees) ? employees : []).map((emp) => {
      const isPrincipal = emp.id === 'principal';
      const snapKey = isPrincipal ? 'msj-v4-3-months-' + ym : 'msj-func-' + emp.id + '-months-' + ym;
      const daysPrefix = isPrincipal ? 'msj-v4-2-days-' + ym + '-' : 'msj-func-' + emp.id + '-days-' + ym + '-';
      const snap = parseSafe(inner && inner[snapKey], null);
      let days = 0;
      if (inner) for (const k in inner) if (k.indexOf(daysPrefix) === 0) days++;
      return {
        id: emp.id, name: emp.name || emp.id,
        hasSnap: !!snap,
        net: snap ? Number(snap.net) || 0 : null,
        gross: snap ? Number(snap.gross) || 0 : null,
        days
      };
    });
    const withSnap = list.filter((e) => e.hasSnap);
    return {
      ym, employees: list,
      totalNet: withSnap.reduce((s, e) => s + e.net, 0),
      totalGross: withSnap.reduce((s, e) => s + e.gross, 0),
      complete: list.length > 0 && withSnap.length === list.length,
      anySnap: withSnap.length > 0,
      totalDays: list.reduce((s, e) => s + e.days, 0)
    };
  }

  /* ---- IR: data = {assets, operations, histProventos, quotes, ...} ---- */
  const CLASS_LABEL = { acao: 'Ações', fii: 'FIIs', etf: 'ETFs', tesouro: 'Tesouro Direto' };
  function irSummary(data) {
    const assets = (data && data.assets) || [];
    const ops = (data && data.operations) || [];
    const amap = {};
    assets.forEach((a) => { amap[a.id] = a; });
    const pos = {}; // assetId -> {qty, cost} pelo preço médio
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
    const classMap = {};
    let market = 0, marketOk = true, marketDate = '';
    const quotes = (data && data.quotes) || {};
    Object.keys(pos).forEach((aid) => {
      const p = pos[aid];
      if (p.qty <= 0) return;
      totalCost += p.cost;
      const type = (amap[aid] && amap[aid].type) || 'outro';
      classMap[type] = (classMap[type] || 0) + p.cost;
      const q = quotes[aid];
      if (q && q.value != null) {
        market += p.qty * Number(q.value);
        if (q.date && q.date > marketDate) marketDate = q.date;
      } else marketOk = false;
    });
    const byClass = Object.keys(classMap).map((k) => ({
      key: k, label: CLASS_LABEL[k] || k, value: classMap[k],
      pct: totalCost > 0 ? (classMap[k] / totalCost) * 100 : 0
    })).sort((a, b) => b.value - a.value);

    const hp = (data && data.histProventos) || {};
    const keys = Object.keys(hp).sort();
    let series = [], total12 = 0, allTime = 0;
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
      totalCost, byClass, series, total12, allTime,
      market: marketOk && totalCost > 0 ? market : null, marketDate,
      nAssets: Object.keys(pos).filter((a) => pos[a].qty > 0).length
    };
  }

  /* ---- Recibos: data = {app:'recibos-jp', version, exportedAt, items:[...]}
     Gasto do mês segue a definição da tela inicial do próprio app Recibos:
     soma dos itens do tipo 'recibo' cuja data cai no mês de referência. */
  // lista branca: só os campos que a Central lê
  function recItems(data) {
    const raw = (data && Array.isArray(data.items)) ? data.items : [];
    return raw.filter((it) => it && typeof it === 'object').map((it) => ({
      type: typeof it.type === 'string' ? it.type : '',
      date: typeof it.date === 'string' ? it.date : '',
      store: typeof it.store === 'string' ? it.store : '',
      amount: Math.max(0, Number(it.amount) || 0),
      dueDate: (typeof it.dueDate === 'string' && it.dueDate) ? it.dueDate : null,
      paid: !!it.paid
    }));
  }
  function recibosSummary(data, refDate, D) {
    const todayIso = refDate.getFullYear() + '-' + pad2(refDate.getMonth() + 1) + '-' + pad2(refDate.getDate());
    const ym = periodKeyOf(todayIso, D);
    const items = recItems(data);
    let monthTotal = 0, monthCount = 0;
    items.forEach((it) => {
      if (it.type === 'recibo' && periodKeyOf(it.date, D) === ym) { monthTotal += it.amount; monthCount++; }
    });
    const bills = items.filter((it) => it.type === 'conta' && !it.paid)
      .map((it) => {
        const due = it.dueDate || it.date || null;
        return { store: it.store, amount: it.amount, due, overdue: !!due && due < todayIso };
      })
      .sort((a, b) => String(a.due || '9999-99').localeCompare(String(b.due || '9999-99')));
    return {
      ym, periodo: periodOfYm(ym, D), monthTotal, monthCount,
      bills,
      billsCount: bills.length,
      billsTotal: bills.reduce((s, b) => s + b.amount, 0),
      nextDue: bills.length ? bills[0] : null,
      overdueCount: bills.filter((b) => b.overdue).length
    };
  }

  /* ---- Vendas: data = {vendas, despesas, saques, campanhas, config, resumo}
     O resumo é calculado pelo próprio app Salro Vendas e os valores
     monetários dele chegam em CENTAVOS inteiros — aqui só exibimos.
     Sem resumo, cai para a soma da lista de vendas (gross em reais). */
  function vendasSummary(data) {
    if (!data || typeof data !== 'object') return null;
    /* A ponte devolve o envelope do app ({app, version, exportedAt, data:{...}});
       desce um nível quando o conteúdo vem embrulhado e ainda não está no formato interno. */
    if (data.data && typeof data.data === 'object' && !data.resumo && !Array.isArray(data.vendas)) data = data.data;
    const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
    const pick = (obj, keys) => {
      if (!obj || typeof obj !== 'object') return 0;
      for (const k of keys) if (obj[k] != null) return num(obj[k]);
      return 0;
    };
    const r = (data.resumo && typeof data.resumo === 'object') ? data.resumo : null;
    if (r) {
      /* O app real guarda o balde do mês em resumo.vendasMes (resumo.mes é a
         string 'AAAA-MM'); demo/fixtures antigos usam resumo.mes como objeto. */
      const mesB = [r.vendasMes, r.mes, r.month, r.mensal].find((b) => b && typeof b === 'object') || {};
      const totB = r.totais || r.total || r.geral || {};
      const perRaw = (r.periodo && typeof r.periodo === 'object') ? r.periodo : null;
      const periodo = perRaw ? {
        inicio: typeof perRaw.inicio === 'string' ? perRaw.inicio : null,
        fim: typeof perRaw.fim === 'string' ? perRaw.fim : null,
        rotulo: typeof perRaw.rotulo === 'string' && perRaw.rotulo ? perRaw.rotulo : null,
        ciclo: !!perRaw.ciclo,
        diaInicio: validCycleDay(perRaw.diaInicio),
        diaFechamento: validCycleDay(perRaw.diaFechamento)
      } : null;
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
      data.vendas.forEach((v) => { if (v && isFinite(Number(v.gross))) brutoTotal += Number(v.gross); });
      return { hasResumo: false, qtdTotal: data.vendas.length, brutoTotal };
    }
    return null;
  }

  /* ---- Painel da Vida: métricas combinadas de todos os apps ----
     Tudo sai dos backups (espelhos); nada é inventado: métrica sem
     base volta null e a tela mostra "—" ou o estado vazio. */
  function fmtPct(v) { // variação: sempre com sinal
    if (v == null || isNaN(v)) return '—';
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + '%';
  }
  function fmtPctPlain(v) { // parcela (ex.: sobra sobre o líquido): sinal só se negativo
    if (v == null || isNaN(v)) return '—';
    return (v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + '%';
  }

  /* "Saiu" de um mês no Recibos: recibos do mês (pela data do recibo —
     a mesma definição da tela inicial do app) + contas do mês (pelo
     vencimento — dueDate, ou a data do lançamento quando não há
     vencimento), pagas ou não: conta que vence no mês é dinheiro
     que sai naquele mês. */
  function recibosOut(data, ym, D) {
    const items = recItems(data);
    let recibos = 0, contas = 0, nRec = 0, nCon = 0;
    const contasList = [];
    items.forEach((it) => {
      if (it.type === 'recibo' && periodKeyOf(it.date, D) === ym) { recibos += it.amount; nRec++; }
      else if (it.type === 'conta' && periodKeyOf(it.dueDate || it.date, D) === ym) {
        contas += it.amount; nCon++;
        contasList.push({ name: it.store || it.place || 'Conta', amount: it.amount, due: it.dueDate || null });
      }
    });
    return { recibos, contas, total: recibos + contas, nRec, nCon, contasList };
  }
  function recibosFirstYm(data, D) {
    let first = null;
    recItems(data).forEach((it) => {
      if (it.type !== 'recibo' && it.type !== 'conta') return;
      const ref = it.type === 'conta' ? (it.dueDate || it.date) : it.date;
      const m = periodKeyOf(ref, D);
      if (/^\d{4}-\d{2}$/.test(m) && (first === null || m < first)) first = m;
    });
    return first;
  }

  /* Posição a custo numa data, com o MESMO método do app Meu IR
     (preço médio, operações em ordem cronológica, corte pela data). */
  function irPositionsAt(data, dateIso) {
    const ops = ((data && data.operations) || []).filter((op) => op && typeof op.date === 'string')
      .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const pos = {};
    ops.forEach((op) => {
      if (dateIso && op.date > dateIso) return;
      const p = pos[op.assetId] || (pos[op.assetId] = { qty: 0, cost: 0, pm: 0 });
      const q = Number(op.qty) || 0, pr = Number(op.price) || 0, f = Number(op.fees) || 0;
      if (op.side === 'compra') { p.cost += q * pr + f; p.qty += q; }
      else if (op.side === 'venda') { p.cost -= q * p.pm; p.qty -= q; if (p.qty < 1e-9) { p.qty = 0; p.cost = 0; } }
      p.pm = p.qty > 0 ? p.cost / p.qty : 0;
    });
    return pos;
  }
  function irCostAt(data, dateIso) {
    const pos = irPositionsAt(data, dateIso);
    let total = 0;
    Object.keys(pos).forEach((id) => { if (pos[id].qty > 0) total += pos[id].cost; });
    return total;
  }
  /* Valor de mercado com a regra do próprio app Meu IR: no Tesouro
     Direto a cotação guardada é o VALOR TOTAL da posição; nos demais
     ativos, o preço por unidade. Faltando cotação de algum ativo com
     posição, volta null (não mistura custo com mercado). */
  function irMarket(data) {
    const amap = {};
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
      market += (amap[aid] && amap[aid].type) === 'tesouro' ? Number(q.value) : p.qty * Number(q.value);
      if (q.date && q.date > mDate) mDate = q.date;
    });
    return { market: ok && any ? market : null, marketDate: mDate };
  }

  /* ---- Remessas: diário manual + ponte Wise ----
     A ponte Wise devolve as transferências JPY→BRL (mais recentes
     primeiro), cada uma {id, date, jpy, brl, rate, status}. Só
     contam as CONCLUÍDAS (outgoing_payment_sent / funds_converted);
     cancelada ou qualquer outro status fica fora da lista e dos
     totais. Dedupe: um lançamento manual e uma transferência da
     Wise são a MESMA remessa quando data E valor em ¥ batem —
     aparece uma vez só (a da Wise); o lançamento manual continua
     guardado no diário. ¥ e R$ sempre separados, sem conversão. */
  const WISE_DONE = { outgoing_payment_sent: true, funds_converted: true };
  function wiseCompleted(transfers) {
    if (!Array.isArray(transfers)) return [];
    return transfers
      .filter((t) => t && WISE_DONE[t.status] === true &&
        typeof t.date === 'string' && isFinite(Number(t.jpy)) && isFinite(Number(t.brl)))
      .map((t) => ({
        id: 'wise-' + t.id, wiseId: t.id, date: t.date,
        jpy: Number(t.jpy), brl: Number(t.brl),
        rate: isFinite(Number(t.rate)) ? Number(t.rate) : null,
        source: 'wise'
      }));
  }
  function mergeRemessas(diary, transfers, activities) {
    const wise = wiseCompleted(transfers);
    const wiseKeys = {};
    wise.forEach((w) => { wiseKeys[w.date + '|' + w.jpy] = true; });
    /* Ponte v2 (extrato completo): um lançamento manual que casa
       com QUALQUER movimento real da Wise (envio, adição de saldo,
       gasto) pela mesma chave data+¥ é o mesmo movimento — some da
       lista juntada e continua guardado no diário. É a reconciliação
       da adição de ¥ 20.000 de 29/11/2026, lançada à mão por ele:
       quando ela aparece nas atividades como "dinheiro adicionado",
       a anotação manual não conta duas vezes. */
    wiseActivities(activities).forEach((a) => { wiseKeys[a.date + '|' + Math.abs(a.jpy)] = true; });
    const manual = (Array.isArray(diary) ? diary : [])
      .filter((r) => r && typeof r.date === 'string' && isFinite(Number(r.jpy)) && isFinite(Number(r.brl)))
      .filter((r) => !wiseKeys[r.date + '|' + Number(r.jpy)])
      .map((r) => ({ id: r.id, date: r.date, jpy: Number(r.jpy), brl: Number(r.brl), source: 'manual' }));
    const list = wise.concat(manual)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return {
      list,
      count: list.length,
      wiseCount: wise.length,
      totalJpy: list.reduce((s, r) => s + r.jpy, 0),
      totalBrl: list.reduce((s, r) => s + r.brl, 0)
    };
  }

  /* ---- Wise: extrato completo (ponte v2, ação "atividades") ----
     A ponte devolve os movimentos JPY já classificados:
     {id, date, kind, jpy, title, status} — kind: 'envio' (ao
     Brasil), 'adicao' (dinheiro adicionado ao saldo), 'gasto'
     (cartão/online), 'taxa', 'outro'; jpy COM SINAL (adicao > 0;
     envio/gasto/taxa < 0). Só entram os CONCLUÍDOS. Sem a ponte
     atualizada, a lista é null e esta camada fica desligada —
     tudo o resto funciona como na v2.6.10. */
  const WISE_KINDS = { envio: 1, adicao: 1, gasto: 1, taxa: 1, outro: 1 };
  function wiseActivities(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((a) => a && typeof a.date === 'string' && isFinite(Number(a.jpy)) && WISE_KINDS[a.kind] === 1)
      .filter((a) => !a.status || String(a.status).toUpperCase() === 'COMPLETED')
      .map((a) => ({
        id: 'act-' + (a.id || ''), date: a.date, kind: a.kind, jpy: Number(a.jpy),
        title: typeof a.title === 'string' ? a.title : ''
      }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }
  /* Envio ao Brasil no mês: vem da lista de transferências (ação
     "remessas", a fonte exata, com o R$ de cada envio). */
  function wiseRemessasMes(transfers, ym, D) {
    return wiseCompleted(transfers)
      .filter((t) => periodKeyOf(t.date, D) === ym)
      .reduce((s, t) => s + t.jpy, 0);
  }
  /* Dinheiro adicionado no mês (extrato): o top-up bancado pelo
     Yucho sai da conta dele igual a um envio. */
  function wiseAdicoesMes(activities, ym, D) {
    return wiseActivities(activities)
      .filter((a) => a.kind === 'adicao' && a.jpy > 0 && periodKeyOf(a.date, D) === ym)
      .reduce((s, a) => s + a.jpy, 0);
  }
  /* O que abate da estimativa do Banco dele no mês: envios +
     adições. Gasto online NÃO abate de novo (sai do saldo Wise,
     não do Yucho); taxa idem (já está dentro do valor do envio). */
  function wiseDebitoMes(transfers, activities, ym, D) {
    const remessas = wiseRemessasMes(transfers, ym, D);
    const adicoes = wiseAdicoesMes(activities, ym, D);
    return { remessas, adicoes, total: remessas + adicoes, hasActs: Array.isArray(activities) };
  }

  /* ---- Banco (Yucho): estimativa de saldo por pessoa ----
     Contas SEPARADAS: o salário de cada um cai só na conta dele,
     então a estimativa é por pessoa, nunca do casal. Estimativa
     do mês de UMA pessoa = líquido DELA no mês − saques em
     dinheiro DELA no mês (lançados à mão na Central) − Wise do
     mês DELA (wiseDebito, só de quem tem a conta Wise). saquesPessoa
     são os lançamentos daquela pessoa (de qualquer mês); aqui
     filtra pelo mês ym. A lista volta da mais recente para a
     mais antiga, pronta para mostrar. Sem líquido (mês sem
     cálculo no app Salário), a estimativa é null — não inventa. */
  function bancoEstimativa(liquidoPessoa, saquesPessoa, ym, wiseDebito, D) {
    const list = (Array.isArray(saquesPessoa) ? saquesPessoa : [])
      .filter((s) => s && typeof s.date === 'string' && periodKeyOf(s.date, D) === ym && isFinite(Number(s.amount)))
      .map((s) => ({ id: s.id, date: s.date, amount: Number(s.amount) }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const totalSaques = list.reduce((s, x) => s + x.amount, 0);
    const liquido = liquidoPessoa == null || !isFinite(Number(liquidoPessoa)) ? null : Number(liquidoPessoa);
    /* Wise do mês (só da pessoa dona da conta Wise — o chamador
       passa 0 para os demais): envios + adições abatem igual a
       saque, porque o dinheiro saiu do Yucho dele. */
    const wise = Math.max(0, Number(wiseDebito) || 0);
    return {
      ym, liquido, saques: list, totalSaques, nSaques: list.length, wiseDebito: wise,
      estimativa: liquido != null ? liquido - totalSaques - wise : null
    };
  }

  /* ---- Anuais previstas: despesas que chegam uma vez por ano
     (juminzei, seguro...), guardadas na Central (central-anuais).
     Cada item tem o valor do ANO e o mês da cobrança; a provisão
     mensal é valor ÷ 12, arredondada por item — e o total do mês
     é a soma das provisões exibidas (o que a pessoa vê é o que
     soma). São ESTIMATIVAS de planejamento, nunca valores
     exatos: o valor oficial pode mudar quando a cobrança chegar
     (regra dele, 2026-12-02). Item sem nome ou sem valor positivo
     não conta — não inventa provisão. */
  const MESES_FULL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function anuaisSummary(list) {
    const items = (Array.isArray(list) ? list : [])
      .filter((a) => a && typeof a.name === 'string' && a.name.trim() && isFinite(Number(a.amountYear)) && Number(a.amountYear) > 0)
      .map((a) => {
        const amountYear = Math.round(Number(a.amountYear));
        const dm = Number(a.dueMonth);
        return {
          id: a.id, name: a.name.trim(), amountYear,
          dueMonth: isFinite(dm) && dm >= 1 && dm <= 12 ? Math.round(dm) : null,
          note: typeof a.note === 'string' ? a.note : '',
          provisao: Math.round(amountYear / 12)
        };
      });
    return { items, provisaoMes: items.reduce((s, a) => s + a.provisao, 0) };
  }

  function painelVida(opts) {
    const now = (opts && opts.now) || new Date();
    const D = validCycleDay(opts && opts.cycleCloseDay);
    const todayIso = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
    const ym = periodKeyOf(todayIso, D);
    const year = ym.slice(0, 4);
    const salInner = (opts && opts.salInner) || null;
    const recData = (opts && opts.recData) || null;
    const irData = (opts && opts.irData) || null;
    const venData = (opts && opts.venData) || null;
    const remessas = (opts && Array.isArray(opts.remessas)) ? opts.remessas : [];
    const anuais = anuaisSummary(opts && opts.anuais);

    /* ---------- Bloco ¥ ---------- */
    const firstRecYm = recData ? recibosFirstYm(recData, D) : null;
    const monthOf = (m) => {
      const sal = salInner ? msjMonthYm(salInner, m) : null;
      const net = sal && sal.anySnap ? sal.totalNet : null;
      const gross = sal && sal.anySnap ? sal.totalGross : null;
      const out = (recData && firstRecYm && m >= firstRecYm) ? recibosOut(recData, m, D) : null;
      const saiu = out ? out.total : null;
      const sobra = net != null && saiu != null ? net - saiu : null;
      return {
        ym: m, label: ymLabel(m), periodo: periodOfYm(m, D),
        periodoLabel: periodOfYm(m, D).label, gross, net,
        deductions: gross != null && net != null ? gross - net : null,
        partial: !!(sal && sal.anySnap && !sal.complete),
        out, saiu, sobra,
        sobraPct: sobra != null && net > 0 ? (sobra / net) * 100 : null
      };
    };
    const serie = [];
    for (let i = 11; i >= 0; i--) serie.push(monthOf(ymShift(ym, -i)));
    const cur = serie[serie.length - 1];
    const yearMonths = [];
    for (let m = 1; m <= Number(ym.slice(5, 7)); m++) yearMonths.push(monthOf(year + '-' + pad2(m)));
    const sumOver = (list, key) => {
      let s = 0, n = 0;
      list.forEach((x) => { if (x[key] != null) { s += x[key]; n++; } });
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
    const prevMonths = yearMonths.map((x) => monthOf(ymShift(x.ym, -12)));
    const yoyPair = (key) => {
      let curS = 0, prevS = 0, n = 0;
      yearMonths.forEach((x, i) => {
        if (x[key] != null && prevMonths[i][key] != null) { curS += x[key]; prevS += prevMonths[i][key]; n++; }
      });
      return n && prevS > 0 ? { pct: (curS / prevS - 1) * 100, months: n } : null;
    };
    let salSince = null;
    if (salInner) Object.keys(salInner).forEach((k) => {
      const mm = /-months-(\d{4}-\d{2})$/.exec(k);
      if (mm && (salSince === null || mm[1] < salSince)) salSince = mm[1];
    });
    const yen = {
      hasSal: !!salInner, hasRec: !!recData, salSince, firstRecYm,
      month: cur, serie,
      year: {
        gross: yGross.n ? yGross.total : null, grossMonths: yGross.n,
        net: yNet.n ? yNet.total : null, netMonths: yNet.n,
        saiu: ySaiu.n ? ySaiu.total : null, months: yNetBoth.n,
        saiuRecibos: ySaiu.n ? ySaiuRec : null, saiuContas: ySaiu.n ? ySaiuCon : null,
        sobra: ySobra,
        sobraPct: ySobra != null && yNetBoth.total > 0 ? (ySobra / yNetBoth.total) * 100 : null
      },
      yoy: { net: yoyPair('net'), saiu: yoyPair('saiu') },
      remessas: { count: remessas.length, jpy: remessas.reduce((s, r) => s + (Number(r && r.jpy) || 0), 0) },
      /* Anuais previstas (v2.8.0): a provisão do mês e a Sobra
         livre (Sobra − provisão). A Sobra oficial NÃO muda —
         a livre é uma leitura a mais, sempre estimativa. Sem
         itens ou sem Sobra, sobraLivre é null e a tela não
         mostra as linhas. */
      anuais: {
        items: anuais.items, provisaoMes: anuais.provisaoMes,
        sobraLivre: anuais.items.length && cur.sobra != null ? cur.sobra - anuais.provisaoMes : null
      }
    };

    /* ---------- Bloco R$ ---------- */
    let invest = null, meta = null;
    if (irData) {
      const s = irSummary(irData);
      const mk = irMarket(irData);
      const hp = irData.histProventos || {};
      const byYearMap = {};
      Object.keys(hp).forEach((k) => {
        const y = k.slice(0, 4);
        if (!/^\d{4}$/.test(y)) return;
        const b = byYearMap[y] || (byYearMap[y] = { total: 0, months: 0 });
        b.total += Number(hp[k]) || 0;
        b.months++;
      });
      const provByYear = Object.keys(byYearMap).sort().reverse().map((y) => {
        const prev = byYearMap[String(Number(y) - 1)];
        return {
          year: y, total: byYearMap[y].total, months: byYearMap[y].months,
          partial: byYearMap[y].months < 12,
          varPct: prev && prev.total > 0 ? (byYearMap[y].total / prev.total - 1) * 100 : null
        };
      });
      const costPrevDec = irCostAt(irData, (Number(year) - 1) + '-12-31');
      invest = {
        cost: s.totalCost, nAssets: s.nAssets,
        market: mk.market, marketDate: mk.marketDate,
        prov12: s.total12, provAll: s.allTime, provByYear,
        costPrevDec: costPrevDec > 0 ? costPrevDec : null,
        growthPct: costPrevDec > 0 && s.totalCost > 0 ? (s.totalCost / costPrevDec - 1) * 100 : null
      };
      /* Meta EDITÁVEL no Meu IR (v29): o valor dele viaja no backup
         (irData.metaObjetivo) e a Central só lê — 2M é só o exemplo
         inicial de quem nunca definiu. (Mutation histórica 2026-12-24:
         aqui era 2000000 fixo e ignorava a meta do usuário.) */
      const metaGoal = Number(irData.metaObjetivo) > 0 ? Number(irData.metaObjetivo) : 2000000;
      meta = { goal: metaGoal, invested: s.totalCost, pct: s.totalCost > 0 ? (s.totalCost / metaGoal) * 100 : 0 };
    }
    const ven = venData ? vendasSummary(venData) : null;
    const brl = {
      hasIr: !!irData, hasVen: !!venData, invest, meta,
      vendas: ven ? {
        hasResumo: !!ven.hasResumo, periodo: ven.periodo || null, mesKey: ven.mesKey || null,
        mes: ven.mes || null, totais: ven.totais || null,
        taxasMes: ven.mes ? ven.mes.bruto - ven.mes.liquido : null,
        qtdTotal: ven.totais ? ven.totais.qtd : (ven.qtdTotal || 0),
        brutoTotal: ven.totais ? ven.totais.bruto : (ven.brutoTotal || 0),
        empty: !((ven.totais && ven.totais.qtd) || (ven.mes && ven.mes.qtd) || ven.qtdTotal)
      } : null
    };
    return { ym, year, periodo: periodOfYm(ym, D), cycleCloseDay: D, yen, brl };
  }

  /* ---- Comprovantes do Brasil (R$): leitura e casamento ----
     O comprovante de pagamento de uma conta/cartão do Brasil
     (boleto pago no app do banco) traz: favorecido, emissor,
     valor em R$, vencimento e a data do pagamento. A leitura
     abaixo entende o TEXTO do comprovante (colado pelo dono ou
     vindo de OCR) e extrai esses campos; o que não der pra ler
     com segurança fica vazio — nunca inventado. O casamento
     procura o item ABERTO do checklist que é aquela conta:
     mesmo vencimento (+3) e nome parecido (+2; item sem data
     ganha +1, porque não contradiz). Só sugere com 3+ pontos. */
  const COMP_MESES = { JAN: '01', FEV: '02', MAR: '03', ABR: '04', MAI: '05', JUN: '06', JUL: '07', AGO: '08', SET: '09', OUT: '10', NOV: '11', DEZ: '12' };
  function compDataExtensa(s) { // "05 DEZ 2026" → "2026-12-05"
    const m = /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/.exec(s || '');
    if (!m) return null;
    const mm = COMP_MESES[m[2].toUpperCase().slice(0, 3)];
    if (!mm) return null;
    return m[3] + '-' + mm + '-' + String(m[1]).padStart(2, '0');
  }
  function compDataBarra(s) { // "05/12/2026" → "2026-12-05"
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || '');
    return m ? m[3] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0') : null;
  }
  function parseComprovanteText(text) {
    const out = { favorecido: '', emissor: '', valorBrl: null, vencimento: null, pagoEm: null };
    if (typeof text !== 'string' || !text.trim()) return out;
    const lines = text.split(/\r?\n/).map((l) => l.trim());
    const valorM = /R\$\s*([\d.]+,\d{2})/.exec(text);
    if (valorM) { const v = Number(valorM[1].replace(/\./g, '').replace(',', '.')); if (isFinite(v)) out.valorBrl = v; }
    const grab = (re) => { // valor depois do rótulo, na mesma linha ou na seguinte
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
      // comprovantes de app (ex.: Nubank) trazem a data do pagamento
      // no cabeçalho, por extenso — a primeira data que não seja o
      // próprio vencimento é o pagamento
      const head = compDataExtensa(text);
      if (head && head !== out.vencimento) out.pagoEm = head;
    }
    return out;
  }
  function compNorm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function matchComprovante(comp, items) {
    if (!comp || !Array.isArray(items)) return null;
    const toks = [];
    [comp.favorecido, comp.emissor].forEach((s) => {
      compNorm(s).split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 4 && toks.indexOf(w) < 0) toks.push(w); });
    });
    let best = null;
    items.filter((it) => it && !it.done && typeof it.text === 'string').forEach((it) => {
      let score = 0;
      const reasons = [];
      if (comp.vencimento && it.due && it.due === comp.vencimento) { score += 3; reasons.push('mesmo vencimento'); }
      const hit = toks.find((tk) => compNorm(it.text).indexOf(tk) >= 0);
      if (hit) {
        score += 2; reasons.push('nome parecido ("' + hit + '")');
        if (!it.due) { score += 1; reasons.push('item sem data'); }
      }
      if (score > 0 && (!best || score > best.score)) best = { id: it.id, text: it.text, due: it.due || null, score, reasons };
    });
    return best && best.score >= 3 ? best : null;
  }

  /* ---- Exportar Excel (.xlsx): dados e arquivo ----
     excelData monta as planilhas a partir do que a Central lê;
     ¥ e R$ NUNCA na mesma coluna nem no mesmo total (regra dele,
     2026-11-29): planilhas separadas por moeda e, nas Remessas,
     colunas separadas (enviado ¥ × recebido R$). buildXlsx gera
     o arquivo no aparelho: ZIP sem compressão (store) + XML das
     planilhas, sem biblioteca externa. */
  function excelData(opts) {
    const o = opts || {};
    const now = o.now || new Date();
    const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
    const sheets = [];
    const D = validCycleDay(o.cycleCloseDay);
    const nowIso = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
    const salRows = [['Período', 'Funcionário', 'Bruto (¥)', 'Líquido (¥)']];
    if (o.salInner) {
      for (let i = 11; i >= 0; i--) {
        const ym = ymShift(periodKeyOf(nowIso, D), -i);
        msjMonthYm(o.salInner, ym).employees.forEach((e) => {
          if (e.hasSnap) salRows.push([ymLabel(ym) + ' · ' + periodOfYm(ym, D).label + ' (recorte do app Salário)', e.name, e.gross, e.net]);
        });
      }
    }
    sheets.push({ name: 'Salário ¥', rows: salRows });
    const recRows = [['Data', 'Tipo', 'Loja / conta', 'Valor (¥)', 'Vencimento', 'Paga']];
    recItems(o.recData).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      .forEach((it) => recRows.push([it.date, it.type, it.store, it.amount, it.dueDate || '', it.type === 'conta' ? (it.paid ? 'sim' : 'não') : '']));
    sheets.push({ name: 'Recibos ¥', rows: recRows });
    const remRows = [['Data', 'Origem', 'Enviado (¥)', 'Recebido (R$)']];
    let tJ = 0, tB = 0;
    (Array.isArray(o.remessas) ? o.remessas : []).forEach((r) => {
      remRows.push([r.date, r.source === 'wise' ? 'Wise' : 'manual', r.jpy, round2(r.brl)]);
      tJ += r.jpy; tB += r.brl;
    });
    if (remRows.length > 1) remRows.push(['Total', '', tJ, round2(tB)]);
    sheets.push({ name: 'Remessas', rows: remRows });
    const irRows = [['Classe', 'Custo (R$)']];
    if (o.irData) {
      const s = irSummary(o.irData);
      s.byClass.forEach((c) => irRows.push([c.label, round2(c.value)]));
      irRows.push(['Total a custo (R$)', round2(s.totalCost)]);
      irRows.push(['Proventos · últimos 12 meses (R$)', round2(s.total12)]);
      if (s.market != null) irRows.push(['Valor de mercado (R$)', round2(s.market)]);
    }
    sheets.push({ name: 'Investimentos R$', rows: irRows });
    const venRows = [['Período', 'Vendas', 'Bruto (R$)', 'Líquido da plataforma (R$)', 'Lucro (R$)']];
    const vs = o.venData ? vendasSummary(o.venData) : null;
    if (vs && vs.hasResumo) {
      venRows.push([(vs.periodo && vs.periodo.rotulo ? 'Período ' + vs.periodo.rotulo + ' (recorte do app Vendas)' : 'Mês (recorte do app Vendas)'), vs.mes.qtd, round2(vs.mes.bruto), round2(vs.mes.liquido), round2(vs.mes.lucro)]);
      venRows.push(['Total', vs.totais.qtd, round2(vs.totais.bruto), '', round2(vs.totais.lucro)]);
    }
    sheets.push({ name: 'Vendas R$', rows: venRows });
    const compRows = [['Pago em', 'Favorecido', 'Emissor', 'Valor (R$)', 'Vencimento']];
    (Array.isArray(o.comprovantes) ? o.comprovantes : []).forEach((c) => {
      compRows.push([c.pagoEm || '', c.favorecido || '', c.emissor || '', c.valorBrl != null ? round2(c.valorBrl) : '', c.vencimento || '']);
    });
    sheets.push({ name: 'Comprovantes R$', rows: compRows });
    /* Anuais Previstas (v2.8.0): só entra quando o chamador passa
       a lista (a Central passa sempre; é ¥, planilha própria). */
    if (Array.isArray(o.anuais)) {
      const anRows = [['Nome', 'Valor do ano (¥)', 'Provisão por mês (¥)', 'Mês da cobrança', 'Observação']];
      anuaisSummary(o.anuais).items.forEach((a) => {
        anRows.push([a.name, a.amountYear, a.provisao, a.dueMonth ? MESES_FULL[a.dueMonth - 1] : '', a.note]);
      });
      sheets.push({ name: 'Anuais Previstas', rows: anRows });
    }
    return sheets;
  }
  function buildXlsx(sheets) {
    const escX = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const colRef = (i) => { let s = ''; let n = i + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
    const sheetXml = (rows) => {
      const body = rows.map((row, ri) => '<row r="' + (ri + 1) + '">' + row.map((cell, ci) => {
        const ref = colRef(ci) + (ri + 1);
        if (typeof cell === 'number' && isFinite(cell)) return '<c r="' + ref + '"><v>' + cell + '</v></c>';
        if (cell === '' || cell == null) return '<c r="' + ref + '"/>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + escX(cell) + '</t></is></c>';
      }).join('') + '</row>').join('');
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + body + '</sheetData></worksheet>';
    };
    const names = sheets.map((s, i) => s.name || ('Planilha ' + (i + 1)));
    const files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + names.map((n, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => '<sheet name="' + escX(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + names.map((n, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>' }
    ];
    sheets.forEach((s, i) => files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s.rows || []) }));
    const enc = new TextEncoder();
    if (!buildXlsx._crc) {
      const t = [];
      for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
      buildXlsx._crc = t;
    }
    const crcTable = buildXlsx._crc;
    const crc32 = (bytes) => { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const u16 = (v) => [v & 0xFF, (v >>> 8) & 0xFF];
    const u32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const nameB = enc.encode(f.name);
      const dataB = enc.encode(f.data);
      const crc = crc32(dataB);
      const local = new Uint8Array([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(dataB.length), u32(dataB.length), u16(nameB.length), u16(0)));
      chunks.push(local, nameB, dataB);
      central.push({ nameB, crc, size: dataB.length, offset });
      offset += local.length + nameB.length + dataB.length;
    });
    let cdSize = 0;
    central.forEach((c) => {
      const rec = new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c.crc), u32(c.size), u32(c.size), u16(c.nameB.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset)));
      chunks.push(rec, c.nameB);
      cdSize += rec.length + c.nameB.length;
    });
    chunks.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(offset), u16(0))));
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let p = 0;
    chunks.forEach((c) => { out.set(c, p); p += c.length; });
    return out;
  }

  /* ---- Ponte própria da Central (v3.1.3): junção dos registros
     PRÓPRIOS (checklist, diário de remessas, comprovantes, anuais,
     saques) entre este aparelho e a nuvem. Merge SEM apagar: por
     id, o mais novo (updatedAt) vence; exclusão viaja como
     tombstone {col, id, deletedAt} e só vence item mais velho que
     ela — item editado/recriado depois da exclusão vive e o
     tombstone cai. Seeds aplicadas: união. Empate de carimbo com
     conteúdo diferente: desempate determinístico pelo JSON maior,
     pra os aparelhos convergirem sem depender de quem puxou
     primeiro. Item antigo sem carimbo vale 0 (semente idêntica nos
     dois lados junta sem conflito). */
  /* EMAGRECIMENTO PREPARADO (2026-12-18, nada removido): quando o
     Recibos Futuro publicar, 'anuais' e o registro de contas/checklist
     de contas saem da Central (viram leitura do Recibos) — ver
     EMAGRECIMENTO.md na cópia adiantada. Remover antes = duas verdades. */
  const OWN_COLS = ['checklist', 'remessas', 'comprovantes', 'anuais', 'saques'];
  function ownStamp(it) {
    const n = Number(it && (it.updatedAt != null ? it.updatedAt : it.createdAt));
    return isFinite(n) ? n : 0;
  }
  function mergeOwnData(local, remote) {
    const L = local || {}, R = remote || {};
    const tombs = {};
    [L.tombstones, R.tombstones].forEach((list) => {
      (Array.isArray(list) ? list : []).forEach((tb) => {
        if (!tb || OWN_COLS.indexOf(tb.col) < 0 || tb.id == null) return;
        const k = tb.col + '|' + tb.id;
        const at = Number(tb.deletedAt) || 0;
        if (!tombs[k] || at > tombs[k].deletedAt) tombs[k] = { col: tb.col, id: tb.id, deletedAt: at };
      });
    });
    const out = {};
    OWN_COLS.forEach((col) => {
      const byId = {};
      [L[col], R[col]].forEach((list) => {
        (Array.isArray(list) ? list : []).forEach((it) => {
          if (!it || it.id == null) return;
          const cur = byId[it.id];
          if (!cur) { byId[it.id] = it; return; }
          const a = ownStamp(cur), b = ownStamp(it);
          if (b > a || (b === a && JSON.stringify(it) > JSON.stringify(cur))) byId[it.id] = it;
        });
      });
      out[col] = Object.keys(byId).map((id) => byId[id]).filter((it) => {
        const tb = tombs[col + '|' + it.id];
        if (!tb) return true;
        if (tb.deletedAt >= ownStamp(it)) return false;
        delete tombs[col + '|' + it.id];
        return true;
      });
    });
    const seeds = {};
    [L.seedsAplicadas, R.seedsAplicadas].forEach((list) => {
      (Array.isArray(list) ? list : []).forEach((s) => { if (typeof s === 'string') seeds[s] = true; });
    });
    out.seedsAplicadas = Object.keys(seeds);
    out.tombstones = Object.keys(tombs).map((k) => tombs[k]);
    return out;
  }

  /* ---- Salro Link: texto de conexão que o dono cola no assistente dele ---- */
  const LINK_APPS = {
    sal: { nome: 'Salro Salário', dica: 'Os dados são um despejo das chaves internas do app (prefixo msj-); os meses fechados ficam nas chaves msj-v4-3-months-AAAA-MM e os dias nas chaves msj-v4-2-days-AAAA-MM-DD.' },
    ir: { nome: 'Salro IR (Minha Declaração de IR)', dica: 'Os dados têm assets (ativos), operations (operações), histProventos (proventos por mês) e quotes (cotações manuais).' },
    rec: { nome: 'Salro Recibos (Meus Recibos JP)', dica: 'Os dados têm items: a lista de recibos, contas com vencimento e promoções fotografados.' },
    ven: { nome: 'Salro Vendas', dica: 'Os dados têm as vendas, despesas, saques e campanhas registradas no app, além de um resumo.' },
    wise: { nome: 'Wise — Remessas (ponte da Salro Central)', dica: 'A ponte é SÓ LEITURA: ela devolve as transferências Japão → Brasil (JPY→BRL) feitas na Wise.' }
  };
  function linkPrompt(appKey, url, key) {
    const app = LINK_APPS[appKey];
    if (!app || !url || !key) return '';
    if (appKey === 'wise') {
      /* A ponte da Wise NÃO segue o envelope de backup dos apps:
         é uma leitura só, com a ação "remessas" — o texto precisa
         dizer isso, senão o assistente tenta ler/escrever o
         envelope errado. */
      return [
        'Você agora está conectado à minha ponte da Wise (padrão Salro Link, SOMENTE LEITURA). Ela lê as minhas transferências na Wise e fica no meu próprio Google Drive:',
        '- Link da ponte: ' + url,
        '- Chave: ' + key,
        '',
        'COMO LER: faça GET em "' + url + '?action=remessas&key=' + key + '". A resposta é um JSON {ok, updatedAt, count, transfers} — transfers é a lista das minhas transferências JPY→BRL, mais recentes primeiro, cada uma com {id, date, jpy, brl, rate, status}. Status "outgoing_payment_sent" e "funds_converted" = concluída; "cancelled" (ou qualquer outro status) = NÃO concluída — não conte nos totais. ' + app.dica,
        'ESCREVER: esta ponte não aceita escrita, é só leitura. Nunca tente POST nela.',
        '',
        'REGRAS DE SEGURANÇA (obrigatórias):',
        '1. Nunca mostre a minha chave em respostas, arquivos ou registros; ela é uma senha.',
        '2. Valores e datas devem ser fiéis à fonte — o que não der para ler com segurança fica em branco, nunca inventado.',
        '3. Valores em ienes (¥) e em reais (R$) sempre separados; se converter, diga a taxa usada.',
        '',
        'Para confirmar que entendeu: leia a ponte agora e me diga quantas transferências concluídas encontrou e os totais em ¥ e em R$.'
      ].join('\n');
    }
    return [
      'Você agora está conectado ao meu app ' + app.nome + ' (padrão Salro Link). Meus dados ficam numa ponte na nuvem, no meu próprio Google Drive:',
      '- Link da ponte: ' + url,
      '- Chave: ' + key,
      '',
      'COMO LER: faça GET em "' + url + '?action=read&key=' + key + '". A resposta é um JSON com o envelope {app, version, exportedAt, data} — é dentro de data que ficam os registros. ' + app.dica,
      'COMO ESCREVER: primeiro leia o estado atual; aplique a alteração sobre ele; depois faça POST em "' + url + '?action=write&key=' + key + '" com o envelope COMPLETO atualizado (corpo JSON, content-type text/plain). Nunca envie um envelope parcial — a escrita substitui o arquivo inteiro. Confirme a escrita com um novo GET e compare o que voltou.',
      '',
      'REGRAS DE SEGURANÇA (obrigatórias):',
      '1. Nunca sobrescreva um backup com MENOS registros do que o que você leu, sem me avisar antes.',
      '2. Ao juntar dados, una pelos IDs dos registros — nunca apague um registro que você não criou.',
      '3. Nunca mostre a minha chave em respostas, arquivos ou registros; ela é uma senha.',
      '4. Valores e datas devem ser fiéis à fonte (foto, holerite, recibo) — o que não der para ler com segurança fica em branco, nunca inventado.',
      '5. Valores em ienes (¥) e em reais (R$) sempre separados; se converter, diga a taxa usada.',
      '6. Se o app tiver mais de uma pessoa ou perfil, confirme comigo de quem são os dados antes de escrever — e nunca altere os dados de outra pessoa sem pedido explícito.',
      '',
      'Para confirmar que entendeu: leia a ponte agora e me diga quantos registros encontrou e de que período eles são.'
    ].join('\n');
  }


  /* ---- Medidor de nível de riqueza (spec central-medidor-nivel) ----
     A Central EXIBE; quem decide o nível é o placar mensal (leitura
     humana: nível + evidência + próximo portão + data). Nenhum valor
     pessoal mora no código: patrimônio vem da leitura do Meu IR que
     a Central já faz; sem leitura, meta volta null (nunca 0% falso).
     Definições curtas em português simples — texto aguardando a
     aprovação dele no build (spec §8.1). */
  const NIVEIS_LIBERDADE = [
    { id: 'vitima', nome: 'Vítima', def: 'O dinheiro manda: falta no fim do mês e cada imprevisto vira dívida. O passo seguinte é parar de sangrar — saber quanto entra e quanto sai.' },
    { id: 'sobrevivente', nome: 'Sobrevivente', def: 'As contas fecham no zero a zero, sem sobra. O passo seguinte é fazer sobrar um pouco todo mês, mesmo que seja pouco.' },
    { id: 'trabalhador', nome: 'Trabalhador', def: 'Sobra dinheiro do trabalho e ele é guardado/investido todo mês. A renda ainda depende 100% do emprego. O passo seguinte é criar uma renda que não dependa só das suas horas.' },
    { id: 'jogador', nome: 'Jogador', def: 'Começou a jogar o jogo do dinheiro: uma segunda fonte de renda existe e vende de verdade, repetidas vezes. O passo seguinte é essa renda crescer até cobrir parte das contas.' },
    { id: 'construtor', nome: 'Construtor', def: 'A renda construída já paga uma parte real da vida e o patrimônio cresce todo mês. O passo seguinte é ela cobrir o custo de vida inteiro.' },
    { id: 'arquiteto', nome: 'Arquiteto', def: 'O patrimônio e as rendas construídas cobrem o custo de vida: trabalhar vira escolha, não obrigação. O passo seguinte é proteger e organizar isso para durar.' },
    { id: 'soberano', nome: 'Soberano', def: 'Liberdade com folga: o dinheiro trabalha, as decisões são suas e o tempo é seu. O passo seguinte é usar essa liberdade para algo maior que você.' },
    { id: 'visionario', nome: 'Visionário', def: 'A liberdade vira legado: o que foi construído ajuda outras pessoas e continua depois de você.' }
  ];
  function nivelMedidor(opts) {
    const o = opts || {};
    const placar = o.placar && typeof o.placar === 'object' ? o.placar : null;
    const idx = placar ? NIVEIS_LIBERDADE.findIndex((n) => n.id === placar.nivelAtual) : -1;
    const transIdx = placar && placar.emTransicaoPara
      ? NIVEIS_LIBERDADE.findIndex((n) => n.id === placar.emTransicaoPara) : -1;
    const goal = Number(o.metaValor) > 0 ? Number(o.metaValor) : 2000000;
    const invested = o.patrimonio == null || !isFinite(Number(o.patrimonio)) ? null : Number(o.patrimonio);
    return {
      niveis: NIVEIS_LIBERDADE.map((n, i) => Object.assign({}, n, {
        estado: idx < 0 ? 'futuro' : i < idx ? 'vencido' : i === idx ? 'atual' : 'futuro'
      })),
      atual: idx >= 0 ? NIVEIS_LIBERDADE[idx] : null,
      transicaoPara: transIdx > idx ? NIVEIS_LIBERDADE[transIdx] : null,
      evidencia: placar && placar.evidencia ? String(placar.evidencia) : null,
      proximoPortao: placar && placar.proximoPortao ? String(placar.proximoPortao) : null,
      placarData: placar && placar.placarData ? String(placar.placarData) : null,
      meta: invested == null ? null : { goal, invested, pct: (invested / goal) * 100 },
      patrimonioLidoEm: o.patrimonioLidoEm || null
    };
  }

  return { NIVEIS_LIBERDADE, nivelMedidor, ymOf, ymShift, ymLabel, validCycleDay, cycleStartDayForClose, cycleCloseDayForStart, cycleFix1615, cycleClosingDay, periodKeyOf, periodRange, periodRangeLabel, periodOfYm, periodOfDate, fmtJPY, fmtBRL, fmtBRL0, fmtPct, fmtPctPlain, moneyClass, msjMonth, msjMonthYm, irSummary, irCostAt, irMarket, recibosSummary, recibosOut, recibosFirstYm, vendasSummary, painelVida, parseSafe, linkPrompt, LINK_APPS, wiseCompleted, mergeRemessas, bancoEstimativa, wiseActivities, wiseRemessasMes, wiseAdicoesMes, wiseDebitoMes, parseComprovanteText, matchComprovante, anuaisSummary, excelData, buildXlsx, OWN_COLS, mergeOwnData };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SalroCalc;

/* ================= App (navegador) ================= */
if (typeof document !== 'undefined') (() => {
  const $ = (id) => document.getElementById(id);
  const LS = {
    salUrl: 'central-conn-salario-url', salKey: 'central-conn-salario-key',
    irUrl: 'central-conn-ir-url', irKey: 'central-conn-ir-key',
    recUrl: 'central-recibosUrl', recKey: 'central-recibosKey',
    venUrl: 'central-conn-vendas-url', venKey: 'central-conn-vendas-key',
    wiseUrl: 'central-conn-wise-url', wiseKey: 'central-conn-wise-key',
    cenUrl: 'central-conn-central-url', cenKey: 'central-conn-central-key',
    cacheSal: 'central-cache-salario', cacheIr: 'central-cache-ir', cacheRec: 'central-cache-recibos',
    cacheVen: 'central-cache-vendas', cacheWise: 'central-wise',
    checklist: 'central-checklist', demo: 'central-demo', remessas: 'central-remessas',
    saques: 'central-saques', comprovantes: 'central-comprovantes',
    anuais: 'central-anuais', seedsAplicadas: 'central-seeds-aplicadas',
    tombstones: 'central-tombstones', ownPending: 'central-ponte-pendente',
    lock: 'central-lock', lockPrompted: 'central-lock-prompted',
    lastSyncOk: 'central-last-sync-ok',
    decisaoAdiada: 'central-decisao-adiada', diarioSnapshot: 'central-diario-snapshot',
    cycleStartDay: 'central-cycleStartDay', cycleCloseDay: 'central-cycleCloseDay'
  };
  const store = {
    get(k, fb) { try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {/* dado guardado inválido: segue com o padrão seguro */} },
    getRaw(k, fb) { const v = localStorage.getItem(k); return v == null ? fb : v; },
    setRaw(k, v) { try { localStorage.setItem(k, v); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */} }
  };
  const isDemo = () => store.getRaw(LS.demo, '') === '1';
  /* Ciclo do mês (v3.2.1): salvo só neste aparelho, fora da ponte
     própria/backup — sincronização e chaves intactas. Sem dias
     salvos, vale o mês do calendário, como sempre. */
  /* Migração única 26→25 vira 16→15 (v3.3.3), antes de qualquer
     leitura do ciclo. Roda uma vez (flag central-cycleFix1615);
     dados e demais chaves intactos — só os dois dias do ciclo. */
  try {
    if (!store.getRaw('central-cycleFix1615', '')) {
      const fixCiclo = SalroCalc.cycleFix1615(store.getRaw(LS.cycleCloseDay, ''));
      if (fixCiclo) {
        store.setRaw(LS.cycleCloseDay, fixCiclo.closeDay);
        store.setRaw(LS.cycleStartDay, fixCiclo.startDay);
      }
      store.setRaw('central-cycleFix1615', '1');
    }
  } catch (e) { /* armazenamento do aparelho indisponível: ciclo segue como estava, sem travar a tela */ }
  const cycleCloseDay = () => SalroCalc.validCycleDay(parseInt(store.getRaw(LS.cycleCloseDay, ''), 10));
  const cycleStartDay = () => { const D = cycleCloseDay(); return D ? SalroCalc.cycleStartDayForClose(D) : null; };
  const periodoAtual = () => {
    const d = new Date();
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return SalroCalc.periodOfDate(iso, cycleCloseDay());
  };
  const periodoTexto = () => {
    const D = cycleCloseDay(), per = periodoAtual();
    return D ? 'período ' + per.label + ' (começa dia ' + cycleStartDay() + ', fecha dia ' + D + ')'
             : 'mês do calendário (' + per.label + ')';
  };
  /* Rótulo do resumo pronto do Vendas: o período que ELE mandou;
     sem período no resumo, diz honestamente que o recorte é dele. */
  const vendasPeriodoTexto = (s) => (s && s.periodo && s.periodo.rotulo)
    ? 'período ' + s.periodo.rotulo + ' (recorte do app Vendas)'
    : 'mês no recorte do app Vendas';
  const CONN_KEYS = {
    sal: { url: LS.salUrl, key: LS.salKey },
    ir: { url: LS.irUrl, key: LS.irKey },
    rec: { url: LS.recUrl, key: LS.recKey },
    ven: { url: LS.venUrl, key: LS.venKey },
    wise: { url: LS.wiseUrl, key: LS.wiseKey },
    cen: { url: LS.cenUrl, key: LS.cenKey }
  };
  const CACHE_KEYS = { sal: LS.cacheSal, ir: LS.cacheIr, rec: LS.cacheRec, ven: LS.cacheVen };
  const conn = (app) => {
    const k = CONN_KEYS[app];
    return {
      url: (store.getRaw(k.url, '') || '').trim(),
      key: (store.getRaw(k.key, '') || '').trim()
    };
  };
  const hasConn = (app) => { const c = conn(app); return !!(c.url && c.key); };

  /* ================= Ponte própria da Central (v3.1.3) =================
     Os registros que nascem DENTRO da Central — checklist, diário
     de remessas, comprovantes do Brasil, despesas anuais, saques e
     as seeds aplicadas — ganham a própria ponte (Apps Script/Drive,
     mesmo padrão dos outros apps): envelope completo
     {app, version, exportedAt, data}, GET ?key&action=read,
     POST ?key&action=write. Sem link+chave em ☰ Mais → ⚙️ Conexões, nada
     muda: os registros ficam só neste aparelho, como sempre.
     Com a ponte: mudou → envia sozinho (espera ~4s juntando
     mudanças; ao sair do app tenta na hora); abriu/voltou → puxa e
     junta (máx. 1×/min pelo maybeResync). A junção nunca apaga por
     ausência: por id, mais-novo-vence, e exclusão viaja como
     tombstone (SalroCalc.mergeOwnData). Antes de enviar, RELÊ a
     nuvem e junta — nunca sobrescreve o que outro aparelho gravou.
     A pendência de envio fica gravada (central-ponte-pendente) e
     sobrevive a fechar o app: tenta de novo ao abrir, ao voltar,
     quando a internet volta e a cada 30s enquanto o app estiver
     aberto. Modo demonstração nunca sincroniza. Link e chave ficam
     só neste aparelho, fora do envelope. */
  const OWN_LS = { checklist: LS.checklist, remessas: LS.remessas, comprovantes: LS.comprovantes, anuais: LS.anuais, saques: LS.saques };
  let ownPushTimer = null, ownRetryTimer = null, ownSyncing = false, ownError = false, ownDirtyGen = 0;
  const ownPending = () => store.getRaw(LS.ownPending, '') === '1';
  function ownLocalData() {
    const d = {};
    SalroCalc.OWN_COLS.forEach((col) => { const v = store.get(OWN_LS[col], []); d[col] = Array.isArray(v) ? v : []; });
    const seeds = store.get(LS.seedsAplicadas, []);
    d.seedsAplicadas = Array.isArray(seeds) ? seeds : [];
    const tombs = store.get(LS.tombstones, []);
    d.tombstones = Array.isArray(tombs) ? tombs : [];
    return d;
  }
  function ownApplyData(d) {
    SalroCalc.OWN_COLS.forEach((col) => store.set(OWN_LS[col], d[col] || []));
    store.set(LS.seedsAplicadas, d.seedsAplicadas || []);
    store.set(LS.tombstones, d.tombstones || []);
    renderChecklist(); renderRemessas(); renderComprovantes(); renderAnuais();
    renderBanco(); renderHoje(); renderVida();
  }
  /* Grava uma coleção própria carimbando o que mudou (updatedAt) e
     transformando o que sumiu em tombstone — é o que permite o
     merge mais-novo-vence e a exclusão viajar pra nuvem. Item que
     não mudou mantém o carimbo que já tinha. */
  function ownSave(col, list) {
    const prev = store.get(OWN_LS[col], []);
    const prevById = {};
    (Array.isArray(prev) ? prev : []).forEach((it) => { if (it && it.id != null) prevById[it.id] = it; });
    const now = Date.now();
    const seen = {};
    const strip = (o) => { const c = Object.assign({}, o); delete c.updatedAt; return JSON.stringify(c); };
    const stamped = (Array.isArray(list) ? list : []).map((it) => {
      if (!it || it.id == null) return it;
      seen[it.id] = true;
      const old = prevById[it.id];
      if (!old || strip(old) !== strip(it)) return Object.assign({}, it, { updatedAt: now });
      if (it.updatedAt == null && old.updatedAt != null) return Object.assign({}, it, { updatedAt: old.updatedAt });
      return it;
    });
    const tombs = store.get(LS.tombstones, []);
    const tombList = Array.isArray(tombs) ? tombs.slice() : [];
    let tombChanged = false;
    Object.keys(prevById).forEach((id) => {
      if (seen[id]) return;
      const i = tombList.findIndex((tb) => tb.col === col && String(tb.id) === String(id));
      const rec = { col, id: prevById[id].id, deletedAt: now };
      if (i >= 0) tombList[i] = rec; else tombList.push(rec);
      tombChanged = true;
    });
    store.set(OWN_LS[col], stamped);
    if (tombChanged) store.set(LS.tombstones, tombList);
    markOwnDirty();
    return stamped;
  }
  function markOwnDirty() {
    if (isDemo()) return;
    ownDirtyGen++;
    store.setRaw(LS.ownPending, '1');
    renderSyncPill(lastEff || {});
    if (hasConn('cen')) scheduleOwnPush(4000);
  }
  function scheduleOwnPush(ms) {
    clearTimeout(ownPushTimer);
    ownPushTimer = setTimeout(() => { ownPushNow(false); }, ms);
  }
  function scheduleOwnRetry() {
    clearTimeout(ownRetryTimer);
    ownRetryTimer = setTimeout(() => { ownSync(); }, 30000);
  }
  function flushOwnPush() {
    if (ownPending() && hasConn('cen') && !isDemo()) {
      clearTimeout(ownPushTimer);
      ownPushNow(true);
    }
  }
  function ownApiUrl(action) {
    const c = conn('cen');
    const sep = c.url.indexOf('?') >= 0 ? '&' : '?';
    return c.url + sep + 'key=' + encodeURIComponent(c.key) + '&action=' + action;
  }
  async function ownFetchRemote() {
    const r = await fetch(ownApiUrl('read'));
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    if (!j || j.ok === false) throw new Error((j && j.error) || 'resposta inválida');
    if (!j.exists || !j.data) return null;
    const env = j.data;
    if (!env || env.app !== 'salro-central' || !env.data || typeof env.data !== 'object') throw new Error('envelope inválido');
    return env.data;
  }
  /* Puxa e junta no aparelho. Devolve true quando o resultado
     difere do que estava na nuvem (há o que enviar pra convergir)
     ou quando a nuvem ainda está vazia (primeiro envio). */
  async function ownPull() {
    const remote = await ownFetchRemote();
    if (!remote) return true;
    const merged = SalroCalc.mergeOwnData(ownLocalData(), remote);
    ownApplyData(merged);
    return JSON.stringify(ownLocalData()) !== JSON.stringify(SalroCalc.mergeOwnData(remote, remote));
  }
  async function ownPushNow(keepalive) {
    if (isDemo() || !hasConn('cen') || ownSyncing) return false;
    ownSyncing = true;
    renderSyncPill(lastEff || {});
    const gen = ownDirtyGen;
    try {
      await ownPull(); /* releitura antes de enviar */
      const body = JSON.stringify({
        app: 'salro-central', version: '3.1.3',
        exportedAt: new Date().toISOString(), data: ownLocalData()
      });
      const r = await fetch(ownApiUrl('write'), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body, keepalive: !!keepalive
      });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      if (!j || j.ok === false) throw new Error((j && j.error) || 'resposta inválida');
      ownError = false;
      if (ownDirtyGen === gen) store.setRaw(LS.ownPending, '');
      else scheduleOwnPush(4000); /* mudou durante o envio: envia de novo */
      return true;
    } catch (e) {
      ownError = true;
      store.setRaw(LS.ownPending, '1');
      scheduleOwnRetry();
      return false;
    } finally {
      ownSyncing = false;
      renderSyncPill(lastEff || {});
    }
  }
  /* Ao abrir/voltar (via syncAll): se há envio pendente, envia
     (que já relê e junta antes); senão puxa e junta, e só envia
     se a junção trouxe algo que a nuvem ainda não tem. */
  async function ownSync() {
    if (isDemo() || !hasConn('cen')) { ownError = false; return; }
    if (ownPending()) { await ownPushNow(false); return; }
    if (ownSyncing) return;
    ownSyncing = true;
    renderSyncPill(lastEff || {});
    try {
      const precisaEnviar = await ownPull();
      ownError = false;
      ownSyncing = false;
      if (precisaEnviar) {
        store.setRaw(LS.ownPending, '1');
        await ownPushNow(false);
      }
    } catch (e) {
      ownError = true;
      scheduleOwnRetry();
    } finally {
      ownSyncing = false;
      renderSyncPill(lastEff || {});
    }
  }

  /* ================= Trava da Central (v3.1.0) =================
     Porta de abertura do app inteiro (D1), pedida a cada abertura
     (D4), com Face ID via WebAuthn quando o aparelho oferece (D2)
     e PIN de 4–6 dígitos como caminho garantido.
     LIMITE HONESTO (dito na tela e no manual): a trava barra um
     curioso com o celular destravado na mão; NÃO é criptografia —
     os dados seguem legíveis para quem tiver acesso técnico ao
     aparelho. O PIN nunca é guardado em texto: só o hash SHA-256
     com sal aleatório (crypto.subtle). A credencial WebAuthn serve
     como portão local (o navegador confirma o rosto/dedo); sem
     servidor, não há o que verificar além do "passou no aparelho".
     Recuperação (D3): "Esqueci o PIN" apaga SÓ a trava e os caches
     de leitura (central-cache-… e central-wise) — as conexões ficam
     (sem elas a Central não relê os apps) e os registros feitos na
     Central (lembretes, anuais, remessas, saques) também ficam,
     porque não são cópias: são dados dela. Aí o app se reconstrói
     relendo as pontes, como numa primeira abertura.
     CORREÇÃO v3.1.1 (2026-12-09): o defeito que prendeu o dono na
     tela inicial NÃO era do WebAuthn — a cerimônia completava e o
     succeed() rodava; era do CSS: .lock-screen{display:flex} vencia
     o [hidden] do navegador, então a tela nunca sumia (o mesmo valia
     pros botões .btn-ghost/.lock-link). Corrigido com a regra
     [hidden]{display:none !important} no styles.css. De quebra, a
     tentativa de Face ID ganhou: trava de cerimônia simultânea,
     aviso VISÍVEL quando a tentativa manual cancela/falha (antes o
     erro era engolido em silêncio) e uma janela de graça de 5s após
     destravar em que o visibilitychange não trava de novo (a folha
     do Face ID suspende/retoma a página no iOS e um evento tardio
     não pode desfazer um destravamento recém-feito). */
  const SalroLock = (() => {
    const b64encode = (bytes) => { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
    const b64decode = (str) => { const bin = atob(str); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
    const randomBytes = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
    async function hashPin(pin, saltB64) {
      const data = new TextEncoder().encode(saltB64 + ':' + pin);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return b64encode(new Uint8Array(digest));
    }
    const record = () => store.get(LS.lock, null);
    const saveRecord = (rec) => { if (rec) store.set(LS.lock, rec); else localStorage.removeItem(LS.lock); };
    const isConfigured = () => { const r = record(); return !!(r && r.salt && r.hash); };

    /* ---- tentativas: 3 livres; depois, espera crescente ---- */
    const FREE_FAILS = 3;
    const waitSecondsFor = (fails) => Math.min(60, Math.pow(2, Math.max(0, fails - FREE_FAILS)) * 5);
    async function verifyPin(pin) {
      const rec = record();
      if (!rec) return { ok: false, reason: 'no-lock' };
      const waitMs = rec.lockUntil ? Math.max(0, rec.lockUntil - Date.now()) : 0;
      if (waitMs > 0) return { ok: false, reason: 'wait', waitMs };
      let h;
      try { h = await hashPin(String(pin), rec.salt); } catch (e) { return { ok: false, reason: 'error' }; }
      if (h === rec.hash) {
        if (rec.fails || rec.lockUntil) { rec.fails = 0; delete rec.lockUntil; saveRecord(rec); }
        return { ok: true };
      }
      rec.fails = (rec.fails || 0) + 1;
      let out = { ok: false, reason: 'wrong', fails: rec.fails, waitMs: 0 };
      if (rec.fails >= FREE_FAILS) { out.waitMs = waitSecondsFor(rec.fails) * 1000; rec.lockUntil = Date.now() + out.waitMs; }
      saveRecord(rec);
      return out;
    }
    async function setupPin(pin) {
      const salt = b64encode(randomBytes(16));
      const hash = await hashPin(String(pin), salt);
      const prev = record();
      saveRecord({ v: 1, salt, hash, credId: prev && prev.credId ? prev.credId : null, fails: 0 });
      return true;
    }
    function setCredId(id) { const rec = record(); if (!rec) return false; rec.credId = id || null; saveRecord(rec); return true; }
    function disable() { saveRecord(null); }
    function wipeForRecovery() {
      localStorage.removeItem(LS.lock);
      [LS.cacheSal, LS.cacheIr, LS.cacheRec, LS.cacheVen, LS.cacheWise].forEach((k) => localStorage.removeItem(k));
    }

    /* ---- Face ID (WebAuthn): só existe se o aparelho oferecer ---- */
    async function waAvailable() {
      try {
        if (typeof PublicKeyCredential === 'undefined' || !navigator.credentials) return false;
        if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false;
        return !!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
      } catch (e) { return false; }
    }
    async function waEnroll() {
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge: randomBytes(32),
          rp: { name: 'Salro Central', id: location.hostname },
          user: { id: randomBytes(16), name: 'dono', displayName: 'Dono da Central' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
          timeout: 60000
        }
      });
      return cred ? b64encode(new Uint8Array(cred.rawId)) : null;
    }
    async function waVerify(credIdB64) {
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: randomBytes(32),
          rpId: location.hostname,
          allowCredentials: [{ type: 'public-key', id: b64decode(credIdB64) }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      return !!assertion;
    }

    /* ---- a tela da trava ---- */
    let mode = 'unlock'; /* unlock | invite | setup | verify */
    let entry = '';
    let setupFirst = null;
    let onSuccess = null;
    let sessionUnlocked = false;
    let bioTried = false;
    let bioInFlight = false; /* v3.1.1: uma cerimônia por vez */
    let lastUnlockAt = 0;    /* v3.1.1: carimbo do último destravamento */
    const els = () => ({
      screen: $('lockScreen'), msg: $('lockMsg'), dots: $('lockDots'), err: $('lockError'),
      pad: $('lockPad'), ok: $('lockOkBtn'), bio: $('lockBioBtn'), forgot: $('lockForgotBtn'),
      skip: $('lockSkipBtn'), recoverBox: $('lockRecoverBox')
    });
    function showScreen() { const e = els(); if (!e.screen) return; e.screen.hidden = false; document.body.classList.add('no-scroll'); }
    function hideScreen() { const e = els(); if (!e.screen) return; e.screen.hidden = true; document.body.classList.remove('no-scroll'); }
    function screenVisible() { const e = els(); return !!(e.screen && !e.screen.hidden); }
    function setError(text, shake) {
      const e = els();
      e.err.textContent = text || '';
      if (shake && e.screen) { e.screen.classList.remove('lock-shake'); void e.screen.offsetWidth; e.screen.classList.add('lock-shake'); }
    }
    function renderDots() {
      const e = els();
      e.dots.innerHTML = '';
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('span');
        d.className = 'lock-dot' + (i < entry.length ? ' full' : '');
        e.dots.appendChild(d);
      }
    }
    function syncOk() { const e = els(); e.ok.disabled = entry.length < 4; }
    function baseShow() {
      const e = els();
      showScreen();
      e.pad.style.display = ''; e.dots.style.display = '';
      e.recoverBox.hidden = true; e.bio.hidden = true;
      setError(''); renderDots(); syncOk();
    }
    function succeed() {
      const cb = onSuccess; onSuccess = null;
      sessionUnlocked = true;
      lastUnlockAt = Date.now();
      hideScreen();
      if (cb) cb();
    }
    /* v3.1.1: manual=true (toque no botão) → qualquer desfecho sem
       sucesso mostra aviso e devolve pro teclado do PIN; a tentativa
       automática da abertura falha em silêncio (o botão fica ali).
       Cerimônias simultâneas são ignoradas: uma segunda chamada ao
       credentials.get() abortaria a primeira no meio. */
    async function tryBio(manual) {
      const rec = record();
      if (!rec || !rec.credId || bioInFlight) return;
      bioInFlight = true;
      try {
        if (await waVerify(rec.credId)) { succeed(); return; }
        if (manual) setError('O Face ID não confirmou. Digite o PIN para entrar.', true);
      } catch (e) {
        if (manual) setError('O Face ID foi cancelado ou não concluiu. Digite o PIN para entrar.', false);
      } finally { bioInFlight = false; }
    }
    async function showUnlock(cb) {
      mode = 'unlock'; onSuccess = cb || null; entry = ''; setupFirst = null; bioTried = false;
      const e = els(); baseShow();
      e.msg.textContent = 'Digite o seu PIN para abrir.';
      e.ok.textContent = 'Entrar';
      e.forgot.hidden = false; e.skip.hidden = true;
      const rec = record();
      const canBio = !!(rec && rec.credId) && (await waAvailable());
      e.bio.hidden = !canBio;
      if (canBio && !bioTried) { bioTried = true; tryBio(false); }
    }
    function showInvite() {
      mode = 'invite'; entry = ''; setupFirst = null; onSuccess = null;
      const e = els(); showScreen();
      e.msg.textContent = 'A Central guarda os números da vida de vocês. Quer proteger a abertura com um PIN? É rápido: você cria o PIN agora e ele passa a ser pedido toda vez que a Central abrir.';
      e.pad.style.display = 'none'; e.dots.style.display = 'none';
      e.ok.textContent = 'Criar o PIN agora'; e.ok.disabled = false;
      e.forgot.hidden = true; e.bio.hidden = true; e.recoverBox.hidden = true;
      e.skip.hidden = false; e.skip.textContent = 'Agora não';
      setError('');
    }
    function startSetup() {
      mode = 'setup'; entry = ''; setupFirst = null; onSuccess = null;
      const e = els(); baseShow();
      e.msg.textContent = 'Crie um PIN de 4 a 6 números para a Central.';
      e.ok.textContent = 'Continuar';
      e.forgot.hidden = true;
      e.skip.hidden = false; e.skip.textContent = 'Cancelar';
    }
    function showVerify(cb) {
      mode = 'verify'; entry = ''; setupFirst = null; onSuccess = cb || null;
      const e = els(); baseShow();
      e.msg.textContent = 'Digite o PIN atual para continuar.';
      e.ok.textContent = 'Continuar';
      e.forgot.hidden = false; e.skip.hidden = false; e.skip.textContent = 'Cancelar';
    }
    async function attemptUnlock() {
      const pin = entry; entry = ''; renderDots(); syncOk();
      const res = await verifyPin(pin);
      if (res.ok) { succeed(); return; }
      if (res.reason === 'no-lock') { succeed(); return; } /* a trava sumiu (recuperação em outra aba): sem beco sem saída */
      if (res.reason === 'error') { setError('Não foi possível conferir o PIN neste aparelho. Tente de novo.', true); return; }
      if (res.reason === 'wait') { setError('Muitas tentativas. Espere ' + Math.ceil(res.waitMs / 1000) + 's e tente de novo.', false); return; }
      let m = 'PIN não confere. Tente de novo.';
      if (res.waitMs) m += ' Agora é preciso esperar ' + Math.ceil(res.waitMs / 1000) + 's.';
      setError(m, true);
    }
    async function attemptVerify() {
      const pin = entry; entry = ''; renderDots(); syncOk();
      const res = await verifyPin(pin);
      if (res.ok) { succeed(); return; }
      if (res.reason === 'no-lock') { succeed(); return; }
      if (res.reason === 'error') { setError('Não foi possível conferir o PIN neste aparelho. Tente de novo.', true); return; }
      if (res.reason === 'wait') { setError('Muitas tentativas. Espere ' + Math.ceil(res.waitMs / 1000) + 's e tente de novo.', false); return; }
      setError('PIN não confere. Tente de novo.', true);
    }
    async function onOk() {
      if (mode === 'invite') { startSetup(); return; }
      if (mode === 'unlock') { attemptUnlock(); return; }
      if (mode === 'verify') { attemptVerify(); return; }
      /* setup: duas passagens (criar → repetir) */
      if (setupFirst === null) {
        if (entry.length < 4) return;
        setupFirst = entry; entry = ''; renderDots(); syncOk();
        els().msg.textContent = 'Repita o mesmo PIN para confirmar.';
        els().ok.textContent = 'Confirmar o PIN';
        setError('');
        return;
      }
      if (entry !== setupFirst) {
        setupFirst = null; entry = ''; renderDots(); syncOk();
        els().msg.textContent = 'Os dois PINs não bateram. Vamos de novo: crie o PIN.';
        els().ok.textContent = 'Continuar';
        setError('Os dois PINs não bateram. Tente de novo.', true);
        return;
      }
      const pin = entry; entry = ''; setupFirst = null;
      try { await setupPin(pin); } catch (e) { setError('Não foi possível criar o PIN neste aparelho.', true); return; }
      /* Face ID: se o aparelho oferecer, o cadastro é agora —
         o próprio sistema pergunta o rosto/dedo. Se a pessoa
         cancelar, fica só o PIN, sem erro. */
      if (await waAvailable()) {
        try { const id = await waEnroll(); if (id) setCredId(id); } catch (e) { /* só PIN */ }
      }
      hideScreen();
      refreshSettingsUI();
    }
    function pressDigit(d) {
      if (entry.length >= 6) return;
      entry += d; setError(''); renderDots(); syncOk();
    }
    function wire() {
      const e = els();
      if (!e.screen || e.screen.dataset.wired) return;
      e.screen.dataset.wired = '1';
      e.screen.querySelectorAll('[data-digit]').forEach((b) => b.addEventListener('click', () => pressDigit(b.getAttribute('data-digit'))));
      $('lockDel').addEventListener('click', () => { entry = entry.slice(0, -1); setError(''); renderDots(); syncOk(); });
      e.ok.addEventListener('click', onOk);
      e.bio.addEventListener('click', () => { if (mode === 'unlock') tryBio(true); });
      e.forgot.addEventListener('click', () => { e.recoverBox.hidden = false; });
      $('lockRecoverCancel').addEventListener('click', () => { e.recoverBox.hidden = true; });
      $('lockRecoverBtn').addEventListener('click', () => { wipeForRecovery(); location.reload(); });
      e.skip.addEventListener('click', () => { hideScreen(); });
      const setup = $('lockSetupBtn'), change = $('lockChangeBtn'), off = $('lockOffBtn');
      if (setup) setup.addEventListener('click', () => { closeSheets(); startSetup(); });
      if (change) change.addEventListener('click', () => { closeSheets(); showVerify(() => startSetup()); });
      if (off) off.addEventListener('click', () => { closeSheets(); showVerify(() => { disable(); refreshSettingsUI(); }); });
      /* D4: saiu do app e voltou = abrir de novo → trava de novo.
         v3.1.1: duas guardas — cerimônia de Face ID em andamento e
         5s após um destravamento NÃO contam como "saiu do app" (a
         folha do Face ID suspende a página no iOS; um evento tardio
         de "escondeu" não pode desfazer o destravamento). */
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return;
        if (bioInFlight) return;
        if (Date.now() - lastUnlockAt < 5000) return;
        if (sessionUnlocked && isConfigured() && !screenVisible()) {
          sessionUnlocked = false;
          showUnlock(null);
        }
      });
    }
    function refreshSettingsUI() {
      const st = $('lockStatusText'), setup = $('lockSetupBtn'), change = $('lockChangeBtn'), off = $('lockOffBtn');
      if (!st || !setup || !change || !off) return;
      if (isConfigured()) {
        const rec = record();
        st.textContent = 'A trava está LIGADA: a Central pede o PIN toda vez que abre.' + (rec && rec.credId ? ' O Face ID está cadastrado neste aparelho.' : '');
        setup.hidden = true; change.hidden = false; off.hidden = false;
      } else {
        st.textContent = 'A trava está DESLIGADA. Crie um PIN para a Central pedir a senha toda vez que abrir.';
        setup.hidden = false; change.hidden = true; off.hidden = true;
      }
    }
    function gate(startApp) {
      wire();
      if (isConfigured()) { showUnlock(() => startApp()); return; }
      sessionUnlocked = true;
      startApp();
      if (!store.getRaw(LS.lockPrompted, '')) {
        store.setRaw(LS.lockPrompted, '1');
        showInvite();
      }
    }
    return { isConfigured, verifyPin, setupPin, disable, wipeForRecovery, record, waAvailable, waEnroll, setCredId, tryBio, gate, refreshSettingsUI, showUnlock, startSetup, showVerify };
  })();
  if (typeof window !== 'undefined') window.SalroLock = SalroLock;

  /* ---------- Árvore dos Mundos (v3.0.0) ----------
     A tela inicial é a árvore da Salro desenhada direto no HTML
     (SVG inline, sem geração por JS): ela aparece junto com o
     cabeçalho, antes de qualquer sincronização. O JS só cuida dos
     ESTADOS das esferas — alertas (setNodeAlert e os pulsos sem
     selo), o coração apertado da sobra negativa e o brilho da
     faísca. Esferas clean: nenhum valor é escrito na árvore; os
     números moram nas folhas. */

  /* ---------- Demonstração (dados fictícios) ---------- */
  function makeDemo(ref) {
    const ym = SalroCalc.ymOf(ref);
    const msjInner = {
      'msj-employees': JSON.stringify([
        { id: 'principal', name: 'Ana (demo)' }, { id: 'demo2', name: 'Bruno (demo)' }
      ])
    };
    msjInner['msj-v4-3-months-' + ym] = JSON.stringify({ gross: 286000, net: 212400 });
    msjInner['msj-func-demo2-months-' + ym] = JSON.stringify({ gross: 243000, net: 178900 });
    // meses anteriores (demo): alimentam a série de sobra do Painel da Vida
    [[278000, 205100, 236000, 172300], [291000, 216800, 240000, 175900], [283000, 209400, 238000, 174100], [295000, 219900, 246000, 180200]]
      .forEach((v, i) => {
        const m = SalroCalc.ymShift(ym, -(i + 1));
        msjInner['msj-v4-3-months-' + m] = JSON.stringify({ gross: v[0], net: v[1] });
        msjInner['msj-func-demo2-months-' + m] = JSON.stringify({ gross: v[2], net: v[3] });
      });
    for (let d = 1; d <= 9; d++) msjInner['msj-v4-2-days-' + ym + '-0' + d] = JSON.stringify({ in: '09:00', out: '17:45' });
    for (let d = 1; d <= 8; d++) msjInner['msj-func-demo2-days-' + ym + '-0' + d] = JSON.stringify({ in: '09:00', out: '17:45' });
    const hp = {};
    const base = [95, 130, 110, 160, 140, 175, 150, 190, 170, 205, 185, 220];
    for (let i = 11; i >= 0; i--) hp[SalroCalc.ymShift(ym, -i)] = base[11 - i];
    const irData = {
      assets: [
        { id: 'd1', ticker: 'DEMO3', type: 'acao' }, { id: 'd2', ticker: 'DEMF11', type: 'fii' },
        { id: 'd3', ticker: 'DEME11', type: 'etf' }, { id: 'd4', ticker: 'Tesouro Demo', type: 'tesouro' }
      ],
      operations: [
        { id: 'o1', assetId: 'd1', side: 'compra', date: SalroCalc.ymShift(ym, -14) + '-12', qty: 100, price: 100, fees: 0 },
        { id: 'o2', assetId: 'd2', side: 'compra', date: SalroCalc.ymShift(ym, -13) + '-08', qty: 200, price: 85, fees: 0 },
        { id: 'o3', assetId: 'd3', side: 'compra', date: SalroCalc.ymShift(ym, -3) + '-15', qty: 50, price: 130, fees: 0 },
        { id: 'o4', assetId: 'd4', side: 'compra', date: SalroCalc.ymShift(ym, -1) + '-20', qty: 1, price: 9000, fees: 0 }
      ],
      quotes: {}, histProventos: hp,
      placarLiberdade: { nivelAtual: 'trabalhador', emTransicaoPara: 'jogador',
        evidencia: 'Exemplo de demonstração: sobra todo mês e investe.', proximoPortao: 'Exemplo: primeira venda real a um estranho.',
        placarData: ym }
    };
    const isoDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const DAY = 86400000;
    const recItem = (id, type, date, store, amount, extra) => Object.assign({
      id, type, date, store, amount, category: 'Outros',
      dueDate: null, validUntil: null, paid: false, note: '', link: '', photo: null, createdAt: Date.now()
    }, extra || {});
    const recData = {
      app: 'recibos-jp', version: 1, exportedAt: new Date().toISOString(),
      items: [
        recItem('r1', 'recibo', isoDay(ref), 'Supermercado (demo)', 12480, { category: 'Supermercado' }),
        recItem('r2', 'recibo', isoDay(ref), 'Konbini (demo)', 1360, { category: 'Konbini' }),
        recItem('r3', 'conta', isoDay(new Date(ref.getTime() - 5 * DAY)), 'Conta de luz (demo)', 6540,
          { dueDate: isoDay(new Date(ref.getTime() + 4 * DAY)) }),
        recItem('r4', 'conta', isoDay(new Date(ref.getTime() - 9 * DAY)), 'Conta de água (demo)', 3280,
          { dueDate: isoDay(new Date(ref.getTime() - 2 * DAY)) }),
        recItem('r5', 'conta', isoDay(new Date(ref.getTime() - 6 * DAY)), 'Internet (demo)', 4180,
          { dueDate: isoDay(new Date(ref.getTime() + 9 * DAY)), paid: true }),
        // meses anteriores (demo): alimentam a série de sobra do Painel da Vida
        recItem('r6', 'recibo', SalroCalc.ymShift(ym, -1) + '-10', 'Supermercado (demo)', 86400, { category: 'Supermercado' }),
        recItem('r7', 'conta', SalroCalc.ymShift(ym, -1) + '-02', 'Aluguel (demo)', 90000,
          { dueDate: SalroCalc.ymShift(ym, -1) + '-27', paid: true }),
        recItem('r8', 'recibo', SalroCalc.ymShift(ym, -2) + '-11', 'Supermercado (demo)', 91200, { category: 'Supermercado' }),
        recItem('r9', 'conta', SalroCalc.ymShift(ym, -2) + '-03', 'Aluguel (demo)', 90000,
          { dueDate: SalroCalc.ymShift(ym, -2) + '-27', paid: true }),
        recItem('r10', 'recibo', SalroCalc.ymShift(ym, -3) + '-09', 'Supermercado (demo)', 79800, { category: 'Supermercado' }),
        recItem('r11', 'conta', SalroCalc.ymShift(ym, -3) + '-04', 'Aluguel (demo)', 90000,
          { dueDate: SalroCalc.ymShift(ym, -3) + '-27', paid: true }),
        recItem('r12', 'recibo', SalroCalc.ymShift(ym, -4) + '-12', 'Supermercado (demo)', 88300, { category: 'Supermercado' }),
        recItem('r13', 'conta', SalroCalc.ymShift(ym, -4) + '-05', 'Aluguel (demo)', 90000,
          { dueDate: SalroCalc.ymShift(ym, -4) + '-27', paid: true })
      ]
    };
    const venData = {
      app: 'salro-vendas', version: 1, exportedAt: new Date().toISOString(),
      vendas: [1, 2, 3].map((i) => ({
        id: 'dv' + i, date: isoDay(ref), product: 'Miniguia — Chegada ao Japão sem perrengue (demo)',
        channel: 'kiwify', gross: 47, txid: null, origin: 'manual', campaignId: null
      })),
      despesas: [], saques: [], campanhas: [],
      config: { taxPct: 20 },
      /* resumo como o app Vendas calcula: valores em CENTAVOS.
         3 × R$ 47 na Kiwify: taxa 672/venda → líquido 4028,
         reserva 20% = 806, lucro 3222 por venda. */
      resumo: {
        periodo: (() => { const per = SalroCalc.periodOfYm(ym, null);
          return { inicio: per.start, fim: per.end, rotulo: per.label, ciclo: false, diaInicio: 1, diaFechamento: per.diaFechamento }; })(),
        mes: { qtd: 3, bruto: 14100, liquido: 12084, reserva: 2418, lucro: 9666 },
        totais: { qtd: 3, bruto: 14100, lucro: 9666 }
      }
    };
    return {
      sal: { ok: true, exists: true, updatedAt: new Date().toISOString(), data: { app: 'demo', data: msjInner } },
      ir: { ok: true, exists: true, updatedAt: new Date().toISOString(), data: irData },
      rec: { ok: true, exists: true, updatedAt: new Date().toISOString(), data: recData },
      ven: { ok: true, exists: true, updatedAt: new Date().toISOString(), data: venData }
    };
  }

  /* ---------- Render: Salário ---------- */
  function fmtSync(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return 'sync ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' · ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  function renderSalario(state) {
    const val = $('hubSalarioValue'), sub = $('hubSalarioSub'), sync = $('hubSalarioSync'),
      node = $('hubNodeSalarioValue'), kpi = $('kpiSalario'), kpiSub = $('kpiSalarioSub');
    /* v3.0.0: a esfera do Salário é clean (só nome + alerta) —
       as escritas no antigo nó são puladas (node é null); o
       líquido continua na folha, no cartão e no KPI. */
    if (node) node.classList.remove('mneg', 'mpos');
    if (!state || state.status === 'none') {
      val.textContent = '—'; setHubText(node, 'sem ponte');
      sub.textContent = 'Configure a ponte em ☰ Mais → ⚙️ Conexões para ver o resumo do mês.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'ponte não configurada';
      return;
    }
    if (state.status === 'error') {
      val.textContent = '—'; setHubText(node, 'erro');
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ☰ Mais → ⚙️ Conexões.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'erro de leitura';
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    if (!resp.exists || !resp.data || !resp.data.data) {
      val.textContent = '—'; setHubText(node, 'sem backup');
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Salário e envie um backup.';
      kpi.textContent = '—'; kpiSub.textContent = 'sem backup na nuvem';
      return;
    }
    const m = SalroCalc.msjMonthYm(resp.data.data, periodoAtual().key);
    const parts = m.employees.map((e) => e.hasSnap
      ? e.name + ' ' + SalroCalc.fmtJPY(e.net)
      : e.name + ': ' + e.days + ' dia(s) lançado(s), sem cálculo no app');
    if (m.anySnap) {
      val.textContent = SalroCalc.fmtJPY(m.totalNet) + ' líq.';
      setHubText(node, SalroCalc.fmtJPY(m.totalNet));
      kpi.textContent = SalroCalc.fmtJPY(m.totalNet);
      kpiSub.textContent = (m.complete ? 'líquido do casal' : 'líquido parcial — falta cálculo de alguém') +
        ' · ' + periodoTexto() + ' · cálculo fechado no app Salário (recorte dele)' +
        ' · bruto ' + SalroCalc.fmtJPY(m.totalGross);
    } else {
      val.textContent = m.totalDays + ' dias lançados';
      setHubText(node, m.totalDays + ' dias');
      kpi.textContent = '—';
      kpiSub.textContent = 'abra o app Salário e toque em Calcular para ver os valores';
    }
    sub.textContent = parts.join(' · ') || 'sem funcionários no backup';
  }

  /* ---------- Render: IR ---------- */
  function renderIr(state) {
    const val = $('hubIrValue'), sub = $('hubIrSub'), sync = $('hubIrSync'),
      node = $('hubNodeIrValue'), kpi = $('kpiProventos'), kpiSub = $('kpiProventosSub');
    const chartP = $('chartProventos'), chartA = $('chartAlocacao');
    if (!state || state.status === 'none') {
      val.textContent = '—'; setHubText(node, 'sem ponte');
      setMoney(val, null); setMoney(node, null);
      sub.textContent = 'Configure a ponte em ☰ Mais → ⚙️ Conexões para ver a carteira.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'ponte não configurada';
      chartP.innerHTML = '<p class="chart-empty">Configure a ponte do IR em ☰ Mais → ⚙️ Conexões.</p>';
      chartA.innerHTML = '<p class="chart-empty">Configure a ponte do IR em ☰ Mais → ⚙️ Conexões.</p>';
      return;
    }
    if (state.status === 'error') {
      val.textContent = '—'; setHubText(node, 'erro');
      setMoney(val, null); setMoney(node, null);
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ☰ Mais → ⚙️ Conexões.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'erro de leitura';
      chartP.innerHTML = '<p class="chart-empty">Erro ao ler a nuvem do IR.</p>';
      chartA.innerHTML = '<p class="chart-empty">Erro ao ler a nuvem do IR.</p>';
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    if (!resp.exists || !resp.data) {
      val.textContent = '—'; setHubText(node, 'sem backup');
      setMoney(val, null); setMoney(node, null);
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Meu IR e envie um backup.';
      kpi.textContent = '—'; kpiSub.textContent = 'sem backup na nuvem';
      chartP.innerHTML = '<p class="chart-empty">Sem backup na nuvem ainda.</p>';
      chartA.innerHTML = '<p class="chart-empty">Sem backup na nuvem ainda.</p>';
      return;
    }
    const s = SalroCalc.irSummary(resp.data);
    val.textContent = SalroCalc.fmtBRL(s.totalCost);
    setHubText(node, SalroCalc.fmtBRL0(s.totalCost));
    /* carteira a custo = total da posição → verde se positivo;
       proventos (kpi) são entrada → cor padrão */
    setMoney(val, s.totalCost, 'total');
    setMoney(node, s.totalCost, 'total');
    sub.textContent = 'carteira a custo · ' + s.nAssets + ' ativos' +
      (s.market != null ? ' · a mercado ≈ ' + SalroCalc.fmtBRL(s.market) : '');
    kpi.textContent = SalroCalc.fmtBRL(s.total12);
    kpiSub.textContent = 'média de ' + SalroCalc.fmtBRL(s.total12 / 12) + '/mês · desde 2021: ' + SalroCalc.fmtBRL(s.allTime) +
      ' · meses como o Meu IR registrou (recorte dele)';

    // barras de proventos
    if (s.series.length) {
      const max = Math.max.apply(null, s.series.map((x) => x.value).concat([1]));
      chartP.innerHTML = '<div class="prov-chart">' + s.series.map((x) => {
        const h = Math.max(2, Math.round((x.value / max) * 100));
        const lab = x.value >= 1000 ? (x.value / 1000).toFixed(1).replace('.', ',') + ' mil' : String(Math.round(x.value));
        return '<div class="prov-col"><div class="prov-bar" style="height:' + h + '%"><span class="prov-val">' + lab + '</span></div><div class="prov-lab">' + x.label + '</div></div>';
      }).join('') + '</div>';
    } else chartP.innerHTML = '<p class="chart-empty">Sem histórico de proventos no backup.</p>';

    // alocação por classe
    if (s.byClass.length) {
      chartA.innerHTML = s.byClass.map((c) =>
        '<div class="alloc-row"><div class="alloc-head"><span class="alloc-name">' + c.label + '</span>' +
        '<span class="alloc-val' + mCls(c.value, 'total') + '">' + SalroCalc.fmtBRL(c.value) + ' · ' + c.pct.toFixed(1).replace('.', ',') + '%</span></div>' +
        '<div class="alloc-track"><div class="alloc-fill" style="width:' + c.pct.toFixed(1) + '%"></div></div></div>'
      ).join('');
    } else chartA.innerHTML = '<p class="chart-empty">Sem posições no backup.</p>';
  }

  /* ---------- Render: Recibos ---------- */
  const escHtml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /* Cores do dinheiro: mCls monta o sufixo de classe para as
     strings de HTML; setMoney aplica (e limpa) a classe num
     elemento já no DOM — inclusive nos <text> dos nós do mapa. */
  const mCls = (v, kind) => { const c = SalroCalc.moneyClass(v, kind); return c ? ' ' + c : ''; };
  const setMoney = (el, v, kind) => {
    if (!el) return;
    el.classList.remove('mneg', 'mpos');
    const c = SalroCalc.moneyClass(v, kind);
    if (c) el.classList.add(c);
  };
  /* v3.0.0: as esferas da árvore são CLEAN — os elementos de valor
     dos antigos nós do mapa não existem mais no DOM. As escritas
     nos nós passam por aqui (e pelo setMoney, que já ignora null):
     sem elemento, a escrita é simplesmente pulada, e os valores
     seguem vivos só dentro das folhas. */
  const setHubText = (el, txt) => { if (el) el.textContent = txt; };
  function fmtDateShort(iso) {
    if (!iso) return '—';
    const p = String(iso).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso);
  }
  function daysUntil(iso) {
    if (!iso) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return null;
    return Math.round((d - t) / 86400000);
  }
  function setNodeAlert(target, on, badgeId, badgeTextId, count) {
    const g = document.querySelector('.hub-node[data-target="' + target + '"]');
    if (g) g.classList.toggle('node-alert', !!on);
    const b = badgeId ? $(badgeId) : null;
    if (b) {
      b.classList.toggle('show', !!count);
      if (count) $(badgeTextId).textContent = String(count);
    }
  }
  function renderRecibos(state) {
    const val = $('hubRecibosValue'), sub = $('hubRecibosSub'), sync = $('hubRecibosSync'),
      node = $('hubNodeRecibosValue'), list = $('hubRecibosBills'), bd = $('hubRecibosBreakdown'),
      kGasto = $('kpiRecibosGasto'), kGastoSub = $('kpiRecibosGastoSub'),
      kContas = $('kpiRecibosContas'), kContasSub = $('kpiRecibosContasSub');
    const gastoCard = kGasto.closest('.kpi-card'), contasCard = kContas.closest('.kpi-card');
    const reset = () => {
      list.innerHTML = ''; bd.innerHTML = '';
      gastoCard.classList.add('muted'); contasCard.classList.add('muted');
      kContas.classList.remove('danger');
      setMoney(val, null); setMoney(node, null); setMoney(kGasto, null);
      setNodeAlert('sheet-recibos', false, 'hubBadgeRecibos', 'hubBadgeRecibosText', 0);
    };
    if (!state || state.status === 'none') {
      reset();
      val.textContent = '—'; setHubText(node, 'sem ponte');
      sub.textContent = 'Configure a ponte do Recibos em ☰ Mais → ⚙️ Conexões para ver o gasto do mês e as contas a pagar.';
      sync.textContent = ''; kGasto.textContent = '—'; kGastoSub.textContent = 'ponte não configurada';
      kContas.textContent = '—'; kContasSub.textContent = 'ponte não configurada';
      return;
    }
    if (state.status === 'error') {
      reset();
      val.textContent = '—'; setHubText(node, 'erro');
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ☰ Mais → ⚙️ Conexões.';
      sync.textContent = ''; kGasto.textContent = '—'; kGastoSub.textContent = 'erro de leitura';
      kContas.textContent = '—'; kContasSub.textContent = 'erro de leitura';
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    if (!resp.exists || !resp.data || !Array.isArray(resp.data.items)) {
      reset();
      val.textContent = '—'; setHubText(node, 'sem backup');
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Recibos JP e envie um backup.';
      kGasto.textContent = '—'; kGastoSub.textContent = 'sem backup na nuvem';
      kContas.textContent = '—'; kContasSub.textContent = 'sem backup na nuvem';
      return;
    }
    const s = SalroCalc.recibosSummary(resp.data, new Date(), cycleCloseDay());
    /* Total do mês do Recibos = gastos + despesas: a MESMA soma que o
       Painel da Vida já computa (recibosOut) — recibos do mês (pela
       data do recibo) + contas do mês (pelo vencimento, pagas ou
       não). Decisão do Reges (v2.6.5): onde aparece total do Recibos,
       entram recibos E contas. A pill do nó mostra esse total; o
       valor grande da folha continua sendo o gasto (recibos), com o
       desdobramento logo abaixo. Mês sem nenhum item: total 0, como
       antes (¥ 0), e o desdobramento fica vazio. */
    const out = SalroCalc.recibosOut(resp.data, s.ym, cycleCloseDay());
    const soonDays = s.nextDue && s.nextDue.due ? daysUntil(s.nextDue.due) : null;
    setNodeAlert('sheet-recibos', s.overdueCount > 0 || (soonDays !== null && soonDays <= 3),
      'hubBadgeRecibos', 'hubBadgeRecibosText', s.overdueCount);
    gastoCard.classList.remove('muted'); contasCard.classList.remove('muted');
    val.textContent = SalroCalc.fmtJPY(s.monthTotal);
    setHubText(node, SalroCalc.fmtJPY(out.total));
    /* tudo aqui é dinheiro que SAIU (gasto/despesa) → vermelho,
       inclusive o "= Total do mês": é total de gasto, não saldo */
    setMoney(val, s.monthTotal, 'out');
    setMoney(node, out.total, 'out');
    bd.innerHTML = (out.nRec + out.nCon === 0) ? '' :
      (out.nRec > 0
        ? '<div class="bill-row"><span class="bill-name">Gastos</span><span class="bill-meta' + mCls(out.recibos, 'out') + '">' + SalroCalc.fmtJPY(out.recibos) + '</span></div>' : '') +
      (out.nCon > 0
        ? '<div class="bill-row"><span class="bill-name">Despesas</span><span class="bill-meta' + mCls(out.contas, 'out') + '">' + SalroCalc.fmtJPY(out.contas) + '</span></div>' : '') +
      '<div class="bill-row total"><span class="bill-name">= Total · ' + s.periodo.label + '</span><span class="bill-meta' + mCls(out.total, 'out') + '">' + SalroCalc.fmtJPY(out.total) + '</span></div>';
    sub.textContent = 'gasto · ' + periodoTexto() + ' · ' + s.monthCount + (s.monthCount === 1 ? ' recibo' : ' recibos') +
      ' · ' + s.billsCount + (s.billsCount === 1 ? ' conta a pagar' : ' contas a pagar');
    kGasto.textContent = SalroCalc.fmtJPY(s.monthTotal);
    setMoney(kGasto, s.monthTotal, 'out');
    kGastoSub.textContent = s.monthCount + (s.monthCount === 1 ? ' recibo' : ' recibos') + ' · ' + periodoTexto();
    kContas.textContent = s.billsCount === 0 ? 'nenhuma 🎉' : String(s.billsCount);
    kContas.classList.toggle('danger', s.overdueCount > 0);
    kContasSub.innerHTML = s.billsCount === 0
      ? 'nenhuma conta a pagar'
      : (s.overdueCount > 0
          ? '<span class="err">' + s.overdueCount + (s.overdueCount === 1 ? ' atrasada' : ' atrasadas') + '</span> · '
          : '') +
        'próxima: ' + fmtDateShort(s.nextDue.due) + ' · ' + SalroCalc.fmtJPY(s.nextDue.amount) +
        ' · total ' + SalroCalc.fmtJPY(s.billsTotal);
    list.innerHTML = s.bills.length
      ? '<div class="app-list-title">Contas a vencer</div>' + s.bills.slice(0, 5).map((b) =>
          '<div class="bill-row' + (b.overdue ? ' overdue' : '') + '">' +
          '<span class="bill-name">' + escHtml(b.store || 'Conta') + '</span>' +
          '<span class="bill-meta' + mCls(b.amount, 'out') + '">' + SalroCalc.fmtJPY(b.amount) + ' · ' +
          (b.due ? (b.overdue ? 'venceu ' : 'vence ') + fmtDateShort(b.due) : 'sem vencimento') +
          '</span></div>').join('')
      : '';
  }

  /* ---------- Render: Vendas ---------- */
  function renderVendas(state) {
    const val = $('hubVendasValue'), sub = $('hubVendasSub'), sync = $('hubVendasSync'),
      node = $('hubNodeVendasValue'),
      kMes = $('kpiVendasMes'), kMesSub = $('kpiVendasMesSub'),
      kLuc = $('kpiVendasLucro'), kLucSub = $('kpiVendasLucroSub'),
      kTot = $('kpiVendasTotal'), kTotSub = $('kpiVendasTotalSub');
    const cards = [kMes, kLuc, kTot].map((el) => el.closest('.kpi-card'));
    const setMuted = (on) => cards.forEach((c) => c.classList.toggle('muted', on));
    const blank = (subText) => {
      kMes.textContent = '—'; kMesSub.textContent = subText;
      kLuc.textContent = '—'; kLucSub.textContent = subText;
      kTot.textContent = '—'; kTotSub.textContent = subText;
      setMoney(node, null); setMoney(kLuc, null); setMoney(kTot, null);
    };
    if (!state || state.status === 'none') {
      setMuted(true);
      val.textContent = '—'; setHubText(node, 'sem ponte');
      sub.textContent = 'Configure a ponte do Vendas em ☰ Mais → ⚙️ Conexões para ver as vendas do mês.';
      sync.textContent = ''; blank('ponte não configurada');
      return;
    }
    if (state.status === 'error') {
      setMuted(true);
      val.textContent = '—'; setHubText(node, 'erro');
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ☰ Mais → ⚙️ Conexões.';
      sync.textContent = ''; blank('erro de leitura');
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    const s = (resp.exists && resp.data) ? SalroCalc.vendasSummary(resp.data) : null;
    if (!s) {
      setMuted(true);
      val.textContent = '—'; setHubText(node, 'sem backup');
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Salro Vendas e envie um backup.';
      blank('sem backup na nuvem');
      return;
    }
    setMuted(false);
    if (s.hasResumo) {
      val.textContent = SalroCalc.fmtBRL(s.mes.bruto);
      setHubText(node, SalroCalc.fmtBRL0(s.mes.lucro));
      /* lucro é total → verde/vermelho; bruto é entrada → padrão */
      setMoney(node, s.mes.lucro, 'total');
      setMoney(kLuc, s.mes.lucro, 'total');
      setMoney(kTot, s.totais.lucro, 'total');
      setMoney(kMes, s.mes.bruto, 'in');
      sub.textContent = 'vendas · ' + vendasPeriodoTexto(s) + ' · ' + s.mes.qtd + (s.mes.qtd === 1 ? ' venda' : ' vendas') +
        ' · lucro ' + SalroCalc.fmtBRL(s.mes.lucro);
      kMes.textContent = SalroCalc.fmtBRL(s.mes.bruto);
      kMesSub.textContent = s.mes.qtd + (s.mes.qtd === 1 ? ' venda' : ' vendas') + ' · ' + vendasPeriodoTexto(s) +
        ' · líquido da plataforma ' + SalroCalc.fmtBRL(s.mes.liquido);
      kLuc.textContent = SalroCalc.fmtBRL(s.mes.lucro);
      kLucSub.textContent = vendasPeriodoTexto(s) + ' · reserva de imposto ' + SalroCalc.fmtBRL(s.mes.reserva) +
        ' · líquido ' + SalroCalc.fmtBRL(s.mes.liquido);
      kTot.textContent = SalroCalc.fmtBRL(s.totais.lucro);
      kTotSub.textContent = s.totais.qtd + (s.totais.qtd === 1 ? ' venda' : ' vendas') +
        ' · bruto ' + SalroCalc.fmtBRL(s.totais.bruto) + ' · lucro ' + SalroCalc.fmtBRL(s.totais.lucro);
    } else {
      val.textContent = SalroCalc.fmtBRL(s.brutoTotal);
      setHubText(node, SalroCalc.fmtBRL0(s.brutoTotal));
      /* sem resumo: nó e total mostram o BRUTO (entrada → padrão) */
      setMoney(node, s.brutoTotal, 'in');
      setMoney(kTot, s.brutoTotal, 'in');
      setMoney(kLuc, null);
      sub.textContent = s.qtdTotal + (s.qtdTotal === 1 ? ' venda' : ' vendas') + ' no backup · bruto ' +
        SalroCalc.fmtBRL(s.brutoTotal) + ' (resumo detalhado vem do app Vendas)';
      kMes.textContent = '—'; kMesSub.textContent = 'resumo detalhado vem do app Vendas';
      kLuc.textContent = '—'; kLucSub.textContent = 'resumo detalhado vem do app Vendas';
      kTot.textContent = SalroCalc.fmtBRL(s.brutoTotal);
      kTotSub.textContent = s.qtdTotal + (s.qtdTotal === 1 ? ' venda' : ' vendas') + ' · bruto total (sem resumo do app)';
    }
  }

  /* ---------- Sincronização ---------- */
  async function fetchBridge(c) {
    const sep = c.url.indexOf('?') >= 0 ? '&' : '?';
    const r = await fetch(c.url + sep + 'key=' + encodeURIComponent(c.key) + '&action=read');
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    if (!j || j.ok === false) throw new Error((j && j.error) || 'resposta inválida');
    return j;
  }
  function cachedState(cacheKey) {
    const c = store.get(cacheKey, null);
    return c ? { status: 'ok', resp: c } : { status: 'none' };
  }
  /* Cópia enxuta do envelope SÓ para o cache local (correção
     v2.6.10, o "mesmo erro do Recibos"): o backup do Recibos carrega
     a FOTO de cada recibo em base64 (~450 KB por item; o envelope
     inteiro passa de 3,8 MB) e o localStorage do aparelho não
     segura isso — a gravação estourava a cota e falhava EM SILÊNCIO
     (o store.set engole o erro), então o cache nunca era salvo.
     Resultado: ao sair e entrar, os valores finais (totais do
     Recibos, "Saiu"/"Sobra" do Painel) não ficavam — a Central
     pintava sem eles e "puxava de novo" até a leitura da nuvem
     terminar, toda abertura. A Central nunca usa foto nem texto
     longo (recItems só lê type/date/store/amount/dueDate/paid; a
     maior string legítima dos outros backups tem ~300 caracteres),
     então o cache guarda o envelope sem as strings longas — os
     números são exatamente os mesmos. Na sessão atual, a
     renderização usa a resposta cheia; o enxuto é só o que fica
     gravado para a próxima abertura pintar igual, na hora. */
  function slimForCache(v) {
    if (typeof v === 'string') return v.length > 2048 ? '' : v;
    if (Array.isArray(v)) return v.map(slimForCache);
    if (v && typeof v === 'object') {
      const o = {};
      Object.keys(v).forEach((k) => { o[k] = slimForCache(v[k]); });
      return o;
    }
    return v;
  }
  async function syncApp(app, status) {
    const cacheKey = CACHE_KEYS[app];
    if (!hasConn(app)) { status[app] = cachedState(cacheKey); if (status[app].status === 'none') status[app] = { status: 'none' }; return; }
    try {
      const resp = await fetchBridge(conn(app));
      store.set(cacheKey, slimForCache(resp));
      status[app] = { status: 'ok', resp };
    } catch (e) {
      const c = store.get(cacheKey, null);
      status[app] = c ? { status: 'ok', resp: c, stale: true } : { status: 'error' };
      status[app].error = true;
    }
  }
  /* Selo de sincronização (v3.1.2, ponte própria na v3.1.3 —
     honesto): a hora é a da última sincronização COMPLETA das
     pontes configuradas, não a do backup mais novo. Agora:
     sincronizando… durante a leitura/envio; ⚠️ sincronização
     pendente quando alguma ponte configurada falhou OU há envio
     da ponte própria esperando (mostrando a última hora boa, se
     houver); sincronizado · hora quando todas responderam e nada
     ficou pendente. Sem nenhuma ponte configurada, o selo some
     (o caminho é ⚙️ Conexões). */
  let syncInFlight = false;
  function renderSyncPill(st) {
    const pill = $('syncPill');
    if (!pill) return;
    if (isDemo()) { pill.textContent = '✦ demonstração'; pill.className = 'sync-pill'; pill.hidden = false; return; }
    const configured = ['sal', 'ir', 'rec', 'ven', 'wise', 'cen'].filter((k) => hasConn(k));
    if (!configured.length) { pill.hidden = true; return; }
    if (syncInFlight || ownSyncing) {
      pill.textContent = '☁️ sincronizando…';
      pill.className = 'sync-pill busy';
      pill.hidden = false;
      return;
    }
    const eff = st || lastEff || {};
    const failed = ['sal', 'ir', 'rec', 'ven'].some((k) => hasConn(k) && eff[k] && eff[k].error)
      || (hasConn('wise') && !!window.__centralWiseError)
      || (hasConn('cen') && (ownError || ownPending()));
    const lastOk = store.getRaw(LS.lastSyncOk, '');
    const lastOkTime = lastOk ? new Date(lastOk).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    if (failed) {
      pill.textContent = lastOkTime
        ? '⚠️ sincronização pendente · última ' + lastOkTime
        : '⚠️ sincronização pendente';
      pill.className = 'sync-pill warn';
    } else {
      pill.textContent = lastOkTime ? '☁️ sincronizado · ' + lastOkTime : '☁️ sincronizado';
      pill.className = 'sync-pill';
    }
    pill.hidden = false;
  }
  /* ---------- Ponte Wise (Remessas): SÓ LEITURA ----------
     Diferente das outras pontes: a ação é "remessas" (não "read")
     e a resposta já é a lista de transferências, sem envelope de
     backup. O retorno fica em cache neste aparelho (central-wise,
     com o horário da sincronização) e o painel de Remessas junta
     com o diário manual. Erro de leitura mantém o cache anterior. */
  async function syncWise() {
    if (!hasConn('wise')) { window.__centralWiseError = false; return; }
    try {
      const c = conn('wise');
      const sep = c.url.indexOf('?') >= 0 ? '&' : '?';
      const r = await fetch(c.url + sep + 'key=' + encodeURIComponent(c.key) + '&action=remessas');
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      if (!j || j.ok === false || !Array.isArray(j.transfers)) throw new Error((j && j.error) || 'resposta inválida');
      /* Ponte v2: tenta o extrato completo (ação "atividades").
         Ponte antiga responde "acao_desconhecida" e token sem
         escopo responde "wise_atividades_...": nos dois casos a
         camada do extrato fica DESLIGADA (activities: null) e o
         resto segue igual. Falha passageira mantém o último
         extrato bom que já estava em cache. */
      const prev = store.get(LS.cacheWise, null);
      let acts = prev && Array.isArray(prev.activities) ? prev.activities : null;
      let actsErr = prev && prev.actsError ? prev.actsError : null;
      try {
        const r2 = await fetch(c.url + sep + 'key=' + encodeURIComponent(c.key) + '&action=atividades');
        if (!r2.ok) throw new Error('http ' + r2.status);
        const j2 = await r2.json();
        if (j2 && j2.ok && Array.isArray(j2.activities)) { acts = j2.activities; actsErr = null; }
        else actsErr = (j2 && j2.error) || 'resposta inválida';
      } catch (e2) { /* rede: mantém o cache anterior */ }
      store.set(LS.cacheWise, {
        syncedAt: new Date().toISOString(), updatedAt: j.updatedAt || null, transfers: j.transfers,
        activities: acts, actsError: actsErr
      });
      window.__centralWiseError = false;
    } catch (e) {
      window.__centralWiseError = true;
    }
    renderRemessas();
    renderHoje();
    renderVida();
    renderBanco();
    renderSyncPill(lastEff || {});
  }
  let lastEff = null;
  /* v3.0.0: a pedra-raiz das Conexões pulsa (sem selo) quando
     alguma ponte está em erro de leitura — o detalhe (qual ponte)
     fica na folha de Conexões. Sem ponte configurada não é erro. */
  function renderConexoesAlert() {
    const g = document.querySelector('.tree-root-conexoes');
    if (!g) return;
    const eff = lastEff || {};
    const erroApps = ['sal', 'ir', 'rec', 'ven'].some((k) => eff[k] && eff[k].status === 'error');
    g.classList.toggle('node-alert', erroApps || !!window.__centralWiseError || (hasConn('cen') && ownError));
  }
  function renderAll(status) {
    let eff = status;
    if (isDemo()) {
      const demo = makeDemo(new Date());
      eff = {
        sal: { status: 'ok', resp: demo.sal },
        ir: { status: 'ok', resp: demo.ir },
        rec: { status: 'ok', resp: demo.rec },
        ven: { status: 'ok', resp: demo.ven }
      };
    }
    renderSalario(eff.sal);
    renderIr(eff.ir);
    renderRecibos(eff.rec);
    renderVendas(eff.ven);
    lastEff = eff;
    renderConexoesAlert();
    renderHoje();
    renderVida();
    renderBanco();
    renderSyncPill(eff);
    $('demoBanner').hidden = !isDemo();
    $('demoToggle').textContent = isDemo() ? 'Sair do modo demonstração' : 'Ver modo demonstração';
  }
  let lastSyncAt = 0;
  let syncingNow = false;
  async function syncAll(manual) {
    if (syncingNow) return;
    syncingNow = true;
    syncInFlight = true;
    lastSyncAt = Date.now();
    renderSyncPill(lastEff || {});
    try { await syncAllInner(manual); } catch (e) { /* um erro não trava os próximos syncs */ }
    syncInFlight = false;
    syncingNow = false;
    renderSyncPill(lastEff || {});
  }
  async function syncAllInner(manual) {
    const statusEl = $('connStatus');
    if (manual) statusEl.textContent = 'Sincronizando…';
    const status = {};
    await Promise.all([syncApp('sal', status), syncApp('ir', status), syncApp('rec', status), syncApp('ven', status), ownSync()]);
    renderAll(status);
    await syncWise();
    renderConexoesAlert();
    if (manual) {
      const parts = [];
      parts.push(hasConn('sal') ? (status.sal.status === 'ok' ? '<span class="ok">Salário ✓</span>' : '<span class="err">Salário: não foi possível ler — confira link e chave</span>') : 'Salário: ponte não configurada');
      parts.push(hasConn('ir') ? (status.ir.status === 'ok' ? '<span class="ok">IR ✓</span>' : '<span class="err">IR: não foi possível ler — confira link e chave</span>') : 'IR: ponte não configurada');
      parts.push(hasConn('rec') ? (status.rec.status === 'ok' ? '<span class="ok">Recibos ✓</span>' : '<span class="err">Recibos: não foi possível ler — confira link e chave</span>') : 'Recibos: ponte não configurada');
      parts.push(hasConn('ven') ? (status.ven.status === 'ok' ? '<span class="ok">Vendas ✓</span>' : '<span class="err">Vendas: não foi possível ler — confira link e chave</span>') : 'Vendas: ponte não configurada');
      parts.push(hasConn('wise') ? (!window.__centralWiseError ? '<span class="ok">Wise ✓</span>' : '<span class="err">Wise: não foi possível ler — confira link e chave</span>') : 'Wise: ponte não configurada');
      parts.push(hasConn('cen') ? (!ownError && !ownPending() ? '<span class="ok">Central ✓</span>' : '<span class="err">Central: registros próprios pendentes — confira link e chave da ponte da Central</span>') : 'Central: ponte não configurada (registros só neste aparelho)');
      statusEl.innerHTML = parts.join(' · ');
    }
    window.__centralStatus = status;
    /* Última sincronização COMPLETA (v3.1.2; ponte própria na
       v3.1.3): só carimba quando toda ponte configurada respondeu
       e não há envio próprio pendente — é essa hora que o selo
       mostra. */
    const allOk = ['sal', 'ir', 'rec', 'ven'].every((k) => !hasConn(k) || (status[k] && !status[k].error))
      && (!hasConn('wise') || !window.__centralWiseError)
      && (!hasConn('cen') || (!ownError && !ownPending()));
    const anyConfigured = ['sal', 'ir', 'rec', 'ven', 'wise', 'cen'].some((k) => hasConn(k));
    if (allOk && anyConfigured) store.setRaw(LS.lastSyncOk, new Date().toISOString());
  }
  /* Auto-atualização (padrão aprovado no Recibos v1.23 e no
     Salário V6.1.6): ao abrir, o syncAll já roda; ao VOLTAR pro
     app (aba/tela de novo visível ou foco na janela), recarrega
     as fontes em silêncio — no máximo uma vez por minuto. Os
     botões manuais de sincronizar continuam funcionando. */
  function maybeResync() {
    if (Date.now() - lastSyncAt > 60000) syncAll(false);
  }

  /* ---------- Checklist ---------- */
  const SEED = [
    { id: 'seed-gensen', text: 'Levar os dois Gensen à fábrica', due: null, done: false },
    { id: 'seed-holerite-out', text: 'Holerite de outubro da Creative — chega 30/11', due: '2026-11-30', done: false },
    { id: 'seed-ebina', text: 'Boletos do juminzei de Ebina — aguardar chegada (1ª parcela do casal ¥42.350)', due: null, done: false },
    { id: 'seed-aluguel', text: 'Aluguel de dezembro — ¥90.000 (confirmar dia e forma de pagamento)', due: null, done: false },
    { id: 'seed-contrato', text: 'Documento de correção do contrato — aguardando a administradora', due: null, done: false }
  ];
  /* Sementes NOVAS do checklist (v2.8.0): entram UMA vez na
     lista de quem já usa o app, pelo merge em loadChecklist —
     o marcador central-seeds-aplicadas guarda os ids já
     aplicados, então item que ele apagar NÃO ressuscita, e os
     itens dele nunca são alterados pelo merge. Rotulagem do
     juminzei (pedido dele): ano em que a cobrança VEM + ano da
     renda a que ela se refere — ninguém é pego de surpresa. */
  const SEED_NOVOS = [
    { id: 'seed-jum-samukawa-2', text: 'Juminzei de Samukawa — 2ª parcela do casal ¥42.350 (referente à renda de 2025)', due: '2026-12-31', done: false },
    { id: 'seed-jum-samukawa-3', text: 'Juminzei de Samukawa — 3ª parcela do casal ¥42.350 (referente à renda de 2025)', due: '2027-01-31', done: false },
    { id: 'seed-jum-samukawa-4', text: 'Juminzei de Samukawa — 4ª parcela do casal ¥42.350 (referente à renda de 2025)', due: '2027-02-28', done: false },
    { id: 'seed-jum-2027', text: 'Juminzei 2027 — referente à renda de 2026: a cobrança chega ~junho/2027; guardar ¥30.000/mês (estimativa)', due: null, done: false }
  ];
  function loadChecklist() {
    let items = store.get(LS.checklist, null);
    if (!Array.isArray(items)) { items = SEED.slice(); store.set(LS.checklist, items); }
    const marcadas = store.get(LS.seedsAplicadas, null);
    const aplicadas = Array.isArray(marcadas) ? marcadas.slice() : [];
    let mudou = false;
    SEED_NOVOS.forEach((s) => {
      if (aplicadas.indexOf(s.id) >= 0) return;
      if (!items.some((i) => i.id === s.id)) {
        items.push({ id: s.id, text: s.text, due: s.due, done: false });
      }
      aplicadas.push(s.id);
      mudou = true;
    });
    if (mudou) { store.set(LS.checklist, items); store.set(LS.seedsAplicadas, aplicadas); }
    return items;
  }
  function saveChecklist(items) { ownSave('checklist', items); renderChecklist(); }
  function fmtDue(iso) {
    const [y, m, d] = iso.split('-');
    return 'vence ' + d + '/' + m + '/' + y;
  }
  function renderChecklist() {
    const items = loadChecklist();
    const ul = $('checkList');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const sorted = items.slice().sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.due && b.due) return a.due < b.due ? -1 : 1;
      if (a.due) return -1; if (b.due) return 1; return 0;
    });
    if (!sorted.length) ul.innerHTML = '<li class="check-empty">Nada por aqui — adicione o primeiro item abaixo.</li>';
    else ul.innerHTML = sorted.map((it) => {
      const overdue = it.due && !it.done && new Date(it.due + 'T00:00:00') < today;
      return '<li class="check-item' + (it.done ? ' done' : '') + '">' +
        '<input type="checkbox" data-act="toggle" data-id="' + it.id + '"' + (it.done ? ' checked' : '') + ' aria-label="Marcar como feito">' +
        '<div class="check-body"><div class="check-text"></div>' +
        (it.due ? '<div class="check-due' + (overdue ? ' overdue' : '') + '">' + fmtDue(it.due) + (overdue ? ' · atrasado' : '') + '</div>' : '') +
        '</div><button type="button" class="check-del" data-act="del" data-id="' + it.id + '" aria-label="Apagar item">✕</button></li>';
    }).join('');
    // texto via textContent (nunca innerHTML com texto do usuário)
    ul.querySelectorAll('.check-item').forEach((li, i) => {
      li.querySelector('.check-text').textContent = sorted[i].text;
    });
    const pending = items.filter((i) => !i.done).length;
    setHubText($('hubNodeChecklistValue'), pending === 0 ? 'tudo feito ✓' : pending + (pending === 1 ? ' pendente' : ' pendentes'));
    const urgent = items.filter((i) => !i.done && i.due && daysUntil(i.due) !== null && daysUntil(i.due) <= 3).length;
    setNodeAlert('sheet-checklist', urgent > 0, 'hubBadgeChecklist', 'hubBadgeChecklistText', urgent);
    renderHoje();
  }

  /* ---------- Anuais previstas (v2.8.0) ----------
     Despesas que chegam uma vez por ano, guardadas na Central
     (central-anuais; sobem pela ponte própria, v3.1.3). A semente nasce
     UMA vez — quando a chave ainda não existe; se ele apagar
     tudo, a lista fica vazia e a semente NÃO volta. Tudo aqui
     é ESTIMATIVA de planejamento (regra dele, 2026-12-02):
     a área mostra a nota fixa, e o Painel da Vida marca as
     linhas de provisão e de sobra livre como estimativa. */
  const ANUAIS_SEED = [
    { id: 'anual-juminzei-2027', name: 'Juminzei — referente à renda de 2026 (estimativa)', amountYear: 360000, dueMonth: 6, note: 'ESTIMATIVA (¥30.000/mês) — refinar com o Gensen; a cobrança chega em junho de 2027' },
    { id: 'anual-renovacao-contrato', name: 'Renovação do contrato — taxa + seguro incêndio (estimativa)', amountYear: 53500, dueMonth: 10, note: 'Pacote de 2 anos estimado em ¥107.000 (taxa de renovação ¥85.000 + seguro incêndio ¥22.000), dividido por ano pra provisão mensal. ESTIMATIVA — a taxa de renovação ainda será confirmada no contrato.' },
    { id: 'anual-limpeza-saida', name: 'Limpeza de saída do apartamento — pior caso (estimativa)', amountYear: 39000, dueMonth: 10, note: 'Meta total ¥78.000 (limpeza ¥66.000 + ar-condicionado ¥12.000, pior caso da cláusula). Provisão de metade por ano, pensando em ~2 anos. ESTIMATIVA.' }
  ];
  const MESES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function loadAnuais() {
    let items = store.get(LS.anuais, null);
    if (!Array.isArray(items)) {
      items = ANUAIS_SEED.slice();
      store.set(LS.anuais, items);
    }
    return items;
  }
  function saveAnuais(list) { ownSave('anuais', list); renderAnuais(); renderVida(); }
  /* v3.0.0: o fruto das Anuais pulsa devagar (sem selo) quando
     alguma cobrança prevista está a ≤2 meses — a folha do Painel
     mostra qual é. Distância em meses do ano (a cobrança se repete
     todo ano no mesmo mês). */
  function renderAnuaisAlert() {
    const g = document.querySelector('.tree-anuais');
    if (!g) return;
    const mesAtual = new Date().getMonth() + 1;
    const perto = loadAnuais().some((it) => {
      if (!it.dueMonth) return false;
      const dist = (((it.dueMonth - mesAtual) % 12) + 12) % 12;
      return dist <= 2;
    });
    g.classList.toggle('node-alert', perto);
  }
  function renderAnuais() {
    const box = $('anuaisList');
    if (!box) return;
    const sum = SalroCalc.anuaisSummary(loadAnuais());
    if (!sum.items.length) {
      box.innerHTML = '<p class="chart-empty">Nenhuma despesa anual prevista ainda — adicione a primeira no formulário abaixo.</p>';
      renderAnuaisAlert();
      return;
    }
    box.innerHTML = '<ul class="check-list">' + sum.items.map((it) =>
      '<li class="check-item"><div class="check-body"><div class="check-text"></div>' +
      '<div class="check-due">' + SalroCalc.fmtJPY(it.amountYear) + '/ano · provisão ' + SalroCalc.fmtJPY(it.provisao) + '/mês' +
      (it.dueMonth ? ' · cobrança em ' + MESES_NOME[it.dueMonth - 1] : ' · sem mês de cobrança definido') + '</div>' +
      (it.note ? '<div class="check-due anuais-note"></div>' : '') +
      '</div>' +
      '<button type="button" class="btn-ghost anuais-edit" data-anual-edit="' + it.id + '">Editar</button>' +
      '<button type="button" class="check-del" data-anual-del="' + it.id + '" aria-label="Excluir despesa anual">✕</button></li>'
    ).join('') + '</ul>' +
    '<div class="bill-row total"><span class="bill-name">Provisão total (estimativa)</span><span class="bill-meta">' + SalroCalc.fmtJPY(sum.provisaoMes) + '/mês</span></div>';
    // nome e observação via textContent (nunca innerHTML com texto do usuário)
    box.querySelectorAll('.check-item').forEach((li, i) => {
      li.querySelector('.check-text').textContent = sum.items[i].name;
      const n = li.querySelector('.anuais-note');
      if (n) n.textContent = sum.items[i].note;
    });
    renderAnuaisAlert();
  }


  /* % de uma parte no todo (regra dele, 2026-12-14): sem todo
     válido, nenhum % é inventado — volta vazio. */
  function pctDe(parte, todo) {
    if (parte == null || todo == null || !isFinite(Number(parte)) || !isFinite(Number(todo)) || Number(todo) === 0) return '';
    return ' · ' + SalroCalc.fmtPctPlain((Number(parte) / Number(todo)) * 100);
  }

  /* ---------- Redistribuição 2026-12-20: abas Hoje/Vida/Apps/Mais ----------
     Só redistribui o que a Central já lê — nenhum cálculo novo de
     dinheiro, nenhum registro novo: progresso, pontos Japão/Brasil,
     janelinhas, calendário, cartões ¥/R$ e janelinhas dos apps
     nascem dos mesmos resumos das folhas (painelVida, recibosSummary,
     checklist, anuais, remessas). Sem leitura: estado vazio honesto,
     nunca número inventado. ¥ e R$ nunca somados. */
  /* ---------- Caixa de decisões + diário (estudo 9 sites, 2026-12-20) ----------
     Decisão: 1 pergunta curta + 2 botões grandes (polegar). A Central
     é consolidação SÓ: nunca marca conta como paga nem registra nada
     do Recibos — o botão principal roteia pro dono do registro e
     "Agora não" esconde só esta caixa por hoje (alerta continua nas
     janelinhas/calendário; amanhã a pergunta volta se ainda valer).
     Diário: linhas do que as fontes registraram hoje (¥ e R$ em
     linhas separadas, nunca somados, com %) + comparação com o
     resumo guardado da leitura de outro dia (foto do resumo neste
     aparelho, não é registro financeiro novo; demo nunca grava). */
  const isoHoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  let decisaoMostradaId = null;
  function decisaoAtual(ctx) {
    const C = SalroCalc, m = ctx.m;
    const pctConta = (valor) => m.net ? pctDe(valor, m.net) + ' do líquido do período (' + m.periodoLabel + ')'
      : (m.saiu ? pctDe(valor, m.saiu) + ' do que saiu no período (' + m.periodoLabel + ')' : '');
    const vencida = ctx.bills.find((b) => b.overdue);
    if (vencida) return {
      id: 'conta-vencida:' + (vencida.store || '') + ':' + vencida.due + ':' + vencida.amount,
      pergunta: '🧾 ' + escHtml(vencida.store || 'Uma conta') + ' venceu em ' + fmtDateShort(vencida.due) + '. Já resolveu no Recibos?',
      detalhe: '<span class="mneg">' + C.fmtJPY(vencida.amount) + '</span>' + pctConta(vencida.amount) + ' · a Central só mostra — quem marca como paga é o app Recibos.',
      primaria: 'Ver no Recibos', acao: () => openSheet('sheet-recibos')
    };
    const checkUrgente = ctx.checks.slice().sort((a, b) => String(a.due).localeCompare(String(b.due)))
      .find((i) => { const d = daysUntil(i.due); return d !== null && d <= 3; });
    if (checkUrgente) return {
      id: 'checklist:' + checkUrgente.text + ':' + checkUrgente.due,
      pergunta: '✅ ' + escHtml(checkUrgente.text) + ' — vence ' + fmtDateShort(checkUrgente.due) + '. Quer abrir o checklist?',
      detalhe: 'Item do checklist da Central, vencendo já.',
      primaria: 'Abrir checklist', acao: () => openSheet('sheet-checklist')
    };
    const contaPerto = ctx.bills.find((b) => { const d = b.due ? daysUntil(b.due) : null; return d !== null && d >= 0 && d <= 3; });
    if (contaPerto) return {
      id: 'conta-perto:' + (contaPerto.store || '') + ':' + contaPerto.due + ':' + contaPerto.amount,
      pergunta: '🧾 ' + escHtml(contaPerto.store || 'Uma conta') + ' vence em ' + fmtDateShort(contaPerto.due) + '. Já está separada no Recibos?',
      detalhe: '<span class="mneg">' + C.fmtJPY(contaPerto.amount) + '</span>' + pctConta(contaPerto.amount) + ' · a Central só mostra — quem registra é o app Recibos.',
      primaria: 'Ver no Recibos', acao: () => openSheet('sheet-recibos')
    };
    const fontes = [['Salário', ctx.salSt], ['Recibos', ctx.recSt], ['Meu IR', ctx.irSt], ['Vendas', ctx.venSt]];
    const comErro = fontes.find((f) => f[1].kind === 'error');
    if (comErro) return {
      id: 'fonte-erro:' + comErro[0],
      pergunta: '⚠ Não consegui ler o ' + comErro[0] + '. Quer conferir a ponte?',
      detalhe: 'Sem essa leitura, o resumo fica incompleto — nenhum número é inventado no lugar.',
      primaria: 'Abrir Conexões', acao: () => openSheet('sheet-conexoes')
    };
    if (!fontes.some((f) => f[1].kind === 'ok')) return {
      id: 'sem-leitura',
      pergunta: '✦ Nenhum app foi lido ainda. Quer ligar as pontes pra Central juntar tudo?',
      detalhe: 'Com as pontes ligadas, Hoje responde se a vida está progredindo — ¥ e R$ separados.',
      primaria: 'Abrir Conexões', acao: () => openSheet('sheet-conexoes')
    };
    const mesAtual = new Date().getMonth() + 1;
    const anualMes = loadAnuais().find((it) => it.dueMonth === mesAtual);
    if (anualMes) return {
      id: 'anual-mes:' + anualMes.id + ':' + isoHoje().slice(0, 7),
      pergunta: '🗓 ' + escHtml(anualMes.name) + ' cobra neste mês (estimativa). Quer ver a provisão?',
      detalhe: 'Valor estimado de planejamento — pode mudar quando a cobrança oficial chegar.',
      primaria: 'Ver anuais', acao: () => openSheetAnchor('sheet-vida:anuaisCard')
    };
    return null;
  }
  function renderDecisao(ctx) {
    const card = $('decisaoCard'), corpo = $('decisaoCorpo');
    if (!card || !corpo) return;
    const dec = decisaoAtual(ctx);
    const adiada = store.get(LS.decisaoAdiada, null);
    if (!dec || (adiada && adiada.id === dec.id && adiada.dia === isoHoje())) {
      card.hidden = true; decisaoMostradaId = null; return;
    }
    if (decisaoMostradaId === dec.id && !card.hidden) return; /* mesma pergunta: sem piscar */
    decisaoMostradaId = dec.id;
    card.hidden = false;
    card.classList.remove('saindo');
    corpo.innerHTML = '<p class="decisao-pergunta">' + dec.pergunta + '</p>' +
      '<p class="decisao-detalhe">' + dec.detalhe + '</p>' +
      '<div class="decisao-acoes">' +
      '<button type="button" class="decisao-btn primaria" id="decisaoPrimaria">' + dec.primaria + '</button>' +
      '<button type="button" class="decisao-btn" id="decisaoAgoraNao">Agora não</button></div>' +
      '<p class="fineprint">“Agora não” esconde só esta caixa por hoje — o alerta continua nas janelinhas e no calendário.</p>';
    $('decisaoPrimaria').addEventListener('click', dec.acao);
    $('decisaoAgoraNao').addEventListener('click', () => {
      store.set(LS.decisaoAdiada, { id: dec.id, dia: isoHoje() });
      const reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.classList.add('saindo');
      setTimeout(() => { card.hidden = true; card.classList.remove('saindo'); decisaoMostradaId = null; }, reduz ? 0 : 220);
    });
  }
  function renderDiario(ctx) {
    const corpo = $('diarioCorpo');
    if (!corpo) return;
    const C = SalroCalc, hoje = isoHoje(), linhas = [];
    const algumaFonte = [ctx.salSt, ctx.recSt, ctx.irSt, ctx.venSt].some((st) => st.kind === 'ok');
    if (ctx.recData) {
      const deHoje = ctx.recData.items.filter((it) => it && it.type === 'recibo' && it.date === hoje);
      const total = deHoje.reduce((s, it) => s + (Number(it.amount) || 0), 0);
      linhas.push(deHoje.length
        ? '<div class="diario-linha">🧾 Hoje no Recibos: ' + deHoje.length + (deHoje.length === 1 ? ' lançamento' : ' lançamentos') +
          ' · <span class="mneg">' + C.fmtJPY(total) + '</span>' +
          (ctx.recSum ? pctDe(total, ctx.recSum.monthTotal) + ' do gasto do período (' + ctx.recSum.periodo.label + ')' : '') + '.</div>'
        : '<div class="diario-linha">🧾 Hoje no Recibos: nenhum lançamento novo lido.</div>');
    }
    const venRaw = ctx.venData && Array.isArray(ctx.venData.vendas) ? ctx.venData
      : (ctx.venData && ctx.venData.data && Array.isArray(ctx.venData.data.vendas) ? ctx.venData.data : null);
    if (venRaw) {
      const deHoje = venRaw.vendas.filter((v) => v && v.date === hoje);
      const bruto = deHoje.reduce((s, v) => s + (Number(v.gross) || 0), 0);
      const vs = C.vendasSummary(ctx.venData);
      linhas.push(deHoje.length
        ? '<div class="diario-linha">💰 Hoje em Vendas: ' + deHoje.length + (deHoje.length === 1 ? ' venda' : ' vendas') +
          ' · bruto ' + C.fmtBRL(bruto) +
          (vs && vs.mes ? pctDe(bruto, vs.mes.bruto) + ' do bruto · ' + vendasPeriodoTexto(vs) : '') + '.</div>'
        : '<div class="diario-linha">💰 Hoje em Vendas: nenhuma venda nova lida.</div>');
    }
    /* comparação com a leitura de outro dia (demo nunca grava) */
    if (!isDemo() && algumaFonte) {
      const atual = { dia: hoje, ym: ctx.m.ym, sobra: ctx.m.sobra,
        metaPct: ctx.med.meta ? ctx.med.meta.pct : null,
        gasto: ctx.recSum ? ctx.recSum.monthTotal : null };
      const guardado = store.get(LS.diarioSnapshot, null);
      let anterior = null;
      if (guardado && guardado.dia && guardado.dia < hoje) anterior = guardado.atual || null;
      else if (guardado && guardado.dia === hoje) anterior = guardado.anterior || null;
      store.set(LS.diarioSnapshot, { dia: hoje, atual, anterior });
      if (anterior && anterior.dia) {
        if (anterior.ym === atual.ym && anterior.sobra != null && atual.sobra != null && atual.sobra !== anterior.sobra) {
          const diff = atual.sobra - anterior.sobra;
          linhas.push('<div class="diario-linha">🇯🇵 Sobra em ¥ desde ' + fmtDateShort(anterior.dia) + ': era ' +
            C.fmtJPY(anterior.sobra) + ', agora ' + C.fmtJPY(atual.sobra) +
            ' (<span class="' + C.moneyClass(diff, 'total') + '">' + (diff > 0 ? '+' : '−') + C.fmtJPY(Math.abs(diff)) + '</span>' +
            (ctx.m.net ? pctDe(Math.abs(diff), ctx.m.net) + ' do líquido' : '') + ').</div>');
        } else if (anterior.ym === atual.ym && anterior.gasto != null && atual.gasto != null && atual.gasto !== anterior.gasto) {
          linhas.push('<div class="diario-linha">🧾 Gasto do período (' + ctx.m.periodoLabel + ') em ¥ desde ' + fmtDateShort(anterior.dia) + ': era ' +
            C.fmtJPY(anterior.gasto) + ', agora <span class="mneg">' + C.fmtJPY(atual.gasto) + '</span>.</div>');
        }
        if (anterior.metaPct != null && atual.metaPct != null && Math.abs(atual.metaPct - anterior.metaPct) >= 0.05) {
          const pp = atual.metaPct - anterior.metaPct;
          linhas.push('<div class="diario-linha">🇧🇷 Meta em R$ desde ' + fmtDateShort(anterior.dia) + ': era ' +
            C.fmtPctPlain(anterior.metaPct) + ' da meta, agora ' + C.fmtPctPlain(atual.metaPct) +
            ' (' + (pp > 0 ? '+' : '−') + Math.abs(pp).toFixed(1).replace('.', ',') + ' p.p.).</div>');
        }
      } else {
        linhas.push('<div class="diario-linha">✦ Primeira leitura guardada neste aparelho — amanhã eu comparo e conto o que mudou.</div>');
      }
    }
    corpo.innerHTML = linhas.length ? linhas.join('')
      : '<p class="chart-empty">Sem leitura dos outros apps ainda — quando as pontes ligarem, aqui aparece o que mudou, ¥ e R$ separados.</p>';
  }
  let redistRodando = false;
  function renderRedistribuicao() {
    if (redistRodando || !$('progressoResposta')) return;
    redistRodando = true;
    try {
      const C = SalroCalc, eff = lastEff || {};
      const salSt = vidaState(eff, 'sal'), recSt = vidaState(eff, 'rec'),
        irSt = vidaState(eff, 'ir'), venSt = vidaState(eff, 'ven');
      const salInner = salSt.kind === 'ok' && salSt.resp.data.data ? salSt.resp.data.data : null;
      const recData = recSt.kind === 'ok' && Array.isArray(recSt.resp.data.items) ? recSt.resp.data : null;
      const irData = irSt.kind === 'ok' ? irSt.resp.data : null;
      const venData = venSt.kind === 'ok' ? venSt.resp.data : null;
      const p = C.painelVida({ salInner, recData, irData, venData, remessas: mergedRemessas().list, anuais: loadAnuais(), now: new Date(), cycleCloseDay: cycleCloseDay() });
      const m = p.yen.month;
      const placar = (irData && irData.placarLiberdade) || store.get('central-placar-liberdade', null);
      const med = C.nivelMedidor({ placar, patrimonio: p.brl.meta ? p.brl.meta.invested : null, metaValor: p.brl.meta ? p.brl.meta.goal : null, patrimonioLidoEm: irSt.kind === 'ok' ? irSt.resp.updatedAt : null });

      /* pontos acendendo onde há vida lida (sem valor inventado) */
      const japaoLido = !!(salInner || recData), brasilLido = !!(irData || venData);
      const marcaPonto = (id, estadoId, lido) => {
        const el = $(id); if (el) el.classList.toggle('aceso', lido);
        const st = $(estadoId); if (st) st.textContent = lido ? '· lido' : 'sem leitura ainda';
      };
      marcaPonto('pontoJapao', 'pontoJapaoEstado', japaoLido);
      marcaPonto('pontoBrasil', 'pontoBrasilEstado', brasilLido);

      /* resposta na primeira tela + dado fresco indicado */
      const linhas = [];
      if (m.sobraPct != null) linhas.push('<div class="progresso-linha">🇯🇵 Sobra de <strong class="' + C.moneyClass(m.sobra, 'total') + '">' + C.fmtJPY(m.sobra) + ' (' + C.fmtPctPlain(m.sobraPct) + ' do líquido)</strong> · ' + periodoTexto() + '.</div>');
      else if (m.net != null) linhas.push('<div class="progresso-linha">🇯🇵 Líquido de <strong>' + C.fmtJPY(m.net) + '</strong> · ' + periodoTexto() + ' (cálculo do app Salário) — a sobra aparece quando o Recibos do período for lido.</div>');
      if (med.meta) linhas.push('<div class="progresso-linha">🇧🇷 <strong>' + C.fmtBRL0(med.meta.invested) + ' · ' + C.fmtPctPlain(med.meta.pct) + ' da meta</strong> de ' + C.fmtBRL0(med.meta.goal) + (med.atual ? ' · nível <strong>' + escHtml(med.atual.nome) + (med.transicaoPara ? ' → ' + escHtml(med.transicaoPara.nome) : '') + '</strong>' : '') + '.</div>');
      else if (med.atual) linhas.push('<div class="progresso-linha">🇧🇷 Nível <strong>' + escHtml(med.atual.nome) + (med.transicaoPara ? ' → ' + escHtml(med.transicaoPara.nome) : '') + '</strong> — patrimônio ainda não lido, nenhum % inventado.</div>');
      $('progressoResposta').innerHTML = linhas.length ? linhas.join('')
        : '<p class="chart-empty">Ainda não há leitura dos outros apps — configure as pontes em ☰ Mais → ⚙️ Conexões (ou veja o modo demonstração lá). Sem leitura, nenhum número é inventado.</p>';
      const src = (nome, st) => nome + (st.kind === 'ok' ? ' ' + (fmtSync(st.resp.updatedAt) || 'sem data') : st.kind === 'error' ? ' erro de leitura' : st.kind === 'empty' ? ' sem backup' : ' sem ponte');
      $('progressoAtualizado').textContent = 'Atualizado pelas fontes — ' +
        [src('Salário', salSt), src('Recibos', recSt), src('Meu IR', irSt), src('Vendas', venSt)].join(' · ') + '.';

      /* janelinhas do Hoje + calendário (contas do Recibos + checklist) */
      const recSum = recData ? C.recibosSummary(recData, new Date(), cycleCloseDay()) : null;
      const bills = recSum ? recSum.bills : [];
      const checks = loadChecklist().filter((i) => !i.done && i.due);
      const em7 = (iso) => { const d = daysUntil(iso); return d !== null && d <= 7; };
      const atencao = bills.filter((b) => b.overdue).length + checks.filter((i) => { const d = daysUntil(i.due); return d !== null && d <= 3; }).length;
      const setWin = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
      setWin('winAtencao', atencao ? String(atencao) : 'nada 🎉');
      setWin('winContas', recData ? String(bills.filter((b) => b.due && em7(b.due)).length) : '—');
      const pendentes = loadChecklist().filter((i) => !i.done).length;
      setWin('winChecklist', pendentes ? String(pendentes) : 'tudo feito ✓');
      const mesAtual = new Date().getMonth() + 1;
      const anuaisPerto = loadAnuais().filter((it) => it.dueMonth && ((((it.dueMonth - mesAtual) % 12) + 12) % 12) <= 2).length;
      setWin('winAnuais', anuaisPerto ? String(anuaisPerto) : 'nenhuma perto');
      renderCalendarioHoje(bills, checks);
      renderDecisao({ m, bills, checks, salSt, recSt, irSt, venSt });
      renderDiario({ m, med, recData, recSum, venData, salSt, recSt, irSt, venSt });

      /* cartões Vida ¥ × R$ (nunca somados) */
      const yenValor = $('vidaCardYenValor'), yenSub = $('vidaCardYenSub');
      if (m.sobra != null) {
        yenValor.textContent = C.fmtJPY(m.sobra);
        yenValor.className = 'vida-cartao-valor ' + C.moneyClass(m.sobra, 'total');
        yenSub.textContent = 'sobra · ' + periodoTexto() + ' · ' + C.fmtPctPlain(m.sobraPct) + ' do líquido' +
          (m.saiu != null && m.net ? ' · saiu ' + C.fmtPctPlain((m.saiu / m.net) * 100) : '');
      } else if (m.net != null) {
        yenValor.textContent = C.fmtJPY(m.net);
        yenValor.className = 'vida-cartao-valor';
        yenSub.textContent = 'líquido · ' + periodoTexto() + ' — sobra quando o Recibos for lido';
      } else {
        yenValor.textContent = '—'; yenValor.className = 'vida-cartao-valor';
        yenSub.textContent = 'sem leitura ainda — Mais → ⚙️ Conexões';
      }
      const brlValor = $('vidaCardBrlValor'), brlSub = $('vidaCardBrlSub');
      if (med.meta) {
        brlValor.textContent = C.fmtBRL0(med.meta.invested);
        brlValor.className = 'vida-cartao-valor ' + C.moneyClass(med.meta.invested, 'total');
        brlSub.textContent = C.fmtPctPlain(med.meta.pct) + ' da meta de ' + C.fmtBRL0(med.meta.goal) +
          (p.brl.vendas && p.brl.vendas.hasResumo && p.brl.vendas.mes ? ' · lucro de vendas ' + C.fmtBRL(p.brl.vendas.mes.lucro) + pctDe(p.brl.vendas.mes.lucro, p.brl.vendas.mes.bruto) + ' · ' + vendasPeriodoTexto(p.brl.vendas) : '');
      } else {
        brlValor.textContent = '—'; brlValor.className = 'vida-cartao-valor';
        brlSub.textContent = 'patrimônio ainda não lido — nenhum % inventado';
      }
      /* barra do nível de riqueza (como já estava: sem valor inventado) */
      $('vidaNivelNome').textContent = med.atual
        ? med.atual.nome + (med.transicaoPara ? ' → ' + med.transicaoPara.nome : '')
        : 'Nível ainda não registrado no placar';
      $('vidaNivelFill').style.width = med.meta ? Math.min(100, Math.max(0, med.meta.pct)).toFixed(1) + '%' : '0%';
      $('vidaNivelSub').textContent = med.meta
        ? C.fmtBRL0(med.meta.invested) + ' · ' + C.fmtPctPlain(med.meta.pct) + ' da meta de ' + C.fmtBRL0(med.meta.goal) + ' — tocar abre o medidor completo.'
        : 'Sem leitura do Meu IR, nenhum % é inventado — tocar abre o medidor completo.';

      /* janelinhas dos Apps: número principal das leituras existentes */
      const copia = (winId, fonteId) => { const w = $(winId), f = $(fonteId); if (w && f) w.textContent = f.textContent || '—'; };
      copia('winSalario', 'hubSalarioValue');
      copia('winRecibos', 'hubRecibosValue');
      copia('winIr', 'hubIrValue');
      copia('winVendas', 'hubVendasValue');
      const rems = mergedRemessas();
      const remTxt = rems.list.length ? C.fmtJPY(rems.totalJpy) : '—';
      setWin('winRemessas', remTxt); setWin('winRemessasVida', remTxt);
    } finally { redistRodando = false; }
  }
  /* Calendário pequeno do mês: quadradinhos por tipo, toque no dia
     mostra o que vence nele. Só datas que já existem (conta do
     Recibos, vencimento do checklist) — anual sem dia não entra. */
  function renderCalendarioHoje(bills, checks) {
    const box = $('hojeCalendario');
    if (!box) return;
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const ano = hoje.getFullYear(), mes = hoje.getMonth();
    const eventos = {};
    const add = (iso, tipo, texto) => {
      if (!iso || iso.slice(0, 7) !== SalroCalc.ymOf(hoje)) return;
      (eventos[iso] = eventos[iso] || []).push({ tipo, texto });
    };
    bills.forEach((b) => { if (b.due) add(b.due, b.overdue ? 'atencao' : 'conta', '🧾 ' + (b.store || 'Conta') + ' · ' + SalroCalc.fmtJPY(b.amount) + (b.overdue ? ' · vencida' : '')); });
    checks.forEach((i) => { const d = daysUntil(i.due); add(i.due, d !== null && d <= 3 ? 'atencao' : 'vencimento', '✅ ' + i.text); });
    const primeiro = new Date(ano, mes, 1), ultimoDia = new Date(ano, mes + 1, 0).getDate();
    let html = '<p class="cal-mes">' + MESES_NOME[mes] + ' de ' + ano + '</p><div class="cal-grade" role="group" aria-label="Dias do mês com vencimentos">';
    ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].forEach((d) => { html += '<span class="cal-semana">' + d + '</span>'; });
    for (let i = 0; i < primeiro.getDay(); i++) html += '<span class="cal-dia vazio"></span>';
    for (let dia = 1; dia <= ultimoDia; dia++) {
      const iso = ano + '-' + String(mes + 1).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
      const evs = eventos[iso] || [];
      const tipos = [...new Set(evs.map((e) => e.tipo))];
      html += '<button type="button" class="cal-dia' + (dia === hoje.getDate() ? ' hoje' : '') + '" data-cal-dia="' + iso + '"' +
        ' aria-label="Dia ' + dia + (evs.length ? ': ' + evs.length + (evs.length === 1 ? ' vencimento' : ' vencimentos') : ': nada vencendo') + '">' +
        '<span class="cal-num">' + dia + '</span><span class="cal-quads">' +
        tipos.map((t) => '<span class="quad quad-' + t + '" aria-hidden="true"></span>').join('') + '</span></button>';
    }
    box.innerHTML = html + '</div>';
    box.querySelectorAll('[data-cal-dia]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iso = btn.getAttribute('data-cal-dia');
        const evs = eventos[iso] || [];
        box.querySelectorAll('.cal-dia').forEach((b) => b.classList.toggle('selecionado', b === btn));
        $('hojeDiaDetalhe').innerHTML = '<p class="cal-detalhe-titulo">' + fmtDateShort(iso) + '</p>' +
          (evs.length ? evs.map((e) => '<div class="bill-row"><span class="bill-name">' + escHtml(e.texto) + '</span></div>').join('')
            : '<p class="chart-empty">Nada vencendo neste dia.</p>');
      });
    });
  }

  /* ---------- Painel Hoje ---------- */
  function renderHoje() {
    const al = $('hojeAlertas'), rs = $('hojeResumo');
    if (!al || !rs) return;
    const lines = [];
    /* v3.0.0: a esfera Hoje pulsa (sem selo — os selos numéricos
       ficam nos mundos donos do alerta) quando há item urgente
       (≤3 dias) ou conta vencida. */
    let alertaHoje = false;
    loadChecklist().filter((i) => !i.done && i.due).forEach((i) => {
      const du = daysUntil(i.due);
      if (du !== null && du <= 3) alertaHoje = true;
      if (du !== null && du <= 7) {
        lines.push({ when: du, html: '<div class="bill-row' + (du < 0 ? ' overdue' : '') + '"><span class="bill-name">' + escHtml(i.text) + '</span><span class="bill-meta">' + (du < 0 ? 'venceu ' : 'vence ') + fmtDateShort(i.due) + '</span></div>' });
      }
    });
    const recState = lastEff && lastEff.rec;
    const recOk = recState && recState.status === 'ok' && recState.resp && recState.resp.exists && recState.resp.data && Array.isArray(recState.resp.data.items);
    let recSum = null;
    if (recOk) {
      recSum = SalroCalc.recibosSummary(recState.resp.data, new Date(), cycleCloseDay());
      recSum.bills.forEach((b) => {
        if (b.overdue) alertaHoje = true;
        if (!b.due) return;
        const du = daysUntil(b.due);
        if (du !== null && du <= 7) {
          lines.push({ when: du, html: '<div class="bill-row' + (b.overdue ? ' overdue' : '') + '"><span class="bill-name">' + escHtml(b.store || 'Conta') + '</span><span class="bill-meta' + mCls(b.amount, 'out') + '">' + SalroCalc.fmtJPY(b.amount) + ' · ' + (b.overdue ? 'venceu ' : 'vence ') + fmtDateShort(b.due) + '</span></div>' });
        }
      });
    }
    setNodeAlert('tab-hoje', alertaHoje, null, null, 0);
    lines.sort((a, b) => a.when - b.when);
    al.innerHTML = lines.length ? lines.map((l) => l.html).join('') : '<p class="chart-empty">Nada vencendo nos próximos 7 dias 🎉</p>';
    const parts = [];
    const salState = lastEff && lastEff.sal;
    if (salState && salState.status === 'ok' && salState.resp && salState.resp.exists && salState.resp.data && salState.resp.data.data) {
      const m = SalroCalc.msjMonthYm(salState.resp.data.data, periodoAtual().key);
      if (m.anySnap) parts.push('<div class="bill-row"><span class="bill-name">🌳 Salário · ' + periodoTexto() + ' (casal, recorte do app Salário)</span><span class="bill-meta">' + SalroCalc.fmtJPY(m.totalNet) + ' líq.</span></div>');
      else if (m.totalDays) parts.push('<div class="bill-row"><span class="bill-name">🌳 Salário · ' + periodoTexto() + '</span><span class="bill-meta">' + m.totalDays + ' dias lançados</span></div>');
    }
    if (recSum) parts.push('<div class="bill-row"><span class="bill-name">🧾 Gasto · ' + periodoTexto() + ' (Recibos)</span><span class="bill-meta' + mCls(recSum.monthTotal, 'out') + '">' + SalroCalc.fmtJPY(recSum.monthTotal) + '</span></div>');
    const irState = lastEff && lastEff.ir;
    if (irState && irState.status === 'ok' && irState.resp && irState.resp.exists && irState.resp.data) {
      const si = SalroCalc.irSummary(irState.resp.data);
      parts.push('<div class="bill-row"><span class="bill-name">📊 Proventos · 12 meses</span><span class="bill-meta">' + SalroCalc.fmtBRL(si.total12) + '</span></div>');
    }
    const venState = lastEff && lastEff.ven;
    if (venState && venState.status === 'ok' && venState.resp && venState.resp.exists && venState.resp.data) {
      const vs = SalroCalc.vendasSummary(venState.resp.data);
      if (vs && vs.hasResumo) {
        parts.push('<div class="bill-row"><span class="bill-name">💰 Vendas · ' + vendasPeriodoTexto(vs) + '</span><span class="bill-meta">' + vs.mes.qtd + (vs.mes.qtd === 1 ? ' venda' : ' vendas') + ' · lucro ' + SalroCalc.fmtBRL(vs.mes.lucro) + '</span></div>');
      }
    }
    const remsM = mergedRemessas();
    if (remsM.list.length) {
      parts.push('<div class="bill-row"><span class="bill-name">✈️ ' + (remsM.wiseCount > 0 ? 'Remessas Japão → Brasil' : 'Remessas anotadas') + '</span><span class="bill-meta">' + SalroCalc.fmtJPY(remsM.totalJpy) + ' enviados</span></div>');
    }
    rs.innerHTML = parts.length ? parts.join('') : '<p class="chart-empty">Configure as pontes em ☰ Mais → ⚙️ Conexões para ver o resumo.</p>';
    renderRedistribuicao();
  }

  /* ---------- Painel da Vida ---------- */
  function vidaState(eff, app) {
    const st = eff && eff[app];
    if (!st || st.status === 'none') return { kind: 'none' };
    if (st.status === 'error') return { kind: 'error' };
    if (!st.resp || !st.resp.exists || !st.resp.data) return { kind: 'empty' };
    return { kind: 'ok', resp: st.resp };
  }
  function vidaNotice(titulo, st, appLabel) {
    if (st.kind === 'ok') return '';
    const msg = st.kind === 'none'
      ? 'Configure a ponte do ' + appLabel + ' em ☰ Mais → ⚙️ Conexões para esta parte aparecer aqui.'
      : st.kind === 'error'
        ? 'Não foi possível ler a nuvem do ' + appLabel + ' — confira o link e a chave em ☰ Mais → ⚙️ Conexões.'
        : 'A ponte do ' + appLabel + ' respondeu, mas ainda não há backup na nuvem. Abra o app ' + appLabel + ' e envie um backup.';
    return '<div class="glass-card"><h3 class="card-title">' + titulo + '</h3><p class="chart-empty">' + msg + '</p></div>';
  }
  function renderVida() {
    const yenBox = $('vidaYen'), brlBox = $('vidaBrl'), syncsEl = $('vidaSyncs');
    if (!yenBox || !brlBox) return;
    const eff = lastEff || {};
    const salSt = vidaState(eff, 'sal'), recSt = vidaState(eff, 'rec'),
      irSt = vidaState(eff, 'ir'), venSt = vidaState(eff, 'ven');
    const src = (nome, st) => nome + (st.kind === 'ok'
      ? ' · ' + (fmtSync(st.resp.updatedAt) || 'sem data')
      : st.kind === 'error' ? ' · erro de leitura' : st.kind === 'empty' ? ' · sem backup' : ' · sem ponte');
    if (syncsEl) syncsEl.textContent = 'Fontes — último backup de cada app: ' +
      [src('Salário', salSt), src('Recibos', recSt), src('Meu IR', irSt), src('Vendas', venSt)].join(' · ');
    const salInner = salSt.kind === 'ok' && salSt.resp.data.data ? salSt.resp.data.data : null;
    const recData = recSt.kind === 'ok' && Array.isArray(recSt.resp.data.items) ? recSt.resp.data : null;
    const salEff = salSt.kind === 'ok' && !salInner ? { kind: 'empty' } : salSt;
    const recEff = recSt.kind === 'ok' && !recData ? { kind: 'empty' } : recSt;
    const irData = irSt.kind === 'ok' ? irSt.resp.data : null;
    const venData = venSt.kind === 'ok' ? venSt.resp.data : null;
    const C = SalroCalc;
    const p = C.painelVida({ salInner, recData, irData, venData, remessas: mergedRemessas().list, anuais: loadAnuais(), now: new Date(), cycleCloseDay: cycleCloseDay() });
    const m = p.yen.month, yr = p.yen.year;

    /* ----- bloco ¥ ----- */
    let yh = '';
    if (salInner) {
      if (m.net != null) {
        yh += '<div class="glass-card kpi-card"><div class="kpi-label">🌳 Passou na mão · ' + m.periodoLabel + ' (¥)</div>' +
          '<div class="kpi-value">' + C.fmtJPY(m.net) + '</div>' +
          '<div class="kpi-sub">líquido do casal · ' + periodoTexto() + ' · cálculo fechado no app Salário (recorte dele) · bruto ' + C.fmtJPY(m.gross) + ' · descontos ' + C.fmtJPY(m.deductions) +
          (m.partial ? ' · ⚠ parcial: falta o cálculo de alguém' : '') + '</div></div>';
      } else {
        yh += '<div class="glass-card"><h3 class="card-title">🌳 Salário · ' + m.periodoLabel + '</h3><p class="chart-empty">O backup ainda não traz o cálculo fechado deste período (' + periodoTexto() + '). Abra o app Salário e toque em Calcular — os períodos fechados entram no acumulado do ano e na série da sobra.</p></div>';
      }
    } else yh += vidaNotice('🌳 Salário', salEff, 'Salário');
    if (recData) {
      if (m.saiu != null) {
        yh += '<div class="glass-card kpi-card"><div class="kpi-label">🧾 Saiu · ' + m.periodoLabel + ' (¥)</div>' +
          '<div class="kpi-value' + mCls(m.saiu, 'out') + '">' + C.fmtJPY(m.saiu) + '</div>' +
          '<div class="bill-row"><span class="bill-name">Recibos do período</span><span class="bill-meta' + mCls(m.out.recibos, 'out') + '">' + C.fmtJPY(m.out.recibos) + pctDe(m.out.recibos, m.saiu) + ' · ' + m.out.nRec + (m.out.nRec === 1 ? ' recibo' : ' recibos') + '</span></div>';
        if (m.out.nCon > 0) {
          yh += '<div class="bill-row"><span class="bill-name">Contas do período</span><span class="bill-meta' + mCls(m.out.contas, 'out') + '">' + C.fmtJPY(m.out.contas) + pctDe(m.out.contas, m.saiu) + ' · ' + m.out.nCon + (m.out.nCon === 1 ? ' conta' : ' contas') + '</span></div>';
          m.out.contasList.forEach((c) => {
            yh += '<div class="bill-row sub"><span class="bill-name">' + escHtml(c.name) + '</span><span class="bill-meta' + mCls(c.amount, 'out') + '">' + C.fmtJPY(c.amount) + pctDe(c.amount, m.saiu) +
              (c.due ? ' · venc. ' + c.due.slice(8, 10) + '/' + c.due.slice(5, 7) : '') + '</span></div>';
          });
        }
        yh += '</div>';
      } else {
        yh += '<div class="glass-card"><h3 class="card-title">🧾 Saiu · ' + m.periodoLabel + '</h3><p class="chart-empty">Ainda não há recibos nem contas deste período (' + periodoTexto() + ') no backup do Recibos.</p></div>';
      }
    } else yh += vidaNotice('🧾 Recibos', recEff, 'Recibos');
    if (m.sobraPct != null) {
      yh += '<div class="glass-card kpi-card"><div class="kpi-label">✦ Sobra · ' + m.periodoLabel + ' (¥)</div>' +
        '<div class="kpi-value hero' + mCls(m.sobra, 'total') + '">' + C.fmtJPY(m.sobra) + '</div>' +
        '<div class="kpi-sub">sobra de <strong class="' + C.moneyClass(m.sobraPct, 'total') + '">' + C.fmtPctPlain(m.sobraPct) + '</strong> do líquido · ' + periodoTexto() + ' — a métrica para fazer subir, período a período 📈</div>';
      /* Anuais previstas (v2.8.0): a provisão do mês é o que
         precisa ser guardado pras despesas do ano — a "Sobra
         livre" é a sobra DEPOIS dela. A Sobra oficial (acima)
         não muda. As duas linhas são ESTIMATIVA (regra dele):
         a provisão sai em vermelho claro (dinheiro que sai) e
         a sobra livre segue a cor de saldo (verde/vermelho).
         Sem itens em anuais, as linhas não aparecem. */
      const anV = p.yen.anuais;
      if (anV && anV.items.length && anV.sobraLivre != null) {
        yh += '<div class="bill-row"><span class="bill-name">Provisão de anuais (estimativa)</span><span class="bill-meta' + mCls(anV.provisaoMes, 'out') + '">−' + C.fmtJPY(anV.provisaoMes) + '/mês' + pctDe(anV.provisaoMes, m.net) + ' do líquido</span></div>' +
          '<div class="bill-row total"><span class="bill-name">Sobra livre (estimativa)</span><span class="bill-meta' + mCls(anV.sobraLivre, 'total') + '">' + C.fmtJPY(anV.sobraLivre) + '</span></div>';
      }
      yh += '</div>';
    }
    if (p.yen.serie.some((x) => x.sobraPct != null)) {
      const maxAbs = Math.max.apply(null, p.yen.serie.filter((x) => x.sobraPct != null).map((x) => Math.abs(x.sobraPct)).concat([1]));
      yh += '<div class="glass-card"><h3 class="card-title">✦ Sobra % período a período</h3><p class="fineprint top">' + periodoTexto() + ' — cada barra é um período do seu ciclo (sem ciclo, mês do calendário).</p><div class="prov-chart">' +
        p.yen.serie.map((x) => {
          if (x.sobraPct == null) return '<div class="prov-col"><div class="prov-bar void" style="height:2%"><span class="prov-val">—</span></div><div class="prov-lab">' + x.label + '</div></div>';
          const h = Math.max(3, Math.round((Math.abs(x.sobraPct) / maxAbs) * 100));
          return '<div class="prov-col"><div class="prov-bar' + (x.sobraPct < 0 ? ' neg' : '') + '" style="height:' + h + '%"><span class="prov-val">' + C.fmtPctPlain(x.sobraPct) + '</span></div><div class="prov-lab">' + x.label + '</div></div>';
        }).join('') + '</div></div>';
    }
    if (yr.net != null || yr.saiu != null) {
      let rows = '';
      if (yr.gross != null) rows += '<div class="bill-row"><span class="bill-name">Bruto do casal em ' + p.year + '</span><span class="bill-meta">' + C.fmtJPY(yr.gross) + ' · ' + yr.grossMonths + (yr.grossMonths === 1 ? ' mês' : ' meses') + ' com cálculo</span></div>';
      if (yr.net != null) rows += '<div class="bill-row"><span class="bill-name">Líquido em ' + p.year + '</span><span class="bill-meta">' + C.fmtJPY(yr.net) + '</span></div>';
      if (yr.saiu != null) rows += '<div class="bill-row"><span class="bill-name">Saiu em ' + p.year + '</span><span class="bill-meta' + mCls(yr.saiu, 'out') + '">' + C.fmtJPY(yr.saiu) + '</span></div>';
      if (yr.saiuRecibos != null) rows += '<div class="bill-row sub"><span class="bill-name">Recibos em ' + p.year + '</span><span class="bill-meta' + mCls(yr.saiuRecibos, 'out') + '">' + C.fmtJPY(yr.saiuRecibos) + pctDe(yr.saiuRecibos, yr.saiu) + '</span></div>';
      if (yr.saiuContas != null && yr.saiuContas > 0) rows += '<div class="bill-row sub"><span class="bill-name">Contas em ' + p.year + '</span><span class="bill-meta' + mCls(yr.saiuContas, 'out') + '">' + C.fmtJPY(yr.saiuContas) + pctDe(yr.saiuContas, yr.saiu) + '</span></div>';
      if (yr.sobra != null) rows += '<div class="bill-row"><span class="bill-name">Sobra em ' + p.year + '</span><span class="bill-meta' + mCls(yr.sobra, 'total') + '">' + C.fmtJPY(yr.sobra) + ' · ' + C.fmtPctPlain(yr.sobraPct) + ' do líquido</span></div>';
      if (p.yen.yoy.net) rows += '<div class="bill-row"><span class="bill-name">Líquido vs ' + (Number(p.year) - 1) + ' (mesmo período)</span><span class="bill-meta">' + C.fmtPct(p.yen.yoy.net.pct) + '</span></div>';
      if (p.yen.yoy.saiu) rows += '<div class="bill-row"><span class="bill-name">Saiu vs ' + (Number(p.year) - 1) + ' (mesmo período)</span><span class="bill-meta">' + C.fmtPct(p.yen.yoy.saiu.pct) + '</span></div>';
      yh += '<div class="glass-card"><h3 class="card-title">📅 Acumulado de ' + p.year + ' (¥)</h3>' + rows + '</div>';
      if (!p.yen.yoy.net && p.yen.salSince) {
        yh += '<p class="fineprint">Ano contra ano: os salários do backup começam em ' + C.ymLabel(p.yen.salSince) + ' — a comparação com o ano anterior aparece quando o mesmo período existir nos dois anos.</p>';
      }
    }
    if (p.yen.remessas.count > 0) {
      const remLabel = mergedRemessas().wiseCount > 0 ? '✈️ Remessas enviadas (Wise + diário)' : '✈️ Remessas enviadas (diário local)';
      yh += '<div class="glass-card"><div class="bill-row"><span class="bill-name">' + remLabel + '</span><span class="bill-meta">' + C.fmtJPY(p.yen.remessas.jpy) + ' · ' + p.yen.remessas.count + (p.yen.remessas.count === 1 ? ' envio' : ' envios') + '</span></div></div>';
    }
    yenBox.innerHTML = yh || '<div class="glass-card"><p class="chart-empty">Sem dados do Japão ainda — configure as pontes em ☰ Mais → ⚙️ Conexões.</p></div>';

    /* ----- bloco R$ ----- */
    let bh = '';
    /* Medidor de nível (spec central-medidor-nivel): no topo do bloco
       R$, porque "estou progredindo?" vem antes do número solto.
       Nível/evidência/portão vêm do registro do placar mensal
       (irData.placarLiberdade no backup, ou 'central-placar-liberdade'
       gravado pelo placar) — a Central não cadastra nem decide nível.
       Patrimônio é o que ela já lê do Meu IR (p.brl.meta). */
    const placar = (irData && irData.placarLiberdade) || store.get('central-placar-liberdade', null);
    const med = C.nivelMedidor({
      placar,
      patrimonio: p.brl.meta ? p.brl.meta.invested : null,
      metaValor: p.brl.meta ? p.brl.meta.goal : null,
      patrimonioLidoEm: irSt.kind === 'ok' ? irSt.resp.updatedAt : null
    });
    bh += '<div class="glass-card" id="medidorNivel"><h3 class="card-title">✦ Liberdade financeira — seu nível</h3>';
    if (med.atual) {
      bh += '<div class="nivel-atual">' + escHtml(med.atual.nome) +
        (med.transicaoPara ? ' <span class="nivel-transicao">→ ' + escHtml(med.transicaoPara.nome) + '</span>' : '') + '</div>';
    } else {
      bh += '<p class="chart-empty">O placar do mês ainda não foi registrado — quando ele registrar o nível, ele aparece aqui. A escada abaixo é o mapa do caminho.</p>';
    }
    bh += '<div class="nivel-escada" role="group" aria-label="Escada de níveis — toque num nível para ler o que ele significa">' +
      med.niveis.map((n) => '<button type="button" class="nivel-chip ' + n.estado + (med.atual && n.id === med.atual.id ? ' selecionado' : '') +
        '" data-nivel="' + n.id + '" aria-label="Nível ' + escHtml(n.nome) + (n.estado === 'atual' ? ' (atual)' : n.estado === 'vencido' ? ' (vencido)' : '') + '">' +
        (n.estado === 'vencido' ? '✓ ' : '') + escHtml(n.nome) + '</button>').join('') + '</div>' +
      '<p class="nivel-def" id="nivelDef">' + escHtml(med.atual ? med.atual.def : med.niveis[0].def) + '</p>';
    if (med.evidencia) bh += '<p class="nivel-linha"><strong>Por que estou aqui:</strong> ' + escHtml(med.evidencia) +
      (med.placarData ? ' <span class="kpi-sub">(placar de ' + escHtml(med.placarData) + ')</span>' : '') + '</p>';
    if (med.proximoPortao) bh += '<p class="nivel-linha"><strong>Para consolidar o próximo nível:</strong> ' + escHtml(med.proximoPortao) + '</p>';
    if (med.meta) {
      const pctW = Math.min(100, Math.max(0, med.meta.pct));
      bh += '<div class="alloc-row" style="margin-top:14px"><div class="alloc-head"><span class="alloc-name">Meta de ' + C.fmtBRL0(med.meta.goal) + '</span>' +
        '<span class="alloc-val">' + C.fmtBRL0(med.meta.invested) + ' · ' + C.fmtPctPlain(med.meta.pct) + ' da meta</span></div>' +
        '<div class="meta-track"><div class="meta-fill" style="width:' + pctW.toFixed(1) + '%"></div></div></div>' +
        '<p class="fineprint">Patrimônio investido lido do Meu IR' + (med.patrimonioLidoEm ? ' em ' + fmtDateShort(med.patrimonioLidoEm) : '') +
        '. Na meta, a renda passiva de referência é ~5% ao ano (≈ R$ 8.333/mês) — referência de planejamento, não promessa. ¥ da reserva continua separado.</p>';
    } else {
      bh += '<p class="fineprint" style="margin-top:12px">Meta de R$ 2.000.000: patrimônio ainda não lido — configure a ponte do Meu IR em ☰ Mais → ⚙️ Conexões. Sem leitura, nenhum % é inventado.</p>';
    }
    bh += '</div>';
    const inv = p.brl.invest;
    if (irData && inv) {
      bh += '<div class="glass-card kpi-card"><div class="kpi-label">📊 Investimentos · carteira a custo (R$)</div>' +
        '<div class="kpi-value' + mCls(inv.cost, 'total') + '">' + C.fmtBRL(inv.cost) + '</div>' +
        '<div class="kpi-sub">' + inv.nAssets + ' ativos' +
        (inv.market != null
          ? ' · a mercado ≈ <span class="' + C.moneyClass(inv.market, 'total') + '">' + C.fmtBRL(inv.market) + '</span>' + (inv.marketDate ? ' (cotações de ' + fmtDateShort(inv.marketDate) + ')' : '')
          : ' · sem cotação completa p/ mercado') +
        ' · proventos 12 meses ' + C.fmtBRL(inv.prov12) + '</div></div>';
      let rows = '';
      if (inv.growthPct != null) rows += '<div class="bill-row"><span class="bill-name">Capital investido · 31/dez/' + (Number(p.year) - 1) + ' → hoje</span><span class="bill-meta">' + C.fmtBRL0(inv.costPrevDec) + ' → ' + C.fmtBRL0(inv.cost) + ' · ' + C.fmtPct(inv.growthPct) + '</span></div>';
      inv.provByYear.slice(0, 4).forEach((y) => {
        rows += '<div class="bill-row"><span class="bill-name">Proventos ' + y.year + (y.partial ? ' (parcial · ' + y.months + ' meses)' : '') + '</span><span class="bill-meta">' + C.fmtBRL(y.total) + (y.varPct != null ? ' · ' + C.fmtPct(y.varPct) + ' vs ' + (Number(y.year) - 1) : '') + '</span></div>';
      });
      if (rows) bh += '<div class="glass-card"><h3 class="card-title">📈 Crescimento · ano contra ano (R$)</h3>' + rows + '</div>';
    } else bh += vidaNotice('📊 Meu IR · Investimentos', irSt, 'Meu IR');
    const ven = p.brl.vendas;
    if (venData && ven) {
      if (ven.empty) {
        bh += '<div class="glass-card"><h3 class="card-title">💰 Vendas</h3><p class="chart-empty">Sem vendas registradas ainda. Quando a primeira venda entrar no app Vendas, bruto, taxas, líquido e lucro aparecem aqui — sem abrir outro app.</p></div>';
      } else if (ven.hasResumo && ven.mes) {
        bh += '<div class="glass-card"><h3 class="card-title">💰 Vendas (R$)</h3><p class="fineprint top">' + vendasPeriodoTexto(ven) + ' — resumo pronto do app Vendas, a Central não recorta.</p>' +
          '<div class="bill-row"><span class="bill-name">Bruto do período · ' + ven.mes.qtd + (ven.mes.qtd === 1 ? ' venda' : ' vendas') + '</span><span class="bill-meta">' + C.fmtBRL(ven.mes.bruto) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Taxas da plataforma (período)</span><span class="bill-meta' + mCls(ven.taxasMes, 'out') + '">' + C.fmtBRL(ven.taxasMes) + pctDe(ven.taxasMes, ven.mes.bruto) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Líquido da plataforma (período)</span><span class="bill-meta' + mCls(ven.mes.liquido, 'total') + '">' + C.fmtBRL(ven.mes.liquido) + pctDe(ven.mes.liquido, ven.mes.bruto) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Lucro do período (após reserva)</span><span class="bill-meta' + mCls(ven.mes.lucro, 'total') + '">' + C.fmtBRL(ven.mes.lucro) + pctDe(ven.mes.lucro, ven.mes.bruto) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Total geral · ' + ven.totais.qtd + (ven.totais.qtd === 1 ? ' venda' : ' vendas') + '</span><span class="bill-meta">bruto ' + C.fmtBRL(ven.totais.bruto) + ' · lucro ' + C.fmtBRL(ven.totais.lucro) + '</span></div></div>';
      } else {
        bh += '<div class="glass-card"><h3 class="card-title">💰 Vendas (R$)</h3><div class="bill-row"><span class="bill-name">Bruto total · ' + ven.qtdTotal + (ven.qtdTotal === 1 ? ' venda' : ' vendas') + '</span><span class="bill-meta">' + C.fmtBRL(ven.brutoTotal) + '</span></div><p class="fineprint">O detalhamento (taxas, líquido e lucro) vem do resumo que o app Vendas calcula.</p></div>';
      }
    } else bh += vidaNotice('💰 Vendas', venSt, 'Vendas');
    const compsVida = loadComprovantes();
    if (compsVida.length) {
      const mesAtual = compsVida.filter((c) => C.periodKeyOf(c.pagoEm, cycleCloseDay()) === p.ym);
      const totMes = mesAtual.reduce((s, c) => s + (Number(c.valorBrl) || 0), 0);
      bh += '<div class="glass-card"><h3 class="card-title">🧾 Comprovantes do Brasil (R$)</h3>' +
        '<div class="bill-row"><span class="bill-name">Contas pagas · ' + periodoTexto() + '</span><span class="bill-meta' + mCls(totMes, 'out') + '">' + C.fmtBRL(totMes) + ' · ' + mesAtual.length + (mesAtual.length === 1 ? ' comprovante' : ' comprovantes') + '</span></div>' +
        '<div class="bill-row"><span class="bill-name">Guardados no total</span><span class="bill-meta">' + compsVida.length + (compsVida.length === 1 ? ' comprovante' : ' comprovantes') + '</span></div>' +
        '<p class="fineprint">Pagamentos das contas do Brasil guardados como evidência na folha do Checklist. R$ separado dos ¥, como sempre.</p></div>';
    }
    brlBox.innerHTML = bh || '<div class="glass-card"><p class="chart-empty">Sem dados do Brasil ainda — configure as pontes em ☰ Mais → ⚙️ Conexões.</p></div>';

    brlBox.querySelectorAll('[data-nivel]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const n = med.niveis.find((x) => x.id === chip.getAttribute('data-nivel'));
        const defEl = $('nivelDef');
        if (n && defEl) defEl.textContent = n.nome + ' — ' + n.def;
        brlBox.querySelectorAll('[data-nivel]').forEach((c) => c.classList.toggle('selecionado', c === chip));
      });
    });
    /* ----- v3.0.0: a árvore é CLEAN — nenhum número aparece na
       tela inicial. Os estados que as pills mostravam viram SINAIS
       na árvore, com os MESMOS números por trás (nenhum cálculo
       novo): o coração (este painel) aperta (pulso vermelho)
       quando a sobra do mês é negativa, e a faísca da Liberdade
       brilha mais forte conforme o % da meta sobe. Os valores —
       sobra %, saldo do mês, líquido — continuam todos dentro das
       folhas, intactos. ----- */
    const coracao = document.querySelector('.tree-heart');
    if (coracao) coracao.classList.toggle('sobra-neg', m.sobraPct != null && m.sobraPct < 0);
    const faisca = document.querySelector('.tree-spark-glow');
    if (faisca) {
      const pctMeta = p.meta && isFinite(p.meta.pct) ? Math.max(0, Math.min(100, p.meta.pct)) : 0;
      faisca.style.opacity = String(0.45 + (pctMeta / 100) * 0.55);
    }
    /* ----- a folha do Salário ganha a composição do mês
       (líquido − recibos − contas = saldo do mês): é o MESMO
       m.sobra do painel, nenhum cálculo novo. ----- */
    const salBox = $('salSaldoBox');
    if (salBox) {
      if (m.sobra != null && m.out) {
        let rows = '<div class="bill-row"><span class="bill-name">Líquido · ' + m.periodoLabel + '</span><span class="bill-meta">' + C.fmtJPY(m.net) + '</span></div>';
        if (m.out.nRec > 0 || m.out.nCon === 0) rows += '<div class="bill-row"><span class="bill-name">− Recibos</span><span class="bill-meta' + mCls(m.out.recibos, 'out') + '">' + C.fmtJPY(m.out.recibos) + pctDe(m.out.recibos, m.net) + '</span></div>';
        if (m.out.nCon > 0) rows += '<div class="bill-row"><span class="bill-name">− Contas</span><span class="bill-meta' + mCls(m.out.contas, 'out') + '">' + C.fmtJPY(m.out.contas) + pctDe(m.out.contas, m.net) + '</span></div>';
        rows += '<div class="bill-row total"><span class="bill-name">= Saldo · ' + m.periodoLabel + '</span><span class="bill-meta' + mCls(m.sobra, 'total') + '">' + C.fmtJPY(m.sobra) + pctDe(m.sobra, m.net) + '</span></div>';
        salBox.innerHTML = rows;
      } else salBox.innerHTML = '';
    }
    renderRedistribuicao();
  }

  /* ---------- Remessas (diário local + ponte Wise) ----------
     A lista e os totais são SEMPRE o conjunto juntado e sem
     duplicar (SalroCalc.mergeRemessas): transferências concluídas
     da Wise (automáticas, só leitura, marcadas "Wise") + anotações
     manuais do diário. Sem a ponte configurada, é só o diário —
     comportamento de sempre. */
  function loadRemessas() {
    const v = store.get(LS.remessas, []);
    return Array.isArray(v) ? v.filter((r) => r && r.date && isFinite(Number(r.jpy)) && isFinite(Number(r.brl))) : [];
  }
  function loadWiseTransfers() {
    const c = store.get(LS.cacheWise, null);
    return c && Array.isArray(c.transfers) ? c.transfers : [];
  }
  /* Extrato completo da Wise (ponte v2): null = camada desligada
     (ponte antiga ou token sem escopo); lista = camada ligada. */
  function loadWiseActivities() {
    const c = store.get(LS.cacheWise, null);
    return c && Array.isArray(c.activities) ? c.activities : null;
  }
  function mergedRemessas() {
    return SalroCalc.mergeRemessas(loadRemessas(), loadWiseTransfers(), loadWiseActivities());
  }
  function wiseDebitoAtual(ym) {
    return SalroCalc.wiseDebitoMes(loadWiseTransfers(), loadWiseActivities(), ym, cycleCloseDay());
  }
  function saveRemessas(list) { ownSave('remessas', list); renderRemessas(); renderHoje(); renderVida(); }
  function fmtJpyCompact(v) {
    if (v >= 10000) return '¥ ' + Math.round(v / 1000).toLocaleString('pt-BR') + ' mil';
    return SalroCalc.fmtJPY(v);
  }
  function renderRemessas() {
    const ul = $('remList'), box = $('remResumo'), pill = $('hubNodeRemessasValue');
    if (!ul || !box) return;
    const merged = mergedRemessas();
    const list = merged.list;
    /* Diário classificado do extrato (ponte v2): adição, gasto e
       taxa aparecem na lista; os envios já estão na lista de
       remessas (fonte exata, com o R$), então não repetem aqui. */
    const acts = SalroCalc.wiseActivities(loadWiseActivities())
      .filter((a) => a.kind === 'adicao' || a.kind === 'gasto' || a.kind === 'taxa');
    if (!list.length && !acts.length) {
      box.innerHTML = '<p class="chart-empty">Nenhuma remessa anotada ainda.</p>';
      ul.innerHTML = '';
      setHubText(pill, '—');
      renderRedistribuicao();
      return;
    }
    const tj = merged.totalJpy, tb = merged.totalBrl;
    const taxa = tj > 0 ? (tb / tj * 1000) : 0;
    const totAdicao = acts.filter((a) => a.kind === 'adicao').reduce((s, a) => s + a.jpy, 0);
    const totGasto = acts.filter((a) => a.kind === 'gasto').reduce((s, a) => s - a.jpy, 0);
    box.innerHTML =
      (list.length
        ? '<div class="bill-row"><span class="bill-name">Total enviado</span><span class="bill-meta">' + SalroCalc.fmtJPY(tj) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Total recebido</span><span class="bill-meta">' + SalroCalc.fmtBRL(tb) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Taxa média efetiva</span><span class="bill-meta">R$ ' + taxa.toFixed(2).replace('.', ',') + ' por ¥ 1.000</span></div>' +
          (merged.wiseCount > 0
            ? '<div class="bill-row"><span class="bill-name">↳ via Wise (automático)</span><span class="bill-meta">' + merged.wiseCount + (merged.wiseCount === 1 ? ' remessa' : ' remessas') + '</span></div>'
            : '')
        : '') +
      (totAdicao > 0
        ? '<div class="bill-row"><span class="bill-name">↳ dinheiro adicionado na Wise</span><span class="bill-meta">' + SalroCalc.fmtJPY(totAdicao) + '</span></div>'
        : '') +
      (totGasto > 0
        ? '<div class="bill-row"><span class="bill-name">↳ gasto online (Wise)</span><span class="bill-meta' + mCls(totGasto, 'out') + '">' + SalroCalc.fmtJPY(totGasto) + '</span></div>'
        : '');
    const rows = [];
    list.forEach((r) => rows.push({ date: r.date, rem: r }));
    acts.forEach((a) => rows.push({ date: a.date, act: a }));
    rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    ul.innerHTML = rows.map((row) => {
      if (row.rem) {
        const r = row.rem;
        const t = Number(r.jpy) > 0 ? (Number(r.brl) / Number(r.jpy) * 1000) : 0;
        return '<li class="check-item"><div class="check-body"><div class="check-text"></div>' +
          '<div class="check-due">' + SalroCalc.fmtJPY(r.jpy) + ' → ' + SalroCalc.fmtBRL(r.brl) + ' · R$ ' + t.toFixed(2).replace('.', ',') + '/¥1.000' + (r.source === 'wise' ? ' · Wise' : '') + '</div></div>' +
          (r.source === 'manual'
            ? '<button type="button" class="check-del" data-rem-del="' + r.id + '" aria-label="Apagar remessa">✕</button>'
            : '') + '</li>';
      }
      const a = row.act;
      if (a.kind === 'adicao') {
        return '<li class="check-item"><div class="check-body"><div class="check-text"></div>' +
          '<div class="check-due">' + SalroCalc.fmtJPY(a.jpy) + ' · dinheiro adicionado · Wise</div></div></li>';
      }
      const label = a.kind === 'taxa' ? 'taxa · Wise' : 'gasto online · Wise';
      const title = a.kind === 'gasto' && a.title ? ' · ' + escHtml(a.title) : '';
      return '<li class="check-item"><div class="check-body"><div class="check-text"></div>' +
        '<div class="check-due' + mCls(1, 'out') + '">' + SalroCalc.fmtJPY(Math.abs(a.jpy)) + ' · ' + label + title + '</div></div></li>';
    }).join('');
    ul.querySelectorAll('.check-item').forEach((li, i) => {
      li.querySelector('.check-text').textContent = fmtDateShort(rows[i].date);
    });
    setHubText(pill, list.length ? fmtJpyCompact(tj) : '—');
    renderRedistribuicao();
  }

  /* ---------- Comprovantes do Brasil (R$) ----------
     Guardados na Central (central-comprovantes; sobem pela
     ponte própria, v3.1.3, foto incluída): foto como evidência + os campos lidos do
     comprovante (favorecido, emissor, valor R$, vencimento,
     pago em). Ao guardar, se casar com um item aberto do
     checklist (SalroCalc.matchComprovante), o item é marcado
     como pago e o comprovante fica ligado a ele (checkId).
     R$ nunca mistura com ¥: os comprovantes só aparecem no
     bloco Brasil do Painel da Vida e na planilha deles. */
  function loadComprovantes() {
    const v = store.get(LS.comprovantes, []);
    return Array.isArray(v) ? v.filter((c) => c && isFinite(Number(c.valorBrl))) : [];
  }
  function saveComprovantes(list) { ownSave('comprovantes', list); renderComprovantes(); renderVida(); }
  function renderComprovantes() {
    const box = $('compList');
    if (!box) return;
    const list = loadComprovantes().slice()
      .sort((a, b) => (String(a.pagoEm || '') < String(b.pagoEm || '') ? 1 : String(a.pagoEm || '') > String(b.pagoEm || '') ? -1 : 0));
    if (!list.length) {
      box.innerHTML = '<p class="chart-empty">Nenhum comprovante guardado ainda.</p>';
      return;
    }
    box.innerHTML = '<ul class="check-list">' + list.map((c) =>
      '<li class="check-item">' +
      (c.photo ? '<img class="comp-thumb" src="' + c.photo + '" alt="Foto do comprovante">' : '') +
      '<div class="check-body"><div class="check-text"></div>' +
      '<div class="check-due">' + SalroCalc.fmtBRL(Number(c.valorBrl)) + ' · pago em ' + fmtDateShort(c.pagoEm) +
      (c.vencimento ? ' · venc. ' + fmtDateShort(c.vencimento) : '') +
      (c.checkId ? ' · ✓ marcado no checklist' : '') + '</div></div>' +
      '<button type="button" class="check-del" data-comp-del="' + c.id + '" aria-label="Apagar comprovante">✕</button></li>'
    ).join('') + '</ul>';
    box.querySelectorAll('.check-item').forEach((li, i) => {
      li.querySelector('.check-text').textContent = list[i].favorecido || list[i].emissor || 'Comprovante';
    });
  }
  function readCompForm() {
    return {
      favorecido: $('compFav').value.trim(),
      emissor: $('compEmissor').value.trim(),
      valorBrl: Number($('compValor').value) || null,
      vencimento: $('compVenc').value || null,
      pagoEm: $('compPago').value || null
    };
  }

  /* ---------- Banco (Yucho): estimativa por pessoa ----------
     Diário de saques em dinheiro (central-saques; sobe pela
     ponte própria, v3.1.3 — como o diário de remessas).
     Cada lançamento é de UMA pessoa, com a mesma identidade que
     o app Salário usa ('principal' ou o id do funcionário),
     porque as contas são separadas: o salário de cada um cai só
     na conta dele. A estimativa do mês de cada um = líquido dele
     no mês − saques dele no mês (SalroCalc.bancoEstimativa).
     O saldo do casal (líquido − saiu, no nó e no Painel) NÃO
     muda: é outra conta, a do mês da casa. A pill "banco ≈" do
     nó soma as estimativas das contas e só aparece quando há
     pelo menos um saque lançado no mês. */
  function loadSaques() {
    const v = store.get(LS.saques, []);
    return Array.isArray(v) ? v.filter((s) => s && typeof s.emp === 'string' && typeof s.date === 'string' && isFinite(Number(s.amount))) : [];
  }
  function saveSaques(list) { ownSave('saques', list); renderBanco(); }
  function renderBanco() {
    const box = $('salBancoBox'), pill = $('hubNodeSalarioBanco'), pillVal = $('hubNodeSalarioBancoValue');
    if (!box) return;
    const hidePill = () => { if (pill) { pill.setAttribute('hidden', ''); pill.style.display = 'none'; } setMoney(pillVal, null); };
    const st = lastEff && lastEff.sal;
    if (!st || st.status !== 'ok' || !st.resp || !st.resp.exists || !st.resp.data || !st.resp.data.data) {
      box.innerHTML = '<p class="chart-empty">Configure a ponte do Salário em ☰ Mais → ⚙️ Conexões para estimar o saldo de cada conta.</p>';
      hidePill();
      return;
    }
    const nowD = new Date();
    const ym = periodoAtual().key;
    const m = SalroCalc.msjMonthYm(st.resp.data.data, ym);
    if (!m.employees.length) {
      box.innerHTML = '<p class="chart-empty">Sem funcionários no backup do Salário.</p>';
      hidePill();
      return;
    }
    const todayIso = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
    const all = loadSaques();
    let totalEst = 0, anyEst = false, anySaque = false;
    box.innerHTML = m.employees.map((e) => {
      /* A conta Wise é só do principal: envios + adições do mês
         abatem SÓ da estimativa dele (wiseDebitoAtual); os demais
         passam 0 e não mudam. */
      const isPrincipal = e.id === 'principal';
      const deb = isPrincipal ? wiseDebitoAtual(ym) : { remessas: 0, adicoes: 0, total: 0, hasActs: false };
      const est = SalroCalc.bancoEstimativa(e.hasSnap ? e.net : null, all.filter((s) => s.emp === e.id), ym, deb.total, cycleCloseDay());
      if (est.estimativa != null) { totalEst += est.estimativa; anyEst = true; }
      if (est.nSaques > 0) anySaque = true;
      return '<div class="banco-person">' +
        '<div class="app-list-title">' + escHtml(e.name) + '</div>' +
        '<div class="bill-row"><span class="bill-name">Entrou (líquido · ' + periodoTexto() + ')</span><span class="bill-meta">' +
          (est.liquido != null ? SalroCalc.fmtJPY(est.liquido) : '— (sem cálculo no app)') + '</span></div>' +
        '<div class="bill-row"><span class="bill-name">Saques no período</span><span class="bill-meta' + mCls(est.totalSaques, 'out') + '">' +
          (est.nSaques > 0
            ? '−' + SalroCalc.fmtJPY(est.totalSaques) + ' · ' + est.nSaques + (est.nSaques === 1 ? ' lançamento' : ' lançamentos')
            : SalroCalc.fmtJPY(0)) + '</span></div>' +
        (deb.total > 0
          ? '<div class="bill-row"><span class="bill-name">Wise no período</span><span class="bill-meta' + mCls(deb.total, 'out') + '">−' + SalroCalc.fmtJPY(deb.total) + '</span></div>' +
            (deb.hasActs && deb.adicoes > 0
              ? '<div class="bill-row sub"><span class="bill-name">↳ envios ao Brasil</span><span class="bill-meta' + mCls(deb.remessas, 'out') + '">' + SalroCalc.fmtJPY(deb.remessas) + '</span></div>' +
                '<div class="bill-row sub"><span class="bill-name">↳ dinheiro adicionado</span><span class="bill-meta' + mCls(deb.adicoes, 'out') + '">' + SalroCalc.fmtJPY(deb.adicoes) + '</span></div>'
              : '')
          : '') +
        '<div class="bill-row total"><span class="bill-name">Estimativa na conta</span><span class="bill-meta' + mCls(est.estimativa, 'total') + '">' +
          (est.estimativa != null ? SalroCalc.fmtJPY(est.estimativa) : '—') + '</span></div>' +
        (est.saques.length
          ? '<ul class="check-list">' + est.saques.map((s) =>
              '<li class="check-item"><div class="check-body"><div class="check-text">' + fmtDateShort(s.date) + '</div>' +
              '<div class="check-due' + mCls(s.amount, 'out') + '">' + SalroCalc.fmtJPY(s.amount) + '</div></div>' +
              '<button type="button" class="check-del" data-saque-del="' + s.id + '" aria-label="Apagar saque">✕</button></li>').join('') + '</ul>'
          : '') +
        '<div class="conn-actions"><button type="button" class="btn-ghost" data-saque-open="' + escHtml(e.id) + '">+ Saque</button></div>' +
        '<form class="rem-form saque-form" data-saque-form="' + escHtml(e.id) + '" hidden>' +
          '<label class="conn-label">Data</label>' +
          '<input type="date" class="saque-date" value="' + todayIso + '" required>' +
          '<label class="conn-label">Valor (¥)</label>' +
          '<input type="number" class="saque-amount" inputmode="numeric" min="1" step="1" placeholder="ex.: 20000" required>' +
          '<div class="conn-actions"><button type="submit" class="btn-accent">Lançar saque</button></div>' +
        '</form></div>';
    }).join('');
    if (pill && pillVal) {
      if (anySaque && anyEst) {
        pillVal.textContent = 'banco ≈ ' + fmtJpyCompact(totalEst);
        /* a pill "banco ≈" é um saldo estimado → verde/vermelho */
        setMoney(pillVal, totalEst, 'total');
        pill.removeAttribute('hidden');
        pill.style.display = '';
      } else hidePill();
    }
  }

  /* ---------- Painéis (sheets) e menu lateral ---------- */
  /* C2 (v3.1.0): o fundo ganha a classe .on um quadro depois de
     aparecer, para a transição de opacidade (.26s, o ritmo da
     folha) acontecer; ao fechar, a classe sai e o hidden volta
     só no fim da transição. */
  let backdropTimer = null;
  function showBackdrop(on) {
    const b = $('backdrop');
    if (on) {
      if (backdropTimer) { clearTimeout(backdropTimer); backdropTimer = null; }
      b.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('on')));
    } else {
      b.classList.remove('on');
      if (backdropTimer) clearTimeout(backdropTimer);
      backdropTimer = setTimeout(() => { b.hidden = true; backdropTimer = null; }, 270);
    }
  }
  function openSheet(id) {
    const s = document.getElementById(id);
    if (!s) return;
    document.querySelectorAll('.sheet').forEach((x) => { x.classList.remove('open'); x.hidden = true; });
    s.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('open')));
    showBackdrop(true);
    document.body.classList.add('no-scroll');
  }
  function closeSheets() {
    document.querySelectorAll('.sheet.open').forEach((x) => x.classList.remove('open'));
    setTimeout(() => document.querySelectorAll('.sheet').forEach((x) => { x.hidden = true; }), 260);
    showBackdrop(false); document.body.classList.remove('no-scroll');
  }
  /* Abas embaixo (2026-12-20): Hoje, Vida, Apps, Mais — a gaveta
     morreu. Trocar de aba fecha qualquer folha aberta e volta ao
     topo da aba (toca, resolve, volta — sem rolagem infinita). */
  function gotoTab(nome, scrollToId) {
    document.querySelectorAll('.tab-page').forEach((p) => { p.hidden = p.id !== 'tab-' + nome; });
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const ativa = b.getAttribute('data-tab') === nome;
      b.classList.toggle('ativa', ativa);
      if (ativa) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    closeSheets();
    if (scrollToId) {
      const el = document.getElementById(scrollToId);
      if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 60);
    } else window.scrollTo(0, 0);
  }
  function openSheetAnchor(spec) {
    const [sheetId, anchor] = String(spec).split(':');
    openSheet(sheetId);
    if (anchor) setTimeout(() => {
      const el = document.getElementById(anchor);
      if (el) el.scrollIntoView({ block: 'start' });
    }, 340);
  }
  function wirePanels() {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.addEventListener('click', () => gotoTab(b.getAttribute('data-tab')));
    });
    document.querySelectorAll('[data-goto-tab]').forEach((b) => {
      b.addEventListener('click', () => gotoTab(b.getAttribute('data-goto-tab'), b.getAttribute('data-scroll-to')));
    });
    document.querySelectorAll('[data-open-sheet]').forEach((b) => {
      b.addEventListener('click', () => openSheet(b.getAttribute('data-open-sheet')));
    });
    document.querySelectorAll('[data-open-anchor]').forEach((b) => {
      b.addEventListener('click', () => openSheetAnchor(b.getAttribute('data-open-anchor')));
    });
    const maisSync = $('maisSync');
    if (maisSync) maisSync.addEventListener('click', () => syncAll(true));
    document.querySelectorAll('.sheet [data-close]').forEach((b) => b.addEventListener('click', closeSheets));
    $('backdrop').addEventListener('click', () => { closeSheets(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheets(); });
  }

  /* ---------- Hub: nós → painéis ---------- */
  function wireHub() {
    document.querySelectorAll('.hub-node').forEach((n) => {
      const go = () => {
        const alvo = n.getAttribute('data-target');
        if (alvo && alvo.indexOf('tab-') === 0) { gotoTab(alvo.slice(4)); return; }
        openSheet(alvo);
        /* esferas-atalho (faísca, Anuais) rolam a folha até o bloco */
        const anchor = n.getAttribute('data-anchor');
        if (anchor) setTimeout(() => {
          const el = document.getElementById(anchor);
          if (el) el.scrollIntoView({ block: 'start' });
        }, 340);
      };
      n.addEventListener('click', go);
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /* ---------- Inicialização ---------- */
  let inited = false;
  /* ---- Cartão do ciclo (⚙️ Configurações) ---- */
  function fillCycleForm() {
    const cs = $('cfgCycleStartDay'), cd = $('cfgCycleCloseDay');
    if (!cs || !cd) return;
    cs.value = cycleStartDay() || '';
    cd.value = cycleCloseDay() || '';
    renderCycleExample();
    const st = $('cfgCycleStatus');
    if (st) st.textContent = cycleCloseDay()
      ? 'Hoje vale o seu ciclo: começa dia ' + cycleStartDay() + ', fecha dia ' + cycleCloseDay() +
        ' — período de agora: ' + periodoAtual().label + '.'
      : 'Hoje vale o mês do calendário (dia 1 ao último dia) — período de agora: ' + periodoAtual().label + '.';
  }
  function renderCycleExample(source) {
    const el = $('cfgCycleExample'), cs = $('cfgCycleStartDay'), cd = $('cfgCycleCloseDay');
    if (!el || !cs || !cd) return;
    if (source === 'start') {
      const sv = parseInt(cs.value, 10);
      if (sv >= 1 && sv <= 31) cd.value = SalroCalc.cycleCloseDayForStart(sv);
      else if (!String(cs.value).trim()) cd.value = '';
    } else if (source === 'close') {
      const cv = parseInt(cd.value, 10);
      if (cv >= 1 && cv <= 31) cs.value = SalroCalc.cycleStartDayForClose(cv);
      else if (!String(cd.value).trim()) cs.value = '';
    }
    const v = parseInt(cd.value, 10);
    if (!(v >= 1 && v <= 31)) {
      el.textContent = 'Sem dias escolhidos: vale o mês do calendário, do dia 1 ao último dia do mês.';
      return;
    }
    const d = new Date();
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const per = SalroCalc.periodOfDate(iso, v);
    const MESES_N = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    el.textContent = 'Exemplo: começando no dia ' + SalroCalc.cycleStartDayForClose(v) +
      ' e fechando no dia ' + v + ', o período de agora vai de ' +
      (+per.start.slice(8, 10)) + ' de ' + MESES_N[+per.start.slice(5, 7) - 1] +
      ' a ' + (+per.end.slice(8, 10)) + ' de ' + MESES_N[+per.end.slice(5, 7) - 1] +
      '. Um lançamento do dia de início já entra no período novo.';
  }
  function setCycleCloseDay(v) {
    if (v) {
      store.setRaw(LS.cycleCloseDay, String(v));
      store.setRaw(LS.cycleStartDay, String(SalroCalc.cycleStartDayForClose(v)));
    } else {
      try { localStorage.removeItem(LS.cycleCloseDay); localStorage.removeItem(LS.cycleStartDay); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
    }
    fillCycleForm();
    renderAll(lastEff || { sal: cachedState(LS.cacheSal), ir: cachedState(LS.cacheIr), rec: cachedState(LS.cacheRec), ven: cachedState(LS.cacheVen) });
    const st = $('cfgCycleStatus');
    if (st) st.textContent = (v
      ? '✔️ Seu mês: começa dia ' + SalroCalc.cycleStartDayForClose(v) + ', fecha dia ' + v + ' — os totais agora somam nesse período (' + periodoAtual().label + ').'
      : '✔️ Voltou pro mês do calendário (dia 1 ao último dia) — período de agora: ' + periodoAtual().label + '.');
  }
  function wireCycleCard() {
    const cs = $('cfgCycleStartDay'), cd = $('cfgCycleCloseDay');
    if (!cs || !cd) return;
    cs.addEventListener('input', () => renderCycleExample('start'));
    cd.addEventListener('input', () => renderCycleExample('close'));
    const save = $('cfgSaveCycle'), clear = $('cfgClearCycle');
    if (save) save.addEventListener('click', () => {
      const rawStart = String(cs.value || '').trim(), rawClose = String(cd.value || '').trim();
      if (!rawStart && !rawClose) { setCycleCloseDay(null); return; }
      const sv = parseInt(rawStart, 10), v = parseInt(rawClose, 10);
      const okStart = sv >= 1 && sv <= 31 && String(sv) === rawStart.replace(/^0+/, '');
      const okClose = v >= 1 && v <= 31 && String(v) === rawClose.replace(/^0+/, '');
      if ((rawStart && !okStart) || (rawClose && !okClose)) {
        window.alert('Digite dias de 1 a 31 — ou deixe vazio pro mês do calendário.');
        return;
      }
      if (okStart && okClose && SalroCalc.cycleCloseDayForStart(sv) !== v) {
        window.alert('O início é o dia seguinte ao fechamento (ex.: começa 26, fecha 25). Ajuste um dos dois.');
        return;
      }
      setCycleCloseDay(okClose ? v : SalroCalc.cycleCloseDayForStart(sv));
    });
    if (clear) clear.addEventListener('click', () => setCycleCloseDay(null));
    fillCycleForm();
  }
  function init() {
    if (inited) return;
    inited = true;
    /* v3.1.0: com a trava configurada, o app só arranca depois do
       destravamento — nada é renderizado antes (D1/D4). */
    SalroLock.gate(startApp);
  }
  function startApp() {
    $('todayLine').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    wireHub();
    wirePanels();
    wireCycleCard();
    SalroLock.refreshSettingsUI();
    renderChecklist();

    // conexões: preencher e salvar
    $('connSalarioUrl').value = store.getRaw(LS.salUrl, '');
    $('connSalarioKey').value = store.getRaw(LS.salKey, '');
    $('connIrUrl').value = store.getRaw(LS.irUrl, '');
    $('connIrKey').value = store.getRaw(LS.irKey, '');
    $('connRecibosUrl').value = store.getRaw(LS.recUrl, '');
    $('connRecibosKey').value = store.getRaw(LS.recKey, '');
    $('connVendasUrl').value = store.getRaw(LS.venUrl, '');
    $('connVendasKey').value = store.getRaw(LS.venKey, '');
    $('connWiseUrl').value = store.getRaw(LS.wiseUrl, '');
    $('connWiseKey').value = store.getRaw(LS.wiseKey, '');
    $('connCentralUrl').value = store.getRaw(LS.cenUrl, '');
    $('connCentralKey').value = store.getRaw(LS.cenKey, '');
    $('connSave').addEventListener('click', () => {
      store.setRaw(LS.salUrl, $('connSalarioUrl').value.trim());
      store.setRaw(LS.salKey, $('connSalarioKey').value.trim());
      store.setRaw(LS.irUrl, $('connIrUrl').value.trim());
      store.setRaw(LS.irKey, $('connIrKey').value.trim());
      store.setRaw(LS.recUrl, $('connRecibosUrl').value.trim());
      store.setRaw(LS.recKey, $('connRecibosKey').value.trim());
      store.setRaw(LS.venUrl, $('connVendasUrl').value.trim());
      store.setRaw(LS.venKey, $('connVendasKey').value.trim());
      store.setRaw(LS.wiseUrl, $('connWiseUrl').value.trim());
      store.setRaw(LS.wiseKey, $('connWiseKey').value.trim());
      store.setRaw(LS.cenUrl, $('connCentralUrl').value.trim());
      store.setRaw(LS.cenKey, $('connCentralKey').value.trim());
      if (isDemo()) store.setRaw(LS.demo, '');
      $('connStatus').textContent = 'Conexões salvas. Sincronizando…';
      refreshLinkStates();
      syncAll(true);
    });
    $('syncNow').addEventListener('click', () => syncAll(true));

    // Salro Link: gerar e copiar o texto de conexão de cada app
    function refreshLinkStates() {
      Object.keys(SalroCalc.LINK_APPS).forEach((k) => {
        const el = document.querySelector('[data-link-state="' + k + '"]');
        if (!el) return;
        const ok = !!(store.getRaw(CONN_KEYS[k].url, '') && store.getRaw(CONN_KEYS[k].key, ''));
        el.textContent = ok ? 'ponte configurada ✔' : 'configure a ponte acima primeiro';
        el.classList.toggle('ok', ok);
      });
    }
    function copyText(text, doneMsg) {
      const status = $('linkStatus');
      const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); status.textContent = doneMsg; }
        catch (e) { status.textContent = 'Não consegui copiar automaticamente — segure o texto e copie manualmente.'; }
        ta.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => { status.textContent = doneMsg; }, fallback);
      } else fallback();
    }
    const linkCard = $('linkCard');
    if (linkCard) {
      linkCard.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-link-copy]');
        if (!btn) return;
        const k = btn.getAttribute('data-link-copy');
        const url = store.getRaw(CONN_KEYS[k].url, '');
        const key = store.getRaw(CONN_KEYS[k].key, '');
        if (!url || !key) {
          $('linkStatus').textContent = 'Configure a ponte desse app aqui em cima (link + chave) e salve as conexões primeiro.';
          return;
        }
        copyText(SalroCalc.linkPrompt(k, url, key), 'Texto de conexão do ' + SalroCalc.LINK_APPS[k].nome + ' copiado ✔ Agora é só colar numa conversa com o seu Muse.');
      });
    }
    refreshLinkStates();
    $('demoToggle').addEventListener('click', () => {
      store.setRaw(LS.demo, isDemo() ? '' : '1');
      syncAll(false);
    });

    // checklist: adicionar / alternar / apagar / exportar / importar
    $('checkForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('checkText').value.trim();
      if (!text) return;
      const items = loadChecklist();
      items.push({ id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 999), text, due: $('checkDue').value || null, done: false });
      saveChecklist(items);
      $('checkText').value = ''; $('checkDue').value = '';
    });
    $('checkList').addEventListener('click', (e) => {
      const items = loadChecklist();
      const delBtn = e.target.closest('[data-act="del"]');
      if (delBtn) {
        const it = items.find((i) => i.id === delBtn.getAttribute('data-id'));
        // ação destrutiva pede fricção: confirma antes de apagar
        if (it && window.confirm('Apagar o item "' + it.text + '" do checklist?')) {
          saveChecklist(items.filter((i) => i.id !== it.id));
        }
        return;
      }
      const box = e.target.closest('[data-act="toggle"]');
      if (box) {
        const it = items.find((i) => i.id === box.getAttribute('data-id'));
        if (it) { it.done = box.checked; saveChecklist(items); }
        return;
      }
      /* Regra da casa (checkbox): o TEXTO do item também é tocável —
         tocar em qualquer parte da linha alterna o feito. */
      const body = e.target.closest('.check-body');
      if (body) {
        const li = body.closest('.check-item');
        const boxEl = li && li.querySelector('[data-act="toggle"]');
        const it = boxEl && items.find((i) => i.id === boxEl.getAttribute('data-id'));
        if (it) { it.done = !it.done; saveChecklist(items); }
      }
    });
    $('checkExport').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ app: 'salro-central', kind: 'checklist', items: loadChecklist() }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'salro-central-checklist.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('checkImport').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const parsed = JSON.parse(rd.result);
          const incoming = Array.isArray(parsed) ? parsed : parsed.items;
          if (!Array.isArray(incoming)) throw new Error('formato');
          const items = loadChecklist();
          const byId = {};
          items.forEach((i) => { byId[i.id] = i; });
          incoming.forEach((i) => {
            if (i && i.id && typeof i.text === 'string') {
              byId[i.id] = { id: i.id, text: i.text, due: i.due || null, done: !!i.done };
            }
          });
          saveChecklist(Object.values(byId));
          $('connStatus').textContent = 'Checklist importada (itens juntados, nada foi apagado).';
        } catch (err) { $('connStatus').innerHTML = '<span class="err">Não consegui importar esse arquivo.</span>'; }
        e.target.value = '';
      };
      rd.readAsText(f);
    });

    // remessas: anotar / apagar
    const nowD = new Date();
    $('remDate').value = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
    renderRemessas();
    $('remForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const date = $('remDate').value;
      const jpy = Number($('remJpy').value);
      const brl = Number($('remBrl').value);
      if (!date || !(jpy > 0) || !(brl >= 0)) return;
      const list = loadRemessas();
      list.push({ id: 'r' + Date.now().toString(36) + Math.floor(Math.random() * 999), date, jpy, brl });
      saveRemessas(list);
      $('remJpy').value = ''; $('remBrl').value = '';
    });
    $('remList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rem-del]');
      if (!b) return;
      // ação destrutiva pede fricção: confirma antes de apagar
      if (!window.confirm('Apagar esta anotação de remessa?')) return;
      saveRemessas(loadRemessas().filter((r) => r.id !== b.getAttribute('data-rem-del')));
    });

    // comprovantes do Brasil: foto (evidência) + leitura do texto
    // colado + guardar casando com o checklist
    let compPhotoData = null;
    const compForm = $('compForm');
    if (compForm) {
      renderComprovantes();
      const todayC = new Date();
      $('compPago').value = todayC.getFullYear() + '-' + String(todayC.getMonth() + 1).padStart(2, '0') + '-' + String(todayC.getDate()).padStart(2, '0');
      $('compPhoto').addEventListener('change', (e) => {
        const f = e.target.files[0];
        compPhotoData = null;
        if (!f) return;
        const img = new Image();
        const url = URL.createObjectURL(f);
        img.onload = () => {
          const sc = Math.min(1, 900 / Math.max(img.width || 1, img.height || 1));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * sc));
          cv.height = Math.max(1, Math.round(img.height * sc));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          compPhotoData = cv.toDataURL('image/jpeg', 0.72);
          URL.revokeObjectURL(url);
          $('compStatus').textContent = 'Foto anexada como evidência ✔';
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          $('compStatus').textContent = 'Não consegui anexar essa foto — o comprovante pode ser guardado sem ela.';
        };
        img.src = url;
      });
      const refreshCompMatch = () => {
        const p = readCompForm();
        const m = (p.valorBrl != null || p.favorecido) ? SalroCalc.matchComprovante(p, loadChecklist()) : null;
        const el = $('compMatch');
        if (m) {
          el.innerHTML = 'Casa com o item do checklist: <strong></strong> (' + m.reasons.join(' · ') + ') — ao guardar, ele será marcado como pago.';
          el.querySelector('strong').textContent = m.text;
        } else el.textContent = '';
        return m;
      };
      $('compText').addEventListener('change', () => {
        const p = SalroCalc.parseComprovanteText($('compText').value);
        if (p.favorecido) $('compFav').value = p.favorecido;
        if (p.emissor) $('compEmissor').value = p.emissor;
        if (p.valorBrl != null) $('compValor').value = p.valorBrl;
        if (p.vencimento) $('compVenc').value = p.vencimento;
        if (p.pagoEm) $('compPago').value = p.pagoEm;
        $('compStatus').textContent = 'Campos preenchidos pela leitura — confira antes de guardar.';
        refreshCompMatch();
      });
      ['compFav', 'compEmissor', 'compVenc', 'compPago'].forEach((id) => $(id).addEventListener('change', refreshCompMatch));
      compForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const p = readCompForm();
        if (!(p.valorBrl > 0) || !p.pagoEm) {
          $('compStatus').textContent = 'Preencha pelo menos o valor (R$) e a data do pagamento.';
          return;
        }
        const m = SalroCalc.matchComprovante(p, loadChecklist());
        const list = loadComprovantes();
        list.push({
          id: 'cp' + Date.now().toString(36) + Math.floor(Math.random() * 999),
          favorecido: p.favorecido, emissor: p.emissor, valorBrl: p.valorBrl,
          vencimento: p.vencimento || null, pagoEm: p.pagoEm,
          photo: compPhotoData, checkId: m ? m.id : null, createdAt: Date.now()
        });
        saveComprovantes(list);
        if (m) {
          const items = loadChecklist();
          const it = items.find((i) => i.id === m.id);
          if (it && !it.done) { it.done = true; saveChecklist(items); }
        }
        compPhotoData = null;
        compForm.reset();
        $('compMatch').textContent = '';
        $('compStatus').textContent = m
          ? 'Comprovante guardado e o item do checklist foi marcado como pago ✔'
          : 'Comprovante guardado ✔ (não casou com nenhum item aberto do checklist)';
      });
      $('compList').addEventListener('click', (e) => {
        const b = e.target.closest('[data-comp-del]');
        if (!b) return;
        if (!window.confirm('Apagar este comprovante?')) return;
        saveComprovantes(loadComprovantes().filter((c) => c.id !== b.getAttribute('data-comp-del')));
      });
    }

    // anuais previstas: adicionar / editar / excluir (a lista e o
    // formulário moram na folha do Painel da Vida)
    const anuaisForm = $('anuaisForm');
    if (anuaisForm) {
      renderAnuais();
      const resetAnuaisForm = () => {
        anuaisForm.reset();
        $('anuaisEditId').value = '';
        $('anuaisSubmit').textContent = 'Adicionar anual';
        $('anuaisCancelEdit').hidden = true;
      };
      anuaisForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = $('anuaisName').value.trim();
        const amountYear = Math.round(Number($('anuaisAmount').value));
        const dmVal = $('anuaisMonth').value;
        const dueMonth = dmVal ? Number(dmVal) : null;
        const note = $('anuaisNote').value.trim();
        if (!name || !(amountYear > 0)) {
          $('anuaisStatus').textContent = 'Preencha o nome e o valor do ano (¥).';
          return;
        }
        const list = loadAnuais();
        const editId = $('anuaisEditId').value;
        const alvo = editId ? list.find((a) => a.id === editId) : null;
        if (alvo) {
          alvo.name = name; alvo.amountYear = amountYear; alvo.dueMonth = dueMonth; alvo.note = note;
          $('anuaisStatus').textContent = 'Despesa anual atualizada ✔ (valor estimado — a provisão do Painel já usa o novo valor)';
        } else {
          list.push({
            id: 'a' + Date.now().toString(36) + Math.floor(Math.random() * 999),
            name, amountYear, dueMonth, note
          });
          $('anuaisStatus').textContent = 'Despesa anual adicionada ✔ (valor estimado — a provisão já entrou no Painel)';
        }
        saveAnuais(list);
        resetAnuaisForm();
      });
      $('anuaisCancelEdit').addEventListener('click', resetAnuaisForm);
      $('anuaisList').addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-anual-edit]');
        if (editBtn) {
          const it = loadAnuais().find((a) => a.id === editBtn.getAttribute('data-anual-edit'));
          if (!it) return;
          $('anuaisEditId').value = it.id;
          $('anuaisName').value = it.name;
          $('anuaisAmount').value = it.amountYear;
          $('anuaisMonth').value = it.dueMonth ? String(it.dueMonth) : '';
          $('anuaisNote').value = it.note || '';
          $('anuaisSubmit').textContent = 'Salvar alterações';
          $('anuaisCancelEdit').hidden = false;
          $('anuaisStatus').textContent = 'Editando "' + it.name + '" — altere os campos e toque em Salvar alterações.';
          $('anuaisName').focus();
          return;
        }
        const delBtn = e.target.closest('[data-anual-del]');
        if (delBtn) {
          const it = loadAnuais().find((a) => a.id === delBtn.getAttribute('data-anual-del'));
          if (!it) return;
          // ação destrutiva pede fricção: confirma antes de apagar
          if (!window.confirm('Excluir a despesa anual "' + it.name + '"? A provisão dela sai do Painel.')) return;
          if ($('anuaisEditId').value === it.id) resetAnuaisForm();
          saveAnuais(loadAnuais().filter((a) => a.id !== it.id));
          $('anuaisStatus').textContent = 'Despesa anual excluída ✔';
        }
      });
    }

    // Exportar Excel consolidado: gerado no aparelho, a partir
    // dos dados que a Central está lendo (¥ e R$ separados)
    const excelBtn = $('excelExport');
    if (excelBtn) {
      excelBtn.addEventListener('click', () => {
        const st = lastEff || {};
        const inner = (app) => {
          const s = st[app];
          return s && s.status === 'ok' && s.resp && s.resp.exists && s.resp.data ? s.resp.data : null;
        };
        const salData = inner('sal');
        const sheets = SalroCalc.excelData({
          salInner: salData && salData.data ? salData.data : null,
          recData: inner('rec'), irData: inner('ir'), venData: inner('ven'),
          remessas: mergedRemessas().list, comprovantes: loadComprovantes(),
          anuais: loadAnuais(), now: new Date(), cycleCloseDay: cycleCloseDay()
        });
        const bytes = SalroCalc.buildXlsx(sheets);
        const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'salro-central-' + new Date().toISOString().slice(0, 10) + '.xlsx';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        $('excelStatus').textContent = 'Planilha gerada com os dados atuais ✔';
      });
    }

    // banco: abrir o formulário, lançar e apagar saques (o conteúdo
    // do bloco é dinâmico — um formulário por pessoa —, então os
    // eventos são delegados no contêiner fixo)
    const bancoBox = $('salBancoBox');
    if (bancoBox) {
      bancoBox.addEventListener('click', (e) => {
        const open = e.target.closest('[data-saque-open]');
        if (open) {
          const f = bancoBox.querySelector('[data-saque-form="' + open.getAttribute('data-saque-open') + '"]');
          if (f) {
            f.hidden = !f.hidden;
            if (!f.hidden) { const a = f.querySelector('.saque-amount'); if (a) a.focus(); }
          }
          return;
        }
        const del = e.target.closest('[data-saque-del]');
        if (del) {
          // ação destrutiva pede fricção: confirma antes de apagar
          if (!window.confirm('Apagar este lançamento de saque?')) return;
          saveSaques(loadSaques().filter((s) => s.id !== del.getAttribute('data-saque-del')));
        }
      });
      bancoBox.addEventListener('submit', (e) => {
        const form = e.target.closest('[data-saque-form]');
        if (!form) return;
        e.preventDefault();
        const date = form.querySelector('.saque-date').value;
        const amount = Number(form.querySelector('.saque-amount').value);
        if (!date || !(amount > 0)) return;
        const list = loadSaques();
        list.push({
          id: 's' + Date.now().toString(36) + Math.floor(Math.random() * 999),
          emp: form.getAttribute('data-saque-form'), date, amount
        });
        saveSaques(list);
      });
    }

    // primeira pintura a partir do cache, depois sincroniza
    renderAll({ sal: cachedState(LS.cacheSal), ir: cachedState(LS.cacheIr), rec: cachedState(LS.cacheRec), ven: cachedState(LS.cacheVen) });
    syncAll(false);
    // auto-atualização ao voltar pro app (silenciosa, máx. 1×/min);
    // ao SAIR, a ponte própria tenta enviar o pendente na hora
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) maybeResync();
      else flushOwnPush();
    });
    window.addEventListener('focus', maybeResync);
    window.addEventListener('pagehide', flushOwnPush);
    window.addEventListener('online', () => { if (ownPending()) ownPushNow(false); });

    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {/* sem service worker: o app segue online do mesmo jeito */});
  }
  document.addEventListener('DOMContentLoaded', init);
})();
