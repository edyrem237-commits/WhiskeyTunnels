// ESLint checks for mistakes. Formatting is Prettier's job. Undefined names are caught by
// TypeScript (npm run types), because the game's scripts share one global scope that ESLint can't see across files.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'js/vendor/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser } },
    rules: {
      'no-undef': 'off',
      'no-unused-vars': ['warn', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-redeclare': 'off',
    },
  },
  {
    files: ['eslint.config.js', 'tools/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  // The Roblox copy tools leave early with a top-level return, which Node allows in CommonJS.
  { files: ['tools/roblox-*.js'], languageOptions: { sourceType: 'commonjs' } },
  { files: ['tools/airships/*.mjs'], languageOptions: { globals: { ...globals.browser } } },
];
