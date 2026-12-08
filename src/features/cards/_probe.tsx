import { useState } from 'react';

export function ProbeD({ ready }: { ready: boolean }) {
  const [at, setAt] = useState(0);

  function touch() {
    setAt(Date.now());
  }

  const extra = <span onClick={touch}>extra</span>;

  if (!ready) return <div />;

  return (
    <div>
      {extra}
      <button onClick={touch}>{at}</button>
    </div>
  );
}
