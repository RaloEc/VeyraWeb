import React, { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import { getCountryName } from '../adminApi';

export interface CountryGeoPoint {
  country: string;
  total_users: number;
  active_30d: number;
  pro_users: number;
}

// ISO 3166-1 numeric -> Alpha-2 mapping for countries in world-atlas
const NUM_TO_ALPHA2: Record<string, string> = {
  '218': 'EC',
  '170': 'CO',
  '604': 'PE',
  '484': 'MX',
  '032': 'AR',
  '152': 'CL',
  '862': 'VE',
  '068': 'BO',
  '600': 'PY',
  '858': 'UY',
  '591': 'PA',
  '188': 'CR',
  '320': 'GT',
  '222': 'SV',
  '340': 'HN',
  '558': 'NI',
  '214': 'DO',
  '630': 'PR',
  '192': 'CU',
  '076': 'BR',
  '840': 'US',
  '124': 'CA',
  '724': 'ES',
  '826': 'GB',
  '250': 'FR',
  '276': 'DE',
  '380': 'IT',
  '620': 'PT',
  '528': 'NL',
  '056': 'BE',
  '756': 'CH',
  '040': 'AT',
  '616': 'PL',
  '752': 'SE',
  '578': 'NO',
  '392': 'JP',
  '410': 'KR',
  '156': 'CN',
  '356': 'IN',
  '036': 'AU',
  '554': 'NZ',
  '710': 'ZA',
};

type ZoomRegion = 'world' | 'latam' | 'na' | 'europe';

const REGION_VIEWBOX: Record<ZoomRegion, { label: string; viewBox: string }> = {
  world: { label: 'Mundo', viewBox: '0 0 960 480' },
  latam: { label: 'Latinoamérica', viewBox: '165 185 265 255' },
  na: { label: 'Norteamérica', viewBox: '65 55 290 205' },
  europe: { label: 'Europa', viewBox: '395 65 185 135' },
};

export const WorldGeoMap: React.FC<{
  countries: CountryGeoPoint[];
  onSelectCountry: (code: string) => void;
}> = ({ countries, onSelectCountry }) => {
  const [hovered, setHovered] = useState<{
    name: string;
    code?: string;
    stats?: CountryGeoPoint;
  } | null>(null);
  const [region, setRegion] = useState<ZoomRegion>('world');

  const statsByCode = useMemo(() => {
    const map = new Map<string, CountryGeoPoint>();
    for (const c of countries) {
      if (c.country && c.country !== 'UN') {
        map.set(c.country.toUpperCase(), c);
      }
    }
    return map;
  }, [countries]);

  const maxUsers = useMemo(
    () => Math.max(1, ...Array.from(statsByCode.values()).map((c) => c.total_users)),
    [statsByCode],
  );

  const { features, pathGen, graticulePath } = useMemo(() => {
    const geo = feature(
      worldAtlas as any,
      (worldAtlas as any).objects.countries,
    ) as unknown as GeoJSON.FeatureCollection;

    // Exclude Antarctica (010) for cleaner framing
    const filtered = geo.features.filter((f) => String(f.id) !== '010');

    const projection = geoNaturalEarth1().fitExtent(
      [
        [14, 14],
        [946, 466],
      ],
      { type: 'FeatureCollection', features: filtered } as any,
    );

    const path = geoPath(projection);
    const graticule = path(geoGraticule10()) || '';

    return { features: filtered, pathGen: path, graticulePath: graticule };
  }, []);

  const mappedList = useMemo(() => {
    const out: Array<{
      code: string;
      stats: CountryGeoPoint;
      centroid: [number, number];
    }> = [];

    for (const f of features) {
      const numId = String(f.id ?? '').padStart(3, '0');
      const alpha2 = NUM_TO_ALPHA2[numId];
      if (!alpha2) continue;
      const stats = statsByCode.get(alpha2);
      if (!stats) continue;
      const c = pathGen.centroid(f as any);
      if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
        out.push({ code: alpha2, stats, centroid: [c[0], c[1]] });
      }
    }
    return out;
  }, [features, pathGen, statsByCode]);

  return (
    <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-veyra-text">Mapa de distribución global</h3>
          <p className="text-xs text-veyra-muted">
            Natural Earth · Haz clic en un país resaltado para filtrar usuarios
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(REGION_VIEWBOX) as ZoomRegion[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRegion(key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                region === key
                  ? 'bg-accent/15 text-accent border-accent/35'
                  : 'bg-veyra-elevated text-veyra-muted border-veyra-border hover:text-veyra-text'
              }`}
            >
              {REGION_VIEWBOX[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full overflow-hidden rounded-xl bg-[#0B0F14] border border-veyra-border">
        {/* Floating hover badge */}
        <div className="absolute top-3 left-3 z-10 pointer-events-none">
          {hovered ? (
            <div className="px-3 py-1.5 rounded-lg bg-veyra-card/95 backdrop-blur border border-veyra-border shadow-elevated text-xs flex items-center gap-3">
              <span className="font-semibold text-veyra-text">
                {hovered.name}
                {hovered.code ? ` (${hovered.code})` : ''}
              </span>
              {hovered.stats ? (
                <>
                  <span className="font-mono text-accent font-semibold">
                    {hovered.stats.total_users} usr
                  </span>
                  <span className="font-mono text-veyra-muted">
                    30d: {hovered.stats.active_30d}
                  </span>
                  <span className="font-mono text-amber-400">
                    Pro: {hovered.stats.pro_users}
                  </span>
                </>
              ) : (
                <span className="text-veyra-subtle">Sin usuarios</span>
              )}
            </div>
          ) : (
            <div className="px-2.5 py-1 rounded-md bg-veyra-card/80 backdrop-blur border border-veyra-border text-[11px] text-veyra-muted">
              {mappedList.length} país(es) activos en el mapa
            </div>
          )}
        </div>

        <svg
          viewBox={REGION_VIEWBOX[region].viewBox}
          className="w-full h-auto max-h-[400px] select-none transition-all duration-300"
        >
          {/* Ocean graticule */}
          <path
            d={graticulePath}
            fill="none"
            stroke="rgba(255,255,255,0.04)"
            strokeWidth={region === 'world' ? 0.6 : 0.3}
          />

          {/* Countries */}
          <g>
            {features.map((f, idx) => {
              const numId = String(f.id ?? '').padStart(3, '0');
              const alpha2 = NUM_TO_ALPHA2[numId];
              const stats = alpha2 ? statsByCode.get(alpha2) : undefined;
              const d = pathGen(f as any) || '';
              const rawName = (f.properties as any)?.name || 'País';
              const displayName = alpha2 ? getCountryName(alpha2) : rawName;
              const isHovered = hovered?.name === displayName;

              const intensity = stats
                ? 0.32 + (stats.total_users / maxUsers) * 0.58
                : 0;

              const fill = stats
                ? stats.pro_users > 0
                  ? `rgba(245, 158, 11, ${intensity.toFixed(2)})`
                  : `rgba(13, 148, 136, ${intensity.toFixed(2)})`
                : isHovered
                  ? '#26303D'
                  : '#18202B';

              return (
                <path
                  key={`${numId}-${idx}`}
                  d={d}
                  fill={fill}
                  stroke={isHovered ? '#2DD4BF' : 'rgba(255,255,255,0.12)'}
                  strokeWidth={region === 'world' ? (isHovered ? 1 : 0.45) : 0.25}
                  className={stats ? 'cursor-pointer transition-colors' : 'transition-colors'}
                  onMouseEnter={() =>
                    setHovered({ name: displayName, code: alpha2, stats })
                  }
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (stats && alpha2) onSelectCountry(alpha2);
                  }}
                />
              );
            })}
          </g>

          {/* Pin badges for active countries (helps locate smaller countries) */}
          {mappedList.map(({ code, stats, centroid }) => {
            const scaleFactor = region === 'world' ? 1 : 0.55;
            const r = (4 + Math.min(8, (stats.total_users / maxUsers) * 7)) * scaleFactor;
            return (
              <g
                key={code}
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({ name: getCountryName(code), code, stats })
                }
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectCountry(code)}
              >
                <circle
                  cx={centroid[0]}
                  cy={centroid[1]}
                  r={r * 1.65}
                  fill={stats.pro_users > 0 ? '#F59E0B' : '#14B8A6'}
                  fillOpacity={0.22}
                />
                <circle
                  cx={centroid[0]}
                  cy={centroid[1]}
                  r={r}
                  fill={stats.pro_users > 0 ? '#F59E0B' : '#14B8A6'}
                  stroke="#0B0F14"
                  strokeWidth={1 * scaleFactor}
                />
              </g>
            );
          })}
        </svg>

        {/* Legend */}
        <div className="px-3.5 py-2 border-t border-veyra-border bg-veyra-card/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-veyra-muted">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-500" />
              Solo usuarios Free
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Incluye usuarios Pro
            </span>
          </div>
          <span className="text-veyra-subtle">
            Usa los botones de región arriba para hacer zoom
          </span>
        </div>
      </div>
    </div>
  );
};
