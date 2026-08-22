/**
 * Evaluates route elevation profile for steep slopes and low-visibility underpasses using Mapbox Tilequery API.
 * @param {Array<[number, number]>} coordinates - Array of [lng, lat]
 * @param {string} mapboxToken - Mapbox public access token
 * @returns {Promise<{ elevationPenalty: number, warnings: Array<string>, elevations: Array<number>, hasElevationHazard: boolean }>}
 */
async function analyzeRouteTerrain(coordinates, mapboxToken) {
  let elevationPenalty = 0.0;
  const warnings = [];
  const elevations = [];

  if (!coordinates || coordinates.length === 0) {
    return { elevationPenalty: 0.0, warnings, elevations: [], hasElevationHazard: false };
  }

  const token = mapboxToken || process.env.MAPBOX_TOKEN || '';

  try {
    // Sample 5 points along the route to check elevation variation
    const sampledPoints = [
      coordinates[0],
      coordinates[Math.floor(coordinates.length * 0.25)],
      coordinates[Math.floor(coordinates.length * 0.5)],
      coordinates[Math.floor(coordinates.length * 0.75)],
      coordinates[coordinates.length - 1],
    ];

    const elevationPromises = sampledPoints.map(async ([lng, lat]) => {
      try {
        const url = `https://api.mapbox.com/v4/mapbox.mapbox-terrain-v2/tilequery/${lng},${lat}.json?layers=contour&limit=1&access_token=${token}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (!res.ok) return 0;
        const data = await res.json();
        return data.features?.[0]?.properties?.ele || 0;
      } catch (e) {
        return 0;
      }
    });

    const results = await Promise.all(elevationPromises);
    elevations.push(...results);

    // Check for steep drops/rises (e.g. subterranean underpass or steep isolated steps)
    for (let i = 0; i < elevations.length - 1; i++) {
      const eleDiff = Math.abs(elevations[i + 1] - elevations[i]);
      if (eleDiff > 12) {
        elevationPenalty += 1.5;
        warnings.push('Steep elevation change / low-visibility pedestrian descent detected.');
        break;
      }
    }
  } catch (err) {
    elevationPenalty = 0.0;
  }

  return {
    elevationPenalty,
    warnings,
    elevations,
    hasElevationHazard: elevationPenalty > 0,
  };
}

module.exports = {
  analyzeRouteTerrain,
};
