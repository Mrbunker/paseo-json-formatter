import { defineConfig } from "vite";

export default defineConfig({
  base: "/paseo-json-formatter/",
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: /^@getpaseo\/plugin\/client\/ui$/, replacement: new URL("./web/ui.tsx", import.meta.url).pathname },
      { find: /^@getpaseo\/plugin\/client$/, replacement: new URL("./web/runtime.tsx", import.meta.url).pathname },
    ],
  },
});
