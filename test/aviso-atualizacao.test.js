
/* Aviso opcional de atualização 3.3.17: banner só quando a versão
   publicada é maior, dispensa vale 3 dias para aquela versão, texto diz
   que os dados continuam salvos, nada é forçado. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ler = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const NOVA = '3.3.17';
const MAIOR = '3.3.18';
const CHAVE = 'salro-aviso-atualizacao-central';

function elementoFalso(tag) {
  return {
    tag, children: [], style: {}, attrs: {}, listeners: {}, parentNode: null, textContent: '', id: '', type: '',
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(filho) { filho.parentNode = this; this.children.push(filho); return filho; },
    removeChild(filho) { this.children = this.children.filter((c) => c !== filho); filho.parentNode = null; },
    addEventListener(nome, fn) { (this.listeners[nome] = this.listeners[nome] || []).push(fn); },
  };
}

function textoDe(el) {
  return [el.textContent, ...el.children.map(textoDe)].join(' ');
}

/* Roda o aviso num aparelho de mentira: fetch responde a versão dada,
   localStorage guarda a dispensa, document monta o banner. */
async function rodarAviso({ versaoRemota, dispensa }) {
  const corpo = elementoFalso('body');
  const guardado = new Map();
  if (dispensa) guardado.set(CHAVE, JSON.stringify(dispensa));
  const janela = {
    localStorage: {
      getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
      setItem: (k, v) => guardado.set(k, v),
    },
    location: { pathname: '/app/', hash: '', assign() {} },
    setInterval: () => 0,
  };
  const documento = {
    body: corpo,
    visibilityState: 'visible',
    addEventListener() {},
    createElement: elementoFalso,
    getElementById: (id) => corpo.children.find((c) => c.id === id) || null,
  };
  const sandbox = {
    window: janela,
    document: documento,
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ versao: versaoRemota }) }),
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(ler('public/aviso-atualizacao.js'), sandbox);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  return { corpo, janela, guardado, banner: corpo.children.find((c) => c.id === 'salro-aviso-atualizacao') || null };
}

test('comparação de versões é numérica', async () => {
  const { janela } = await rodarAviso({ versaoRemota: NOVA });
  const cmp = janela.__salroAvisoAtualizacao.compararVersoes;
  assert.equal(janela.__salroAvisoAtualizacao.VERSAO_ATUAL, NOVA);
  assert.equal(cmp(NOVA, NOVA), 0);
  assert.equal(cmp(NOVA, MAIOR), -1);
  assert.equal(cmp(MAIOR, NOVA), 1);
  assert.equal(cmp('32.9', '32.13'), -1); // número, não texto
  assert.equal(cmp('v' + MAIOR, NOVA), 1);
});

test('banner só quando a versão publicada é maior', async () => {
  const igual = await rodarAviso({ versaoRemota: NOVA });
  assert.equal(igual.banner, null, 'mesma versão não avisa');
  const maior = await rodarAviso({ versaoRemota: MAIOR });
  assert.ok(maior.banner, 'versão maior avisa');
  const texto = textoDe(maior.banner);
  assert.match(texto, /Tem uma versão nova/);
  assert.ok(texto.includes(MAIOR), 'mostra a versão nova');
  assert.match(texto, /seus dados continuam salvos neste aparelho/);
  assert.match(texto, /nada muda se esperar/);
  assert.match(texto, /Atualizar agora/);
  assert.match(texto, /Agora não/);
  assert.equal(maior.banner.attrs.role, 'status');
});

test('dispensa vale 3 dias para aquela versão; versão ainda mais nova avisa', async () => {
  const agora = Date.now();
  const dispensada = await rodarAviso({
    versaoRemota: MAIOR,
    dispensa: { versao: MAIOR, ate: agora + 3 * 24 * 60 * 60 * 1000 },
  });
  assert.equal(dispensada.banner, null, 'dentro dos 3 dias não repete');

  const vencida = await rodarAviso({
    versaoRemota: MAIOR,
    dispensa: { versao: MAIOR, ate: agora - 1000 },
  });
  assert.ok(vencida.banner, 'depois dos 3 dias avisa de novo');

  const aindaMaisNova = await rodarAviso({
    versaoRemota: '3.3.19',
    dispensa: { versao: MAIOR, ate: agora + 3 * 24 * 60 * 60 * 1000 },
  });
  assert.ok(aindaMaisNova.banner, 'versão ainda mais nova avisa na hora');

  /* Tocar "Agora não" guarda a dispensa desta versão por 3 dias. */
  const toque = await rodarAviso({ versaoRemota: MAIOR });
  const botoes = toque.banner.children.flatMap((c) => c.children);
  const agoraNao = botoes.find((b) => b.textContent === 'Agora não');
  agoraNao.listeners.click[0]();
  const salvo = JSON.parse(toque.guardado.get(CHAVE));
  assert.equal(salvo.versao, MAIOR);
  assert.ok(salvo.ate > agora + 2.9 * 24 * 60 * 60 * 1000, 'dispensa de 3 dias');
  assert.equal(toque.corpo.children.length, 0, 'banner some ao dispensar');
});

test('versao.json publicado é a versão do package e do aviso', () => {
  const publicado = JSON.parse(ler('public/versao.json'));
  assert.equal(publicado.versao, NOVA);
  assert.match(publicado.novidade, /sem forçar/);
  const pkg = JSON.parse(ler('package.json')).version;
  assert.equal(pkg.replace(/\.0$/, ''), NOVA, 'package e versao.json iguais');
  assert.ok(ler('public/aviso-atualizacao.js').includes("VERSAO_ATUAL = '" + NOVA + "'"));
});

test('index carrega o aviso e o SW cacheia o aviso, nunca o versao.json', () => {
  assert.match(ler('index.html'), /<script defer src="\.\/aviso-atualizacao\.js"><\/script>/);
  for (const sw of ['public/sw.js']) {
    const fonte = ler(sw);
    assert.ok(fonte.includes('aviso-atualizacao.js'), sw + ' guarda o aviso no cache');
    assert.match(fonte, /versao\\\.json/, sw + ' deixa o versao.json fora do cache');
  }
  assert.doesNotMatch(ler('public/aviso-atualizacao.js'), /console\.log/);
});
