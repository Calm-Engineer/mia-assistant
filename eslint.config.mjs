// ESLint 9 flat config (Next.js 16 removed `next lint` and .eslintrc support).
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts', 'prisma/generated/**'] },
];

export default config;
