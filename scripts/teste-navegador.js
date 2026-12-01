#!/usr/bin/env node
// Teste ponta a ponta no Google Chrome de verdade (headless), sem dependências.
// Uso: npm run demo (em outro terminal) e depois: npm run teste:navegador [-- --sessao]
// Carrega a extensão via CDP (Extensions.loadUnpacked), abre o formulário de exemplo
// em http://demo.gov.br:5173 (mapeado para 127.0.0.1), digita, confere e tira prints em docs/prints.
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const EXT = path.resolve(__dirname, '..');
const PRINTS = path.resolve(__dirname, '..', 'docs', 'prints');
const ESPERA_SESSAO = process.argv.includes('--sessao');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const perfil = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'gbmf-perfil-'));

const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
  '--user-data-dir=' + perfil, '--no-first-run', '--no-default-browser-check',
  '--host-resolver-rules=MAP demo.gov.br 127.0.0.1', '--window-size=1280,900', '--hide-scrollbars',
  'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
chrome.stderr.on('data', () => {});

const escrita = chrome.stdio[3];
const leitura = chrome.stdio[4];
let id = 0;
const pendentes = new Map();
const ouvintes = [];
let buffer = '';
leitura.on('data', (d) => {
  buffer += d.toString('utf8');
  let i;
  while ((i = buffer.indexOf('\0')) >= 0) {
    const msg = JSON.parse(buffer.slice(0, i));
    buffer = buffer.slice(i + 1);
    if (msg.id && pendentes.has(msg.id)) {
      const { ok, erro } = pendentes.get(msg.id);
      pendentes.delete(msg.id);
      msg.error ? erro(new Error(JSON.stringify(msg.error))) : ok(msg.result);
    } else ouvintes.forEach((f) => f(msg));
  }
});
function cdp(method, params = {}, sessionId) {
  const msg = { id: ++id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  escrita.write(JSON.stringify(msg) + '\0');
  return new Promise((ok, erro) => pendentes.set(msg.id, { ok, erro }));
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrir(url, largura = 1280, altura = 900) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  await cdp('Page.enable', {}, sessionId);
  await cdp('Runtime.enable', {}, sessionId);
  await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 2, mobile: false }, sessionId);
  await cdp('Page.navigate', { url }, sessionId);
  await dormir(1500);
  return { sessionId, targetId };
}
async function avaliar(s, expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, s);
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function print(s, nome, clip) {
  const r = await cdp('Page.captureScreenshot', Object.assign({ format: 'png' }, clip ? { clip } : {}), s);
  fs.writeFileSync(path.join(PRINTS, nome), Buffer.from(r.data, 'base64'));
  console.log('print:', nome);
}
async function digitar(s, seletor, texto) {
  await avaliar(s, `document.querySelector(${JSON.stringify(seletor)}).focus()`);
  for (const ch of texto) { await cdp('Input.insertText', { text: ch }, s); await dormir(15); }
}

(async () => {
  const resultado = {};
  try {
    const { id: extId } = await cdp('Extensions.loadUnpacked', { path: EXT });
    resultado.extensaoCarregada = extId;
    console.log('extensão carregada:', extId);

    const { sessionId: s } = await abrir('http://demo.gov.br:5173/');
    resultado.contentScriptAtivo = await avaliar(s, `!!document.querySelector('.gbmf-flutuante')`);

    await digitar(s, '#txtCpf', '52998224725');
    await digitar(s, '#documento-empresa', '12abc34501de35');
    await digitar(s, '#cpfCnpj', '11222333000180');
    await digitar(s, '#campo7', '50050000');
    await digitar(s, '#limitado', '12345678900');
    await digitar(s, '#nome', 'Maria');
    // CPF com erro digitado depois, para o aviso ficar visível
    await avaliar(s, `(()=>{const e=document.querySelector('#txtCpf');e.focus();e.select();})()`);
    await digitar(s, '#txtCpf', '52998224724');
    await dormir(300);
    resultado.valores = await avaliar(s, `Object.fromEntries([...document.querySelectorAll('input')].map(i=>[i.id,i.value]))`);
    resultado.avisosVisiveis = await avaliar(s, `[...document.querySelectorAll('.gbmf-aviso')].filter(a=>!a.hidden).map(a=>a.textContent)`);
    resultado.regiaoViva = await avaliar(s, `(document.querySelector('.gbmf-sr')||{}).textContent`);
    resultado.ariaDescribedbyCpf = await avaliar(s, `document.querySelector('#txtCpf').getAttribute('aria-describedby')`);
    await print(s, 'formulario-mascaras.png');

    // Envio não é bloqueado
    await avaliar(s, `document.querySelector('button[type=submit]').click()`);
    await dormir(300);
    resultado.envio = await avaliar(s, `document.querySelector('#resultado').textContent`);

    // Leitura confortável
    await avaliar(s, `document.querySelector('.gbmf-flutuante').click()`);
    await dormir(300);
    await avaliar(s, `document.querySelector('[data-acao=maior]').click()`);
    await avaliar(s, `document.querySelector('[data-acao=maior]').click()`);
    await dormir(400);
    resultado.classesFonte = await avaliar(s, `document.documentElement.className`);
    await print(s, 'leitura-fonte-130.png');
    await avaliar(s, `document.querySelector('[data-acao=contraste]').click()`);
    await dormir(400);
    resultado.classesContraste = await avaliar(s, `document.documentElement.className`);
    await print(s, 'leitura-alto-contraste.png');
    await avaliar(s, `document.querySelector('[data-acao=restaurar]').click()`);
    await dormir(300);
    resultado.classesRestaurado = await avaliar(s, `document.documentElement.className`);

    // Opções e popup (páginas da extensão abertas como aba)
    const op = await abrir(`chrome-extension://${extId}/options.html`, 900, 1400);
    await dormir(500);
    await print(op.sessionId, 'opcoes-claro.png');
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }, op.sessionId);
    await dormir(300);
    await print(op.sessionId, 'opcoes-escuro.png');
    // Liga/desliga pelas opções e confere no storage
    await avaliar(op.sessionId, `(()=>{const c=document.querySelector('#mascarasFormatar');c.click();})()`);
    await dormir(300);
    resultado.storageAposClique = await avaliar(op.sessionId, `chrome.storage.sync.get(null)`);
    await avaliar(op.sessionId, `chrome.storage.sync.set({mascarasFormatar:true})`);

    const pp = await abrir(`chrome-extension://${extId}/popup.html`, 320, 380);
    await print(pp.sessionId, 'popup.png');

    if (ESPERA_SESSAO) {
      await avaliar(op.sessionId, `chrome.storage.sync.set({sessaoMinutos:1})`);
      const sess = await abrir('http://demo.gov.br:5173/');
      console.log('aguardando ~90 s sem interação para o aviso de sessão...');
      await dormir(90000);
      resultado.bannerSessao = await avaliar(sess.sessionId, `(()=>{const b=document.querySelector('.gbmf-banner');return b&&!b.hidden?b.textContent:null})()`);
      await print(sess.sessionId, 'aviso-sessao.png');
      await avaliar(op.sessionId, `chrome.storage.sync.set({sessaoMinutos:15})`);
    }
  } catch (e) {
    resultado.erro = String(e && e.message || e);
  }
  console.log(JSON.stringify(resultado, null, 2));
  chrome.kill();
  await dormir(1500);
  try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
  process.exit(0);
})();
