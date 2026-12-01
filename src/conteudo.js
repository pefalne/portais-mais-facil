/*
 * Mais Fácil para Portais Públicos — content script.
 *
 * Roda só nas páginas permitidas (gov.br e os sites que o usuário liberar).
 * Não lê nem guarda o que é digitado além do campo em foco, não envia nada
 * para lugar nenhum, não usa eval nem código remoto.
 */
(function () {
  'use strict';

  if (window.__govBrMaisFacil) return; // evita rodar duas vezes na mesma página
  window.__govBrMaisFacil = true;

  var V = globalThis.GovBrValidacao;
  var C = globalThis.GovBrConfig;
  if (!V || !C) return;

  var PREFIXO = 'gbmf';
  var config = Object.assign({}, C.PADRAO);
  var ehGovBr = /(^|\.)gov\.br$/i.test(location.hostname);

  /* =============================================================
   * Utilidades
   * ============================================================= */

  function criar(tag, classe, atributos) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (atributos) Object.keys(atributos).forEach(function (k) { el.setAttribute(k, atributos[k]); });
    return el;
  }

  // A interface da extensão fica direto no <html>, fora do <body>,
  // para não ser afetada pelo zoom de fonte nem pelo layout do site.
  function raizUi() { return document.documentElement; }

  // Região única de leitor de tela para os avisos (aria-live).
  var regiaoViva = null;
  function anunciar(texto) {
    if (!regiaoViva) {
      regiaoViva = criar('div', PREFIXO + '-sr', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
      raizUi().appendChild(regiaoViva);
    }
    regiaoViva.textContent = '';
    // pequeno atraso para o leitor de tela perceber a troca
    setTimeout(function () { regiaoViva.textContent = texto; }, 60);
  }

  /* =============================================================
   * Módulo 1 — Máscara e validação de CPF, CNPJ e CEP
   * ============================================================= */

  var TIPOS_ACEITOS = { text: 1, tel: 1, search: 1, '': 1 };
  var NOMES = { cpf: 'CPF', cnpj: 'CNPJ', cep: 'CEP' };
  var TAM_FORMATADO = { cpf: 14, cnpj: 18, cep: 9, cpfcnpj: 18 };
  var cacheTipo = new WeakMap();
  var aplicando = false;

  function textoDoLabel(input) {
    var partes = [];
    if (input.labels) {
      for (var i = 0; i < input.labels.length; i++) partes.push(input.labels[i].textContent);
    }
    var rotulado = input.getAttribute('aria-labelledby');
    if (rotulado) {
      rotulado.split(/\s+/).forEach(function (id) {
        var alvo = document.getElementById(id);
        if (alvo) partes.push(alvo.textContent);
      });
    }
    return partes.join(' ').slice(0, 200);
  }

  function tipoDoCampo(input) {
    if (cacheTipo.has(input)) return cacheTipo.get(input);
    var tipo = null;
    if (input.tagName === 'INPUT' && TIPOS_ACEITOS[(input.getAttribute('type') || '').toLowerCase()] &&
        !input.readOnly && !input.disabled) {
      tipo = V.classificarCampo([
        input.name, input.id, input.placeholder,
        input.getAttribute('aria-label'), input.getAttribute('autocomplete') === 'postal-code' ? 'cep' : '',
        textoDoLabel(input)
      ]);
    }
    cacheTipo.set(input, tipo);
    return tipo;
  }

  // Se o site limita o tamanho a menos do que o valor formatado, não formatamos
  // (senão o usuário não conseguiria terminar de digitar). Só avisamos.
  function podeFormatar(input, tipo) {
    if (!config.mascarasFormatar) return false;
    var max = input.maxLength;
    return !(max > 0 && max < TAM_FORMATADO[tipo]);
  }

  function definirValor(input, valor) {
    // Usa o setter nativo para frameworks (React, Angular, Vue) perceberem a mudança.
    var proto = Object.getPrototypeOf(input);
    var desc = Object.getOwnPropertyDescriptor(proto, 'value') ||
               Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(input, valor); else input.value = valor;
    aplicando = true;
    try { input.dispatchEvent(new Event('input', { bubbles: true })); } finally { aplicando = false; }
  }

  function formatarNoCampo(input, tipo) {
    var antes = input.value;
    var cursor = input.selectionStart == null ? antes.length : input.selectionStart;
    // Quantos caracteres "que contam" havia antes do cursor
    var contaAntes = V.significativos(tipo, antes.slice(0, cursor)).length;
    var novo = V.formatar(tipo, antes);
    if (novo === antes) return;
    definirValor(input, novo);
    // Recoloca o cursor depois do mesmo número de caracteres significativos
    var pos = 0, contados = 0;
    while (pos < novo.length && contados < contaAntes) {
      if (/[0-9A-Za-z]/.test(novo[pos])) contados++;
      pos++;
    }
    try { input.setSelectionRange(pos, pos); } catch (e) { /* tipo sem seleção */ }
  }

  /* --- aviso discreto, flutuante, sem mexer no layout do site --- */
  var avisos = new WeakMap();
  var avisosAtivos = new Set();
  var contadorId = 0;

  function mensagem(analise) {
    var nome = NOMES[analise.tipo];
    if (analise.estado === 'invalido') {
      return analise.tipo === 'cep'
        ? 'CEP inválido. Confira os números.'
        : 'O dígito verificador do ' + nome + ' não confere. Confira os números.';
    }
    if (analise.estado === 'incompleto') {
      return nome + ' incompleto: falta' + (analise.faltam > 1 ? 'm ' : ' ') + analise.faltam +
        ' caractere' + (analise.faltam > 1 ? 's' : '') + '.';
    }
    return '';
  }

  function posicionar(input, aviso) {
    var r = input.getBoundingClientRect();
    aviso.style.top = (window.scrollY + r.bottom + 4) + 'px';
    aviso.style.left = (window.scrollX + r.left) + 'px';
    aviso.style.maxWidth = Math.max(220, Math.min(420, r.width)) + 'px';
  }

  /*
   * O balão com a mensagem só aparece no campo em foco (assim um aviso não cobre
   * o rótulo do campo seguinte). Fora do foco fica só uma linha colorida discreta
   * embaixo do campo, e o texto continua ligado ao campo por aria-describedby.
   */
  function definirAviso(input, texto, nivel, focado) {
    var aviso = avisos.get(input);
    if (!texto) { limparAviso(input); return; }
    if (!aviso) {
      aviso = criar('div', PREFIXO + '-aviso', { id: PREFIXO + '-aviso-' + (++contadorId), hidden: '' });
      raizUi().appendChild(aviso);
      avisos.set(input, aviso);
      var descr = (input.getAttribute('aria-describedby') || '').trim();
      input.setAttribute('aria-describedby', (descr ? descr + ' ' : '') + aviso.id);
    }
    var mudou = aviso.textContent !== texto;
    aviso.setAttribute('data-nivel', nivel);
    aviso.textContent = texto;
    input.setAttribute('data-gbmf-estado', nivel);
    if (focado) mostrarBalao(input); else esconderBalao(input);
    if (mudou && nivel === 'erro') anunciar(texto);
  }

  function mostrarBalao(input) {
    var aviso = avisos.get(input);
    if (!aviso || !aviso.textContent || !input.hasAttribute('data-gbmf-estado')) return;
    aviso.hidden = false;
    posicionar(input, aviso);
    avisosAtivos.add(input);
  }

  function esconderBalao(input) {
    var aviso = avisos.get(input);
    if (aviso) aviso.hidden = true;
    avisosAtivos.delete(input);
  }

  function limparAviso(input) {
    var aviso = avisos.get(input);
    if (aviso) { aviso.hidden = true; aviso.textContent = ''; }
    input.removeAttribute('data-gbmf-estado');
    avisosAtivos.delete(input);
  }

  function reposicionarTodos() {
    avisosAtivos.forEach(function (input) {
      if (!input.isConnected) { esconderBalao(input); return; }
      posicionar(input, avisos.get(input));
    });
  }

  function verificar(input, tipo, saindo) {
    var a = V.analisar(tipo, input.value);
    var focado = !saindo;
    if (a.estado === 'invalido') definirAviso(input, mensagem(a), 'erro', focado);
    else if (a.estado === 'incompleto' && (saindo || input.getAttribute('data-gbmf-estado') === 'atencao')) {
      definirAviso(input, mensagem(a), 'atencao', focado);
    } else limparAviso(input);
  }

  function alvoDoEvento(e) {
    var caminho = e.composedPath ? e.composedPath() : [];
    return caminho[0] || e.target;
  }

  function aoDigitar(e) {
    if (!config.mascaras || aplicando) return;
    var input = alvoDoEvento(e);
    if (!(input instanceof HTMLInputElement)) return;
    var tipo = tipoDoCampo(input);
    if (!tipo) return;
    if (e.isComposing) return;
    if (podeFormatar(input, tipo)) formatarNoCampo(input, tipo);
    verificar(input, tipo, false);
  }

  function aoSair(e) {
    if (!config.mascaras) return;
    var input = alvoDoEvento(e);
    if (!(input instanceof HTMLInputElement)) return;
    var tipo = tipoDoCampo(input);
    if (!tipo) return;
    verificar(input, tipo, true);
  }

  // Campos já preenchidos (pelo site ou pelo preenchimento automático) ganham formato ao focar.
  function aoFocar(e) {
    if (!config.mascaras) return;
    var input = alvoDoEvento(e);
    if (!(input instanceof HTMLInputElement)) return;
    var tipo = tipoDoCampo(input);
    if (tipo && input.value && podeFormatar(input, tipo)) formatarNoCampo(input, tipo);
    if (tipo) mostrarBalao(input);
  }

  document.addEventListener('input', aoDigitar, true);
  document.addEventListener('focusout', aoSair, true);
  document.addEventListener('focusin', aoFocar, true);
  window.addEventListener('scroll', reposicionarTodos, { passive: true, capture: true });
  window.addEventListener('resize', reposicionarTodos, { passive: true });
  // Importante: nenhum listener de 'submit' — a extensão nunca impede o envio.

  function desligarMascaras() {
    document.querySelectorAll('[data-gbmf-estado]').forEach(limparAviso);
  }

  /* =============================================================
   * Módulo 2 — Aviso de sessão expirando (só gov.br)
   * ============================================================= */

  var ultimaInteracao = Date.now();
  var intervaloSessao = null;
  var banner = null;
  var ultimoMovimento = 0;

  function marcarInteracao(e) {
    if (e && e.type === 'mousemove') {
      var agora = Date.now();
      if (agora - ultimoMovimento < 1000) return; // não precisa contar cada pixel
      ultimoMovimento = agora;
    }
    ultimaInteracao = Date.now();
  }

  ['keydown', 'mousedown', 'mousemove', 'wheel', 'touchstart', 'scroll', 'focusin'].forEach(function (ev) {
    window.addEventListener(ev, marcarInteracao, { passive: true, capture: true });
  });

  function paginaTemFormulario() {
    var campos = document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]), textarea, select');
    for (var i = 0; i < campos.length; i++) {
      if (campos[i].offsetParent !== null) return true;
    }
    return false;
  }

  function montarBanner() {
    banner = criar('div', PREFIXO + '-banner', { role: 'alert', hidden: '' });
    var icone = criar('span', PREFIXO + '-banner-icone', { 'aria-hidden': 'true' });
    icone.textContent = '!';
    var texto = criar('p', PREFIXO + '-banner-texto');
    var botao = criar('button', PREFIXO + '-botao', { type: 'button' });
    botao.textContent = 'Entendi';
    botao.addEventListener('click', fecharBanner);
    banner.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharBanner(); });
    banner.appendChild(icone);
    banner.appendChild(texto);
    banner.appendChild(botao);
    raizUi().appendChild(banner);
  }

  function abrirBanner(minutos) {
    if (!banner) montarBanner();
    banner.querySelector('.' + PREFIXO + '-banner-texto').textContent =
      'Você está há ' + minutos + (minutos === 1 ? ' minuto' : ' minutos') + ' sem mexer nesta página. Se estiver preenchendo algo, ' +
      'salve ou copie o que já escreveu: a sessão do portal pode expirar.';
    banner.hidden = false;
  }

  function fecharBanner() {
    if (banner) banner.hidden = true;
    ultimaInteracao = Date.now();
  }

  function checarSessao() {
    if (!config.sessao || !ehGovBr) return;
    if (banner && !banner.hidden) return;
    var minutos = Math.max(1, Number(config.sessaoMinutos) || 15);
    var parado = (Date.now() - ultimaInteracao) / 60000;
    if (parado < minutos) return;
    if (config.sessaoSoComFormulario && !paginaTemFormulario()) return;
    abrirBanner(Math.floor(parado));
  }

  function ligarSessao() {
    if (intervaloSessao || !ehGovBr) return;
    intervaloSessao = setInterval(checarSessao, 20000);
  }

  function desligarSessao() {
    clearInterval(intervaloSessao);
    intervaloSessao = null;
    if (banner) banner.hidden = true;
  }

  /* =============================================================
   * Módulo 3 — Leitura confortável
   * ============================================================= */

  var NIVEIS_FONTE = [1, 1.15, 1.3, 1.5, 1.75];
  var painelLeitura = null;
  var botaoLeitura = null;

  function aplicarLeitura() {
    var html = document.documentElement;
    var ligado = config.leitura;
    var nivel = ligado ? Math.min(NIVEIS_FONTE.length - 1, Math.max(0, Number(config.leituraFonte) || 0)) : 0;
    for (var i = 1; i < NIVEIS_FONTE.length; i++) html.classList.toggle(PREFIXO + '-fonte-' + i, i === nivel);
    html.classList.toggle(PREFIXO + '-contraste', ligado && !!config.leituraContraste);
    html.classList.toggle(PREFIXO + '-espacamento', ligado && !!config.leituraEspacamento);
    if (painelLeitura) atualizarPainel();
    requestAnimationFrame(reposicionarTodos); // o zoom muda a posição dos campos
  }

  function atualizarPainel() {
    var nivel = Number(config.leituraFonte) || 0;
    painelLeitura.querySelector('[data-acao="tamanho"]').textContent =
      'Texto: ' + Math.round(NIVEIS_FONTE[nivel] * 100) + '%';
    painelLeitura.querySelector('[data-acao="menor"]').disabled = nivel <= 0;
    painelLeitura.querySelector('[data-acao="maior"]').disabled = nivel >= NIVEIS_FONTE.length - 1;
    painelLeitura.querySelector('[data-acao="contraste"]').setAttribute('aria-pressed', String(!!config.leituraContraste));
    painelLeitura.querySelector('[data-acao="espacamento"]').setAttribute('aria-pressed', String(!!config.leituraEspacamento));
  }

  function botaoPainel(acao, rotulo, extra) {
    var b = criar('button', PREFIXO + '-botao ' + PREFIXO + '-botao-sec', Object.assign({ type: 'button', 'data-acao': acao }, extra || {}));
    b.textContent = rotulo;
    return b;
  }

  function montarLeitura() {
    if (botaoLeitura) return;
    botaoLeitura = criar('button', PREFIXO + '-flutuante', {
      type: 'button', 'aria-expanded': 'false', 'aria-controls': PREFIXO + '-painel',
      title: 'Leitura confortável (Mais Fácil para Portais Públicos)', 'aria-label': 'Abrir opções de leitura confortável'
    });
    botaoLeitura.textContent = 'Aa';

    painelLeitura = criar('div', PREFIXO + '-painel', { id: PREFIXO + '-painel', role: 'group', 'aria-label': 'Leitura confortável', hidden: '' });
    var titulo = criar('p', PREFIXO + '-painel-titulo');
    titulo.textContent = 'Leitura confortável';
    var linhaFonte = criar('div', PREFIXO + '-linha');
    var menor = botaoPainel('menor', 'A−', { 'aria-label': 'Diminuir texto' });
    var tamanho = criar('span', PREFIXO + '-tamanho', { 'data-acao': 'tamanho', 'aria-live': 'polite' });
    var maior = botaoPainel('maior', 'A+', { 'aria-label': 'Aumentar texto' });
    linhaFonte.appendChild(menor); linhaFonte.appendChild(tamanho); linhaFonte.appendChild(maior);
    var contraste = botaoPainel('contraste', 'Alto contraste', { 'aria-pressed': 'false' });
    var espacamento = botaoPainel('espacamento', 'Mais espaço entre linhas', { 'aria-pressed': 'false' });
    var restaurar = botaoPainel('restaurar', 'Voltar ao normal');
    [titulo, linhaFonte, contraste, espacamento, restaurar].forEach(function (n) { painelLeitura.appendChild(n); });

    painelLeitura.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-acao]');
      if (!b) return;
      var nivel = Number(config.leituraFonte) || 0;
      var mud = {};
      if (b.dataset.acao === 'menor') mud.leituraFonte = Math.max(0, nivel - 1);
      if (b.dataset.acao === 'maior') mud.leituraFonte = Math.min(NIVEIS_FONTE.length - 1, nivel + 1);
      if (b.dataset.acao === 'contraste') mud.leituraContraste = !config.leituraContraste;
      if (b.dataset.acao === 'espacamento') mud.leituraEspacamento = !config.leituraEspacamento;
      if (b.dataset.acao === 'restaurar') mud = { leituraFonte: 0, leituraContraste: false, leituraEspacamento: false };
      Object.assign(config, mud);
      aplicarLeitura();
      C.salvar(mud).catch(function () { /* sem armazenamento: vale só nesta página */ });
    });

    botaoLeitura.addEventListener('click', function () {
      var abrir = painelLeitura.hidden;
      painelLeitura.hidden = !abrir;
      botaoLeitura.setAttribute('aria-expanded', String(abrir));
      if (abrir) maior.focus();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && painelLeitura && !painelLeitura.hidden) {
        painelLeitura.hidden = true;
        botaoLeitura.setAttribute('aria-expanded', 'false');
        botaoLeitura.focus();
      }
    });

    raizUi().appendChild(painelLeitura);
    raizUi().appendChild(botaoLeitura);
    atualizarPainel();
  }

  function removerLeitura() {
    if (botaoLeitura) { botaoLeitura.remove(); botaoLeitura = null; }
    if (painelLeitura) { painelLeitura.remove(); painelLeitura = null; }
  }

  /* =============================================================
   * Liga/desliga conforme as opções
   * ============================================================= */

  function aplicarTudo() {
    if (!config.mascaras) desligarMascaras();
    if (config.sessao) ligarSessao(); else desligarSessao();
    if (config.leitura) montarLeitura(); else removerLeitura();
    aplicarLeitura();
  }

  C.carregar().then(function (salvo) {
    config = Object.assign({}, C.PADRAO, salvo);
    aplicarTudo();
  }).catch(function () { aplicarTudo(); });

  chrome.storage.onChanged.addListener(function (mudancas, area) {
    if (area !== 'sync') return;
    Object.keys(mudancas).forEach(function (k) {
      config[k] = mudancas[k].newValue === undefined ? C.PADRAO[k] : mudancas[k].newValue;
    });
    aplicarTudo();
  });
})();
