export interface PlaceCandidate {
  placeId: string;
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  website: string | null;
  googleMapsUrl: string;
  rating: number | null;
  reviewCount: number | null;
}

export interface GeoCenter {
  lat: number;
  lng: number;
  label: string;
}

/**
 * Resolves a human-readable location ("Cincinnati, OH", "45245") to lat/lng.
 * Uses OpenStreetMap Nominatim (no extra billing API required).
 */
export async function geocodeLocation(location: string): Promise<GeoCenter> {
  const trimmed = location.trim();
  // Support direct "lat,lng" input
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return {
      lat: parseFloat(coordMatch[1]),
      lng: parseFloat(coordMatch[2]),
      label: trimmed,
    };
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
    trimmed
  )}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "SiteLift/1.0 (local website quality mapper)",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Geocoding failed (${res.status}). Try entering lat,lng coordinates.`);
  }

  const results = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
  }>;

  if (!results.length) {
    throw new Error(`Could not find location "${location}". Try a city and state or ZIP code.`);
  }

  return {
    lat: parseFloat(results[0].lat),
    lng: parseFloat(results[0].lon),
    label: results[0].display_name.split(",").slice(0, 2).join(", "),
  };
}

interface GooglePlaceItem {
  id?: string;
  displayName?: { text?: string };
  primaryTypeDisplayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
}

/**
 * Searches local businesses using Google Places API (New) Text Search with location bias.
 */
export async function searchLocalPlaces(params: {
  category: string;
  center: GeoCenter;
  radiusMeters: number;
  maxResults: number;
}): Promise<PlaceCandidate[]> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GOOGLE_PLACES_API_KEY is not configured. Add it to .env.local or enable Demo Mode."
    );
  }

  const clampedMax = Math.min(Math.max(params.maxResults, 1), 20);
  const clampedRadius = Math.min(Math.max(params.radiusMeters, 500), 50000);

  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": [
        "places.id",
        "places.displayName",
        "places.primaryTypeDisplayName",
        "places.formattedAddress",
        "places.location",
        "places.nationalPhoneNumber",
        "places.internationalPhoneNumber",
        "places.websiteUri",
        "places.googleMapsUri",
        "places.rating",
        "places.userRatingCount",
      ].join(","),
    },
    body: JSON.stringify({
      textQuery: `${params.category} near ${params.center.label}`,
      maxResultCount: clampedMax,
      locationBias: {
        circle: {
          center: {
            latitude: params.center.lat,
            longitude: params.center.lng,
          },
          radius: clampedRadius,
        },
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Places API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as { places?: GooglePlaceItem[] };
  const rawPlaces = data.places ?? [];

  return rawPlaces
    .filter((p) => p.id && p.location?.latitude !== undefined && p.location?.longitude !== undefined)
    .map((p) => ({
      placeId: p.id!,
      name: p.displayName?.text ?? "Unnamed Business",
      category: p.primaryTypeDisplayName?.text ?? params.category,
      address: p.formattedAddress ?? "Address unavailable",
      lat: p.location!.latitude!,
      lng: p.location!.longitude!,
      phone: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null,
      website: p.websiteUri ?? null,
      googleMapsUrl:
        p.googleMapsUri ??
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${p.displayName?.text ?? ""} ${p.formattedAddress ?? ""}`
        )}`,
      rating: typeof p.rating === "number" ? p.rating : null,
      reviewCount: typeof p.userRatingCount === "number" ? p.userRatingCount : null,
    }));
}
