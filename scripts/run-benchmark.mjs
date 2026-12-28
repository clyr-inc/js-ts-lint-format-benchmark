import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WORK = process.cwd();
const BIN = (name) => path.join(WORK, 'node_modules', '.bin', name);

function countFilesAndLines(dir) {
  let files = 0;
  let lines = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = countFilesAndLines(full);
      files += sub.files;
      lines += sub.lines;
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files += 1;
      lines += fs.readFileSync(full, 'utf8').split('\n').length;
    }
  }
  return { files, lines };
}

function runOnce(cmd, args, cwd = WORK) {
  const start = process.hrtime.bigint();
  execFileSync(cmd, args, { cwd, stdio: 'pipe' });
  const end = process.hrtime.bigint();
  return Number(end - start) / 1e6; // ms
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function measure(label, fn, runs = 5) {
  const warmupMs = fn(); // cold / warmup
  const samples = [];
  for (let i = 0; i < runs; i += 1) {
    samples.push(fn());
  }
  const med = median(samples);
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const res = {
    label,
    warmupMs: Number(warmupMs.toFixed(1)),
    medianMs: Number(med.toFixed(1)),
    minMs: Number(min.toFixed(1)),
    maxMs: Number(max.toFixed(1)),
    samples: samples.map((v) => Number(v.toFixed(1))),
  };
  console.log(
    `${label.padEnd(40)} | cold: ${String(res.warmupMs).padStart(7)} ms | median: ${String(res.medianMs).padStart(7)} ms (min ${res.minMs} / max ${res.maxMs})`,
  );
  return res;
}

const stats = countFilesAndLines(path.join(WORK, 'app', 'src'));
console.log(`Target codebase: ${stats.files} files, ${stats.lines} lines`);
console.log('');

const results = {
  environment: {
    node: process.version,
    arch: process.arch,
    platform: process.platform,
    cpus: fs.existsSync('/proc/cpuinfo')
      ? fs.readFileSync('/proc/cpuinfo', 'utf8').match(/^processor\s*:/gm)?.length ?? 0
      : 0,
    versions: {
      eslint: JSON.parse(fs.readFileSync('node_modules/eslint/package.json', 'utf8')).version,
      typescriptEslint: JSON.parse(fs.readFileSync('node_modules/typescript-eslint/package.json', 'utf8')).version,
      prettier: JSON.parse(fs.readFileSync('node_modules/prettier/package.json', 'utf8')).version,
      biome: JSON.parse(fs.readFileSync('node_modules/@biomejs/biome/package.json', 'utf8')).version,
      oxlint: JSON.parse(fs.readFileSync('node_modules/oxlint/package.json', 'utf8')).version,
      oxfmt: JSON.parse(fs.readFileSync('node_modules/oxfmt/package.json', 'utf8')).version,
      typescript: JSON.parse(fs.readFileSync('node_modules/typescript/package.json', 'utf8')).version,
    },
  },
  codebase: stats,
  benchmarks: [],
};

// Clear any stale caches
fs.rmSync(path.join(WORK, '.eslintcache'), { force: true });

// 1. Standard (No Type-Aware)
results.benchmarks.push(
  measure('ESLint (standard)', () =>
    runOnce(BIN('eslint'), ['-c', 'eslint.standard.config.mjs', 'app/src/**/*.{ts,tsx}']),
  ),
);

results.benchmarks.push(
  measure('Prettier (check)', () =>
    runOnce(BIN('prettier'), ['--check', 'app/src/**/*.{ts,tsx}']),
  ),
);

results.benchmarks.push(
  measure('ESLint (std) + Prettier (combined)', () => {
    const t1 = runOnce(BIN('eslint'), ['-c', 'eslint.standard.config.mjs', 'app/src/**/*.{ts,tsx}']);
    const t2 = runOnce(BIN('prettier'), ['--check', 'app/src/**/*.{ts,tsx}']);
    return t1 + t2;
  }),
);

results.benchmarks.push(
  measure('Biome (standard: lint+format)', () =>
    runOnce(BIN('biome'), ['check', '--config-path=../biome.standard.json', 'src'], path.join(WORK, 'app')),
  ),
);

results.benchmarks.push(
  measure('Oxlint (standard)', () =>
    runOnce(BIN('oxlint'), ['-c', '.oxlintrc.json', 'app/src']),
  ),
);

results.benchmarks.push(
  measure('Oxfmt (check)', () =>
    runOnce(BIN('oxfmt'), ['--check', 'app/src']),
  ),
);

results.benchmarks.push(
  measure('Oxlint (std) + Oxfmt (combined)', () => {
    const t1 = runOnce(BIN('oxlint'), ['-c', '.oxlintrc.json', 'app/src']);
    const t2 = runOnce(BIN('oxfmt'), ['--check', 'app/src']);
    return t1 + t2;
  }),
);

// 2. Type-Aware Mode
results.benchmarks.push(
  measure('ESLint (type-checked)', () =>
    runOnce(BIN('eslint'), ['-c', 'eslint.typechecked.config.mjs', 'app/src/**/*.{ts,tsx}']),
  ),
);

results.benchmarks.push(
  measure('ESLint (type-checked) + Prettier', () => {
    const t1 = runOnce(BIN('eslint'), ['-c', 'eslint.typechecked.config.mjs', 'app/src/**/*.{ts,tsx}']);
    const t2 = runOnce(BIN('prettier'), ['--check', 'app/src/**/*.{ts,tsx}']);
    return t1 + t2;
  }),
);

results.benchmarks.push(
  measure('Biome (types domain: lint+format)', () =>
    runOnce(BIN('biome'), ['check', '--config-path=../biome.types.json', 'src'], path.join(WORK, 'app')),
  ),
);

results.benchmarks.push(
  measure('Oxlint (type-aware)', () =>
    runOnce(BIN('oxlint'), ['-c', '.oxlintrc.typeaware.json', '--type-aware', '--tsconfig=app/tsconfig.json', 'app/src']),
  ),
);

results.benchmarks.push(
  measure('Oxlint (type-aware) + Oxfmt', () => {
    const t1 = runOnce(BIN('oxlint'), ['-c', '.oxlintrc.typeaware.json', '--type-aware', '--tsconfig=app/tsconfig.json', 'app/src']);
    const t2 = runOnce(BIN('oxfmt'), ['--check', 'app/src']);
    return t1 + t2;
  }),
);

// 3. Baseline tsc --noEmit & ESLint --cache
results.benchmarks.push(
  measure('tsc --noEmit (reference)', () =>
    runOnce(BIN('tsc'), ['-p', 'app/tsconfig.json']),
  ),
);

// ESLint with --cache (cold builds cache, subsequent runs reuse it)
fs.rmSync(path.join(WORK, '.eslintcache'), { force: true });
results.benchmarks.push(
  measure('ESLint (std, --cache warm)', () =>
    runOnce(BIN('eslint'), ['--cache', '-c', 'eslint.standard.config.mjs', 'app/src/**/*.{ts,tsx}']),
  ),
);
fs.rmSync(path.join(WORK, '.eslintcache'), { force: true });

fs.writeFileSync(path.join(WORK, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log('\nSaved results.json');
