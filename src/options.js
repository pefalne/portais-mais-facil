/* Mais Fácil para Portais Públicos — página de opções */
(function () {
  'use strict';
  var C = globalThis.GovBrConfig;
  var S = globalThis.GovBrSites;
  var ID_SCRIPT_EXTRA = 'gbmf-sites-extras';
  var avisoSalvo = document.getElementById('salvo');
  var temporizador = null;

  /* ---------------- Módulos ---------------- */

  function atualizarDependencias() {
    document.querySelectorAll('[data-depende]').forEach(function (bloco) {
      var ligado = document.getElementById(bloco.dataset.depende).checked;
      bloco.setAttribute('aria-disabled', String(!ligado));
      bloco.querySelectorAll('input').forEach(function (i) { i.disabled = !ligado; });
    });
  }

  function mostrarSalvo() {
    avisoSalvo.textContent = 'Opções salvas.';
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { avisoSalvo.textContent = ''; }, 2000);
  }

  function lerCampo(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'number') {
      var n = Math.round(Number(el.value));
      if (!isFinite(n) || n < 1) n = 1;
      if (n > 120) n = 120;
      el.value = n;
      return n;
    }
    return el.value;
  }

  C.carregar().then(function (cfg) {
    document.querySelectorAll('[data-chave]').forEach(function (el) {
      var valor = cfg[el.dataset.chave];
      if (el.type === 'checkbox') el.checked = !!valor; else el.value = valor;
      el.addEventListener('change', function () {
        var mud = {};
        mud[el.dataset.chave] = lerCampo(el);
        C.salvar(mud).then(mostrarSalvo);
        atualizarDependencias();
      });
    });
    atualizarDependencias();
  });

  /* ---------------- Outros sites ---------------- */

  var form = document.getElementById('form-site');
  var campo = document.getElementById('novo-site');
  var lista = document.getElementById('lista-sites');
  var status = document.getElementById('status-sites');

  function avisar(texto, tipo) {
    status.textContent = texto;
    status.dataset.tipo = tipo || '';
  }

  function hostsLiberados() {
    return chrome.permissions.getAll().then(function (p) { return S.hostsDosPadroes(p.origins); });
  }

  // Registra (ou remove) o content script para todos os sites extras liberados.
  function sincronizarScripts(hosts) {
    if (!chrome.scripting || !chrome.scripting.getRegisteredContentScripts) return Promise.resolve();
    var padroes = [];
    hosts.forEach(function (h) { padroes = padroes.concat(S.padroesDoSite(h)); });
    return chrome.scripting.getRegisteredContentScripts({ ids: [ID_SCRIPT_EXTRA] }).then(function (existentes) {
      if (!padroes.length) {
        return existentes.length ? chrome.scripting.unregisterContentScripts({ ids: [ID_SCRIPT_EXTRA] }) : null;
      }
      var def = {
        id: ID_SCRIPT_EXTRA,
        matches: padroes,
        js: ['src/validacao.js', 'src/config.js', 'src/conteudo.js'],
        css: ['src/conteudo.css'],
        runAt: 'document_idle',
        persistAcrossSessions: true
      };
      return existentes.length
        ? chrome.scripting.updateContentScripts([def])
        : chrome.scripting.registerContentScripts([def]);
    });
  }

  function desenharLista(hosts) {
    lista.textContent = '';
    if (!hosts.length) {
      var vazio = document.createElement('li');
      vazio.className = 'vazio';
      vazio.textContent = 'Nenhum site extra. A extensão está funcionando só no gov.br.';
      lista.appendChild(vazio);
      return;
    }
    hosts.forEach(function (host) {
      var li = document.createElement('li');
      var nome = document.createElement('span');
      nome.textContent = host;
      var remover = document.createElement('button');
      remover.type = 'button';
      remover.className = 'botao-link';
      remover.textContent = 'Remover';
      remover.setAttribute('aria-label', 'Remover ' + host);
      remover.addEventListener('click', function () {
        chrome.permissions.remove({ origins: S.padroesDoSite(host) })
          .then(atualizarSites)
          .then(function () { avisar(host + ' removido.'); });
      });
      li.appendChild(nome);
      li.appendChild(remover);
      lista.appendChild(li);
    });
  }

  function atualizarSites() {
    return hostsLiberados().then(function (hosts) {
      desenharLista(hosts);
      return sincronizarScripts(hosts);
    }).catch(function (e) {
      avisar('Não foi possível atualizar a lista: ' + (e && e.message ? e.message : e), 'erro');
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var host = S.normalizarSite(campo.value);
    if (!host) { avisar('Digite um endereço válido, por exemplo: exemplo.com.br', 'erro'); campo.focus(); return; }
    if (S.ehGovBr(host)) { avisar('Sites gov.br já estão incluídos.'); return; }
    // O pedido de permissão precisa acontecer direto no clique, sem esperar outra coisa antes.
    chrome.permissions.request({ permissions: ['scripting'], origins: S.padroesDoSite(host) })
      .then(function (concedida) {
        if (!concedida) { avisar('Permissão não concedida. Nada foi alterado.', 'erro'); return; }
        campo.value = '';
        return atualizarSites().then(function () {
          avisar(host + ' adicionado. Recarregue as abas desse site para começar a usar.');
        });
      })
      .catch(function (err) { avisar('Erro ao pedir permissão: ' + (err && err.message ? err.message : err), 'erro'); });
  });

  atualizarSites();
})();
