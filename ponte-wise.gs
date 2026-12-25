// Ponte Wise — Salro Central (lê a Wise via API oficial, SÓ LEITURA)
// v1: transferências JPY→BRL (ação "remessas").
// v2: extrato completo classificado (ação "atividades") + diagnóstico
//     de escopo do token (ação "diagnostico", só códigos HTTP).
//
// SEGREDOS FORA DO CÓDIGO (padrão Salro, Etapa 4 — 2026-12-25):
// Configure no Apps Script em Configurações do projeto → Propriedades do script:
//   BRIDGE_KEY  = chave nova e aleatória da ponte (a mesma colada na Central)
//   WISE_TOKEN  = token pessoal da Wise, somente leitura
// Nunca cole valor real neste arquivo, em repositório, guia, issue ou chat.
// Sem BRIDGE_KEY configurada, a ponte falha fechada e não entrega dado algum.
const BRIDGE_KEY = PropertiesService.getScriptProperties().getProperty('BRIDGE_KEY') || '';
const WISE_TOKEN = PropertiesService.getScriptProperties().getProperty('WISE_TOKEN') || '';

function doGet(e) {
  const key = (e && e.parameter && e.parameter.key) || '';
  if (!BRIDGE_KEY || !chaveConfere_(key, BRIDGE_KEY)) return saida({ ok: false, error: 'chave_invalida' });
  const action = (e && e.parameter && e.parameter.action) || 'remessas';
  if (action === 'remessas') return saida(lerRemessas());
  if (action === 'atividades') return saida(lerAtividades());
  if (action === 'diagnostico') return saida(diagnostico());
  return saida({ ok: false, error: 'acao_desconhecida' });
}

function saida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function perfilPessoal(headers) {
  const profResp = UrlFetchApp.fetch('https://api.wise.com/v1/profiles', { headers: headers, muteHttpExceptions: true });
  if (profResp.getResponseCode() !== 200) return { erro: 'wise_perfil_' + profResp.getResponseCode() };
  const profiles = JSON.parse(profResp.getContentText());
  const personal = profiles.filter(function (p) { return p.type === 'personal'; })[0] || profiles[0];
  if (!personal) return { erro: 'sem_perfil' };
  return { id: personal.id };
}

function buscarTransferencias(headers, profileId) {
  let all = [];
  let offset = 0;
  const limit = 100;
  while (true) {
    const url = 'https://api.wise.com/v1/transfers?profileId=' + profileId + '&limit=' + limit + '&offset=' + offset;
    const r = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return { erro: 'wise_transferencias_' + r.getResponseCode() };
    const page = JSON.parse(r.getContentText());
    all = all.concat(page);
    if (page.length < limit || offset > 900) break;
    offset += limit;
  }
  return { lista: all };
}

function lerRemessas() {
  if (!WISE_TOKEN) return { ok: false, error: 'sem_token' };
  const headers = { Authorization: 'Bearer ' + WISE_TOKEN };
  const perfil = perfilPessoal(headers);
  if (perfil.erro) return { ok: false, error: perfil.erro };
  const busc = buscarTransferencias(headers, perfil.id);
  if (busc.erro) return { ok: false, error: busc.erro };
  const transfers = busc.lista
    .filter(function (t) { return t.sourceCurrency === 'JPY' && t.targetCurrency === 'BRL'; })
    .map(function (t) {
      return {
        id: t.id,
        date: (t.created || '').slice(0, 10),
        jpy: t.sourceValue,
        brl: t.targetValue,
        rate: t.rate,
        status: t.status
      };
    })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return { ok: true, updatedAt: new Date().toISOString(), count: transfers.length, transfers: transfers };
}

/* ---- v2: extrato completo classificado ----
   Lê o feed de atividades do perfil (GET /v1/profiles/{id}/activities)
   e devolve só os movimentos em JPY, classificados:
   - envio  → transferência JPY→BRL (casada com a lista de transferências)
   - adicao → dinheiro adicionado ao saldo (depósito/top-up)
   - gasto  → cartão / gasto online
   - taxa   → taxa da Wise fora de uma transferência
   - outro  → qualquer outro movimento em JPY
   jpy vem COM SINAL: adicao > 0; envio/gasto/taxa < 0.
   O extrato formal (statement.json) é protegido por SCA para perfis
   fora de US/AU/NZ/SG/CA/MY — por isso o caminho é o feed de
   atividades, que é o que o token pessoal consegue ler. */
function limparTitulo(s) {
  return String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}
