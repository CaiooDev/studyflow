# Sincronização (Supabase)

O que precisa ser feito **no painel do Supabase**, uma vez só. O app não faz nada disso por
conta própria: ele só usa o endereço do projeto e a chave pública.

## 1. Criar o projeto

1. Entre em [supabase.com](https://supabase.com) e crie um projeto (o plano gratuito serve).
2. Região: escolha a mais perto do Brasil (`South America (São Paulo)`).
3. Guarde a senha do banco num lugar seguro — ela não é usada pelo app, mas é a senha de dono.

## 2. Criar as tabelas e as políticas de segurança

No painel: **SQL Editor** → **New query** → cole o conteúdo de [`schema.sql`](./schema.sql) →
**Run**.

Pode rodar de novo quando quiser: o arquivo é feito para ser aplicado mais de uma vez sem
estragar nada.

Depois confira em **Authentication → Policies** que as cinco tabelas aparecem com
_RLS enabled_. Sem isso, qualquer pessoa com a chave pública leria os dados de todo mundo.

## 3. Trocar o link de login pelo código de 6 dígitos

Por padrão o Supabase manda um **link** por e-mail. No iPhone esse link abre no Safari, fora do
app instalado, e a sessão não chega onde deveria. Por isso o StudyFlow usa **código**.

No painel: **Authentication → Emails** (ou _Email Templates_) → modelo **Magic Link**. Troque o
corpo do e-mail por algo assim:

```html
<h2>Seu código do StudyFlow</h2>
<p>Use este código para entrar:</p>
<p style="font-size: 28px; font-weight: bold; letter-spacing: 4px">{{ .Token }}</p>
<p>Ele vale por 1 hora e só pode ser usado uma vez.</p>
```

O que importa é usar `{{ .Token }}` (o código) **em vez de** `{{ .ConfirmationURL }}` (o link).

Em **Authentication → Providers → Email**, deixe ligado:

- _Enable Email provider_;
- _Confirm email_ pode ficar como está — no login por código, o próprio código já confirma.

## 4. Pegar as chaves e colocar no `.env`

No painel: **Project Settings → API**.

```
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Copie para o `.env` (que está no `.gitignore` e **nunca** vai para o GitHub).

A chave `anon` é pública de propósito: ela vai dentro do app, que roda no celular de quem usa.
Quem protege os dados são as políticas de RLS do passo 2, não o segredo da chave. A chave
`service_role` **nunca** entra no projeto — ela ignora toda a segurança por linha.

## 5. Mesmas variáveis no Cloudflare

Para o app publicado também sincronizar, as duas variáveis precisam existir no build da nuvem:
no painel do Cloudflare, **Workers & Pages → studyflow → Settings → Variables and Secrets**,
e aí um novo deploy.

## Como a sincronização funciona

- **Local-first**: a tela só lê e grava no IndexedDB do aparelho. A nuvem é cópia, não fonte.
- **Enviar**: tudo que mudou no aparelho depois do último envio (`updated_at` maior que o
  marcador guardado) sobe de uma vez, com _upsert_.
- **Receber**: o aparelho pergunta pelo que tem `server_updated_at` mais novo que o marcador
  dele, com 2 segundos de folga para trás — duas gravações no servidor podem terminar fora de
  ordem, e a folga evita que um registro escape.
- **Conflito**: ganha o registro com `updated_at` maior (_last-write-wins_), registro por
  registro. É a mesma regra do backup em arquivo, que já estava pronta e testada.
- **Exclusão**: ninguém apaga de verdade. O registro viaja com `deleted_at` preenchido, e é
  assim que "excluí no Android" chega no iPhone.
- **O cronômetro em andamento não sincroniza**: ele é o estado de um aparelho específico.
