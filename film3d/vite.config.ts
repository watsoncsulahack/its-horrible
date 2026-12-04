import { defineConfig } from "vite";
// Built into the served static folder of the main checkout (public/three),
// deliberately not dist/build/out. Hashed asset names + ?v= on scene files.
export default defineConfig({
  root: __dirname,
  // On Vercel the app is served at the site root; locally it lives under /three/ of the demo server.
  base: process.env.VERCEL ? "/" : "/three/",
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  server: { fs: { allow: [".."] } },
  build: {
    outDir: process.env.VERCEL ? "dist" : process.env.FILM3D_OUT || "/workspace/its-horrible/public/three",
    emptyOutDir: true,
    target: "es2020",
    chunkSizeWarningLimit: 1200,
  },
});
