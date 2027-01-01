
/* Importar deste aparelho v3.3.10 (#13): Central le chaves Salro da mesma
   origem sem exibir/logar, preenche so vazio, selo de confirmacao.
   Rodar: node --test test/importar-aparelho.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('fontes do aparelho: salario/recibos/vendas + meu ir (mdi-nuvem)', () => {
  const s = ler('src/lib/storage.ts');
  for (const k of ['msj-driveUrl', 'msj-driveKey', 'rec-driveUrl', 'rec-driveKey',
    'ven-driveUrl', 'ven-driveKey', 'mdi-nuvem']) assert.match(s, new RegExp(k), k);
  assert.match(s, /export function importarDoAparelho/);
  /* so preenche vazio: nunca sobrescreve o que ja esta na Central */
  assert.match(s, /atuais\[id\]\.url\.trim\(\) \|\| fonte\.url/);
  assert.match(s, /atuais\[id\]\.key\.trim\(\) \|\| fonte\.key/);
  assert.doesNotMatch(s, /console\./);
});

test('Conexoes importa automatico ao abrir + botao + selo, sem mostrar valor', () => {
  const a = ler('src/components/Sheets.tsx');
  assert.match(a, /Importar deste aparelho/);
  assert.match(a, /aplicarImportacao\(base, false\)/);
  assert.match(a, /✓ deste aparelho/);
  assert.match(a, /Importado deste aparelho:/);
  assert.doesNotMatch(a, /console\./);
});

test('quadradinhos em todas as pontes, chave mascarada, versao 3.3.17', () => {
  const a = ler('src/components/Sheets.tsx');
  assert.doesNotMatch(a, /Copiar acesso/);
  assert.match(a, /QuadradinhosCopiarColar rotulo=\{`link/);
  assert.match(a, /Importar deste aparelho/);
  assert.doesNotMatch(a, /id !== 'cen' && values\[id\]\.url/);
  assert.match(a, /<SecretInput/);
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.17');
  assert.match(ler('public/sw.js'), /salro-central-v3-3-17/);
  assert.match(ler('STATUS.md'), /v3\.3\.17/);
  assert.match(ler('manual-dos-apps-central.md'), /Importar deste aparelho/);
});
