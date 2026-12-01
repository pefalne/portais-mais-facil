'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../src/validacao.js');

test('CPF válido (com e sem pontuação)', () => {
  assert.equal(v.validarCpf('529.982.247-25'), true);
  assert.equal(v.validarCpf('52998224725'), true);
});

test('CPF inválido', () => {
  assert.equal(v.validarCpf('529.982.247-26'), false, 'DV errado');
  assert.equal(v.validarCpf('111.111.111-11'), false, 'todos iguais');
  assert.equal(v.validarCpf('529.982.247'), false, 'incompleto');
  assert.equal(v.validarCpf(''), false);
  assert.equal(v.validarCpf(null), false);
});

test('formatação de CPF progressiva', () => {
  assert.equal(v.formatarCpf('529'), '529');
  assert.equal(v.formatarCpf('5299'), '529.9');
  assert.equal(v.formatarCpf('5299822'), '529.982.2');
  assert.equal(v.formatarCpf('52998224725'), '529.982.247-25');
  assert.equal(v.formatarCpf('5299822472599'), '529.982.247-25', 'corta o excesso');
});

test('CNPJ numérico válido', () => {
  assert.equal(v.validarCnpj('11.222.333/0001-81'), true);
  assert.equal(v.validarCnpj('11222333000181'), true);
});

test('CNPJ alfanumérico (2026) válido', () => {
  assert.equal(v.validarCnpj('12.ABC.345/01DE-35'), true);
  assert.equal(v.validarCnpj('12abc34501de35'), true, 'aceita minúsculas');
  assert.equal(v.calcularDvCnpj('12ABC34501DE'), '35');
  assert.equal(v.ehCnpjAlfanumerico('12.ABC.345/01DE-35'), true);
  assert.equal(v.ehCnpjAlfanumerico('11.222.333/0001-81'), false);
});

test('CNPJ inválido', () => {
  assert.equal(v.validarCnpj('11.222.333/0001-82'), false, 'DV errado');
  assert.equal(v.validarCnpj('12.ABC.345/01DE-36'), false, 'DV alfanumérico errado');
  assert.equal(v.validarCnpj('12.ABC.345/01DE-3A'), false, 'letra no DV');
  assert.equal(v.validarCnpj('00.000.000/0000-00'), false, 'todos iguais');
  assert.equal(v.validarCnpj('11.222.333/0001'), false, 'incompleto');
  assert.equal(v.validarCnpj('12.AB@.345/01DE-35'), false, 'caractere estranho');
});

test('formatação de CNPJ (numérico e alfanumérico)', () => {
  assert.equal(v.formatarCnpj('11222333000181'), '11.222.333/0001-81');
  assert.equal(v.formatarCnpj('12abc34501de35'), '12.ABC.345/01DE-35');
  assert.equal(v.formatarCnpj('112223'), '11.222.3');
  assert.equal(v.formatarCnpj('12ABC34501DEXX'), '12.ABC.345/01DE', 'letras não entram no DV');
});

test('CEP', () => {
  assert.equal(v.formatarCep('50050000'), '50050-000');
  assert.equal(v.formatarCep('500'), '500');
  assert.equal(v.formatarCep('50050-0001'), '50050-000');
  assert.equal(v.validarCep('50050-000'), true);
  assert.equal(v.validarCep('5005000'), false, 'incompleto');
  assert.equal(v.validarCep('00000-000'), false, 'zerado');
});

test('campo CPF ou CNPJ decide pelo conteúdo', () => {
  assert.equal(v.tipoCpfOuCnpj('52998224725'), 'cpf');
  assert.equal(v.tipoCpfOuCnpj('11222333000181'), 'cnpj');
  assert.equal(v.tipoCpfOuCnpj('12AB'), 'cnpj');
  assert.equal(v.formatar('cpfcnpj', '52998224725'), '529.982.247-25');
  assert.equal(v.formatar('cpfcnpj', '11222333000181'), '11.222.333/0001-81');
});

test('analisar devolve o estado certo', () => {
  assert.deepEqual(v.analisar('cpf', ''), { tipo: 'cpf', estado: 'vazio', faltam: 11 });
  assert.deepEqual(v.analisar('cpf', '529.982'), { tipo: 'cpf', estado: 'incompleto', faltam: 5 });
  assert.equal(v.analisar('cpf', '529.982.247-25').estado, 'valido');
  assert.equal(v.analisar('cpf', '529.982.247-24').estado, 'invalido');
  assert.equal(v.analisar('cnpj', '12.ABC.345/01DE-35').estado, 'valido');
  assert.equal(v.analisar('cpfcnpj', '11.222.333/0001-80').estado, 'invalido');
  assert.equal(v.analisar('cep', '50050-000').estado, 'valido');
});

test('detecção do tipo de campo pelas pistas', () => {
  assert.equal(v.classificarCampo(['nuCpf']), 'cpf');
  assert.equal(v.classificarCampo(['txt_CNPJ']), 'cnpj');
  assert.equal(v.classificarCampo(['cpfCnpj']), 'cpfcnpj');
  assert.equal(v.classificarCampo(['documento', 'CPF/CNPJ do titular']), 'cpfcnpj');
  assert.equal(v.classificarCampo(['cepResidencial']), 'cep');
  assert.equal(v.classificarCampo(['', 'Digite seu CEP']), 'cep');
  assert.equal(v.classificarCampo(['recepcao', 'Exceção']), null, 'não confunde palavras');
  assert.equal(v.classificarCampo(['nome', 'email']), null);
  assert.equal(v.classificarCampo([]), null);
});
