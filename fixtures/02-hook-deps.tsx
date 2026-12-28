import { useEffect, useState } from 'react';

export function HookDepsBug({ userId }: { userId: string }) {
  const [label, setLabel] = useState('');

  useEffect(() => {
    setLabel(`user:${userId}`);
  }, []);

  return <span>{label}</span>;
}
