"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap, Marker, StyleSpecification } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Chip } from "@/components/garderobe";
import { groupPins, type Pin, type PinGroup } from "./group-pins";
import { creamStyle, STYLE_URL, type MapColours } from "./map-style";

type MapLibrary = typeof import("maplibre-gl");
type LoadedMap = { map: MapLibreMap; library: MapLibrary };

export type SuburbMapProps = {
  pins: Pin[];
  centre: { lat: number; lng: number };
  selected: string | null;
  onSelect: (suburb: string | null) => void;
};

// WebGL cannot read CSS variables. These are paper, cream, ink-meta and the two
// tones of the striped ground behind a missing photo.
const COLOURS: MapColours = {
  land: "#f2ece3",
  water: "#dfd5c5",
  green: "#ebe4d8",
  road: "#faf7f2",
  edge: "#e3dacb",
  label: "#71685f",
  halo: "#f2ece3"
};

const STYLE_TIMEOUT_MS = 10_000;

async function loadStyle(): Promise<StyleSpecification> {
  const response = await fetch(STYLE_URL, { signal: AbortSignal.timeout(STYLE_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The map style answered ${response.status}.`);
  return creamStyle((await response.json()) as StyleSpecification, COLOURS);
}

/**
 * Suburb centres and counts on a quiet map. Everything it shows is also in the
 * list, so when it cannot load it says so and the page carries on.
 */
export default function SuburbMap({ pins, centre, selected, onSelect }: SuburbMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<LoadedMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [groups, setGroups] = useState<PinGroup[]>([]);

  const startAt = useEffectEvent((): [number, number] => [centre.lng, centre.lat]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let stopped = false;
    let map: MapLibreMap | null = null;

    const start = async () => {
      try {
        const [library, style] = await Promise.all([import("maplibre-gl"), loadStyle()]);
        if (stopped) return;
        library.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
        const created = new library.Map({
          container: element,
          style,
          center: startAt(),
          zoom: 10,
          minZoom: 6,
          maxZoom: 14,
          attributionControl: { compact: false },
          dragRotate: false,
          pitchWithRotate: false,
          // A page scroll that passes over the map keeps scrolling the page.
          cooperativeGestures: true
        });
        map = created;
        created.touchZoomRotate.disableRotation();
        created.keyboard.disableRotation();
        created.addControl(new library.NavigationControl({ showCompass: false }), "top-right");
        created.once("style.load", () => {
          if (!stopped) setLoaded({ map: created, library });
        });
      } catch {
        if (!stopped) setFailed(true);
      }
    };

    // The phone's list view hides the map, and a hidden map is never downloaded.
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void start();
    });
    observer.observe(element);

    return () => {
      stopped = true;
      observer.disconnect();
      map?.remove();
    };
  }, []);

  // A new array with the same suburbs must not move a map that someone has panned.
  const pinsKey = pins.map((pin) => `${pin.name}:${pin.count}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stablePins = useMemo(() => pins, [pinsKey]);

  useEffect(() => {
    if (!loaded || !stablePins.length) return;
    const bounds = new loaded.library.LngLatBounds();
    for (const pin of stablePins) bounds.extend([pin.lng, pin.lat]);
    loaded.map.fitBounds(bounds, { padding: { top: 56, bottom: 56, left: 72, right: 72 }, maxZoom: 12 });
  }, [loaded, stablePins]);

  useEffect(() => {
    if (!loaded) return;
    const { map } = loaded;
    const regroup = () => setGroups(groupPins(stablePins, (pin) => map.project([pin.lng, pin.lat]), selected));
    regroup();
    map.on("zoom", regroup);
    map.on("resize", regroup);
    return () => {
      map.off("zoom", regroup);
      map.off("resize", regroup);
    };
  }, [loaded, stablePins, selected]);

  const press = (group: PinGroup) => {
    if (group.members.length === 1) {
      onSelect(group.lead.name === selected ? null : group.lead.name);
      return;
    }
    if (!loaded) return;
    const bounds = new loaded.library.LngLatBounds();
    for (const pin of group.members) bounds.extend([pin.lng, pin.lat]);
    loaded.map.fitBounds(bounds, { padding: 80, maxZoom: 14 });
  };

  return (
    <>
      {/* The library's stylesheet positions its own element, so the size comes from this wrapper. */}
      <div className={`absolute inset-0 ${failed ? "hidden" : ""}`}>
        <div ref={container} className="size-full" />
      </div>
      {failed ? (
        <p role="status" className="flex h-full items-center justify-center p-s32 text-center text-body text-slate">
          The map did not load. Every piece is still in the list, and you can choose a suburb above it.
        </p>
      ) : null}
      {loaded
        ? groups.map((group) => (
            <GroupMarker
              key={group.lead.name}
              loaded={loaded}
              group={group}
              selected={group.lead.name === selected}
              onPress={() => press(group)}
            />
          ))
        : null}
    </>
  );
}

function GroupMarker({
  loaded,
  group,
  selected,
  onPress
}: {
  loaded: LoadedMap;
  group: PinGroup;
  selected: boolean;
  onPress: () => void;
}) {
  const [element] = useState(() => {
    const wrapper = document.createElement("div");
    // The library sets its own typeface on everything inside the map.
    wrapper.style.fontFamily = getComputedStyle(document.body).fontFamily;
    return wrapper;
  });
  const marker = useRef<Marker | null>(null);
  const { lead, members, count } = group;

  useEffect(() => {
    const placed = new loaded.library.Marker({ element }).setLngLat([lead.lng, lead.lat]).addTo(loaded.map);
    marker.current = placed;
    // The button inside carries the name, so the wrapper has nothing to announce.
    element.removeAttribute("aria-label");
    element.removeAttribute("role");
    element.removeAttribute("tabindex");
    return () => {
      placed.remove();
    };
  }, [loaded, element, lead.lng, lead.lat]);

  useEffect(() => {
    // Moving the marker itself would take the keyboard focus away from it.
    marker.current?.getElement().style.setProperty("z-index", selected ? "1" : "auto");
  }, [selected]);

  const others = members.length - 1;
  const pieces = count === 1 ? "1 piece" : `${count} pieces`;

  return createPortal(
    <Chip
      type="button"
      variant={selected ? "good-news" : "selected"}
      aria-pressed={others ? undefined : selected}
      aria-label={
        others
          ? `${lead.name} and ${others} more ${others === 1 ? "suburb" : "suburbs"}, ${pieces}. Zoom in.`
          : `${lead.name}, ${pieces}`
      }
      className="gap-s4 whitespace-nowrap"
      onClick={onPress}
    >
      <span>{lead.name.toLowerCase()}</span>
      {others ? <span>+{others}</span> : null}
      <span className="font-normal opacity-75">· {count}</span>
    </Chip>,
    element
  );
}
