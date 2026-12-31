import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* Lógica de verdade (Node com type-stripping importa o .ts direto);
   em Node antigo sem suporte, os testes de fonte abaixo seguram. */
let calc = null;
try {
  calc = await import('../src/lib/salroCalc.ts');
} catch {
  calc = null;
}

const serieSobra = [
  { ym: '2026-09', net: 400000, saiu: 300000, sobra: 100000 },
  { ym: '2026-10', net: 400000, saiu: 310000, sobra: 90000 },
  { ym: '2026-11', net: 400000, saiu: 290000, sobra: 110000 },
  { ym: '2026-12', net: 400000, saiu: 100000, sobra: 300000 }
];
const venVazio = { vendas: [], despesas: [], config: { taxPct: 20, fees: { kiwify: { pct: 8.99, fixed: 2.49 } } } };
const venda = (date) => ({ id: date, date, gross: 197, channel: 'kiwify', status: 'ativa' });

test('automático: sobra + investe + sem venda = Trabalhador → Jogador', { skip: !calc }, () => {
  const s = calc.sinaisLiberdade({
    serie: serieSobra, ymAtual: '2026-12', venData: venVazio,
    patrimonio: 60000, metaValor: 2000000, prov12: 3000
  });
  assert.equal(s.automaticoId, 'trabalhador');
  assert.equal(s.transicaoId, 'jogador');
  assert.equal(s.sinais.length, 3);
  assert.match(s.sinais[0].fonte, /Salário \+ Recibos/);
  assert.match(s.sinais[2].texto, /primeira venda real a um estranho/);
});

test('automático: primeira venda = Jogador; 3 meses de lucro consolida', { skip: !calc }, () => {
  const uma = calc.sinaisLiberdade({
    serie: serieSobra, ymAtual: '2026-12',
    venData: { ...venVazio, vendas: [venda('2026-11-10')] },
    patrimonio: 60000, metaValor: 2000000
  });
  assert.equal(uma.automaticoId, 'jogador');
  assert.equal(uma.consolidadoJogador, false);

  const tres = calc.sinaisLiberdade({
    serie: serieSobra, ymAtual: '2026-12',
    venData: { ...venVazio, vendas: [venda('2026-09-10'), venda('2026-10-10'), venda('2026-11-10')] },
    patrimonio: 60000, metaValor: 2000000
  });
  assert.equal(tres.automaticoId, 'jogador');
  assert.equal(tres.consolidadoJogador, true);
  assert.equal(tres.sequenciaLucro, 3);
  /* Construtor nunca é automático: depende de automação/equipe. */
  assert.notEqual(tres.automaticoId, 'construtor');
});

test('automático: sem evidência não inventa nível; meta cheia = Arquiteto', { skip: !calc }, () => {
  const nada = calc.sinaisLiberdade({ serie: [], ymAtual: '2026-12', venData: null, patrimonio: null });
  assert.equal(nada.automaticoId, null);
  const meta = calc.sinaisLiberdade({
    serie: serieSobra, ymAtual: '2026-12', venData: venVazio,
    patrimonio: 2000000, metaValor: 2000000
  });
  assert.equal(meta.automaticoId, 'arquiteto');
  const semSobra = calc.sinaisLiberdade({
    serie: [{ ym: '2026-11', net: 300000, saiu: 300000, sobra: 0 }],
    ymAtual: '2026-12', venData: venVazio, patrimonio: 0, metaValor: 2000000
  });
  assert.equal(semSobra.automaticoId, 'sobrevivente');
});

test('manual prevalece com selo; placar antigo é só reserva', { skip: !calc }, () => {
  const m = calc.nivelMedidor({ manualId: 'trabalhador', automaticoId: 'jogador', transicaoId: null });
  assert.equal(m.atual.id, 'trabalhador');
  assert.equal(m.origem, 'manual');
  assert.equal(m.automatico.id, 'jogador');
  assert.equal(m.transicaoPara.id, 'jogador');
  const p = calc.nivelMedidor({ placar: { nivelAtual: 'trabalhador', emTransicaoPara: 'jogador' } });
  assert.equal(p.origem, 'placar');
  const vazio = calc.nivelMedidor({});
  assert.equal(vazio.atual, null);
  assert.equal(vazio.niveis.length, 8);
});

test('tela: escada tocável, manual persistido, selo e fonte de cada sinal', () => {
  const v = ler('src/components/VidaTab.tsx');
  assert.match(v, /escolherNivel\(n\.id\)/);
  assert.match(v, /aria-pressed=\{n\.estado === 'atual'\}/);
  assert.match(v, /LS\.nivelManual/);
  assert.match(v, /Selo: manual/);
  assert.match(v, /Selo: automático/);
  assert.match(v, /De onde vem cada sinal/);
  assert.match(v, /Usar o automático/);
  assert.match(ler('src/lib/storage.ts'), /central-nivel-liberdade-manual/);
  assert.match(ler('src/App.tsx'), /venData=\{effective\.venData\}/);
});

test('versão 3.3.16, manual e STATUS na mesma entrega', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.16');
  assert.match(ler('public/sw.js'), /salro-central-v3-3-16/);
  assert.match(ler('manual-dos-apps-central.md'), /v3\.3\.16/);
  assert.match(ler('manual-dos-apps-central.md'), /Medidor de Liberdade/);
  assert.match(ler('STATUS.md'), /v3\.3\.16/);
});
