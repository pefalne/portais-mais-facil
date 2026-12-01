/*
 * Mais Fácil para Portais Públicos — funções puras para os "outros sites" liberados pelo usuário.
 */
(function (raiz) {
  'use strict';

  /** Transforma o que o usuário digitou ("https://www.site.com.br/x") em host ("www.site.com.br"). */
  function normalizarSite(texto) {
    var t = String(texto == null ? '' : texto).trim().toLowerCase();
    if (!t) return null;
    t = t.replace(/^[a-z]+:\/\//, '').replace(/^\*\./, '');
    t = t.split(/[\/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
    if (t === 'localhost') return t;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(t)) return t;
    if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(t)) return null;
    return t;
  }

  function ehGovBr(host) {
    return /(^|\.)gov\.br$/.test(host);
  }

  /** Padrões de permissão (match patterns) para um host e seus subdomínios. */
  function padroesDoSite(host) {
    if (host === 'localhost' || /^\d/.test(host)) return ['*://' + host + '/*'];
    return ['*://' + host + '/*', '*://*.' + host + '/*'];
  }

  /** Agrupa padrões ("*://x/*", "*://*.x/*") de volta em hosts únicos para mostrar na lista. */
  function hostsDosPadroes(padroes) {
    var vistos = {};
    (padroes || []).forEach(function (p) {
      var m = /^\*:\/\/(?:\*\.)?([^\/]+)\/\*$/.exec(p);
      if (m && m[1] !== '*' && !ehGovBr(m[1])) vistos[m[1]] = true;
    });
    return Object.keys(vistos).sort();
  }

  var api = { normalizarSite: normalizarSite, padroesDoSite: padroesDoSite, hostsDosPadroes: hostsDosPadroes, ehGovBr: ehGovBr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.GovBrSites = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
