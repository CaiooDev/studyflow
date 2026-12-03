import styles from './Segmented.module.css';

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  /** Nome do grupo para leitores de tela (ex.: "Periodo"). */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Ocupa a largura toda, com as opcoes do mesmo tamanho. */
  block?: boolean;
}

/** Escolha de uma opcao entre poucas, no estilo das abas de um seletor. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  block = false,
}: SegmentedProps<T>) {
  return (
    <div className={`${styles.group} ${block ? styles.block : ''}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`${styles.option} ${option.value === value ? styles.optionActive : ''}`}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
