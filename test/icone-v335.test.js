/* Ícone v3.3.5: a fonte base64 em icones/ decodifica para PNG válido,
   no tamanho certo, sha256 batendo (o build emite os PNGs no dist).
   Rodar: node --test test/icone-v335.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ESPERADO = {
  'favicon-32.png': 32,
  'icon-180.png': 180,
  'icon-192.png': 192,
  'icon-512.png': 512,
  'icon-maskable-192.png': 192,
  'icon-maskable-512.png': 512
};

function icones() {
  const dir = path.join(raiz, 'icones');
  const saida = new Map();
  for (const nome of fs.readdirSync(dir).filter((n) => n.endsWith('.b64')).sort()) {
    const linhas = fs.readFileSync(path.join(dir, nome), 'utf8').split('\n').filter(Boolean);
    for (let i = 0; i < linhas.length; i += 2) {
      const [arquivo, sha] = linhas[i].split(' ');
      saida.set(arquivo, { sha, dados: Buffer.from(linhas[i + 1], 'base64') });
    }
  }
  return saida;
}

test('icones v3.3.5: PNG valido, tamanho e sha256 batem', () => {
  const mapa = icones();
  for (const [arquivo, lado] of Object.entries(ESPERADO)) {
    const item = mapa.get(arquivo);
    assert.ok(item, 'falta fonte do icone: ' + arquivo);
    assert.equal(createHash('sha256').update(item.dados).digest('hex'), item.sha, arquivo + ' sha256');
    assert.deepEqual([...item.dados.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], arquivo + ' nao e PNG');
    assert.equal(item.dados.readUInt32BE(16), lado, arquivo + ' largura');
    assert.equal(item.dados.readUInt32BE(20), lado, arquivo + ' altura');
  }
});

test('manifest e index apontam pros PNGs (cache-bust v3.3.12 absoluto)', () => {
  const man = JSON.parse(fs.readFileSync(path.join(raiz, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(man.background_color, '#090E1C');
  const srcs = man.icons.map((i) => i.src);
  for (const s of ['/salro-central/icon-192.png?v=3.3.12', '/salro-central/icon-512.png?v=3.3.12', '/salro-central/icon-maskable-512.png?v=3.3.12']) {
    assert.ok(srcs.includes(s), 'manifest sem ' + s);
  }
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  assert.ok(html.includes('apple-touch-icon" href="/salro-central/icon-180.png?v=3.3.12"'), 'apple-touch-icon 180');
  assert.ok(html.includes('/salro-central/favicon-32.png?v=3.3.12'), 'favicon');
});

test('versao exibida e 3.3.12', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '3.3.12');
  const logo = fs.readFileSync(path.join(raiz, 'src/components/SalroLogo.tsx'), 'utf8');
  assert.ok(logo.includes('Salro Central v3.3.12'));
  assert.ok(!logo.includes('v3.3.7'), 'versao velha no rodape');
});
