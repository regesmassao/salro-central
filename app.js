'use strict';
/* Salro Central — dashboard pessoal.
   Lê SOMENTE os backups que os apps Salário, IR, Recibos e Vendas
   guardam no Drive (via as pontes Apps Script que o dono configura
   em ⚙️ Conexões) e as transferências da ponte Wise (só leitura).
   Link e chave das pontes ficam só no localStorage deste aparelho —
   nunca no código, nunca em exportações. Os apps continuam
   independentes; aqui é só leitura. */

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
  function recibosSummary(data, refDate) {
    const ym = ymOf(refDate);
    const todayIso = refDate.getFullYear() + '-' + pad2(refDate.getMonth() + 1) + '-' + pad2(refDate.getDate());
    const items = recItems(data);
    let monthTotal = 0, monthCount = 0;
    items.forEach((it) => {
      if (it.type === 'recibo' && it.date.slice(0, 7) === ym) { monthTotal += it.amount; monthCount++; }
    });
    const bills = items.filter((it) => it.type === 'conta' && !it.paid)
      .map((it) => {
        const due = it.dueDate || it.date || null;
        return { store: it.store, amount: it.amount, due, overdue: !!due && due < todayIso };
      })
      .sort((a, b) => String(a.due || '9999-99').localeCompare(String(b.due || '9999-99')));
    return {
      ym, monthTotal, monthCount,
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
      return {
        hasResumo: true,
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
  function recibosOut(data, ym) {
    const items = recItems(data);
    let recibos = 0, contas = 0, nRec = 0, nCon = 0;
    const contasList = [];
    items.forEach((it) => {
      if (it.type === 'recibo' && it.date.slice(0, 7) === ym) { recibos += it.amount; nRec++; }
      else if (it.type === 'conta' && (it.dueDate || it.date).slice(0, 7) === ym) {
        contas += it.amount; nCon++;
        contasList.push({ name: it.store || it.place || 'Conta', amount: it.amount, due: it.dueDate || null });
      }
    });
    return { recibos, contas, total: recibos + contas, nRec, nCon, contasList };
  }
  function recibosFirstYm(data) {
    let first = null;
    recItems(data).forEach((it) => {
      if (it.type !== 'recibo' && it.type !== 'conta') return;
      const ref = it.type === 'conta' ? (it.dueDate || it.date) : it.date;
      const m = (ref || '').slice(0, 7);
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
  function wiseRemessasMes(transfers, ym) {
    return wiseCompleted(transfers)
      .filter((t) => t.date.slice(0, 7) === ym)
      .reduce((s, t) => s + t.jpy, 0);
  }
  /* Dinheiro adicionado no mês (extrato): o top-up bancado pelo
     Yucho sai da conta dele igual a um envio. */
  function wiseAdicoesMes(activities, ym) {
    return wiseActivities(activities)
      .filter((a) => a.kind === 'adicao' && a.jpy > 0 && a.date.slice(0, 7) === ym)
      .reduce((s, a) => s + a.jpy, 0);
  }
  /* O que abate da estimativa do Banco dele no mês: envios +
     adições. Gasto online NÃO abate de novo (sai do saldo Wise,
     não do Yucho); taxa idem (já está dentro do valor do envio). */
  function wiseDebitoMes(transfers, activities, ym) {
    const remessas = wiseRemessasMes(transfers, ym);
    const adicoes = wiseAdicoesMes(activities, ym);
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
  function bancoEstimativa(liquidoPessoa, saquesPessoa, ym, wiseDebito) {
    const list = (Array.isArray(saquesPessoa) ? saquesPessoa : [])
      .filter((s) => s && typeof s.date === 'string' && s.date.slice(0, 7) === ym && isFinite(Number(s.amount)))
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
    const ym = ymOf(now);
    const year = ym.slice(0, 4);
    const salInner = (opts && opts.salInner) || null;
    const recData = (opts && opts.recData) || null;
    const irData = (opts && opts.irData) || null;
    const venData = (opts && opts.venData) || null;
    const remessas = (opts && Array.isArray(opts.remessas)) ? opts.remessas : [];
    const anuais = anuaisSummary(opts && opts.anuais);

    /* ---------- Bloco ¥ ---------- */
    const firstRecYm = recData ? recibosFirstYm(recData) : null;
    const monthOf = (m) => {
      const sal = salInner ? msjMonthYm(salInner, m) : null;
      const net = sal && sal.anySnap ? sal.totalNet : null;
      const gross = sal && sal.anySnap ? sal.totalGross : null;
      const out = (recData && firstRecYm && m >= firstRecYm) ? recibosOut(recData, m) : null;
      const saiu = out ? out.total : null;
      const sobra = net != null && saiu != null ? net - saiu : null;
      return {
        ym: m, label: ymLabel(m), gross, net,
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
      meta = { goal: 2000000, invested: s.totalCost, pct: s.totalCost > 0 ? (s.totalCost / 2000000) * 100 : 0 };
    }
    const ven = venData ? vendasSummary(venData) : null;
    const brl = {
      hasIr: !!irData, hasVen: !!venData, invest, meta,
      vendas: ven ? {
        hasResumo: !!ven.hasResumo,
        mes: ven.mes || null, totais: ven.totais || null,
        taxasMes: ven.mes ? ven.mes.bruto - ven.mes.liquido : null,
        qtdTotal: ven.totais ? ven.totais.qtd : (ven.qtdTotal || 0),
        brutoTotal: ven.totais ? ven.totais.bruto : (ven.brutoTotal || 0),
        empty: !((ven.totais && ven.totais.qtd) || (ven.mes && ven.mes.qtd) || ven.qtdTotal)
      } : null
    };
    return { ym, year, yen, brl };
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
    const salRows = [['Mês', 'Funcionário', 'Bruto (¥)', 'Líquido (¥)']];
    if (o.salInner) {
      for (let i = 11; i >= 0; i--) {
        const ym = ymShift(ymOf(now), -i);
        msjMonthYm(o.salInner, ym).employees.forEach((e) => {
          if (e.hasSnap) salRows.push([ymLabel(ym), e.name, e.gross, e.net]);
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
      venRows.push(['Mês', vs.mes.qtd, round2(vs.mes.bruto), round2(vs.mes.liquido), round2(vs.mes.lucro)]);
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

  return { ymOf, ymShift, ymLabel, fmtJPY, fmtBRL, fmtBRL0, fmtPct, fmtPctPlain, moneyClass, msjMonth, msjMonthYm, irSummary, irCostAt, irMarket, recibosSummary, recibosOut, recibosFirstYm, vendasSummary, painelVida, parseSafe, linkPrompt, LINK_APPS, wiseCompleted, mergeRemessas, bancoEstimativa, wiseActivities, wiseRemessasMes, wiseAdicoesMes, wiseDebitoMes, parseComprovanteText, matchComprovante, anuaisSummary, excelData, buildXlsx };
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
    cacheSal: 'central-cache-salario', cacheIr: 'central-cache-ir', cacheRec: 'central-cache-recibos',
    cacheVen: 'central-cache-vendas', cacheWise: 'central-wise',
    checklist: 'central-checklist', demo: 'central-demo', remessas: 'central-remessas',
    saques: 'central-saques', comprovantes: 'central-comprovantes',
    anuais: 'central-anuais', seedsAplicadas: 'central-seeds-aplicadas'
  };
  const store = {
    get(k, fb) { try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    getRaw(k, fb) { const v = localStorage.getItem(k); return v == null ? fb : v; },
    setRaw(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const isDemo = () => store.getRaw(LS.demo, '') === '1';
  const CONN_KEYS = {
    sal: { url: LS.salUrl, key: LS.salKey },
    ir: { url: LS.irUrl, key: LS.irKey },
    rec: { url: LS.recUrl, key: LS.recKey },
    ven: { url: LS.venUrl, key: LS.venKey },
    wise: { url: LS.wiseUrl, key: LS.wiseKey }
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

  /* ---------- Mapa-múndi: silhuetas simplificadas estilo tabuleiro
     (v2.6.6, pedido do Reges): continentes reconhecíveis com contorno
     leve e pontilhado interno; Brasil (contorno tan + nome) e Japão
     (arquipélago em cobre + nome) destacados — os únicos nomes no mapa,
     porque são os dois países que a Salro liga. Coordenadas no viewBox
     360×256, Atlântico no centro, como no mapa pontilhado original. */
  const LAND_POLYS = [
    // América do Norte (com a baía de Hudson e a Flórida) + América Central
    [[4, 48], [9, 31], [24, 23], [45, 19], [68, 23], [82, 29], [76, 42], [86, 47], [95, 41], [104, 45], [109, 52], [101, 57], [105, 64], [98, 71], [96, 78], [100, 84], [101, 89], [93, 85], [83, 86], [75, 90], [69, 97], [73, 103], [82, 108], [73, 104], [65, 95], [57, 86], [49, 76], [43, 65], [38, 55], [30, 46], [21, 50], [11, 51]],
    // Groenlândia
    [[96, 15], [112, 13], [119, 21], [109, 29], [96, 26]],
    // América do Sul (a "barriga" pra leste e o estreitamento pro sul)
    [[66, 108], [76, 104], [88, 106], [97, 110], [104, 116], [112, 121], [121, 128], [120, 136], [114, 146], [108, 156], [100, 166], [90, 175], [81, 184], [73, 192], [68, 180], [65, 162], [63, 143], [63, 126], [64, 116]],
    // Eurásia (Escandinávia, a península da Índia e o Sudeste Asiático)
    [[163, 74], [160, 64], [167, 57], [171, 51], [177, 45], [183, 39], [179, 29], [187, 20], [199, 18], [207, 24], [203, 34], [214, 24], [232, 18], [250, 21], [268, 14], [286, 19], [304, 14], [322, 17], [340, 20], [348, 26], [349, 36], [342, 46], [341, 54], [336, 64], [330, 74], [322, 80], [312, 88], [300, 96], [292, 106], [287, 116], [288, 127], [291, 134], [283, 118], [274, 105], [266, 100], [258, 112], [253, 127], [246, 112], [242, 99], [234, 93], [224, 96], [217, 86], [211, 77], [205, 72], [196, 70], [189, 73], [185, 65], [178, 63], [171, 67], [165, 71]],
    // Ilhas Britânicas
    [[159, 43], [165, 39], [168, 45], [164, 52], [158, 50]],
    // Itália (a bota)
    [[177, 60], [183, 63], [190, 71], [193, 76], [187, 75], [180, 67]],
    // África (a protuberância oeste, o chifre a leste, o afunilamento pro sul)
    [[164, 86], [178, 81], [198, 80], [213, 82], [217, 88], [223, 99], [233, 109], [235, 117], [226, 127], [218, 141], [211, 155], [205, 167], [197, 172], [189, 165], [183, 149], [179, 131], [175, 115], [166, 103], [158, 95], [161, 88]],
    // Madagascar
    [[221, 145], [227, 149], [225, 162], [219, 155]],
    // Indonésia: Sumatra, Bornéu, Java e Nova Guiné
    [[274, 123], [285, 131], [281, 136], [271, 127]],
    [[295, 127], [306, 125], [308, 134], [297, 136]],
    [[283, 140], [301, 139], [301, 144], [284, 144]],
    [[312, 131], [330, 133], [328, 140], [314, 138]],
    // Austrália + Tasmânia
    [[282, 152], [296, 147], [312, 149], [326, 153], [331, 163], [325, 176], [311, 183], [294, 181], [284, 171], [280, 160]],
    [[325, 187], [331, 186], [329, 192], [325, 191]]
  ];
  // Brasil: contorno do país por cima da América do Sul
  const BRAZIL_POLY = [[74, 112], [84, 109], [96, 112], [107, 116], [113, 120], [122, 127], [121, 135], [115, 145], [108, 156], [99, 164], [90, 171], [82, 165], [77, 153], [73, 141], [70, 130], [69, 120], [71, 115]];
  // Japão: as quatro ilhas principais em arco — Hokkaido, Honshu, Shikoku, Kyushu
  const JAPAN_POLYS = [
    [[333, 27], [343, 22], [353, 27], [350, 38], [339, 39], [332, 33]],
    [[353, 39], [344, 44], [335, 49], [327, 54], [321, 57], [322, 61], [325, 65], [330, 65], [334, 61], [331, 54], [340, 52], [347, 46], [354, 44]],
    [[324, 68], [331, 68], [331, 72], [324, 72]],
    [[312, 70], [320, 68], [323, 74], [319, 82], [311, 79]]
  ];
  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function polyPath(poly) {
    return 'M' + poly.map((p) => p[0] + ',' + p[1]).join(' L') + ' Z';
  }
  function buildWorld() {
    const g = $('worldDots');
    if (!g) return;
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      g.appendChild(el);
      return el;
    };
    // contornos dos continentes
    LAND_POLYS.forEach((p) => mk('path', { d: polyPath(p), 'class': 'land' }));
    // Brasil destacado por cima da América do Sul
    mk('path', { d: polyPath(BRAZIL_POLY), 'class': 'br' });
    // Japão destacado em cobre, a leste da Ásia
    JAPAN_POLYS.forEach((p) => mk('path', { d: polyPath(p), 'class': 'jp' }));
    // pontilhado discreto DENTRO das terras (a identidade pontilhada
    // continua) — fora das ilhas do Japão, que são cobre sólido
    for (let y = 5; y < 254; y += 4.6) {
      for (let x = 3; x < 358; x += 4.6) {
        if (LAND_POLYS.some((p) => pointInPoly(x, y, p)) && !JAPAN_POLYS.some((p) => pointInPoly(x, y, p))) {
          mk('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 1.05 });
        }
      }
    }
    // nomes: só os dois países que o app faz a ponte
    const brLabel = mk('text', { x: 95, y: 141, 'class': 'country-label' });
    brLabel.textContent = 'Brasil';
    const jpLabel = mk('text', { x: 356, y: 19, 'class': 'country-label jp-label' });
    jpLabel.textContent = 'Japão';
  }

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
      quotes: {}, histProventos: hp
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
    /* aqui o nó mostra o LÍQUIDO (entrada → cor padrão); quem
       colore o nó é o renderVida, quando troca o valor pelo
       SALDO do mês (total → verde/vermelho) */
    node.classList.remove('mneg', 'mpos');
    if (!state || state.status === 'none') {
      val.textContent = '—'; node.textContent = 'sem ponte';
      sub.textContent = 'Configure a ponte em ⚙️ Conexões para ver o resumo do mês.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'ponte não configurada';
      return;
    }
    if (state.status === 'error') {
      val.textContent = '—'; node.textContent = 'erro';
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ⚙️ Conexões.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'erro de leitura';
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    if (!resp.exists || !resp.data || !resp.data.data) {
      val.textContent = '—'; node.textContent = 'sem backup';
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Salário e envie um backup.';
      kpi.textContent = '—'; kpiSub.textContent = 'sem backup na nuvem';
      return;
    }
    const m = SalroCalc.msjMonth(resp.data.data, new Date());
    const parts = m.employees.map((e) => e.hasSnap
      ? e.name + ' ' + SalroCalc.fmtJPY(e.net)
      : e.name + ': ' + e.days + ' dia(s) lançado(s), sem cálculo no app');
    if (m.anySnap) {
      val.textContent = SalroCalc.fmtJPY(m.totalNet) + ' líq.';
      node.textContent = SalroCalc.fmtJPY(m.totalNet);
      kpi.textContent = SalroCalc.fmtJPY(m.totalNet);
      kpiSub.textContent = (m.complete ? 'líquido do casal no mês' : 'líquido parcial — falta cálculo de alguém') +
        ' · bruto ' + SalroCalc.fmtJPY(m.totalGross);
    } else {
      val.textContent = m.totalDays + ' dias lançados';
      node.textContent = m.totalDays + ' dias';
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
      val.textContent = '—'; node.textContent = 'sem ponte';
      setMoney(val, null); setMoney(node, null);
      sub.textContent = 'Configure a ponte em ⚙️ Conexões para ver a carteira.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'ponte não configurada';
      chartP.innerHTML = '<p class="chart-empty">Configure a ponte do IR em ⚙️ Conexões.</p>';
      chartA.innerHTML = '<p class="chart-empty">Configure a ponte do IR em ⚙️ Conexões.</p>';
      return;
    }
    if (state.status === 'error') {
      val.textContent = '—'; node.textContent = 'erro';
      setMoney(val, null); setMoney(node, null);
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ⚙️ Conexões.';
      sync.textContent = ''; kpi.textContent = '—'; kpiSub.textContent = 'erro de leitura';
      chartP.innerHTML = '<p class="chart-empty">Erro ao ler a nuvem do IR.</p>';
      chartA.innerHTML = '<p class="chart-empty">Erro ao ler a nuvem do IR.</p>';
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    if (!resp.exists || !resp.data) {
      val.textContent = '—'; node.textContent = 'sem backup';
      setMoney(val, null); setMoney(node, null);
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Meu IR e envie um backup.';
      kpi.textContent = '—'; kpiSub.textContent = 'sem backup na nuvem';
      chartP.innerHTML = '<p class="chart-empty">Sem backup na nuvem ainda.</p>';
      chartA.innerHTML = '<p class="chart-empty">Sem backup na nuvem ainda.</p>';
      return;
    }
    const s = SalroCalc.irSummary(resp.data);
    val.textContent = SalroCalc.fmtBRL(s.totalCost);
    node.textContent = SalroCalc.fmtBRL0(s.totalCost);
    /* carteira a custo = total da posição → verde se positivo;
       proventos (kpi) são entrada → cor padrão */
    setMoney(val, s.totalCost, 'total');
    setMoney(node, s.totalCost, 'total');
    sub.textContent = 'carteira a custo · ' + s.nAssets + ' ativos' +
      (s.market != null ? ' · a mercado ≈ ' + SalroCalc.fmtBRL(s.market) : '');
    kpi.textContent = SalroCalc.fmtBRL(s.total12);
    kpiSub.textContent = 'média de ' + SalroCalc.fmtBRL(s.total12 / 12) + '/mês · desde 2021: ' + SalroCalc.fmtBRL(s.allTime);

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
      val.textContent = '—'; node.textContent = 'sem ponte';
      sub.textContent = 'Configure a ponte do Recibos em ⚙️ Conexões para ver o gasto do mês e as contas a pagar.';
      sync.textContent = ''; kGasto.textContent = '—'; kGastoSub.textContent = 'ponte não configurada';
      kContas.textContent = '—'; kContasSub.textContent = 'ponte não configurada';
      return;
    }
    if (state.status === 'error') {
      reset();
      val.textContent = '—'; node.textContent = 'erro';
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ⚙️ Conexões.';
      sync.textContent = ''; kGasto.textContent = '—'; kGastoSub.textContent = 'erro de leitura';
      kContas.textContent = '—'; kContasSub.textContent = 'erro de leitura';
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    if (!resp.exists || !resp.data || !Array.isArray(resp.data.items)) {
      reset();
      val.textContent = '—'; node.textContent = 'sem backup';
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Recibos JP e envie um backup.';
      kGasto.textContent = '—'; kGastoSub.textContent = 'sem backup na nuvem';
      kContas.textContent = '—'; kContasSub.textContent = 'sem backup na nuvem';
      return;
    }
    const s = SalroCalc.recibosSummary(resp.data, new Date());
    /* Total do mês do Recibos = gastos + despesas: a MESMA soma que o
       Painel da Vida já computa (recibosOut) — recibos do mês (pela
       data do recibo) + contas do mês (pelo vencimento, pagas ou
       não). Decisão do Reges (v2.6.5): onde aparece total do Recibos,
       entram recibos E contas. A pill do nó mostra esse total; o
       valor grande da folha continua sendo o gasto (recibos), com o
       desdobramento logo abaixo. Mês sem nenhum item: total 0, como
       antes (¥ 0), e o desdobramento fica vazio. */
    const out = SalroCalc.recibosOut(resp.data, s.ym);
    const soonDays = s.nextDue && s.nextDue.due ? daysUntil(s.nextDue.due) : null;
    setNodeAlert('sheet-recibos', s.overdueCount > 0 || (soonDays !== null && soonDays <= 3),
      'hubBadgeRecibos', 'hubBadgeRecibosText', s.overdueCount);
    gastoCard.classList.remove('muted'); contasCard.classList.remove('muted');
    val.textContent = SalroCalc.fmtJPY(s.monthTotal);
    node.textContent = SalroCalc.fmtJPY(out.total);
    /* tudo aqui é dinheiro que SAIU (gasto/despesa) → vermelho,
       inclusive o "= Total do mês": é total de gasto, não saldo */
    setMoney(val, s.monthTotal, 'out');
    setMoney(node, out.total, 'out');
    bd.innerHTML = (out.nRec + out.nCon === 0) ? '' :
      (out.nRec > 0
        ? '<div class="bill-row"><span class="bill-name">Gastos</span><span class="bill-meta' + mCls(out.recibos, 'out') + '">' + SalroCalc.fmtJPY(out.recibos) + '</span></div>' : '') +
      (out.nCon > 0
        ? '<div class="bill-row"><span class="bill-name">Despesas</span><span class="bill-meta' + mCls(out.contas, 'out') + '">' + SalroCalc.fmtJPY(out.contas) + '</span></div>' : '') +
      '<div class="bill-row total"><span class="bill-name">= Total do mês</span><span class="bill-meta' + mCls(out.total, 'out') + '">' + SalroCalc.fmtJPY(out.total) + '</span></div>';
    sub.textContent = 'gasto do mês · ' + s.monthCount + (s.monthCount === 1 ? ' recibo' : ' recibos') +
      ' · ' + s.billsCount + (s.billsCount === 1 ? ' conta a pagar' : ' contas a pagar');
    kGasto.textContent = SalroCalc.fmtJPY(s.monthTotal);
    setMoney(kGasto, s.monthTotal, 'out');
    kGastoSub.textContent = s.monthCount + (s.monthCount === 1 ? ' recibo no mês' : ' recibos no mês');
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
      val.textContent = '—'; node.textContent = 'sem ponte';
      sub.textContent = 'Configure a ponte do Vendas em ⚙️ Conexões para ver as vendas do mês.';
      sync.textContent = ''; blank('ponte não configurada');
      return;
    }
    if (state.status === 'error') {
      setMuted(true);
      val.textContent = '—'; node.textContent = 'erro';
      sub.textContent = 'Não foi possível ler a nuvem — confira o link e a chave em ⚙️ Conexões.';
      sync.textContent = ''; blank('erro de leitura');
      return;
    }
    const resp = state.resp;
    sync.textContent = fmtSync(resp.updatedAt);
    const s = (resp.exists && resp.data) ? SalroCalc.vendasSummary(resp.data) : null;
    if (!s) {
      setMuted(true);
      val.textContent = '—'; node.textContent = 'sem backup';
      sub.textContent = 'A ponte respondeu, mas ainda não há backup na nuvem. Abra o app Salro Vendas e envie um backup.';
      blank('sem backup na nuvem');
      return;
    }
    setMuted(false);
    if (s.hasResumo) {
      val.textContent = SalroCalc.fmtBRL(s.mes.bruto);
      node.textContent = SalroCalc.fmtBRL0(s.mes.lucro);
      /* lucro é total → verde/vermelho; bruto é entrada → padrão */
      setMoney(node, s.mes.lucro, 'total');
      setMoney(kLuc, s.mes.lucro, 'total');
      setMoney(kTot, s.totais.lucro, 'total');
      setMoney(kMes, s.mes.bruto, 'in');
      sub.textContent = 'vendas do mês · ' + s.mes.qtd + (s.mes.qtd === 1 ? ' venda' : ' vendas') +
        ' · lucro ' + SalroCalc.fmtBRL(s.mes.lucro);
      kMes.textContent = SalroCalc.fmtBRL(s.mes.bruto);
      kMesSub.textContent = s.mes.qtd + (s.mes.qtd === 1 ? ' venda no mês' : ' vendas no mês') +
        ' · líquido da plataforma ' + SalroCalc.fmtBRL(s.mes.liquido);
      kLuc.textContent = SalroCalc.fmtBRL(s.mes.lucro);
      kLucSub.textContent = 'reserva de imposto ' + SalroCalc.fmtBRL(s.mes.reserva) +
        ' · líquido ' + SalroCalc.fmtBRL(s.mes.liquido);
      kTot.textContent = SalroCalc.fmtBRL(s.totais.lucro);
      kTotSub.textContent = s.totais.qtd + (s.totais.qtd === 1 ? ' venda' : ' vendas') +
        ' · bruto ' + SalroCalc.fmtBRL(s.totais.bruto) + ' · lucro ' + SalroCalc.fmtBRL(s.totais.lucro);
    } else {
      val.textContent = SalroCalc.fmtBRL(s.brutoTotal);
      node.textContent = SalroCalc.fmtBRL0(s.brutoTotal);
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
  function renderSyncPill(st) {
    const pill = $('syncPill');
    if (!pill) return;
    if (isDemo()) { pill.textContent = '✦ demonstração'; pill.hidden = false; return; }
    let latest = null;
    ['sal', 'ir', 'rec', 'ven'].forEach((k) => {
      const s = st && st[k];
      if (s && s.status === 'ok' && s.resp && s.resp.updatedAt) {
        const t = new Date(s.resp.updatedAt).getTime();
        if (!isNaN(t) && (latest === null || t > latest)) latest = t;
      }
    });
    const wc = store.get(LS.cacheWise, null);
    if (wc && wc.syncedAt) {
      const t = new Date(wc.syncedAt).getTime();
      if (!isNaN(t) && (latest === null || t > latest)) latest = t;
    }
    if (latest === null) { pill.hidden = true; return; }
    pill.textContent = 'sincronizado · ' + new Date(latest).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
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
    lastSyncAt = Date.now();
    try { await syncAllInner(manual); } catch (e) { /* um erro não trava os próximos syncs */ }
    syncingNow = false;
  }
  async function syncAllInner(manual) {
    const statusEl = $('connStatus');
    if (manual) statusEl.textContent = 'Sincronizando…';
    const status = {};
    await Promise.all([syncApp('sal', status), syncApp('ir', status), syncApp('rec', status), syncApp('ven', status)]);
    renderAll(status);
    await syncWise();
    if (manual) {
      const parts = [];
      parts.push(hasConn('sal') ? (status.sal.status === 'ok' ? '<span class="ok">Salário ✓</span>' : '<span class="err">Salário: não foi possível ler — confira link e chave</span>') : 'Salário: ponte não configurada');
      parts.push(hasConn('ir') ? (status.ir.status === 'ok' ? '<span class="ok">IR ✓</span>' : '<span class="err">IR: não foi possível ler — confira link e chave</span>') : 'IR: ponte não configurada');
      parts.push(hasConn('rec') ? (status.rec.status === 'ok' ? '<span class="ok">Recibos ✓</span>' : '<span class="err">Recibos: não foi possível ler — confira link e chave</span>') : 'Recibos: ponte não configurada');
      parts.push(hasConn('ven') ? (status.ven.status === 'ok' ? '<span class="ok">Vendas ✓</span>' : '<span class="err">Vendas: não foi possível ler — confira link e chave</span>') : 'Vendas: ponte não configurada');
      parts.push(hasConn('wise') ? (!window.__centralWiseError ? '<span class="ok">Wise ✓</span>' : '<span class="err">Wise: não foi possível ler — confira link e chave</span>') : 'Wise: ponte não configurada');
      statusEl.innerHTML = parts.join(' · ');
    }
    window.__centralStatus = status;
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
  function saveChecklist(items) { store.set(LS.checklist, items); renderChecklist(); }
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
    $('hubNodeChecklistValue').textContent = pending === 0 ? 'tudo feito ✓' : pending + (pending === 1 ? ' pendente' : ' pendentes');
    const urgent = items.filter((i) => !i.done && i.due && daysUntil(i.due) !== null && daysUntil(i.due) <= 3).length;
    setNodeAlert('sheet-checklist', urgent > 0, 'hubBadgeChecklist', 'hubBadgeChecklistText', urgent);
    renderHoje();
  }

  /* ---------- Anuais previstas (v2.8.0) ----------
     Despesas que chegam uma vez por ano, guardadas SÓ na
     Central (central-anuais, neste aparelho). A semente nasce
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
  function saveAnuais(list) { store.set(LS.anuais, list); renderAnuais(); renderVida(); }
  function renderAnuais() {
    const box = $('anuaisList');
    if (!box) return;
    const sum = SalroCalc.anuaisSummary(loadAnuais());
    if (!sum.items.length) {
      box.innerHTML = '<p class="chart-empty">Nenhuma despesa anual prevista ainda — adicione a primeira no formulário abaixo.</p>';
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
  }

  /* ---------- Painel Hoje ---------- */
  function renderHoje() {
    const al = $('hojeAlertas'), rs = $('hojeResumo');
    if (!al || !rs) return;
    const lines = [];
    loadChecklist().filter((i) => !i.done && i.due).forEach((i) => {
      const du = daysUntil(i.due);
      if (du !== null && du <= 7) {
        lines.push({ when: du, html: '<div class="bill-row' + (du < 0 ? ' overdue' : '') + '"><span class="bill-name">' + escHtml(i.text) + '</span><span class="bill-meta">' + (du < 0 ? 'venceu ' : 'vence ') + fmtDateShort(i.due) + '</span></div>' });
      }
    });
    const recState = lastEff && lastEff.rec;
    const recOk = recState && recState.status === 'ok' && recState.resp && recState.resp.exists && recState.resp.data && Array.isArray(recState.resp.data.items);
    let recSum = null;
    if (recOk) {
      recSum = SalroCalc.recibosSummary(recState.resp.data, new Date());
      recSum.bills.forEach((b) => {
        if (!b.due) return;
        const du = daysUntil(b.due);
        if (du !== null && du <= 7) {
          lines.push({ when: du, html: '<div class="bill-row' + (b.overdue ? ' overdue' : '') + '"><span class="bill-name">' + escHtml(b.store || 'Conta') + '</span><span class="bill-meta' + mCls(b.amount, 'out') + '">' + SalroCalc.fmtJPY(b.amount) + ' · ' + (b.overdue ? 'venceu ' : 'vence ') + fmtDateShort(b.due) + '</span></div>' });
        }
      });
    }
    lines.sort((a, b) => a.when - b.when);
    al.innerHTML = lines.length ? lines.map((l) => l.html).join('') : '<p class="chart-empty">Nada vencendo nos próximos 7 dias 🎉</p>';
    const parts = [];
    const salState = lastEff && lastEff.sal;
    if (salState && salState.status === 'ok' && salState.resp && salState.resp.exists && salState.resp.data && salState.resp.data.data) {
      const m = SalroCalc.msjMonth(salState.resp.data.data, new Date());
      if (m.anySnap) parts.push('<div class="bill-row"><span class="bill-name">🌳 Salário do mês (casal)</span><span class="bill-meta">' + SalroCalc.fmtJPY(m.totalNet) + ' líq.</span></div>');
      else if (m.totalDays) parts.push('<div class="bill-row"><span class="bill-name">🌳 Salário do mês</span><span class="bill-meta">' + m.totalDays + ' dias lançados</span></div>');
    }
    if (recSum) parts.push('<div class="bill-row"><span class="bill-name">🧾 Gasto no mês (Recibos)</span><span class="bill-meta' + mCls(recSum.monthTotal, 'out') + '">' + SalroCalc.fmtJPY(recSum.monthTotal) + '</span></div>');
    const irState = lastEff && lastEff.ir;
    if (irState && irState.status === 'ok' && irState.resp && irState.resp.exists && irState.resp.data) {
      const si = SalroCalc.irSummary(irState.resp.data);
      parts.push('<div class="bill-row"><span class="bill-name">📊 Proventos · 12 meses</span><span class="bill-meta">' + SalroCalc.fmtBRL(si.total12) + '</span></div>');
    }
    const venState = lastEff && lastEff.ven;
    if (venState && venState.status === 'ok' && venState.resp && venState.resp.exists && venState.resp.data) {
      const vs = SalroCalc.vendasSummary(venState.resp.data);
      if (vs && vs.hasResumo) {
        parts.push('<div class="bill-row"><span class="bill-name">💰 Vendas do mês</span><span class="bill-meta">' + vs.mes.qtd + (vs.mes.qtd === 1 ? ' venda' : ' vendas') + ' · lucro ' + SalroCalc.fmtBRL(vs.mes.lucro) + '</span></div>');
      }
    }
    const remsM = mergedRemessas();
    if (remsM.list.length) {
      parts.push('<div class="bill-row"><span class="bill-name">✈️ ' + (remsM.wiseCount > 0 ? 'Remessas Japão → Brasil' : 'Remessas anotadas') + '</span><span class="bill-meta">' + SalroCalc.fmtJPY(remsM.totalJpy) + ' enviados</span></div>');
    }
    rs.innerHTML = parts.length ? parts.join('') : '<p class="chart-empty">Configure as pontes em ⚙️ Conexões para ver o resumo.</p>';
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
      ? 'Configure a ponte do ' + appLabel + ' em ⚙️ Conexões para esta parte aparecer aqui.'
      : st.kind === 'error'
        ? 'Não foi possível ler a nuvem do ' + appLabel + ' — confira o link e a chave em ⚙️ Conexões.'
        : 'A ponte do ' + appLabel + ' respondeu, mas ainda não há backup na nuvem. Abra o app ' + appLabel + ' e envie um backup.';
    return '<div class="glass-card"><h3 class="card-title">' + titulo + '</h3><p class="chart-empty">' + msg + '</p></div>';
  }
  function renderVida() {
    const yenBox = $('vidaYen'), brlBox = $('vidaBrl'), syncsEl = $('vidaSyncs'), pill = $('hubNodeVidaValue');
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
    const p = C.painelVida({ salInner, recData, irData, venData, remessas: mergedRemessas().list, anuais: loadAnuais(), now: new Date() });
    const m = p.yen.month, yr = p.yen.year;

    /* ----- bloco ¥ ----- */
    let yh = '';
    if (salInner) {
      if (m.net != null) {
        yh += '<div class="glass-card kpi-card"><div class="kpi-label">🌳 Passou na mão · ' + m.label + ' (¥)</div>' +
          '<div class="kpi-value">' + C.fmtJPY(m.net) + '</div>' +
          '<div class="kpi-sub">líquido do casal · bruto ' + C.fmtJPY(m.gross) + ' · descontos ' + C.fmtJPY(m.deductions) +
          (m.partial ? ' · ⚠ parcial: falta o cálculo de alguém' : '') + '</div></div>';
      } else {
        yh += '<div class="glass-card"><h3 class="card-title">🌳 Salário de ' + m.label + '</h3><p class="chart-empty">O backup ainda não traz o cálculo fechado deste mês. Abra o app Salário e toque em Calcular — os meses fechados entram no acumulado do ano e na série da sobra.</p></div>';
      }
    } else yh += vidaNotice('🌳 Salário', salEff, 'Salário');
    if (recData) {
      if (m.saiu != null) {
        yh += '<div class="glass-card kpi-card"><div class="kpi-label">🧾 Saiu · ' + m.label + ' (¥)</div>' +
          '<div class="kpi-value' + mCls(m.saiu, 'out') + '">' + C.fmtJPY(m.saiu) + '</div>' +
          '<div class="bill-row"><span class="bill-name">Recibos do mês</span><span class="bill-meta' + mCls(m.out.recibos, 'out') + '">' + C.fmtJPY(m.out.recibos) + ' · ' + m.out.nRec + (m.out.nRec === 1 ? ' recibo' : ' recibos') + '</span></div>';
        if (m.out.nCon > 0) {
          yh += '<div class="bill-row"><span class="bill-name">Contas do mês</span><span class="bill-meta' + mCls(m.out.contas, 'out') + '">' + C.fmtJPY(m.out.contas) + ' · ' + m.out.nCon + (m.out.nCon === 1 ? ' conta' : ' contas') + '</span></div>';
          m.out.contasList.forEach((c) => {
            yh += '<div class="bill-row sub"><span class="bill-name">' + escHtml(c.name) + '</span><span class="bill-meta' + mCls(c.amount, 'out') + '">' + C.fmtJPY(c.amount) +
              (c.due ? ' · venc. ' + c.due.slice(8, 10) + '/' + c.due.slice(5, 7) : '') + '</span></div>';
          });
        }
        yh += '</div>';
      } else {
        yh += '<div class="glass-card"><h3 class="card-title">🧾 Saiu · ' + m.label + '</h3><p class="chart-empty">Ainda não há recibos nem contas deste mês no backup do Recibos.</p></div>';
      }
    } else yh += vidaNotice('🧾 Recibos', recEff, 'Recibos');
    if (m.sobraPct != null) {
      yh += '<div class="glass-card kpi-card"><div class="kpi-label">✦ Sobra · ' + m.label + ' (¥)</div>' +
        '<div class="kpi-value hero' + mCls(m.sobra, 'total') + '">' + C.fmtJPY(m.sobra) + '</div>' +
        '<div class="kpi-sub">sobra de <strong class="' + C.moneyClass(m.sobraPct, 'total') + '">' + C.fmtPctPlain(m.sobraPct) + '</strong> do líquido do mês — a métrica para fazer subir, mês a mês 📈</div>';
      /* Anuais previstas (v2.8.0): a provisão do mês é o que
         precisa ser guardado pras despesas do ano — a "Sobra
         livre" é a sobra DEPOIS dela. A Sobra oficial (acima)
         não muda. As duas linhas são ESTIMATIVA (regra dele):
         a provisão sai em vermelho claro (dinheiro que sai) e
         a sobra livre segue a cor de saldo (verde/vermelho).
         Sem itens em anuais, as linhas não aparecem. */
      const anV = p.yen.anuais;
      if (anV && anV.items.length && anV.sobraLivre != null) {
        yh += '<div class="bill-row"><span class="bill-name">Provisão de anuais (estimativa)</span><span class="bill-meta' + mCls(anV.provisaoMes, 'out') + '">−' + C.fmtJPY(anV.provisaoMes) + '/mês</span></div>' +
          '<div class="bill-row total"><span class="bill-name">Sobra livre (estimativa)</span><span class="bill-meta' + mCls(anV.sobraLivre, 'total') + '">' + C.fmtJPY(anV.sobraLivre) + '</span></div>';
      }
      yh += '</div>';
    }
    if (p.yen.serie.some((x) => x.sobraPct != null)) {
      const maxAbs = Math.max.apply(null, p.yen.serie.filter((x) => x.sobraPct != null).map((x) => Math.abs(x.sobraPct)).concat([1]));
      yh += '<div class="glass-card"><h3 class="card-title">✦ Sobra % mês a mês</h3><div class="prov-chart">' +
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
      if (yr.saiuRecibos != null) rows += '<div class="bill-row sub"><span class="bill-name">Recibos em ' + p.year + '</span><span class="bill-meta' + mCls(yr.saiuRecibos, 'out') + '">' + C.fmtJPY(yr.saiuRecibos) + '</span></div>';
      if (yr.saiuContas != null && yr.saiuContas > 0) rows += '<div class="bill-row sub"><span class="bill-name">Contas em ' + p.year + '</span><span class="bill-meta' + mCls(yr.saiuContas, 'out') + '">' + C.fmtJPY(yr.saiuContas) + '</span></div>';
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
    yenBox.innerHTML = yh || '<div class="glass-card"><p class="chart-empty">Sem dados do Japão ainda — configure as pontes em ⚙️ Conexões.</p></div>';

    /* ----- bloco R$ ----- */
    let bh = '';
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
      if (p.brl.meta) {
        const pctW = Math.min(100, Math.max(0, p.brl.meta.pct));
        bh += '<div class="glass-card"><h3 class="card-title">🎯 Liberdade financeira</h3>' +
          '<div class="alloc-row"><div class="alloc-head"><span class="alloc-name">Investido rumo à meta</span><span class="alloc-val">' + C.fmtBRL0(p.brl.meta.invested) + ' de ' + C.fmtBRL0(p.brl.meta.goal) + ' · ' + C.fmtPctPlain(p.brl.meta.pct) + '</span></div>' +
          '<div class="alloc-track"><div class="alloc-fill" style="width:' + pctW.toFixed(1) + '%"></div></div></div>' +
          '<p class="fineprint">O plano completo da meta mora no chat dela — aqui é só a linha do progresso.</p></div>';
      }
    } else bh += vidaNotice('📊 Meu IR · Investimentos', irSt, 'Meu IR');
    const ven = p.brl.vendas;
    if (venData && ven) {
      if (ven.empty) {
        bh += '<div class="glass-card"><h3 class="card-title">💰 Vendas</h3><p class="chart-empty">Sem vendas registradas ainda. Quando a primeira venda entrar no app Vendas, bruto, taxas, líquido e lucro aparecem aqui — sem abrir outro app.</p></div>';
      } else if (ven.hasResumo && ven.mes) {
        bh += '<div class="glass-card"><h3 class="card-title">💰 Vendas (R$)</h3>' +
          '<div class="bill-row"><span class="bill-name">Bruto do mês · ' + ven.mes.qtd + (ven.mes.qtd === 1 ? ' venda' : ' vendas') + '</span><span class="bill-meta">' + C.fmtBRL(ven.mes.bruto) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Taxas da plataforma (mês)</span><span class="bill-meta' + mCls(ven.taxasMes, 'out') + '">' + C.fmtBRL(ven.taxasMes) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Líquido da plataforma (mês)</span><span class="bill-meta' + mCls(ven.mes.liquido, 'total') + '">' + C.fmtBRL(ven.mes.liquido) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Lucro do mês (após reserva)</span><span class="bill-meta' + mCls(ven.mes.lucro, 'total') + '">' + C.fmtBRL(ven.mes.lucro) + '</span></div>' +
          '<div class="bill-row"><span class="bill-name">Total geral · ' + ven.totais.qtd + (ven.totais.qtd === 1 ? ' venda' : ' vendas') + '</span><span class="bill-meta">bruto ' + C.fmtBRL(ven.totais.bruto) + ' · lucro ' + C.fmtBRL(ven.totais.lucro) + '</span></div></div>';
      } else {
        bh += '<div class="glass-card"><h3 class="card-title">💰 Vendas (R$)</h3><div class="bill-row"><span class="bill-name">Bruto total · ' + ven.qtdTotal + (ven.qtdTotal === 1 ? ' venda' : ' vendas') + '</span><span class="bill-meta">' + C.fmtBRL(ven.brutoTotal) + '</span></div><p class="fineprint">O detalhamento (taxas, líquido e lucro) vem do resumo que o app Vendas calcula.</p></div>';
      }
    } else bh += vidaNotice('💰 Vendas', venSt, 'Vendas');
    const compsVida = loadComprovantes();
    if (compsVida.length) {
      const mesAtual = compsVida.filter((c) => String(c.pagoEm || '').slice(0, 7) === p.ym);
      const totMes = mesAtual.reduce((s, c) => s + (Number(c.valorBrl) || 0), 0);
      bh += '<div class="glass-card"><h3 class="card-title">🧾 Comprovantes do Brasil (R$)</h3>' +
        '<div class="bill-row"><span class="bill-name">Contas pagas no mês</span><span class="bill-meta' + mCls(totMes, 'out') + '">' + C.fmtBRL(totMes) + ' · ' + mesAtual.length + (mesAtual.length === 1 ? ' comprovante' : ' comprovantes') + '</span></div>' +
        '<div class="bill-row"><span class="bill-name">Guardados no total</span><span class="bill-meta">' + compsVida.length + (compsVida.length === 1 ? ' comprovante' : ' comprovantes') + '</span></div>' +
        '<p class="fineprint">Pagamentos das contas do Brasil guardados como evidência na folha do Checklist. R$ separado dos ¥, como sempre.</p></div>';
    }
    brlBox.innerHTML = bh || '<div class="glass-card"><p class="chart-empty">Sem dados do Brasil ainda — configure as pontes em ⚙️ Conexões.</p></div>';

    /* ----- pill de sobra no CENTRO do mapa, junto da árvore Salro
       (que abre este painel): o MESMO m.sobraPct — nenhum cálculo
       novo. Sem base (sem cálculo do mês ou sem itens do Recibos no
       mês), a pill não aparece. ----- */
    const vidaSobra = $('hubNodeVidaSobra');
    if (vidaSobra && pill) {
      if (m.sobraPct != null) {
        pill.textContent = 'sobra ' + Math.round(m.sobraPct) + '%';
        setMoney(pill, m.sobraPct, 'total');
        vidaSobra.classList.toggle('neg', m.sobraPct < 0);
        vidaSobra.removeAttribute('hidden');
        vidaSobra.style.display = '';
      } else {
        setMoney(pill, null);
        vidaSobra.setAttribute('hidden', '');
        vidaSobra.style.display = 'none';
      }
    }
    /* ----- etiqueta de sobra no nó do Salário: o MESMO m.sobraPct do
       painel (nenhum cálculo novo) — a Central só lê os backups, nunca
       escreve no app Salário. Sem base (sem cálculo do mês ou sem
       itens do Recibos no mês), a etiqueta não aparece. ----- */
    const salSobra = $('hubNodeSalarioSobra'), salSobraVal = $('hubNodeSalarioSobraValue');
    if (salSobra && salSobraVal) {
      if (m.sobraPct != null) {
        salSobraVal.textContent = 'sobra ' + Math.round(m.sobraPct) + '%';
        setMoney(salSobraVal, m.sobraPct, 'total');
        salSobra.classList.toggle('neg', m.sobraPct < 0);
        salSobra.removeAttribute('hidden');
        salSobra.style.display = '';
      } else {
        setMoney(salSobraVal, null);
        salSobra.setAttribute('hidden', '');
        salSobra.style.display = 'none';
      }
    }
    /* ----- nó do Salário: o valor principal vira o SALDO do mês
       (líquido − saiu) quando há base — é o MESMO m.sobra do painel,
       nenhum cálculo novo. Sem base de "saiu", fica o líquido que o
       renderSalario já colocou. E a folha do Salário ganha a
       composição do mês (líquido − recibos − contas = saldo). ----- */
    const salNodeVal = $('hubNodeSalarioValue');
    if (salNodeVal && m.sobra != null) {
      salNodeVal.textContent = C.fmtJPY(m.sobra);
      /* a pill principal do nó É o saldo do mês → verde/vermelho */
      setMoney(salNodeVal, m.sobra, 'total');
    }
    const salBox = $('salSaldoBox');
    if (salBox) {
      if (m.sobra != null && m.out) {
        let rows = '<div class="bill-row"><span class="bill-name">Líquido do mês</span><span class="bill-meta">' + C.fmtJPY(m.net) + '</span></div>';
        if (m.out.nRec > 0 || m.out.nCon === 0) rows += '<div class="bill-row"><span class="bill-name">− Recibos</span><span class="bill-meta' + mCls(m.out.recibos, 'out') + '">' + C.fmtJPY(m.out.recibos) + '</span></div>';
        if (m.out.nCon > 0) rows += '<div class="bill-row"><span class="bill-name">− Contas</span><span class="bill-meta' + mCls(m.out.contas, 'out') + '">' + C.fmtJPY(m.out.contas) + '</span></div>';
        rows += '<div class="bill-row total"><span class="bill-name">= Saldo do mês</span><span class="bill-meta' + mCls(m.sobra, 'total') + '">' + C.fmtJPY(m.sobra) + '</span></div>';
        salBox.innerHTML = rows;
      } else salBox.innerHTML = '';
    }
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
    return SalroCalc.wiseDebitoMes(loadWiseTransfers(), loadWiseActivities(), ym);
  }
  function saveRemessas(list) { store.set(LS.remessas, list); renderRemessas(); renderHoje(); renderVida(); }
  function fmtJpyCompact(v) {
    if (v >= 10000) return '¥ ' + Math.round(v / 1000).toLocaleString('pt-BR') + ' mil';
    return SalroCalc.fmtJPY(v);
  }
  function renderRemessas() {
    const ul = $('remList'), box = $('remResumo'), pill = $('hubNodeRemessasValue');
    if (!ul || !box || !pill) return;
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
      pill.textContent = '—';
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
    pill.textContent = list.length ? fmtJpyCompact(tj) : '—';
  }

  /* ---------- Comprovantes do Brasil (R$) ----------
     Guardados SÓ na Central (central-comprovantes, neste
     aparelho): foto como evidência + os campos lidos do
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
  function saveComprovantes(list) { store.set(LS.comprovantes, list); renderComprovantes(); renderVida(); }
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
     Diário LOCAL de saques em dinheiro (central-saques, só neste
     aparelho, nunca sincronizado — como o diário de remessas).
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
  function saveSaques(list) { store.set(LS.saques, list); renderBanco(); }
  function renderBanco() {
    const box = $('salBancoBox'), pill = $('hubNodeSalarioBanco'), pillVal = $('hubNodeSalarioBancoValue');
    if (!box) return;
    const hidePill = () => { if (pill) { pill.setAttribute('hidden', ''); pill.style.display = 'none'; } setMoney(pillVal, null); };
    const st = lastEff && lastEff.sal;
    if (!st || st.status !== 'ok' || !st.resp || !st.resp.exists || !st.resp.data || !st.resp.data.data) {
      box.innerHTML = '<p class="chart-empty">Configure a ponte do Salário em ⚙️ Conexões para estimar o saldo de cada conta.</p>';
      hidePill();
      return;
    }
    const nowD = new Date();
    const ym = SalroCalc.ymOf(nowD);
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
      const est = SalroCalc.bancoEstimativa(e.hasSnap ? e.net : null, all.filter((s) => s.emp === e.id), ym, deb.total);
      if (est.estimativa != null) { totalEst += est.estimativa; anyEst = true; }
      if (est.nSaques > 0) anySaque = true;
      return '<div class="banco-person">' +
        '<div class="app-list-title">' + escHtml(e.name) + '</div>' +
        '<div class="bill-row"><span class="bill-name">Entrou (líquido do mês)</span><span class="bill-meta">' +
          (est.liquido != null ? SalroCalc.fmtJPY(est.liquido) : '— (sem cálculo no app)') + '</span></div>' +
        '<div class="bill-row"><span class="bill-name">Saques no mês</span><span class="bill-meta' + mCls(est.totalSaques, 'out') + '">' +
          (est.nSaques > 0
            ? '−' + SalroCalc.fmtJPY(est.totalSaques) + ' · ' + est.nSaques + (est.nSaques === 1 ? ' lançamento' : ' lançamentos')
            : SalroCalc.fmtJPY(0)) + '</span></div>' +
        (deb.total > 0
          ? '<div class="bill-row"><span class="bill-name">Wise no mês</span><span class="bill-meta' + mCls(deb.total, 'out') + '">−' + SalroCalc.fmtJPY(deb.total) + '</span></div>' +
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
  function showBackdrop(on) { $('backdrop').hidden = !on; }
  function openSheet(id) {
    const s = document.getElementById(id);
    if (!s) return;
    closeDrawer();
    document.querySelectorAll('.sheet').forEach((x) => { x.classList.remove('open'); x.hidden = true; });
    s.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('open')));
    showBackdrop(true);
    document.body.classList.add('no-scroll');
  }
  function closeSheets() {
    document.querySelectorAll('.sheet.open').forEach((x) => x.classList.remove('open'));
    setTimeout(() => document.querySelectorAll('.sheet').forEach((x) => { x.hidden = true; }), 260);
    if (!$('drawer').classList.contains('open')) { showBackdrop(false); document.body.classList.remove('no-scroll'); }
  }
  function openDrawer() {
    $('drawer').classList.add('open');
    $('drawer').setAttribute('aria-hidden', 'false');
    showBackdrop(true);
    document.body.classList.add('no-scroll');
  }
  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawer').setAttribute('aria-hidden', 'true');
  }
  function wirePanels() {
    $('menuBtn').addEventListener('click', openDrawer);
    $('drawerClose').addEventListener('click', () => { closeDrawer(); showBackdrop(false); document.body.classList.remove('no-scroll'); });
    document.querySelectorAll('.drawer-item[data-sheet]').forEach((b) => {
      b.addEventListener('click', () => openSheet(b.getAttribute('data-sheet')));
    });
    $('drawerSync').addEventListener('click', () => { closeDrawer(); showBackdrop(false); document.body.classList.remove('no-scroll'); syncAll(true); });
    document.querySelectorAll('.sheet [data-close]').forEach((b) => b.addEventListener('click', closeSheets));
    $('backdrop').addEventListener('click', () => { closeSheets(); closeDrawer(); showBackdrop(false); document.body.classList.remove('no-scroll'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheets(); closeDrawer(); showBackdrop(false); document.body.classList.remove('no-scroll'); } });
  }

  /* ---------- Hub: nós → painéis ---------- */
  function wireHub() {
    document.querySelectorAll('.hub-node').forEach((n) => {
      const go = () => openSheet(n.getAttribute('data-target'));
      n.addEventListener('click', go);
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /* ---------- Inicialização ---------- */
  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    $('todayLine').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    buildWorld();
    wireHub();
    wirePanels();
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
          anuais: loadAnuais(), now: new Date()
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
    // auto-atualização ao voltar pro app (silenciosa, máx. 1×/min)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) maybeResync(); });
    window.addEventListener('focus', maybeResync);

    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  document.addEventListener('DOMContentLoaded', init);
})();
