import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { ChartIcon } from '../../ui/icons.tsx';

export function StatsPage() {
  return (
    <Page title="Estatisticas" subtitle="Seu tempo de estudo ao longo dos dias.">
      <EmptyState
        icon={<ChartIcon />}
        title="Sem dados por enquanto"
        description="Depois da primeira sessao de estudo, os graficos e totais aparecem aqui."
      />
    </Page>
  );
}
