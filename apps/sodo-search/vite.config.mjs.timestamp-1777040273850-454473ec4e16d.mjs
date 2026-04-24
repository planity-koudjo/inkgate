// vite.config.mjs
import { resolve } from "path";
import fs from "fs/promises";
import { defineConfig } from "file:///Users/koudjoaholou/inkgate/node_modules/.pnpm/vitest@3.2.4_@types+node@25.6.0_@vitest+ui@3.2.4_jiti@2.6.1_jsdom@28.1.0_@noble+hashes@_4ddb077838f95f19b4440934526612bb/node_modules/vitest/dist/config.js";
import reactPlugin from "file:///Users/koudjoaholou/inkgate/node_modules/.pnpm/@vitejs+plugin-react@4.7.0_vite@5.4.21_@types+node@25.6.0_less@4.6.4_lightningcss@1.31.1_terser@5.46.1_/node_modules/@vitejs/plugin-react/dist/index.js";
import svgrPlugin from "file:///Users/koudjoaholou/inkgate/node_modules/.pnpm/vite-plugin-svgr@3.3.0_rollup@4.60.0_typescript@5.9.3_vite@5.4.21_@types+node@25.6.0_le_5efb61fce17a088358079d3043b87299/node_modules/vite-plugin-svgr/dist/index.js";

// package.json
var package_default = {
  name: "@tryghost/sodo-search",
  version: "1.8.15",
  license: "MIT",
  repository: "https://github.com/TryGhost/Ghost",
  author: "Ghost Foundation",
  files: [
    "umd/",
    "LICENSE",
    "README.md"
  ],
  publishConfig: {
    access: "public",
    registry: "https://registry.npmjs.org/"
  },
  dependencies: {
    "@tryghost/debug": "2.1.0",
    "@tryghost/i18n": "workspace:*",
    flexsearch: "0.8.153",
    react: "17.0.2",
    "react-dom": "17.0.2"
  },
  scripts: {
    dev: 'concurrently "vite preview -l silent" "pnpm build:watch" "pnpm tailwind"',
    build: "vite build && pnpm tailwind:base",
    "build:watch": "vite build --watch",
    tailwind: "pnpm tailwind:base --watch ",
    "tailwind:base": "tailwindcss -i ./src/index.css -o ./umd/main.css --minify",
    test: "vitest run",
    "test:ci": "pnpm test --coverage",
    "test:unit": "pnpm test:ci",
    lint: "eslint src --ext .js --cache",
    preship: "pnpm lint",
    ship: "node ../../.github/scripts/release-apps.js",
    prepublishOnly: "pnpm build"
  },
  eslintConfig: {
    env: {
      browser: true,
      jest: true
    },
    parserOptions: {
      sourceType: "module",
      ecmaVersion: 2022
    },
    extends: [
      "plugin:ghost/browser",
      "plugin:react/recommended"
    ],
    plugins: [
      "ghost"
    ],
    rules: {
      "react/prop-types": "off",
      "ghost/filenames/match-regex": [
        "error",
        "^[a-z0-9.-]+$",
        false
      ],
      "ghost/sort-imports-es6-autofix/sort-imports-es6": [
        "error",
        {
          memberSyntaxSortOrder: [
            "none",
            "all",
            "single",
            "multiple"
          ]
        }
      ]
    },
    settings: {
      react: {
        version: "detect"
      }
    }
  },
  browserslist: {
    production: [
      ">0.2%",
      "not dead",
      "not op_mini all"
    ],
    development: [
      "last 1 chrome version",
      "last 1 firefox version",
      "last 1 safari version"
    ]
  },
  jest: {
    coverageReporters: [
      "cobertura",
      "text-summary",
      "html"
    ]
  },
  devDependencies: {
    "@testing-library/jest-dom": "5.17.0",
    "@testing-library/react": "12.1.5",
    "@vitejs/plugin-react": "4.7.0",
    "@vitest/coverage-v8": "~3.2.4",
    "cross-fetch": "4.1.0",
    jsdom: "28.1.0",
    nock: "13.5.6",
    tailwindcss: "3.4.18",
    vite: "5.4.21",
    "vite-plugin-svgr": "3.3.0",
    vitest: "3.2.4"
  },
  nx: {
    tags: [
      "i18n"
    ]
  }
};

