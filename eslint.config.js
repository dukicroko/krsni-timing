import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
  { ignores: ['dist/', '.wrangler/', 'playwright-report/', 'test-results/', 'coverage/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
];
