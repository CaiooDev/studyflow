# StudyFlow — regras do projeto para agentes de IA

PWA gratuito e open source (licença MIT) para organizar estudos: matérias e aulas com progresso, cronômetro de estudo e estatísticas. Funciona no iPhone e no Android, instalado pela tela inicial, sem lojas de apps.

O dono do projeto é o **Caio**, estudante de Ciência da Computação (UFRPE, 3º período) que está fazendo o CS50. O agente escreve o código; o Caio revisa e pergunta o que não entender.

## Como trabalhar

- **Converse e explique em português do Brasil.** Código, nomes de arquivos, variáveis e mensagens de commit ficam em inglês.
- **Seguir as etapas na ordem e emendar uma na outra, sem esperar "ok"** (ver "Etapas"). Não adiantar funcionalidades de etapas futuras. Ao terminar cada etapa: rodar lint/test/build, fazer commit, atualizar o "Status", escrever um resumo curto e seguir para a próxima.
- **Paradas obrigatórias (só estas):**
  1. Fim da Etapa 0: o Caio instala o app no iPhone e no Android antes de o resto ser construído em cima.
  2. Qualquer ação que dependa do Caio (criar repositório remoto, `git push`, Cloudflare, Supabase, contas, chaves).
  3. Fim da Etapa 4 (v1.0 pronta), para o Caio testar no dia a dia.
  4. Dúvida que mude o comportamento do produto. Detalhe técnico: decidir sozinho e mencionar no resumo.
- **Não começar a Etapa 5 (sync) sem o "ok" do Caio.**
- **Explicar decisões técnicas importantes** de forma breve no resumo da etapa, em linguagem simples, com o termo técnico entre parênteses na primeira vez (ex.: "uma função que roda quando a tela muda (_callback_)").
- **Dependências novas:** só com justificativa e só se não houver alternativa simples. Perguntar antes de adicionar qualquer biblioteca fora da stack abaixo.
- **Commits pequenos**, um por mudança lógica, com mensagens no formato Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- **Perguntar antes de:** criar repositório remoto, fazer `git push`, conectar serviços externos (Cloudflare, Supabase) ou apagar arquivos.
- **Nunca** colocar chaves, tokens ou senhas no código ou no repositório (o repositório é público). Usar `.env` (no `.gitignore`) e manter um `.env.example` sem valores reais.
- Rodar `npm run lint`, `npm run test` e `npm run build` antes de dizer que uma etapa está pronta.
- Ao concluir cada etapa, atualizar a seção **"Status"** no fim deste arquivo.

## Decisões já tomadas (não mudar sem perguntar)

| Tema                           | Decisão                                                                                                                                                                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arquitetura                    | **Local-first**: a interface só lê e grava no IndexedDB do aparelho. A nuvem é só sincronização (v2).                                                                                                                                                                                    |
| v1 × v2                        | **v1 100% local** (offline, backup por arquivo JSON). Sincronização só na v2.                                                                                                                                                                                                            |
| Build                          | Vite                                                                                                                                                                                                                                                                                     |
| Interface                      | React + TypeScript (modo `strict`)                                                                                                                                                                                                                                                       |
| Rotas                          | React Router                                                                                                                                                                                                                                                                             |
| Banco local                    | IndexedDB via **Dexie.js** (`dexie` + `dexie-react-hooks` / `useLiveQuery`)                                                                                                                                                                                                              |
| PWA                            | `vite-plugin-pwa` (Workbox), com aviso "Nova versão disponível — atualizar"                                                                                                                                                                                                              |
| Estilo                         | **CSS puro** com variáveis (design tokens) + **CSS Modules**. Sem Tailwind, sem biblioteca de componentes.                                                                                                                                                                               |
| Gráficos                       | SVG próprio na v1 (sem biblioteca de gráficos)                                                                                                                                                                                                                                           |
| FSRS dos cartões               | **`ts-fsrs` 5.4.2** (exceção de dependência aprovada pelo Caio). Versão fixa: a 6.x exige Node 24, puxa dependência e é assíncrona. O FSRS escrito à mão em `domain/fsrs/` continua servindo as revisões de aula/sessão (`ScheduledReview`) — migrar mudaria as datas já agendadas.      |
| Testes                         | Vitest para a lógica de domínio                                                                                                                                                                                                                                                          |
| Hospedagem                     | **Cloudflare Workers com assets estáticos** (`wrangler.jsonc`, `not_found_handling: single-page-application`), conectado ao repositório do GitHub (`CaiooDev`)                                                                                                                           |
| Sync + login (v2)              | **Supabase** (Postgres + Auth + RLS). Login por **e-mail e senha** (`/auth/v1/signup` e `grant_type=password`), sem depender de e-mail chegando: no plano gratuito não dá para editar o modelo de e-mail sem SMTP próprio, e magic link no iPhone abre no Safari, fora do app instalado. |
| Sessão que passa da meia-noite | **Dividir entre os dias** no cálculo das estatísticas (a sessão continua sendo um registro só).                                                                                                                                                                                          |

## Estrutura de pastas

```
src/
  app/        App.tsx, rotas, layout (barra de abas inferior; barra lateral em telas largas)
  domain/     tipos e funções puras (progresso, tempo do cronômetro, estatísticas) + testes *.test.ts
  db/         schema Dexie, migrations, repositórios (único lugar que acessa o banco)
  features/
    subjects/ matérias e aulas
    cards/    baralhos, cartões de memorização (flashcards) e a sessão de revisão
    timer/    cronômetro, histórico de sessões e questões resolvidas
    reviews/  agendamento de revisões espaçadas (FSRS)
    stats/    painel "Hoje" e estatísticas
    settings/ tema, backup (exportar/importar), como instalar, sobre
    sync/     (só na v2)
  ui/         componentes reutilizáveis (Button, Card, ProgressRing, Sheet, EmptyState...)
  styles/     tokens.css (cores, espaçamentos, raios, fontes, tema claro/escuro), global.css
public/       ícones do app (192, 512, maskable, apple-touch-icon)
supabase/     (v2) SQL das tabelas e políticas RLS
```

- Componentes React não acessam o Dexie direto: usam hooks/repositórios de `db/`.
- Regras de negócio ficam em `domain/` como funções puras e testadas, sem React.

## Modelo de dados (já preparado para o sync da v2)

