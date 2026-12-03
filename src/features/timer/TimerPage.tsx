import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { TimerIcon } from '../../ui/icons.tsx';

export function TimerPage() {
  return (
    <Page title="Cronometro" subtitle="Marque o tempo de estudo.">
      <EmptyState
        icon={<TimerIcon />}
        title="Cronometro a caminho"
        description="Aqui voce vai iniciar, pausar e finalizar sessoes de estudo."
      />
    </Page>
  );
}
