import React, { useEffect, useState, useCallback } from 'react';
import { Globe, RefreshCw } from 'lucide-react';
import { fetchAdminGeography, getCountryName } from '../adminApi';
import type { AdminGeographyData } from '../types';
import { InfoTooltip } from '../components/InfoTooltip';
import { WorldGeoMap } from '../components/WorldGeoMap';

export const GeographyView: React.FC<{
  onSelectCountry: (countryCode: string) => void;
}> = ({ onSelectCountry }) => {
  const [data, setData] = useState<AdminGeographyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminGeography();
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Error cargando geografía');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <div className="h-48 rounded-xl bg-veyra-card border border-veyra-border animate-pulse" />;
  }
  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-400">
        {error}
      </div>
    );
  }
  if (!data) return null;

  const total = Math.max(
    1,
    data.countries.reduce((acc, c) => acc + c.total_users, 0),
  );
  const unknownCount = data.countries.find((c) => c.country === 'UN')?.total_users || 0;
  const knownCountries = data.countries.filter((c) => c.country !== 'UN');
  const topCountry = knownCountries[0];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">Distribución geográfica aproximada</h2>
          <p className="text-xs text-veyra-muted">
            Solo código de país aproximado (sin coordenadas GPS ni almacenamiento de IP). Haz clic en
            un país para filtrar usuarios.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-veyra-card border border-veyra-border text-xs text-veyra-muted hover:text-veyra-text"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      <WorldGeoMap countries={data.countries} onSelectCountry={onSelectCountry} />

      <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-veyra-border flex items-center gap-2">
          <Globe className="w-4 h-4 text-accent" />
          <h3 className="text-sm font-semibold">Usuarios por país</h3>
          <InfoTooltip
            title="Distribución geográfica"
            whatItMeans="Muestra cuántos usuarios, activos en 30 días y cuentas Pro provienen de cada país (sin guardar GPS ni IP)."
            status={unknownCount > total / 2 ? 'attention' : 'good'}
            statusLabel={unknownCount > total / 2 ? 'Faltan países' : 'Buena cobertura'}
            insight={
              topCountry
                ? `País principal: ${getCountryName(topCountry.country)} (${topCountry.total_users} usuarios). ${unknownCount > 0 ? `${unknownCount} cuentas aún aparecen sin país hasta que abran la versión actualizada.` : ''}`
                : `${unknownCount} cuentas aún sin país registrado; se completará automáticamente cuando inicien sesión con la nueva versión.`
            }
          />
        </div>
        <div className="divide-y divide-veyra-border">
          {data.countries.map((c) => {
            const pct = Math.round((c.total_users / total) * 100);
            return (
              <button
                key={c.country}
                type="button"
                onClick={() => onSelectCountry(c.country)}
                className="w-full text-left px-4 py-3 hover:bg-veyra-hover transition-colors flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-veyra-elevated border border-veyra-border font-mono text-[11px]">
                      {c.country}
                    </span>
                    <span className="font-semibold text-veyra-text">
                      {getCountryName(c.country)}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-veyra-muted">
                    <span>Activos 30d: {c.active_30d}</span>
                    <span className="text-amber-400">Pro: {c.pro_users}</span>
                    <span className="text-veyra-text font-bold">
                      {c.total_users} ({pct}%)
                    </span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-veyra-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {data.regions.length > 0 && (
        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold">Desglose regional disponible</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {data.regions.map((r) => (
              <div
                key={`${r.country}-${r.region}`}
                className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center justify-between"
              >
                <span>
                  {r.region} ({r.country})
                </span>
                <span className="font-mono font-bold">{r.total_users}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
