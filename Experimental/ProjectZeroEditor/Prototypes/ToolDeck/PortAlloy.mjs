//============================================================================================================================================
//                                                               PORTALLOY.MJS
//============================================================================================================================================
// 🧩 Ports Alloy's dock styling into the tool deck as is. Reads the stylesheet that Alloy's own Vite build
// writes, keeps every rule whose classes all belong to the docks the deck reuses (layer stack, layer inspector, history, the baking
// dock's blocks, readouts and check rows), keeps the global resets those docks rely on, and writes AlloyDocks.css with:
//   • every rule scoped to the dock wrappers (.alloy-themed), so nothing leaks into the deck or the viewport;
//   • the theme's :root and workspace variables and inherited type settings moved onto .alloy-themed;
//   • class, attribute and variable names that use words from Documentation/BannedWordsVocabulary.md renamed (Renames below).
// Declarations themselves are copied untouched. Usage (after building Alloy into /tmp/tsbuild):
//   cd Experimental/TextureStudio && node_modules/.bin/vite build --outDir /tmp/tsbuild --emptyOutDir
//   cd Experimental/ProjectZeroEditor/Prototypes/ToolDeck && node PortAlloy.mjs /tmp/tsbuild/assets/index-*.css

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const Folder = path.dirname(fileURLToPath(import.meta.url));
const Require = createRequire(path.join(Folder, "../../package.json"));
const PostCss = Require("postcss");

const Source = process.argv[2];
if (!Source) { console.error("Give the built Alloy stylesheet."); process.exit(1); }

// Alloy's own class names for the docks the deck renders (taken from their markup), plus the classes they switch on and off.
const Used = new Set(`
  layer-stack-panel tp-dock tp-layers-dock studio-dock-tab tp-tab-strip tp-document-tab tp-pane-heading tp-round-icon tp-new-folder
  tp-layer-stats tp-status-disc tp-layer-search tp-layer-order tp-layer-list tp-layer-group tp-layer-row tp-layer-drag tp-disclosure
  tp-layer-select tp-layer-thumbnail tp-empty-texture tp-kind-icon tp-layer-eye tp-layer-lock tp-bottom-drop tp-layer-actions tp-mask-tool
  tp-system-base tp-system-white tp-pane-footer tp-dock-divider
  tp-inspector-dock tp-inspector-tabs tp-inspector-content tp-inspector-scroll tp-inspector-trail tp-inspector-identity tp-identity-icon
  tp-inspector-status tp-visibility-pill tp-lock-pill tp-section-label tp-property-card tp-name-field tp-field-row tp-shared-controls
  slider-field field-label slider-value range-input tp-card-note tp-source-card tp-source-summary tp-stage-note tp-inspector-footer
  tp-little-dot color-control color-field base-color-swatch muted-label channel-mode
  tp-history-scroll tp-history-heading tp-history-actions tp-history-preview tp-history-stroke-empty tp-history-filter tp-history-timeline
  tp-history-entry tp-history-entry-icon tp-history-entry-label tp-history-footer
  bk-dock bk-card bk-mesh-stat bk-target-list bk-check-field bk-mode-switch bk-note bk-field bk-section-caption
`.trim().split(/\s+/));
const Switched = new Set("active selected muted warm cool current locked hidden-row drop-target drop-before drop-after drop-inside is-layer-dragging collapsed".split(" "));
const Around = new Set(["app", "studio-themed", "studio-material", "tp-studio"]);
const Allowed = (Token) => Used.has(Token) || Switched.has(Token) || Around.has(Token) || /^tp-kind-[a-z]+$/.test(Token);
// Tag-only rules (global resets) the docks inherit in Alloy.
const Resets = new Set(["*", "button", "input", "select", "a", "button:disabled", "option", "h1", "h2", "h3", "h4", "p", "svg", "button:hover", "::selection", "::-webkit-scrollbar", "::-webkit-scrollbar-thumb", "::-webkit-scrollbar-track"]);
// Inherited type settings carried over from the :root / workspace rules onto the dock wrapper.
const Inherited = new Set(["color", "font-family", "font-size", "font-weight", "font-synthesis", "line-height", "letter-spacing", "-webkit-font-smoothing", "text-rendering"]);

