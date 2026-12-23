"use client";

import { Suspense, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import DashboardArchitectureModal from "../Intelligence/DashboardArchitectureModal";
import DatabaseExplorerModal from "../Intelligence/DatabaseExplorerModal";
import DashboardManualModal from "../Intelligence/DashboardManualModal";
import OperationsPanel from "../Intelligence/OperationsPanel";
import OpsControlStrip from "../Intelligence/OpsControlStrip";
import SignalTicker from "../Intelligence/SignalTicker";
import TopBar from "../Intelligence/TopBar";
import ProvinceDashboard from "../Analytics/ProvinceDashboard";
import BorderMap from "../Map/BorderMap";
import NewsSidebar from "../Intelligence/NewsSidebar";
import ModuleSelector from "../Modules/ModuleSelector";
import { useDarkMode } from "../../hooks/useDarkMode";
import {
  buildScenarioUrl,
  fetchJsonOrNull,
} from "../../lib/client-requests";
import {
  glanceLangFromParam,
  glancePresentation,
  type GlanceLang,
  type OperatorGlance,
} from "../../lib/phone-glance";
import { resolveScenario } from "../../lib/scenario";
import type {
  CityVibesResponse,
  DisasterFeedResponse,
  GovernorBrief,
  MaritimeSecurityResponse,
  MarineStatusResponse,
  MediaWatchResponse,
  OperationsDashboardResponse,
  PhuketVisitorOriginsResponse,
  ProvinceSelection,
  PublicCameraResponse,
  TourismHotspotsResponse,
} from "../../types/dashboard";

export default function WarRoomApp() {
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [glanceLang, setGlanceLang] = useState<GlanceLang>("en");

  return (
    <>
      <Suspense fallback={null}>
        <ScenarioParamBridge onScenarioChange={setScenarioId} onLangChange={setGlanceLang} />
      </Suspense>
      <WarRoomShell scenarioId={scenarioId} glanceLang={glanceLang} />
    </>
  );
}

function ScenarioParamBridge({
  onScenarioChange,
  onLangChange,
}: {
  onScenarioChange: (scenarioId: string | null) => void;
  onLangChange: (lang: GlanceLang) => void;
}) {
  const searchParams = useSearchParams();
  const scenarioId = searchParams.get("scenario");
  const lang = glanceLangFromParam(searchParams.get("lang")) ?? "en";

  useEffect(() => {
    onScenarioChange(scenarioId);
  }, [onScenarioChange, scenarioId]);

  useEffect(() => {
    onLangChange(lang);
    document.documentElement.lang = lang;
  }, [lang, onLangChange]);

  return null;
}

function WarRoomShell({
  scenarioId,
  glanceLang,
}: {
  scenarioId: string | null;
  glanceLang: GlanceLang;
}) {
  const [isDark, toggleDark] = useDarkMode();
  const [selectedProvince, setSelectedProvince] =
    useState<ProvinceSelection | null>(null);
  const [selectedCorridorId, setSelectedCorridorId] = useState("airport-patong");
  const [mobileSheet, setMobileSheet] = useState<"brief" | "news" | null>(null);
  const [operatorGlance, setOperatorGlance] = useState<OperatorGlance | null>(null);
  const sheetPushedRef = useRef(false);
  const mobileSheetRef = useRef<"brief" | "news" | null>(null);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isArchitectureOpen, setIsArchitectureOpen] = useState(false);
  const [isDataExplorerOpen, setIsDataExplorerOpen] = useState(false);
  const [isModuleSelectorOpen, setIsModuleSelectorOpen] = useState(false);
  const [brief, setBrief] = useState<GovernorBrief | null>(null);
  const [disaster, setDisaster] = useState<DisasterFeedResponse | null>(null);
  const [maritimeSecurity, setMaritimeSecurity] =
    useState<MaritimeSecurityResponse | null>(null);
  const [marine, setMarine] = useState<MarineStatusResponse | null>(null);
  const [tourismHotspots, setTourismHotspots] =
    useState<TourismHotspotsResponse | null>(null);
  const [cityVibes, setCityVibes] = useState<CityVibesResponse | null>(null);
  const [mediaWatch, setMediaWatch] = useState<MediaWatchResponse | null>(null);
  const [cameraPayload, setCameraPayload] =
    useState<PublicCameraResponse | null>(null);
  const [visitorOrigins, setVisitorOrigins] =
    useState<PhuketVisitorOriginsResponse | null>(null);
  const [operations, setOperations] =
    useState<OperationsDashboardResponse | null>(null);
  const [operationsSettled, setOperationsSettled] = useState(false);
  const tierOneControllerRef = useRef<AbortController | null>(null);
  const tierOneRequestIdRef = useRef(0);
  const tierTwoControllerRef = useRef<AbortController | null>(null);
  const tierTwoRequestIdRef = useRef(0);

  // Each feed shows as soon as it answers. Waiting for all of them let one slow camera list hide the province's status.
  const loadTierOne = useEffectEvent(async () => {
    const requestId = ++tierOneRequestIdRef.current;
    tierOneControllerRef.current?.abort();
    const controller = new AbortController();
    tierOneControllerRef.current = controller;
    const show = async <T,>(url: string, set: (next: T) => void) => {
      const next = await fetchJsonOrNull<T>(url, { signal: controller.signal });
      if (next && !controller.signal.aborted && requestId === tierOneRequestIdRef.current) set(next);
    };

    await Promise.allSettled([
      show<GovernorBrief>(buildScenarioUrl("/api/governor/brief", scenarioId), setBrief),
      show<MarineStatusResponse>(buildScenarioUrl("/api/marine", scenarioId), setMarine),
      show<TourismHotspotsResponse>(buildScenarioUrl("/api/tourism/hotspots", scenarioId), setTourismHotspots),
      show<CityVibesResponse>(buildScenarioUrl("/api/city-vibes", scenarioId), setCityVibes),
      show<MediaWatchResponse>(buildScenarioUrl("/api/media-watch", scenarioId), setMediaWatch),
      show<PublicCameraResponse>("/api/public-cameras", setCameraPayload),
      show<PhuketVisitorOriginsResponse>("/api/visitor-origins", setVisitorOrigins),
    ]);
  });

  const loadTierTwo = useEffectEvent(async () => {
    const requestId = ++tierTwoRequestIdRef.current;
    tierTwoControllerRef.current?.abort();
    const controller = new AbortController();
    tierTwoControllerRef.current = controller;
    const current = () => !controller.signal.aborted && requestId === tierTwoRequestIdRef.current;
    const show = async <T,>(url: string, set: (next: T) => void) => {
      const next = await fetchJsonOrNull<T>(url, { signal: controller.signal });
      if (next && current()) set(next);
    };

    await Promise.allSettled([
      show<DisasterFeedResponse>(buildScenarioUrl("/api/disaster/brief", scenarioId), setDisaster),
      show<MaritimeSecurityResponse>(buildScenarioUrl("/api/maritime/security", scenarioId), setMaritimeSecurity),
      show<OperationsDashboardResponse>(buildScenarioUrl("/api/operations/dashboard", scenarioId), setOperations)
        .finally(() => { if (current()) setOperationsSettled(true); }),
    ]);
  });

  useEffect(() => {
    void loadTierOne();
    const interval = window.setInterval(() => void loadTierOne(), 2 * 60 * 1000);

    return () => {
      tierOneRequestIdRef.current += 1;
      tierOneControllerRef.current?.abort();
      tierOneControllerRef.current = null;
      window.clearInterval(interval);
    };
  }, [scenarioId]);

  useEffect(() => {
    void loadTierTwo();
    const interval = window.setInterval(() => void loadTierTwo(), 30 * 1000);

    return () => {
      tierTwoRequestIdRef.current += 1;
      tierTwoControllerRef.current?.abort();
      tierTwoControllerRef.current = null;
      window.clearInterval(interval);
    };
  }, [scenarioId]);

  const closeMobileSheet = useCallback(() => {
    setMobileSheet(null);
    if (sheetPushedRef.current) {
      sheetPushedRef.current = false;
      history.back();
    }
  }, []);

  const toggleMobileSheet = (next: "brief" | "news") => {
    if (mobileSheetRef.current === next) {
      closeMobileSheet();
      return;
    }
    if (mobileSheetRef.current === null) {
      history.pushState({ phoneSheet: next }, "");
      sheetPushedRef.current = true;
    } else {
      history.replaceState({ phoneSheet: next }, "");
    }
    setMobileSheet(next);
  };

  const onOperatorGlance = useCallback(
    (glance: OperatorGlance) => {
      setOperatorGlance((current) => {
        if (
          current &&
          current.corridor === glance.corridor &&
          current.arrivals === glance.arrivals &&
          current.buses === glance.buses &&
          current.roads === glance.roads &&
          current.boats === glance.boats
        ) {
          return current;
        }
        return glance;
      });
    },
    [],
  );

  useEffect(() => {
    mobileSheetRef.current = mobileSheet;
  }, [mobileSheet]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && mobileSheetRef.current) closeMobileSheet();
    };
    const onPop = () => {
      if (!sheetPushedRef.current) return;
      sheetPushedRef.current = false;
      setMobileSheet(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
    };
  }, [closeMobileSheet]);

  const openManual = () => {
    setIsArchitectureOpen(false);
    setIsDataExplorerOpen(false);
    setIsManualOpen(true);
  };

  const openArchitecture = () => {
    setIsManualOpen(false);
    setIsDataExplorerOpen(false);
    setIsArchitectureOpen(true);
  };

  const openDataExplorer = () => {
    setIsManualOpen(false);
    setIsArchitectureOpen(false);
    setIsDataExplorerOpen(true);
  };

  return (
    <main
      id="main-content"
      tabIndex={-1}
      data-surface="phuket-dashboard"
      className="relative flex h-[calc(100dvh/var(--wall))] max-h-[calc(100dvh/var(--wall))] w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--ink)]"
    >
      <TopBar
        brief={brief}
        drill={resolveScenario(scenarioId) !== "live"}
        onOpenManual={openManual}
        onOpenArchitecture={openArchitecture}
        onOpenDataExplorer={openDataExplorer}
        onOpenModuleSelector={() => setIsModuleSelectorOpen(true)}
        isDark={isDark}
        onToggleDark={toggleDark}
        operatorGlance={operatorGlance}
        glanceLang={glanceLang}
      />

      <OpsControlStrip
        operations={operations}
        cameraFeed={cameraPayload}
        unavailable={operationsSettled && (!operations || operations.ok === false)}
      />

      <section className="relative flex min-h-0 flex-1 overflow-hidden border-t border-[var(--line)]">
        <aside
          aria-label="Regional intelligence stream"
          className="hidden w-[260px] shrink-0 xl:block 2xl:w-[300px] wall:w-[440px]"
        >
          <NewsSidebar drill={resolveScenario(scenarioId) !== "live"} />
        </aside>

        <section
          aria-label="Operational map"
          className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden"
        >
          <BorderMap
            onProvinceSelect={setSelectedProvince}
            selectedCorridorId={selectedCorridorId}
            onCorridorSelect={setSelectedCorridorId}
            disasterFeed={disaster}
            maritimeSecurityFeed={maritimeSecurity}
            cameraFeed={cameraPayload}
            tourismFeed={tourismHotspots}
            scenarioId={scenarioId}
            onOperatorGlance={onOperatorGlance}
          />
        </section>

        <aside
          aria-label="Operations desk"
          className="hidden w-[360px] shrink-0 xl:block 2xl:w-[420px]"
        >
          <OperationsPanel
            data={operations}
            brief={brief}
            visitorOrigins={visitorOrigins}
            unavailable={operationsSettled && (!operations || operations.ok === false)}
          />
        </aside>
      </section>

      <div className="relative z-[60] shrink-0 xl:hidden">
        {mobileSheet ? (
          <div
            id="phone-intel-sheet"
            role="region"
            aria-label={mobileSheet === "brief" ? "Brief" : "News"}
            className="absolute inset-x-0 bottom-full flex h-[min(46dvh,420px)] max-h-[calc(100dvh-8rem)] flex-col overflow-hidden border-t border-[var(--line)] bg-[var(--bg-raised)]"
          >
            {mobileSheet === "brief" ? (
              <div className="flex h-full min-h-0 flex-col">
                <GlanceBrief glance={operatorGlance} lang={glanceLang} />
                <div className="min-h-0 flex-1">
                  <OperationsPanel
                    data={operations}
                    brief={brief}
                    visitorOrigins={visitorOrigins}
                    unavailable={operationsSettled && (!operations || operations.ok === false)}
                  />
                </div>
              </div>
            ) : (
              <NewsSidebar drill={resolveScenario(scenarioId) !== "live"} />
            )}
          </div>
        ) : null}
        <div
          data-phone-dock=""
          className="phone-dock flex h-14 max-h-14 min-h-0 w-full min-w-0 max-w-full items-stretch overflow-hidden border-t border-[var(--line)] bg-[var(--bg-raised)]"
        >
          <div className="min-w-0 flex-1 overflow-hidden">
            <SignalTicker
              scroll
              brief={brief}
              marine={marine}
              cityVibes={cityVibes}
              mediaWatch={mediaWatch}
              disaster={disaster}
              cameraCount={cameraPayload?.verifiedLiveCount}
            />
          </div>
          <div
            role="group"
            aria-label="Open brief or news"
            className="flex shrink-0 border-l border-[var(--line)]"
          >
            <button
              type="button"
              aria-expanded={mobileSheet === "brief"}
              aria-controls="phone-intel-sheet"
              onClick={() => toggleMobileSheet("brief")}
              className={`flex h-full w-[4.5rem] items-center justify-center border-r border-[var(--line)] px-2 text-[11px] font-bold first-letter:uppercase ${
                mobileSheet === "brief"
                  ? "bg-[var(--ink)] text-[var(--bg)]"
                  : "text-[var(--ink)]"
              }`}
            >
              Brief
            </button>
            <button
              type="button"
              aria-expanded={mobileSheet === "news"}
              aria-controls="phone-intel-sheet"
              onClick={() => toggleMobileSheet("news")}
              className={`flex h-full w-[4.5rem] items-center justify-center px-2 text-[11px] font-bold first-letter:uppercase ${
                mobileSheet === "news"
                  ? "bg-[var(--ink)] text-[var(--bg)]"
                  : "text-[var(--ink)]"
              }`}
            >
              News
            </button>
          </div>
        </div>
      </div>

      <div className="hidden shrink-0 border-t border-[var(--line)] xl:block">
        <SignalTicker
          brief={brief}
          marine={marine}
          cityVibes={cityVibes}
          mediaWatch={mediaWatch}
          disaster={disaster}
          cameraCount={cameraPayload?.verifiedLiveCount}
        />
      </div>

      <ProvinceDashboard
        province={selectedProvince}
        onClose={() => setSelectedProvince(null)}
      />
      <DashboardManualModal
        isOpen={isManualOpen}
        onClose={() => setIsManualOpen(false)}
      />
      <DashboardArchitectureModal
        isOpen={isArchitectureOpen}
        onClose={() => setIsArchitectureOpen(false)}
      />
      <DatabaseExplorerModal
        isOpen={isDataExplorerOpen}
        onClose={() => setIsDataExplorerOpen(false)}
      />
      {isModuleSelectorOpen ? (
        <ModuleSelector onClose={() => setIsModuleSelectorOpen(false)} />
      ) : null}
    </main>
  );
}

function GlanceBrief({
  glance,
  lang,
}: {
  glance: OperatorGlance | null;
  lang: GlanceLang;
}) {
  const view = glancePresentation(lang, glance);
  return (
    <dl className="shrink-0 border-b border-[var(--line)] px-3 py-2 text-[11px] leading-4">
      {view.brief.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-3 py-0.5">
          <dt className="min-w-0 text-[var(--muted)]">{row.label}</dt>
          <dd className="shrink-0 font-mono text-[13px] font-bold tabular-nums text-[var(--ink)]">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
