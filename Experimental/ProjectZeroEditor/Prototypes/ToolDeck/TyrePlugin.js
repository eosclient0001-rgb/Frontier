//============================================================================================================================================
//                                                               TYREPLUGIN.JS
//============================================================================================================================================
// 🧩 Example plugin workspace: a tyre designer registers its own deck through Register. A plugin brings only data — its groups, tools
// and views — and the deck lays it out like any built-in workspace.

import {
  MoveHorizontal, RectangleVertical, Circle, Spline, Grid2x2, Minus, Slash, Square, RotateCw, ArrowRight, Type, Image, CircleDot, Eraser,
  Target, Disc, Gauge, Footprints, Download,
} from "lucide-react";
import { Register, Tool, Toggle, Command, ToolGroup } from "./Decks.js";

Register({
  Key: "Tyre", Label: "Tyre", Symbol: Disc, Hue: "#ff9f43", Note: "Plugin · profile, tread and sidewall",
  Views: ["Lit", "Tread depth", "Contact patch", "Wear", "Sidewall"],
  Groups: [
    ToolGroup("profile", "Profile", 1, [
      Tool("Section width", MoveHorizontal, "Drag the shoulder out"),
      Tool("Aspect", RectangleVertical, "Sidewall height as a share of width"),
      Tool("Rim size", Circle, "Rim diameter"),
      Tool("Shoulder", Spline, "Drag the shoulder curve"),
    ]),
    ToolGroup("tread", "Tread", 1, [
      Tool("Pattern", Grid2x2, "Pick a tread pattern", { Shortcut: "P" }),
      Tool("Groove", Minus, "Cut a circumferential groove", { Shortcut: "G" }),
      Tool("Sipe", Slash, "Cut thin sipes"),
      Tool("Block", Square, "Shape tread blocks"),
      Tool("Pitch", RotateCw, "Vary the pitch around the tyre"),
      Toggle("Directional", ArrowRight, "Tread runs one way"),
    ]),
    ToolGroup("sidewall", "Sidewall", 2, [
      Tool("Lettering", Type, "Raised sidewall text"),
      Tool("Logo", Image, "Stamp a logo"),
      Tool("Bead", CircleDot, "Bead seat profile"),
    ]),
    ToolGroup("wear", "Wear", 3, [
      Tool("Wear", Eraser, "Brush tread wear"),
      Tool("Puncture", Target, "Click to add a puncture"),
      Tool("Flat spot", Square, "Flat spot from braking"),
    ]),
    ToolGroup("fit", "Fit", 2, [
      Command("Mount on rim", Disc, "Seat the tyre on the selected rim"),
      Tool("Pressure", Gauge, "Inflation pressure"),
      Toggle("Contact patch", Footprints, "Show the road contact"),
      Command("Export", Download, "Write the tyre"),
    ]),
  ],
});
