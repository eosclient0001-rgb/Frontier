//============================================================================================================================================
//                                                                 BUILD.MJS
//============================================================================================================================================
// 🧩 Bundles the Building Generator into one standalone index.html (React, lucide icons, the shared three.js vendor copy, the Project
// Zero editor sheet). DM Sans comes from the font files when present, otherwise from the @font-face rules inside the editor's own build.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const Folder = path.dirname(fileURLToPath(import.meta.url));
const Frontier = path.resolve(Folder, "../..");
const Editor = path.resolve(Folder, "../ProjectZeroEditor");
const Require = createRequire(path.join(Editor, "package.json"));
const { build } = Require("esbuild");
const Shared = (Name) => path.join(Editor, "node_modules", Name);

function ResolveFonts()
{
  const Directory = path.join(Frontier, "EngineContent/Fonts/SunReference");
  if (fs.existsSync(path.join(Directory, "DMSans-Light.ttf")))
  {
    return ["Light", "Regular"].map((Weight, Index) =>
      `@font-face{font-family:'DM Sans';font-style:normal;font-weight:${Index ? 400 : 300};font-display:swap;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(Directory, "DMSans-" + Weight + ".ttf")).toString("base64")}) format('truetype')}`).join("\n");
  }
  const Built = fs.readFileSync(path.join(Editor, "index.html"), "utf8");
  return (Built.match(/@font-face\{font-family:'DM Sans'[^}]*\}/g) || []).join("\n");
}

const Output = await build({
  alias: { react: Shared("react"), "react-dom": Shared("react-dom"), "lucide-react": Shared("lucide-react") },
  entryPoints: [path.join(Folder, "Workspace.jsx")],
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  outdir: Folder,
  nodePaths: [path.join(Editor, "node_modules")],
  define: { "process.env.NODE_ENV": '"production"' },
  target: ["chrome110", "firefox115", "safari16"],
  logLevel: "warning",
});
const Bundle = Output.outputFiles.find((File) => File.path.endsWith(".js")).text;
const Style = Output.outputFiles.find((File) => File.path.endsWith(".css")).text;
const Fonts = ResolveFonts();
fs.writeFileSync(
  path.join(Folder, "index.html"),
  `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Frontier Building Generator — residential, shop, office and city buildings in the Project Zero editor layout."><title>Frontier — Building Generator</title><style>${Fonts}\n${Style}</style></head><body><div id="Editor"></div><script>${Bundle.replaceAll("</script", "<\\/script")}</script></body></html>\n`,
);
console.log(`Built index.html (${(fs.statSync(path.join(Folder, "index.html")).size / 1024 / 1024).toFixed(2)} MiB, fonts ${Fonts ? "embedded" : "missing"}).`);
