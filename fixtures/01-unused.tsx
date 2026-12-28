import { useState } from 'react';

export function UnusedBug() {
  const [count] = useState(0);
  const unusedFlag = true;
  return <div>{count}</div>;
}
