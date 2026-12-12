

- The global `Buffer` in `src/main.tsx` comes from `safe-buffer`, never a direct `"buffer"` import: the preview dev server treats `buffer*` specifiers in app code as an empty Node built-in, which breaks the Solana libraries at startup.
