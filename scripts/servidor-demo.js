#!/usr/bin/env node
/*
 * Servidor local mínimo (sem dependências) para abrir exemplos/formulario.html
 * em http://localhost:5173/ — só escuta em 127.0.0.1.
 * Para a extensão agir aqui, adicione "localhost" em Opções → Usar em outros sites.
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORTA = Number(process.env.PORTA || 5173);
const RAIZ = path.resolve(__dirname, '..', 'exemplos');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const arquivo = path.resolve(RAIZ, '.' + (url === '/' ? '/formulario.html' : url));
  if (!arquivo.startsWith(RAIZ + path.sep)) { res.writeHead(403); return res.end('Proibido'); }
  fs.readFile(arquivo, (erro, dados) => {
    if (erro) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
    res.end(dados);
  });
}).listen(PORTA, '127.0.0.1', () => {
  console.log('Formulário de teste em http://localhost:' + PORTA + '/');
});
