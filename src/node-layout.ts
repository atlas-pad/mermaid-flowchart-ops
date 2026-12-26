import { measureDiagramText, type DiagramText } from "./text";
import { diagramCylinderDepth } from "./geometry";

export function diagramTextArea(shape: string, width: number, height: number) {
  switch (shape) {
    case "diamond":
      return { width: width / 2, height: height / 2 };
    case "circle":
      return { width: width / Math.SQRT2, height: height / Math.SQRT2 };
    case "doublecircle":
      return {
        width: (width * 0.9) / Math.SQRT2,
        height: (height * 0.9) / Math.SQRT2,
      };
    case "hexagon":
      return { width: width * 0.8, height: height * 0.5 };
    case "subroutine":
      return { width: width - 72, height: height - 16 };
    case "cylinder":
      return {
        width: width - 32,
        height: height - 2 * diagramCylinderDepth(width) - 16,
      };
    case "lean_right":
    case "lean_left":
    case "trapezoid":
      return { width: width - height / 2, height: height - 16 };
    case "inv_trapezoid":
      return { width: width - 32, height: height * 0.8 - 16 };
    case "odd":
      return { width: width - height / 4 - 32, height: height - 16 };
    default:
      return { width: width - 32, height: height - 32 };
  }
}

/** Miro's observed shape safe areas determine wrapping before ELK runs. */
export function layoutDiagramNode(
  label: string,
  shape: string,
  fontSize: number,
  uniform: boolean,
  wrap: boolean,
) {
  const minimum = { width: uniform ? 168 : 92, height: uniform ? 120 : 68 };
  const outer = (text: DiagramText) => {
    const w = text.width,
      h = text.height + 10;
    switch (shape) {
      case "diamond":
        return { width: Math.max(92, w + h), height: Math.max(92, w + h) };
      case "circle":
      case "doublecircle": {
        const side = Math.max(
          92,
          shape === "circle"
            ? Math.max(w, h) + 32
            : (Math.max(w, h) * Math.SQRT2) / 0.9,
        );
        return { width: side, height: side };
      }
      case "hexagon":
        return {
          width: uniform ? 168 : Math.max(92, w / 0.8),
          height: Math.max(minimum.height, h / 0.5),
        };
      case "subroutine":
        if (!uniform)
          return { width: Math.max(92, w + 72), height: Math.max(68, h + 16) };
        break;
      case "cylinder": {
        const width = uniform ? 168 : Math.max(92, w + 32);
        return {
          width,
          height: Math.max(
            minimum.height,
            h + 2 * diagramCylinderDepth(width) + 16,
          ),
        };
      }
      case "lean_right":
      case "lean_left":
      case "trapezoid": {
        const height = Math.max(minimum.height, h + 16);
        return { width: Math.max(minimum.width, w + height / 2), height };
      }
      case "inv_trapezoid":
        return {
          width: uniform ? 168 : Math.max(92, w + 32),
          height: Math.max(minimum.height, (h + 16) / 0.8),
        };
      case "odd": {
        const height = Math.max(minimum.height, h + 16);
        return { width: Math.max(minimum.width, w + 32 + height / 4), height };
      }
    }
    return {
      width: uniform ? 168 : Math.max(92, w + 32),
      height: Math.max(minimum.height, h + 32),
    };
  };
  const special = ["diamond", "circle", "doublecircle"].includes(shape);
  const factor =
    shape === "diamond" ? 2 : Math.SQRT2 / (shape === "doublecircle" ? 0.9 : 1);
  let maxWidth = wrap ? 200 : 10000;
  if (uniform && special && !/\s/.test(label.trim()))
    maxWidth = Math.floor(168 / factor);
  if (
    uniform &&
    ["lean_right", "lean_left", "trapezoid", "odd"].includes(shape)
  ) {
    const initial = outer(measureDiagramText("", fontSize, 200, 0));
    maxWidth = Math.max(
      1,
      Math.floor(diagramTextArea(shape, initial.width, initial.height).width),
    );
  }
  let text = measureDiagramText(label, fontSize, maxWidth, 0),
    size = outer(text);
  for (let attempt = 0; wrap && attempt < 3; attempt++) {
    const safe = diagramTextArea(shape, size.width, size.height);
    if (safe.width + 0.5 >= text.width && safe.height >= text.height + 10)
      break;
    text = measureDiagramText(
      label,
      fontSize,
      Math.max(1, Math.floor(safe.width)),
      0,
    );
    size = outer(text);
  }
  if (special) {
    const side = Math.max(
      factor * text.width,
      factor * (text.height + 10),
      uniform ? (shape === "diamond" ? 168 : 120) : 92,
    );
    size = { width: side, height: side };
  }
  if (wrap)
    text = measureDiagramText(
      label,
      fontSize,
      Math.max(
        1,
        Math.floor(diagramTextArea(shape, size.width, size.height).width),
      ),
      0,
    );
  return { ...size, textLayout: text };
}
