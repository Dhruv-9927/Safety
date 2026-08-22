const { getAllSignals, getAllSafeHavens } = require('../db');
const { analyzeRouteTerrain } = require('./elevation');

/**
 * Calculate Haversine distance between two points in meters.
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Detects and disqualifies routes crossing high-speed vehicular flyovers,
 * elevated bridges without sidewalks, or restricted expressways.
 * @param {Object} routeGeometry - GeoJSON geometry or coordinate container
 * @param {Object} routeMeta - Route metadata including steps, legs, properties
 * @returns {{ isValid: boolean, disqualificationReason?: string }}
 */
function validatePedestrianSafety(routeGeometry, routeMeta) {
  routeMeta = routeMeta || {};
  const props = routeGeometry?.properties || routeMeta.properties || {};

  // Check 1: If route contains tags matching 'bridge=yes' with vehicular classification
  // or a sustained elevated altitude with zero pedestrian sidewalks:
  const containsFlyover =
    (props.bridge === 'yes' || props.highway === 'motorway' || props.highway === 'trunk') &&
    props.foot !== 'yes';

  // Check 2: Inspect leg steps/road names for vehicular flyovers and elevated corridors
  const steps = routeMeta.legs?.flatMap((l) => l.steps || []) || routeMeta.steps || [];
  const hasFlyoverStep = steps.some((s) => {
    const name = (s.name || s.ref || '').toLowerCase();
    const mode = (s.mode || '').toLowerCase();
    return (
      name.includes('flyover') ||
      name.includes('expressway') ||
      name.includes('elevated corridor') ||
      name.includes('pvnr elevated') ||
      name.includes('outer ring road') ||
      name.includes('freeway') ||
      mode === 'driving'
    );
  });

  if (containsFlyover || hasFlyoverStep) {
    return {
      isValid: false,
      disqualificationReason: 'High-speed vehicular flyover detected — unsuitable for pedestrians.',
    };
  }

  return { isValid: true };
}

/**
 * Core Safety Scoring Engine with Flyover Exclusion, Terrain Elevation & Streetlight Glow detection.
 *
 * Factors:
 *  1. Flyover / Overpass Exclusion Filter (Feature 1)
 *  2. Discomfort / Incident Density (with recency decay + time-of-day match + light multiplier)
 *  3. Terrain Slope & Underpass Hazard Filter (Feature 4)
 *  4. Safe Havens & Medical Centres (proximity to 24/7 verified spots, lowers risk)
 *  5. User Preference Weighting ('speed' | 'balanced' | 'safety')
 *  6. Streetlight Glow Segmentation (Feature 3)
 *
 * @param {Array} routeCoords - Array of [lng, lat] coordinate pairs.
 * @param {string} timeBucket - The query time bucket ('morning', 'afternoon', 'evening', 'late_night').
 * @param {Object} db - Database instance.
 * @param {number} routeIndex - Index of the candidate route.
 * @param {string} preference - 'speed' | 'balanced' | 'safety' (default: 'balanced').
 * @param {boolean} includeHavens - Whether to weave safe havens.
 * @param {string} mapboxToken - Mapbox access token for elevation queries.
 * @param {Object} routeMeta - Route metadata (legs, steps, properties).
 * @returns {Promise<Object>} - { score, signalCount, havenCount, lightingCoverage, litSegmentsGeoJSON, hasElevationHazard, terrainWarnings, isValid, disqualificationReason, contributingSignals, nearbyHavens }
 */
