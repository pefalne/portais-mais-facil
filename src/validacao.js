/*
 * Mais Fácil para Portais Públicos — lógica pura de validação e formatação.
 *
 * Funciona no navegador (content script, como `globalThis.GovBrValidacao`)
 * e no Node (CommonJS, para os testes com `node --test`).
 * Nada aqui toca no DOM, na rede ou no armazenamento.
 */
(function (raiz) {
  'use strict';

  /** Mantém só os dígitos. */
  function somenteDigitos(valor) {
    return String(valor == null ? '' : valor).replace(/\D/g, '');
  }

  /**
   * Mantém só caracteres válidos de CNPJ: letras maiúsculas (A–Z) e dígitos.
   * As letras só valem nas 12 primeiras posições; os 2 últimos (DV) são sempre dígitos.
   */
  function limparCnpj(valor) {
    var bruto = String(valor == null ? '' : valor).toUpperCase().replace(/[^0-9A-Z]/g, '');
    var saida = '';
    for (var i = 0; i < bruto.length && saida.length < 14; i++) {
      var c = bruto[i];
      if (saida.length >= 12 && !/[0-9]/.test(c)) continue;
      saida += c;
    }
    return saida;
  }

  function todosIguais(texto) {
    return texto.length > 0 && texto.split('').every(function (c) { return c === texto[0]; });
  }

  /* ----------------------------- CPF ----------------------------- */

  function dvCpf(base) {
    var soma = 0;
    var peso = base.length + 1;
    for (var i = 0; i < base.length; i++) soma += Number(base[i]) * (peso - i);
    var resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  }

  function validarCpf(valor) {
    var cpf = somenteDigitos(valor);
    if (cpf.length !== 11 || todosIguais(cpf)) return false;
    var dv1 = dvCpf(cpf.slice(0, 9));
    var dv2 = dvCpf(cpf.slice(0, 9) + dv1);
    return cpf.slice(9) === String(dv1) + String(dv2);
  }

  function formatarCpf(valor) {
    var d = somenteDigitos(valor).slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0, 3) + '.' + d.slice(3);
    if (d.length <= 9) return d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6);
    return d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-' + d.slice(9);
  }

  /* ----------------------------- CNPJ ----------------------------
   * Numérico (tradicional) e alfanumérico (a partir de julho de 2026).
   * Valor de cada caractere = código ASCII − 48 ('0'..'9' = 0..9, 'A' = 17 … 'Z' = 42).
   * DVs por módulo 11: pesos 5..2,9..2 (1º DV) e 6..2,9..2 (2º DV).
   */

  var PESOS_DV1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  var PESOS_DV2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  function dvCnpj(base, pesos) {
    var soma = 0;
    for (var i = 0; i < pesos.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i];
    var resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  }

  /** Calcula os dois dígitos verificadores para uma base de 12 caracteres. */
  function calcularDvCnpj(base12) {
    var base = limparCnpj(base12).slice(0, 12);
    if (base.length !== 12) return null;
    var dv1 = dvCnpj(base, PESOS_DV1);
    var dv2 = dvCnpj(base + dv1, PESOS_DV2);
    return String(dv1) + String(dv2);
  }

  function validarCnpj(valor) {
    var bruto = String(valor == null ? '' : valor).toUpperCase().replace(/[.\-\/\s]/g, '');
    if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(bruto)) return false;
    if (todosIguais(bruto)) return false;
    return calcularDvCnpj(bruto.slice(0, 12)) === bruto.slice(12);
  }

  function formatarCnpj(valor) {
    var c = limparCnpj(valor);
    if (c.length <= 2) return c;
    if (c.length <= 5) return c.slice(0, 2) + '.' + c.slice(2);
    if (c.length <= 8) return c.slice(0, 2) + '.' + c.slice(2, 5) + '.' + c.slice(5);
    if (c.length <= 12) return c.slice(0, 2) + '.' + c.slice(2, 5) + '.' + c.slice(5, 8) + '/' + c.slice(8);
    return c.slice(0, 2) + '.' + c.slice(2, 5) + '.' + c.slice(5, 8) + '/' + c.slice(8, 12) + '-' + c.slice(12);
  }

  function ehCnpjAlfanumerico(valor) {
    return /[A-Z]/i.test(limparCnpj(valor).slice(0, 12));
  }

  /* ----------------------------- CEP ----------------------------- */

  function validarCep(valor) {
    var d = somenteDigitos(valor);
    return d.length === 8 && d !== '00000000';
  }

  function formatarCep(valor) {
    var d = somenteDigitos(valor).slice(0, 8);
    return d.length <= 5 ? d : d.slice(0, 5) + '-' + d.slice(5);
  }

  /* ------------------------ CPF ou CNPJ -------------------------- */

  /**
   * Campo que aceita os dois: com letra ou mais de 11 caracteres vira CNPJ;
   * até 11 dígitos, CPF.
   */
  function tipoCpfOuCnpj(valor) {
    var c = limparCnpj(valor);
    if (/[A-Z]/.test(c) || c.length > 11) return 'cnpj';
    return 'cpf';
  }

  /* ------------------------ Interface única ---------------------- */

  var TAMANHO = { cpf: 11, cnpj: 14, cep: 8 };

  /** Caracteres "que contam" (sem pontuação) para o tipo. */
  function significativos(tipo, valor) {
    if (tipo === 'cnpj') return limparCnpj(valor);
    if (tipo === 'cpfcnpj') return tipoCpfOuCnpj(valor) === 'cnpj' ? limparCnpj(valor) : somenteDigitos(valor).slice(0, 11);
    return somenteDigitos(valor).slice(0, TAMANHO[tipo] || 99);
  }

  function formatar(tipo, valor) {
    if (tipo === 'cpf') return formatarCpf(valor);
    if (tipo === 'cnpj') return formatarCnpj(valor);
    if (tipo === 'cep') return formatarCep(valor);
    if (tipo === 'cpfcnpj') return tipoCpfOuCnpj(valor) === 'cnpj' ? formatarCnpj(valor) : formatarCpf(valor);
    return String(valor == null ? '' : valor);
  }

  /**
   * Diz em que pé está o valor.
   * Retorna { tipo, estado: 'vazio' | 'incompleto' | 'valido' | 'invalido', faltam }
   */
  function analisar(tipo, valor) {
    var real = tipo === 'cpfcnpj' ? tipoCpfOuCnpj(valor) : tipo;
    var sig = significativos(real, valor);
    var total = TAMANHO[real];
    if (sig.length === 0) return { tipo: real, estado: 'vazio', faltam: total };
    if (sig.length < total) return { tipo: real, estado: 'incompleto', faltam: total - sig.length };
    var ok = real === 'cpf' ? validarCpf(sig) : real === 'cnpj' ? validarCnpj(sig) : validarCep(sig);
    return { tipo: real, estado: ok ? 'valido' : 'invalido', faltam: 0 };
  }

  /* ------------------ Detecção do tipo de campo ------------------ */

  /**
   * Recebe as "pistas" de um campo (name, id, placeholder, aria-label, texto do label…)
   * e diz se é 'cpf', 'cnpj', 'cpfcnpj', 'cep' ou null.
   * Separa camelCase e sublinhados para achar "nuCpf", "txt_cnpj", "cepResidencial"
   * sem confundir com palavras como "recepção" ou "exceção".
   */
  function classificarCampo(pistas) {
    var texto = (pistas || []).filter(Boolean).map(String).join(' ')
      .replace(/([a-z\u00e0-\u00ff])([A-Z])/g, '$1 $2')
      .replace(/[_\-.:\/\[\]()]+/g, ' ')
      .toLowerCase();
    var cpf = /(^|[^a-z\u00e0-\u00ff])cpf([^a-z\u00e0-\u00ff]|$)/.test(texto);
    var cnpj = /(^|[^a-z\u00e0-\u00ff])cnpj([^a-z\u00e0-\u00ff]|$)/.test(texto);
    var cep = /(^|[^a-z\u00e0-\u00ff])cep([^a-z\u00e0-\u00ff]|$)/.test(texto);
    if (cpf && cnpj) return 'cpfcnpj';
    if (cpf) return 'cpf';
    if (cnpj) return 'cnpj';
    if (cep) return 'cep';
    return null;
  }

  var api = {
    somenteDigitos: somenteDigitos,
    limparCnpj: limparCnpj,
    validarCpf: validarCpf,
    formatarCpf: formatarCpf,
    validarCnpj: validarCnpj,
    formatarCnpj: formatarCnpj,
    calcularDvCnpj: calcularDvCnpj,
    ehCnpjAlfanumerico: ehCnpjAlfanumerico,
    validarCep: validarCep,
    formatarCep: formatarCep,
    tipoCpfOuCnpj: tipoCpfOuCnpj,
    significativos: significativos,
    formatar: formatar,
    analisar: analisar,
    classificarCampo: classificarCampo
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.GovBrValidacao = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
