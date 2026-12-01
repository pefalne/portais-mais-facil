# Política de privacidade — Mais Fácil para Portais Públicos

Última atualização: 1º de dezembro de 2026.

A extensão **Mais Fácil para Portais Públicos** (`portais-mais-facil`) é um projeto independente, de código aberto, **sem vínculo com o Governo Federal** nem com qualquer órgão público.

## Resumo

**A extensão não coleta, não guarda e não envia nenhum dado pessoal. Ela não se comunica com nenhum servidor.**

## O que a extensão lê

Para funcionar, o script da extensão roda nas páginas `*.gov.br` (e nos sites que você mesmo liberar nas opções) e:

- lê o valor do campo de CPF, CNPJ ou CEP **enquanto você digita**, só para formatar e conferir o dígito verificador ali mesmo, na memória da página;
- observa se houve interação com a página (tecla, clique, rolagem), **sem registrar o que foi feito**, só para saber quanto tempo a página está parada;
- confere se a página tem campos de formulário visíveis.

Nada disso é gravado nem sai da aba.

## O que a extensão guarda

Somente as suas **preferências**: quais módulos estão ligados, minutos do aviso de sessão, tamanho do texto, alto contraste e espaçamento. Elas ficam em `chrome.storage.sync`, a área de configurações do próprio navegador. Se você ativou a sincronização do navegador (por exemplo, a conta Google no Chrome ou a conta Microsoft no Edge), essas preferências são sincronizadas entre os seus dispositivos pelo próprio navegador, como acontece com qualquer extensão. O projeto não tem acesso a elas.

A lista de "outros sites" que você libera fica registrada nas permissões do navegador, que você pode revogar a qualquer momento em `chrome://extensions`.

## O que a extensão não faz

- Não envia dados para servidores (não há servidor do projeto).
- Não usa analytics, cookies, rastreadores nem identificadores.
- Não carrega código remoto e não usa `eval`.
- Não lê senhas, nem o conteúdo de outros campos além de CPF, CNPJ e CEP.
- Não envia formulários, não clica em botões e não mantém sessões abertas.
- Não vende nem compartilha nada, porque não tem nada para vender ou compartilhar.

## Permissões

- `storage`: guardar as preferências.
- Acesso a `*://*.gov.br/*`: rodar os módulos nos sites gov.br.
- Opcionais (só se você pedir): acesso a outro site que você digitar e `scripting`, para rodar o mesmo script nesse site.

## Contato

Dúvidas ou problemas: abra uma *issue* em https://github.com/pefalne/portais-mais-facil.

Se esta política mudar, a nova versão será publicada neste mesmo arquivo, com a data atualizada.
