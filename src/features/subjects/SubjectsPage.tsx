import { Page } from '../../ui/Page.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { BooksIcon } from '../../ui/icons.tsx';

export function SubjectsPage() {
  return (
    <Page title="Materias" subtitle="Suas materias e aulas.">
      <EmptyState
        icon={<BooksIcon />}
        title="Nenhuma materia ainda"
        description="Crie sua primeira materia para organizar as aulas e acompanhar o progresso."
      />
    </Page>
  );
}
