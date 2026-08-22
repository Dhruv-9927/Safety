const express = require('express');
const router = express.Router();
const { stmts, getAllSafeHavens } = require('../db');

function haversine(lat1, lon1, lat2, lon2) {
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

function computeDirectionSimilarity(orig1, dest1, orig2, dest2) {
  const v1x = dest1[0] - orig1[0];
  const v1y = dest1[1] - orig1[1];
  const v2x = dest2[0] - orig2[0];
  const v2y = dest2[1] - orig2[1];

  const dot = v1x * v2x + v1y * v2y;
  const mag1 = Math.sqrt(v1x * v1x + v1y * v1y);
  const mag2 = Math.sqrt(v2x * v2x + v2y * v2y);

  if (mag1 === 0 || mag2 === 0) return 1.0;
  return dot / (mag1 * mag2);
}

router.get('/matches', (req, res) => {
  const { origin_lat, origin_lng, dest_lat, dest_lng } = req.query;

  const oLat = parseFloat(origin_lat);
  const oLng = parseFloat(origin_lng);
  const dLat = parseFloat(dest_lat);
  const dLng = parseFloat(dest_lng);

  if (isNaN(oLat) || isNaN(oLng) || isNaN(dLat) || isNaN(dLng)) {
    return res.status(400).json({ error: 'Valid origin and destination coordinates are required' });
  }

  try {
    const activeWalkers = stmts.getActiveCoWalkers.all();
    const havens = getAllSafeHavens();

    const matches = [];

    for (const walker of activeWalkers) {
      const originDist = haversine(oLat, oLng, walker.origin_lat, walker.origin_lng);
      if (originDist > 3000) continue;

      const destDist = haversine(dLat, dLng, walker.dest_lat, walker.dest_lng);
      const similarity = computeDirectionSimilarity(
        [oLng, oLat],
        [dLng, dLat],
        [walker.origin_lng, walker.origin_lat],
        [walker.dest_lng, walker.dest_lat]
      );

      if (similarity < 0.25 && destDist > 2000) continue;

      const overlapPct = Math.min(98, Math.max(55, Math.round(similarity * 100)));

      const midLat = (oLat + walker.origin_lat) / 2;
      const midLng = (oLng + walker.origin_lng) / 2;

      let nearestHaven = null;
      let minHavenDist = Infinity;
      for (const h of havens) {
        const d = haversine(midLat, midLng, h.lat, h.lng);
        if (d < minHavenDist) {
          minHavenDist = d;
          nearestHaven = h;
        }
      }

      matches.push({
        id: walker.id,
        name: walker.name,
        avatar: walker.avatar || '👩',
        verifiedBadge: walker.verified_badge || 'Verified Walker',
        rating: walker.rating || 4.9,
        walksCount: walker.walks_count || 14,
        originName: walker.origin_name || 'Nearby Street',
        destName: walker.dest_name || 'Destination Area',
        departureTime: walker.departure_time || 'Leaving in ~5 mins',
        originDistanceMeters: Math.round(originDist),
        overlapPercentage: overlapPct,
        suggestedMeetingHaven: nearestHaven
          ? {
              id: nearestHaven.id,
              name: nearestHaven.name,
              type: nearestHaven.type,
              lat: nearestHaven.lat,
              lng: nearestHaven.lng,
              distanceMeters: Math.round(minHavenDist),
            }
          : {
              name: 'Public Metro Station Concourse',
              type: 'metro_station',
              lat: midLat,
              lng: midLng,
              distanceMeters: Math.round(originDist / 2),
            },
      });
    }

    matches.sort((a, b) => b.overlapPercentage - a.overlapPercentage || a.originDistanceMeters - b.originDistanceMeters);

    res.json({ matches });
  } catch (error) {
    console.error('Error fetching co-walker matches:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/register', (req, res) => {
  const {
    session_id,
    name,
    avatar,
    origin_lat,
    origin_lng,
    origin_name,
    dest_lat,
    dest_lng,
    dest_name,
    departure_time,
  } = req.body;

  if (!session_id || !name || typeof origin_lat !== 'number' || typeof origin_lng !== 'number') {
    return res.status(400).json({ error: 'Required fields missing' });
  }

  const now = new Date().toISOString();
  try {
    const info = stmts.insertCoWalker.run(
      session_id,
      name,
      avatar || '👩',
      origin_lat,
      origin_lng,
      origin_name || 'Current Point',
      dest_lat || origin_lat,
      dest_lng || origin_lng,
      dest_name || 'Destination',
      departure_time || 'Now',
      'Verified Walker',
      4.9,
      1,
      now
    );

    res.status(201).json({
      id: info.lastInsertRowid,
      success: true,
      message: 'Registered in Women Co-Walker Pool',
    });
  } catch (error) {
    console.error('Error registering co-walker:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/pair', (req, res) => {
  const { walker_id, meeting_haven_id } = req.body;
  if (!walker_id) {
    return res.status(400).json({ error: 'walker_id is required' });
  }

  try {
    const targetWalker = stmts.findCoWalkerById.get(walker_id);
    if (!targetWalker) {
      return res.status(404).json({ error: 'Walker not found or already paired' });
    }

    stmts.pairCoWalkers.run(999, meeting_haven_id || null, walker_id);

    res.json({
      success: true,
      partner: {
        id: targetWalker.id,
        name: targetWalker.name,
        avatar: targetWalker.avatar,
        verifiedBadge: targetWalker.verified_badge,
        rating: targetWalker.rating,
      },
      message: `Paired successfully with ${targetWalker.name}!`,
    });
  } catch (error) {
    console.error('Error pairing co-walker:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
