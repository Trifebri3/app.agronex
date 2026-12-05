import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  Wallet,
  X,
} from 'lucide-react';
import type { Farm, Plot, PolygonGeometry } from '@/types/api';

const TILE_SIZE = 256;
const EARTH_RADIUS_M = 6378137;
const DEFAULT_LAT = -6.8265; // Lembang / Bandung highland agricultural default
const DEFAULT_LNG = 107.6186;

const POLYGON_COLORS = [
  { hex: '#10b981', name: 'Hijau Emerald' },
  { hex: '#0ea5e9', name: 'Biru Langit' },
  { hex: '#f59e0b', name: 'Kuning Amber' },
  { hex: '#f43f5e', name: 'Merah Muda' },
  { hex: '#8b5cf6', name: 'Ungu Violet' },
  { hex: '#14b8a6', name: 'Teal' },
];

const INDONESIA_PRESETS = [
  { label: 'Lembang, Bandung', lat: -6.8118, lng: 107.6175 },
  { label: 'Ciwidey, Bandung', lat: -7.0933, lng: 107.4494 },
  { label: 'Garut, Jawa Barat', lat: -7.2279, lng: 107.9087 },
  { label: 'Batu, Malang', lat: -7.8671, lng: 112.5239 },
  { label: 'Bogor, Jawa Barat', lat: -6.5971, lng: 106.806 },
  { label: 'Magelang, Jateng', lat: -7.4797, lng: 110.2177 },
];

type BasemapType = 'satellite' | 'street' | 'grid';

export type DrawTarget =
  | { kind: 'farm' }
  | { kind: 'new_plot' }
  | { kind: 'edit_plot'; plot: Plot };

interface InteractiveFarmMapProps {
  farm: Farm;
  plots: Plot[];
  plotCosts?: Record<string, { expense: number; income: number }>;
  onSaveFarmPolygon: (geometry: PolygonGeometry, center: { lat: number; lng: number }) => Promise<void> | void;
  onSavePlotPolygon: (plot: Plot, geometry: PolygonGeometry) => Promise<void> | void;
  onCreatePlotFromPolygon: (geometry: PolygonGeometry) => void;
  onQuickLogExpenseForPlot?: (plotId: string) => void;
  isSaving?: boolean;
}

function clampLat(lat: number): number {
  return Math.max(-85.0511, Math.min(85.0511, lat));
}

