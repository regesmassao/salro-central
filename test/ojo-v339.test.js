/* OJO v3.3.9 (padrão Salário V6.7.12): hero benefício gigante, papel
   claro, violeta nunca pinta valor, Hoje curto atalhos/dobras, zero
   função removida. Rodar: node --test test/ojo-v339.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('hero benefício gigante: a vida está progredindo, sobra clamp 44-56', () => {
  const h = ler('src/components/HojeTab.tsx');
  assert.match(h, /A vida está progredindo/);
  assert.match(h, /clamp\(44px,11vw,56px\)/);
  assert.match(h, /font-\[850\]/);
  assert.match(h, /border-t-4 border-t-\[#7C5CD6\]/);
  assert.match(h, /sobra > 0 \? 'text-\[#4ADE80\]'/);
  assert.match(h, /sobra < 0 \? 'text-\[#F87171\]'/);
});

test('papel #FFF8EC, cartão #FFFDF8, violeta acento, fonte 17', () => {
  const css = ler('src/index.css');
  assert.match(css, /--background: #FFF8EC/);
  assert.match(css, /--card: #FFFDF8/);
  assert.match(css, /--color-salro-violet: #7C5CD6/);
  assert.match(css, /font-size: 17px/);
  assert.match(css, /details\.salro-dobra > summary/);
});

test('violeta nunca pinta valor (sem text violeta em número)', () => {
  for (const f of ['src/components/HojeTab.tsx', 'src/components/VidaTab.tsx', 'src/components/AppsTab.tsx']) {
    const s = ler(f);
    assert.doesNotMatch(s, /tabular-nums[^"']*text-\[#7C5CD6\]/, f);
    assert.doesNotMatch(s, /text-\[#7C5CD6\][^"']*tabular-nums/, f);
  }
});

test('Hoje curto: atalhos 104px + dobras 60px toque-abre', () => {
  const h = ler('src/components/HojeTab.tsx');
  assert.match(h, /aria-label="Atalhos"/);
  assert.match(h, /min-h-\[104px\]/);
  assert.equal((h.match(/salro-dobra rounded/g) || []).length, 2);
  assert.match(h, /Seus apps em detalhe/);
  assert.match(h, /Remessas e checklist/);
  assert.match(h, /min-h-\[60px\]/);
});

test('zero função removida: 4 abas, Painel, Remessas, Conexões, olho, ciclo', () => {
  const app = ler('src/App.tsx');
  for (const t of ["label: 'Hoje'", "label: 'Vida'", "label: 'Apps'", "label: 'Mais'"]) assert.ok(app.includes(t), t);
  assert.match(app, /Ocultar valores/);
  assert.match(app, /h-\[68px\]/);
  const sheets = ler('src/components/Sheets.tsx');
  assert.match(sheets, /Copiar acesso/);
  assert.match(sheets, /inclui a chave secreta: cole só onde confiar/);
  assert.match(sheets, /CicloSheet/);
  assert.match(sheets, /Importar deste aparelho/);
  assert.match(ler('src/components/VidaTab.tsx'), /Painel da Vida/);
  assert.match(ler('src/components/HojeTab.tsx'), /Remessas Japão/);
});

test('toque maior: botão 58, campo 52/16, olho segredo 52', () => {
  assert.match(ler('src/components/ui/button.tsx'), /min-h-\[58px\]/);
  assert.match(ler('src/components/ui/input.tsx'), /min-h-\[52px\][^']*text-\[16px\]/);
  assert.match(ler('src/components/ui/input.tsx'), /SecretInput/);
});

test('versão 3.3.9 em package, manifest absoluto, SW e rodapé', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.9');
  const man = JSON.parse(ler('public/manifest.webmanifest'));
  assert.equal(man.id, '/salro-central/');
  for (const ic of man.icons) assert.match(ic.src, /^\/salro-central\/icon[-\w.]*\?v=3\.3\.9$/);
  assert.match(ler('public/sw.js'), /salro-central-v3-3-9/);
  assert.match(ler('src/components/SalroLogo.tsx'), /Salro Central v3\.3\.9/);
  assert.match(ler('manual-dos-apps-central.md'), /v3\.3\.9/);
  assert.match(ler('STATUS.md'), /v3\.3\.9/);
});
