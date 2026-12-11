import { defineConfig } from "vite";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const OFFLINE_LIST = "offline-files.json";

// Ghi dist/offline-files.json: mọi file của bản build kèm tổng dung lượng, để nút "Download for offline play"
// (src/platform/offline/offline-download.js) tải hết về máy. index.html và sw.js do service worker tự lo nên bỏ ra.
function offlineFileList() {
  let outDir = "";
  return {
    name: "offline-file-list",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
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