Todo registro sincronizável tem:

- `id: string` — UUID gerado no aparelho (`crypto.randomUUID()`). **Nunca** id numérico sequencial.
- `createdAt`, `updatedAt: number` — epoch em milissegundos.
- `deletedAt: number | null` — exclusão "mole": marcar, não apagar. As telas filtram `deletedAt === null`.

Entidades:

- `Subject` (matéria): `name`, `color`, `icon?`, `order`, `archivedAt: number | null`
- `Lesson` (aula): `subjectId`, `title`, `order`, `completedAt: number | null` (null = pendente)
- `StudySession` (sessão finalizada): `subjectId: string | null`, `segments: { start: number; end: number }[]`, `source: 'timer' | 'manual'`, `note?`
- `ActiveTimer` (**só local, nunca sincroniza**; registro único): `subjectId`, `segments` já fechados, `currentStart: number | null`, `status: 'running' | 'paused'`
- `QuestionLog` (questões resolvidas): `sessionId: string | null`, `subjectId: string | null`, `totalQuestions`, `correctQuestions: number | null`, `isCorrectRequired`
- `Deck` (baralho): `name`, `color`, `icon`, `subjectId: string | null` (null = baralho solto), `newPerDay`, `order`, `language: string | null` (o idioma do botão 🔊; null = sem voz)
- `Card` (cartão de memorização): `deckId: string`, `front`, `back`, `kind: 'basic' | 'choice'`, `choices: { id, text }[]`, `correctChoiceId`, `shuffleChoices`, `explanation`, `suspendedAt: number | null`, `pairId: string | null` (liga os dois cartões de um par invertido) + o estado FSRS completo, com os nomes do `ts-fsrs` em `snake_case` (`due`, `stability`, `difficulty`, `elapsed_days`, `scheduled_days`, `learning_steps`, `reps`, `lapses`, `state`, `last_review`). **No cartão de múltipla escolha o `back` continua existindo**: ele guarda o texto da alternativa correta, e é isso que deixa a lista, a prévia, a exportação e a deduplicação da importação funcionarem sem caso especial.
- `ReviewLog` (resposta dada a um cartão; **só de acrescentar**, nunca editado nem excluído): `cardId`, `rating: 1..4`, `reviewedAt` + o estado do cartão **antes** daquela resposta
- `ScheduledReview` (revisão espaçada do FSRS): `subjectId`, `lessonId: string | null`, `title`, `scheduledFor`, `estimatedMinutes`, `status: 'pending' | 'completed' | 'skipped'`, `targetRetention`, `stability`, `difficulty`

**O cartão não tem matéria.** A matéria de um cartão é a matéria do baralho dele: com os dois
guardando, um cartão movido de baralho diria duas coisas diferentes sobre a mesma pergunta. Por
isso a tela da matéria lê os baralhos ligados a ela, e a deduplicação da importação é por baralho.

O progresso de uma matéria é **calculado** (aulas concluídas / total de aulas não excluídas), nunca armazenado.

## Cronômetro (regra crítica)

- **Não contar o tempo somando ticks.** No iOS o JavaScript congela em segundo plano.
- Tempo = soma dos `segments` fechados + (`running` ? `Date.now() - currentStart` : 0).
- Gravar o estado no IndexedDB a cada iniciar / pausar / retomar / finalizar, para sobreviver a app fechado, tela bloqueada e reinício do aparelho.
- `setInterval` serve só para redesenhar a tela. Recalcular no evento `visibilitychange`.
- Sessão aberta há mais de 4 h ao voltar ao app: perguntar se ainda está estudando e permitir corrigir o fim.
- Estatísticas por dia dividem os `segments` na meia-noite do fuso local.

## Limitações de iOS a respeitar

- Sem prompt automático de instalação: ter a tela "Como instalar" (Safari → Compartilhar → Adicionar à Tela de Início).
- O app instalado não compartilha armazenamento com o Safari.
- Chamar `navigator.storage.persist()` e oferecer exportar/importar JSON.
- `navigator.vibrate` não existe no iOS: feedback de conclusão deve ser visual (animação).
- Nada roda em segundo plano; notificações ficam fora da v1.
- Testar sempre em aparelho real (iPhone e tablet Android), não só no navegador do PC.

## Interface

- 5 abas na barra inferior: **Hoje**, **Matérias**, **Revisar**, **Cronômetro**, **Estatísticas**. Ajustes por ícone no topo da aba Hoje. Com 5 abas, o rótulo cai para 11 px em telas de até 420 px, para "Estatísticas" caber inteiro.
- Mini-barra do cronômetro visível em todas as abas quando houver sessão ativa.
- Aparência de app de produtividade, não de painel administrativo: espaçamento generoso, cartões, cores por matéria, hierarquia clara, pouca informação por tela.
- Tema claro / escuro / seguir o sistema, via variáveis CSS.
- Respeitar `safe-area-inset-*` (notch do iPhone) e alvos de toque de no mínimo 44 px.
- Estados vazios com orientação ("Crie sua primeira matéria").
- Textos da interface em português do Brasil.

## Etapas

| #   | Etapa                                                                                                                                                                                                                                                                                                                  | Pronto quando                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 0   | **Fundação**: `git init`, Vite + React + TS, ESLint + Prettier, Vitest, estrutura de pastas, tokens CSS, layout com as 4 abas vazias, manifest + ícones provisórios, `vite-plugin-pwa`, README, LICENSE (MIT), `.gitignore`, `.env.example`. Depois, com o Caio: repositório no GitHub + deploy no Cloudflare Workers. | App instalado no iPhone e no Android abrindo offline                    |
| 1   | **Matérias e aulas**: schema Dexie, CRUD, progresso automático, adicionar várias aulas de uma vez ("Aula 01" a "Aula N"), reordenar, desfazer exclusão                                                                                                                                                                 | Criar, fechar o app, reabrir: tudo lá                                   |
| 2   | **Cronômetro**: lógica em `domain/` com testes, iniciar/pausar/retomar/finalizar, matéria opcional, histórico, sessão manual, aviso de sessão esquecida                                                                                                                                                                | Bloquear a tela 10 min e voltar com o tempo certo                       |
| 3   | **Hoje + Estatísticas**: hoje, semana, total, nº de sessões, gráfico dos últimos 7 dias, tempo por matéria                                                                                                                                                                                                             | Números batem com o histórico                                           |
| 4   | **Polimento → v1.0**: tema claro/escuro, animações, estados vazios, boas-vindas, "Como instalar", exportar/importar JSON, aviso de nova versão, `storage.persist()`                                                                                                                                                    | Outra pessoa instala e usa sem explicação                               |
| 4.5 | **Cartões de memorização (flashcards)**: aba Revisar, baralhos, agendamento pelo `ts-fsrs`, fila diária com limite de novos por baralho, 2 ou 4 botões de resposta, import/export TSV do Anki                                                                                                                          | Importar o glossário do Anki e revisar sem duplicar nada                |
| 5   | **Sync → v2.0**: Supabase (tabelas + RLS por `user_id = auth.uid()`), login OTP, push/pull com cursor, _last-write-wins_ por registro, excluir conta, política de privacidade                                                                                                                                          | Criar no Android → aparece no iPhone, inclusive depois de ficar offline |
| 6   | **Extras**: metas e sequência de dias, arquivar matéria, layout de tablet em duas colunas, Pomodoro, notificações                                                                                                                                                                                                      | Conforme uso real                                                       |

