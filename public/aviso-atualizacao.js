/* Salro — aviso opcional de atualização (igual nos 6 apps).
   Quando sai uma versão nova, quem está numa versão anterior vê um aviso
   no topo e decide: "Atualizar agora" ou "Agora não". Nada é forçado,
   nenhum dado é apagado ou migrado, e sem internet o aviso simplesmente
   não aparece (silêncio, sem erro na tela).
   Arquivo autossuficiente: não depende do bundle do app. A versão mais
   nova publicada fica em ./versao.json, sempre buscado sem cache. */
(function () {
  'use strict';

  var VERSAO_ATUAL = '3.3.17';
  var PRODUTO = 'Salro Central';
  var ARTIGO = 'da';
  var ACENTO = '#7C5CD6';
  var CHAVE_DISPENSA = 'salro-aviso-atualizacao-central';
  var TRES_DIAS_MS = 3 * 24 * 60 * 60 * 1000;
  var INTERVALO_MS = 30 * 60 * 1000;

  /* Compara versões número a número ("1.17.15" < "1.17.16", "32.9" < "32.13").
     Devolve -1, 0 ou 1. Texto estranho vira 0: nunca inventa atualização. */
  function compararVersoes(a, b) {
    var pa = String(a || '').replace(/^v/i, '').split('.');
    var pb = String(b || '').replace(/^v/i, '').split('.');
    var total = Math.max(pa.length, pb.length);
    for (var i = 0; i < total; i++) {
      var na = parseInt(pa[i], 10);
      var nb = parseInt(pb[i], 10);
      if (isNaN(na)) na = 0;
      if (isNaN(nb)) nb = 0;
      if (na !== nb) return na < nb ? -1 : 1;
    }
    return 0;
  }

  /* Avisa só se a versão publicada é maior que a deste aparelho e a pessoa
     não dispensou ESTA versão (ou uma ainda maior) nos últimos 3 dias.
     Versão ainda mais nova que a dispensada avisa de novo na hora. */
  function deveAvisar(versaoRemota, dispensa, agora) {
    if (!versaoRemota || compararVersoes(versaoRemota, VERSAO_ATUAL) <= 0) return false;
    if (dispensa && dispensa.versao && typeof dispensa.ate === 'number') {
      if (compararVersoes(dispensa.versao, versaoRemota) >= 0 && agora < dispensa.ate) return false;
    }
    return true;
  }

  function lerDispensa() {
    try {
      var bruto = window.localStorage.getItem(CHAVE_DISPENSA);
      return bruto ? JSON.parse(bruto) : null;
    } catch (e) {
      /* armazenamento indisponível: sem dispensa guardada, o aviso pode aparecer */
      return null;
    }
  }

  function guardarDispensa(versaoRemota) {
    try {
      window.localStorage.setItem(CHAVE_DISPENSA, JSON.stringify({
        versao: versaoRemota,
        ate: Date.now() + TRES_DIAS_MS
      }));
    } catch (e) {
      /* armazenamento indisponível: o aviso some agora e pode voltar depois */
    }
  }

  function removerBanner() {
    var existente = document.getElementById('salro-aviso-atualizacao');
    if (existente && existente.parentNode) existente.parentNode.removeChild(existente);
  }

  function mostrarBanner(versaoRemota) {
    if (!document.body) return;
    removerBanner();

    var banner = document.createElement('div');
    banner.id = 'salro-aviso-atualizacao';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-label', 'Aviso de versão nova ' + ARTIGO + ' ' + PRODUTO);
    banner.style.cssText = [
      'position:fixed', 'top:0', 'left:0', 'right:0', 'z-index:2147483647',
      'background:#FFFCF5', 'color:#091835',
      'border-bottom:4px solid ' + ACENTO,
      'box-shadow:0 4px 18px rgba(9,24,53,0.18)',
      'padding:calc(14px + env(safe-area-inset-top, 0px)) 16px 14px',
      'font-family:inherit', 'text-align:left'
    ].join(';');

    var titulo = document.createElement('p');
    titulo.textContent = 'Tem uma versão nova ' + ARTIGO + ' ' + PRODUTO;
    titulo.style.cssText = 'margin:0 0 6px;font-size:20px;line-height:1.25;font-weight:800;color:#091835';

    var texto = document.createElement('p');
    texto.textContent = 'Versão ' + versaoRemota + ' já está pronta. Atualizar é grátis e seus dados continuam salvos neste aparelho. Você decide: nada muda se esperar.';
    texto.style.cssText = 'margin:0 0 12px;font-size:17px;line-height:1.45;color:#091835';

    var linha = document.createElement('div');
    linha.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';

    var atualizar = document.createElement('button');
    atualizar.type = 'button';
    atualizar.textContent = 'Atualizar agora';
    atualizar.setAttribute('aria-label', 'Atualizar agora para a versão ' + versaoRemota);
    atualizar.style.cssText = 'min-height:52px;padding:12px 20px;font-size:17px;font-weight:800;font-family:inherit;color:#FFFCF5;background:#091835;border:2px solid #091835;border-radius:14px;cursor:pointer;touch-action:manipulation';
    atualizar.addEventListener('click', function () {
      /* Recarrega pedindo a versão nova; os dados deste aparelho ficam como estão. */
      window.location.assign(window.location.pathname + '?atualizado=' + encodeURIComponent(versaoRemota) + window.location.hash);
    });

    var agoraNao = document.createElement('button');
    agoraNao.type = 'button';
    agoraNao.textContent = 'Agora não';
    agoraNao.setAttribute('aria-label', 'Agora não: lembrar de novo em 3 dias');
    agoraNao.style.cssText = 'min-height:52px;padding:12px 20px;font-size:17px;font-weight:700;font-family:inherit;color:#091835;background:#FFFCF5;border:2px solid #091835;border-radius:14px;cursor:pointer;touch-action:manipulation';
    agoraNao.addEventListener('click', function () {
      guardarDispensa(versaoRemota);
      removerBanner();
    });

    /* Toque marcado em outra cor: a pessoa sabe que o toque registrou. */
    [atualizar, agoraNao].forEach(function (botao) {
      botao.addEventListener('pointerdown', function () { botao.style.outline = '3px solid ' + ACENTO; });
      botao.addEventListener('pointerup', function () { botao.style.outline = ''; });
      botao.addEventListener('pointerleave', function () { botao.style.outline = ''; });
    });

    linha.appendChild(atualizar);
    linha.appendChild(agoraNao);
    banner.appendChild(titulo);
    banner.appendChild(texto);
    banner.appendChild(linha);
    document.body.appendChild(banner);
  }

  function verificar() {
    try {
      fetch('./versao.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (res) { return res && res.ok ? res.json() : null; })
        .then(function (dados) {
          if (dados && deveAvisar(dados.versao, lerDispensa(), Date.now())) {
            mostrarBanner(String(dados.versao).replace(/^v/i, ''));
          }
        })
        .catch(function () {
          /* sem internet ou arquivo indisponível: silêncio, nada muda na tela */
        });
    } catch (e) {
      /* navegador sem fetch: segue sem aviso, o app funciona igual */
    }
  }

  verificar();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') verificar();
  });
  window.setInterval(verificar, INTERVALO_MS);

  /* Expõe só as funções puras para o teste do repo conferir a regra. */
  window.__salroAvisoAtualizacao = {
    VERSAO_ATUAL: VERSAO_ATUAL,
    compararVersoes: compararVersoes,
    deveAvisar: deveAvisar
  };
})();
