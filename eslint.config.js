import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['**/.claude/**', '**/dist/', '**/node_modules/', 'site/src/engine/'] },
  js.configs.recommended,
  { rules: { 'no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }] } },
  { languageOptions: { globals: { ...globals.node } } },
  // These files also hold functions that run inside a page.
  {
    files: [
      'site/src/**',
      'site/build.js',
      'site/checks/**',
      'tools/demo.js',
      'tools/marks.js',
      'tools/share.js',
      'packages/terzitone/src/{check,probe}.js',
    ],
    languageOptions: { globals: globals.browser },
  },
];
