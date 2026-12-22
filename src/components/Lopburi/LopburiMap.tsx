"use client";

// Center map of the Lopburi war room. Same map-first grammar as the
// Phuket BorderMap: MapLibre basemap + deck.gl operator overlays,
// compact corner overlays only (no full-width bars), corridor pills
// inline inside the top-left info panel.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { MapViewState, PickingInfo } from "@deck.gl/core";
import { FlyToInterpolator } from "@deck.gl/core";
import type { DeckGLProps } from "@deck.gl/react";
import { TileLayer } from "@deck.gl/geo-layers";
import { BitmapLayer, ScatterplotLayer } from "@deck.gl/layers";
import { Box, Cctv, Satellite, X } from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import type * as maplibregl from "maplibre-gl";
import { applyLopburi3D } from "../../lib/lopburi/buildings3d";
import { basemapStyle, BASEMAP_OPTIONS, type BasemapId } from "../../services/basemap-styles";
import {
  buildSatelliteLayerCatalog,
  findLopburiCorridor,
  LOPBURI_CORRIDORS,
  LOPBURI_PROVINCE,
  type SatelliteLayerDefinition,
} from "../../lib/lopburi/config";
import type {
  CctvSlot,
  LopburiFloodResponse,
  LopburiFloodStation,
} from "../../types/lopburi";
import { sentenceCase, STATUS_COLOR } from "./format";

const DeckGL = dynamic<DeckGLProps>(
  () => import("@deck.gl/react").then((m) => m.default),
  { ssr: false },
);
const MapboxMap = dynamic(() => import("react-map-gl/maplibre"), { ssr: false });

const STATUS_RGB: Record<LopburiFloodStation["status"], [number, number, number]> = {
  normal: [34, 197, 94],
  watch: [245, 158, 11],
  warning: [249, 115, 22],
  critical: [239, 68, 68],
};

const MAP_BASEMAPS: BasemapId[] = ["street", "satellite", "topography", "vegetation"];

const BASEMAP_CREDIT: Partial<Record<BasemapId, string>> = {
  street: "Map © OpenFreeMap, OpenStreetMap",
  satellite: "Map © Esri",
  topography: "Map © OpenTopoMap, OpenStreetMap",
  vegetation: "Map: NASA GIBS",
};

// Plain names for the satellite buttons. The full product name is the tooltip.
const SAT_LAYER_NAME: Record<string, string> = {
  "viirs-true-color": "Daily photo",
  "modis-flood-contrast": "Flood",
  "imerg-rain": "Rain",
  "night-lights": "Night lights",
  "esri-imagery": "Sharp photo",
};

const isWide = () => window.matchMedia("(min-width: 1280px)").matches;

const pillClass = (active: boolean) =>
  `flex min-h-[32px] items-center gap-1 border px-1.5 text-[11px] font-bold transition-colors wall:text-[13px] ${
    active
      ? "border-[var(--cool)] text-[var(--cool)]"
      : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"
  }`;

interface Selection {
  kind: "station" | "camera";
  station?: LopburiFloodStation;
  camera?: CctvSlot;
}

