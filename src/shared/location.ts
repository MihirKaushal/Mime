import type { WeatherLocation } from "./types";

interface GeocodingResponse {
  results?: Array<{
    name: string;
    admin1?: string;
    country?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
}

export async function findLocation(query: string): Promise<WeatherLocation> {
  const url = new URL(
    "https://geocoding-api.open-meteo.com/v1/search"
  );
  url.searchParams.set("name", query);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Location search returned ${response.status}.`);
  }

  const data = (await response.json()) as GeocodingResponse;
  const result = data.results?.[0];
  if (!result) {
    throw new Error("No matching city was found.");
  }

  return {
    label: [result.name, result.admin1, result.country]
      .filter(Boolean)
      .join(", "),
    latitude: result.latitude,
    longitude: result.longitude,
    timezone: result.timezone
  };
}
