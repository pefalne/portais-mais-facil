/*
 * Mais Fácil para Portais Públicos — configurações padrão, compartilhadas pelo content script,
 * pela página de opções e pelo popup. Ficam em chrome.storage.sync
 * (sincroniza só entre os navegadores do próprio usuário; nada vai para servidor nosso).
 */
(function (raiz) {
  'use strict';
  var PADRAO = {
    mascaras: true,          // Módulo 1: máscara e validação de CPF, CNPJ e CEP
    mascarasFormatar: true,  // formatar enquanto digita (se desligado, só avisa)
    sessao: true,            // Módulo 2: aviso de sessão expirando (só em gov.br)
    sessaoMinutos: 15,
    sessaoSoComFormulario: true,
    leitura: true,           // Módulo 3: botão de leitura confortável
    leituraFonte: 0,         // 0 = normal, 1..4 = maior
    leituraContraste: false,
    leituraEspacamento: false
  };

  function carregar() {
    return chrome.storage.sync.get(PADRAO);
  }

  function salvar(parcial) {
    return chrome.storage.sync.set(parcial);
  }

  var api = { PADRAO: PADRAO, carregar: carregar, salvar: salvar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.GovBrConfig = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
