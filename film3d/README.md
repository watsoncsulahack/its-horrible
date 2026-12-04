# film3d — "It's Horrible" interactive Three.js scene

Vite + Three.js app. Shared media and scene images live in the repo-root `public/` folder.

## Local
- `npm install`
- `npx vite build` writes to the demo server's `public/three/` folder (served under `/three/`)
- `npm run dev` starts a dev server

## Deploy (Vercel)
1. In Vercel, import the GitHub repo `watsoncsulahack/its-horrible`.
2. Production branch: `three-integrated`.
3. Root Directory: `film3d` (keep "Include files outside the root directory" on, which is the default).
4. Everything else comes from `film3d/vercel.json`: framework Vite, `npm run build:vercel`, output `dist`.
   When `VERCEL` is set the Vite base is `/`, so the app serves at the site root.
   The build copies `../public/media` and `../public/scenes` into `dist/`.
