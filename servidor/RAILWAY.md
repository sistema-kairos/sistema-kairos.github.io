# Kairos e site da Órion no Railway

Tudo fica num projeto do Railway com 3 peças:

| Peça | O que é | Endereço sugerido |
|---|---|---|
| **Postgres** | o banco de dados (no lugar do Supabase) | — |
| **kairos** | o sistema, o login, as funções do banco e as rotinas automáticas | kairos.oriondelivery.com.br |
| **site** | o site e o blog (no lugar do Worker da Cloudflare) | oriondelivery.com.br |

Os dois serviços usam o mesmo código (este repositório). Muda só a variável `MODO`.

O que o Supabase fazia e agora é feito pelo servidor (pasta `servidor/`):

- **Login da equipe:** as senhas atuais são copiadas, então ninguém precisa criar senha nova. Os logins novos são criados em **Sistema → Permissões → Logins**.
- **Permissões:** continuam no banco, com as mesmas regras do `supabase-schema.sql`.
- **Rotinas automáticas:**
  - milestones, todo dia às 8h;
  - teste do formulário, às 9h;
  - faturamento, nos dias 3 e 16;
  - limpeza, todo dia.
- **E-mails e importação da planilha:** continuam pelo Apps Script.
- **Imagens do blog:** ficam guardadas no banco.

O banco é montado sozinho a cada publicação do serviço **kairos**: ele roda o `supabase-schema.sql`, que pode rodar várias vezes sem problema. Para mudar o banco, edite esse arquivo e publique. O `scripts/aplicar-sql.sh` e a pasta `supabase/migrations` eram do Supabase e não são mais usados.

## 1. Montar no Railway (sem mexer no que está no ar)

1. **Criar o projeto e o banco.** No Railway, clique em **New Project → Deploy PostgreSQL**.
2. **Criar o serviço do Kairos.**
   1. No projeto, clique em **New → GitHub Repo** e escolha `sistema-kairos/sistema-kairos.github.io`. Se o repositório não aparecer, libere o acesso do Railway à organização `sistema-kairos` no GitHub.
   2. Renomeie o serviço para **kairos**.
   3. Em **Variables**, crie `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`.
   4. Em **Settings → Networking**, clique em **Generate Domain**.
3. **Criar o serviço do site.**
   1. Clique em **New → GitHub Repo**, escolha o mesmo repositório e renomeie o serviço para **site**.
   2. Em **Variables**, crie:
      - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
      - `MODO` = `site`
      - `KAIROS_URL` = `https://kairos.oriondelivery.com.br`
   3. Em **Settings → Networking**, clique em **Generate Domain**.
4. **Esperar o primeiro deploy.** Quando o deploy terminar, abra o endereço `.up.railway.app` do kairos. A tela de login deve aparecer.

Enquanto isso, nada muda para a equipe: o GitHub Pages e a Cloudflare continuam usando o Supabase.

## 2. Copiar os dados (pode repetir quantas vezes quiser)

Para a cópia você precisa do Node instalado no Mac (nodejs.org). No terminal do VS Code, dentro da pasta do projeto, rode:

```bash
export ORIGEM='postgresql://postgres.xxxx:SENHA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres'
export DESTINO='postgresql://postgres:SENHA@xxxx.proxy.rlwy.net:12345/railway'
export NOVO_ENDERECO='https://kairos.oriondelivery.com.br'
node servidor/migrar-do-supabase.js            # só mostra o que vai copiar
node servidor/migrar-do-supabase.js --copiar   # copia
```

De onde vem cada variável:

- **ORIGEM:** no Supabase, clique em **Connect → Session pooler**. A senha é a do banco: Project Settings → Database.
- **DESTINO:** no Railway, abra **Postgres → Variables → `DATABASE_PUBLIC_URL`**.
- **NOVO_ENDERECO:** endereço final do Kairos. Num teste antes do domínio estar pronto, use o `.up.railway.app`.

A cópia substitui os dados do Railway pelos do Supabase. Ela leva:

- todos os registros;
- os ajustes, como o endereço do Apps Script;
- os logins com as senhas;
- as imagens do blog.

Também troca os endereços antigos (GitHub Pages e Supabase) pelo novo.

**O que testar no endereço do Railway:**

- login;
- CRM, Clientes, CS, Rotina, Faturamento, Sprints e Blog;
- criar e apagar um registro de teste;
- enviar uma imagem no blog;
- o formulário de leads;
- Status dos Sistemas → Testar agora.

## 3. Dia da virada (cerca de 1 hora)

1. **Avisar a equipe** para não usar o sistema por cerca de 30 minutos.
2. **Copiar os dados pela última vez:** rode `--copiar` com `NOVO_ENDERECO=https://kairos.oriondelivery.com.br`.
3. **Domínios no Railway.** Em kairos → Settings → Networking → **Custom Domain**, adicione `kairos.oriondelivery.com.br`. Em site, adicione `oriondelivery.com.br` e `www.oriondelivery.com.br`. O Railway mostra os registros de DNS.
4. **DNS na Cloudflare.**
   1. Em Workers → arthur → Settings → Domains, remova `oriondelivery.com.br`.
   2. Em DNS, crie os registros que o Railway mostrou: CNAME e TXT de verificação. Deixe a nuvem **cinza** (DNS only).
   3. Espere o Railway mostrar o domínio como ativo.
5. **Apps Script.**
   1. Cole a versão nova de `automacoes/email-aviso-previo.gs`, conferindo `KAIROS_URL` no arquivo.
   2. Clique em **Implantar → Gerenciar implantações → editar → Nova versão**. O endereço do Apps Script não muda.
6. **GitHub Pages.** Publique o redirecionamento que está em `servidor/redirecionar-github/` (o passo a passo está no LEIA.txt). Assim, links antigos, inclusive o do formulário com `utm_source`, levam para o endereço novo.
7. **Testar:**
   - login;
   - Status dos Sistemas → Testar agora (o formulário precisa ficar OK);
   - oriondelivery.com.br/blog;
   - Faturamento dos clientes → Importar agora.
8. **Avisar a equipe** do endereço novo: kairos.oriondelivery.com.br. O endereço `oriondelivery.com.br/SIEA` também abre o Kairos.

**Depois de uma semana funcionando:**

- apague o arquivo `.github/workflows/publicar-site.yml` e o Worker "arthur" da Cloudflare;
- depois de 30 dias, pause o projeto no Supabase (guarde-o como cópia de segurança até lá).

## Variáveis dos serviços

| Variável | kairos | site | Para que serve |
|---|---|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | `${{Postgres.DATABASE_URL}}` | banco |
| `MODO` | (não precisa) | `site` | o que o serviço entrega |
| `KAIROS_URL` | `https://kairos.oriondelivery.com.br` | `https://kairos.oriondelivery.com.br` | endereço do Kairos usado pelo banco, pelo site e pelo /SIEA |
| `SITE_URL` | — | (padrão `https://oriondelivery.com.br`) | endereço do site no blog e no sitemap |
| `ADMIN_EMAIL` / `ADMIN_SENHA` | só num banco vazio | — | cria o primeiro login |
