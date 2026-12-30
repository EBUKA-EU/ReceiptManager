// =============================================================================
// ESLINT CONFIGURATION
// =============================================================================
// This project uses ESLint 9 with the flat config format.
// Next.js provides eslint-config-next which includes recommended rules.
// We also add eslint-plugin-jsx-a11y for accessibility linting.
//
// See /docs/code-quality.md for details on what each rule does and how
// to extend this configuration.
// =============================================================================

import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import jsxA11y from 'eslint-plugin-jsx-a11y';

const eslintConfig = defineConfig([
  ...nextVitals,
  // Accessibility rules — catches common a11y issues in JSX
  // eslint-config-next already registers jsx-a11y as a plugin,
  // so we only add the recommended rules here.
  {
    rules: {
      ...jsxA11y.configs.recommended.rules,
    },
  },
  // API routes must not send raw error messages, which can reveal details such
  // as table names. Log the error and send a plain message instead.
  {
    files: ['app/api/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "Property[key.name='message'] MemberExpression[property.name='message'][object.name=/^(e|err|.*[eE]rror)$/]",
          message: 'Log this error with console.error and send users a plain message instead.',
        },
      ],
    },
  },
  // Override default ignores
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'next-env.d.ts',
    'public/tesseract-core/**',
    'public/tesseract-worker.min.js',
  ]),
]);

export default eslintConfig;
