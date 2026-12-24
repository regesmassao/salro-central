'use strict';
/* Mutation histórica (2026-12-24): bugs reais já acontecidos viram teste.
   Gate pago (2026-12-24): visitante novo trava; casal com dados neste
   celular entra direto (aviso discreto); conta com o produto liberado
   entra; conta sem o produto / sessão vencida / erro do servidor NÃO
   entra. O gate.js roda de verdade num DOM mínimo (vm), sem rede:
   fetch é stub. Rodar: node --test test/mutation-historica.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.join(__dirname, '..');
const gateCodigo = fs.readFileSync(path.join(raiz, 'gate.js'), 'utf8');
const PRODUTO = 'central';
const PRECO = 'R$ 67,40';
const URL_COMPRA = 'https://salro.com.br/central/';
const CHAVE_DADOS = 'central-checklist';

const AUTO_IDS = new Set(['salroEmailLink', 'salroEmail', 'salroSenha', 'salroSite',
  'salroMsg', 'salroPedirLink', 'salroEntrar', 'salroCriar', 'salroEsqueci',
  'salroReset', 'salroCodigo', 'salroSenhaNova', 'salroRedefinir',
  'salroAvisoEntrar', 'salroAvisoFechar']);

function rodarGate({ storage = {}, fetchResposta = null } = {}) {
  const registro = new Map();
  const autos = new Map();
  const classes = new Set();
  function elemento() {
    return {
      id: '', className: '', innerHTML: '', textContent: '', value: '', hidden: false,
      style: {}, children: [],
      appendChild(filho) { this.children.push(filho); if (filho.id) registro.set(filho.id, filho); return filho; },
      remove() { if (this.id) registro.delete(this.id); },
      focus() {}, setAttribute() {},
    };
  }
  const document = {
    readyState: 'complete',
    head: elemento(), body: elemento(),
    documentElement: {
      classList: {
        add: (c) => classes.add(c), remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
    },
    createElement: () => elemento(),
    getElementById(id) {
      if (registro.has(id)) return registro.get(id);
      if (AUTO_IDS.has(id)) {
        if (!autos.has(id)) autos.set(id, elemento());
        return autos.get(id);
      }
      return null;
    },
    addEventListener() {},
  };
  const mapa = new Map(Object.entries(storage));
  const localStorage = {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    removeItem: (k) => mapa.delete(k),
  };
  const sessionStorage = { getItem: () => null, setItem() {} };
  const fetch = async () => {
    if (!fetchResposta) throw new Error('sem rede no teste');
    return { status: fetchResposta.status, json: async () => fetchResposta.body };
  };
  const sandbox = {
    document, localStorage, sessionStorage, fetch, console,
    location: { hash: '', pathname: '/', search: '' },
    history: { replaceState() {} },
  };
  vm.runInNewContext(gateCodigo, sandbox, { filename: 'gate.js' });
  return { classes, registro, mapa, autos };
}
const esperar = () => new Promise((r) => setTimeout(r, 20));
const conta = { 'sm-conta': JSON.stringify({ email: 'a@b.c', token: 'tok' }) };

test('gate: visitante novo (sem dados, sem conta) vê a trava com preço e compra', async () => {
  const g = rodarGate();
  await esperar();
  assert.equal(g.classes.has('salro-travado'), true);
  const trava = g.registro.get('salroTrava');
  assert.ok(trava, 'trava não apareceu');
  assert.match(trava.innerHTML, new RegExp(PRECO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(trava.innerHTML.includes(URL_COMPRA), 'link de compra errado');
});

test('gate: dado vazio ({}/[]) não conta como casal — trava igual', async () => {
  const g = rodarGate({ storage: { [CHAVE_DADOS]: '{}' } });
  await esperar();
  assert.equal(g.classes.has('salro-travado'), true);
  assert.ok(g.registro.get('salroTrava'));
});

test('gate: casal com dados neste celular entra direto, só aviso discreto', async () => {
  const g = rodarGate({ storage: { [CHAVE_DADOS]: '{"x":1}' } });
  await esperar();
  assert.equal(g.classes.has('salro-travado'), false);
  assert.equal(g.registro.get('salroTrava'), undefined);
  assert.ok(g.registro.get('salroAvisoConta'), 'aviso discreto não apareceu');
});

test('gate: conta com o produto liberado entra (200 + liberados)', async () => {
  const g = rodarGate({ storage: conta, fetchResposta: { status: 200, body: { email: 'a@b.c', liberados: [PRODUTO] } } });
  await esperar();
  assert.equal(g.classes.has('salro-travado'), false);
  assert.equal(g.registro.get('salroTrava'), undefined);
});

test('gate: conta SEM este produto não entra (outro produto liberado não basta)', async () => {
  const g = rodarGate({ storage: conta, fetchResposta: { status: 200, body: { email: 'a@b.c', liberados: ['outro-produto'] } } });
  await esperar();
  assert.equal(g.classes.has('salro-travado'), true);
  assert.match(g.registro.get('salroTrava').innerHTML, /ainda não tem/);
});

test('gate: sessão vencida (401) não entra', async () => {
  const g = rodarGate({ storage: conta, fetchResposta: { status: 401, body: { liberados: [PRODUTO] } } });
  await esperar();
  assert.equal(g.classes.has('salro-travado'), true);
  assert.match(g.registro.get('salroTrava').innerHTML, /sessão venceu/);
});

test('gate: erro do servidor (500) não libera nem com liberados no corpo', async () => {
  const g = rodarGate({ storage: conta, fetchResposta: { status: 500, body: { email: 'a@b.c', liberados: [PRODUTO] } } });
  await esperar();
  assert.equal(g.classes.has('salro-travado'), true);
  assert.match(g.registro.get('salroTrava').innerHTML, /Não deu para conferir/);
});

/* ---- Central: consolidação somente leitura, ¥/R$ nunca misturados ---- */
const C = require(path.join(raiz, 'app.js'));
const salInner = {
  'msj-employees': JSON.stringify([{ id: 'principal', name: 'Reges' }]),
  'msj-v4-3-months-2026-12': JSON.stringify({ net: 300000, gross: 380000 }),
};
const recData = { items: [
  { type: 'recibo', date: '2026-12-05', store: 'Mercado', amount: 50000 },
  { type: 'conta', date: '2026-12-01', store: 'Aluguel', amount: 90000, dueDate: '2026-12-27', paid: false },
  { type: 'recibo', date: '2026-11-05', store: 'Fora do mês', amount: 99999 },
] };
const irData = {
  assets: [{ id: 'a1', type: 'fii' }],
  operations: [{ assetId: 'a1', side: 'compra', date: '2026-01-10', qty: 100, price: 1000, fees: 0 }],
  quotes: {}, histProventos: {}, metaObjetivo: 400000,
};
const venData = { resumo: { mes: '2026-12',
  vendasMes: { qtd: 2, bruto: 9400, liquido: 8056, reserva: 1612, lucro: 6444 },
  totais: { qtd: 2, bruto: 9400, lucro: 6444 } } };
