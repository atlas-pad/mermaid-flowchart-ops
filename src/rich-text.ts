import { Parser } from "htmlparser2";

export type DiagramTextRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
};
export function diagramTextRuns(html: string): DiagramTextRun[] {
  const runs: DiagramTextRun[] = [],
    tags: string[] = [];
  const append = (run: DiagramTextRun) => {
    const previous = runs.at(-1);
    if (
      previous &&
      previous.bold === run.bold &&
      previous.italic === run.italic &&
      previous.underline === run.underline &&
      previous.strike === run.strike
    )
      previous.text += run.text;
    else runs.push(run);
  };
  const parser = new Parser(
    {
      onopentag(name) {
        if (name === "br")
          append({
            text: "\n",
            bold: false,
            italic: false,
            underline: false,
            strike: false,
          });
        else tags.push(name);
      },
      onclosetag(name) {
        const index = tags.lastIndexOf(name);
        if (index >= 0) tags.splice(index, 1);
      },
      ontext(text) {
        append({
          text,
          bold: tags.some((t) => t === "b" || t === "strong"),
          italic: tags.some((t) => t === "i" || t === "em"),
          underline: tags.includes("u"),
          strike: tags.some((t) => t === "s" || t === "del"),
        });
      },
    },
    { decodeEntities: true },
  );
  parser.end(html);
  return runs;
}

export function diagramLineRuns(html: string, lines: string[]) {
  const runs = diagramTextRuns(html),
    text = runs.map((r) => r.text).join("");
  let cursor = 0;
  return lines.map((line) => {
    const found = text.indexOf(line, cursor),
      start = found < 0 ? cursor : found,
      end = start + line.length;
    cursor = end;
    let offset = 0;
    return runs.flatMap((run) => {
      const from = Math.max(start, offset),
        to = Math.min(end, offset + run.text.length);
      const part =
        from < to
          ? [{ ...run, text: run.text.slice(from - offset, to - offset) }]
          : [];
      offset += run.text.length;
      return part;
    });
  });
}
