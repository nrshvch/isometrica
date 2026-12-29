/**
 * The lab built to be put up (npm run build:lab): every page into lab/dist.
 * Deployed by .github/workflows/isometrica.yml (wrangler.jsonc).
 * See isometrica/.claude/skills/lab/SKILL.md (Build and deploy).
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

var here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  //relative, so the pages work wherever they are put up
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: path.join(here, "index.html"),
        sounds: path.join(here, "sounds.html"),
        music: path.join(here, "music.html"),
        doppler: path.join(here, "doppler.html"),
        traffic: path.join(here, "traffic.html"),
        woods: path.join(here, "woods.html"),
        "3d": path.join(here, "3d.html"),
        contract: path.join(here, "contract.html"),
        ground: path.join(here, "ground.html"),
        models: path.join(here, "models.html"),
      },
    },
  },
  //the workers import the generators as modules
  worker: {
    format: "es",
  },
});