// Banned-vocabulary renames (whole hyphen-separated parts; applied to classes, data attributes, custom properties and keyframes).
const Renames = [
  [/\bstudio\b/g, "alloy"], [/\bcard\b/g, "block"], [/\bkind\b/g, "type"], [/\bsystem-base\b/g, "fallback-layer"], [/\bsystem-white\b/g, "fallback-white"],
  [/\bbase-color\b/g, "tint"], [/\bdata-base-active\b/g, "data-fallback-active"], [/\bpill\b/g, "chip"], [/\bstage\b/g, "closing"], [/\bmesh\b/g, "geometry"],
  [/\bslider-value\b/g, "slider-number"], [/\bactions\b/g, "commands"], [/\bbase\b/g, "ground"], [/\bvalue\b/g, "amount"], [/\bmap\b/g, "plate"], [/\bsystem\b/g, "fallback"],
];
const Rename = (Text) => Renames.reduce((Out, [From, To]) => Out.replace(From, To), Text);
// Only rename inside identifiers (class names, custom properties, data attributes), never inside declarations' plain keywords.
const RenameSelector = (Selector) => Selector.replace(/(\.|\[)([A-Za-z_-][\w-]*)/g, (Whole, Lead, Name) => Lead + Rename(Name));
const RenameDeclarations = (Text) => Text.replace(/--[\w-]+/g, (Name) => Rename(Name)).replace(/animation(-name)?:\s*([\w-]+)/g, (Whole, Tail, Name) => Whole.replace(Name, Rename(Name)));

const Split = (Selector) =>
{
  const Out = [];
  let Depth = 0, Current = "";
  for (const Letter of Selector)
  {
    if (Letter === "(" || Letter === "[") Depth++;
    if (Letter === ")" || Letter === "]") Depth--;
    if (Letter === "," && !Depth) { Out.push(Current.trim()); Current = ""; } else Current += Letter;
  }
  Out.push(Current.trim());
  return Out;
};
const Tokens = (Part) => [...Part.replace(/\[[^\]]*\]/g, "").matchAll(/\.([A-Za-z_-][\w-]*)/g)].map((Match) => Match[1]);
// Alloy groups some selectors as ":is(.a, .b) .c"; keep the alternatives the docks use and drop the rest.
const Prune = (Part) => Part.replace(/:is\(([^()]*)\)/g, (Whole, Inside) =>
{
  const Kept = Split(Inside).filter((Alternative) => Tokens(Alternative).every(Allowed));
  return Kept.length ? (Kept.length === 1 ? Kept[0] : `:is(${Kept.join(", ")})`) : ":is(.alloy-unused)";
});
const Keep = (Part) =>
{
  const Found = Tokens(Part);
  if (!Found.length) return Resets.has(Part);
  if (!Found.every(Allowed)) return false;
  // Workspace-scoped tag rules (".tp-studio button", ".studio-themed input") are the docks' own resets; keep them too.
  return Found.some((Token) => !Around.has(Token)) || !IsAround(Part);
};
const Scope = (Part) =>
{
  const Renamed = RenameSelector(Part);
  if (Tokens(Part).some((Token) => Around.has(Token))) return Renamed;
  return ":where(.alloy-themed) " + Renamed;
};
const IsAround = (Part) => /^(:root|html|body)$/.test(Part) || (Tokens(Part).length && Tokens(Part).every((Token) => Around.has(Token)) && /^[.\w-]+$/.test(Part));

const Root = PostCss.parse(fs.readFileSync(Source, "utf8"));
const Theme = new Map();
const Kept = [];
const Motions = new Map();
let Rules = 0, Taken = 0;
const Visit = (Container, Media) =>
{
  Container.each((Rule) =>
  {
    if (Rule.type === "atrule" && /^(media|supports)$/.test(Rule.name)) { Visit(Rule, `@${Rule.name} ${Rule.params}`); return; }
    if (Rule.type === "atrule" && /keyframes$/.test(Rule.name)) { Motions.set(Rule.params, Rule); return; }
    if (Rule.type !== "rule") return;
    Rules++;
    const Parts = Split(Rule.selector);
    if (!Media && Parts.every(IsAround))
    {
      Rule.walkDecls((Each) => { if (Each.prop.startsWith("--") || Inherited.has(Each.prop)) Theme.set(Rename(Each.prop), RenameDeclarations(Each.value)); });
      return;
    }
    const Chosen = Parts.map(Prune).filter((Part) => !Part.includes(".alloy-unused")).filter(Keep);
    if (!Chosen.length) return;
    Taken++;
    const Body = Rule.nodes.filter((Each) => Each.type === "decl").map((Each) => `  ${Each.prop}: ${RenameDeclarations(Each.value)}${Each.important ? " !important" : ""};`).join("\n");
    Kept.push({ Media, Text: `${Chosen.map(Scope).join(",\n")} {\n${Body}\n}` });
  });
};
Visit(Root, null);

// Keyframes the kept rules animate with.
const Animated = new Set();
for (const Each of Kept) for (const Match of Each.Text.matchAll(/animation(?:-name)?:\s*([^;]+)/g)) Match[1].split(/[\s,]+/).forEach((Word) => Animated.add(Word));
const MotionText = [...Motions].filter(([Name]) => Animated.has(Rename(Name))).map(([Name, Rule]) => Rule.toString().replace(Name, Rename(Name)));

const Lines = [];
let Open = null;
for (const Each of Kept)
{
  if (Each.Media !== Open) { if (Open) Lines.push("}"); if (Each.Media) Lines.push(`${Each.Media} {`); Open = Each.Media; }
  Lines.push(Each.Text);
}
if (Open) Lines.push("}");

const Header = `/* =========================================================================================================================================
                                                                ALLOYDOCKS.CSS
   =========================================================================================================================================
   🧩 Written by PortAlloy.mjs from Alloy's built stylesheet; regenerate it there instead of editing by hand. Alloy's dock rules copied as
   is, scoped to .alloy-themed, with vocabulary renames (see Renames in PortAlloy.mjs). ${Taken} of ${Rules} rules kept. */\n`;
const ThemeText = `.alloy-themed {\n${[...Theme].map(([Name, Text]) => `  ${Name}: ${Text};`).join("\n")}\n}\n`;
fs.writeFileSync(path.join(Folder, "AlloyDocks.css"), Header + ThemeText + Lines.join("\n") + "\n" + MotionText.join("\n") + "\n");
console.log(`AlloyDocks.css: ${Taken} of ${Rules} rules, ${Theme.size} theme settings, ${MotionText.length} keyframes.`);
