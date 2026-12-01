#!/usr/bin/env node
/*
 * Gera dist/portais-mais-facil-<versão>.zip com só os arquivos da extensão,
 * pronto para enviar à Chrome Web Store / Edge Add-ons / Firefox Add-ons.
 * Sem dependências: escreve o ZIP com o zlib do próprio Node.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const RAIZ = path.resolve(__dirname, '..');
const INCLUIR = ['manifest.json', 'options.html', 'popup.html', 'LICENSE', '_locales', 'icones', 'src'];
const IGNORAR = /(^|\/)\.|\.md$/;

function listar(rel) {
  const abs = path.join(RAIZ, rel);
  if (!fs.existsSync(abs)) throw new Error('Arquivo obrigatório não encontrado: ' + rel);
  if (fs.statSync(abs).isDirectory()) {
    return fs.readdirSync(abs).sort().flatMap((n) => listar(path.posix.join(rel, n)));
  }
  return IGNORAR.test(rel) ? [] : [rel];
}

const TABELA_CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dataDos(d) {
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { hora, dia };
}

const manifesto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8'));
const arquivos = INCLUIR.flatMap(listar);
const locais = [];
const central = [];
let deslocamento = 0;
const { hora, dia } = dataDos(new Date());

for (const rel of arquivos) {
  const dados = fs.readFileSync(path.join(RAIZ, rel));
  const comprimido = zlib.deflateRawSync(dados, { level: 9 });
  const nome = Buffer.from(rel, 'utf8');
  const crc = crc32(dados);

  const cab = Buffer.alloc(30);
  cab.writeUInt32LE(0x04034b50, 0);
  cab.writeUInt16LE(20, 4);
  cab.writeUInt16LE(0x0800, 6); // nomes em UTF-8
  cab.writeUInt16LE(8, 8);      // deflate
  cab.writeUInt16LE(hora, 10);
  cab.writeUInt16LE(dia, 12);
  cab.writeUInt32LE(crc, 14);
  cab.writeUInt32LE(comprimido.length, 18);
  cab.writeUInt32LE(dados.length, 22);
  cab.writeUInt16LE(nome.length, 26);
  locais.push(cab, nome, comprimido);

  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0);
  cen.writeUInt16LE(20, 4);
  cen.writeUInt16LE(20, 6);
  cen.writeUInt16LE(0x0800, 8);
  cen.writeUInt16LE(8, 10);
  cen.writeUInt16LE(hora, 12);
  cen.writeUInt16LE(dia, 14);
  cen.writeUInt32LE(crc, 16);
  cen.writeUInt32LE(comprimido.length, 20);
  cen.writeUInt32LE(dados.length, 24);
  cen.writeUInt16LE(nome.length, 28);
  cen.writeUInt32LE(deslocamento, 42);
  central.push(cen, nome);

  deslocamento += cab.length + nome.length + comprimido.length;
}

const tamanhoCentral = central.reduce((s, b) => s + b.length, 0);
const fim = Buffer.alloc(22);
fim.writeUInt32LE(0x06054b50, 0);
fim.writeUInt16LE(arquivos.length, 8);
fim.writeUInt16LE(arquivos.length, 10);
fim.writeUInt32LE(tamanhoCentral, 12);
fim.writeUInt32LE(deslocamento, 16);

fs.mkdirSync(path.join(RAIZ, 'dist'), { recursive: true });
const destino = path.join(RAIZ, 'dist', `portais-mais-facil-${manifesto.version}.zip`);
fs.writeFileSync(destino, Buffer.concat([...locais, ...central, fim]));
console.log(`${arquivos.length} arquivos → ${path.relative(RAIZ, destino)}`);
