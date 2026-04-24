// package.json
var package_default = {
  name: "@tryghost/comments-ui",
  version: "1.4.10",
  license: "MIT",
  repository: "https://github.com/TryGhost/Ghost",
  author: "Ghost Foundation",
  unpkg: "umd/comments-ui.umd.js",
  files: [
    "umd/",
    "LICENSE",
    "README.md"
  ],
  publishConfig: {
    access: "public",
    registry: "https://registry.npmjs.org/"
  },
  scripts: {
    dev: 'concurrently "pnpm preview --host -l silent" "pnpm build:watch"',
    "dev:test": "vite build && vite preview --port 7175",
    build: "vite build",
    "build:watch": "vite build --watch",
    preview: "vite preview",
    test: "pnpm test:unit && pnpm test:e2e",
    "test:unit": "vitest run --coverage",
    "test:e2e": "NODE_OPTIONS='--experimental-specifier-resolution=node --no-warnings' VITE_TEST=true playwright test",
    "test:slowmo": "TIMEOUT=100000 PLAYWRIGHT_SLOWMO=1000 pnpm test:e2e --headed",
    "test:e2e:full": "ALL_BROWSERS=1 pnpm test:e2e",
    lint: "eslint src --ext .js,.ts,.jsx,.tsx --cache",
    preship: "pnpm lint",
    ship: "node ../../.github/scripts/release-apps.js",
    prepublishOnly: "pnpm build"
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
  dependencies: {
    "@doist/react-interpolate": "2.2.1",
    "@headlessui/react": "1.7.19",
    "@tiptap/core": "2.26.3",
    "@tiptap/extension-blockquote": "2.26.3",
    "@tiptap/extension-document": "2.26.3",
    "@tiptap/extension-hard-break": "2.26.3",
    "@tiptap/extension-link": "2.26.3",
    "@tiptap/extension-paragraph": "2.26.3",
    "@tiptap/extension-placeholder": "2.26.3",
    "@tiptap/extension-text": "2.26.3",
    "@tiptap/pm": "2.26.3",
    "@tiptap/react": "2.26.3",
    "@tryghost/debug": "2.1.0",
    react: "17.0.2",
    "react-dom": "17.0.2",
    "react-string-replace": "1.1.1"
  },
  devDependencies: {
    "@playwright/test": "1.59.1",
    "@testing-library/jest-dom": "5.17.0",
    "@testing-library/react": "12.1.5",
    "@testing-library/user-event": "14.6.1",
    "@tryghost/i18n": "workspace:*",
    "@vitejs/plugin-react": "4.7.0",
    "@vitest/coverage-v8": "0.34.6",
    autoprefixer: "10.4.21",
    "bson-objectid": "2.0.4",
    concurrently: "8.2.2",
    eslint: "catalog:",
    "eslint-plugin-i18next": "6.1.3",
    "eslint-plugin-react-hooks": "4.6.2",
    "eslint-plugin-react-refresh": "0.4.24",
    "eslint-plugin-tailwindcss": "3.18.2",
    jsdom: "28.1.0",
    moment: "2.30.1",
    postcss: "8.5.6",
    sinon: "^21.1.1",
    tailwindcss: "3.4.18",
    vite: "5.4.21",
    "vite-plugin-css-injected-by-js": "3.5.2",
    "vite-plugin-svgr": "3.3.0",
    vitest: "1.6.1"
  },
  nx: {
    tags: [
      "i18n"
    ]
  }
};

// vite.config.mts
import react from "file:///Users/koudjoaholou/inkgate/node_modules/.pnpm/@vitejs+plugin-react@4.7.0_vite@5.4.21_@types+node@25.6.0_less@4.6.4_lightningcss@1.31.1_terser@5.46.1_/node_modules/@vitejs/plugin-react/dist/index.js";
import svgr from "file:///Users/koudjoaholou/inkgate/node_modules/.pnpm/vite-plugin-svgr@3.3.0_rollup@4.60.0_typescript@5.9.3_vite@5.4.21_@types+node@25.6.0_le_5efb61fce17a088358079d3043b87299/node_modules/vite-plugin-svgr/dist/index.js";
import { SUPPORTED_LOCALES } from "file:///Users/koudjoaholou/inkgate/ghost/i18n/index.js";
import { defineConfig } from "file:///Users/koudjoaholou/inkgate/node_modules/.pnpm/vitest@1.6.1_@types+node@25.6.0_jsdom@28.1.0_@noble+hashes@1.8.0__less@4.6.4_lightningcss@1.31.1_terser@5.46.1/node_modules/vitest/dist/config.js";
import { resolve } from "path";

// vite-plugin-strip-fingerprinting.ts
function stripFingerprintingPlugin() {
  const patternGroups = [
    {
      filePattern: /prosemirror-view[\\/]dist[\\/]index\.js$/,
      replacements: [
        {
          // Safari detection: nav.vendor → userAgent check
          // Original: checks if vendor is "Apple Computer"
          // Patched: checks UA for Safari without Chrome/Chromium
          search: "/Apple Computer/.test(nav.vendor)",
          replace: "/Safari\\//.test(agent) && !/Chrome\\//.test(agent) && !/Chromium\\//.test(agent)",
          description: "prosemirror-view: safari detection (nav.vendor)"
        },
        {
          // iOS detection: remove nav.maxTouchPoints fallback
          // Original: detects iPadOS via maxTouchPoints > 2
          // Patched: relies on Mobile/xxx in UA only
          // Trade-off: iPadOS 13+ sends desktop Mac UA, so it won't
          // be detected as iOS. This is acceptable — iPad works fine
          // with desktop Mac editor handling.
          search: " || !!nav && nav.maxTouchPoints > 2",
          replace: "",
          description: "prosemirror-view: iOS detection (nav.maxTouchPoints)"
        },
        {
          // Mac detection: nav.platform → userAgent check
          search: "nav ? /Mac/.test(nav.platform) : false",
          replace: "/Macintosh/.test(agent)",
          description: "prosemirror-view: mac detection (nav.platform)"
        },
        {
          // Windows detection: nav.platform → userAgent check
          search: "nav ? /Win/.test(nav.platform) : false",
          replace: "/Windows/.test(agent)",
          description: "prosemirror-view: windows detection (nav.platform)"
        }
      ]
    },
    {
      filePattern: /prosemirror-keymap[\\/]dist[\\/]index\.js$/,
      replacements: [
        {
          search: "/Mac|iP(hone|[oa]d)/.test(navigator.platform)",
          replace: "/Macintosh|iPhone|iPad|iPod/.test(navigator.userAgent)",
          description: "prosemirror-keymap: mac/iOS detection (navigator.platform)"
        }
      ]
    },
    {
      filePattern: /prosemirror-commands[\\/]dist[\\/]index\.js$/,
      replacements: [
        {
          search: "/Mac|iP(hone|[oa]d)/.test(navigator.platform)",
          replace: "/Macintosh|iPhone|iPad|iPod/.test(navigator.userAgent)",
          description: "prosemirror-commands: mac/iOS detection (navigator.platform)"
        }
      ]
    },
    {
      filePattern: /w3c-keyname[\\/]index\.js$/,
      replacements: [
        {
          search: "/Mac/.test(navigator.platform)",
          replace: "/Macintosh/.test(navigator.userAgent)",
          description: "w3c-keyname: mac detection (navigator.platform)"
        }
      ]
    },
    {
      filePattern: /@tiptap[\\/]core[\\/]dist[\\/]index\.js$/,
      replacements: [
        {
          // isAndroid: remove navigator.platform === 'Android' check,
          // keep the userAgent fallback which already handles this
          search: "navigator.platform === 'Android' || ",
          replace: "",
          description: "@tiptap/core: isAndroid (navigator.platform)"
        },
        {
          // isiOS: replace navigator.platform array check with UA
          // The array ['iPad Simulator', 'iPhone Simulator', ...] is
          // still present but .includes() on it becomes a no-op.
          // The UA check catches real iPhone/iPod devices.
          // iPadOS 13+ is handled by the next line in tiptap:
          //   navigator.userAgent.includes('Mac') && 'ontouchend' in document
          search: "].includes(navigator.platform)",
          replace: "].length === 0 || /iPhone|iPod/.test(navigator.userAgent)",
          description: "@tiptap/core: isiOS (navigator.platform)"
        },
        {
          // isMacOS: replace navigator.platform with userAgent
          search: "/Mac/.test(navigator.platform)",
          replace: "/Macintosh/.test(navigator.userAgent)",
          description: "@tiptap/core: isMacOS (navigator.platform)"
        }
      ]
    }
  ];
  const appliedReplacements = /* @__PURE__ */ new Map();
  return {
    name: "strip-fingerprinting",
    enforce: "pre",
    buildStart() {
      appliedReplacements.clear();
    },
    transform(code, id) {
      const normalizedId = id.replace(/\\/g, "/");
      const group = patternGroups.find((g) => g.filePattern.test(normalizedId));
      if (!group) {
        return null;
      }
      let transformed = code;
      let hasChanges = false;
      for (const replacement of group.replacements) {
        if (transformed.includes(replacement.search)) {
          transformed = transformed.replaceAll(replacement.search, replacement.replace);
          hasChanges = true;
          if (!appliedReplacements.has(normalizedId)) {
            appliedReplacements.set(normalizedId, /* @__PURE__ */ new Set());
          }
          appliedReplacements.get(normalizedId).add(replacement.description);
        }
      }
      if (hasChanges) {
        return { code: transformed, map: null };
      }
      return null;
    },
    buildEnd() {
      const allDescriptions = patternGroups.flatMap((g) => g.replacements.map((r) => r.description));
      const applied = new Set(
        [...appliedReplacements.values()].flatMap((s) => [...s])
      );
      const missing = allDescriptions.filter((d) => !applied.has(d));
      if (missing.length > 0) {
        this.warn(
          `strip-fingerprinting: ${missing.length} replacement(s) did not match. Dependencies may have been updated. Unmatched:
` + missing.map((d) => `  - ${d}`).join("\n")
        );
      }
    }
  };
}

// vite.config.mts
var __vite_injected_original_dirname = "/Users/koudjoaholou/inkgate/apps/comments-ui";
var outputFileName = package_default.name[0] === "@" ? package_default.name.slice(package_default.name.indexOf("/") + 1) : package_default.name;
var vite_config_default = function viteConfig() {
  return defineConfig({
    logLevel: process.env.CI ? "info" : "warn",
    plugins: [
      stripFingerprintingPlugin(),
      svgr(),
      react()
    ],
    define: {
      "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV),
      "process.env.VITEST_SEGFAULT_RETRY": 3
    },
    preview: {
      host: "0.0.0.0",
      allowedHosts: true,
      // allows domain-name proxies to the preview server
      port: 7173,
      cors: true
    },
    server: {
      port: 5368
    },
    build: {
      reportCompressedSize: false,
      outDir: resolve(__vite_injected_original_dirname, "umd"),
      emptyOutDir: true,
      minify: true,
      sourcemap: true,
      cssCodeSplit: true,
      lib: {
        entry: resolve(__vite_injected_original_dirname, "src/index.tsx"),
        formats: ["umd"],
        name: package_default.name,
        fileName(format) {
          if (format === "umd") {
            return `${outputFileName}.min.js`;
          }
          return `${outputFileName}.js`;
        }
      },
      rollupOptions: {
        output: {}
      },
      commonjsOptions: {
        include: [/ghost/, /node_modules/],
        dynamicRequireRoot: "../../",
        dynamicRequireTargets: SUPPORTED_LOCALES.map((locale) => `../../ghost/i18n/locales/${locale}/comments.json`)
      }
    },
    resolve: {
      // comments-ui uses React 17 while the monorepo hoists React 18;
      // dedupe + alias ensures all deps (including @tiptap/react) use
      // the same React 17 instance from comments-ui's node_modules
      dedupe: ["react", "react-dom", "@tryghost/debug"],
      alias: {
        "react": resolve(__vite_injected_original_dirname, "node_modules/react"),
        "react-dom": resolve(__vite_injected_original_dirname, "node_modules/react-dom")
      }
    },
    test: {
      globals: true,
      // required for @testing-library/jest-dom extensions
      environment: "jsdom",
      setupFiles: "./src/setup-tests.ts",
      include: ["test/unit/**/*.test.{js,jsx,ts,tsx}"],
      testTimeout: process.env.TIMEOUT ? parseInt(process.env.TIMEOUT) : 1e4,
      server: {
        deps: {
          // Inline all deps so Vite's resolve.alias applies to their
          // React imports (prevents duplicate React 17 instances when
          // the monorepo hoists React 18)
          inline: [/@tiptap/, /@headlessui/]
        }
      },
      ...process.env.CI && {
        // https://github.com/vitest-dev/vitest/issues/1674
        minThreads: 1,
        maxThreads: 2
      }
    }
  });
};
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsicGFja2FnZS5qc29uIiwgInZpdGUuY29uZmlnLm10cyIsICJ2aXRlLXBsdWdpbi1zdHJpcC1maW5nZXJwcmludGluZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsie1xuICBcIm5hbWVcIjogXCJAdHJ5Z2hvc3QvY29tbWVudHMtdWlcIixcbiAgXCJ2ZXJzaW9uXCI6IFwiMS40LjEwXCIsXG4gIFwibGljZW5zZVwiOiBcIk1JVFwiLFxuICBcInJlcG9zaXRvcnlcIjogXCJodHRwczovL2dpdGh1Yi5jb20vVHJ5R2hvc3QvR2hvc3RcIixcbiAgXCJhdXRob3JcIjogXCJHaG9zdCBGb3VuZGF0aW9uXCIsXG4gIFwidW5wa2dcIjogXCJ1bWQvY29tbWVudHMtdWkudW1kLmpzXCIsXG4gIFwiZmlsZXNcIjogW1xuICAgIFwidW1kL1wiLFxuICAgIFwiTElDRU5TRVwiLFxuICAgIFwiUkVBRE1FLm1kXCJcbiAgXSxcbiAgXCJwdWJsaXNoQ29uZmlnXCI6IHtcbiAgICBcImFjY2Vzc1wiOiBcInB1YmxpY1wiLFxuICAgIFwicmVnaXN0cnlcIjogXCJodHRwczovL3JlZ2lzdHJ5Lm5wbWpzLm9yZy9cIlxuICB9LFxuICBcInNjcmlwdHNcIjoge1xuICAgIFwiZGV2XCI6IFwiY29uY3VycmVudGx5IFxcXCJwbnBtIHByZXZpZXcgLS1ob3N0IC1sIHNpbGVudFxcXCIgXFxcInBucG0gYnVpbGQ6d2F0Y2hcXFwiXCIsXG4gICAgXCJkZXY6dGVzdFwiOiBcInZpdGUgYnVpbGQgJiYgdml0ZSBwcmV2aWV3IC0tcG9ydCA3MTc1XCIsXG4gICAgXCJidWlsZFwiOiBcInZpdGUgYnVpbGRcIixcbiAgICBcImJ1aWxkOndhdGNoXCI6IFwidml0ZSBidWlsZCAtLXdhdGNoXCIsXG4gICAgXCJwcmV2aWV3XCI6IFwidml0ZSBwcmV2aWV3XCIsXG4gICAgXCJ0ZXN0XCI6IFwicG5wbSB0ZXN0OnVuaXQgJiYgcG5wbSB0ZXN0OmUyZVwiLFxuICAgIFwidGVzdDp1bml0XCI6IFwidml0ZXN0IHJ1biAtLWNvdmVyYWdlXCIsXG4gICAgXCJ0ZXN0OmUyZVwiOiBcIk5PREVfT1BUSU9OUz0nLS1leHBlcmltZW50YWwtc3BlY2lmaWVyLXJlc29sdXRpb249bm9kZSAtLW5vLXdhcm5pbmdzJyBWSVRFX1RFU1Q9dHJ1ZSBwbGF5d3JpZ2h0IHRlc3RcIixcbiAgICBcInRlc3Q6c2xvd21vXCI6IFwiVElNRU9VVD0xMDAwMDAgUExBWVdSSUdIVF9TTE9XTU89MTAwMCBwbnBtIHRlc3Q6ZTJlIC0taGVhZGVkXCIsXG4gICAgXCJ0ZXN0OmUyZTpmdWxsXCI6IFwiQUxMX0JST1dTRVJTPTEgcG5wbSB0ZXN0OmUyZVwiLFxuICAgIFwibGludFwiOiBcImVzbGludCBzcmMgLS1leHQgLmpzLC50cywuanN4LC50c3ggLS1jYWNoZVwiLFxuICAgIFwicHJlc2hpcFwiOiBcInBucG0gbGludFwiLFxuICAgIFwic2hpcFwiOiBcIm5vZGUgLi4vLi4vLmdpdGh1Yi9zY3JpcHRzL3JlbGVhc2UtYXBwcy5qc1wiLFxuICAgIFwicHJlcHVibGlzaE9ubHlcIjogXCJwbnBtIGJ1aWxkXCJcbiAgfSxcbiAgXCJicm93c2Vyc2xpc3RcIjoge1xuICAgIFwicHJvZHVjdGlvblwiOiBbXG4gICAgICBcIj4wLjIlXCIsXG4gICAgICBcIm5vdCBkZWFkXCIsXG4gICAgICBcIm5vdCBvcF9taW5pIGFsbFwiXG4gICAgXSxcbiAgICBcImRldmVsb3BtZW50XCI6IFtcbiAgICAgIFwibGFzdCAxIGNocm9tZSB2ZXJzaW9uXCIsXG4gICAgICBcImxhc3QgMSBmaXJlZm94IHZlcnNpb25cIixcbiAgICAgIFwibGFzdCAxIHNhZmFyaSB2ZXJzaW9uXCJcbiAgICBdXG4gIH0sXG4gIFwiZGVwZW5kZW5jaWVzXCI6IHtcbiAgICBcIkBkb2lzdC9yZWFjdC1pbnRlcnBvbGF0ZVwiOiBcIjIuMi4xXCIsXG4gICAgXCJAaGVhZGxlc3N1aS9yZWFjdFwiOiBcIjEuNy4xOVwiLFxuICAgIFwiQHRpcHRhcC9jb3JlXCI6IFwiMi4yNi4zXCIsXG4gICAgXCJAdGlwdGFwL2V4dGVuc2lvbi1ibG9ja3F1b3RlXCI6IFwiMi4yNi4zXCIsXG4gICAgXCJAdGlwdGFwL2V4dGVuc2lvbi1kb2N1bWVudFwiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRpcHRhcC9leHRlbnNpb24taGFyZC1icmVha1wiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRpcHRhcC9leHRlbnNpb24tbGlua1wiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRpcHRhcC9leHRlbnNpb24tcGFyYWdyYXBoXCI6IFwiMi4yNi4zXCIsXG4gICAgXCJAdGlwdGFwL2V4dGVuc2lvbi1wbGFjZWhvbGRlclwiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRpcHRhcC9leHRlbnNpb24tdGV4dFwiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRpcHRhcC9wbVwiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRpcHRhcC9yZWFjdFwiOiBcIjIuMjYuM1wiLFxuICAgIFwiQHRyeWdob3N0L2RlYnVnXCI6IFwiMi4xLjBcIixcbiAgICBcInJlYWN0XCI6IFwiMTcuMC4yXCIsXG4gICAgXCJyZWFjdC1kb21cIjogXCIxNy4wLjJcIixcbiAgICBcInJlYWN0LXN0cmluZy1yZXBsYWNlXCI6IFwiMS4xLjFcIlxuICB9LFxuICBcImRldkRlcGVuZGVuY2llc1wiOiB7XG4gICAgXCJAcGxheXdyaWdodC90ZXN0XCI6IFwiMS41OS4xXCIsXG4gICAgXCJAdGVzdGluZy1saWJyYXJ5L2plc3QtZG9tXCI6IFwiNS4xNy4wXCIsXG4gICAgXCJAdGVzdGluZy1saWJyYXJ5L3JlYWN0XCI6IFwiMTIuMS41XCIsXG4gICAgXCJAdGVzdGluZy1saWJyYXJ5L3VzZXItZXZlbnRcIjogXCIxNC42LjFcIixcbiAgICBcIkB0cnlnaG9zdC9pMThuXCI6IFwid29ya3NwYWNlOipcIixcbiAgICBcIkB2aXRlanMvcGx1Z2luLXJlYWN0XCI6IFwiNC43LjBcIixcbiAgICBcIkB2aXRlc3QvY292ZXJhZ2UtdjhcIjogXCIwLjM0LjZcIixcbiAgICBcImF1dG9wcmVmaXhlclwiOiBcIjEwLjQuMjFcIixcbiAgICBcImJzb24tb2JqZWN0aWRcIjogXCIyLjAuNFwiLFxuICAgIFwiY29uY3VycmVudGx5XCI6IFwiOC4yLjJcIixcbiAgICBcImVzbGludFwiOiBcImNhdGFsb2c6XCIsXG4gICAgXCJlc2xpbnQtcGx1Z2luLWkxOG5leHRcIjogXCI2LjEuM1wiLFxuICAgIFwiZXNsaW50LXBsdWdpbi1yZWFjdC1ob29rc1wiOiBcIjQuNi4yXCIsXG4gICAgXCJlc2xpbnQtcGx1Z2luLXJlYWN0LXJlZnJlc2hcIjogXCIwLjQuMjRcIixcbiAgICBcImVzbGludC1wbHVnaW4tdGFpbHdpbmRjc3NcIjogXCIzLjE4LjJcIixcbiAgICBcImpzZG9tXCI6IFwiMjguMS4wXCIsXG4gICAgXCJtb21lbnRcIjogXCIyLjMwLjFcIixcbiAgICBcInBvc3Rjc3NcIjogXCI4LjUuNlwiLFxuICAgIFwic2lub25cIjogXCJeMjEuMS4xXCIsXG4gICAgXCJ0YWlsd2luZGNzc1wiOiBcIjMuNC4xOFwiLFxuICAgIFwidml0ZVwiOiBcIjUuNC4yMVwiLFxuICAgIFwidml0ZS1wbHVnaW4tY3NzLWluamVjdGVkLWJ5LWpzXCI6IFwiMy41LjJcIixcbiAgICBcInZpdGUtcGx1Z2luLXN2Z3JcIjogXCIzLjMuMFwiLFxuICAgIFwidml0ZXN0XCI6IFwiMS42LjFcIlxuICB9LFxuICBcIm54XCI6IHtcbiAgICBcInRhZ3NcIjogW1xuICAgICAgXCJpMThuXCJcbiAgICBdXG4gIH1cbn1cbiIsICJjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZGlybmFtZSA9IFwiL1VzZXJzL2tvdWRqb2Fob2xvdS9pbmtnYXRlL2FwcHMvY29tbWVudHMtdWlcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZmlsZW5hbWUgPSBcIi9Vc2Vycy9rb3Vkam9haG9sb3UvaW5rZ2F0ZS9hcHBzL2NvbW1lbnRzLXVpL3ZpdGUuY29uZmlnLm10c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vVXNlcnMva291ZGpvYWhvbG91L2lua2dhdGUvYXBwcy9jb21tZW50cy11aS92aXRlLmNvbmZpZy5tdHNcIjtpbXBvcnQgcGtnIGZyb20gJy4vcGFja2FnZS5qc29uJztcbmltcG9ydCByZWFjdCBmcm9tICdAdml0ZWpzL3BsdWdpbi1yZWFjdCc7XG5pbXBvcnQgc3ZnciBmcm9tICd2aXRlLXBsdWdpbi1zdmdyJztcbmltcG9ydCB7U1VQUE9SVEVEX0xPQ0FMRVN9IGZyb20gJ0B0cnlnaG9zdC9pMThuJztcbmltcG9ydCB7ZGVmaW5lQ29uZmlnfSBmcm9tICd2aXRlc3QvY29uZmlnJztcbmltcG9ydCB7cmVzb2x2ZX0gZnJvbSAncGF0aCc7XG5pbXBvcnQge3N0cmlwRmluZ2VycHJpbnRpbmdQbHVnaW59IGZyb20gJy4vdml0ZS1wbHVnaW4tc3RyaXAtZmluZ2VycHJpbnRpbmcnO1xuXG5jb25zdCBvdXRwdXRGaWxlTmFtZSA9IHBrZy5uYW1lWzBdID09PSAnQCcgPyBwa2cubmFtZS5zbGljZShwa2cubmFtZS5pbmRleE9mKCcvJykgKyAxKSA6IHBrZy5uYW1lO1xuXG4vLyBodHRwczovL3ZpdGVqcy5kZXYvY29uZmlnL1xuZXhwb3J0IGRlZmF1bHQgKGZ1bmN0aW9uIHZpdGVDb25maWcoKSB7XG4gICAgcmV0dXJuIGRlZmluZUNvbmZpZyh7XG4gICAgICAgIGxvZ0xldmVsOiBwcm9jZXNzLmVudi5DSSA/ICdpbmZvJyA6ICd3YXJuJyxcbiAgICAgICAgcGx1Z2luczogW1xuICAgICAgICAgICAgc3RyaXBGaW5nZXJwcmludGluZ1BsdWdpbigpLFxuICAgICAgICAgICAgc3ZncigpLFxuICAgICAgICAgICAgcmVhY3QoKVxuICAgICAgICBdLFxuICAgICAgICBkZWZpbmU6IHtcbiAgICAgICAgICAgICdwcm9jZXNzLmVudi5OT0RFX0VOVic6IEpTT04uc3RyaW5naWZ5KHByb2Nlc3MuZW52Lk5PREVfRU5WKSxcbiAgICAgICAgICAgICdwcm9jZXNzLmVudi5WSVRFU1RfU0VHRkFVTFRfUkVUUlknOiAzXG4gICAgICAgIH0sXG4gICAgICAgIHByZXZpZXc6IHtcbiAgICAgICAgICAgIGhvc3Q6ICcwLjAuMC4wJyxcbiAgICAgICAgICAgIGFsbG93ZWRIb3N0czogdHJ1ZSwgLy8gYWxsb3dzIGRvbWFpbi1uYW1lIHByb3hpZXMgdG8gdGhlIHByZXZpZXcgc2VydmVyXG4gICAgICAgICAgICBwb3J0OiA3MTczLFxuICAgICAgICAgICAgY29yczogdHJ1ZVxuICAgICAgICB9LFxuICAgICAgICBzZXJ2ZXI6IHtcbiAgICAgICAgICAgIHBvcnQ6IDUzNjhcbiAgICAgICAgfSxcbiAgICAgICAgYnVpbGQ6IHtcbiAgICAgICAgICAgIHJlcG9ydENvbXByZXNzZWRTaXplOiBmYWxzZSxcbiAgICAgICAgICAgIG91dERpcjogcmVzb2x2ZShfX2Rpcm5hbWUsICd1bWQnKSxcbiAgICAgICAgICAgIGVtcHR5T3V0RGlyOiB0cnVlLFxuICAgICAgICAgICAgbWluaWZ5OiB0cnVlLFxuICAgICAgICAgICAgc291cmNlbWFwOiB0cnVlLFxuICAgICAgICAgICAgY3NzQ29kZVNwbGl0OiB0cnVlLFxuICAgICAgICAgICAgbGliOiB7XG4gICAgICAgICAgICAgICAgZW50cnk6IHJlc29sdmUoX19kaXJuYW1lLCAnc3JjL2luZGV4LnRzeCcpLFxuICAgICAgICAgICAgICAgIGZvcm1hdHM6IFsndW1kJ10sXG4gICAgICAgICAgICAgICAgbmFtZTogcGtnLm5hbWUsXG4gICAgICAgICAgICAgICAgZmlsZU5hbWUoZm9ybWF0KSB7XG4gICAgICAgICAgICAgICAgICAgIGlmIChmb3JtYXQgPT09ICd1bWQnKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gYCR7b3V0cHV0RmlsZU5hbWV9Lm1pbi5qc2A7XG4gICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICByZXR1cm4gYCR7b3V0cHV0RmlsZU5hbWV9LmpzYDtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgcm9sbHVwT3B0aW9uczoge1xuICAgICAgICAgICAgICAgIG91dHB1dDoge31cbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBjb21tb25qc09wdGlvbnM6IHtcbiAgICAgICAgICAgICAgICBpbmNsdWRlOiBbL2dob3N0LywgL25vZGVfbW9kdWxlcy9dLFxuICAgICAgICAgICAgICAgIGR5bmFtaWNSZXF1aXJlUm9vdDogJy4uLy4uLycsXG4gICAgICAgICAgICAgICAgZHluYW1pY1JlcXVpcmVUYXJnZXRzOiBTVVBQT1JURURfTE9DQUxFUy5tYXAobG9jYWxlID0+IGAuLi8uLi9naG9zdC9pMThuL2xvY2FsZXMvJHtsb2NhbGV9L2NvbW1lbnRzLmpzb25gKVxuICAgICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICByZXNvbHZlOiB7XG4gICAgICAgICAgICAvLyBjb21tZW50cy11aSB1c2VzIFJlYWN0IDE3IHdoaWxlIHRoZSBtb25vcmVwbyBob2lzdHMgUmVhY3QgMTg7XG4gICAgICAgICAgICAvLyBkZWR1cGUgKyBhbGlhcyBlbnN1cmVzIGFsbCBkZXBzIChpbmNsdWRpbmcgQHRpcHRhcC9yZWFjdCkgdXNlXG4gICAgICAgICAgICAvLyB0aGUgc2FtZSBSZWFjdCAxNyBpbnN0YW5jZSBmcm9tIGNvbW1lbnRzLXVpJ3Mgbm9kZV9tb2R1bGVzXG4gICAgICAgICAgICBkZWR1cGU6IFsncmVhY3QnLCAncmVhY3QtZG9tJywgJ0B0cnlnaG9zdC9kZWJ1ZyddLFxuICAgICAgICAgICAgYWxpYXM6IHtcbiAgICAgICAgICAgICAgICAncmVhY3QnOiByZXNvbHZlKF9fZGlybmFtZSwgJ25vZGVfbW9kdWxlcy9yZWFjdCcpLFxuICAgICAgICAgICAgICAgICdyZWFjdC1kb20nOiByZXNvbHZlKF9fZGlybmFtZSwgJ25vZGVfbW9kdWxlcy9yZWFjdC1kb20nKVxuICAgICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICB0ZXN0OiB7XG4gICAgICAgICAgICBnbG9iYWxzOiB0cnVlLCAvLyByZXF1aXJlZCBmb3IgQHRlc3RpbmctbGlicmFyeS9qZXN0LWRvbSBleHRlbnNpb25zXG4gICAgICAgICAgICBlbnZpcm9ubWVudDogJ2pzZG9tJyxcbiAgICAgICAgICAgIHNldHVwRmlsZXM6ICcuL3NyYy9zZXR1cC10ZXN0cy50cycsXG4gICAgICAgICAgICBpbmNsdWRlOiBbJ3Rlc3QvdW5pdC8qKi8qLnRlc3Que2pzLGpzeCx0cyx0c3h9J10sXG4gICAgICAgICAgICB0ZXN0VGltZW91dDogcHJvY2Vzcy5lbnYuVElNRU9VVCA/IHBhcnNlSW50KHByb2Nlc3MuZW52LlRJTUVPVVQpIDogMTAwMDAsXG4gICAgICAgICAgICBzZXJ2ZXI6IHtcbiAgICAgICAgICAgICAgICBkZXBzOiB7XG4gICAgICAgICAgICAgICAgICAgIC8vIElubGluZSBhbGwgZGVwcyBzbyBWaXRlJ3MgcmVzb2x2ZS5hbGlhcyBhcHBsaWVzIHRvIHRoZWlyXG4gICAgICAgICAgICAgICAgICAgIC8vIFJlYWN0IGltcG9ydHMgKHByZXZlbnRzIGR1cGxpY2F0ZSBSZWFjdCAxNyBpbnN0YW5jZXMgd2hlblxuICAgICAgICAgICAgICAgICAgICAvLyB0aGUgbW9ub3JlcG8gaG9pc3RzIFJlYWN0IDE4KVxuICAgICAgICAgICAgICAgICAgICBpbmxpbmU6IFsvQHRpcHRhcC8sIC9AaGVhZGxlc3N1aS9dXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIC4uLihwcm9jZXNzLmVudi5DSSAmJiB7IC8vIGh0dHBzOi8vZ2l0aHViLmNvbS92aXRlc3QtZGV2L3ZpdGVzdC9pc3N1ZXMvMTY3NFxuICAgICAgICAgICAgICAgIG1pblRocmVhZHM6IDEsXG4gICAgICAgICAgICAgICAgbWF4VGhyZWFkczogMlxuICAgICAgICAgICAgfSlcbiAgICAgICAgfVxuICAgIH0pO1xufSk7XG4iLCAiY29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2Rpcm5hbWUgPSBcIi9Vc2Vycy9rb3Vkam9haG9sb3UvaW5rZ2F0ZS9hcHBzL2NvbW1lbnRzLXVpXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCIvVXNlcnMva291ZGpvYWhvbG91L2lua2dhdGUvYXBwcy9jb21tZW50cy11aS92aXRlLXBsdWdpbi1zdHJpcC1maW5nZXJwcmludGluZy50c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vVXNlcnMva291ZGpvYWhvbG91L2lua2dhdGUvYXBwcy9jb21tZW50cy11aS92aXRlLXBsdWdpbi1zdHJpcC1maW5nZXJwcmludGluZy50c1wiO2ltcG9ydCB0eXBlIHtQbHVnaW59IGZyb20gJ3ZpdGUnO1xuXG5pbnRlcmZhY2UgUmVwbGFjZW1lbnQge1xuICAgIHNlYXJjaDogc3RyaW5nO1xuICAgIHJlcGxhY2U6IHN0cmluZztcbiAgICBkZXNjcmlwdGlvbjogc3RyaW5nO1xufVxuXG5pbnRlcmZhY2UgUGF0dGVybkdyb3VwIHtcbiAgICBmaWxlUGF0dGVybjogUmVnRXhwO1xuICAgIHJlcGxhY2VtZW50czogUmVwbGFjZW1lbnRbXTtcbn1cblxuLyoqXG4gKiBWaXRlIHBsdWdpbiB0aGF0IHBhdGNoZXMgUHJvc2VNaXJyb3IgYW5kIHRpcHRhcCBicm93c2VyIGRldGVjdGlvbiB0byBhdm9pZFxuICogYWNjZXNzaW5nIGhpZ2gtZW50cm9weSBmaW5nZXJwcmludGluZyBBUElzIChuYXZpZ2F0b3IudmVuZG9yLFxuICogbmF2aWdhdG9yLnBsYXRmb3JtLCBuYXZpZ2F0b3IubWF4VG91Y2hQb2ludHMpLlxuICpcbiAqIER1Y2tEdWNrR28ncyBUcmFja2VyIFJhZGFyIGNsYXNzaWZpZXMgc2NyaXB0cyB0aGF0IGFjY2VzcyB0aGVzZSBBUElzIGFzXG4gKiBmaW5nZXJwcmludGluZyAoc2NvcmUgMyA9IG1heGltdW0pLiBTYWZhcmkncyBBZHZhbmNlZCBGaW5nZXJwcmludGluZ1xuICogUHJvdGVjdGlvbiAob24gYnkgZGVmYXVsdCBzaW5jZSBTYWZhcmkgMjYsIFNlcHQgMjAyNSkgdXNlcyB0aGlzIGRhdGEgdG9cbiAqIHJlc3RyaWN0IEFQSSBhY2Nlc3MgYW5kIHN0b3JhZ2UgZm9yIHNjcmlwdHMgZnJvbSBmbGFnZ2VkIGRvbWFpbnMgbGlrZVxuICogY2RuLmpzZGVsaXZyLm5ldC5cbiAqXG4gKiBUaGlzIHBsdWdpbiByZXBsYWNlcyB0aG9zZSBBUEkgYWNjZXNzZXMgd2l0aCBlcXVpdmFsZW50IGNoZWNrcyB1c2luZyBvbmx5XG4gKiBuYXZpZ2F0b3IudXNlckFnZW50LCB3aGljaCBoYXMgYSBtdWNoIGxvd2VyIGZpbmdlcnByaW50aW5nIHdlaWdodC5cbiAqXG4gKiBBZmZlY3RlZCBwYWNrYWdlczpcbiAqIC0gcHJvc2VtaXJyb3ItdmlldzogbmF2aWdhdG9yLnZlbmRvciwgbmF2aWdhdG9yLnBsYXRmb3JtLCBuYXZpZ2F0b3IubWF4VG91Y2hQb2ludHNcbiAqIC0gcHJvc2VtaXJyb3Ita2V5bWFwOiBuYXZpZ2F0b3IucGxhdGZvcm1cbiAqIC0gcHJvc2VtaXJyb3ItY29tbWFuZHM6IG5hdmlnYXRvci5wbGF0Zm9ybVxuICogLSBAdGlwdGFwL2NvcmU6IG5hdmlnYXRvci5wbGF0Zm9ybVxuICogLSB3M2Mta2V5bmFtZTogbmF2aWdhdG9yLnBsYXRmb3JtXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBzdHJpcEZpbmdlcnByaW50aW5nUGx1Z2luKCk6IFBsdWdpbiB7XG4gICAgY29uc3QgcGF0dGVybkdyb3VwczogUGF0dGVybkdyb3VwW10gPSBbXG4gICAgICAgIHtcbiAgICAgICAgICAgIGZpbGVQYXR0ZXJuOiAvcHJvc2VtaXJyb3Itdmlld1tcXFxcL11kaXN0W1xcXFwvXWluZGV4XFwuanMkLyxcbiAgICAgICAgICAgIHJlcGxhY2VtZW50czogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gU2FmYXJpIGRldGVjdGlvbjogbmF2LnZlbmRvciBcdTIxOTIgdXNlckFnZW50IGNoZWNrXG4gICAgICAgICAgICAgICAgICAgIC8vIE9yaWdpbmFsOiBjaGVja3MgaWYgdmVuZG9yIGlzIFwiQXBwbGUgQ29tcHV0ZXJcIlxuICAgICAgICAgICAgICAgICAgICAvLyBQYXRjaGVkOiBjaGVja3MgVUEgZm9yIFNhZmFyaSB3aXRob3V0IENocm9tZS9DaHJvbWl1bVxuICAgICAgICAgICAgICAgICAgICBzZWFyY2g6ICcvQXBwbGUgQ29tcHV0ZXIvLnRlc3QobmF2LnZlbmRvciknLFxuICAgICAgICAgICAgICAgICAgICByZXBsYWNlOiAnL1NhZmFyaVxcXFwvLy50ZXN0KGFnZW50KSAmJiAhL0Nocm9tZVxcXFwvLy50ZXN0KGFnZW50KSAmJiAhL0Nocm9taXVtXFxcXC8vLnRlc3QoYWdlbnQpJyxcbiAgICAgICAgICAgICAgICAgICAgZGVzY3JpcHRpb246ICdwcm9zZW1pcnJvci12aWV3OiBzYWZhcmkgZGV0ZWN0aW9uIChuYXYudmVuZG9yKSdcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gaU9TIGRldGVjdGlvbjogcmVtb3ZlIG5hdi5tYXhUb3VjaFBvaW50cyBmYWxsYmFja1xuICAgICAgICAgICAgICAgICAgICAvLyBPcmlnaW5hbDogZGV0ZWN0cyBpUGFkT1MgdmlhIG1heFRvdWNoUG9pbnRzID4gMlxuICAgICAgICAgICAgICAgICAgICAvLyBQYXRjaGVkOiByZWxpZXMgb24gTW9iaWxlL3h4eCBpbiBVQSBvbmx5XG4gICAgICAgICAgICAgICAgICAgIC8vIFRyYWRlLW9mZjogaVBhZE9TIDEzKyBzZW5kcyBkZXNrdG9wIE1hYyBVQSwgc28gaXQgd29uJ3RcbiAgICAgICAgICAgICAgICAgICAgLy8gYmUgZGV0ZWN0ZWQgYXMgaU9TLiBUaGlzIGlzIGFjY2VwdGFibGUgXHUyMDE0IGlQYWQgd29ya3MgZmluZVxuICAgICAgICAgICAgICAgICAgICAvLyB3aXRoIGRlc2t0b3AgTWFjIGVkaXRvciBoYW5kbGluZy5cbiAgICAgICAgICAgICAgICAgICAgc2VhcmNoOiAnIHx8ICEhbmF2ICYmIG5hdi5tYXhUb3VjaFBvaW50cyA+IDInLFxuICAgICAgICAgICAgICAgICAgICByZXBsYWNlOiAnJyxcbiAgICAgICAgICAgICAgICAgICAgZGVzY3JpcHRpb246ICdwcm9zZW1pcnJvci12aWV3OiBpT1MgZGV0ZWN0aW9uIChuYXYubWF4VG91Y2hQb2ludHMpJ1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICAvLyBNYWMgZGV0ZWN0aW9uOiBuYXYucGxhdGZvcm0gXHUyMTkyIHVzZXJBZ2VudCBjaGVja1xuICAgICAgICAgICAgICAgICAgICBzZWFyY2g6ICduYXYgPyAvTWFjLy50ZXN0KG5hdi5wbGF0Zm9ybSkgOiBmYWxzZScsXG4gICAgICAgICAgICAgICAgICAgIHJlcGxhY2U6ICcvTWFjaW50b3NoLy50ZXN0KGFnZW50KScsXG4gICAgICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAncHJvc2VtaXJyb3ItdmlldzogbWFjIGRldGVjdGlvbiAobmF2LnBsYXRmb3JtKSdcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gV2luZG93cyBkZXRlY3Rpb246IG5hdi5wbGF0Zm9ybSBcdTIxOTIgdXNlckFnZW50IGNoZWNrXG4gICAgICAgICAgICAgICAgICAgIHNlYXJjaDogJ25hdiA/IC9XaW4vLnRlc3QobmF2LnBsYXRmb3JtKSA6IGZhbHNlJyxcbiAgICAgICAgICAgICAgICAgICAgcmVwbGFjZTogJy9XaW5kb3dzLy50ZXN0KGFnZW50KScsXG4gICAgICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAncHJvc2VtaXJyb3Itdmlldzogd2luZG93cyBkZXRlY3Rpb24gKG5hdi5wbGF0Zm9ybSknXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgICBmaWxlUGF0dGVybjogL3Byb3NlbWlycm9yLWtleW1hcFtcXFxcL11kaXN0W1xcXFwvXWluZGV4XFwuanMkLyxcbiAgICAgICAgICAgIHJlcGxhY2VtZW50czogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgc2VhcmNoOiAnL01hY3xpUChob25lfFtvYV1kKS8udGVzdChuYXZpZ2F0b3IucGxhdGZvcm0pJyxcbiAgICAgICAgICAgICAgICAgICAgcmVwbGFjZTogJy9NYWNpbnRvc2h8aVBob25lfGlQYWR8aVBvZC8udGVzdChuYXZpZ2F0b3IudXNlckFnZW50KScsXG4gICAgICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAncHJvc2VtaXJyb3Ita2V5bWFwOiBtYWMvaU9TIGRldGVjdGlvbiAobmF2aWdhdG9yLnBsYXRmb3JtKSdcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICAgIGZpbGVQYXR0ZXJuOiAvcHJvc2VtaXJyb3ItY29tbWFuZHNbXFxcXC9dZGlzdFtcXFxcL11pbmRleFxcLmpzJC8sXG4gICAgICAgICAgICByZXBsYWNlbWVudHM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHNlYXJjaDogJy9NYWN8aVAoaG9uZXxbb2FdZCkvLnRlc3QobmF2aWdhdG9yLnBsYXRmb3JtKScsXG4gICAgICAgICAgICAgICAgICAgIHJlcGxhY2U6ICcvTWFjaW50b3NofGlQaG9uZXxpUGFkfGlQb2QvLnRlc3QobmF2aWdhdG9yLnVzZXJBZ2VudCknLFxuICAgICAgICAgICAgICAgICAgICBkZXNjcmlwdGlvbjogJ3Byb3NlbWlycm9yLWNvbW1hbmRzOiBtYWMvaU9TIGRldGVjdGlvbiAobmF2aWdhdG9yLnBsYXRmb3JtKSdcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICAgIGZpbGVQYXR0ZXJuOiAvdzNjLWtleW5hbWVbXFxcXC9daW5kZXhcXC5qcyQvLFxuICAgICAgICAgICAgcmVwbGFjZW1lbnRzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICBzZWFyY2g6ICcvTWFjLy50ZXN0KG5hdmlnYXRvci5wbGF0Zm9ybSknLFxuICAgICAgICAgICAgICAgICAgICByZXBsYWNlOiAnL01hY2ludG9zaC8udGVzdChuYXZpZ2F0b3IudXNlckFnZW50KScsXG4gICAgICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAndzNjLWtleW5hbWU6IG1hYyBkZXRlY3Rpb24gKG5hdmlnYXRvci5wbGF0Zm9ybSknXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgICBmaWxlUGF0dGVybjogL0B0aXB0YXBbXFxcXC9dY29yZVtcXFxcL11kaXN0W1xcXFwvXWluZGV4XFwuanMkLyxcbiAgICAgICAgICAgIHJlcGxhY2VtZW50czogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gaXNBbmRyb2lkOiByZW1vdmUgbmF2aWdhdG9yLnBsYXRmb3JtID09PSAnQW5kcm9pZCcgY2hlY2ssXG4gICAgICAgICAgICAgICAgICAgIC8vIGtlZXAgdGhlIHVzZXJBZ2VudCBmYWxsYmFjayB3aGljaCBhbHJlYWR5IGhhbmRsZXMgdGhpc1xuICAgICAgICAgICAgICAgICAgICBzZWFyY2g6ICduYXZpZ2F0b3IucGxhdGZvcm0gPT09IFxcJ0FuZHJvaWRcXCcgfHwgJyxcbiAgICAgICAgICAgICAgICAgICAgcmVwbGFjZTogJycsXG4gICAgICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAnQHRpcHRhcC9jb3JlOiBpc0FuZHJvaWQgKG5hdmlnYXRvci5wbGF0Zm9ybSknXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIC8vIGlzaU9TOiByZXBsYWNlIG5hdmlnYXRvci5wbGF0Zm9ybSBhcnJheSBjaGVjayB3aXRoIFVBXG4gICAgICAgICAgICAgICAgICAgIC8vIFRoZSBhcnJheSBbJ2lQYWQgU2ltdWxhdG9yJywgJ2lQaG9uZSBTaW11bGF0b3InLCAuLi5dIGlzXG4gICAgICAgICAgICAgICAgICAgIC8vIHN0aWxsIHByZXNlbnQgYnV0IC5pbmNsdWRlcygpIG9uIGl0IGJlY29tZXMgYSBuby1vcC5cbiAgICAgICAgICAgICAgICAgICAgLy8gVGhlIFVBIGNoZWNrIGNhdGNoZXMgcmVhbCBpUGhvbmUvaVBvZCBkZXZpY2VzLlxuICAgICAgICAgICAgICAgICAgICAvLyBpUGFkT1MgMTMrIGlzIGhhbmRsZWQgYnkgdGhlIG5leHQgbGluZSBpbiB0aXB0YXA6XG4gICAgICAgICAgICAgICAgICAgIC8vICAgbmF2aWdhdG9yLnVzZXJBZ2VudC5pbmNsdWRlcygnTWFjJykgJiYgJ29udG91Y2hlbmQnIGluIGRvY3VtZW50XG4gICAgICAgICAgICAgICAgICAgIHNlYXJjaDogJ10uaW5jbHVkZXMobmF2aWdhdG9yLnBsYXRmb3JtKScsXG4gICAgICAgICAgICAgICAgICAgIHJlcGxhY2U6ICddLmxlbmd0aCA9PT0gMCB8fCAvaVBob25lfGlQb2QvLnRlc3QobmF2aWdhdG9yLnVzZXJBZ2VudCknLFxuICAgICAgICAgICAgICAgICAgICBkZXNjcmlwdGlvbjogJ0B0aXB0YXAvY29yZTogaXNpT1MgKG5hdmlnYXRvci5wbGF0Zm9ybSknXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIC8vIGlzTWFjT1M6IHJlcGxhY2UgbmF2aWdhdG9yLnBsYXRmb3JtIHdpdGggdXNlckFnZW50XG4gICAgICAgICAgICAgICAgICAgIHNlYXJjaDogJy9NYWMvLnRlc3QobmF2aWdhdG9yLnBsYXRmb3JtKScsXG4gICAgICAgICAgICAgICAgICAgIHJlcGxhY2U6ICcvTWFjaW50b3NoLy50ZXN0KG5hdmlnYXRvci51c2VyQWdlbnQpJyxcbiAgICAgICAgICAgICAgICAgICAgZGVzY3JpcHRpb246ICdAdGlwdGFwL2NvcmU6IGlzTWFjT1MgKG5hdmlnYXRvci5wbGF0Zm9ybSknXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICB9XG4gICAgXTtcblxuICAgIGNvbnN0IGFwcGxpZWRSZXBsYWNlbWVudHMgPSBuZXcgTWFwPHN0cmluZywgU2V0PHN0cmluZz4+KCk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgICBuYW1lOiAnc3RyaXAtZmluZ2VycHJpbnRpbmcnLFxuICAgICAgICBlbmZvcmNlOiAncHJlJyxcblxuICAgICAgICBidWlsZFN0YXJ0KCkge1xuICAgICAgICAgICAgYXBwbGllZFJlcGxhY2VtZW50cy5jbGVhcigpO1xuICAgICAgICB9LFxuXG4gICAgICAgIHRyYW5zZm9ybShjb2RlOiBzdHJpbmcsIGlkOiBzdHJpbmcpIHtcbiAgICAgICAgICAgIGNvbnN0IG5vcm1hbGl6ZWRJZCA9IGlkLnJlcGxhY2UoL1xcXFwvZywgJy8nKTtcblxuICAgICAgICAgICAgY29uc3QgZ3JvdXAgPSBwYXR0ZXJuR3JvdXBzLmZpbmQoZyA9PiBnLmZpbGVQYXR0ZXJuLnRlc3Qobm9ybWFsaXplZElkKSk7XG4gICAgICAgICAgICBpZiAoIWdyb3VwKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGxldCB0cmFuc2Zvcm1lZCA9IGNvZGU7XG4gICAgICAgICAgICBsZXQgaGFzQ2hhbmdlcyA9IGZhbHNlO1xuXG4gICAgICAgICAgICBmb3IgKGNvbnN0IHJlcGxhY2VtZW50IG9mIGdyb3VwLnJlcGxhY2VtZW50cykge1xuICAgICAgICAgICAgICAgIGlmICh0cmFuc2Zvcm1lZC5pbmNsdWRlcyhyZXBsYWNlbWVudC5zZWFyY2gpKSB7XG4gICAgICAgICAgICAgICAgICAgIHRyYW5zZm9ybWVkID0gdHJhbnNmb3JtZWQucmVwbGFjZUFsbChyZXBsYWNlbWVudC5zZWFyY2gsIHJlcGxhY2VtZW50LnJlcGxhY2UpO1xuICAgICAgICAgICAgICAgICAgICBoYXNDaGFuZ2VzID0gdHJ1ZTtcblxuICAgICAgICAgICAgICAgICAgICBpZiAoIWFwcGxpZWRSZXBsYWNlbWVudHMuaGFzKG5vcm1hbGl6ZWRJZCkpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGFwcGxpZWRSZXBsYWNlbWVudHMuc2V0KG5vcm1hbGl6ZWRJZCwgbmV3IFNldCgpKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICBhcHBsaWVkUmVwbGFjZW1lbnRzLmdldChub3JtYWxpemVkSWQpIS5hZGQocmVwbGFjZW1lbnQuZGVzY3JpcHRpb24pO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgaWYgKGhhc0NoYW5nZXMpIHtcbiAgICAgICAgICAgICAgICByZXR1cm4ge2NvZGU6IHRyYW5zZm9ybWVkLCBtYXA6IG51bGx9O1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfSxcblxuICAgICAgICBidWlsZEVuZCgpIHtcbiAgICAgICAgICAgIGNvbnN0IGFsbERlc2NyaXB0aW9ucyA9IHBhdHRlcm5Hcm91cHMuZmxhdE1hcChnID0+IGcucmVwbGFjZW1lbnRzLm1hcChyID0+IHIuZGVzY3JpcHRpb24pKTtcbiAgICAgICAgICAgIGNvbnN0IGFwcGxpZWQgPSBuZXcgU2V0KFxuICAgICAgICAgICAgICAgIFsuLi5hcHBsaWVkUmVwbGFjZW1lbnRzLnZhbHVlcygpXS5mbGF0TWFwKHMgPT4gWy4uLnNdKVxuICAgICAgICAgICAgKTtcblxuICAgICAgICAgICAgY29uc3QgbWlzc2luZyA9IGFsbERlc2NyaXB0aW9ucy5maWx0ZXIoZCA9PiAhYXBwbGllZC5oYXMoZCkpO1xuXG4gICAgICAgICAgICBpZiAobWlzc2luZy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgdGhpcy53YXJuKFxuICAgICAgICAgICAgICAgICAgICBgc3RyaXAtZmluZ2VycHJpbnRpbmc6ICR7bWlzc2luZy5sZW5ndGh9IHJlcGxhY2VtZW50KHMpIGRpZCBub3QgbWF0Y2guIGAgK1xuICAgICAgICAgICAgICAgICAgICBgRGVwZW5kZW5jaWVzIG1heSBoYXZlIGJlZW4gdXBkYXRlZC4gVW5tYXRjaGVkOlxcbmAgK1xuICAgICAgICAgICAgICAgICAgICBtaXNzaW5nLm1hcChkID0+IGAgIC0gJHtkfWApLmpvaW4oJ1xcbicpXG4gICAgICAgICAgICAgICAgKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgIH07XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUE7QUFBQSxFQUNFLE1BQVE7QUFBQSxFQUNSLFNBQVc7QUFBQSxFQUNYLFNBQVc7QUFBQSxFQUNYLFlBQWM7QUFBQSxFQUNkLFFBQVU7QUFBQSxFQUNWLE9BQVM7QUFBQSxFQUNULE9BQVM7QUFBQSxJQUNQO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxFQUNGO0FBQUEsRUFDQSxlQUFpQjtBQUFBLElBQ2YsUUFBVTtBQUFBLElBQ1YsVUFBWTtBQUFBLEVBQ2Q7QUFBQSxFQUNBLFNBQVc7QUFBQSxJQUNULEtBQU87QUFBQSxJQUNQLFlBQVk7QUFBQSxJQUNaLE9BQVM7QUFBQSxJQUNULGVBQWU7QUFBQSxJQUNmLFNBQVc7QUFBQSxJQUNYLE1BQVE7QUFBQSxJQUNSLGFBQWE7QUFBQSxJQUNiLFlBQVk7QUFBQSxJQUNaLGVBQWU7QUFBQSxJQUNmLGlCQUFpQjtBQUFBLElBQ2pCLE1BQVE7QUFBQSxJQUNSLFNBQVc7QUFBQSxJQUNYLE1BQVE7QUFBQSxJQUNSLGdCQUFrQjtBQUFBLEVBQ3BCO0FBQUEsRUFDQSxjQUFnQjtBQUFBLElBQ2QsWUFBYztBQUFBLE1BQ1o7QUFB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VjtBQUFBLElBQ0EsUUFBUTtBQUFBLE1BQ0osTUFBTTtBQUFBLElBQ1Y7QUFBQSxJQUNBLE9BQU87QUFBQSxNQUNILHNCQUFzQjtBQUFBLE1BQ3RCLFFBQVEsUUFBUSxrQ0FBVyxLQUFLO0FBQUEsTUFDaEMsYUFBYTtBQUFBLE1BQ2IsUUFBUTtBQUFBLE1BQ1IsV0FBVztBQUFBLE1BQ1gsY0FBYztBQUFBLE1BQ2QsS0FBSztBQUFBLFFBQ0QsT0FBTyxRQUFRLGtDQUFXLGVBQWU7QUFBQSxRQUN6QyxTQUFTLENBQUMsS0FBSztBQUFBLFFBQ2YsTUFBTSxnQkFBSTtBQUFBLFFBQ1YsU0FBUyxRQUFRO0FBQ2IsY0FBSSxXQUFXLE9BQU87QUFDbEIsbUJBQU8sR0FBRyxjQUFjO0FBQUEsVUFDNUI7QUFFQSxpQkFBTyxHQUFHLGNBQWM7QUFBQSxRQUM1QjtBQUFBLE1BQ0o7QUFBQSxNQUNBLGVBQWU7QUFBQSxRQUNYLFFBQVEsQ0FBQztBQUFBLE1BQ2I7QUFBQSxNQUNBLGlCQUFpQjtBQUFBLFFBQ2IsU0FBUyxDQUFDLFNBQVMsY0FBYztBQUFBLFFBQ2pDLG9CQUFvQjtBQUFBLFFBQ3BCLHVCQUF1QixrQkFBa0IsSUFBSSxZQUFVLDRCQUE0QixNQUFNLGdCQUFnQjtBQUFBLE1BQzdHO0FBQUEsSUFDSjtBQUFBLElBQ0EsU0FBUztBQUFBO0FBQUE7QUFBQTtBQUFBLE1BSUwsUUFBUSxDQUFDLFNBQVMsYUFBYSxpQkFBaUI7QUFBQSxNQUNoRCxPQUFPO0FBQUEsUUFDSCxTQUFTLFFBQVEsa0NBQVcsb0JBQW9CO0FBQUEsUUFDaEQsYUFBYSxRQUFRLGtDQUFXLHdCQUF3QjtBQUFBLE1BQzVEO0FBQUEsSUFDSjtBQUFBLElBQ0EsTUFBTTtBQUFBLE1BQ0YsU0FBUztBQUFBO0FBQUEsTUFDVCxhQUFhO0FBQUEsTUFDYixZQUFZO0FBQUEsTUFDWixTQUFTLENBQUMscUNBQXFDO0FBQUEsTUFDL0MsYUFBYSxRQUFRLElBQUksVUFBVSxTQUFTLFFBQVEsSUFBSSxPQUFPLElBQUk7QUFBQSxNQUNuRSxRQUFRO0FBQUEsUUFDSixNQUFNO0FBQUE7QUFBQTtBQUFBO0FBQUEsVUFJRixRQUFRLENBQUMsV0FBVyxhQUFhO0FBQUEsUUFDckM7QUFBQSxNQUNKO0FBQUEsTUFDQSxHQUFJLFFBQVEsSUFBSSxNQUFNO0FBQUE7QUFBQSxRQUNsQixZQUFZO0FBQUEsUUFDWixZQUFZO0FBQUEsTUFDaEI7QUFBQSxJQUNKO0FBQUEsRUFDSixDQUFDO0FBQ0w7IiwKICAibmFtZXMiOiBbXQp9Cg==
