# STATUS — Salro Central

> Onde o trabalho parou. Ler antes de mexer; atualizar na mesma entrega.
> Nunca bloqueia publicar — só evita refazer o que já foi feito.

## Última entrega
- **v3.3.9 (2026-12-31, issue #17)** — chave brapi em Conexões e pontes:
  cartão "Cotações automáticas (brapi.dev)" com `SecretInput` mascarado
  + olho Mostrar/Ocultar e botão "Copiar chave" com aviso; salva só
  neste aparelho (`central-brapi-token`, fora de backup) e também na
  chave do Meu IR (`mdi-brapi-token`) para compartilhar neste aparelho.
  Importa sozinha do Meu IR neste aparelho sem sobrescrever nem mostrar
  valor (selo "✓ deste aparelho"). Ao sincronizar, busca cotações de
  ações/FIIs/ETFs da carteira lida do Meu IR e atualiza só as quotes do
  cache; Tesouro segue manual; falha mantém cotações anteriores.
  Versão/cache-bust/SW 3.3.9; manual + teste `test/brapi.test.js` na
  mesma versão. Dados/sync/login/chaves das pontes intactos.
  Rollback: reverter o merge da v3.3.9.
- **v3.3.8 (2026-12-31, issue #13)** — Importar deste aparelho: ao abrir
  Conexões, a Central lê link+chave já salvos por outro app Salro na mesma
  origem (`msj-driveUrl/Key`, `rec-driveUrl/Key`, `ven-driveUrl/Key`,
  `mdi-nuvem` do Meu IR) e preenche só campo vazio, salvando nas chaves
  da Central, sem exibir/logar valor; confirmação só com selo
  "✓ deste aparelho" + botão "Importar deste aparelho" para repetir.
  "Copiar acesso" (v3.3.6) conferido e estendido à Ponte da Central.
  Versão/cache-bust/SW 3.3.8; manual + teste
  `test/importar-aparelho.test.js` na mesma versão. Dados/sync/login/
  manifest absoluto intactos. Testes relevantes 18/18 + lint + build; ciclo-1615/icone-v335 legados ja falhavam antes. Rollback: reverter o merge da v3.3.8.
- **v3.3.7 (2026-12-31, issue #11)** — login só na primeira vez:
  sessão em localStorage (`sm-conta`, token revogável, nunca senha) com
  `liberados` lembrados; falha de rede/5xx honra sessão já validada
  (servidor reconfere online; reembolso/revogação valem lá), 401 limpa
  só o token e mantém e-mail preenchido; `storage.persist()` best-effort.
  Manifest/index absolutos `/salro-central/` (id/start_url/scope/ícones
  `?v=3.3.7`, apple-touch/title) e SW novo `public/sw.js`
  (network-first, só GET same-origin — nunca API/pontes com chave)
  registrado em `main.tsx` no escopo absoluto. Chave secreta
  mascarada+olho reconfirmada (v3.3.6, teste). Manual+teste
  `test/login-persistente.test.js` na mesma versão. Dados/sync intactos
  (nenhuma chave de dados tocada). Rollback: reverter o merge da v3.3.7
  (SW antigo sai no próximo registro; dados locais intactos).
- **v3.3.6 (2026-12-31)** — chave/senha mascaradas com olho: auditoria
  achou chaves das pontes e senhas já `type=password`, mas sem olho e
  senha de login com `current-password`; nenhum `console.*` em produção.
  `SecretInput` (ui/input.tsx) nasce mascarado, `autocomplete off`, olho
  rotulado Mostrar/Ocultar, remascara ao sair do app; usado nas 6 chaves
  das pontes, senha de login e senha nova. Botão “Link” virou “Copiar
  acesso” avisando que inclui a chave. Cache-bust `?v=3.3.6` (sem SW
  nesta stack); teste `test/chave-secreta.test.js`; manual atualizado.
  Dados/sync/login intactos. Rollback: reverter o merge da v3.3.6.
- **v3.3.5 (2026-12-31)** — ícone escuro papel claro: fundo `#090E1C`,
  isotipo `#FFF8EC`, faísca Violeta Cósmico `#7C5CD6`. PNGs
  `public/icon-180.png` (apple-touch), `icon-192/512.png` (any),
  `icon-maskable-192/512.png`, `favicon-32.png`; `icon.svg` recoloreado;
  manifest + `index.html` com cache-bust `?v=3.3.5`; versão no rodapé e
  no Manual da Central. Dados/sync intactos (nenhuma chave de
  localStorage tocada). Issue #7.
- PNG binário não sobe pelo conector GitHub (conteúdo é texto UTF-8 e
  corrompe os bytes — conferido por sha256; workflow novo também é
  barrado, 403 sem permissão de workflows). Fonte dos PNGs em
  `icones/*.b64` (nome + sha256 + base64); o plugin `iconesPng` do
  `vite.config.ts` decodifica, confere o sha256 e emite os PNGs na
  raiz do `dist` a cada build/deploy.

## Estado
- Stack atual: React + TypeScript + Vite + Tailwind v4 (migração
  2026-12-29); deploy GitHub Pages pelo workflow `deploy-pages.yml`
  a cada push na `main`. SW network-first desde a v3.3.7 (`public/sw.js`, cache por versão);
  ícone/manifest também com cache-bust `?v=` da versão.
- Testes: `node --test test/untangle-minimo.test.js` (regra da casa),
  `test/hubs.test.js` (hubs + ícones do manifest existem),
  `test/icone-v335.test.js` (PNGs: assinatura, tamanho, cores, versão).

## Aberto / próximo
- Redesign Central + ícones exclusivos desenhados: exemplo primeiro,
  publicar só com OK do Reges (regra 2026-12-21) — o ícone v3.3.5 é o
  exemplo escuro aprovado em 2026-12-31.
- `test/mutation-historica.test.js` ainda lê `sw.js`/`index.html` da
  stack antiga (pré-Vite) — revisar numa entrega própria.
