# StudyFlow

App gratuito e de código aberto para organizar os estudos: matérias e aulas com progresso,
cronômetro de estudo e estatísticas.

Funciona no iPhone e no Android instalado pela tela de início — sem lojas de apps. Tudo fica
guardado no próprio aparelho: o app abre e funciona offline.

## Estado

Em construção. Etapa 3 concluída: matérias e aulas com progresso, cronômetro de estudo com histórico,
e os painéis Hoje e Estatísticas.

| Etapa | O que entrega                        | Estado |
| ----- | ------------------------------------ | ------ |
| 0     | Fundação, layout e PWA instalável    | ✅     |
| 1     | Matérias e aulas, com progresso      | ✅     |
| 2     | Cronômetro de estudo                 | ✅     |
| 3     | Hoje e estatísticas                  | ✅     |
| 4     | Polimento → v1.0                     | ⏳     |
| 5     | Sincronização entre aparelhos → v2.0 | ⏳     |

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

## Como instalar no celular

**iPhone (Safari):** abrir o site → botão Compartilhar → **Adicionar à Tela de Início**.

**Android (Chrome):** abrir o site → menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").

## Stack

- [Vite](https://vite.dev) + React + TypeScript (modo `strict`)
- [React Router](https://reactrouter.com) para as rotas
- IndexedDB via [Dexie.js](https://dexie.org) _(a partir da Etapa 1)_
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app) (Workbox) para o modo offline
- CSS puro com variáveis (design tokens) + CSS Modules — sem Tailwind e sem biblioteca de componentes
- [Vitest](https://vitest.dev) para a lógica de domínio

## Estrutura

```
src/
  app/       App, rotas e layout (abas embaixo; barra lateral em telas largas)
  domain/    tipos e funções puras, com testes
  db/        IndexedDB (único lugar que fala com o banco)
  features/  subjects, timer, stats, settings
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
