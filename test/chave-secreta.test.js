/* Chave/senha nunca visíveis por padrão (auditoria 2026-12-31):
   type=password, autocomplete off, olho rotulado mostrar/ocultar e
   nenhum console.* logando segredo. Rodar: node --test test/chave-secreta.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('SecretInput nasce mascarado, autocomplete off, olho rotulado', () => {
  const c = ler('src/components/ui/input.tsx');
  assert.match(c, /export function SecretInput/);
  assert.match(c, /useState\(false\)/);
  assert.match(c, /type=\{show \? 'text' : 'password'\}/);
  assert.match(c, /autoComplete="off"/);
  assert.match(c, /aria-pressed=\{show\}/);
  assert.match(c, /aria-label=\{`\$\{show \? 'Ocultar' : 'Mostrar'\} \$\{label\}`\}/);
  assert.match(c, /visibilitychange/);
  assert.doesNotMatch(c, /console\./);
});

test('chaves das pontes usam SecretInput rotulado por ponte', () => {
  const s = ler('src/components/Sheets.tsx');
  assert.match(s, /<SecretInput\s+id=\{`conn-chave-\$\{id\}`\}\s+label=\{`chave secreta \$\{CONN_KEYS\[id\]\.label\}`\}/);
  assert.doesNotMatch(s, /placeholder="Chave secreta da ponte"[^>]*type="text"/);
  assert.match(s, /QuadradinhosCopiarColar rotulo=\{`chave secreta/);
  assert.doesNotMatch(s, /Copiar acesso/);
});

test('senhas do login e nova usam SecretInput; sem current/new-password', () => {
  const a = ler('src/components/AuthGate.tsx');
  assert.match(a, /<SecretInput\s+id="authPass"\s+label="senha"/);
  assert.match(a, /<SecretInput id="authPassNova" label="senha nova"/);
  assert.doesNotMatch(a, /autoComplete="(current|new)-password"/);
  assert.match(a, /autoComplete="off" aria-label="Código de 6 números"/);
});

test('nenhum console.* em produção (segredo nunca logado)', () => {
  const arquivos = [];
  (function anda(dir) {
    for (const nome of fs.readdirSync(dir)) {
      const p = path.join(dir, nome);
      if (fs.statSync(p).isDirectory()) anda(p);
      else if (/\.(ts|tsx|js)$/.test(nome)) arquivos.push(p);
    }
  })(path.join(raiz, 'src'));
  for (const p of arquivos) {
    assert.doesNotMatch(fs.readFileSync(p, 'utf8'), /console\.(log|debug|info|warn|error)\s*\(/, path.relative(raiz, p));
  }
});

test('versão 3.3.16 e cache-bust novos', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.16');
  assert.match(ler('src/components/SalroLogo.tsx'), /Salro Central v3\.3\.16/);
  assert.match(ler('index.html'), /manifest\.webmanifest\?v=3\.3\.16/);
  assert.match(ler('public/manifest.webmanifest'), /icon-192\.png\?v=3\.3\.16/);
});