## Status

- 2026-12-03 — Planejamento aprovado.
- 2026-12-03 — **Etapa 0 concluída** (código). Projeto em `C:\dev\Projetos\studyflow`, `git init` feito na branch `main`.
  Vite + React 19 + TS `strict`, ESLint + Prettier, Vitest, tokens CSS com tema claro/escuro, layout com as 4 abas,
  `vite-plugin-pwa` com aviso de nova versão, ícones provisórios, README, LICENSE, `.gitignore`, `.env.example`.
  Decisões técnicas: TypeScript fixado em 5.9 (o `typescript-eslint` ainda não suporta o 7);
  `exactOptionalPropertyTypes` desligado (atrita com os tipos de CSS Modules); `.gitattributes` com `eol=lf`;
  `.nvmrc` + `engines` fixando o Node 22 para o build na nuvem.
- 2026-12-03 — Código no GitHub (`CaiooDev/studyflow`, público).
- 2026-12-03 — Hospedagem mudou de Cloudflare **Pages** para **Workers com assets estáticos**: o `public/_redirects`
  foi apagado (no Worker ele dava "Infinite loop detected") e trocado pelo `wrangler.jsonc` com
  `not_found_handling: "single-page-application"`, que é o que faz as rotas internas (`/materias`) abrirem direto.
- 2026-12-03 — **Etapa 0 fechada**: deploy no Cloudflare Workers no ar e app instalado pelo Caio.
- 2026-12-03 — **Etapa 1 concluída** (matérias e aulas). Dexie com schema versão 1 (`subjects`, `lessons`),
  repositórios em `db/` (único lugar que fala com o banco), regras puras em `domain/subjects.ts` com 26 testes.
  Telas: lista de matérias com anel de progresso, detalhe da matéria com aulas, criar/editar/excluir,
  adicionar várias aulas numeradas de uma vez, renomear, reordenar com setas e desfazer exclusão.
  Decisões técnicas: `deletedAt` fica **fora dos índices** (o IndexedDB não indexa `null`), então os excluídos
  são filtrados em memória; excluir matéria carimba a mesma data nas aulas dela, e é esse carimbo que o
  "Desfazer" usa para restaurar só o que sumiu junto; reordenar é por setas ↑↓ (arrastar exigiria biblioteca);
  o aviso de "Desfazer" da matéria viaja pelo estado da navegação, não por estado global.
- 2026-12-03 — **Etapa 2 concluída** (cronômetro). Schema do Dexie na versão 2 (`sessions`, `activeTimer`),
  lógica pura em `domain/timer.ts` com 47 testes novos. Iniciar/pausar/retomar/finalizar, matéria opcional
  (trocável no meio da sessão), histórico agrupado por dia, sessão manual, aviso de sessão esquecida e
  mini-barra do cronômetro nas outras abas.
  Decisões técnicas: o `setInterval` só redesenha a tela (500 ms) e é desligado quando não há sessão rodando;
  o tempo sempre sai de `segments` + `currentStart`, e o `visibilitychange`/`focus` força o recálculo ao voltar;
  "ainda estou estudando" fecha e reabre o trecho no mesmo instante — o total não muda e o relógio das 4 h recomeça;
  `sessions` não indexa o horário de início (ele vive dentro de `segments`), a ordenação é em memória;
  sessão manual que termina antes do horário de início é entendida como virada de madrugada.
- 2026-12-03 — **Etapa 3 concluída** (Hoje + Estatísticas). Regras puras em `domain/stats.ts`, com 34 testes novos:
  todo total sai de uma janela `[início, fim)`, então a sessão que passa da meia-noite é dividida entre os dias
  sem deixar de ser um registro só. Aba **Hoje**: tempo do dia, nº de sessões, tempo por matéria no dia,
  últimos 7 dias, total e atalho para as matérias em andamento. Aba **Estatísticas**: cartões de hoje / 7 dias /
  total / nº de sessões, gráfico de barras dos últimos 7 dias em SVG próprio e tempo por matéria (7 dias ou tudo).
  Decisões técnicas: o histórico do cronômetro passou a dividir a sessão na meia-noite também — senão o total do dia
  na aba Cronômetro brigaria com o das Estatísticas; há teste comparando as duas contas com dezenas de sessões.
  A sessão em andamento **não** entra nos totais (ela ainda não é histórico): aparece numa linha à parte,
  "mais 12min em andamento". O gráfico tem escala mínima de 1 h, para um dia de 5 minutos não virar uma barra cheia,
  e cada barra é um `<button>` de verdade, porque no celular não existe passar o mouse. O dia escolhido no gráfico
  fica guardado como `null` = hoje, para a tela não ficar presa no dia anterior se o app passar a virada aberto.
  `shiftDay` anda pelo calendário em vez de somar 24 h, por causa de horário de verão.
  Pendência anotada: os textos da interface estão sem acentos (vêm da Etapa 0) — acertar no polimento.
