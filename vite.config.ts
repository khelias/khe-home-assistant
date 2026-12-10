import { defineConfig, type Plugin } from 'vite';

// The two files card/build.mjs builds into house3d/, each a fixed name and one file, since a chunk
// loaded without the card's ?v= could stay stale in HA's cache:
//   --mode card    house3d-card.js, the element, without three.js
//   --mode engine  house3d.js, @khelias/house3d's runtime with three.js, loaded by the card

// three's KTX2Loader names its transcoder by `new URL(..., import.meta.url)`, which Vite would
// inline as base64 (some 700 kB). The engine always sets the transcoder path to the assets'
// basis/ folder, so the defaults only need to name that folder.
function transcoderBesideAssets(): Plugin {
  return {
    name: 'house3d:transcoder-beside-assets',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/three/examples/jsm/loaders/KTX2Loader.js')) return null;
      const out = code.replace(/new URL\( '\.\.\/libs\/basis\/(basis_transcoder\.(?:wasm|js))', import\.meta\.url \)/g,
        "new URL( /* @vite-ignore */ './assets/basis/$1', import.meta.url )");
      if (out === code) this.error('KTX2Loader.js no longer names its transcoder as vite.config.ts expects');
      return { code: out, map: null };
    },
  };
}

const ENTRIES: Record<string, { input: string; file: string }> = {
  card: { input: 'card/src/house3d-card.ts', file: 'house3d-card.js' },
  engine: { input: 'card/src/engine.ts', file: 'house3d.js' },
};

export default defineConfig(({ mode }) => {
  const entry = ENTRIES[mode];
  if (!entry) throw new Error(`vite.config.ts builds --mode card or --mode engine, not ${mode}: run \`npm run build\``);
  return {
    publicDir: false,
    plugins: [transcoderBesideAssets()],
    define: { __HOUSE3D_VERSION__: JSON.stringify(process.env['HOUSE3D_VERSION'] ?? 'dev') },
    build: {
      outDir: 'house3d',
      emptyOutDir: false,
      target: 'es2022',
      modulePreload: false,
      sourcemap: false,
      chunkSizeWarningLimit: 2000,
      rolldownOptions: {
        input: entry.input,
        // the engine's exports are the card's imports, so none may be dropped
        preserveEntrySignatures: 'strict',
        output: { format: 'es', entryFileNames: entry.file, codeSplitting: false },
      },
    },
  };
});