function project(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const siny = Math.sin((clampLat(lat) * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + siny) / (1 - siny)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function unproject(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: clampLat(lat), lng };
}

/**
 * Geodesic polygon area in m² (spherical excess approximation, accurate for agricultural plots).
 */
export function calculatePolygonAreaM2(coords: Array<[number, number]>): number {
  if (coords.length < 3) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let total = 0;
  for (let i = 0; i < coords.length; i++) {
    const [lat1, lng1] = coords[i];
    const [lat2, lng2] = coords[(i + 1) % coords.length];
    total += toRad(lng2 - lng1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/**
 * Geodesic polygon perimeter in meters via Haversine formula.
 */
export function calculatePolygonPerimeterM(coords: Array<[number, number]>): number {
  if (coords.length < 2) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let dist = 0;
  const segments = coords.length >= 3 ? coords.length : coords.length - 1;
  for (let i = 0; i < segments; i++) {
    const [lat1, lng1] = coords[i];
    const [lat2, lng2] = coords[(i + 1) % coords.length];
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    dist += 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return dist;
}

function getPolygonCentroid(coords: Array<[number, number]>): { lat: number; lng: number } {
  if (coords.length === 0) {
    return { lat: DEFAULT_LAT, lng: DEFAULT_LNG };
  }
  let latSum = 0;
  let lngSum = 0;
  for (const [lat, lng] of coords) {
    latSum += lat;
    lngSum += lng;
  }
  return { lat: latSum / coords.length, lng: lngSum / coords.length };
}

function formatAreaLabel(areaM2: number): string {
  if (areaM2 >= 10000) {
    return `${(areaM2 / 10000).toFixed(2)} ha (${Math.round(areaM2).toLocaleString('id-ID')} m²)`;
  }
  return `${Math.round(areaM2).toLocaleString('id-ID')} m² (${(areaM2 / 10000).toFixed(3)} ha)`;
}

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

function getTileUrl(basemap: BasemapType, z: number, x: number, y: number): string {
  const maxTile = Math.pow(2, z);
  const wrappedX = ((x % maxTile) + maxTile) % maxTile;
  if (basemap === 'satellite') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wrappedX}`;
  }
  return `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
}

export function InteractiveFarmMap({
  farm,
  plots,
  plotCosts = {},
  onSaveFarmPolygon,
  onSavePlotPolygon,
  onCreatePlotFromPolygon,
  onQuickLogExpenseForPlot,
  isSaving = false,
}: InteractiveFarmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 800, height: 420 });

  // Initial center: farm polygon centroid -> first plot centroid -> farm lat/lng -> Indonesia highland default
  const initialCenter = useMemo(() => {
    if (farm.geometry?.coordinates && farm.geometry.coordinates.length >= 3) {
      return getPolygonCentroid(farm.geometry.coordinates);
    }
    const plotWithPoly = plots.find((p) => p.geometry?.coordinates && p.geometry.coordinates.length >= 3);
    if (plotWithPoly?.geometry?.coordinates) {
      return getPolygonCentroid(plotWithPoly.geometry.coordinates);
    }
    if (farm.latitude !== null && farm.longitude !== null) {
      return { lat: farm.latitude, lng: farm.longitude };
    }
    return { lat: DEFAULT_LAT, lng: DEFAULT_LNG };
  }, [farm.geometry, farm.latitude, farm.longitude, plots]);

  const [center, setCenter] = useState(initialCenter);
  const [zoom, setZoom] = useState(17);
  const [basemap, setBasemap] = useState<BasemapType>('satellite');
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [coordPanelOpen, setCoordPanelOpen] = useState(false);
  const [coordInput, setCoordInput] = useState(`${initialCenter.lat.toFixed(5)}, ${initialCenter.lng.toFixed(5)}`);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Drawing state
  const [drawTarget, setDrawTarget] = useState<DrawTarget | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [draftColor, setDraftColor] = useState<string>(POLYGON_COLORS[0].hex);

  // Pointer drag state for panning or vertex dragging
  const dragRef = useRef<{
    mode: 'pan' | 'vertex';
    vertexIndex?: number;
    startClientX: number;
    startClientY: number;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const centerWorld = useMemo(() => project(center.lat, center.lng, zoom), [center.lat, center.lng, zoom]);

  const latLngToScreen = (lat: number, lng: number): { x: number; y: number } => {
    const pt = project(lat, lng, zoom);
    return {
      x: pt.x - centerWorld.x + viewport.width / 2,
      y: pt.y - centerWorld.y + viewport.height / 2,
    };
  };

  const screenToLatLng = (sx: number, sy: number): { lat: number; lng: number } => {
    const wx = centerWorld.x + (sx - viewport.width / 2);
    const wy = centerWorld.y + (sy - viewport.height / 2);
    return unproject(wx, wy, zoom);
  };

  // Compute visible tiles for current viewport
  const tiles = useMemo(() => {
    if (basemap === 'grid') {
      return [];
    }
    const halfW = viewport.width / 2;
    const halfH = viewport.height / 2;
    const minTileX = Math.floor((centerWorld.x - halfW) / TILE_SIZE) - 1;
    const maxTileX = Math.floor((centerWorld.x + halfW) / TILE_SIZE) + 1;
    const minTileY = Math.floor((centerWorld.y - halfH) / TILE_SIZE) - 1;
    const maxTileY = Math.floor((centerWorld.y + halfH) / TILE_SIZE) + 1;
    const maxIndex = Math.pow(2, zoom);

    const list: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) {
          continue;
        }
        list.push({
          key: `${basemap}-${zoom}-${tx}-${ty}`,
          url: getTileUrl(basemap, zoom, tx, ty),
          left: tx * TILE_SIZE - centerWorld.x + halfW,
          top: ty * TILE_SIZE - centerWorld.y + halfH,
        });
      }
    }
    return list;
  }, [basemap, centerWorld.x, centerWorld.y, viewport.height, viewport.width, zoom]);

  const fitAllPolygons = () => {
    const allCoords: Array<[number, number]> = [];
    if (farm.geometry?.coordinates) {
      allCoords.push(...farm.geometry.coordinates);
    }
    for (const p of plots) {
      if (p.geometry?.coordinates) {
        allCoords.push(...p.geometry.coordinates);
      }
    }
    if (allCoords.length === 0) {
      setCenter(initialCenter);
      setZoom(17);
      return;
    }

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const [lat, lng] of allCoords) {
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
    }
    setCenter({ lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 });

    // Pick best zoom level to fit bounds with padding
    for (let z = 19; z >= 12; z--) {
      const sw = project(minLat, minLng, z);
      const ne = project(maxLat, maxLng, z);
      const spanW = Math.abs(ne.x - sw.x);
      const spanH = Math.abs(sw.y - ne.y);
      if (spanW < viewport.width * 0.72 && spanH < viewport.height * 0.72) {
        setZoom(z);
        return;
      }
    }
    setZoom(14);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGpsError('Browser tidak mendukung GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCenter(next);
        setZoom(18);
        setCoordInput(`${next.lat.toFixed(5)}, ${next.lng.toFixed(5)}`);
      },
      () => {
        setGpsLoading(false);
        setGpsError('Izin lokasi GPS ditolak atau sinyal tidak tersedia.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleJumpCoordinate = () => {
    const parts = coordInput.split(',').map((s) => Number(s.trim()));
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      setCenter({ lat: clampLat(parts[0]), lng: Math.max(-180, Math.min(180, parts[1])) });
      setZoom(17);
      setCoordPanelOpen(false);
    }
  };

  const startDrawing = (target: DrawTarget) => {
    setSelectedPlotId(null);
    setDrawTarget(target);
    if (target.kind === 'farm') {
      setDraftPoints(farm.geometry?.coordinates ?? []);
      setDraftColor(farm.geometry?.color ?? '#10b981');
    } else if (target.kind === 'edit_plot') {
      setDraftPoints(target.plot.geometry?.coordinates ?? []);
      setDraftColor(target.plot.geometry?.color ?? POLYGON_COLORS[1].hex);
    } else {
      setDraftPoints([]);
      setDraftColor(POLYGON_COLORS[(plots.length + 1) % POLYGON_COLORS.length].hex);
    }
  };

  const cancelDrawing = () => {
    setDrawTarget(null);
    setDraftPoints([]);
  };

  const handleCommitDrawing = async () => {
    if (!drawTarget || draftPoints.length < 3) {
      return;
    }
    const area_m2 = Math.round(calculatePolygonAreaM2(draftPoints) * 100) / 100;
    const perimeter_m = Math.round(calculatePolygonPerimeterM(draftPoints) * 10) / 10;
    const geometry: PolygonGeometry = {
      type: 'Polygon',
      coordinates: draftPoints,
      color: draftColor,
      area_m2,
      perimeter_m,
    };

    if (drawTarget.kind === 'farm') {
      const centroid = getPolygonCentroid(draftPoints);
      await onSaveFarmPolygon(geometry, centroid);
      cancelDrawing();
    } else if (drawTarget.kind === 'edit_plot') {
      await onSavePlotPolygon(drawTarget.plot, geometry);
      cancelDrawing();
    } else {
      onCreatePlotFromPolygon(geometry);
      cancelDrawing();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWorldX: centerWorld.x,
      startWorldY: centerWorld.y,
      moved: false,
    };
  };

  const handleVertexPointerDown = (index: number, e: React.PointerEvent<SVGCircleElement>) => {
    e.stopPropagation();
    containerRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'vertex',
      vertexIndex: index,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWorldX: centerWorld.x,
      startWorldY: centerWorld.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true;
    }

    if (drag.mode === 'vertex' && drag.vertexIndex !== undefined && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const { lat, lng } = screenToLatLng(e.clientX - rect.left, e.clientY - rect.top);
      setDraftPoints((prev) => {
        const next = [...prev];
        next[drag.vertexIndex!] = [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
        return next;
      });
      return;
    }

    if (drag.moved && drag.mode === 'pan') {
      const nextCenter = unproject(drag.startWorldX - dx, drag.startWorldY - dy, zoom);
      setCenter(nextCenter);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved || drag.mode !== 'pan') {
      return;
    }

    // It was a clean tap/click!
    if (drawTarget && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const { lat, lng } = screenToLatLng(e.clientX - rect.left, e.clientY - rect.top);
      setDraftPoints((prev) => [...prev, [Number(lat.toFixed(6)), Number(lng.toFixed(6))]]);
    } else {
      setSelectedPlotId(null);
    }
  };

  const draftAreaM2 = useMemo(() => calculatePolygonAreaM2(draftPoints), [draftPoints]);
  const draftPerimeterM = useMemo(() => calculatePolygonPerimeterM(draftPoints), [draftPoints]);

  const selectedPlot = useMemo(
    () => plots.find((p) => p.id === selectedPlotId) ?? null,
    [plots, selectedPlotId],
  );

  const mappedPlotsCount = plots.filter((p) => (p.geometry?.coordinates?.length ?? 0) >= 3).length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
      {/* Toolbar Header Peta */}
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">Peta Interaktif &amp; Pemetaan Polygon</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              {mappedPlotsCount}/{plots.length} Plot Terpetakan
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Tandai batas lahan &amp; plot secara polygon untuk kalkulasi luas otomatis (m²/ha) dan manajemen per blok.
          </p>
        </div>

        {/* Tombol Mulai Gambar Polygon */}
        {!drawTarget && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => startDrawing({ kind: 'farm' })}
              className="tap-scale inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-emerald-700" />
              {farm.geometry?.coordinates?.length ? 'Edit Batas Lahan' : 'Tandai Batas Lahan'}
            </button>
            <button
              type="button"
              onClick={() => startDrawing({ kind: 'new_plot' })}
              className="tap-scale inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Gambar Polygon Plot Baru
            </button>
          </div>
        )}
      </div>

      {/* Mode Menggambar Banner Aktif */}
      {drawTarget && (
        <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-emerald-950">
              <p className="font-bold">
                {drawTarget.kind === 'farm'
                  ? 'Mode Gambar: Batas Utama Lahan'
                  : drawTarget.kind === 'edit_plot'
                    ? `Mode Edit Polygon: ${drawTarget.plot.name}`
                    : 'Mode Gambar: Polygon Plot / Blok Baru'}
              </p>
              <p className="text-[11px] text-emerald-800">
                Ketuk/klik pada peta untuk menaruh titik sudut (min. 3 titik). Geser titik lingkaran putih untuk
                merapikan batas.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {POLYGON_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  onClick={() => setDraftColor(c.hex)}
                  className={`w-5 h-5 rounded-full cursor-pointer border-2 transition-transform ${
                    draftColor === c.hex ? 'border-slate-900 scale-115' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 font-semibold text-emerald-900">
                Titik: {draftPoints.length}
              </span>
              {draftPoints.length >= 3 && (
                <>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 font-bold text-emerald-800">
                    Luas: {formatAreaLabel(draftAreaM2)}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 font-medium text-slate-700">
                    Keliling: {Math.round(draftPerimeterM).toLocaleString('id-ID')} m
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={draftPoints.length === 0}
                onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo
              </button>
              <button
                type="button"
                disabled={draftPoints.length === 0}
                onClick={() => setDraftPoints([])}
                className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Ulang
              </button>
              <button
                type="button"
                onClick={cancelDrawing}
                className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Batal
              </button>
              <button
                type="button"
                disabled={draftPoints.length < 3 || isSaving}
                onClick={() => void handleCommitDrawing()}
                className="tap-scale inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-40 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                {isSaving ? 'Menyimpan...' : 'Simpan Polygon'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kanvas Peta Satelit Interaktif */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.max(12, Math.min(19, z + (e.deltaY < 0 ? 1 : -1))));
        }}
        className={`relative w-full h-[360px] sm:h-[430px] overflow-hidden select-none touch-none ${
          drawTarget ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
        style={{
          backgroundColor: '#0f2922',
          backgroundImage:
            'linear-gradient(to right, rgba(16,185,129,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.16) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      >
        {/* Tile Layer */}
        {tiles.map((t) => (
          <img
            key={t.key}
            src={t.url}
            alt=""
            draggable={false}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="absolute pointer-events-none select-none"
            style={{
              width: TILE_SIZE,
              height: TILE_SIZE,
              left: Math.round(t.left),
              top: Math.round(t.top),
            }}
          />
        ))}

        {/* SVG Polygon & Label Overlay */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {/* Batas Utama Lahan */}
          {farm.geometry?.coordinates &&
            farm.geometry.coordinates.length >= 3 &&
            drawTarget?.kind !== 'farm' && (() => {
              const pts = farm.geometry.coordinates.map(([lat, lng]) => latLngToScreen(lat, lng));
              const polyStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
              return (
                <g>
                  <polygon
                    points={polyStr}
                    fill={farm.geometry.color ?? '#10b981'}
                    fillOpacity={0.14}
                    stroke={farm.geometry.color ?? '#10b981'}
                    strokeWidth={3}
                    strokeDasharray="8 5"
                  />
                </g>
              );
            })()}

          {/* Polygon Setiap Plot */}
          {plots.map((plot, idx) => {
            if (drawTarget?.kind === 'edit_plot' && drawTarget.plot.id === plot.id) {
              return null;
            }
            const coords = plot.geometry?.coordinates;
            if (!coords || coords.length < 3) {
              return null;
            }
            const screenPts = coords.map(([lat, lng]) => latLngToScreen(lat, lng));
            const polyStr = screenPts.map((p) => `${p.x},${p.y}`).join(' ');
            const centroid = getPolygonCentroid(coords);
            const cScreen = latLngToScreen(centroid.lat, centroid.lng);
            const color = plot.geometry?.color ?? POLYGON_COLORS[idx % POLYGON_COLORS.length].hex;
            const isSelected = selectedPlotId === plot.id;
            const areaM2 = plot.geometry?.area_m2 ?? calculatePolygonAreaM2(coords);

            return (
              <g
                key={plot.id}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  if (!drawTarget) {
                    e.stopPropagation();
                    setSelectedPlotId(plot.id);
                  }
                }}
              >
                <polygon
                  points={polyStr}
                  fill={color}
                  fillOpacity={isSelected ? 0.45 : 0.28}
                  stroke={isSelected ? '#ffffff' : color}
                  strokeWidth={isSelected ? 3.5 : 2.2}
                />
                <g transform={`translate(${cScreen.x}, ${cScreen.y})`}>
                  <rect
                    x={-54}
                    y={-18}
                    width={108}
                    height={34}
                    rx={10}
                    fill="rgba(15, 23, 42, 0.82)"
                    stroke={color}
                    strokeWidth={1.5}
                  />
                  <text
                    textAnchor="middle"
                    y={-3}
                    fill="#ffffff"
                    fontSize={11}
                    fontWeight={700}
                    className="select-none"
                  >
                    {plot.name.length > 14 ? `${plot.name.slice(0, 13)}…` : plot.name}
                  </text>
                  <text textAnchor="middle" y={10} fill="#a7f3d0" fontSize={9.5} fontWeight={600}>
                    {areaM2 >= 10000 ? `${(areaM2 / 10000).toFixed(2)} ha` : `${Math.round(areaM2)} m²`}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Draft Polygon yang Sedang Digambar */}
          {drawTarget && draftPoints.length > 0 && (() => {
            const screenPts = draftPoints.map(([lat, lng]) => latLngToScreen(lat, lng));
            const polyStr = screenPts.map((p) => `${p.x},${p.y}`).join(' ');
            return (
              <g>
                {screenPts.length >= 3 ? (
                  <polygon
                    points={polyStr}
                    fill={draftColor}
                    fillOpacity={0.34}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                  />
                ) : (
                  <polyline points={polyStr} fill="none" stroke="#ffffff" strokeWidth={2.5} strokeDasharray="5 4" />
                )}
                {screenPts.map((p, idx) => (
                  <g key={idx}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={9}
                      fill="#ffffff"
                      stroke={draftColor}
                      strokeWidth={3}
                      className="pointer-events-auto cursor-move"
                      onPointerDown={(e) => handleVertexPointerDown(idx, e)}
                    />
                    <text
                      x={p.x}
                      y={p.y + 3.5}
                      textAnchor="middle"
                      fontSize={9}
                      fontWeight={800}
                      fill="#0f172a"
                      className="pointer-events-none"
                    >
                      {idx + 1}
                    </text>
                  </g>
                ))}
              </g>
            );
          })()}
        </svg>

        {/* Kontrol Kiri Atas: Switcher Basemap (Satelit / Peta / Offline Grid) */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-3 z-10 flex items-center gap-1 bg-white/92 backdrop-blur-md p-1 rounded-xl shadow-md border border-slate-200/80"
        >
          {(
            [
              { id: 'satellite', label: 'Satelit' },
              { id: 'street', label: 'Peta' },
              { id: 'grid', label: 'Grid' },
            ] as Array<{ id: BasemapType; label: string }>
          ).map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => setBasemap(layer.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                basemap === layer.id ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {layer.label}
            </button>
          ))}
        </div>

        {/* Kontrol Kanan Atas: Zoom, GPS, Fit Bounds, Koordinat */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 z-10 flex flex-col gap-1.5"
        >
          <div className="flex flex-col bg-white/92 backdrop-blur-md rounded-xl shadow-md border border-slate-200/80 overflow-hidden">
            <button
              type="button"
              title="Perbesar"
              onClick={() => setZoom((z) => Math.min(19, z + 1))}
              className="p-2 hover:bg-slate-100 text-slate-800 border-b border-slate-200/70 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Perkecil"
              onClick={() => setZoom((z) => Math.max(12, z - 1))}
              className="p-2 hover:bg-slate-100 text-slate-800 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            title="Gunakan Lokasi GPS Saya"
            onClick={handleLocateMe}
            className="p-2 bg-white/92 backdrop-blur-md rounded-xl shadow-md border border-slate-200/80 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
          >
            <Crosshair className={`w-4 h-4 ${gpsLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            title="Fokus Semua Polygon"
            onClick={fitAllPolygons}
            className="p-2 bg-white/92 backdrop-blur-md rounded-xl shadow-md border border-slate-200/80 hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            title="Pindah ke Koordinat / Wilayah"
            onClick={() => setCoordPanelOpen((v) => !v)}
            className="p-2 bg-white/92 backdrop-blur-md rounded-xl shadow-md border border-slate-200/80 hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <Compass className="w-4 h-4" />
          </button>
        </div>

        {/* Panel Lompat Koordinat / Preset Wilayah */}
        {coordPanelOpen && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 right-14 z-20 w-64 bg-white/96 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 p-3 space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Lompat ke Koordinat</span>
              <button
                type="button"
                onClick={() => setCoordPanelOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={coordInput}
                onChange={(e) => setCoordInput(e.target.value)}
                placeholder="-6.8118, 107.6175"
                className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-mono"
              />
              <button
                type="button"
                onClick={handleJumpCoordinate}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
              >
                Buka
              </button>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">Sentra Pertanian Populer</p>
              <div className="flex flex-wrap gap-1">
                {INDONESIA_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setCenter({ lat: p.lat, lng: p.lng });
                      setCoordInput(`${p.lat}, ${p.lng}`);
                      setZoom(16);
                      setCoordPanelOpen(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-[10px] font-semibold cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Info Koordinat & Atribusi di Kiri Bawah */}
        <div className="absolute bottom-2.5 left-3 z-10 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-mono backdrop-blur-xs flex items-center gap-2">
          <MapPin className="w-3 h-3 text-emerald-400" />
          <span>
            {center.lat.toFixed(5)}, {center.lng.toFixed(5)} · Z{zoom}
          </span>
          {gpsError && <span className="text-amber-300 font-sans">({gpsError})</span>}
        </div>

        {/* Kartu Popup Plot Terpilih */}
        {selectedPlot && !drawTarget && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 right-3 z-20 w-72 max-w-[calc(100%-24px)] bg-white/96 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 p-3.5 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">{selectedPlot.name}</p>
                <p className="text-[11px] text-slate-500">
                  {selectedPlot.geometry?.area_m2
                    ? formatAreaLabel(selectedPlot.geometry.area_m2)
                    : selectedPlot.area !== null
                      ? `${selectedPlot.area} ${selectedPlot.area_unit}`
                      : 'Luas belum dihitung'}
                  {selectedPlot.soil_type ? ` · ${selectedPlot.soil_type}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlotId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {plotCosts[selectedPlot.id] && (
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="rounded-xl bg-rose-50 border border-rose-100 p-2">
                  <p className="text-rose-700 font-medium">Biaya Blok</p>
                  <p className="font-bold text-rose-900">{formatRupiah(plotCosts[selectedPlot.id].expense)}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-2">
                  <p className="text-emerald-700 font-medium">Hasil Panen</p>
                  <p className="font-bold text-emerald-900">{formatRupiah(plotCosts[selectedPlot.id].income)}</p>
                </div>
              </div>
            )}

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => startDrawing({ kind: 'edit_plot', plot: selectedPlot })}
                className="tap-scale flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Polygon
              </button>
              {onQuickLogExpenseForPlot && (
                <button
                  type="button"
                  onClick={() => onQuickLogExpenseForPlot(selectedPlot.id)}
                  className="tap-scale flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" /> Catat Biaya
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Legenda Cepat Plot */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            Legenda:
          </span>
          {farm.geometry?.coordinates?.length ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200">
              <span
                className="w-2.5 h-2.5 rounded-full border border-dashed"
                style={{ backgroundColor: farm.geometry.color ?? '#10b981' }}
              />
              Batas Lahan ({farm.geometry.area_m2 ? `${(farm.geometry.area_m2 / 10000).toFixed(2)} ha` : 'aktif'})
            </span>
          ) : (
            <span className="text-slate-400">Belum ada batas lahan</span>
          )}

          {plots.map((p, idx) => {
            const hasPoly = (p.geometry?.coordinates?.length ?? 0) >= 3;
            const color = p.geometry?.color ?? POLYGON_COLORS[idx % POLYGON_COLORS.length].hex;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  if (hasPoly && p.geometry?.coordinates) {
                    setCenter(getPolygonCentroid(p.geometry.coordinates));
                    setZoom(18);
                    setSelectedPlotId(p.id);
                  } else {
                    startDrawing({ kind: 'edit_plot', plot: p });
                  }
                }}
                className="tap-scale inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 hover:border-emerald-300 cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: hasPoly ? color : '#cbd5e1' }}
                />
                <span className="font-medium text-slate-700">{p.name}</span>
                {!hasPoly && <span className="text-[10px] text-emerald-700 font-semibold">+ Tandai</span>}
              </button>
            );
          })}
        </div>

        {farm.geometry?.coordinates?.length || mappedPlotsCount > 0 ? (
          <button
            type="button"
            onClick={fitAllPolygons}
            className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Pusatkan Peta
          </button>
        ) : null}
      </div>
    </div>
  );
}

