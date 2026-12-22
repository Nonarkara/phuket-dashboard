/**
 * Reachability Client — interactive UNL isochrone + routing demo.
 *
 * Built with maplibre-gl (already a dep) — no new packages.
 * Map clicks send {lat,lng} to /api/unl/isochrone and render filled polygons.
 * Long-press / right-click → adds a destination and shows the GrabMaps route.
 *
 * Design follows the §11/§14 rules: zero radius, hairline borders, single
 * amber accent on the active band, dark cockpit palette.
 */
"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MaplibreMap, Marker, LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { apiUrl } from "../../lib/asset-path";

interface IsoBand {
  minutes: number;
  geometry?: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  error?: string;
}

interface IsoResponse {
  origin: { lat: number; lng: number; geohash: string };
  mode: "car" | "pedestrian";
  isochrones: IsoBand[];
  provider: string;
}

interface RouteSegment {
  length?: number;
  duration?: number;
  text?: string;
  instruction?: string;
}

interface RouteResponse {
  segments: RouteSegment[];
  totals: { distanceKm: number; durationMin: number };
}

const PHUKET_CENTER: [number, number] = [98.34, 7.89];
const BAND_COLORS = ["#f59e0b", "#58a6ff", "#7ee787"];
const BAND_OPACITY = [0.32, 0.22, 0.14];