- 2026-12-03 — **Etapa 4 concluída** (polimento → **v1.0**, `package.json` em `1.0.0`). Acentuação de toda a
  interface (os comentários do código seguem sem acento, de propósito); tema claro / escuro / do sistema;
  boas-vindas na primeira abertura; tela "Como instalar"; backup em arquivo JSON (exportar e importar);
  `navigator.storage.persist()` com o estado visível em Ajustes; animações e retorno visual de conclusão.
  Decisões técnicas: o tema é aplicado por um script pequeno no `index.html` **antes da primeira pintura**,
  senão quem usa o tema escuro veria um piscar claro a cada abertura; as preferências (tema, boas-vindas vistas)
  ficam no `localStorage`, não no IndexedDB, porque são do aparelho e precisam de leitura síncrona — e toda
  leitura/gravação está dentro de `try`, porque no modo privado do Safari o `localStorage` existe mas falha.
  Importar **junta** em vez de substituir: nada é apagado, e quando o mesmo registro está nos dois lados vale o
  `updatedAt` mais novo (_last-write-wins_) — é a mesma regra que a Etapa 5 vai usar, já pura e testada em
  `domain/backup.ts`, com o arquivo conferido campo por campo antes de chegar perto do banco. O `<Segmented>`
  virou componente de `ui/` e substituiu três seletores parecidos. A animação de entrada das telas usa só
  opacidade: um `transform` ali viraria a referência dos filhos `position: fixed`. 126 testes.
- 2026-12-03 — **Três funcionalidades pedidas fora da trilha das etapas** (em cima da v1.0, antes da Etapa 5):
  1. **Questões resolvidas por sessão/matéria.** Regra pura em `domain/stats/questions.ts` (o antigo
     `domain/stats.ts` virou `domain/stats/index.ts`, por isso os imports agora apontam para a pasta).
     Entidade `QuestionLog` na versão 3 do Dexie, com `sessionId` indexado. Bloco "Questões resolvidas"
     (chave de exigir acertos, total, acertos e emblema de aproveitamento) ao finalizar o cronômetro e
     na sessão manual; tocar numa sessão do histórico corrige o registro.
  2. **FSRS + agendamento de revisão.** Matemática do FSRS-5 em `domain/fsrs/fsrs.ts` (estabilidade,
     dificuldade, curva de esquecimento e o intervalo que leva a lembrança até a retenção alvo), sem
     biblioteca nenhuma e com 32 testes. Entidade `ScheduledReview` na versão 4 do Dexie. A folha
     "Agendar Revisão Espaçada (FSRS)" aparece ao concluir uma aula ou uma sessão com matéria.
  3. **Plano do dia na aba Hoje.** Calendário em fita (Seg a Dom, hoje na cor de destaque, qualquer dia
     selecionável) e o cartão "Seu plano de hoje", com linha do tempo em CSS puro. A montagem do plano é
     uma função pura, `buildDayPlan` em `domain/reviews.ts`.
- 2026-12-03 — **Decisões técnicas dessas três funcionalidades.** `ScheduledReview` guarda a estabilidade e a
  dificuldade do momento, então o intervalo seguinte sai sem refazer a conta desde a primeira revisão; o app
  agenda 3 revisões de uma vez (as mesmas que a prévia mostra), e a nota considerada é sempre "bom" — pedir a
  nota ao usuário ficaria para uma etapa de extras. Revisão pendente de um dia que passou aparece em **hoje**,
  marcada como atrasada, para não desaparecer; aula pendente só entra no plano de hoje, porque ela não tem dia
  marcado. A chave "exigir registro de acertos" é preferência do aparelho (`localStorage`, como o tema), mas
  também fica gravada em cada registro, como pedido. O `--color-primary` citado no pedido não existe no projeto:
  o token equivalente é `--accent`, e foi ele que o calendário usa. Questões e revisões entram no backup JSON
  sem subir o número do formato (arquivo antigo sem essas listas é lido como "nenhuma"). 205 testes.
- 2026-12-03 — **Etapa 5 (sincronização) escrita, esperando o projeto no Supabase.** O Caio deu o "ok"
  para começar. O que já está pronto: `supabase/schema.sql` (cinco tabelas, RLS por
  `user_id = auth.uid()`, carimbo `server_updated_at` por _trigger_ e a função `delete_account`),
  `supabase/README.md` com o passo a passo do painel, `domain/sync.ts` (tradução registro ↔ linha e os
  marcadores, 24 testes), `domain/records.ts` (os leitores desconfiados que o backup e a sincronização
  agora dividem), `db/sync.ts` + versão 5 do Dexie (tabela `syncState`, só local), `features/sync/`
  (cliente HTTP, sessão, motor de push/pull, login por código, cartão em Ajustes) e a página de
  privacidade. 236 testes.
  Decisões técnicas: **nenhuma biblioteca nova** — o Supabase é chamado por `fetch` puro (uns 150
  linhas), porque o app é instalado no celular e o pacote de cliente pesaria mais que o código que
  ele substitui; se algum dia a renovação de token der dor de cabeça, trocar por `@supabase/supabase-js`
  é mexer num arquivo só (`features/sync/client.ts`). As datas vão para o Postgres como `bigint` de
  milissegundos, iguais às do aparelho, para não existir tradução de fuso no caminho. Não há chave
  estrangeira entre as tabelas de dados: numa sincronização os registros chegam fora de ordem, e uma
  aula que chegasse antes da matéria derrubaria o envio inteiro. O marcador de recebimento é o carimbo
  **do servidor** (`server_updated_at`), pedido com 2 s de folga para trás, porque duas gravações podem
  terminar fora de ordem — receber repetido não custa nada, já que juntar é idempotente. Os marcadores
  só são gravados no fim de uma sincronização inteira: falhar no meio faz a próxima recomeçar do mesmo
  ponto. O gatilho automático mora no `AppLayout` (e não no cartão de Ajustes, senão só sincronizaria
  com aquela tela aberta): ao abrir, ao voltar ao app, quando a internet volta e 5 s depois de uma
  mudança local. Entrar com uma conta diferente da que já usou o aparelho pede confirmação antes de
  limpar os dados locais, em vez de misturar os estudos de duas pessoas.
