import { Card } from '../../ui/Card.tsx';
import { Switch } from '../../ui/Switch.tsx';
import { useTimerSettings } from './settings.ts';

/** Preferencias do cronometro em Ajustes. */
export function TimerSettingsCard() {
  const { alarm, setAlarm } = useTimerSettings();

  return (
    <Card title="Cronômetro">
      <Switch
        label="Bipe no fim do temporizador"
        description="Dois tons curtos quando a contagem chega a zero, só com o app aberto."
        checked={alarm}
        onChange={setAlarm}
      />
    </Card>
  );
}
