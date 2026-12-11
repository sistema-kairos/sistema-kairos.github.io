# Arthur: como subir esta pasta para o GitHub

Esta pasta é o Kairos completo, **exatamente o que está no ar hoje no Railway**: o servidor (`servidor/`), o `package.json`, o `railway.json` e todas as telas.

## Por que subir esta pasta

- A `main` do GitHub ficou parada na versão de 11/11. O commit de 10/12 ("Sincroniza com a versão no Railway") levou o GitHub só até essa versão de 11/11.
- Esta pasta é mais nova em todos os arquivos (editados até 09/12). Também tem o servidor e as telas novas: agentes, atendimento, central, clientes, produção, SDR, onboarding e proposta.
- Conferi arquivo por arquivo: **não existe nada no GitHub que esteja mais novo do que esta pasta**. Então não é preciso juntar versões. É só substituir.

## O que fazer

1. No seu computador, abra a cópia local do repositório `sistema-kairos/sistema-kairos.github.io`, na branch `main`, e rode `git pull`.
2. Copie **todo o conteúdo desta pasta** para a raiz do repositório e aceite substituir os arquivos.
3. **Não apague nem mexa** em `site/` nem em `.github/`. Eles ficam como estão no repositório, porque publicam o site na Cloudflare.
4. Confira que **não** entraram estes arquivos:
   - `dados-kairos.json`: tem nomes, telefones e e-mails de clientes, e o repositório é público.
   - qualquer arquivo começando com `sed`.

   O `.gitignore` desta pasta já bloqueia os dois.
5. Faça o commit e o push:
   ```
   git add -A
   git commit -m "Kairos completo com servidor (versão do Railway)"
   git push origin main
   ```
6. No GitHub, vá em **Settings da organização sistema-kairos → GitHub Apps → Railway → Configure** e libere o acesso ao repositório `sistema-kairos.github.io`.
7. Avise o Lucas que terminou. A partir daí, o Railway passa a publicar sozinho a cada push na `main`.

## Arquivos novos nesta pasta

- `.dockerignore`: impede que `site/`, `.github/` e o arquivo de dados entrem no deploy do Kairos.
- `.gitignore`: impede que `dados-kairos.json` seja enviado para o GitHub por engano.
- `versao.txt`: `202612101400`, o número que vamos usar para confirmar que o deploy veio do GitHub.

## Daqui para frente

Toda mudança no Kairos é feita no repositório e enviada com push na `main`. Não suba mais arquivos à mão no Railway, senão o GitHub volta a ficar desatualizado.
