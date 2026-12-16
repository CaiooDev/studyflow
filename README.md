# StudyFlow

App gratuito e de código aberto para organizar os estudos: matérias e aulas com progresso,
cronômetro de estudo e estatísticas.

Funciona no iPhone e no Android instalado pela tela de início — sem lojas de apps. Tudo fica
guardado no próprio aparelho: o app abre e funciona offline.

## Estado

**v1.0**, com quatro funcionalidades novas em cima dela: registro de questões resolvidas por
sessão, revisões espaçadas pelo algoritmo FSRS, o plano do dia na aba Hoje e os **cartões de
memorização** (_flashcards_) no estilo do Anki, organizados em baralhos, na aba Revisar.

A **sincronização (Etapa 5)** já está escrita: login por e-mail e senha, envio e
recebimento por marcador e _last-write-wins_ por registro. Falta ligar num projeto do Supabase —
o passo a passo está em [`supabase/README.md`](./supabase/README.md). Sem as variáveis do `.env`,
o app continua 100% local e a tela de sincronização nem aparece.

| Etapa | O que entrega                        | Estado |
| ----- | ------------------------------------ | ------ |
| 0     | Fundação, layout e PWA instalável    | ✅     |
| 1     | Matérias e aulas, com progresso      | ✅     |
| 2     | Cronômetro de estudo                 | ✅     |
| 3     | Hoje e estatísticas                  | ✅     |
| 4     | Polimento → v1.0                     | ✅     |
| 4.5   | Cartões de memorização (FSRS)        | ✅     |
| 5     | Sincronização entre aparelhos → v2.0 | 🚧     |

## Rodando o projeto

Requer Node.js 20 ou mais novo.

```bash
npm install
npm run dev      # ambiente de desenvolvimento
npm run build    # gera a versão de produção em dist/
npm run preview  # serve o dist/ (é aqui que o modo offline funciona de verdade)
npm run lint     # ESLint
npm run test     # Vitest
```

O service worker (o arquivo que guarda o app para abrir offline) só roda no `build` + `preview`,
não no `npm run dev`.

## O que o app faz

- **Matérias e aulas** com progresso calculado automaticamente. Adicione "Aula 01" até "Aula N" de
  uma vez, renomeie, reordene e desfaça exclusões.
- **Cronômetro** com pausar e retomar, matéria opcional, histórico por dia e registro de sessões
  feitas longe do app. O tempo sai de instantes gravados, não de contagem na tela: bloquear o
  celular não atrapalha.
- **Temporizador** (contagem regressiva) no mesmo lugar, com durações de um toque (5 min a 1 h, o
  Pomodoro de 25 incluído) ou ajuste de horas, minutos e segundos. Quando zera, um bipe curto (que
  dá para desligar em Ajustes) e três saídas: finalizar, **continuar estudando** como cronômetro ou
  descartar. O tempo gravado nunca passa da duração escolhida, mesmo que o celular fique esquecido
  no bolso.
- **Tela cheia** no cronômetro e no temporizador: só o mostrador e os controles essenciais, sem a
  barra de abas em volta. Esc sai, no computador.
- **Hoje e Estatísticas**: tempo do dia, dos últimos 7 dias e total, número de sessões, gráfico da
  semana e tempo por matéria. Sessão que passa da meia-noite conta metade em cada dia.
- **Questões resolvidas** por sessão: total, acertos e o aproveitamento calculado na hora, com uma
  chave para exigir o registro de acertos.
- **Revisões espaçadas (FSRS)**: ao concluir uma aula ou uma sessão, o app oferece agendar as
  próximas revisões, com retenção alvo de 80% a 95% e prévia das datas.
- **Baralhos** na aba Revisar, como os do Anki: cada baralho é um grupo de cartões que se revisa
  junto, com cor, emoji, limite próprio de cartões novos por dia e, se você quiser, ligado a uma
  matéria. Tocar num baralho revisa só ele; "Revisar tudo" junta todos e soma os limites.
- **Cartões de memorização** em dois tipos: **frente e verso** em texto simples (trecho entre
  crases vira código) e **múltipla escolha**, com 2 a 6 alternativas, uma correta e uma explicação
  opcional. Fila do dia com limite de cartões novos, toque para virar e dois ou quatro botões de
  resposta, com o intervalo que cada um vai marcar escrito no botão (e um "?" que explica o que
  cada botão significa). Dá para **pular** um cartão (pelo botão ou arrastando para a esquerda),
  **adiar para amanhã** ou **suspender** até reativar na lista. No computador: espaço vira o
  cartão, 1 a 4 respondem, S pula e E edita. O agendamento é o FSRS, da biblioteca
  [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs). Dá para importar e exportar no
  formato de "Notas em texto simples" do Anki (TSV), com a terceira coluna sendo o baralho e sem
  duplicar na reimportação.
- **Para estudar idioma:** um cartão pode nascer junto com o **inverso** (verso → frente), cada um
  com a sua própria memória no FSRS, e o baralho pode escolher um idioma — aí aparece um botão 🔊
  que lê o cartão com a voz do próprio aparelho, sem internet e sem serviço nenhum no meio.
- **Plano do dia** na aba Hoje: calendário em fita da semana e uma linha do tempo com as revisões
  do dia e as próximas aulas pendentes.
- **Tema** claro, escuro ou seguindo o sistema.
- **Backup** em arquivo JSON: exportar e importar, juntando com o que já existe sem apagar nada.
- **Sincronização** entre aparelhos (opcional): login por e-mail e senha, funciona offline e
  sobe o que ficou pendente quando a internet volta.

## Como instalar no celular

**iPhone (Safari):** abrir o site → botão Compartilhar → **Adicionar à Tela de Início**.

**Android (Chrome):** abrir o site → menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").

## Stack

- [Vite](https://vite.dev) + React + TypeScript (modo `strict`)
- [React Router](https://reactrouter.com) para as rotas
- IndexedDB via [Dexie.js](https://dexie.org) _(a partir da Etapa 1)_
- [Supabase](https://supabase.com) (Postgres + Auth + RLS) para a sincronização, chamado por
  `fetch` puro — sem pacote de cliente
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app) (Workbox) para o modo offline
- CSS puro com variáveis (design tokens) + CSS Modules — sem Tailwind e sem biblioteca de componentes
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) para o agendamento dos cartões
- [Vitest](https://vitest.dev) para a lógica de domínio

## Estrutura

```
src/
  app/       App, rotas e layout (abas embaixo; barra lateral em telas largas)
  domain/    tipos e funções puras, com testes
  db/        IndexedDB (único lugar que fala com o banco)
  features/  subjects, cards, timer, stats, reviews, settings, sync
  ui/        componentes reutilizáveis
  styles/    tokens.css e global.css
public/      ícones e manifest
```

## Hospedagem

Cloudflare Workers servindo os arquivos estáticos do `dist/`. A configuração está no
`wrangler.jsonc`: `not_found_handling: "single-page-application"` faz qualquer rota desconhecida
devolver o `index.html`, para o React Router assumir a navegação — é o que permite abrir
`/materias` direto no navegador.

## Privacidade

A v1 não envia nada para lugar nenhum: os dados ficam só no aparelho. A sincronização opcional
entre aparelhos chega na v2.

## Licença

[MIT](LICENSE).
