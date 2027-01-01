# STATUS — Salro Central

> Onde o trabalho parou. Ler antes de mexer; atualizar na mesma entrega.
> Nunca bloqueia publicar — só evita refazer o que já foi feito.

## Última entrega
- **v3.3.17 (2027-01-01) aviso opcional de atualização** — Reges:
  avisar quem usa versão anterior, sem forçar, linguagem leigo/idoso,
  dados seguros (igual nos 6 apps). Novo `public/aviso-atualizacao.js`
  + `public/versao.json`: ao abrir, ao voltar para a aba e a cada
  30 min busca `./versao.json` sem cache; versão publicada maior =
  banner no topo (papel #FFFCF5, marinho, violeta #7C5CD6 só detalhe,
  botões >=52px) "Tem uma versão nova da Salro Central", dados
  continuam salvos neste aparelho, "Atualizar agora" (recarrega com
  ?atualizado=<versao>) ou "Agora não" (avisa de novo só depois de
  3 dias para aquela versão; versão ainda mais nova avisa na hora;
  dispensa em `salro-aviso-atualizacao-central`). Nunca apaga/migra
  dado, nunca força; sem internet = silêncio. `index.html` carrega o
  aviso (defer, relativo p/ subpath); SW guarda o aviso no cache novo
  `salro-central-v3-3-17` e NÃO cacheia `versao.json`. Versão/cache-bust
  3.3.17 (package, index, manifest absoluto, rodapé, manual no app +
  manual-dos-apps-central.md); teste test/aviso-atualizacao.test.js
  (+ pins antigos). Limite honesto: versão antiga sem este código não
  mostra o banner desta vez (network-first já traz a nova ao abrir com
  internet); daqui em diante toda versão futura avisa dentro do app.
  Dados/login/chaves/pontes/preço intactos. Rollback: reverter merge
  v3.3.17 (volta v3.3.16). Falta: conferência iPhone do Reges; site
  Atualizações na mesma entrega (outro agente); Figma.
- **v3.3.16 (2026-12-31) rodapé centrado, padrão do Manual** — Reges:
  isotipo no MEIO em todos os rodapés. Central saiu do canto (duas
  colunas) para centrado igual ao Manual: isotipo oficial sozinho h-14
  no meio, filete violeta #7C5CD6 só detalhe, frase só no rodapé,
  descrição e atalhos Hoje/Vida/Apps/Conexões centrados (mantidos),
  versão 14px #FFFCF5/85 centrada, ajuda centrada >=44px "Ajuda ·
  dúvidas frequentes" -> https://salro.com.br/faq/ (rota real conferida
  ao vivo; sem página suporte/contato no site nem rota de suporte no
  app — rótulo honesto). Versão/cache-bust/SW 3.3.16, manual + teste
  test/rodape-centro.test.js na mesma entrega. Dados/login/chaves/
  pontes/preço intactos. Rollback: reverter merge v3.3.16 (volta
  v3.3.15). Falta: conferência iPhone do Reges; Figma; topo/sidebar/
  hero/login ainda árvore desenhada (fora do escopo rodapé).