export default function ReachabilityClient() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<MaplibreMap | null>(null);
  const originMarker = useRef<Marker | null>(null);
  const destMarker   = useRef<Marker | null>(null);
  const [origin, setOrigin]   = useState<{ lat: number; lng: number } | null>(null);
  const [, setDest]           = useState<{ lat: number; lng: number } | null>(null);
  const [bands, setBands]     = useState<IsoBand[]>([]);
  const [route, setRoute]     = useState<RouteResponse | null>(null);
  const [mode, setMode]       = useState<"car" | "pedestrian">("car");
  const [loading, setLoading] = useState<"iso" | "route" | null>(null);
  const [tool, setTool]       = useState<"iso" | "route">("iso");
  const [problem, setProblem] = useState<string | null>(null);
  const [drawn, setDrawn]     = useState(false);

  // Initialise map
  useEffect(() => {
    if (!containerRef.current) return;
    // Carto Voyager dark-on-light raster tiles — reliable from Cloudflare
    // Worker IPs (OSM tile servers rate-limit shared egress). Permissive CORS.
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          carto: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "&copy; Esri, HERE, Garmin &middot; &copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors",
          },
        },
        layers: [
          { id: "carto-base", type: "raster", source: "carto" },
        ],
      },
      center: PHUKET_CENTER,
      zoom: 10,
      minZoom: 7,           // §11.9 — never let the world repeat
      maxZoom: 17,
      renderWorldCopies: false,
      attributionControl: false,
    });
    mapRef.current = map;
    // Resize on first paint — handles late layout transitions
    setTimeout(() => map.resize(), 100);

    // "load" fires even when no tile arrived.
    map.on("sourcedata", (event) => { if (event.sourceId === "carto" && event.tile) setDrawn(true); });

    map.on("load", () => {
      // Iso source + 3 fill layers
      map.addSource("iso", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      [0, 1, 2].forEach((i) => {
        map.addLayer({
          id: `iso-fill-${i}`,
          type: "fill",
          source: "iso",
          paint: {
            "fill-color": BAND_COLORS[i],
            "fill-opacity": BAND_OPACITY[i],
          },
          filter: ["==", ["get", "band"], i],
        });
        map.addLayer({
          id: `iso-line-${i}`,
          type: "line",
          source: "iso",
          paint: {
            "line-color": BAND_COLORS[i],
            "line-width": 1,
            "line-opacity": 0.85,
          },
          filter: ["==", ["get", "band"], i],
        });
      });

      // Route source + line
      map.addSource("route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "route-casing",
        type: "line",
        source: "route",
        paint: { "line-color": "#000", "line-width": 6, "line-opacity": 0.6 },
      });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        paint: { "line-color": "#f59e0b", "line-width": 3, "line-dasharray": [2, 2] },
      });
    });

    return () => map.remove();
  }, []);

  // Fetch isochrone
  const fetchIso = useCallback(async (lat: number, lng: number) => {
    setLoading("iso");
    setProblem(null);
    setRoute(null);
    setDest(null);
    if (destMarker.current) { destMarker.current.remove(); destMarker.current = null; }
    try {
      const r = await fetch(apiUrl("/api/unl/isochrone"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lng, minutes: [15, 30, 60], mode }),
      });
      if (!r.ok) throw new Error(await problemText(r));
      const data: IsoResponse = await r.json();
      setBands(data.isochrones || []);

      // Project bands onto the map
      const features: GeoJSON.Feature[] = [];
      data.isochrones.forEach((b, i) => {
        if (b.geometry) {
          features.push({
            type: "Feature",
            properties: { band: i, minutes: b.minutes },
            geometry: b.geometry,
          });
        }
      });
      const src = mapRef.current?.getSource("iso") as maplibregl.GeoJSONSource;
      src?.setData({ type: "FeatureCollection", features });

      // Zoom to fit
      if (features.length && mapRef.current) {
        const coords = features.flatMap(extractCoords);
        if (coords.length) {
          const bounds = coords.reduce(
            (b, c) => b.extend(c as [number, number]),
            new maplibregl.LngLatBounds(coords[0] as [number, number], coords[0] as [number, number]),
          );
          mapRef.current.fitBounds(bounds as LngLatBoundsLike, { padding: 60, duration: 800 });
        }
      }
    } catch (err) {
      setBands([]);
      setProblem(err instanceof Error ? err.message : "No answer. Try again.");
    } finally {
      setLoading(null);
    }
  }, [mode]);

  // Fetch route between origin and destination
  const fetchRoute = useCallback(async (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => {
    setLoading("route");
    setProblem(null);
    try {
      const r = await fetch(apiUrl("/api/unl/route"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waypoints: [{ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }] }),
      });
      if (!r.ok) throw new Error(await problemText(r));
      const data: RouteResponse = await r.json();
      setRoute(data);

      // Draw a straight-line approximation between origin/dest (UNL response
      // doesn't include geojson polyline in basic tier — segments give totals,
      // not coords. Real polyline decode is Phase 2.)
      const src = mapRef.current?.getSource("route") as maplibregl.GeoJSONSource;
      src?.setData({
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [[from.lng, from.lat], [to.lng, to.lat]],
          },
        }],
      });
    } catch (err) {
      setRoute(null);
      setProblem(err instanceof Error ? err.message : "No answer. Try again.");
    } finally {
      setLoading(null);
    }
  }, []);

  // Click handler — switches by tool
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onClick = (e: maplibregl.MapMouseEvent) => {
      const { lat, lng } = e.lngLat;
      if (tool === "iso" || !origin) {
        // Set origin and run iso
        if (originMarker.current) originMarker.current.remove();
        originMarker.current = new maplibregl.Marker({ color: "#f59e0b" })
          .setLngLat([lng, lat])
          .addTo(map);
        setOrigin({ lat, lng });
        fetchIso(lat, lng);
      } else {
        // Set destination and route
        if (destMarker.current) destMarker.current.remove();
        destMarker.current = new maplibregl.Marker({ color: "#58a6ff" })
          .setLngLat([lng, lat])
          .addTo(map);
        setDest({ lat, lng });
        fetchRoute(origin, { lat, lng });
      }
    };
    map.on("click", onClick);
    return () => { map.off("click", onClick); };
  }, [tool, origin, fetchIso, fetchRoute]);

  return (
    <>
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          top: 0, left: 0, right: 0, bottom: 0,
          width: "100%", height: "100%",
          background: "#0d1117",
        }}
      />

      {/* Top-left info / tool panel — compact corner overlay (§11 rule) */}
      <div
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          width: "min(300px, calc(100vw - 32px))",
          background: "rgba(13,17,23,0.86)",
          backdropFilter: "blur(8px)",
          border: "1px solid rgba(230,237,243,0.18)",
          padding: 14,
          fontSize: 13,
          zIndex: 10,
        }}
      >
        <h1 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
          Reachability, Phuket
        </h1>
        <div style={{ fontSize: 13, marginBottom: 10, lineHeight: 1.4 }}>
          See how far you can get in <span style={{ color: "#f59e0b" }}>15 / 30 / 60 min</span> by road.
        </div>
        <div style={{ display: "flex", gap: 1, background: "rgba(230,237,243,0.18)", marginBottom: 10 }}>
          {(["iso", "route"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTool(t)}
              style={{
                flex: 1,
                background: tool === t ? "#f59e0b" : "#0d1117",
                color: tool === t ? "#0d1117" : "#e6edf3",
                border: 0, padding: "8px 10px",
                fontSize: 11, cursor: "pointer", fontFamily: "inherit",
                minHeight: 36,
              }}
            >
              {t === "iso" ? "Area" : "Route"}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 1, background: "rgba(230,237,243,0.18)" }}>
          {(["car", "pedestrian"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              style={{
                flex: 1,
                background: mode === m ? "rgba(245,158,11,0.15)" : "#0d1117",
                color: mode === m ? "#f59e0b" : "#a5aeb8",
                border: mode === m ? "1px solid #f59e0b" : "1px solid transparent",
                padding: "6px 10px",
                fontSize: 11, cursor: "pointer", fontFamily: "inherit",
                minHeight: 36,
              }}
            >
              {m === "car" ? "Drive" : "Walk"}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom-left legend / state */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          left: 16,
          width: "min(300px, calc(100vw - 32px))",
          background: "rgba(13,17,23,0.86)",
          backdropFilter: "blur(8px)",
          border: "1px solid rgba(230,237,243,0.18)",
          padding: 14,
          fontSize: 11,
          fontFamily: "var(--font-mono)",
          zIndex: 10,
        }}
      >
        <div style={{ fontSize: 11, color: "#a5aeb8", marginBottom: 8 }}>
          {loading === "iso"   ? "Working out the area" :
           loading === "route" ? "Working out the route" :
           route               ? "Route" :
           bands.length        ? "Reachable area" :
           "Click the map to start"}
        </div>
        {problem && <div role="alert" style={{ color: "#ff7b72", marginBottom: 8 }}>{problem}</div>}
        {!drawn && <div style={{ marginBottom: 8 }}>Background map not loaded yet</div>}
        {bands.length > 0 && !route && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {bands.map((b, i) => (
              <div key={b.minutes} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 16, height: 8, background: BAND_COLORS[i], opacity: 0.8 }} />
                <span>{b.minutes} min {mode === "car" ? "drive" : "walk"}</span>
                {b.error && <span style={{ color: "#ff7b72", marginLeft: "auto", fontSize: 11 }}>no answer</span>}
              </div>
            ))}
          </div>
        )}
        {route && (
          <div style={{ lineHeight: 1.6 }}>
            <div style={{ fontSize: 20, color: "#f59e0b" }}>
              {route.totals.distanceKm} <span style={{ fontSize: 11, color: "#a5aeb8" }}>km</span>
              {", "}
              {route.totals.durationMin} <span style={{ fontSize: 11, color: "#a5aeb8" }}>min</span>
            </div>
            <div style={{ fontSize: 11, color: "#a5aeb8", marginTop: 6 }}>
              By road. The dashed line only joins the two points, it is not the road.
            </div>
          </div>
        )}
        <div style={{ marginTop: 10, fontSize: 11, color: "#a5aeb8" }}>
          UNL Global, GrabMaps
        </div>
      </div>
    </>
  );
}

async function problemText(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? "The routing service did not answer. Try again.";
}

// Extract all [lng,lat] coords from any GeoJSON feature for fitBounds
function extractCoords(f: GeoJSON.Feature): [number, number][] {
  const g = f.geometry;
  if (!g) return [];
  if (g.type === "Polygon") return g.coordinates.flat() as [number, number][];
  if (g.type === "MultiPolygon") return g.coordinates.flat(2) as [number, number][];
  if (g.type === "LineString") return g.coordinates as [number, number][];
  return [];
}
