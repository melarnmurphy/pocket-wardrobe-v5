import type { StyleSpecification } from "maplibre-gl";

export const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

export type MapColours = {
  land: string;
  water: string;
  green: string;
  road: string;
  edge: string;
  label: string;
  halo: string;
};

type Layer = StyleSpecification["layers"][number];

function recolour(layer: Layer, colours: MapColours): Layer {
  const source = "source-layer" in layer ? layer["source-layer"] : undefined;
  const paint = (values: Record<string, string>) => ({ ...layer, paint: { ...layer.paint, ...values } }) as Layer;

  if (layer.type === "background") return paint({ "background-color": colours.land });
  if (layer.type === "symbol") return paint({ "text-color": colours.label, "text-halo-color": colours.halo });
  if (layer.type === "fill") {
    if (source === "water") return paint({ "fill-color": colours.water });
    if (source === "park" || source === "landcover") return paint({ "fill-color": colours.green });
    return paint({ "fill-color": colours.land });
  }
  if (layer.type === "line") {
    if (source === "waterway") return paint({ "line-color": colours.water });
    return paint({ "line-color": /casing|minor|path|boundary|railway/.test(layer.id) ? colours.edge : colours.road });
  }
  return layer;
}

/** Repaints the free Positron style in Garderobe's paper and ink, so that the pills lead. */
export function creamStyle(style: StyleSpecification, colours: MapColours): StyleSpecification {
  return {
    ...style,
    layers: style.layers
      // The pills name the suburbs, and shields and airports are for driving.
      .filter((layer) => !/shield|airport|aeroway|building|label_village|label_other/.test(layer.id))
      .map((layer) => recolour(layer, colours))
  };
}
