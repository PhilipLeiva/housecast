import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'dist-demo', 'dist-extension', 'downloads', 'node_modules', 'coverage'] },
  js.configs.recommended,
  { files: ['extension/**/*.js'], languageOptions: { globals: { ...globals.browser, ...globals.webextensions } } },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
  // The app must work without any plugin; plugins reach the app through one file (server/plugin.ts).
  {
    files: ['server/**/*.ts', 'lib/**/*.ts', 'hooks/**/*.ts', 'components/**/*.tsx', '*.tsx', '*.ts'],
    ignores: ['server/index.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '(^|/)plugins/', message: 'The app does not know its plugins. Only server/index.ts loads them.' }] },
      ],
    },
  },
  {
    files: ['plugins/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '\\.\\./server/(?!plugin\\.ts$)', message: 'Use what server/plugin.ts gives a plugin.' }] },
      ],
    },
  },
);
