import { fileURLToPath, URL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type UserConfig } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';
import { checker } from 'vite-plugin-checker';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(async ({ mode }): Promise<UserConfig> => {
  const config: UserConfig = {
    base: './',
    define: { 'process.env': {} },
    plugins: [
      vue(),
      tailwindcss(),
      checker({
        typescript: true,
        vueTsc: true,
        eslint: {
          lintCommand:
            'eslint . --ext .js,.ts,.vue --cache --cache-location ./node_modules/.vite/vite-plugin-eslint',
        },
      }),
    ],
    server: {
      fs: {
        allow: ['..'],
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '~': fileURLToPath(new URL('./node_modules', import.meta.url)),
      },
      extensions: ['.js', '.json', '.jsx', '.mjs', '.ts', '.tsx', '.vue'],
    },
    build: {
      target: 'esnext',
      rolldownOptions: {
        output: {
          minify: { compress: { dropConsole: true } },
          codeSplitting: {
            groups: [
              {
                name: 'vue',
                test: /node_modules[\\/](vue|@vue|vue-router|pinia|pinia-plugin-persistedstate)[\\/]/,
              },
            ],
          },
          plugins: [
            mode === 'analyze'
              ? visualizer({
                  open: true,
                  filename: 'dist/stats.html',
                })
              : undefined,
          ].filter(Boolean),
        },
      },
    },
  };

  // Read and parse package.json
  const packageJsonPath = path.resolve('./package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));

  // Generate Meta.ts file with build info
  fs.writeFileSync(
    fileURLToPath(new URL('./src/Meta.ts', import.meta.url)),
    `import type MetaInterface from '@/interfaces/MetaInterface';
const meta: MetaInterface = {
  version: '${packageJson.version}',
  date: '${new Date().toISOString()}',
};
export default meta;
`
  );

  return config;
});
