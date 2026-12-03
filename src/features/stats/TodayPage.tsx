import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { SettingsIcon, SparkIcon } from '../../ui/icons.tsx';

export function TodayPage() {
  return (
    <Page
      title="Hoje"
      subtitle="Seu resumo do dia aparece aqui."
      action={<IconButton label="Ajustes" to="/ajustes" icon={<SettingsIcon />} />}
    >
      <EmptyState
        icon={<SparkIcon />}
        title="Tudo pronto para comecar"
        description="Quando voce criar materias e estudar com o cronometro, o resumo do dia aparece aqui."
      />
    </Page>
  );
}