function parseValorDisplay(s) {
  // primaryAmount é TEXTO de exibição: "+ 20,000 JPY", "- 1,234.56 BRL → …"
  const limpo = String(s || '').replace(/<[^>]*>/g, '');
  const m = /([+-]?)\s*([\d][\d.,]*)\s*([A-Z]{3})/.exec(limpo);
  if (!m) return null;
  const v = parseFloat(m[2].replace(/,/g, ''));
  if (!isFinite(v)) return null;
  return { valor: (m[1] === '-' ? -1 : 1) * v, moeda: m[3] };
}
function lerAtividades() {
  if (!WISE_TOKEN) return { ok: false, error: 'sem_token' };
  const headers = { Authorization: 'Bearer ' + WISE_TOKEN };
  const perfil = perfilPessoal(headers);
  if (perfil.erro) return { ok: false, error: perfil.erro };
  const busc = buscarTransferencias(headers, perfil.id);
  if (busc.erro) return { ok: false, error: busc.erro };
  const porId = {};
  busc.lista.forEach(function (t) { porId[String(t.id)] = t; });

  let brutas = [];
  let cursor = null;
  for (let pagina = 0; pagina < 5; pagina++) {
    let url = 'https://api.wise.com/v1/profiles/' + perfil.id + '/activities?size=100';
    if (cursor) url += '&nextCursor=' + encodeURIComponent(cursor);
    const r = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return { ok: false, error: 'wise_atividades_' + r.getResponseCode() };
    const corpo = JSON.parse(r.getContentText());
    const lote = Array.isArray(corpo) ? corpo : (corpo.activities || []);
    brutas = brutas.concat(lote);
    cursor = Array.isArray(corpo) ? null : corpo.nextCursor;
    if (!cursor || !lote.length) break;
  }

  const activities = [];
  brutas.forEach(function (a) {
    const tipo = String(a.type || '').toUpperCase();
    const resId = a.resource && a.resource.id != null ? String(a.resource.id) : '';
    const titulo = limparTitulo(a.title || a.description || '');
    let kind = 'outro';
    let jpy = null;
    if (tipo === 'TRANSFER' && porId[resId]) {
      const t = porId[resId];
      if (t.sourceCurrency === 'JPY' && t.targetCurrency === 'BRL') {
        kind = 'envio';
        jpy = -Math.abs(Number(t.sourceValue) || 0);
      }
    }
    if (jpy === null) {
      const p = parseValorDisplay(a.primaryAmount);
      if (!p || p.moeda !== 'JPY') return; // só JPY entra no diário
      if (/DEPOSIT|TOP_?UP/.test(tipo)) { kind = 'adicao'; jpy = Math.abs(p.valor); }
      else if (/CARD/.test(tipo)) { kind = 'gasto'; jpy = -Math.abs(p.valor); }
      else if (/FEE/.test(tipo)) { kind = 'taxa'; jpy = -Math.abs(p.valor); }
      else if (tipo === 'TRANSFER') { kind = 'outro'; jpy = p.valor; }
      else { kind = 'outro'; jpy = p.valor; }
    }
    if (jpy === null || !isFinite(jpy) || jpy === 0) return;
    activities.push({
      id: String(a.id || (resId + '-' + (a.createdOn || ''))),
      date: String(a.createdOn || '').slice(0, 10),
      kind: kind,
      jpy: jpy,
      title: titulo,
      status: String(a.status || 'COMPLETED').toUpperCase()
    });
  });
  activities.sort(function (x, y) { return x.date < y.date ? 1 : -1; });
  return { ok: true, updatedAt: new Date().toISOString(), count: activities.length, activities: activities };
}

/* Diagnóstico de escopo: devolve SÓ o código HTTP de cada endpoint
   (nenhum dado) — serve pra confirmar se o token lê as atividades
   depois de atualizar a ponte. 200 = lê; 403 = token sem escopo. */
function diagnostico() {
  if (!WISE_TOKEN) return { ok: false, error: 'sem_token' };
  const headers = { Authorization: 'Bearer ' + WISE_TOKEN };
  const codigo = function (url) {
    try {
      const r = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true });
      return r.getResponseCode();
    } catch (e) { return -1; }
  };
  const perfil = perfilPessoal(headers);
  const out = { ok: true, endpoints: { profiles: perfil.erro ? -1 : 200 } };
  if (!perfil.erro) {
    out.endpoints.transferencias = codigo('https://api.wise.com/v1/transfers?profileId=' + perfil.id + '&limit=1');
    out.endpoints.atividades = codigo('https://api.wise.com/v1/profiles/' + perfil.id + '/activities?size=1');
  }
  return out;
}

// Rode esta função uma vez no editor para autorizar o acesso externo (UrlFetchApp).
function autorizarWise() {
  const r = lerRemessas();
  Logger.log(JSON.stringify(r).slice(0, 800));
}

// Depois de atualizar a ponte, rode esta função no editor: ela mostra
// no log se o token lê as atividades (atividades: 200) ou não (403).
function autorizarWiseV2() {
  Logger.log(JSON.stringify(diagnostico()));
  const a = lerAtividades();
  Logger.log(JSON.stringify(a).slice(0, 800));
}

// Comparação sem sair no primeiro caractere diferente (não vaza posição do erro).
function chaveConfere_(recebida, esperada) {
  const a = String(recebida || '');
  const b = String(esperada || '');
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}