// vite.config.mjs
import { SUPPORTED_LOCALES } from "file:///Users/koudjoaholou/inkgate/ghost/i18n/index.js";
var __vite_injected_original_dirname = "/Users/koudjoaholou/inkgate/apps/sodo-search";
var vite_config_default = defineConfig((config) => {
  const outputFileName = package_default.name[0] === "@" ? package_default.name.slice(package_default.name.indexOf("/") + 1) : package_default.name;
  return {
    logLevel: process.env.CI ? "info" : "warn",
    clearScreen: false,
    define: {
      "process.env.NODE_ENV": JSON.stringify(config.mode)
    },
    preview: {
      host: "0.0.0.0",
      allowedHosts: true,
      // allows domain-name proxies to the preview server
      port: 4178
    },
    plugins: [
      reactPlugin(),
      svgrPlugin()
    ],
    esbuild: {
      loader: "jsx",
      include: /(src|test)\/.*\.jsx?$/,
      exclude: []
    },
    optimizeDeps: {
      esbuildOptions: {
        plugins: [
          {
            name: "load-js-files-as-jsx",
            setup(build) {
              build.onLoad({ filter: /(src|test)\/.*\.js$/ }, async (args) => ({
                loader: "jsx",
                contents: await fs.readFile(args.path, "utf8")
              }));
            }
          }
        ]
      }
    },
    resolve: {
      dedupe: ["@tryghost/debug"]
    },
    build: {
      outDir: resolve(__vite_injected_original_dirname, "umd"),
      reportCompressedSize: false,
      emptyOutDir: true,
      minify: true,
      sourcemap: true,
      cssCodeSplit: true,
      lib: {
        entry: resolve(__vite_injected_original_dirname, "src/index.js"),
        formats: ["umd"],
        name: package_default.name,
        fileName: (format) => `${outputFileName}.min.js`
      },
      commonjsOptions: {
        include: [/ghost/, /node_modules/],
        dynamicRequireRoot: "../../",
        dynamicRequireTargets: SUPPORTED_LOCALES.map((locale) => `../../ghost/i18n/locales/${locale}/search.json`)
      }
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: "./test/setup-tests.js",
      testTimeout: 1e4
    }
  };
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcubWpzIiwgInBhY2thZ2UuanNvbiJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiY29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2Rpcm5hbWUgPSBcIi9Vc2Vycy9rb3Vkam9haG9sb3UvaW5rZ2F0ZS9hcHBzL3NvZG8tc2VhcmNoXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCIvVXNlcnMva291ZGpvYWhvbG91L2lua2dhdGUvYXBwcy9zb2RvLXNlYXJjaC92aXRlLmNvbmZpZy5tanNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL1VzZXJzL2tvdWRqb2Fob2xvdS9pbmtnYXRlL2FwcHMvc29kby1zZWFyY2gvdml0ZS5jb25maWcubWpzXCI7LyogZXNsaW50LWVudiBub2RlICovXG5pbXBvcnQge3Jlc29sdmV9IGZyb20gJ3BhdGgnO1xuaW1wb3J0IGZzIGZyb20gJ2ZzL3Byb21pc2VzJztcblxuaW1wb3J0IHtkZWZpbmVDb25maWd9IGZyb20gJ3ZpdGVzdC9jb25maWcnO1xuaW1wb3J0IHJlYWN0UGx1Z2luIGZyb20gJ0B2aXRlanMvcGx1Z2luLXJlYWN0JztcbmltcG9ydCBzdmdyUGx1Z2luIGZyb20gJ3ZpdGUtcGx1Z2luLXN2Z3InO1xuXG5pbXBvcnQgcGtnIGZyb20gJy4vcGFja2FnZS5qc29uJztcbmltcG9ydCB7U1VQUE9SVEVEX0xPQ0FMRVN9IGZyb20gJ0B0cnlnaG9zdC9pMThuJztcbmV4cG9ydCBkZWZhdWx0IGRlZmluZUNvbmZpZygoY29uZmlnKSA9PiB7XG4gICAgY29uc3Qgb3V0cHV0RmlsZU5hbWUgPSBwa2cubmFtZVswXSA9PT0gJ0AnID8gcGtnLm5hbWUuc2xpY2UocGtnLm5hbWUuaW5kZXhPZignLycpICsgMSkgOiBwa2cubmFtZTtcblxuICAgIHJldHVybiB7XG4gICAgICAgIGxvZ0xldmVsOiBwcm9jZXNzLmVudi5DSSA/ICdpbmZvJyA6ICd3YXJuJyxcbiAgICAgICAgY2xlYXJTY3JlZW46IGZhbHNlLFxuICAgICAgICBkZWZpbmU6IHtcbiAgICAgICAgICAgICdwcm9jZXNzLmVudi5OT0RFX0VOVic6IEpTT04uc3RyaW5naWZ5KGNvbmZpZy5tb2RlKVxuICAgICAgICB9LFxuICAgICAgICBwcmV2aWV3OiB7XG4gICAgICAgICAgICBob3N0OiAnMC4wLjAuMCcsXG4gICAgICAgICAgICBhbGxvd2VkSG9zdHM6IHRydWUsIC8vIGFsbG93cyBkb21haW4tbmFtZSBwcm94aWVzIHRvIHRoZSBwcmV2aWV3IHNlcnZlclxuICAgICAgICAgICAgcG9ydDogNDE3OFxuICAgICAgICB9LFxuICAgICAgICBwbHVnaW5zOiBbXG4gICAgICAgICAgICByZWFjdFBsdWdpbigpLFxuICAgICAgICAgICAgc3ZnclBsdWdpbigpXG4gICAgICAgIF0sXG4gICAgICAgIGVzYnVpbGQ6IHtcbiAgICAgICAgICAgIGxvYWRlcjogJ2pzeCcsXG4gICAgICAgICAgICBpbmNsdWRlOiAvKHNyY3x0ZXN0KVxcLy4qXFwuanN4PyQvLFxuICAgICAgICAgICAgZXhjbHVkZTogW11cbiAgICAgICAgfSxcbiAgICAgICAgb3B0aW1pemVEZXBzOiB7XG4gICAgICAgICAgICBlc2J1aWxkT3B0aW9uczoge1xuICAgICAgICAgICAgICAgIHBsdWdpbnM6IFtcbiAgICAgICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICAgICAgbmFtZTogJ2xvYWQtanMtZmlsZXMtYXMtanN4JyxcbiAgICAgICAgICAgICAgICAgICAgICAgIHNldHVwKGJ1aWxkKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgYnVpbGQub25Mb2FkKHtmaWx0ZXI6IC8oc3JjfHRlc3QpXFwvLipcXC5qcyQvfSwgYXN5bmMgYXJncyA9PiAoe1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBsb2FkZXI6ICdqc3gnLFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb250ZW50czogYXdhaXQgZnMucmVhZEZpbGUoYXJncy5wYXRoLCAndXRmOCcpXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXVxuICAgICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICByZXNvbHZlOiB7XG4gICAgICAgICAgICBkZWR1cGU6IFsnQHRyeWdob3N0L2RlYnVnJ11cbiAgICAgICAgfSxcbiAgICAgICAgYnVpbGQ6IHtcbiAgICAgICAgICAgIG91dERpcjogcmVzb2x2ZShfX2Rpcm5hbWUsICd1bWQnKSxcbiAgICAgICAgICAgIHJlcG9ydENvbXByZXNzZWRTaXplOiBmYWxzZSxcbiAgICAgICAgICAgIGVtcHR5T3V0RGlyOiB0cnVlLFxuICAgICAgICAgICAgbWluaWZ5OiB0cnVlLFxuICAgICAgICAgICAgc291cmNlbWFwOiB0cnVlLFxuICAgICAgICAgICAgY3NzQ29kZVNwbGl0OiB0cnVlLFxuICAgICAgICAgICAgbGliOiB7XG4gICAgICAgICAgICAgICAgZW50cnk6IHJlc29sdmUoX19kaXJuYW1lLCAnc3JjL2luZGV4LmpzJyksXG4gICAgICAgICAgICAgICAgZm9ybWF0czogWyd1bWQnXSxcbiAgICAgICAgICAgICAgICBuYW1lOiBwa2cubmFtZSxcbiAgICAgICAgICAgICAgICBmaWxlTmFtZTogZm9ybWF0ID0+IGAke291dHB1dEZpbGVOYW1lfS5taW4uanNgXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgY29tbW9uanNPcHRpb25zOiB7XG4gICAgICAgICAgICAgICAgaW5jbHVkZTogWy9naG9zdC8sIC9ub2RlX21vZHVsZXMvXSxcbiAgICAgICAgICAgICAgICBkeW5hbWljUmVxdWlyZVJvb3Q6ICcuLi8uLi8nLFxuICAgICAgICAgICAgICAgIGR5bmFtaWNSZXF1aXJlVGFyZ2V0czogU1VQUE9SVEVEX0xPQ0FMRVMubWFwKGxvY2FsZSA9PiBgLi4vLi4vZ2hvc3QvaTE4bi9sb2NhbGVzLyR7bG9jYWxlfS9zZWFyY2guanNvbmApXG4gICAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIHRlc3Q6IHtcbiAgICAgICAgICAgIGdsb2JhbHM6IHRydWUsXG4gICAgICAgICAgICBlbnZpcm9ubWVudDogJ2pzZG9tJyxcbiAgICAgICAgICAgIHNldHVwRmlsZXM6ICcuL3Rlc3Qvc2V0dXAtdGVzdHMuanMnLFxuICAgICAgICAgICAgdGVzdFRpbWVvdXQ6IDEwMDAwXG4gICAgICAgIH1cbiAgICB9O1xufSk7XG4iLCAie1xuICBcIm5hbWVcIjogXCJAdHJ5Z2hvc3Qvc29kby1zZWFyY2hcIixcbiAgXCJ2ZXJzaW9uXCI6IFwiMS44LjE1XCIsXG4gIFwibGljZW5zZVwiOiBcIk1JVFwiLFxuICBcInJlcG9zaXRvcnlcIjogXCJodHRwczovL2dpdGh1Yi5jb20vVHJ5R2hvc3QvR2hvc3RcIixcbiAgXCJhdXRob3JcIjogXCJHaG9zdCBGb3VuZGF0aW9uXCIsXG4gIFwiZmlsZXNcIjogW1xuICAgIFwidW1kL1wiLFxuICAgIFwiTElDRU5TRVwiLFxuICAgIFwiUkVBRE1FLm1kXCJcbiAgXSxcbiAgXCJwdWJsaXNoQ29uZmlnXCI6IHtcbiAgICBcImFjY2Vzc1wiOiBcInB1YmxpY1wiLFxuICAgIFwicmVnaXN0cnlcIjogXCJodHRwczovL3JlZ2lzdHJ5Lm5wbWpzLm9yZy9cIlxuICB9LFxuICBcImRlcGVuZGVuY2llc1wiOiB7XG4gICAgXCJAdHJ5Z2hvc3QvZGVidWdcIjogXCIyLjEuMFwiLFxuICAgIFwiQHRyeWdob3N0L2kxOG5cIjogXCJ3b3Jrc3BhY2U6KlwiLFxuICAgIFwiZmxleHNlYXJjaFwiOiBcIjAuOC4xNTNcIixcbiAgICBcInJlYWN0XCI6IFwiMTcuMC4yXCIsXG4gICAgXCJyZWFjdC1kb21cIjogXCIxNy4wLjJcIlxuICB9LFxuICBcInNjcmlwdHNcIjoge1xuICAgIFwiZGV2XCI6IFwiY29uY3VycmVudGx5IFxcXCJ2aXRlIHByZXZpZXcgLWwgc2lsZW50XFxcIiBcXFwicG5wbSBidWlsZDp3YXRjaFxcXCIgXFxcInBucG0gdGFpbHdpbmRcXFwiXCIsXG4gICAgXCJidWlsZFwiOiBcInZpdGUgYnVpbGQgJiYgcG5wbSB0YWlsd2luZDpiYXNlXCIsXG4gICAgXCJidWlsZDp3YXRjaFwiOiBcInZpdGUgYnVpbGQgLS13YXRjaFwiLFxuICAgIFwidGFpbHdpbmRcIjogXCJwbnBtIHRhaWx3aW5kOmJhc2UgLS13YXRjaCBcIixcbiAgICBcInRhaWx3aW5kOmJhc2VcIjogXCJ0YWlsd2luZGNzcyAtaSAuL3NyYy9pbmRleC5jc3MgLW8gLi91bWQvbWFpbi5jc3MgLS1taW5pZnlcIixcbiAgICBcInRlc3RcIjogXCJ2aXRlc3QgcnVuXCIsXG4gICAgXCJ0ZXN0OmNpXCI6IFwicG5wbSB0ZXN0IC0tY292ZXJhZ2VcIixcbiAgICBcInRlc3Q6dW5pdFwiOiBcInBucG0gdGVzdDpjaVwiLFxuICAgIFwibGludFwiOiBcImVzbGludCBzcmMgLS1leHQgLmpzIC0tY2FjaGVcIixcbiAgICBcInByZXNoaXBcIjogXCJwbnBtIGxpbnRcIixcbiAgICBcInNoaXBcIjogXCJub2RlIC4uLy4uLy5naXRodWIvc2NyaXB0cy9yZWxlYXNlLWFwcHMuanNcIixcbiAgICBcInByZXB1Ymxpc2hPbmx5XCI6IFwicG5wbSBidWlsZFwiXG4gIH0sXG4gIFwiZXNsaW50Q29uZmlnXCI6IHtcbiAgICBcImVudlwiOiB7XG4gICAgICBcImJyb3dzZXJcIjogdHJ1ZSxcbiAgICAgIFwiamVzdFwiOiB0cnVlXG4gICAgfSxcbiAgICBcInBhcnNlck9wdGlvbnNcIjoge1xuICAgICAgXCJzb3VyY2VUeXBlXCI6IFwibW9kdWxlXCIsXG4gICAgICBcImVjbWFWZXJzaW9uXCI6IDIwMjJcbiAgICB9LFxuICAgIFwiZXh0ZW5kc1wiOiBbXG4gICAgICBcInBsdWdpbjpnaG9zdC9icm93c2VyXCIsXG4gICAgICBcInBsdWdpbjpyZWFjdC9yZWNvbW1lbmRlZFwiXG4gICAgXSxcbiAgICBcInBsdWdpbnNcIjogW1xuICAgICAgXCJnaG9zdFwiXG4gICAgXSxcbiAgICBcInJ1bGVzXCI6IHtcbiAgICAgIFwicmVhY3QvcHJvcC10eXBlc1wiOiBcIm9mZlwiLFxuICAgICAgXCJnaG9zdC9maWxlbmFtZXMvbWF0Y2gtcmVnZXhcIjogW1xuICAgICAgICBcImVycm9yXCIsXG4gICAgICAgIFwiXlthLXowLTkuLV0rJFwiLFxuICAgICAgICBmYWxzZVxuICAgICAgXSxcbiAgICAgIFwiZ2hvc3Qvc29ydC1pbXBvcnRzLWVzNi1hdXRvZml4L3NvcnQtaW1wb3J0cy1lczZcIjogW1xuICAgICAgICBcImVycm9yXCIsXG4gICAgICAgIHtcbiAgICAgICAgICBcIm1lbWJlclN5bnRheFNvcnRPcmRlclwiOiBbXG4gICAgICAgICAgICBcIm5vbmVcIixcbiAgICAgICAgICAgIFwiYWxsXCIsXG4gICAgICAgICAgICBcInNpbmdsZVwiLFxuICAgICAgICAgICAgXCJtdWx0aXBsZVwiXG4gICAgICAgICAgXVxuICAgICAgICB9XG4gICAgICBdXG4gICAgfSxcbiAgICBcInNldHRpbmdzXCI6IHtcbiAgICAgIFwicmVhY3RcIjoge1xuICAgICAgICBcInZlcnNpb25cIjogXCJkZXRlY3RcIlxuICAgICAgfVxuICAgIH1cbiAgfSxcbiAgXCJicm93c2Vyc2xpc3RcIjoge1xuICAgIFwicHJvZHVjdGlvblwiOiBbXG4gICAgICBcIj4wLjIlXCIsXG4gICAgICBcIm5vdCBkZWFkXCIsXG4gICAgICBcIm5vdCBvcF9taW5pIGFsbFwiXG4gICAgXSxcbiAgICBcImRldmVsb3BtZW50XCI6IFtcbiAgICAgIFwibGFzdCAxIGNocm9tZSB2ZXJzaW9uXCIsXG4gICAgICBcImxhc3QgMSBmaXJlZm94IHZlcnNpb25cIixcbiAgICAgIFwibGFzdCAxIHNhZmFyaSB2ZXJzaW9uXCJcbiAgICBdXG4gIH0sXG4gIFwiamVzdFwiOiB7XG4gICAgXCJjb3ZlcmFnZVJlcG9ydGVyc1wiOiBbXG4gICAgICBcImNvYmVydHVyYVwiLFxuICAgICAgXCJ0ZXh0LXN1bW1hcnlcIixcbiAgICAgIFwiaHRtbFwiXG4gICAgXVxuICB9LFxuICBcImRldkRlcGVuZGVuY2llc1wiOiB7XG4gICAgXCJAdGVzdGluZy1saWJyYXJ5L2plc3QtZG9tXCI6IFwiNS4xNy4wXCIsXG4gICAgXCJAdGVzdGluZy1saWJyYXJ5L3JlYWN0XCI6IFwiMTIuMS41XCIsXG4gICAgXCJAdml0ZWpzL3BsdWdpbi1yZWFjdFwiOiBcIjQuNy4wXCIsXG4gICAgXCJAdml0ZXN0L2NvdmVyYWdlLXY4XCI6IFwifjMuMi40XCIsXG4gICAgXCJjcm9zcy1mZXRjaFwiOiBcIjQuMS4wXCIsXG4gICAgXCJqc2RvbVwiOiBcIjI4LjEuMFwiLFxuICAgIFwibm9ja1wiOiBcIjEzLjUuNlwiLFxuICAgIFwidGFpbHdpbmRjc3NcIjogXCIzLjQuMThcIixcbiAgICBcInZpdGVcIjogXCI1LjQuMjFcIixcbiAgICBcInZpdGUtcGx1Z2luLXN2Z3JcIjogXCIzLjMuMFwiLFxuICAgIFwidml0ZXN0XCI6IFwiMy4yLjRcIlxuICB9LFxuICBcIm54XCI6IHtcbiAgICBcInRhZ3NcIjogW1xuICAgICAgXCJpMThuXCJcbiAgICBdXG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxTQUFRLGVBQWM7QUFDdEIsT0FBTyxRQUFRO0FBRWYsU0FBUSxvQkFBbUI7QUFDM0IsT0FBTyxpQkFBaUI7QUFDeEIsT0FBTyxnQkFBZ0I7OztBQ052QjtBQUFBLEVBQ0UsTUFBUTtBQUFBLEVBQ1IsU0FBVztBQUFBLEVBQ1gsU0FBVztBQUFBLEVBQ1gsWUFBYztBQUFBLEVBQ2QsUUFBVTtBQUFBLEVBQ1YsT0FBUztBQUFBLElBQ1A7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLEVBQ0Y7QUFBQSxFQUNBLGVBQWlCO0FBQUEsSUFDZixRQUFVO0FBQUEsSUFDVixVQUFZO0FBQUEsRUFDZDtBQUFBLEVBQ0Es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
