"use client";
import { COMMUNITY, COMMUNITY_CENTER } from "@/lib/community";
import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useMemo, useRef, useState } from "react";
import Map, {
  Marker,
  NavigationControl,
  type MapMouseEvent,
} from "react-map-gl/maplibre";
import {
  Building2,
  Crosshair,
  EyeOff,
  HeartHandshake,
  ListFilter,
  MapPin,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { ReportSheet, takeDraft, type Draft, type Pin } from "./report-sheet";
import { Welcome } from "./welcome";
import { NeedActions } from "@/components/need-actions";
import { formatWhen } from "@/lib/format";
import { statusLabels, type MapNeed } from "@/lib/needs";

export type { MapNeed };
const detail = {
  public_cleanup: {
    label: "Community-ready",
    icon: Sparkles,
    className: "ready",
  },
  city_hazard: { label: "City referral", icon: Building2, className: "city" },
  neighbor_help: {
    label: "Neighbor support",
    icon: HeartHandshake,
    className: "neighbor",
  },
};
type MapView = "streets" | "3d" | "satellite";
const rasterStyle = (tiles: string, attribution: string, maxzoom = 19) => ({
  version: 8 as const,
  sources: {
    basemap: {
      type: "raster" as const,
      tiles: [tiles],
      tileSize: 256,
      attribution,
      maxzoom,
    },
  },
  layers: [{ id: "basemap", type: "raster" as const, source: "basemap" }],
});
const streetStyle = rasterStyle(
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
);
const satelliteStyle = rasterStyle(
  "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}",
  "Imagery courtesy U.S. Geological Survey",
  16,
);

export function MapWorkspace({
  initialNeeds,
  signedIn,
  privateEnabled,
  demo,
}: {
  initialNeeds: MapNeed[];
  signedIn: boolean;
  privateEnabled: boolean;
  demo: boolean;
}) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picking, setPicking] = useState(false);
  const detailRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  // Keep the large WebGL bundle out of the landing view. The server-rendered
  // list and report flow remain available independently of the map.
  const [mapVisible, setMapVisible] = useState(false);
  useEffect(() => {
    const shell = mapRef.current;
    if (!shell || !("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setMapVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setMapVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "40px" });
    observer.observe(shell);
    return () => observer.disconnect();
  }, []);
  function selectReport(id: string) {
    setSelectedId(id);
    requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: "nearest" });
    });
  }
  function startReport(pin: Pin | null = null) {
    setDraft({ category: "neighborhood_cleanup", pin, area: "", step: 1 });
  }
  useEffect(() => {
    if (
      !signedIn ||
      !privateEnabled ||
      !new URLSearchParams(window.location.search).has("resumeReport")
    )
      return;
    const frame = requestAnimationFrame(() => {
      window.history.replaceState(null, "", "/#explore");
      setDraft(takeDraft());
    });
    return () => cancelAnimationFrame(frame);
  }, [signedIn, privateEnabled]);
  const [view, setView] = useState<MapView>("streets");
  const [mapError, setMapError] = useState(false);
  const [camera, setCamera] = useState({
    ...COMMUNITY_CENTER,
    zoom: 12.2,
  });
  function changeView(next: MapView) {
    setMapError(false);
    setView(next);
  }

  const shown = useMemo(
    () =>
      initialNeeds.filter(
        (n) =>
          (filter === "all" || n.kind === filter) &&
          `${n.title} ${n.category} ${n.location}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [initialNeeds, filter, query],
  );
  const selected = shown.find((n) => n.id === selectedId) ?? null;
  function mapClick(event: MapMouseEvent) {
    const pin = {
      latitude: event.lngLat.lat,
      longitude: event.lngLat.wrap().lng,
    };
    if (picking && draft) {
      setDraft({ ...draft, pin });
      setPicking(false);
    } else startReport(pin);
  }
  return (
    <>
      <Welcome
        onReport={() => (picking ? setPicking(false) : startReport())}
        demo={demo}
      />
      <section className="explore" id="explore">
        <div className="explore-heading">
          <div>
            <p className="eyebrow">{COMMUNITY}, TX</p>
            <h2>Community board</h2>
          </div>
          <button
            className="report-cta"
            onClick={() => (picking ? setPicking(false) : startReport())}
          >
            <Plus size={18} />
            {picking ? "Return to report" : "New report"}
          </button>
        </div>
        {demo && (
          <p className="demo-banner">
            Showing sample reports. Connect a database to start the live
            community map.
          </p>
        )}
        <noscript>
          <style>{`
            .home .workspace, .welcome-links .start, .home .report-cta { display:none }
          `}</style>
          <p>Enable JavaScript to use the map or report a need.</p>
          <ul className="static-list">
            {!initialNeeds.length && <li>No approved reports yet.</li>}
            {initialNeeds.map((need) => (
              <li key={need.id}>
                {demo ? need.title : <a href={`/needs/${need.id}`}>{need.title}</a>}
                {" · "}{detail[need.kind as keyof typeof detail].label} · {statusLabels[need.status] ?? need.status}
              </li>
            ))}
          </ul>
        </noscript>
        <div className="workspace">
          <aside className="need-list">
            <label className="search">
              <Search size={18} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search needs or streets"
                placeholder="Search needs or streets"
              />
            </label>
            <div className="filter-row">
              <ListFilter size={16} />
              {[
                ["all", "All"],
                ["public_cleanup", "Community"],
                ["city_hazard", "City"],
                ...(privateEnabled ? [["neighbor_help", "Neighbor"]] : []),
              ].map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  className={filter === value ? "active" : ""}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="result-count" role="status">
              {shown.length} nearby {shown.length === 1 ? "need" : "needs"}
            </div>
            <div className="results">
              {shown.length === 0 && initialNeeds.length > 0 && (
                <div className="empty-note">
                  No reports match.{" "}
                  <button
                    className="text-link"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                  >
                    Clear search and filters
                  </button>
                </div>
              )}
              {initialNeeds.length === 0 && (
                <p className="empty-note">
                  No approved reports yet. Choose “Report a need” to submit one.
                  A map pin is optional.
                </p>
              )}
              {shown.map((need) => {
                const d = detail[need.kind as keyof typeof detail];
                const Icon = d.icon;
                return (
                  <button
                    className={`result-card ${selectedId === need.id ? "selected" : ""}`}
                    key={need.id}
                    aria-pressed={selectedId === need.id}
                    onClick={() => selectReport(need.id)}
                  >
                    <div>
                      <span className={`status ${d.className}`}>
                        <Icon size={13} />
                        {d.label}
                      </span>
                      <small>
                        {statusLabels[need.status] ?? need.status} ·{" "}
                        {formatWhen(need.createdAt)}
                        {need.requestType === "jump_start"
                          ? " · Jump start"
                          : ""}
                      </small>
                    </div>
                    <strong>{need.title}</strong>
                    <p>
                      <MapPin size={14} />
                      {need.location}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>
          <div className="map-shell" ref={mapRef} tabIndex={-1}>
            {mapVisible && <Map
              cooperativeGestures
              key={view}
              initialViewState={{
                ...camera,
                zoom: view === "3d" ? Math.max(camera.zoom, 14) : camera.zoom,
                pitch: view === "3d" ? 60 : 0,
                bearing: view === "3d" ? -20 : 0,
              }}
              onMoveEnd={(event) => {
                const { longitude, latitude, zoom } = event.viewState;
                setCamera({ longitude, latitude, zoom });
              }}
              mapStyle={
                view === "3d"
                  ? "https://tiles.openfreemap.org/styles/bright"
                  : view === "satellite"
                    ? satelliteStyle
                    : streetStyle
              }
              onClick={mapClick}
              onError={() => setMapError(true)}
              onLoad={(event) => {
                if (view === "3d" && event.target.getSource("openmaptiles"))
                  event.target.addLayer({
                    id: "buildings-3d",
                    type: "fill-extrusion",
                    source: "openmaptiles",
                    "source-layer": "building",
                    minzoom: 14,
                    paint: {
                      "fill-extrusion-color": "#c7b9a5",
                      "fill-extrusion-height": [
                        "coalesce",
                        ["get", "render_height"],
                        ["get", "height"],
                        10,
                      ],
                      "fill-extrusion-base": [
                        "coalesce",
                        ["get", "render_min_height"],
                        ["get", "min_height"],
                        0,
                      ],
                      "fill-extrusion-opacity": 0.8,
                    },
                  });
              }}
              cursor="crosshair"
            >
              <NavigationControl
                position="bottom-right"
                showCompass={view === "3d"}
              />
              {shown
                .filter(
                  (need) => need.latitude !== null && need.longitude !== null,
                )
                .map((need) => (
                  <Marker
                    key={need.id}
                    longitude={need.longitude!}
                    latitude={need.latitude!}
                    anchor="bottom"
                  >
                    <button
                      aria-label={`View ${need.title}`}
                      className={`map-pin ${need.kind} ${selectedId === need.id ? "active" : ""} ${need.approximate ? "approximate" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectReport(need.id);
                      }}
                    >
                      <span />
                    </button>
                  </Marker>
                ))}
              {draft?.pin && (
                <Marker
                  longitude={draft.pin.longitude}
                  latitude={draft.pin.latitude}
                  anchor="bottom"
                >
                  <div className="new-pin">
                    <MapPin />
                  </div>
                </Marker>
              )}
            </Map>}
            <div className="map-tip">
              <Crosshair size={16} />
              Tap anywhere to report at that spot
            </div>
            <div className="map-views" role="group" aria-label="Map view">
              {(["streets", "3d", "satellite"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => changeView(option)}
                >
                  {option === "streets"
                    ? "Streets"
                    : option === "3d"
                      ? "3D"
                      : "Satellite"}
                </button>
              ))}
            </div>
            {mapError && (
              <div className="map-error" role="status">
                Map tiles could not load. Use the list or report without a pin.
              </div>
            )}
            {selected && !draft && (
              <article
                ref={detailRef}
                tabIndex={-1}
                key={selected.id}
                aria-label={selected.title}
                className="map-detail"
              >
                <button
                  className="detail-close"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close details"
                >
                  <X size={17} />
                </button>
                <div className="detail-tags">
                  <span
                    className={`status ${detail[selected.kind as keyof typeof detail].className}`}
                  >
                    {detail[selected.kind as keyof typeof detail].label}
                  </span>
                  <span className="status-pill">
                    {statusLabels[selected.status] ?? selected.status}
                  </span>
                </div>
                <h3>{selected.title}</h3>
                <p>{selected.description}</p>
                {selected.requestType === "jump_start" && (
                  <p className="equipment-hint">
                    Needs:{" "}
                    {selected.requiredEquipment?.join(" or ") ||
                      "jump-start equipment"}
                    {selected.vehicleType
                      ? ` · ${selected.vehicleType === "passenger_car" ? "passenger car" : "light truck"}`
                      : ""}
                  </p>
                )}
                {selected.privateLocationDetails && (
                  <p className="private-location-detail">
                    {selected.privateLocationDetails}
                  </p>
                )}
                <div className="detail-location">
                  {selected.approximate ? (
                    <EyeOff size={17} />
                  ) : (
                    <MapPin size={17} />
                  )}
                  {selected.privateLocation ?? selected.location},{" "}
                  {selected.city}
                </div>
                <NeedActions need={selected} />
              </article>
            )}
          </div>
        </div>
        {draft && (
          <ReportSheet
            draft={draft}
            privateEnabled={privateEnabled}
            signedIn={signedIn}
            demo={demo}
            close={() => setDraft(null)}
            picking={picking}
            changePin={(pin) =>
              setDraft((current) =>
                current === draft ? { ...current, pin } : current,
              )
            }
            pickPoint={() => {
              setPicking(true);
              setSelectedId(null);
              requestAnimationFrame(() => {
                mapRef.current?.focus();
                mapRef.current?.scrollIntoView({ block: "center" });
              });
            }}
          />
        )}
      </section>
    </>
  );
}