export default function LopburiMap({
  flood,
  cameras,
  selectedCorridorId,
  onCorridorSelect,
  externalCameraSelection,
  onClearExternalCamera,
}: {
  flood: LopburiFloodResponse | null;
  cameras: CctvSlot[];
  selectedCorridorId: string;
  onCorridorSelect: (id: string) => void;
  externalCameraSelection: CctvSlot | null;
  onClearExternalCamera: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [viewState, setViewState] = useState<MapViewState>({
    ...LOPBURI_PROVINCE.defaultView,
  });
  const [activeBasemap, setActiveBasemap] = useState<BasemapId>("street");
  const [satLayerId, setSatLayerId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Both corner panels start open beside a wide map and folded on a small one,
  // where opening one folds the other so the map stays visible.
  const [areaPanelOpen, setAreaPanelOpen] = useState(() => typeof window !== "undefined" && isWide());
  const [satPanelOpen, setSatPanelOpen] = useState(() => typeof window !== "undefined" && isWide());
  // Which basemap has put a tile on screen, and which one reported an error.
  const [drawnBasemap, setDrawnBasemap] = useState<BasemapId | null>(null);
  const [failedBasemap, setFailedBasemap] = useState<BasemapId | null>(null);
  // 3D city: every OSM building extruded on Terrarium terrain (Arnis-style
  // pipeline). Default on — the province reads as a place, not a plan.
  const [is3D, setIs3D] = useState(true);
  const is3DRef = useRef(is3D);
  const mlMapRef = useRef<maplibregl.Map | null>(null);

  const satCatalog = useMemo(() => buildSatelliteLayerCatalog(), []);

  useEffect(() => {
    const id = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(id);
  }, []);

  // CCTV strip clicks fly the map to the slot — render-time state
  // adjustment (the React "derive state from props" pattern).
  const [lastStripCamera, setLastStripCamera] = useState<CctvSlot | null>(null);
  if (externalCameraSelection && externalCameraSelection !== lastStripCamera) {
    setLastStripCamera(externalCameraSelection);
    setSelection({ kind: "camera", camera: externalCameraSelection });
    setViewState((prev) => ({
      ...prev,
      longitude: externalCameraSelection.lon,
      latitude: externalCameraSelection.lat,
      zoom: Math.max(prev.zoom, 12.5),
      transitionDuration: 900,
      transitionInterpolator: new FlyToInterpolator(),
    }));
  }

  const flyToCorridor = useCallback(
    (id: string) => {
      onCorridorSelect(id);
      const corridor = findLopburiCorridor(id);
      if (!corridor) return;
      setViewState((prev) => ({
        ...prev,
        ...corridor.view,
        transitionDuration: 1100,
        transitionInterpolator: new FlyToInterpolator(),
      }));
    },
    [onCorridorSelect],
  );

  const handleViewStateChange = useCallback(
    (params: { viewState: MapViewState }) => {
      setViewState(params.viewState);
    },
    [],
  );

  // MapLibre style loaded (fires again on basemap change since the map
  // remounts) — inject the 3D building/terrain stack.
  const handleMapLoad = useCallback(
    (event: { target: maplibregl.Map }) => {
      mlMapRef.current = event.target;
      applyLopburi3D(event.target, is3DRef.current, activeBasemap);
    },
    [activeBasemap],
  );

  // MapLibre reports "load" even when every tile failed, so a basemap counts as
  // drawn only when one of its own tiles arrives. Terrain and buildings do not count.
  const handleSourceData = useCallback(
    (event: { sourceId?: string; tile?: unknown }) => {
      if (event.tile && !event.sourceId?.startsWith("lopburi-")) setDrawnBasemap(activeBasemap);
    },
    [activeBasemap],
  );
  const handleMapError = useCallback(
    (event: object) => {
      const { sourceId } = event as { sourceId?: string };
      if (!sourceId?.startsWith("lopburi-")) setFailedBasemap(activeBasemap);
    },
    [activeBasemap],
  );

  // Re-sync the 3D stack when the toggle flips.
  useEffect(() => {
    is3DRef.current = is3D;
    if (mlMapRef.current) applyLopburi3D(mlMapRef.current, is3D, activeBasemap);
  }, [is3D, activeBasemap]);

  const activeSatLayer: SatelliteLayerDefinition | null =
    satCatalog.find((l) => l.id === satLayerId) ?? null;

  const layers = useMemo(() => {
    const out: unknown[] = [];

    if (activeSatLayer) {
      out.push(
        new TileLayer({
          id: `sat-${activeSatLayer.id}`,
          data: activeSatLayer.tileTemplate,
          maxZoom: activeSatLayer.maxZoom,
          minZoom: 0,
          tileSize: 256,
          opacity: activeSatLayer.opacity,
          renderSubLayers: (props) => {
            const bb = props.tile.boundingBox as [number[], number[]];
            return new BitmapLayer(props as never, {
              data: undefined,
              image: props.data as string,
              bounds: [bb[0][0], bb[0][1], bb[1][0], bb[1][1]],
            });
          },
        }),
      );
    }

    const stations = flood?.stations ?? [];
    out.push(
      new ScatterplotLayer<LopburiFloodStation>({
        id: "flood-stations",
        data: stations,
        getPosition: (d) => [d.lon, d.lat],
        getFillColor: (d) => [...STATUS_RGB[d.status], 200] as [number, number, number, number],
        getLineColor: [255, 255, 255, 220],
        getRadius: (d) => 500 + (d.capacityPct ?? 0) * 14,
        radiusMinPixels: 5,
        radiusMaxPixels: 26,
        lineWidthMinPixels: 1,
        stroked: true,
        pickable: true,
        onClick: (info: PickingInfo<LopburiFloodStation>) => {
          if (info.object) setSelection({ kind: "station", station: info.object });
        },
      }),
    );

    out.push(
      new ScatterplotLayer<CctvSlot>({
        id: "cctv-slots",
        data: cameras,
        getPosition: (d) => [d.lon, d.lat],
        getFillColor: (d) =>
          d.status === "live" ? [239, 68, 68, 235] : [88, 166, 255, 180],
        getLineColor: [255, 255, 255, 235],
        getRadius: 380,
        radiusMinPixels: 4,
        radiusMaxPixels: 12,
        lineWidthMinPixels: 1,
        stroked: true,
        pickable: true,
        onClick: (info: PickingInfo<CctvSlot>) => {
          if (info.object) setSelection({ kind: "camera", camera: info.object });
        },
      }),
    );

    return out;
  }, [activeSatLayer, flood, cameras]);

  const corridor = findLopburiCorridor(selectedCorridorId);
  const mapStyle = useMemo(() => basemapStyle(activeBasemap), [activeBasemap]);

  const basemapName = BASEMAP_OPTIONS.find((b) => b.id === activeBasemap)?.label ?? "Street";

  const toggleAreaPanel = () => {
    if (!areaPanelOpen && !isWide()) setSatPanelOpen(false);
    setAreaPanelOpen(!areaPanelOpen);
  };
  const toggleSatPanel = () => {
    if (!satPanelOpen && !isWide()) setAreaPanelOpen(false);
    setSatPanelOpen(!satPanelOpen);
  };

  const clearSelection = () => {
    setSelection(null);
    onClearExternalCamera();
  };

  if (!mounted) {
    return <div className="relative h-full w-full bg-[var(--bg-raised)] animate-pulse" />;
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <DeckGL
        id="lopburi-deck"
        viewState={viewState}
        onViewStateChange={handleViewStateChange as DeckGLProps["onViewStateChange"]}
        controller={true}
        layers={layers as DeckGLProps["layers"]}
        getTooltip={({ object }: PickingInfo<unknown>) => {
          if (!object) return null;
          const o = object as LopburiFloodStation | CctvSlot;
          if ("capacityPct" in o) {
            return { text: `${o.name}\n${sentenceCase(o.status)}, ${o.capacityPct === null ? `${o.rainfall24h ?? "n/a"} mm rain in 24 h` : `channel ${o.capacityPct}% full`}` };
          }
          return { text: `${o.label}\n${o.status === "live" ? "Live camera" : "Planned camera, not connected"}` };
        }}
      >
        <MapboxMap
          key={activeBasemap}
          mapStyle={mapStyle as never}
          attributionControl={false}
          renderWorldCopies={false}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onLoad={handleMapLoad as any}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onSourceData={handleSourceData as any}
          onError={handleMapError}
        />
      </DeckGL>

      {drawnBasemap !== activeBasemap && (
        <p
          role="status"
          className="map-overlay-panel pointer-events-none absolute left-1/2 top-1/2 z-30 w-max -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 text-[13px] text-[var(--ink)] xl:left-[calc(50%+150px)] wall:text-[16px]"
        >
          {failedBasemap === activeBasemap
            ? `${basemapName} map could not be loaded`
            : `${basemapName} map not loaded yet`}
        </p>
      )}

      {/* Overlay wrapper — never blocks the map */}
      <div className="pointer-events-none absolute inset-0 z-40">
        {/* Top-left: province info panel with inline corridor pills */}
        <div className={`pointer-events-auto absolute left-2 top-2 map-overlay-panel px-2.5 py-1 ${areaPanelOpen ? "w-[300px] wall:w-[400px]" : "w-max"}`}>
          <button
            type="button"
            onClick={toggleAreaPanel}
            aria-expanded={areaPanelOpen}
            className="flex min-h-[32px] w-full items-center justify-between gap-3 text-left text-[13px] font-bold text-[var(--ink)] wall:text-[20px]"
          >
            <span>
              Lopburi basin map <span lang="th" className="font-normal">ลพบุรี</span>
            </span>
            <span aria-hidden="true">{areaPanelOpen ? "–" : "+"}</span>
          </button>
          {areaPanelOpen && (
            <div className="pb-1">
              <div className="mt-0.5 flex flex-wrap gap-1">
                {LOPBURI_CORRIDORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => flyToCorridor(c.id)}
                    aria-pressed={c.id === selectedCorridorId}
                    className={pillClass(c.id === selectedCorridorId)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {corridor && (
                <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--muted)] wall:text-[16px] wall:leading-6">
                  {corridor.defaultAction}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Bottom-left: satellite lens selector + basemap + legend */}
        <div className={`pointer-events-auto absolute bottom-7 left-2 map-overlay-panel px-2.5 py-1 xl:bottom-2 ${satPanelOpen ? "w-[288px] wall:w-[360px]" : "w-max"}`}>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={toggleSatPanel}
              aria-expanded={satPanelOpen}
              className="flex min-h-[32px] min-w-0 flex-1 items-center justify-between gap-3 text-[13px] font-bold text-[var(--ink)] wall:text-[16px]"
            >
              <span className="flex items-center gap-1.5">
                <Satellite size={13} className="text-[var(--cool)]" /> Satellite layers
              </span>
              <span aria-hidden="true">{satPanelOpen ? "–" : "+"}</span>
            </button>
            <button
              type="button"
              onClick={() => setIs3D((v) => !v)}
              aria-pressed={is3D}
              title="Buildings mapped in OpenStreetMap, on real terrain"
              className={`shrink-0 ${pillClass(is3D)}`}
            >
              <Box size={11} /> 3D
            </button>
          </div>
          {satPanelOpen && (
            <div className="pb-1">
              <div className="mt-1 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSatLayerId(null)}
                  aria-pressed={satLayerId === null}
                  className={pillClass(satLayerId === null)}
                >
                  Off
                </button>
                {satCatalog.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSatLayerId(l.id)}
                    aria-pressed={satLayerId === l.id}
                    title={`${l.label}, ${l.source}`}
                    className={pillClass(satLayerId === l.id)}
                  >
                    {SAT_LAYER_NAME[l.id] ?? l.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 border-t border-[var(--line)] pt-1.5">
                <div className="text-[11px] font-bold text-[var(--muted)] wall:text-[13px]">Basemap</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {BASEMAP_OPTIONS.filter((b) => MAP_BASEMAPS.includes(b.id)).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveBasemap(b.id)}
                      aria-pressed={activeBasemap === b.id}
                      className={pillClass(activeBasemap === b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-[var(--line)] pt-1.5 text-[11px] text-[var(--muted)] wall:text-[13px]">
                {(Object.keys(STATUS_RGB) as LopburiFloodStation["status"][]).map((status) => (
                  <span key={status} className="flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: `rgb(${STATUS_RGB[status].join(",")})` }}
                    />
                    {sentenceCase(status)}
                  </span>
                ))}
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#58a6ff]" /> Planned camera
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Selection detail card: top-right, below the area panel on a small map */}
        {selection && (
          <div className="pointer-events-auto absolute right-2 top-14 w-[260px] map-overlay-panel px-2.5 py-2 xl:top-2 wall:w-[380px]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--muted)] wall:text-[13px]">
                  {selection.kind === "camera"
                    ? "Camera"
                    : flood?.source === "scenario"
                      ? "Flood gauge, drill data"
                      : "Flood gauge"}
                </div>
                <div className="mt-0.5 text-[13px] font-bold text-[var(--ink)] wall:text-[16px]" lang={selection.kind === "station" ? "th" : undefined}>
                  {selection.kind === "station" ? selection.station?.name : selection.camera?.label}
                </div>
              </div>
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Close detail"
                className="-mr-2.5 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X size={16} />
              </button>
            </div>

            {selection.kind === "station" && selection.station && (
              <div className="mt-1.5 space-y-1 text-[13px] text-[var(--muted)] wall:text-[16px]">
                <div className="flex justify-between gap-3">
                  <span>Status</span>
                  <span style={{ color: STATUS_COLOR[selection.station.status] }} className="font-bold">
                    {sentenceCase(selection.station.status)}
                  </span>
                </div>
                {selection.station.bankLevelMsl > 0 && (
                  <div className="flex justify-between gap-3">
                    <span>Water / bank</span>
                    <span className="text-[var(--ink)]">
                      {selection.station.waterLevelMsl} m / {selection.station.bankLevelMsl} m
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span>Rain in 24 hours</span>
                  <span className="text-[var(--ink)]">{selection.station.rainfall24h === null ? "n/a" : `${selection.station.rainfall24h} mm`}</span>
                </div>
                {selection.station.capacityPct !== null && (
                  <div className="flex justify-between gap-3">
                    <span>Channel full</span>
                    <span className="text-[var(--ink)]">{selection.station.capacityPct}%</span>
                  </div>
                )}
                <p className="border-t border-[var(--line)] pt-1 leading-[18px] wall:leading-6">
                  {selection.station.advice}
                </p>
              </div>
            )}

            {selection.kind === "camera" && selection.camera && (
              <div className="mt-1.5 space-y-1 text-[13px] text-[var(--muted)] wall:text-[16px]">
                {selection.camera.snapshotUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selection.camera.snapshotUrl}
                    alt={selection.camera.label}
                    className="w-full border border-[var(--line)] object-cover"
                  />
                ) : (
                  <p className="flex items-center gap-1.5 font-bold text-[var(--ink)]">
                    <Cctv size={14} className="text-[var(--muted)]" />
                    Not connected yet
                  </p>
                )}
                <div className="flex justify-between gap-3">
                  <span>Connection</span>
                  <span className="text-[var(--ink)]">{selection.camera.wiring.protocol === "snapshot" ? "Snapshot" : selection.camera.wiring.protocol.toUpperCase()}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>Owner</span>
                  <span className="text-[var(--ink)]">{selection.camera.wiring.owner}</span>
                </div>
                <p className="border-t border-[var(--line)] pt-1 leading-[18px] wall:leading-6">
                  {selection.camera.wiring.note}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Bottom-right: attribution */}
        <div className="pointer-events-none absolute bottom-1 right-1 bg-[var(--bg-surface)] px-1.5 text-[11px] leading-5 text-[var(--dim)] wall:text-[13px]">
          {activeSatLayer ? `${activeSatLayer.source} · ` : ""}{BASEMAP_CREDIT[activeBasemap]}
        </div>
      </div>
    </div>
  );
}