- 2026-12-04 — **Login da sincronização mudou de código OTP para e-mail e senha**, por limitação do
  plano gratuito do Supabase: sem SMTP próprio ele não deixa editar o modelo de e-mail
  (_"Set up custom SMTP to edit templates"_), então o passo de trocar `{{ .ConfirmationURL }}` por
  `{{ .Token }}` não existe. Agora são `/auth/v1/signup` e `/auth/v1/token?grant_type=password`,
  continuando por `fetch` puro — **sem o `@supabase/supabase-js`**, que faria o mesmo par de
  chamadas. A sessão continua no `localStorage`, que é o que a mantém no app instalado no iPhone.
  Regras de e-mail e senha em `features/sync/credentials.ts` (mínimo de 8 caracteres, acima do 6
  do servidor), com 14 testes; as mensagens de erro do Supabase passam por uma tabela de tradução
  no `client.ts`, para "Invalid login credentials" chegar na tela como "E-mail ou senha
  incorretos.". A folha de login tem os dois caminhos (entrar / criar conta), repetição da senha
  na criação e botão de mostrar a senha. **O que isso custa:** sem e-mail configurado não existe
  "esqueci minha senha" dentro do app — a recuperação é pelo painel do Supabase, e está escrito
  em `supabase/README.md`. O Caio desliga _Confirm email_ em Authentication → Sign In / Providers
  → Email; ligado, o `signup` não devolve sessão e o app avisa exatamente isso.

- 2026-12-04 — **Navegação no calendário e entrada de horário numérica** (pedido fora da trilha
  das etapas). A fita da aba Hoje ganhou setas que andam **uma semana** por toque, para trás e para
  frente sem limite, o mês escrito em cima e o atalho "Voltar para hoje", que só aparece fora de
  hoje; a fita mostra sempre a semana do dia escolhido. O plano do dia passou a aceitar tarefa
  escrita à mão em qualquer data, pela folha "Adicionar ao plano". Os três `<input type="time">`
  ("Começou", "Terminou", "Parei às") viraram o campo `ui/TimeField`: dois campos numéricos
  `[ HH ] : [ MM ]` com botão de menos e de mais, alvos de 44 px e `inputMode="numeric"`. Regras
  puras em `domain/timeinput.ts` (23 testes). 281 testes.
- 2026-12-04 — **Na folha "Adicionar ao plano", só o tempo previsto é obrigatório.** Escrever o que
  estudar virou opcional: sem texto, o título é o nome da matéria escolhida e, sem matéria,
  "Estudo livre" (`planItemTitle`, em `domain/reviews.ts`, com testes). Para isso o `subjectId` de
  `ScheduledReview` passou a aceitar `null` — como o de `StudySession` já aceitava —, o que mudou o
  leitor desconfiado, a linha do servidor (`subject_id` sem `not null`) e o filtro de matéria ativa
  em `buildDayPlan`, que não se aplica a um plano sem matéria. A aba Hoje abre a folha **sem**
  matéria escolhida: como o título sai dela, uma escolha errada por esquecimento batizaria a tarefa
  errado. No campo de horário, vazio mostra `--` em vez de `00`, que parecia meia-noite escolhida
  de propósito.
- 2026-12-04 — **Decisões técnicas dessas duas funcionalidades.** A tarefa escrita à mão é o
  **mesmo** registro `ScheduledReview`, com `source: 'manual'` — não uma tabela nova: assim ela
  entra no plano do dia, no backup e na sincronização sem nenhum caminho novo. O `source` existe
  porque sem ele um plano seu apareceria na tela rotulado como "Revisão FSRS". O campo `startTime`
  é `"HH:mm"` e o dia continua sendo o `scheduledFor` que já existia (meia-noite em ms), em vez de
  um `scheduledDate` em texto. Versão 6 do Dexie: nenhum dos dois campos é indexado, mas os
  registros já gravados precisam ganhá-los, senão o leitor desconfiado de `domain/records.ts` os
  recusaria um por um; registro antigo é sempre `fsrs` e sem hora. No Postgres são duas colunas
  novas em `scheduled_reviews`, com `alter table ... add column if not exists` no próprio
  `schema.sql` para quem já tiver rodado o arquivo. O plano agora é lido **por data** (a semana da
  fita, pelo índice `scheduledFor`, mais as pendentes atrasadas) e não a tabela inteira: com o
  calendário andando para frente sem limite, puxar tudo cresceria para sempre. O `TimeField` é
  não-controlado de propósito (`defaultValue`, não `value`) e avisa quem o usa com o estado
  completo — horário pronto, vazio ou erro —, porque "meio digitado" e "sem horário" precisam ser
  coisas diferentes. O botão "Iniciar" da tarefa só aparece em hoje: começar agora um cronômetro
  marcado para a terça que vem estragaria a conta do dia. Os campos "Começou" e "Terminou" ficaram
  um embaixo do outro no celular — dois horários lado a lado somam oito botões de 44 px e não cabem
  na largura da tela.

- 2026-12-08 — **Etapa 4.5 concluída: cartões de memorização (_flashcards_) no estilo do Anki.**
  Quinta aba **Revisar** entre Matérias e Cronômetro; Dexie na versão 7 (`cards`, `reviewLogs`);
  agendamento pelo `ts-fsrs` 5.4.2 (única dependência nova, aprovada); fila do dia com limite de
  cartões novos; sessão com 2 ou 4 botões; import/export TSV do Anki; cartões dentro da tela da
  matéria; atalho na aba Hoje; preferências e TSV em Ajustes. Cartões e histórico entram no backup
  JSON e **na sincronização** (duas tabelas novas no `supabase/schema.sql`). 421 testes (eram 289).
