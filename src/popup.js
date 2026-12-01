/* Mais Fácil para Portais Públicos — popup */
(function () {
  'use strict';
  var C = globalThis.GovBrConfig;

  C.carregar().then(function (cfg) {
    document.getElementById('desc-sessao').textContent =
      'Lembrete após ' + cfg.sessaoMinutos + ' min parado (gov.br)';
    document.querySelectorAll('[data-chave]').forEach(function (el) {
      el.checked = !!cfg[el.dataset.chave];
      el.addEventListener('change', function () {
        var mud = {};
        mud[el.dataset.chave] = el.checked;
        C.salvar(mud);
      });
    });
  });

  document.getElementById('abrir-opcoes').addEventListener('click', function () {
    chrome.runtime.openOptionsPage();
    window.close();
  });
})();