- **v3.3.15 (2026-12-31, issue #28) isotipo oficial sozinho no rodapé** —
  Reges apontou o isotipo errado no rodapé (árvore desenhada no código
  com "Salro Central" ao lado). Correção: asset oficial
  `salro-mark-light.png` (mesmo do Manual, sha256
  `c615c3af…864a0`) sozinho no rodapé, sem "Salro" ao lado, filete
  violeta `#7C5CD6` só detalhe, "Valorizando cada momento." só no
  rodapé (saiu da tela de entrada/AuthGate), versão v3.3.15 visível
  no rodapé/manual/Sheets. PNG pela rota da casa:
  `icones/isotipo-rodape-v3315.b64` (nome + sha256 + base64), plugin
  do vite emite `salro-mark-light.png` no dist e confere o sha256;
  SW cache `salro-central-v3-3-15` com o PNG no SHELL. Sem suporte
  novo no rodapé (a Central não tinha padrão de suporte; atalhos
  Hoje/Vida/Apps/Conexões mantidos). Dados do casal/login/chaves/
  pontes/preço intactos (nenhum arquivo dessas áreas alterado além
  da frase removida do AuthGate). Manual + teste
  `test/rodape-isotipo.test.js` na mesma versão; foto antes/depois
  fictícia em `central-rodape-antes-depois-2026-12-31/` (goal files).
  Auditoria: topo/sidebar/hero/login ainda usam a árvore desenhada
  (`SalroIsotype`) e o `icon.svg` idem — fora do escopo rodapé,
  corrigir em entrega própria se o Reges quiser. Rollback: reverter
  o merge da v3.3.15 (volta v3.3.14; dados locais intactos).
- **v3.3.14 (2026-12-31) papel #FFFCF5; anterior v3.3.13** — Medidor de Liberdade corrigido: dizia
  "Nível ainda não definido" e não dava para selecionar. Causa:
  `nivelMedidor` só lia `irData.placarLiberdade`, campo que nenhum app
  gravava (só existia no demo), e a escada na VidaTab era texto parado.
  Correção: escada tocável (toque marca violeta, `aria-pressed`),
  seleção manual persistida neste aparelho (`central-nivel-liberdade-manual`,
  fora de backup) prevalecendo com selo manual; sem manual, automático
  conservador dos dados já sincronizados via `sinaisLiberdade`
  (sobra Salário−Recibos últimos meses fechados ¥; patrimônio/% meta
  R$2M Meu IR; vendas/meses/lucro líquido 3 meses Salro Vendas com a
  conta de taxa/reserva da config do backup — sem config não inventa),
  fonte de cada sinal na tela, botão "Usar o automático", placar
  antigo só reserva. Portões 6A: trabalhador→jogador 1ª venda estranho
  (ressalva família/teste no sinal), consolida lucro+ 3 meses,
  arquiteto meta 100%; construtor/soberano/visionário só manual.
  App passa `venData` à VidaTab; demo ganhou config/despesas.
  Versão/cache-bust/SW 3.3.13; manual + teste
  `test/medidor-liberdade.test.js` na mesma versão. Dados/chaves/login/
  quadradinhos/OJO intactos. Rollback: reverter merge v3.3.13 (chave
  manual órfã é inofensiva).
- **v3.3.12 (2026-12-31)** — bug Recibos JP: sincronizava com ✓ mas
  cartão ficava "Sem conexão / Configure a ponte". Causa: cache da
  ponte guardava o backup inteiro (foto data:image + OCR por item,
  vários MB), estourava a cota do localStorage e `store.set` engolia
  o erro em silêncio. Correção: `compactarCachePonte` guarda só
  campos usados (rec: id/type/date/store/place/amount/category/
  dueDate/validUntil/paid; demais pontes sem photo/foto/ocrText nem
  data: longo), `validarLeituraPonte` exige items[] no Recibos e
  exists!==false, `store.set` retorna boolean e o ✓ só sai após
  gravar; erro mostra motivo. Teste `test/recibos-cache-leve.test.js`.
  Dados/chaves/login intactos. Rollback: reverter merge v3.3.12.
- **v3.3.11 (2026-12-31, issue #20)** — quadradinhos copiar/colar por
  campo: Reges reclamou do botão "Copiar acesso" por ponte. Conexões e
  pontes: dois quadradinhos pequenos (38px, copiar = dois quadrados,
  colar = prancheta) ao lado de CADA campo — link+chave das 6 pontes e
  chave brapi (v3.3.10 já mergeada, incluída). Copia/cola só aquele
  campo (clipboard write/read + fallback manual toque-e-segure),
  aria-label/title por campo, aviso tratar como senha ao copiar
  chave/brapi, mascarado+olho e Importar deste aparelho mantidos,
  valor nunca exibido/logado. Botões "Copiar acesso"/"Copiar chave"
  removidos. Regra da casa: campo que pode precisar copiar/colar nasce
  com quadradinhos, sem botão/cartão grande escrito. Versão/cache-bust/
  SW 3.3.11; manual + teste `test/copiar-colar-quadradinhos.test.js` na
  mesma versão. Dados/sync/login intactos (colar só preenche o campo;
  Salvar continua manual). Rollback: reverter o merge da v3.3.11.
- **v3.3.10 (2026-12-31, issue #17)** — chave brapi em Conexões e pontes:
  cartão "Cotações automáticas (brapi.dev)" com `SecretInput` mascarado
  + olho Mostrar/Ocultar e botão "Copiar chave" com aviso; salva só
  neste aparelho (`central-brapi-token`, fora de backup) e também na
  chave do Meu IR (`mdi-brapi-token`) para compartilhar neste aparelho.
  Importa sozinha do Meu IR neste aparelho sem sobrescrever nem mostrar
  valor (selo "✓ deste aparelho"). Ao sincronizar, busca cotações de
  ações/FIIs/ETFs da carteira lida do Meu IR e atualiza só as quotes do
  cache; Tesouro segue manual; falha mantém cotações anteriores.
  Versão/cache-bust/SW 3.3.10; manual + teste `test/brapi.test.js` na
  mesma versão. Dados/sync/login/chaves das pontes intactos.
  Rollback: reverter o merge da v3.3.10.
- **v3.3.9 (2026-12-31, OJO Salário V6.7.12)** — etapa 1:
  STATUS/manual lidos via conector GitHub em pasta nova
  (`central-ojo-fresh-20261231`, head `ea4ecc8` v3.3.7; durante o trabalho a v3.3.8 Importar deste aparelho (#13, merge `ed886b9`) entrou na main — OJO rebaseado sobre ela como v3.3.9, Importar preservado); cópia local
  antiga NÃO usada. Plano: hero benefício gigante "a vida está
  progredindo", papel `#FFF8EC`, marinho + violeta `#7C5CD6` (nunca
  pinta valor), fonte/toque maiores, Hoje curto com atalhos/dobras,
  zero função removida (4 abas, Painel da Vida, Remessas, Conexões
  pontes mascaradas/Copiar acesso, olho, ciclo editável, login
  memorizado, manifest absoluto `/salro-central/`).
  Etapa 2: OJO aplicado — hero "A vida está progredindo" sobra ¥
  clamp 44–56px/850 (verde `#4ADE80` só total positivo, vermelho
  `#F87171` negativo), faixa violeta `#7C5CD6` 4px (nunca pinta
  valor), papel `#FFF8EC`/cartão `#FFFDF8`, fonte base 17px, botão
  58px, campo 52px/16px, abas 68px com indicador violeta, olho
  Ocultar/Mostrar 48px, Hoje curto com atalhos 104px (Painel da
  Vida/Remessas/Apps/Conexões) + 2 dobras toque-abre 60px (apps em
  detalhe; Remessas e checklist). Versão 3.3.9 em package/manifest
  absoluto/index/SW/rodapé/manual; teste novo `test/ojo-v339.test.js`
  e testes de versão atualizados (icone-v335 estava defasado em
  3.3.6 relativo, corrigido p/ absoluto 3.3.9). Dados/sync/login/
  chaves intactos (nenhuma chave tocada).
  Etapa 3: testes em sandbox isolado sem rede — ojo-v339 (7),
  login-persistente, chave-secreta, importar-aparelho, hubs,
  icone-v335 e untangle-minimo verdes (28/28 nos arquivos rodados);
  `ciclo-1615`/`mutation-historica` são da stack antiga pré-Vite
  (falha pré-existente na v3.3.7, entrega própria). Build/typecheck
  local não rodou no sandbox (bun/tsc nativos crasham na caixa);
  build real é o do GitHub Pages, conferido ao vivo após o push.
  Foto antes/depois fictícia + FIGMA-NOTA em
  `central-antes-depois-2026-12-31/` (goal files). Rollback:
  reverter o commit da v3.3.9 na main (dados locais intactos).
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

## v3.3.14 papel quase branco quente (2026-12-31)
- Fundo #FFFCF5, cartão branco, marinho, violeta acento, pouco dourado; bege/creme removidos, sem grade de fundo (mapa pontilhado = identidade, mantido). Só cor/versão; dado/login/chave intactos. Manual atualizado.