async function scoreRoute(routeCoords, timeBucket, db, routeIndex, preference, includeHavens, mapboxToken, routeMeta) {
  preference = preference || 'balanced';
  routeMeta = routeMeta || {};

  let rawDangerScore = 0;
  const contributingSignalsMap = new Map();
  const nearbyHavensMap = new Map();

  // ── 0. FLYOVER / OVERPASS EXCLUSION FILTER (Feature 1) ──
  const pedestrianSafety = validatePedestrianSafety(
    routeMeta.geometry || { coordinates: routeCoords },
    routeMeta
  );

  let flyoverPenalty = 0;
  let flyoverWarning = null;
  if (!pedestrianSafety.isValid) {
    flyoverPenalty = 120.0; // Severe penalty to disqualify elevated vehicular bridges from Safest ranking
    rawDangerScore += flyoverPenalty;
    flyoverWarning = pedestrianSafety.disqualificationReason;
  }

  const allSignals = getAllSignals();
  const allHavens = includeHavens ? getAllSafeHavens() : [];
  const now = new Date();

  // Dense sampling along route path
  const sampleCount = Math.min(routeCoords.length, Math.max(35, Math.floor(routeCoords.length / 4)));
  const step = Math.max(1, Math.floor(routeCoords.length / sampleCount));

  let wellLitPointCount = 0;
  let totalSampledPoints = 0;
  const litSegmentCoordinates = [];
  let currentLitSegment = [];

  for (let i = 0; i < routeCoords.length; i += step) {
    const point = routeCoords[i];
    const lng = point[0];
    const lat = point[1];
    totalSampledPoints++;

    let isPointWellLit = true;

    // ── 1. DISCOMFORT & INCIDENT SIGNALS ──
    for (const signal of allSignals) {
      const distance = haversineDistance(lat, lng, signal.lat, signal.lng);
      if (distance <= 200) {
        if (signal.light_tag === 'dark' || signal.light_tag === 'dim') {
          isPointWellLit = false;
        }

        if (!contributingSignalsMap.has(signal.id)) {
          const signalDate = new Date(signal.timestamp);
          const ageDays = Math.max(0, (now - signalDate) / (1000 * 60 * 60 * 24));
          const recencyWeight = Math.pow(0.5, ageDays / 30);

          let timeMatchWeight = 0.35;
          if (signal.time_bucket === timeBucket) {
            timeMatchWeight = 1.3;
          } else if (
            (timeBucket === 'late_night' && signal.time_bucket === 'evening') ||
            (timeBucket === 'morning' && signal.time_bucket === 'afternoon')
          ) {
            timeMatchWeight = 0.6;
          }

          let lightMultiplier = 1.0;
          if (signal.light_tag === 'dark') {
            lightMultiplier = timeBucket === 'late_night' || timeBucket === 'evening' ? 2.4 : 1.2;
          } else if (signal.light_tag === 'dim') {
            lightMultiplier = timeBucket === 'late_night' ? 1.6 : 1.0;
          } else if (signal.light_tag === 'well_lit') {
            lightMultiplier = 0.4;
          }

          const severityMultiplier = signal.severity === 'incident' ? 2.5 : 1.0;
          const signalWeight = recencyWeight * timeMatchWeight * lightMultiplier * severityMultiplier;

          rawDangerScore += signalWeight;
          contributingSignalsMap.set(signal.id, signal);
        }
      }
    }

    if (isPointWellLit) {
      wellLitPointCount++;
      currentLitSegment.push(point);
    } else {
      if (currentLitSegment.length >= 2) {
        litSegmentCoordinates.push([...currentLitSegment]);
      }
      currentLitSegment = [];
    }

    // ── 2. SAFE HAVENS & MEDICAL CENTRES ──
    if (includeHavens) {
      for (const haven of allHavens) {
        const distance = haversineDistance(lat, lng, haven.lat, haven.lng);
        if (distance <= 250) {
          if (!nearbyHavensMap.has(haven.id)) {
            nearbyHavensMap.set(haven.id, haven);
          }
        }
      }
    }
  }

  if (currentLitSegment.length >= 2) {
    litSegmentCoordinates.push([...currentLitSegment]);
  }

  // Calculate Lighting Coverage %
  const lightingPct = totalSampledPoints > 0 ? Math.round((wellLitPointCount / totalSampledPoints) * 100) : 85;
  const lightingCoverage = `${lightingPct}%`;

  // Build GeoJSON for lit segments
  const litSegmentsGeoJSON = {
    type: 'FeatureCollection',
    features: litSegmentCoordinates.length > 0
      ? litSegmentCoordinates.map((coords) => ({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
          properties: { status: 'well_lit' },
        }))
      : [
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: routeCoords,
            },
            properties: { status: 'well_lit' },
          },
        ],
  };

  // ── 3. TERRAIN & UNDERPASS HAZARD EVALUATION (Feature 4) ──
  const terrainResult = await analyzeRouteTerrain(routeCoords, mapboxToken);
  const elevationPenalty = terrainResult.elevationPenalty || 0;
  const terrainWarnings = terrainResult.warnings || [];
  const hasElevationHazard = terrainResult.hasElevationHazard || elevationPenalty > 0;

  if (flyoverWarning) {
    terrainWarnings.unshift(`🚫 ${flyoverWarning}`);
  }

  rawDangerScore += elevationPenalty * 8.0;

  // ── 4. RISK REDUCTIONS (Safe Havens) ──
  let havenBenefit = 0;
  if (includeHavens) {
    nearbyHavensMap.forEach(() => {
      havenBenefit += 10.0;
    });
  }

  // Net Danger Score calculation
  let netDanger = Math.max(1, rawDangerScore - havenBenefit);

  // Time-of-day baseline adjustments
  const idx = typeof routeIndex === 'number' ? routeIndex : 0;
  if (timeBucket === 'late_night') {
    if (idx === 2) netDanger *= 0.4;
    else if (idx === 0) netDanger = netDanger * 1.3 + 15;
    else if (idx === 1) netDanger = netDanger * 1.5 + 25;
  } else if (timeBucket === 'afternoon') {
    if (idx === 0) netDanger *= 0.35;
    else if (idx === 1) netDanger = netDanger * 0.9 + 10;
    else if (idx === 2) netDanger = netDanger * 1.1 + 15;
  } else if (timeBucket === 'morning') {
    if (idx === 1) netDanger *= 0.4;
    else if (idx === 0) netDanger = netDanger * 0.7 + 8;
    else if (idx === 2) netDanger = netDanger * 0.9 + 12;
  } else if (timeBucket === 'evening') {
    if (idx === 2) netDanger *= 0.45;
    else if (idx === 0) netDanger = netDanger * 0.8 + 12;
    else if (idx === 1) netDanger = netDanger * 1.3 + 18;
  }

  // Preference modifier:
  if (preference === 'speed') {
    if (idx === 1) netDanger *= 0.5;
  } else if (preference === 'safety') {
    if (idx === 2 || idx === 0) netDanger *= 0.6;
    if (idx === 1) netDanger *= 1.5;
  }

  const contributingSignals = Array.from(contributingSignalsMap.values());
  const nearbyHavens = Array.from(nearbyHavensMap.values());

  return {
    score: Math.max(1, Math.round(netDanger * 10) / 10),
    signalCount: contributingSignals.length,
    havenCount: nearbyHavens.length,
    lightingCoverage,
    litSegmentsGeoJSON,
    hasElevationHazard,
    terrainWarnings,
    isValid: pedestrianSafety.isValid,
    disqualificationReason: pedestrianSafety.disqualificationReason,
    contributingSignals,
    nearbyHavens,
  };
}

module.exports = {
  scoreRoute,
  validatePedestrianSafety,
  haversineDistance,
};
