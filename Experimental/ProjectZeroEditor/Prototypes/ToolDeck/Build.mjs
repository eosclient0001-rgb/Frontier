//============================================================================================================================================
//                                                                 BUILD.MJS
//============================================================================================================================================
// 🧩 Bundles the tool deck preview into one standalone ToolDeck.html (React and lucide from the Project Zero editor's node_modules, DM
// Sans embedded from the editor's own build). Thumbnails (Thumbnails/*.webp and the editor's Images/) are inlined as data URLs.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const Folder = path.dirname(fileURLToPath(import.meta.url));
const Editor = path.resolve(Folder, "../..");
const Require = createRequire(path.join(Editor, "package.json"));
const { build } = Require("esbuild");
const Shared = (Name) => path.join(Editor, "node_modules", Name);

const Output = await build({
  alias: { react: Shared("react"), "react-dom": Shared("react-dom"), "lucide-react": Shared("lucide-react") },
  entryPoints: [path.join(Folder, "Preview.jsx")],
  bundle: true,
  loader: { ".png": "dataurl", ".webp": "dataurl", ".svg": "dataurl", ".woff2": "dataurl" },
  write: false,
  minify: true,
  format: "iife",
  outdir: Folder,
  define: { "process.env.NODE_ENV": '"production"' },
  target: ["chrome111", "firefox128", "safari16.4"],
  logLevel: "warning",
});
const Bundle = Output.outputFiles.find((File) => File.path.endsWith(".js")).text;
const Style = Output.outputFiles.find((File) => File.path.endsWith(".css")).text;
const Fonts = (fs.readFileSync(path.join(Editor, "index.html"), "utf8").match(/@font-face\{font-family:'DM Sans'[^}]*\}/g) || []).join("\n");
const Page = path.join(Folder, "ToolDeck.html");
fs.writeFileSync(
  Page,
  `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Frontier — Tool deck prototype</title><style>${Fonts}\n${Style}</style></head><body><div id="Preview"></div><script>${Bundle.replaceAll("</script", "<\\/script")}</script></body></html>\n`,
);
console.log(`Built ToolDeck.html (${(fs.statSync(Page).size / 1024).toFixed(0)} KiB, fonts ${Fonts ? "embedded" : "missing"}).`);
