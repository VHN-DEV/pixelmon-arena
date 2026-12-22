import { defineConfig } from "vite";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pixelmonBattleFilesOffWeb, prunePixelmonBattleFiles, pruneSpeciesAssets } from "./tools/web-assets.mjs";

const OFFLINE_LIST = "offline-files.json";

// Ghi dist/offline-files.json: mọi file của bản build kèm tổng dung lượng, để nút "Download for offline play"
// (src/platform/offline/offline-download.js) tải hết về máy. index.html và sw.js do service worker tự lo nên bỏ ra.
// Bản web (vite build --mode web, Cloudflare): trước khi lập danh sách, bỏ ảnh của loài ngoài src/data/pokemon/web-roster.json,
// cả trong pb/ của engine trận mới, cho vừa giới hạn file của gói Free (tools/web-assets.mjs); bản APK (vite build) mang đủ.
function offlineFileList() {
  let outDir = "", root = "", isWeb = false;
  return {
    name: "offline-file-list",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      root = config.root;
      isWeb = config.mode === "web";
    },
    closeBundle() {
      if (isWeb) {
        const kept = JSON.parse(readFileSync(resolve(root, "src/data/pokemon/web-roster.json"), "utf8"));
        console.log(`web build: removed ${pruneSpeciesAssets(join(outDir, "assets"), kept)} images of species not on the web`);
        if (existsSync(join(outDir, "pb"))) {
          console.log(`web build: removed ${prunePixelmonBattleFiles(join(outDir, "pb"), pixelmonBattleFilesOffWeb())} battle engine files of species not on the web`);
        }
      }
      const skipped = new Set(["index.html", "sw.js", OFFLINE_LIST]);
      const files = [];
      let totalBytes = 0;
      const collect = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const path = join(dir, entry.name);
          if (entry.isDirectory()) { collect(path); continue; }
          const file = relative(outDir, path).split(sep).join("/");
          if (skipped.has(file)) continue;
          files.push(file);
          totalBytes += statSync(path).size;
        }
      };
      collect(outDir);
      writeFileSync(join(outDir, OFFLINE_LIST), JSON.stringify({ totalBytes, files }));
    },
  };
}

export default defineConfig({
  base: "./",

  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },

  build: {
    cssCodeSplit: false,
  },

  plugins: [offlineFileList()],
});
