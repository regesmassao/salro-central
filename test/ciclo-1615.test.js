'use strict';
/* Regressão v3.3.3: migração única do ciclo 26→25 para 16→15
   (holerite fecha dia 15, paga dia 25). Roda uma vez pela flag
   central-cycleFix1615; outro valor ou sem valor ficam intactos;
   quem fecha dia 25 de verdade volta nos Ajustes e não repete.
   Rodar: node --test test/ciclo-1615.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../app.js');
const raiz = path.join(__dirname, '..');

/* Espelha a fiação do app.js sobre um localStorage falso. */
function migrar(storage) {
  if (!storage.getItem('central-cycleFix1615')) {
    const fix = C.cycleFix1615(storage.getItem('central-cycleCloseDay') || '');
    if (fix) {
      storage.setItem('central-cycleCloseDay', fix.closeDay);
      storage.setItem('central-cycleStartDay', fix.startDay);
    }
    storage.setItem('central-cycleFix1615', '1');
  }
}
function aparelho(inicial) {
  const m = new Map(Object.entries(inicial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    dump: () => Object.fromEntries(m),
  };
}

test('ciclo salvo 26→25 migra para 16→15 e grava a flag', () => {
  const st = aparelho({ 'central-cycleStartDay': '26', 'central-cycleCloseDay': '25', 'central-checklist': '[]' });
  migrar(st);
  assert.equal(st.getItem('central-cycleStartDay'), '16');
  assert.equal(st.getItem('central-cycleCloseDay'), '15');
  assert.equal(st.getItem('central-cycleFix1615'), '1');
  assert.equal(st.getItem('central-checklist'), '[]', 'dados intactos');
});

test('flag impede repetir: voltar a 26→25 nos Ajustes fica', () => {
  const st = aparelho({ 'central-cycleStartDay': '26', 'central-cycleCloseDay': '25' });
  migrar(st);
  st.setItem('central-cycleStartDay', '26');
  st.setItem('central-cycleCloseDay', '25');
  migrar(st);
  assert.equal(st.getItem('central-cycleStartDay'), '26');
  assert.equal(st.getItem('central-cycleCloseDay'), '25');
});

test('outro ciclo salvo fica intacto (só grava a flag)', () => {
  const st = aparelho({ 'central-cycleStartDay': '11', 'central-cycleCloseDay': '10' });
  migrar(st);
  assert.equal(st.getItem('central-cycleStartDay'), '11');
  assert.equal(st.getItem('central-cycleCloseDay'), '10');
  assert.equal(st.getItem('central-cycleFix1615'), '1');
});

test('sem ciclo salvo: nada inventado, flag gravada uma vez', () => {
  const st = aparelho({});
  migrar(st);
  assert.deepEqual(st.dump(), { 'central-cycleFix1615': '1' });
  assert.equal(C.cycleFix1615(''), null);
  assert.equal(C.cycleFix1615(null), null);
  assert.equal(C.cycleFix1615('15'), null);
  assert.deepEqual(C.cycleFix1615('25'), { startDay: '16', closeDay: '15' });
});

test('fonte: migração roda antes da leitura do ciclo, nas chaves certas', () => {
  const app = fs.readFileSync(path.join(raiz, 'app.js'), 'utf8');
  const iMigra = app.indexOf("store.getRaw('central-cycleFix1615'");
  const iLeitura = app.indexOf('const cycleCloseDay = () =>');
  assert.ok(iMigra > -1 && iLeitura > -1 && iMigra < iLeitura, 'migração antes da leitura');
  assert.ok(app.includes('store.setRaw(LS.cycleCloseDay, fixCiclo.closeDay)'));
  assert.ok(app.includes('store.setRaw(LS.cycleStartDay, fixCiclo.startDay)'));
  assert.ok(app.includes("store.setRaw('central-cycleFix1615', '1')"));
});
