import { getIconData, iconToSVG } from "@iconify/utils";
type IconifyJSON = Parameters<typeof getIconData>[0];

const DIAGRAM_ICON_PACK_NAMES = [
  "fa",
  "mdi",
  "ph",
  "logos",
  "devicon",
  "vscode-icons",
] as const;

export type DiagramIconPackName = (typeof DIAGRAM_ICON_PACK_NAMES)[number];

const ICON_PACK_SET = new Set<string>(DIAGRAM_ICON_PACK_NAMES);

export function isDiagramIconPack(name: string): name is DiagramIconPackName {
  return ICON_PACK_SET.has(name);
}

type IconPackFallbackLoader = (
  pack: DiagramIconPackName,
) => Promise<IconifyJSON>;

let nodeFallbackLoader: IconPackFallbackLoader | null = null;

export function registerDiagramIconPackFallback(
  loader: IconPackFallbackLoader | null,
): void {
  nodeFallbackLoader = loader;
}

const packCache = new Map<DiagramIconPackName, Promise<IconifyJSON>>();

async function loadPackData(pack: DiagramIconPackName): Promise<IconifyJSON> {
  if (typeof window !== "undefined") {
    const res = await fetch(`/api/icon-packs/${encodeURIComponent(pack)}`);
    if (!res.ok) {
      throw Error(`Failed to load icon pack ${pack}: HTTP ${res.status}`);
    }
    return (await res.json()) as IconifyJSON;
  }
  const nodeModuleId = "node:module";
  const { createRequire } = (await import(
    /* @vite-ignore */ nodeModuleId
  )) as typeof import("node:module");
  const req = createRequire(import.meta.url);
  const pkgPath = `@iconify-json/${pack}/icons.json`;
  try {
    return req(pkgPath) as IconifyJSON;
  } catch (err) {
    if (nodeFallbackLoader) {
      return await nodeFallbackLoader(pack);
    }
    throw err;
  }
}

function loadDiagramIconPack(pack: DiagramIconPackName): Promise<IconifyJSON> {
  let pending = packCache.get(pack);
  if (!pending) {
    pending = loadPackData(pack).catch((err) => {
      packCache.delete(pack);
      throw err;
    });
    packCache.set(pack, pending);
  }
  return pending;
}

export const diagramIconPacks: Record<
  DiagramIconPackName,
  () => Promise<IconifyJSON>
> = {
  fa: () => loadDiagramIconPack("fa"),
  mdi: () => loadDiagramIconPack("mdi"),
  ph: () => loadDiagramIconPack("ph"),
  logos: () => loadDiagramIconPack("logos"),
  devicon: () => loadDiagramIconPack("devicon"),
  "vscode-icons": () => loadDiagramIconPack("vscode-icons"),
};

const cache = new Map<string, Promise<string>>();

export function diagramIcon(name: string) {
  if (!cache.has(name))
    cache.set(
      name,
      (async () => {
        const [pack, key] = name.split(":");
        if (!pack || !isDiagramIconPack(pack)) {
          throw Error(`Unsupported icon pack: ${pack}`);
        }
        const icon = getIconData(await diagramIconPacks[pack](), key);
        if (!icon) throw Error(`Icon not found: ${name}`);
        const svg = iconToSVG(icon);
        return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svg.attributes.viewBox}">${svg.body}</svg>`)}`;
      })(),
    );
  return cache.get(name)!;
}
