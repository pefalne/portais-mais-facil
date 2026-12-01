# Mais Fácil para Portais Públicos

[![CI](https://img.shields.io/github/actions/workflow/status/pefalne/portais-mais-facil/ci.yml?branch=main&label=CI)](https://github.com/pefalne/portais-mais-facil/actions/workflows/ci.yml) [![CodeQL](https://img.shields.io/github/actions/workflow/status/pefalne/portais-mais-facil/codeql.yml?branch=main&label=CodeQL)](https://github.com/pefalne/portais-mais-facil/actions/workflows/codeql.yml)

Extensão de navegador (Manifest V3, para Chrome e Edge) que deixa os portais públicos brasileiros um pouco mais fáceis de usar: formata e confere CPF, CNPJ e CEP enquanto você digita, avisa quando a página ficou parada tempo demais e oferece um botão de leitura confortável.

> **Projeto independente, sem vínculo com o Governo Federal.** Não é um produto oficial do gov.br nem de nenhum órgão público. O nome "gov.br" aparece só para indicar onde a extensão funciona.

![Formulário de teste com a extensão: CPF formatado e aviso de dígito verificador](docs/prints/formulario-mascaras.png)

## Privacidade

- **Não coleta dados.** Nada do que você digita é guardado, registrado ou enviado.
- **Não se comunica com nenhum servidor.** O código não faz nenhuma requisição de rede (não há `fetch`, `XMLHttpRequest`, WebSocket nem código remoto). Um teste automatizado (`test/manifesto.test.js`) confere isso.
- As únicas informações salvas são as **suas preferências** (quais módulos estão ligados, tamanho do texto etc.), em `chrome.storage.sync`. Se você usa a sincronização do navegador, elas vão para a sua conta do navegador, como qualquer outra configuração. Não passam por nenhum servidor do projeto, porque ele não tem servidor.

Detalhes em [POLITICA-DE-PRIVACIDADE.md](POLITICA-DE-PRIVACIDADE.md).

## Módulos

Cada módulo liga e desliga na página de opções ou no popup da extensão.

### 1. Máscara e validação de CPF, CNPJ e CEP

- Descobre os campos pelo `name`, `id`, `placeholder`, `aria-label` e pelo texto do `<label>` (procura "cpf", "cnpj" e "cep" como palavras, então `txtCpf` e `cepResidencial` funcionam e "recepção" não é confundida com CEP).
- Formata enquanto você digita (`529.982.247-25`, `11.222.333/0001-81`, `50050-000`) mantendo o cursor no lugar.
- Aceita o **CNPJ alfanumérico** (em vigor a partir de julho de 2026): letras nas 12 primeiras posições, valor de cada caractere = código ASCII − 48, dígitos verificadores por módulo 11 com pesos 5..2, 9..2 e 6..2, 9..2. Exemplo válido: `12.ABC.345/01DE-35`.
- Campo que aceita CPF **ou** CNPJ: vira CNPJ quando passa de 11 caracteres ou quando aparece uma letra.
- Quando o dígito verificador não confere, mostra um aviso discreto embaixo do campo em foco, anuncia para leitores de tela (`aria-live`) e liga o texto ao campo por `aria-describedby`. Fora do foco, fica só uma linha colorida embaixo do campo.
- **Nunca impede o envio do formulário.** A extensão não escuta o evento `submit`.
- Se o site limita o campo a menos caracteres do que o formato (por exemplo `maxlength="11"` para CPF só com números), a extensão **não formata**, só avisa. Também dá para desligar a formatação e ficar só com o aviso.

### 2. Aviso de sessão expirando (só em `*.gov.br`)

- Mostra um banner discreto quando a página fica **X minutos sem interação** (padrão 15, configurável de 1 a 120), lembrando de salvar ou copiar o que você está preenchendo.
- Por padrão só aparece em páginas que têm formulário.
- **Não clica em nada e não mantém a sessão viva.** É só um lembrete.

![Banner de sessão](docs/prints/aviso-sessao.png)

### 3. Leitura confortável

- Botão flutuante **Aa** no canto da página com: aumentar/diminuir texto (até 175%), alto contraste, mais espaço entre linhas e "voltar ao normal".
- Tudo por CSS injetado com prefixo próprio (`gbmf-`), sem alterar o conteúdo da página.
- Respeita `prefers-reduced-motion`: sem animações da extensão e, com contraste/espaçamento ligados, também corta as animações da página.

![Alto contraste com texto a 130%](docs/prints/leitura-alto-contraste.png)

## Permissões

| Permissão | Por quê |
|---|---|
| `storage` | Guardar as suas preferências. |
| `host_permissions: *://*.gov.br/*` | Rodar os módulos nos sites gov.br. É a única permissão de site obrigatória. |
| `optional_host_permissions: *://*/*` + `optional_permissions: scripting` | **Opcionais**, só pedidas se você adicionar outro site em "Usar em outros sites" (o navegador mostra o pedido). Servem para registrar o mesmo script nesse site. |

Não usa `<all_urls>` obrigatório, nem `tabs`, nem `activeTab`, nem service worker. Os content scripts não usam `eval` nem código remoto.

## Como instalar (modo desenvolvedor)

1. Baixe ou clone este repositório.
2. No Chrome, abra `chrome://extensions` (no Edge, `edge://extensions`).
3. Ligue o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e escolha a pasta do projeto (a que tem o `manifest.json`).
5. Fixe o ícone na barra para acessar o popup.

**Firefox (128 ou mais novo):** o manifesto já traz `browser_specific_settings`. Para testar, abra `about:debugging#/runtime/this-firefox` → **Carregar extensão temporária** → escolha o `manifest.json`. Não foi testado a fundo no Firefox.

## Como testar

```bash
npm test                 # testes da lógica (CPF, CNPJ numérico e alfanumérico, CEP, detecção de campos, manifesto)
npm run demo             # serve exemplos/formulario.html em http://localhost:5173
```

Para a extensão agir no formulário de exemplo, abra as **opções** da extensão → **Usar em outros sites** → adicione `localhost` e aceite a permissão. Depois abra `http://localhost:5173` e use os exemplos da página.

Teste ponta a ponta no Chrome de verdade (headless, sem dependências; precisa do Google Chrome instalado):

```bash
npm run demo             # em um terminal
npm run teste:navegador  # em outro; com "-- --sessao" também espera ~90 s pelo banner de sessão
```

Ele carrega a extensão pelo protocolo de depuração do Chrome, abre o formulário num endereço `demo.gov.br` apontado para a sua máquina, digita nos campos, confere os valores e salva os prints em `docs/prints/`.

Outros comandos:

```bash
npm run zip      # gera dist/portais-mais-facil-<versão>.zip para enviar às lojas
npm run icones   # regera os PNGs a partir de icones/icone.svg (usa o Chrome headless)
```

## Estrutura

```
manifest.json
options.html, popup.html
src/validacao.js    lógica pura de CPF/CNPJ/CEP e detecção de campo (testada com node --test)
src/sites.js        lógica pura dos "outros sites"
src/config.js       preferências padrão
src/conteudo.js     content script (os três módulos)
src/conteudo.css    estilos injetados (prefixo gbmf-)
src/options.js, src/popup.js, src/paginas.css
exemplos/formulario.html   página de teste local
scripts/            servidor de demonstração, empacotador, teste no navegador, ícones
test/               testes automatizados
```

## Limitações

- **Os portais mudam o HTML sem aviso.** A detecção depende de pistas como `name`, `id`, `placeholder` e rótulo. Se o portal usar nomes genéricos (`campo7`) sem rótulo, a extensão não reconhece o campo.
- Campos dentro de `iframe` não são tratados (a extensão roda só no quadro principal).
- Alguns portais já têm máscara própria. A formatação da extensão gera o mesmo formato, mas em casos raros as duas podem disputar o cursor. Se acontecer, desligue "Formatar enquanto digito" e fique só com o aviso.
- O aviso de sessão é uma estimativa por tempo parado. A extensão não sabe quanto tempo de sessão o portal realmente dá.
- O alto contraste é genérico (fundo preto, texto branco, links amarelos) e pode deixar alguns elementos visuais estranhos. O gov.br tem o seu próprio modo de contraste, que pode ser melhor em páginas oficiais.
- O aviso de dígito verificador confere só a matemática do número. **Não diz se o CPF ou CNPJ existe ou está regular.**

## Licença

[MIT](LICENSE) © 2026 Pedro Francisco Alves Neto. Projeto independente, sem vínculo com o Governo Federal.
