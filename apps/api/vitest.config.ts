import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // `dist/` holds the compiled copies of the tests (rebuilt by turbo before the web and mobile
    // typechecks): run only the sources, never a stale build from another branch.
    exclude: [...configDefaults.exclude, 'dist/**'],
  },
});
