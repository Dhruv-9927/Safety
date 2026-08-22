const express = require('express');
const router = express.Router();
const { scoreRoute } = require('../engine/scoring');
const { generateExplanation } = require('../engine/explainability');
const { db } = require('../db');

// POST /api/score-routes
router.post('/', async (req, res) => {
  const { routes, time_bucket, preference, include_havens } = req.body;

  if (!routes || !Array.isArray(routes) || !time_bucket) {
    return res.status(400).json({ error: 'routes array and time_bucket are required' });
  }

  const mapboxToken = process.env.MAPBOX_TOKEN || '';

  try {
    const scoredRoutesPromises = routes.map(async (route, index) => {
      const coords = route.coordinates;
      const scoringResult = await scoreRoute(
        coords,
        time_bucket,
        db,
        index,
        preference || 'balanced',
        include_havens === true,
        mapboxToken,
        route
      );

      const {
        score,
        signalCount,
        havenCount,
        lightingCoverage,
        litSegmentsGeoJSON,
        hasElevationHazard,
        terrainWarnings,
        isValid,
        disqualificationReason,
        contributingSignals,
        nearbyHavens,
      } = scoringResult;

      const explanation = generateExplanation(contributingSignals, score, time_bucket, {
        havenCount,
        nearbyHavens,
        terrainWarnings,
        lightingCoverage,
        hasElevationHazard,
      });

      return {
        routeIndex: index,
        score,
        signalCount,
        havenCount,
        lightingCoverage,
        litSegmentsGeoJSON,
        hasElevationHazard,
        terrainWarnings,
        isValid,
        disqualificationReason,
        confidence: explanation.confidenceLevel,
        explanation,
        nearbyHavens,
      };
    });

    const scoredRoutes = await Promise.all(scoredRoutesPromises);

    // Find safest and fastest
    let safestIndex = 0;
    let minScore = Infinity;

    let fastestIndex = 0;
    let minDuration = Infinity;

    scoredRoutes.forEach((sr, i) => {
      if (sr.score < minScore) {
        minScore = sr.score;
        safestIndex = i;
      }

      const duration = routes[i].duration || Infinity;
      if (duration < minDuration) {
        minDuration = duration;
        fastestIndex = i;
      }
    });

    res.json({
      scoredRoutes,
      safestIndex,
      fastestIndex,
    });
  } catch (error) {
    console.error('Error scoring routes:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
