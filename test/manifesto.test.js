'use strict';
// Garante as promessas de privacidade e de permissões mínimas no próprio código.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const manifesto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8'));

test('manifesto V3 com permissões mínimas', () => {
  assert.equal(manifesto.manifest_version, 3);
  assert.deepEqual(manifesto.permissions, ['storage']);
  assert.deepEqual(manifesto.host_permissions, ['*://*.gov.br/*']);
  const tudo = JSON.stringify([manifesto.permissions, manifesto.host_permissions]);
  assert.ok(!tudo.includes('<all_urls>'), 'sem <all_urls> obrigatório');
  assert.ok(!tudo.includes('tabs'), 'sem permissão tabs');
});

test('arquivos citados no manifesto existem', () => {
  const citados = [
    ...Object.values(manifesto.icons),
    manifesto.action.default_popup,
    manifesto.options_ui.page,
    ...manifesto.content_scripts.flatMap((c) => [...c.js, ...(c.css || [])])
  ];
  for (const rel of citados) assert.ok(fs.existsSync(path.join(RAIZ, rel)), rel);
});

test('código sem eval, sem código remoto e sem chamadas de rede', () => {
  const pasta = path.join(RAIZ, 'src');
  for (const nome of fs.readdirSync(pasta).filter((n) => n.endsWith('.js'))) {
    const codigo = fs.readFileSync(path.join(pasta, nome), 'utf8');
    for (const proibido of [/\beval\s*\(/, /new\s+Function\s*\(/, /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /importScripts/, /https?:\/\/[^\s'"]+\.js/]) {
      assert.ok(!proibido.test(codigo), `${nome} contém ${proibido}`);
    }
  }
});

test('páginas da extensão não carregam scripts externos', () => {
  for (const pagina of ['options.html', 'popup.html']) {
    const html = fs.readFileSync(path.join(RAIZ, pagina), 'utf8');
    const srcs = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
    for (const s of srcs) assert.ok(!/^https?:/.test(s), `${pagina}: ${s}`);
    assert.ok(!/<script>(?!<\/script>)/.test(html), `${pagina}: sem script inline`);
  }
});