const optsPainel = () => ({ salInner, recData, irData, venData, remessas: [],
  anuais: [], now: new Date(2026, 11, 24) });

test('Central painel: bloco ¥ (sobra = líquido − saiu) e bloco R$ separados', () => {
  const p = C.painelVida(optsPainel());
  assert.equal(p.yen.month.net, 300000);
  assert.equal(p.yen.month.saiu, 140000); // recibo 50k + conta 90k do mês; novembro fora
  assert.equal(p.yen.month.sobra, 160000);
  assert.ok(Math.abs(p.yen.month.sobraPct - (160000 / 300000) * 100) < 1e-9);
  assert.equal(p.brl.vendas.mes.bruto, 94); // centavos do Vendas viram R$, não ¥
  assert.equal(p.brl.invest.cost, 100000);
});

test('Central meta: lê a meta editável do Meu IR (backup), 2M só sem definição', () => {
  const p = C.painelVida(optsPainel());
  assert.equal(p.brl.meta.goal, 400000);
  assert.equal(p.brl.meta.pct, 25); // 100k/400k; com 2M fixo seria 5
  const semMeta = C.painelVida({ ...optsPainel(), irData: { ...irData, metaObjetivo: undefined } });
  assert.equal(semMeta.brl.meta.goal, 2000000);
  const med = C.nivelMedidor({ patrimonio: 100000, metaValor: p.brl.meta.goal });
  assert.equal(med.meta.goal, 400000);
  assert.equal(med.meta.pct, 25);
});

test('Central somente leitura: painelVida/excelData não mutam os dados lidos', () => {
  const opts = optsPainel();
  const antes = JSON.stringify(opts);
  C.painelVida(opts);
  C.excelData({ ...opts, remessas: [{ date: '2026-12-10', source: 'wise', jpy: 100000, brl: 3700 }] });
  assert.equal(JSON.stringify(opts), antes);
});

test('Central Excel: planilha por moeda; Remessas ¥ e R$ em colunas separadas', () => {
  const sheets = C.excelData({ ...optsPainel(),
    remessas: [{ date: '2026-12-10', source: 'wise', jpy: 100000, brl: 3700 },
               { date: '2026-12-11', source: 'manual', jpy: 50000, brl: 1850 }] });
  const nomes = sheets.map((s) => s.name);
  assert.ok(nomes.includes('Salário ¥') && nomes.includes('Recibos ¥'));
  assert.ok(nomes.includes('Investimentos R$') && nomes.includes('Vendas R$'));
  const rem = sheets.find((s) => s.name === 'Remessas');
  assert.deepEqual(rem.rows[0], ['Data', 'Origem', 'Enviado (¥)', 'Recebido (R$)']);
  assert.deepEqual(rem.rows[rem.rows.length - 1], ['Total', '', 150000, 5550]); // nunca 155550 misturado
  const sal = sheets.find((s) => s.name === 'Salário ¥');
  assert.ok(sal.rows.flat().every((c) => typeof c !== 'string' || !c.includes('R$')));
});