- 2026-12-08 — **Decisões técnicas da Etapa 4.5.**
  **Versão do `ts-fsrs`:** 5.4.2, não a 6.x — a 6 exige Node 24 (o build da nuvem roda no 22), puxa
  uma dependência transitiva e torna o agendador assíncrono; a 5.4.2 não tem dependência nenhuma e o
  formato de cartão dela é exatamente o que o app guarda. Custo no pacote: ~15 KB comprimidos
  (479 KB → 534 KB sem compressão), e o aviso de "chunk acima de 500 KB" do Vite passou a aparecer.
  **Dois FSRS no projeto:** o escrito à mão (`domain/fsrs/`) continua agendando as revisões de aula
  e de sessão (`ScheduledReview`); migrá-las para o `ts-fsrs` mudaria as datas já agendadas. Fica
  anotado como dívida.
  **`enable_short_term: false`:** ligado, o cartão novo volta "em 1 minuto" e o vencimento passa a
  ser um horário dentro do dia — o app todo é por dia de calendário. Com ele desligado o intervalo
  mínimo é 1 dia, e rever no mesmo dia é papel da fila da sessão.
  **`enable_fuzz: true`, com semente própria:** o Caio pediu para conferir se o embaralhamento é
  determinístico. É: a semente do `ts-fsrs` alimenta um PRNG (Alea), nunca `Math.random()`. Então
  ficou **ligado**, e com a semente trocada para o **id do cartão** (`StrategyMode.SEED`) — assim o
  mesmo cartão no mesmo estado cai sempre na mesma data, e 90 cartões importados juntos não vencem
  todos no mesmo dia.
  **Nomes em `snake_case`:** os dez campos do FSRS mantêm os nomes da biblioteca, e o estado
  atravessa o `ts-fsrs` sem renomear nada no caminho. O que é do StudyFlow (`subjectId`,
  `createdAt`...) segue em `camelCase`. As datas, sim, viram epoch em milissegundos, como no resto
  do app — a conversão `Date` ↔ número mora num arquivo só (`domain/cards/scheduler.ts`).
  **`ReviewLog` só cresce, mas é `SyncableRecord`:** `updatedAt` nasce igual a `createdAt` e
  `deletedAt` é sempre null. Os campos existem para o histórico viajar pelo backup e pela
  sincronização sem nenhum caminho novo — e, como nada nunca muda, o _last-write-wins_ nunca é
  acionado: juntar por `id` é exatamente não duplicar.
  **"Cartões novos de hoje" sai do histórico**, não de um contador guardado: contador precisaria ser
  zerado na virada do dia e em cada aparelho; o histórico responde igual nos dois celulares depois de
  sincronizar.
  **A fila da sessão é montada uma vez**, ao abrir a tela, e não por `useLiveQuery`: observando o
  banco, responder um cartão mudaria a fila debaixo dos pés de quem está estudando. Quem manda dali
  em diante é a máquina de estados pura de `domain/cards/session.ts` — inclusive o "Errei", que
  devolve o cartão para o fim da fila de agora (a data que o FSRS marcou vale depois da sessão).
  **A sessão fica fora do layout das abas:** um cartão por vez, sem barra embaixo nem mini-cronômetro
  dividindo a atenção; o botão de fechar é o caminho de volta.
  **Errar um cartão novo não conta `lapses`:** no FSRS, "esquecimento" é errar o que já se sabia.
  Está testado, para ninguém "corrigir" isso depois.
  **Deduplicação do TSV** é por frente normalizada (maiúsculas e espaços ignorados, acento **não**)
  dentro da mesma matéria, e atualiza só o verso: o estado do FSRS fica intacto, que é o que permite
  reimportar o glossário corrigido sem perder meses de revisão. Linha repetida no próprio arquivo
  vale a última, como no Anki.
  **`SubjectChips` saiu de `features/timer/` para `ui/`** (três telas usam) e nasceu o `ui/TextArea`
  — frente e verso têm quebra de linha, e `<input>` não aceita nenhuma.
- 2026-12-08 — **Falta testar em aparelho real** (iPhone e Android): importar o TSV do glossário,
  revisar com 2 e com 4 botões e conferir as migrações do Dexie (6 → 8) em cima dos dados já
  instalados. Da parte nova: criar um cartão de múltipla escolha, importar um arquivo com
  alternativas, arrastar para a esquerda para pular e conferir que o arrasto **não** vira o cartão
  seguinte (é o ponto que só o dedo num aparelho de verdade responde).

- 2026-12-08 — **O aviso de nova versão passou a procurar sozinho.** O navegador só verifica o
  service worker quando a página é aberta do zero, e no iPhone o app instalado volta do segundo
  plano com a mesma página de horas atrás — então o aviso "Nova versão disponível" quase nunca
  aparecia, mesmo com o deploy no ar. Agora o `UpdatePrompt` chama `registration.update()` (pelo
  `onRegisteredSW` do `useRegisterSW`) ao voltar a ficar visível e de hora em hora.
  Decisões técnicas: trava de **1 minuto** entre duas verificações, senão trocar de app e voltar
  bateria na rede a cada ida e volta; o `sw.js` é buscado com `cache: 'no-store'` antes do
  `update()`, como recomenda a documentação do `vite-plugin-pwa`, para não tentar atualizar contra
  um servidor fora do ar; nada disso é chamado offline nem com uma instalação já em andamento.
  A decisão de verificar ou não é função pura em `app/updates.ts`, com testes (6). Em
  desenvolvimento o `useRegisterSW` é um esqueleto que ignora as opções, então nada disso roda.

