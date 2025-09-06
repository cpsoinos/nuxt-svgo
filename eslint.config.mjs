import { createConfigForNuxt } from '@nuxt/eslint-config'

export default createConfigForNuxt({ features: { typescript: true } })
  .prepend({
    ignores: ['dist', 'node_modules', 'playground', '**/*.d.ts'],
  })
  .append({
    files: ['client/pages/**/*.vue'],
    rules: {
      'vue/multi-word-component-names': 'off',
    },
  })
  .append({
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      'no-use-before-define': 'off',
      '@typescript-eslint/no-use-before-define': 'error',
    },
  })
