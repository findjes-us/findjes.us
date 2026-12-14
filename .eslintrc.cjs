module.exports = {
  root: true,
  ignorePatterns: ['dist', 'playwright-report', 'test-results'],
  env: { browser: true, es2021: true },
  extends: ['plugin:vue/vue3-recommended'],
  rules: {
    'vue/multi-word-component-names': 'off',
  },
}
