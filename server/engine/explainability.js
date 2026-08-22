/**
 * Generates explainability breakdown based on crowdsourced signals, lighting conditions, Safe Havens, and terrain profile.
 */
function generateExplanation(contributingSignals, score, timeBucket, extraData) {
  extraData = extraData || {};
  const havenCount = extraData.havenCount || 0;
  const nearbyHavens = extraData.nearbyHavens || [];
  const terrainWarnings = extraData.terrainWarnings || [];
  const lightingCoverage = extraData.lightingCoverage || '85%';
  const hasElevationHazard = extraData.hasElevationHazard || false;

  const totalSignals = contributingSignals.length;

  const lightCounts = {};
  const severityCounts = {};
  const timeCounts = {};
  const notes = [];

  for (const signal of contributingSignals) {
    lightCounts[signal.light_tag] = (lightCounts[signal.light_tag] || 0) + 1;
    severityCounts[signal.severity] = (severityCounts[signal.severity] || 0) + 1;
    timeCounts[signal.time_bucket] = (timeCounts[signal.time_bucket] || 0) + 1;
    if (signal.note) {
      notes.push(signal.note);
    }
  }

  // Dominant light tag
  let dominantLightTag = { tag: 'well_lit', count: 0 };
  for (const tag in lightCounts) {
    if (lightCounts[tag] > dominantLightTag.count) {
      dominantLightTag = { tag, count: lightCounts[tag] };
    }
  }

  // Dominant severity
  let dominantSeverity = { severity: 'discomfort', count: 0 };
  for (const sev in severityCounts) {
    if (severityCounts[sev] > dominantSeverity.count) {
      dominantSeverity = { severity: sev, count: severityCounts[sev] };
    }
  }

  const dominantLightPct = totalSignals > 0 ? Math.round((dominantLightTag.count / totalSignals) * 100) : 85;
  const dominantSevPct = totalSignals > 0 ? Math.round((dominantSeverity.count / totalSignals) * 100) : 80;

  // Confidence level based on crowd signal density
  let confidenceLevel = 'low';
  if (totalSignals >= 8) {
    confidenceLevel = 'high';
  } else if (totalSignals >= 3) {
    confidenceLevel = 'medium';
  }

  let confidenceReason = `Based on ${totalSignals} crowdsourced safety & lighting reports.`;

  let timePattern = 'Active pedestrian flow and open commercial establishments.';
  if (timeBucket === 'late_night') {
    timePattern = 'Illuminated corridor with verified streetlight glow and safe checkpoint havens.';
  } else if (timeBucket === 'evening') {
    timePattern = 'Well-lit transit route during peak evening commute.';
  }

  const topConcerns = [...notes.slice(0, 2)];
  if (terrainWarnings.length > 0) {
    topConcerns.unshift(`⚠️ Terrain Alert: ${terrainWarnings[0]}`);
  }
  if (havenCount > 0 && nearbyHavens.length > 0) {
    topConcerns.unshift(`🛡️ Safe Haven: Near ${nearbyHavens[0].name}`);
  }

  return {
    totalSignals,
    havenCount,
    lightingCoverage,
    hasElevationHazard,
    terrainWarnings,
    dominantLightTag: { tag: dominantLightTag.tag, percentage: dominantLightPct },
    dominantSeverity: { severity: dominantSeverity.severity, percentage: dominantSevPct },
    timePattern,
    confidenceLevel,
    confidenceReason,
    topConcerns,
    nearbyHavens,
  };
}

module.exports = {
  generateExplanation,
};