- 2026-12-08 — **Cartões: entender os botões, pular e múltipla escolha** (pedido do Caio, em cima
  da Etapa 4.5).
  1. **Os quatro botões explicados.** Cada um ganhou uma legenda curta ("Difícil · Lembrei com
     esforço") e um "?" na sessão abre a explicação inteira. Ela aparece sozinha **uma vez**, na
     primeira sessão com quatro botões. A confusão que isso desfaz é uma só: "Difícil" é acerto,
     e quem não lembrou tem que responder "De novo".
  2. **Sair de um cartão sem errá-lo.** "Pular" manda para o fim da fila de agora, sem nota e sem
     gravar nada; arrastar para a esquerda faz o mesmo. O menu "⋯" tem "Adiar para amanhã" (empurra
     só o vencimento), "Suspender" (sai das revisões até ser reativado na lista) e "Editar". No
     computador: espaço vira, 1 a 4 respondem, S pula, E edita.
  3. **Cartão de múltipla escolha.** 2 a 6 alternativas, uma correta, explicação opcional e a
     chave de embaralhar. Errar registra "De novo" sozinho; acertar oferece as notas de acerto.
     Dexie na versão 8, seis colunas novas em `public.cards`, 506 testes (eram 490).
     No caminho apareceu um erro antigo: adiar um cartão **novo** não fazia nada, porque a fila
     escolhia o cartão novo só pelo estado, sem olhar o vencimento. Agora olha os dois.
- 2026-12-08 — **Decisões técnicas desses três pedidos.**
  **O `back` do cartão de múltipla escolha** guarda a alternativa correta. Sem isso, cada tela que
  mostra um cartão precisaria perguntar "e se for escolha?" — a lista, a prévia, a busca, o TSV e a
  deduplicação da importação. Com isso, nenhuma precisa.
  **Formato do TSV para múltipla escolha:** as alternativas vão na coluna do verso, separadas por
  `|`, com `*` na correta, e a quarta coluna é a explicação. Era preciso um formato que coubesse na
  tabela de três colunas que já existia e que desse para pedir a um gerador de texto numa frase.
  Uma linha só é lida como escolha quando tem `|` **e** a marca: sem ela, `|` continua sendo um
  caractere comum do verso, como sempre foi. Alternativa que começa com asterisco de verdade é
  escrita `\*`.
  **Duas exportações.** A normal guarda a múltipla escolha como ela é e volta inteira numa
  reimportação; a "para o Anki" achata pergunta e alternativas na frente e resposta mais explicação
  no verso, porque o Anki não tem esse tipo de nota. Achatado não volta a ser escolha — por isso
  são dois botões, e não um só com uma pegadinha.
  **Embaralhar é determinístico**, com semente feita do id do cartão mais o número de revisões:
  muda de uma revisão para a outra (senão a pessoa decora "é a terceira") e não muda enquanto a
  mesma revisão está na tela. `Math.random` faria as alternativas pularem de lugar a cada
  redesenho, que é como se erra o toque.
  **"Todas as anteriores" prende a ordem.** Na tela existe a chave; no arquivo não há onde marcar,
  então a alternativa que fala das outras denuncia a si mesma.
  **Gesto só pula, nunca avalia.** Nota errada no FSRS custa semanas de agendamento, e arrastar é
  justamente o gesto que se faz sem olhar.
  **Adiar não mexe no FSRS** (só empurra o vencimento para amanhã) e **não grava histórico**:
  inventar uma resposta ali estragaria a conta de cartões novos do dia.
  **Suspender não é excluir.** O cartão continua na lista e nos totais da matéria, com o histórico
  inteiro; ele só não é sorteado. `suspendedAt` fica fora dos índices, como `deletedAt`.
  **A ajuda que aparece sozinha** é decidida na montagem da tela, não num efeito: assim ela já
  nasce aberta em vez de piscar um instante depois. O "já vi" fica no `localStorage` — é sobre o
  que esta pessoa, neste aparelho, já leu.
  **Os atalhos de teclado viraram um hook** (`useCardShortcuts`): o ouvinte é montado uma vez e lê
  as ações de uma referência atualizada a cada desenho, senão a tecla apertada bem na troca de
  cartão se perderia.
  **A prévia dos intervalos usa o relógio de minuto em minuto** (`useNow`), e não `Date.now()` na
  hora de desenhar: um "3 dias" não pode virar "4 dias" enquanto a pessoa olha para o botão.

- 2026-12-09 — **Baralhos (_decks_), pedido fora da trilha das etapas.** O cartão deixou de
  pertencer a uma matéria e passou a pertencer a um **baralho**, como no Anki. Entidade `Deck`
  (nome, cor, emoji, matéria opcional, limite de cartões novos por dia, ordem, idioma da voz),
  Dexie na versão 9, aba Revisar virou lista de baralhos com "X para hoje" em cada um e
  "Revisar tudo" em cima, tela do baralho com contadores e limite editável, criar/renomear/
  reordenar/excluir com desfazer, baralho no formulário do cartão (lembrando o último usado),
  terceira coluna do TSV virou o baralho, baralhos no backup JSON, na sincronização e no
  `supabase/schema.sql`. Os dois opcionais entraram: cartão **invertido** (verso → frente, com
  FSRS próprio) e botão **🔊** que lê o cartão com a voz do aparelho. 584 testes (eram 506).
- 2026-12-09 — **Decisões técnicas dos baralhos.**
  **O cartão perdeu o `subjectId`.** A matéria de um cartão é a matéria do baralho dele. Com os
  dois guardando, um cartão movido de baralho diria duas coisas diferentes sobre a mesma pergunta,
  e cada tela teria que escolher em qual acreditar. A coluna `subject_id` continua existindo em
  `public.cards`, sem uso: um `drop column` num arquivo que é rodado de novo a cada mudança não
  vale o risco.
  **A migração (versão 9) cria um baralho por matéria que já tem cartões**, mais um "Geral" para
  os que não tinham matéria, e manda cada cartão para o seu. Nenhum histórico e nenhum estado do
  FSRS é tocado. Cada baralho nasce com o limite de novos por dia que a pessoa **já estava
  usando** (o do `localStorage`), não com os 20 do padrão: o primeiro dia depois da atualização
  tem que parecer o dia anterior. Em Ajustes aquele número virou "o padrão de um baralho novo".
  **O limite de novos por dia é por baralho, e isso faz "revisar um" e "revisar tudo" serem a
  mesma função:** quem chama diz quais baralhos estão em jogo, e os limites se somam porque cada
  baralho gasta a vaga dele. Cartão de baralho fora da lista não entra na fila **nem nas contas** —
  é esse detalhe que impede um cartão de CS50 de aparecer na revisão de Inglês.
  **"Novos de hoje" continua saindo do histórico**, só que agrupado por baralho. O `ReviewLog` não
  guarda baralho de propósito: se guardasse, mover um cartão de baralho mudaria o passado.
  **A deduplicação da importação passou de matéria para baralho.** Dois baralhos são grupos
  independentes: importar um arquivo no de Inglês não pode sobrescrever um cartão de CS50 que por
  acaso faz a mesma pergunta.
  **Arquivo e linha do servidor sem baralho** (gravados antes dos baralhos existirem) recebem uma
  marca no lugar do id; quem grava troca a marca pelo baralho "Geral" e só cria esse baralho se
  algum cartão estiver marcado. Recusar o cartão perderia o estudo de quem abriu um arquivo
  antigo, e inventar um id deixaria cartões apontando para um baralho que não existe no banco.
  Como efeito colateral bom, um arquivo TSV exportado **antes** dos baralhos traz a matéria na
  terceira coluna — reimportá-lo cria os baralhos com o nome das matérias, que é onde eles devem
  ficar mesmo.
  **Excluir um baralho pergunta primeiro o que fazer com os cartões** (mover para outro ou excluir
  junto) e **não vem com resposta escolhida**: uma das duas salva meses de revisão e a outra manda
  tudo para a lixeira, então adivinhar seria exatamente o erro caro. Baralho vazio só confirma.
  **O cartão invertido são dois registros ligados por `pairId`**, cada um com a sua memória no
  FSRS — é o ponto: lembrar "cat → gato" não é a mesma habilidade que lembrar "gato → cat". Eles
  nascem juntos, numa transação só, e dali em diante são independentes; a lista marca "↔ invertido".
  Só vale para frente e verso: inverter uma múltipla escolha não quer dizer nada.
  **A voz é a do próprio navegador** (`speechSynthesis`), sem serviço externo e sem nada saindo do
  aparelho. O idioma é escolhido no baralho, e sem idioma o botão não aparece. A escolha da voz é
  função pura e **prefere uma instalada no aparelho**: voz remota precisa de internet, e este app é
  para o ônibus. No iPhone a lista de vozes chega atrasada, então a sessão a pede ao abrir
  (`primeVoices`) e a leitura só acontece a partir de um toque, que é o que o Safari exige.
  **Exportar ficou em dois lugares:** o baralho exporta só os cartões dele, Ajustes exporta tudo.
  **O arquivo diz o baralho na terceira coluna**, e também aceita os cabeçalhos do Anki
  `#deck column:3` (que é o que a nossa exportação escreve) e `#deck:Nome`.
- 2026-12-09 — **Falta rodar o SQL no Supabase de novo**: o `schema.sql` ganhou a tabela `decks` e
  duas colunas em `cards` (`deck_id`, `pair_id`). Colar o arquivo inteiro no SQL Editor e rodar; é
  seguro rodar de novo. E **falta testar em aparelho real**: a migração 8 → 9 em cima dos dados
  instalados (os cartões antigos têm que aparecer nos baralhos certos), importar um TSV com três
  baralhos, revisar só um deles e o botão 🔊 no iPhone.

- 2026-12-16 — **Cronômetro: temporizador, tela cheia e o visor sem cursor de texto** (pedido fora da
  trilha das etapas). O visor virou componente (`TimerDisplay`), usado pela aba e pela tela cheia;
  novo modo **Temporizador** com durações de um toque e ajuste de h/min/s (`DurationPicker`), anel
  de progresso em SVG próprio (`TimerDial`), **tela cheia** com Esc e Fullscreen API opcional, e
  bipe de fim gerado pela Web Audio API, desligável em Ajustes. Dexie na versão 10 (`mode` e
  `targetMs` no `activeTimer`, que continua **só local**). 650 testes (eram 584).
- 2026-12-16 — **Decisões técnicas dessas três mudanças.**
  **O regressivo não é um segundo cronômetro.** `mode` e `targetMs` entraram no mesmo registro, e o
  que falta é `targetMs` menos o tempo decorrido: a contagem continua saindo de `segments` +
  `currentStart`, então tela bloqueada e app fechado se comportam igual nos dois modos. Como o
  `activeTimer` nunca sincroniza, não houve coluna nova no Postgres nem no backup.
  **O teto do temporizador mora no `closeTimer`**, e não na tela: um celular esquecido duas horas no
  bolso com 25 min marcados grava 25 min. Estando na função que fecha os trechos, o limite vale
  também no aviso de sessão esquecida e em qualquer caminho futuro. O texto do botão ("Finalizar ·
  25min") sai desse mesmo corte, então a tela nunca promete mais do que vai ser gravado.
  **O temporizador não finaliza sozinho**: nada roda em segundo plano no iPhone. Ao voltar, ele diz
  "Tempo esgotado" e oferece três saídas — finalizar, **continuar estudando** (vira cronômetro,
  fechando o trecho no alvo e abrindo outro agora, para a espera não virar estudo) ou descartar.
  **Trocar de modo só com o cronômetro zerado.** No meio de uma sessão, qualquer resposta para "e o
  tempo que já passou?" seria uma pegadinha, então o seletor some enquanto há sessão.
  **O bipe é gerado na hora** (dois tons de oscilador), sem arquivo de som no pacote. O iPhone só
  deixa tocar áudio a partir de um toque: por isso o contexto de áudio nasce no toque em "Iniciar"
  (`primeAlarm`), e não 25 minutos depois. Ele não toca com o app atrás nem mais de 5 s depois do
  zero — voltar ao app meia hora depois e levar um apito só assustaria.
  **O cursor de texto no visor** era `cursor: text` com seleção: nenhum elemento do app tinha
  `user-select: none`. Agora os botões (no `global.css`) e o visor inteiro não se selecionam, e
  `input`/`textarea` voltam a aceitar seleção explicitamente, porque a regra é herdada. Os dígitos
  são `aria-hidden` dentro de um `role="timer"` com rótulo em português: lidos a cada 500 ms, eles
  fariam o leitor de tela falar sem parar.
  **A tela cheia é um overlay desta mesma tela, não uma rota.** Sair dela não pode mexer no
  cronômetro, e com uma rota o botão "voltar" do aparelho entraria na conversa. A Fullscreen API é
  pedida por cima disso, dentro de `try`, só para sumir com a barra do navegador onde ela existe —
  no iPhone ela não existe para elementos, e o overlay já faz o serviço sozinho.
  **O anel é SVG próprio** com `pathLength="100"` (o traço vira porcentagem direta, sem a conta de
  2·π·r). O `ui/ProgressRing` não serviu porque o tamanho dele é fixo em pixels e o visor da tela
  cheia cresce com a tela.
  **Os botões de menos e mais ficam em cima e embaixo** de cada número da duração: três campos com
  seis botões de 44 px lado a lado não cabem na largura de um celular.
- 2026-12-16 — **Falta testar em aparelho real:** o temporizador com a tela bloqueada (zerar com o
  celular no bolso e conferir que grava só a duração escolhida), o bipe no iPhone depois do toque em
  "Iniciar" e a tela cheia no app instalado (iPhone e Android).

- **Próximo passo:** o Caio cria o projeto no Supabase seguindo `supabase/README.md` (SQL,
  _Confirm email_ desligado, `.env` e as variáveis no Cloudflare) — o `schema.sql` já inclui as
  tabelas `decks`, `cards` e `review_logs`, e rodar o arquivo inteiro de novo é seguro. Com isso, testar o
  caminho completo (criar no Android → aparecer no iPhone, inclusive depois de ficar offline) e aí
  subir a versão para `2.0.0`.