test('Central remessas: cancelada fora; manual igual à Wise não conta duas vezes', () => {
  const transfers = [
    { id: '1', date: '2026-12-10', jpy: 100000, brl: 3700, status: 'funds_converted' },
    { id: '2', date: '2026-12-11', jpy: 99999, brl: 1, status: 'cancelled' },
  ];
  const diary = [{ id: 'm1', date: '2026-12-10', jpy: 100000, brl: 3700 },
                 { id: 'm2', date: '2026-12-12', jpy: 20000, brl: 740 }];
  const m = C.mergeRemessas(diary, transfers, []);
  assert.equal(m.count, 2);
  assert.equal(m.totalJpy, 120000);
  assert.equal(m.totalBrl, 4440);
  assert.equal(C.wiseCompleted(transfers).length, 1);
});

test('Central recibos: contas abertas somam e vencida é marcada', () => {
  const s = C.recibosSummary(recData, new Date(2026, 11, 24), null);
  assert.equal(s.monthTotal, 50000);
  assert.equal(s.billsTotal, 90000);
  assert.equal(s.overdueCount, 0);
  const depois = C.recibosSummary(recData, new Date(2026, 11, 28), null);
  assert.equal(depois.overdueCount, 1);
});

test('Central ciclo + cor do dinheiro (regras dele)', () => {
  assert.equal(C.periodKeyOf('2026-12-25', 25), '2026-12');
  assert.equal(C.periodKeyOf('2026-12-26', 25), '2027-01');
  assert.equal(C.validCycleDay(32), null);
  assert.equal(C.moneyClass(-1, 'total'), 'mneg');
  assert.equal(C.moneyClass(100, 'total'), 'mpos');
  assert.equal(C.moneyClass(100, 'in'), '');
  assert.equal(C.moneyClass(100, 'out'), 'mneg');
  assert.equal(C.moneyClass(0, 'total'), '');
});

test('Central fonte: versão exibida é a atual (v3.3.2) e cache do SW bate', () => {
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
  assert.ok(html.includes('Salro Central v3.3.2'));
  assert.ok(!html.includes('v3.3.1'), 'versão velha exibida como atual (bug v3.3.1)');
  assert.ok(sw.includes('salro-central-v3-3-2'));
});

test('Central IR: posição zerada não vira mercado 0; sem opts não quebra', () => {
  const zerado = { assets: [{ id: 'a1', type: 'fii' }], quotes: { a1: { value: 10, date: '2026-12-01' } },
    operations: [
      { assetId: 'a1', side: 'compra', date: '2026-01-01', qty: 10, price: 10, fees: 0 },
      { assetId: 'a1', side: 'venda', date: '2026-02-01', qty: 10, price: 12, fees: 0 }] };
  assert.equal(C.irMarket(zerado).market, null);
  assert.equal(C.irSummary(zerado).totalCost, 0);
  const p = C.painelVida(); // sem nenhuma fonte: nada inventado, sem exceção
  assert.equal(p.yen.month.net, null);
  assert.equal(p.brl.meta, null);
});

test('Central Excel comprovantes + Link somente leitura da Wise', () => {
  const sheets = C.excelData({ ...optsPainel(), comprovantes: [
    { pagoEm: '2026-12-05', favorecido: 'Copel', emissor: 'Banco', valorBrl: 123.45, vencimento: '2026-12-10' }] });
  const comp = sheets.find((s) => s.name === 'Comprovantes R$');
  assert.deepEqual(comp.rows[1], ['2026-12-05', 'Copel', 'Banco', 123.45, '2026-12-10']);
  const prompt = C.linkPrompt('wise', 'https://exemplo.invalid/ponte', 'CHAVE-TESTE');
  assert.ok(prompt.includes('- Chave: CHAVE-TESTE'));
  assert.match(prompt, /SOMENTE LEITURA/);
  assert.match(prompt, /Nunca tente POST/);
  const generico = C.linkPrompt('ir', 'https://exemplo.invalid/ponte', 'CHAVE-TESTE');
  assert.ok(generico.includes('- Chave: CHAVE-TESTE'));
  assert.match(generico, /ienes \(¥\) e em reais \(R\$\) sempre separados/);
});

test('gate: pedir link mágico mostra o aviso do servidor (texto, não objeto)', async () => {
  const g = rodarGate({ fetchResposta: { status: 200, body: { aviso: 'Link enviado, confira o e-mail.' } } });
  await esperar();
  g.autos.get('salroEmailLink').value = 'a@b.c';
  await g.autos.get('salroPedirLink').onclick();
  await esperar();
  assert.equal(g.autos.get('salroMsg').textContent, 'Link enviado, confira o e-mail.');
});
