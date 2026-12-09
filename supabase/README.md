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
estragar nada. **E é isso que você faz quando o app ganha uma tabela ou uma coluna nova**: cole o
arquivo inteiro outra vez e rode. (Já aconteceu duas vezes: quando os cartões ganharam a múltipla
escolha, em que a tabela `cards` recebeu seis colunas, e quando chegaram os baralhos, que criaram a
tabela `decks` e mais duas colunas em `cards`.) O que já existe é deixado como está (`create table if not exists`,
`add column if not exists`), e só o que falta é criado — nenhum dado é perdido.

Depois confira em **Authentication → Policies** que as **oito** tabelas aparecem com
_RLS enabled_: `subjects`, `lessons`, `sessions`, `question_logs`, `scheduled_reviews`, `decks`,
`cards` e `review_logs`. Sem isso, qualquer pessoa com a chave pública leria os dados de todo mundo.

## 3. Ligar o login por e-mail e senha

No painel: **Authentication → Sign In / Providers → Email**.

- _Enable Email provider_: **ligado**;
- **_Confirm email_: desligado**. Ligado, o Supabase cria a conta mas não devolve a sessão
  enquanto um link não for clicado no e-mail — e esse link abre no Safari, fora do app
  instalado, onde a sessão não serve para nada;
- _Minimum password length_: pode ficar em 6. O app já cobra 8.

Nada mais precisa ser configurado aqui. O StudyFlow usa **e-mail e senha** justamente para não
depender de e-mail chegando: no plano gratuito não dá para editar os modelos de e-mail sem um
servidor de e-mail próprio (_"Set up custom SMTP to edit templates"_).

**O que isso custa:** sem e-mail configurado, não existe "esqueci minha senha" dentro do app.
Guarde a senha. Se ela se perder, o jeito de recuperar é pelo painel do Supabase
(**Authentication → Users** → o usuário → _Reset password_), e os dados continuam intactos no
aparelho de qualquer forma — a nuvem é só uma cópia.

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
- **O histórico de respostas dos cartões (`review_logs`) só cresce**: nada ali é editado nem
  excluído, então juntar por `id` é exatamente não duplicar. Ele viaja por último, porque é a
  tabela que mais cresce e nenhuma tela depende dela para funcionar.
