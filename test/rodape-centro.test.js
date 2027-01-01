import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const logo = ler('src/components/SalroLogo.tsx');
const rodape = logo.slice(logo.indexOf('export function SalroFooter'));

test('rodapé centrado padrão Manual: isotipo h-14 no meio, sem canto', () => {
  assert.ok(rodape.includes('text-center'));
  assert.ok(rodape.includes('flex flex-col items-center'));
  assert.ok(rodape.includes('className="h-14 w-auto select-none object-contain"'));
  assert.ok(!rodape.includes('justify-between'), 'sem duas colunas no canto');
  assert.ok(!rodape.includes('items-end'));
  assert.ok(!rodape.includes('h-12'));
  assert.equal((rodape.match(/Valorizando cada momento\./g) || []).length, 1);
});

test('versão 14px legível, atalhos mantidos e ajuda 44px centrada', () => {
  assert.ok(rodape.includes('text-sm text-[#FFFCF5]/85'));
  assert.ok(!rodape.includes('text-[11.5px]'));
  for (const rotulo of ['Hoje', 'Vida', 'Apps', 'Conexões']) assert.ok(rodape.includes(rotulo), rotulo);
  assert.ok(rodape.includes('justify-center'));
  assert.ok(rodape.includes('href="https://salro.com.br/faq/"'));
  assert.ok(rodape.includes('min-h-[44px]'));
  assert.ok(rodape.includes('Ajuda · dúvidas frequentes'));
});

test('frase só no rodapé (fora da tela de entrada)', () => {
  assert.ok(!ler('src/components/AuthGate.tsx').includes('Valorizando cada momento'));
});

test('versão 3.3.17 em package, SW, manual e STATUS', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.17');
  assert.ok(ler('public/sw.js').includes('salro-central-v3-3-17'));
  assert.ok(ler('manual-dos-apps-central.md').includes('Central v3.3.17'));
  assert.ok(ler('STATUS.md').includes('v3.3.17'));
  assert.ok(ler('index.html').includes('?v=3.3.17'));
});
