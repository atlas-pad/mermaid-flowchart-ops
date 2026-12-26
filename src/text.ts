export const diagramLabelFont = '"JetBrains Mono", monospace';
export const diagramFontFaces = [
  { file: "Regular", weight: "400", style: "normal" },
  { file: "Bold", weight: "700", style: "normal" },
  { file: "Italic", weight: "400", style: "italic" },
  { file: "BoldItalic", weight: "700", style: "italic" },
];
let fontsReady: Promise<unknown> | undefined;
export function loadDiagramFonts() {
  if (typeof document === "undefined" || !document.fonts)
    return Promise.resolve();
  return (fontsReady ||= Promise.all(
    diagramFontFaces.map(async (face) => {
      const fonts = await document.fonts.load(
        `${face.style} ${face.weight} 14px "JetBrains Mono"`,
      );
      if (!fonts.length)
        throw Error("The diagram font stylesheet is not loaded");
    }),
  ).catch((error) => {
    fontsReady = undefined;
    throw error;
  }));
}
export const diagramLabelPadding = 4;

export type DiagramText = {
  lines: string[];
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
};
export type DiagramTextMeasurer = (text: string, fontSize: number) => number;

let measureText: DiagramTextMeasurer | undefined;

/** The server supplies a native canvas; the browser uses its own text engine. */
export function setDiagramTextMeasurer(measurer: DiagramTextMeasurer) {
  measureText = measurer;
}

function measure(text: string, fontSize: number) {
  if (!measureText) {
    if (typeof document !== "undefined") {
      const context = document.createElement("canvas").getContext("2d");
      if (context) {
        measureText = (value, size) => {
          context.font = `${size}px ${diagramLabelFont}`;
          return context.measureText(value).width;
        };
      }
    }
    if (!measureText) {
      // Pure JS monospace fallback when neither browser canvas nor native measurer is registered.
      measureText = (value, size) => {
        let units = 0;
        for (const { segment } of graphemes.segment(value)) {
          units += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(
            segment,
          )
            ? 1.0
            : 0.6;
        }
        return units * size;
      };
    }
  }
  return measureText(text, fontSize);
}

const words = new Intl.Segmenter("und", { granularity: "word" });
const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });

export function measureDiagramText(
  text: string,
  fontSize = 14,
  maxWidth = 300,
  padding = diagramLabelPadding,
): DiagramText {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    const append = (part: string) => {
      if (line && measure(line + part, fontSize) > maxWidth) {
        lines.push(line.trimEnd());
        line = "";
      }
      if (line || part.trim()) line += part;
    };
    for (const { segment } of words.segment(paragraph)) {
      if (measure(segment, fontSize) <= maxWidth) append(segment);
      else
        for (const { segment: character } of graphemes.segment(segment))
          append(character);
    }
    lines.push(line.trimEnd());
  }
  const lineHeight = Math.ceil(fontSize * 1.4);
  return {
    lines,
    width:
      Math.ceil(Math.max(...lines.map((line) => measure(line, fontSize)), 1)) +
      2 * padding,
    height: lines.length * lineHeight + 2 * padding,
    fontSize,
    lineHeight,
  };
}
