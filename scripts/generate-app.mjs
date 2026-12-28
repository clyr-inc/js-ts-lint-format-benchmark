import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('app');
const SRC_DIR = path.join(OUT_DIR, 'src');

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(SRC_DIR, { recursive: true });

fs.writeFileSync(
  path.join(OUT_DIR, 'tsconfig.json'),
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        strict: true,
        skipLibCheck: true,
        noEmit: true,
      },
      include: ['src/**/*.ts', 'src/**/*.tsx'],
    },
    null,
    2,
  ) + '\n',
);

// Shared base types & helpers
fs.mkdirSync(path.join(SRC_DIR, 'shared'), { recursive: true });
fs.writeFileSync(
  path.join(SRC_DIR, 'shared', 'api.ts'),
  `export interface ApiResponse<T> {
  ok: boolean;
  data: T;
  requestId: string;
}

export async function fetchDomainItems<T>(endpoint: string, query: string): Promise<ApiResponse<T[]>> {
  await Promise.resolve();
  const params = new URLSearchParams({ q: query, endpoint });
  return {
    ok: params.toString().length > 0,
    data: [],
    requestId: \`req-\${endpoint}-\${query.length}\`,
  };
}

export function formatCurrencyYen(amount: number): string {
  return \`¥\${Math.round(amount).toLocaleString('ja-JP')}\`;
}
`,
);

const domains = ['Customer', 'Order', 'Invoice', 'Inventory', 'Approval', 'Shipment', 'Contract', 'Vendor', 'Ticket', 'Audit'];
const MODULE_COUNT = 200; // 200 * 3 files + 1 shared = 601 files

for (let i = 1; i <= MODULE_COUNT; i += 1) {
  const domain = domains[(i - 1) % domains.length];
  const pad = String(i).padStart(3, '0');
  const modDir = path.join(SRC_DIR, `module_${pad}`);
  fs.mkdirSync(modDir, { recursive: true });

  // 1. types.ts
  fs.writeFileSync(
    path.join(modDir, 'types.ts'),
    `export type ${domain}${pad}Status = 'draft' | 'pending' | 'approved' | 'archived';

export interface ${domain}${pad}Record {
  id: string;
  code: string;
  title: string;
  amount: number;
  status: ${domain}${pad}Status;
  updatedAt: string;
}

export interface ${domain}${pad}Filter {
  keyword: string;
  status?: ${domain}${pad}Status;
  minAmount?: number;
}
`,
  );

  // 2. service.ts
  fs.writeFileSync(
    path.join(modDir, 'service.ts'),
    `import { fetchDomainItems, formatCurrencyYen } from '../shared/api';
import type { ${domain}${pad}Filter, ${domain}${pad}Record } from './types';

export function filter${domain}${pad}Records(
  records: readonly ${domain}${pad}Record[],
  filter: ${domain}${pad}Filter,
): ${domain}${pad}Record[] {
  const kw = filter.keyword.trim().toLowerCase();
  return records.filter((item) => {
    if (filter.status && item.status !== filter.status) {
      return false;
    }
    if (filter.minAmount !== undefined && item.amount < filter.minAmount) {
      return false;
    }
    if (!kw) {
      return true;
    }
    return item.title.toLowerCase().includes(kw) || item.code.toLowerCase().includes(kw);
  });
}

export function summarize${domain}${pad}Amounts(records: readonly ${domain}${pad}Record[]): {
  count: number;
  totalLabel: string;
  average: number;
} {
  if (records.length === 0) {
    return { count: 0, totalLabel: formatCurrencyYen(0), average: 0 };
  }
  let sum = 0;
  for (const item of records) {
    sum += item.amount;
  }
  return {
    count: records.length,
    totalLabel: formatCurrencyYen(sum),
    average: Math.round(sum / records.length),
  };
}

export async function load${domain}${pad}Records(keyword: string): Promise<${domain}${pad}Record[]> {
  const res = await fetchDomainItems<${domain}${pad}Record>('${domain.toLowerCase()}-${pad}', keyword);
  if (!res.ok) {
    return [];
  }
  return res.data;
}
`,
  );

  // 3. Panel.tsx
  fs.writeFileSync(
    path.join(modDir, 'Panel.tsx'),
    `import { useEffect, useMemo, useState } from 'react';
import {
  filter${domain}${pad}Records,
  load${domain}${pad}Records,
  summarize${domain}${pad}Amounts,
} from './service';
import type { ${domain}${pad}Record, ${domain}${pad}Status } from './types';

interface ${domain}${pad}PanelProps {
  initialRecords: readonly ${domain}${pad}Record[];
  defaultStatus?: ${domain}${pad}Status;
}

export function ${domain}${pad}Panel({ initialRecords, defaultStatus }: ${domain}${pad}PanelProps) {
  const [remoteRecords, setRemoteRecords] = useState<readonly ${domain}${pad}Record[] | null>(null);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<${domain}${pad}Status | undefined>(defaultStatus);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!keyword) {
      return;
    }
    let cancelled = false;
    load${domain}${pad}Records(keyword)
      .then((rows) => {
        if (!cancelled) {
          setRemoteRecords(rows);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [keyword]);

  const records = keyword && remoteRecords !== null ? remoteRecords : initialRecords;

  const filtered = useMemo(
    () => filter${domain}${pad}Records(records, { keyword, status }),
    [records, keyword, status],
  );

  const summary = useMemo(() => summarize${domain}${pad}Amounts(filtered), [filtered]);

  return (
    <section data-module="${domain.toLowerCase()}-${pad}">
      <header>
        <h2>{'${domain} ${pad}'}</h2>
        <span>{summary.totalLabel}</span>
      </header>
      <div>
        <input
          type="search"
          value={keyword}
          onChange={(event) => {
            const next = event.target.value;
            setKeyword(next);
            if (next) {
              setLoading(true);
            } else {
              setRemoteRecords(null);
              setLoading(false);
            }
          }}
          placeholder="検索キーワード"
        />
        <select
          value={status ?? ''}
          onChange={(event) => {
            const val = event.target.value;
            setStatus(val ? (val as ${domain}${pad}Status) : undefined);
          }}
        >
          <option value="">すべて</option>
          <option value="draft">下書き</option>
          <option value="pending">承認待ち</option>
          <option value="approved">承認済み</option>
          <option value="archived">アーカイブ</option>
        </select>
      </div>
      {loading ? <p>読み込み中...</p> : <p>件数: {summary.count}</p>}
    </section>
  );
}
`,
  );
}

console.log(`Generated ${MODULE_COUNT * 3 + 1} TypeScript/React files in ${OUT_DIR}`);
