/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Search, X } from 'lucide-react';

export interface SelectedLocation {
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  placeId: string;
}

interface LocationMapPickerProps {
  value: SelectedLocation;
  onChange: (next: SelectedLocation) => void;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
const DEFAULT_CENTER = { lat: 52.1326, lng: 5.2913 }; // Netherlands center

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('QuotaExceeded') ||
    text.includes('429')
  );
}

/**
 * Debounced Places API (New) autocomplete input using AutocompleteSuggestion
 * + AutocompleteSessionToken + Place.fetchFields() with session reset.
 */
function PlacesSearchInput({
  onSelect,
}: {
  onSelect: (loc: SelectedLocation, viewport?: google.maps.LatLngBounds | null) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const trimmed = query.trim();

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setErrorMsg('');
      setLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setLoading(true);
      setErrorMsg('');

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        language: 'nl',
        region: 'NL',
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res?.suggestions || []);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setLoading(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setErrorMsg('Zoeklimiet tijdelijk bereikt. Je kunt ook direct op de kaart prikken.');
          } else {
            setErrorMsg('Kon locaties niet ophalen. Probeer opnieuw of tik op de kaart.');
          }
          console.error('Autocomplete request failed:', err);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setLoading(false);
      }
    };
  }, [placesLib, trimmed, retryCount]);

  const handlePick = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        const loc = place.location;
        onSelectRef.current(
          {
            name: place.displayName || pred.mainText?.text || pred.text.text,
            address: place.formattedAddress || pred.text.text,
            lat: loc ? loc.lat() : null,
            lng: loc ? loc.lng() : null,
            placeId: pred.placeId || '',
          },
          place.viewport || null,
        );
        setQuery('');
        setSuggestions([]);
        sessionTokenRef.current = null;
        lastFetchedKeyRef.current = null;
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg('Kon details van deze plaats niet ophalen.');
        console.error('Place fetchFields failed:', err);
      }
    },
    [placesLib],
  );

  return (
    <div className="relative space-y-1.5">
      <div className="relative">
        <Search className="h-4 w-4 text-[#7FB3D5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoek een plaats, café, park of adres..."
          className="glass-input w-full h-10 rounded-xl pl-10 pr-9 text-[13px]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
            }}
            aria-label="Zoekopdracht wissen"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#98A9BE] hover:text-[#F2F6FA] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {loading && (
        <p className="text-[11px] text-[#98A9BE] px-1">Zoeken in Google Maps...</p>
      )}

      {errorMsg && (
        <div className="text-[11px] text-amber-200 px-1 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setErrorMsg('');
              setRetryCount((c) => c + 1);
            }}
            className="underline text-[#7FB3D5] shrink-0 cursor-pointer"
          >
            Opnieuw
          </button>
        </div>
      )}

      {suggestions.length > 0 && (
        <ul className="glass-panel rounded-xl overflow-hidden divide-y divide-white/[0.07] max-h-48 overflow-y-auto z-20 relative">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handlePick(s)}
                  className="w-full text-left px-3 py-2.5 hover:bg-white/[0.06] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#7FB3D5] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#F2F6FA] truncate">
                      {pred.mainText?.text || pred.text.text}
                    </p>
                    {pred.secondaryText?.text && (
                      <p className="text-[11px] text-[#98A9BE] truncate">
                        {pred.secondaryText.text}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function InteractiveMapInner({ value, onChange }: LocationMapPickerProps) {
  const map = useMap();

  const hasCoords =
    typeof value.lat === 'number' &&
    typeof value.lng === 'number' &&
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng);

  const center = hasCoords ? { lat: value.lat as number, lng: value.lng as number } : DEFAULT_CENTER;

  const handlePlaceSelect = useCallback(
    (loc: SelectedLocation, viewport?: google.maps.LatLngBounds | null) => {
      onChange(loc);
      if (map) {
        if (viewport) {
          map.fitBounds(viewport);
        } else if (loc.lat !== null && loc.lng !== null) {
          map.panTo({ lat: loc.lat, lng: loc.lng });
          map.setZoom(15);
        }
      }
    },
    [map, onChange],
  );

  return (
    <div className="space-y-2.5">
      <PlacesSearchInput onSelect={handlePlaceSelect} />

      <div className="rounded-[20px] overflow-hidden border border-white/18 h-[210px] w-full bg-[#06101F] relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={center}
          defaultZoom={hasCoords ? 14 : 7}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          onClick={(e) => {
            const ll = e.detail.latLng;
            if (!ll) return;
            const lat = Number(ll.lat.toFixed(6));
            const lng = Number(ll.lng.toFixed(6));
            onChange({
              name: value.name || `Geprikte locatie (${lat}, ${lng})`,
              address: `${lat}, ${lng}`,
              lat,
              lng,
              placeId: '',
            });
          }}
        >
          {hasCoords && (
            <AdvancedMarker position={center} title={value.name || 'Gekozen locatie'}>
              <Pin
                background="#7FB3D5"
                borderColor="#09101C"
                glyphColor="#09101C"
                scale={1.0}
              />
            </AdvancedMarker>
          )}
        </GoogleMap>
      </div>

      <p className="text-[11px] text-[#899CB2]">
        Zoek een plaats hierboven of tik op de kaart om een pin te zetten.
      </p>
    </div>
  );
}

export function LocationMapPicker({ value, onChange }: LocationMapPickerProps) {
  const [expanded, setExpanded] = useState(true);

  const mapsLink =
    value.lat !== null && value.lng !== null
      ? `https://www.google.com/maps/search/?api=1&query=${value.lat},${value.lng}`
      : value.address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value.address)}`
        : '';

  return (
    <div className="glass-subtile rounded-2xl p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#F2F6FA]">
          <MapPin className="h-3.5 w-3.5 text-[#7FB3D5]" />
          <span>Waar? (Google Maps)</span>
        </div>
        <div className="flex items-center gap-2.5">
          {(value.name || value.address || value.lat !== null) && (
            <button
              type="button"
              onClick={() =>
                onChange({ name: '', address: '', lat: null, lng: null, placeId: '' })
              }
              className="text-[11px] text-[#98A9BE] hover:text-rose-300 cursor-pointer"
            >
              Wissen
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((p) => !p)}
            className="text-[11px] font-medium text-[#7FB3D5] cursor-pointer"
          >
            {expanded ? 'Verberg kaart' : 'Open kaart'}
          </button>
        </div>
      </div>

      <input
        type="text"
        maxLength={160}
        value={value.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
        placeholder="Naam van de plek (bijv. HV Vrone)"
        className="glass-input w-full h-10 rounded-xl px-3 text-[13px]"
      />

      {value.address && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#98A9BE] px-0.5">
          <span className="truncate">{value.address}</span>
          {mapsLink && (
            <a
              href={mapsLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#7FB3D5] inline-flex items-center gap-1 shrink-0 hover:underline"
            >
              <span>Route</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {expanded &&
        (MAPS_API_KEY ? (
          <APIProvider apiKey={MAPS_API_KEY} language="nl" region="NL">
            <InteractiveMapInner value={value} onChange={onChange} />
          </APIProvider>
        ) : (
          <p className="text-xs text-[#98A9BE] leading-relaxed">
            Google Maps API-sleutel ontbreekt. Vul de plaatsnaam handmatig in.
          </p>
        ))}
    </div>
  );
}
