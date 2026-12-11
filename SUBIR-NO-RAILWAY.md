# Como subir o Kairos no Railway

Esta pasta é o sistema completo, com os dados atuais. Ela tem o Kairos, o site oriondelivery.com.br, o servidor e o arquivo `dados-kairos.json` (os dados de 30/11/2026).
Não precisa instalar nada: o servidor só usa o Node 20 ou mais novo, sem dependências.

> **Atenção:** o `dados-kairos.json` tem dados de clientes e leads (nomes, telefones, e-mails). Trate esta pasta como confidencial: não publique num repositório público. O servidor nunca entrega esse arquivo pela internet.

## 1. Criar o projeto

1. No Railway, clique em **New Project → Deploy PostgreSQL**.
2. Instale a CLI do Railway (`npm i -g @railway/cli`) e rode `railway login`.
3. No terminal, dentro desta pasta, rode `railway link` e escolha o projeto.

## 2. Serviço do Kairos (o sistema)

1. No projeto, clique em **New → Empty Service** e dê o nome **kairos**.
2. Em **Variables**, crie:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `ADMIN_EMAIL` = `arthurrocha@orioncloudkitchens.com.br`
   - `ADMIN_SENHA` = uma senha provisória com pelo menos 8 caracteres. Passe essa senha para o Arthur.
3. Em **Settings → Networking**, clique em **Generate Domain**.
4. No terminal, rode `railway up --service kairos`.

**No primeiro início, o servidor faz tudo sozinho:**
- monta o banco;
- cria o login do Arthur;
- carrega os dados do `dados-kairos.json`;
- copia as imagens do blog.

Os registros nos logs devem mostrar `dados carregados: 886 registros`.

## 3. Serviço do site

1. No projeto, clique em **New → Empty Service** e dê o nome **site**.
2. Em **Variables**, crie:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `MODO` = `site`
   - `KAIROS_URL` = endereço do serviço kairos (ex.: `https://kairos.oriondelivery.com.br`, ou o `.up.railway.app` enquanto não houver domínio)
3. Em **Settings → Networking**, clique em **Generate Domain**.
4. No terminal, rode `railway up --service site`.

## 4. Conferir

- Abra o endereço do **kairos** e entre com o e-mail do Arthur e a senha provisória: os clientes, o CRM e o restante devem estar lá.
- Abra o endereço do **site** e acesse o `/blog`: os posts devem aparecer.
- Abra `/saude` nos dois: deve responder `ok`.

## 5. Depois (o Arthur faz pelo próprio sistema)

- **Logins da equipe:** em Sistema → Permissões → Logins. As senhas antigas não foram copiadas, então cada pessoa recebe uma senha nova.
- **Apps Script dos e-mails e da planilha:** em Sistema → Configurações → Avisos por e-mail, cole o endereço do Apps Script.
- **Domínios:** `kairos.oriondelivery.com.br` vai no serviço kairos, e `oriondelivery.com.br` e `www` vão no serviço site, em Settings → Networking → Custom Domain. O DNS é na Cloudflare. Ao trocar o endereço do Kairos, atualize `KAIROS_URL` nos dois serviços.

Os dados são carregados só uma vez, quando o banco está vazio. Para ter dados mais novos no dia da virada, use `servidor/migrar-do-supabase.js`: ele copia tudo direto do Supabase, inclusive os logins com as senhas atuais. O passo a passo completo está em `servidor/RAILWAY.md`.
