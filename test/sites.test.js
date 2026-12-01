'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../src/sites.js');

test('normaliza o endereço digitado', () => {
  assert.equal(s.normalizarSite('https://www.Recife.pe.gov.br/servicos?x=1'), 'www.recife.pe.gov.br');
  assert.equal(s.normalizarSite('  exemplo.com.br  '), 'exemplo.com.br');
  assert.equal(s.normalizarSite('*.exemplo.org'), 'exemplo.org');
  assert.equal(s.normalizarSite('localhost:8080'), 'localhost');
  assert.equal(s.normalizarSite('127.0.0.1:5500/index.html'), '127.0.0.1');
  assert.equal(s.normalizarSite('não é site'), null);
  assert.equal(s.normalizarSite(''), null);
});

test('gera padrões de permissão', () => {
  assert.deepEqual(s.padroesDoSite('exemplo.com.br'), ['*://exemplo.com.br/*', '*://*.exemplo.com.br/*']);
  assert.deepEqual(s.padroesDoSite('localhost'), ['*://localhost/*']);
});

test('lista hosts a partir das permissões, sem o gov.br', () => {
  assert.deepEqual(
    s.hostsDosPadroes(['*://*.gov.br/*', '*://exemplo.com.br/*', '*://*.exemplo.com.br/*', '*://localhost/*']),
    ['exemplo.com.br', 'localhost']
  );
});
