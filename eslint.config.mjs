import tseslint from 'typescript-eslint'
import regras from './gates/regras-eslint.mjs'

const CODIGO = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'

export default tseslint.config(
  { ignores: ['api/dist/', 'web/dist/'] },
  {
    files: [`api/${CODIGO}`, `web/${CODIGO}`],
    extends: [tseslint.configs.recommended],
    plugins: regras,
    linterOptions: { noInlineConfig: true },
    rules: {
      // "_" só isenta parâmetro: o errorHandler do Express precisa dos quatro.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': true }],
      'g2/tags-do-knip': 'error',
    },
  },
  { files: [`api/src/${CODIGO}`], ignores: ['api/src/config/**'], rules: { 'g5/process-env': 'error' } },
  { files: [`web/src/${CODIGO}`], ignores: ['web/src/config/**'], rules: { 'g5/import-meta': 'error' } },
  { files: [`api/src/${CODIGO}`, `web/src/${CODIGO}`], ignores: ['api/src/config/**', 'web/src/config/**'], rules: { 'r2/endereco-fixo': 'error' } },
)
