const { db } = require('./db');

function runSeed() {
  console.log('Clearing database tables...');
  db.exec('DELETE FROM signals; DELETE FROM cctv_signals; DELETE FROM safe_havens; DELETE FROM micro_pulses;');

  console.log('Seeding Grid-Snapped CCTV Camera Coverage Signals (Radar Bot Layer)...');
  const cctvStmt = db.prepare(`
    INSERT INTO cctv_signals (lat, lng, road_type, confidence_score, last_confirmed_timestamp, confirmations_count, source)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  function generateGridCCTVs(centerLat, centerLng, count = 200) {
    const cameras = [];
    const step = 0.0025; // ~250m grid spacing
    const radius = Math.floor(Math.sqrt(count) / 2);
    const now = new Date();

    for (let x = -radius; x <= radius; x++) {
      for (let y = -radius; y <= radius; y++) {
        const daysAgo = Math.random() * 20;
        const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
        cameras.push({
          lat: centerLat + (x * step) + (Math.random() * 0.0006 - 0.0003),
          lng: centerLng + (y * step) + (Math.random() * 0.0006 - 0.0003),
          road_type: (Math.abs(x) % 2 === 0) ? 'primary_junction' : 'pedestrian_street',
          confidence_score: Number((0.75 + Math.random() * 0.25).toFixed(2)),
          timestamp: date.toISOString(),
          confirmations: 1 + Math.floor(Math.random() * 8),
          source: 'municipal_grid'
        });
      }
    }
    return cameras;
  }

  const hydCCTVs = generateGridCCTVs(17.4455, 78.3489, 225);
  const delhiCCTVs = generateGridCCTVs(28.6320, 77.2200, 150);
  const allCCTVs = [...hydCCTVs, ...delhiCCTVs];

  const insertCCTVs = db.transaction((items) => {
    for (const c of items) {
      cctvStmt.run(c.lat, c.lng, c.road_type, c.confidence_score, c.timestamp, c.confirmations, c.source);
    }
  });
  insertCCTVs(allCCTVs);

  console.log('Seeding Safe Havens & Medical Centres (24/7 Verified Spots)...');
  const havenStmt = db.prepare(`
    INSERT INTO safe_havens (name, type, lat, lng, is_24_7)
    VALUES (?, ?, ?, ?, 1)
  `);

  const havensList = [
    // Hyderabad Havens & Medical Centres
    { name: 'Continental Hospital 24/7 ER Gate', type: 'medical', lat: 17.4215, lng: 78.3390 },
    { name: 'Apollo Health City & Emergency Room', type: 'medical', lat: 17.4168, lng: 78.4110 },
    { name: 'Care Hospital Emergency Unit - Gachibowli', type: 'medical', lat: 17.4390, lng: 78.3630 },
    { name: 'Apollo 24/7 Pharmacy - Gachibowli', type: 'pharmacy', lat: 17.4442, lng: 78.3512 },
    { name: 'MedPlus 24/7 Pharmacy - Botanical Garden', type: 'pharmacy', lat: 17.4560, lng: 78.3590 },
    { name: 'Apollo 24/7 Pharmacy - Hitech City', type: 'pharmacy', lat: 17.4505, lng: 78.3745 },
    { name: 'Gachibowli Traffic Police Booth', type: 'police_booth', lat: 17.4405, lng: 78.3482 },
    { name: 'Cyberabad Police Commissionerate Help Post', type: 'police_booth', lat: 17.4410, lng: 78.3680 },
    { name: 'Raidurg Metro Station Gate 2', type: 'metro_station', lat: 17.4435, lng: 78.3780 },
    { name: 'Hitech City Metro Station Gate 1', type: 'metro_station', lat: 17.4490, lng: 78.3720 },
    { name: 'Indian Oil 24/7 Petrol Station', type: 'fuel_station_247', lat: 17.4475, lng: 78.3580 },

    // Delhi Havens & Medical Centres
    { name: 'Lady Hardinge Medical College 24/7 ER', type: 'medical', lat: 28.6360, lng: 77.2100 },
    { name: 'Ram Manohar Lohia (RML) Emergency Care', type: 'medical', lat: 28.6245, lng: 77.2015 },
    { name: 'Apollo Pharmacy 24/7 Connaught Place', type: 'pharmacy', lat: 28.6310, lng: 77.2165 },
    { name: 'Apollo 24/7 Pharmacy - Paharganj', type: 'pharmacy', lat: 28.6435, lng: 77.2155 },
    { name: 'Paharganj Police Help Booth', type: 'police_booth', lat: 28.6410, lng: 77.2140 },
    { name: 'New Delhi Metro Station Gate 2 (Police Post)', type: 'metro_station', lat: 28.6425, lng: 77.2215 },
    { name: 'Rajiv Chowk Metro Gate 7 (Central Concourse)', type: 'metro_station', lat: 28.6328, lng: 77.2195 },
    { name: 'HP 24/7 Fuel Bunk & Mart', type: 'fuel_station_247', lat: 28.6440, lng: 77.2250 },
  ];

  const insertHavens = db.transaction((items) => {
    for (const h of items) {
      havenStmt.run(h.name, h.type, h.lat, h.lng);
    }
  });
  insertHavens(havensList);

  console.log('Seeding Crowdsourced Discomfort & Incident Signals...');
  const signalStmt = db.prepare(`
    INSERT INTO signals (lat, lng, timestamp, time_bucket, light_tag, severity, note, proof_of_walk_verified)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const notes = [
    'Poorly lit street near construction site',
    'Stray dogs, broken streetlights',
    'Isolated stretch after 9 PM',
    'Broken streetlight, very dark',
    'Active pedestrian traffic and open shops',
    'Feels unsafe after 10pm, no security',
    'No CCTV cameras, dark alleyway',
    'Well lit main road but narrow pavement',
    'Dim underpass, few pedestrians',
    'Overgrown trees blocking street lamp',
    'Active auto stand with bright streetlights',
    'Empty commercial complex after business hours',
  ];

  const timeBuckets = ['morning', 'afternoon', 'evening', 'late_night'];
  const lightTags = ['well_lit', 'dim', 'dark'];

  const signalHotspots = [
    { lat: 17.4455, lng: 78.3489, count: 60 },
    { lat: 17.4401, lng: 78.3489, count: 60 },
    { lat: 17.4489, lng: 78.3715, count: 60 },
    { lat: 17.4575, lng: 78.3570, count: 50 },
    { lat: 28.6320, lng: 77.2200, count: 60 },
    { lat: 28.6430, lng: 77.2120, count: 60 },
    { lat: 28.6360, lng: 77.2150, count: 50 },
  ];

  const now = new Date();
  const insertSignals = db.transaction(() => {
    signalHotspots.forEach((hs) => {
      for (let i = 0; i < hs.count; i++) {
        const offsetLat = (Math.random() - 0.5) * 0.02;
        const offsetLng = (Math.random() - 0.5) * 0.02;
        const bucket = timeBuckets[Math.floor(Math.random() * timeBuckets.length)];
        const light = lightTags[Math.floor(Math.random() * lightTags.length)];
        const sev = Math.random() > 0.3 ? 'discomfort' : 'incident';
        const note = notes[Math.floor(Math.random() * notes.length)];
        const daysAgo = Math.random() * 40;
        const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);

        signalStmt.run(
          hs.lat + offsetLat,
          hs.lng + offsetLng,
          date.toISOString(),
          bucket,
          light,
          sev,
          note,
          1
        );
      }
    });
  });
  insertSignals();

  console.log('Seeding Verified Active Women Co-Walkers (HerWalk Pool)...');
  const cowalkerStmt = db.prepare(`
    INSERT INTO women_cowalkers (session_id, name, avatar, origin_lat, origin_lng, origin_name, dest_lat, dest_lng, dest_name, departure_time, status, verified_badge, rating, walks_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
  `);

  const cowalkersList = [
    // Hyderabad Walkers
    {
      session_id: 'walker_hyd_1',
      name: 'Ananya Sharma',
      avatar: '👩‍💼',
      origin_lat: 17.4420,
      origin_lng: 78.3495,
      origin_name: 'Gachibowli Junction',
      dest_lat: 17.4490,
      dest_lng: 78.3720,
      dest_name: 'Hitech City Metro Gate 1',
      departure_time: 'Leaving in ~4 mins',
      verified_badge: '🛡️ Verified Student Walker',
      rating: 4.95,
      walks_count: 28,
    },
    {
      session_id: 'walker_hyd_2',
      name: 'Dr. Sneha Reddy',
      avatar: '👩‍⚕️',
      origin_lat: 17.4410,
      origin_lng: 78.3510,
      origin_name: 'Bio-Diversity Park Road',
      dest_lat: 17.4435,
      dest_lng: 78.3780,
      dest_name: 'Raidurg Metro Concourse',
      departure_time: 'Leaving in ~8 mins',
      verified_badge: '🏥 Verified Healthcare Worker',
      rating: 5.0,
      walks_count: 42,
    },
    {
      session_id: 'walker_hyd_3',
      name: 'Pooja Iyer',
      avatar: '👩‍💻',
      origin_lat: 17.4465,
      origin_lng: 78.3560,
      origin_name: 'Botanical Garden Main Gate',
      dest_lat: 17.4505,
      dest_lng: 78.3745,
      dest_name: 'Cyber Towers Quad',
      departure_time: 'Leaving in ~5 mins',
      verified_badge: '🛡️ Verified IT Professional',
      rating: 4.9,
      walks_count: 19,
    },

    // Delhi Walkers
    {
      session_id: 'walker_delhi_1',
      name: 'Meera Verma',
      avatar: '👩‍🎓',
      origin_lat: 28.6315,
      origin_lng: 77.2180,
      origin_name: 'Connaught Place Inner Circle',
      dest_lat: 28.6425,
      dest_lng: 77.2215,
      dest_name: 'New Delhi Railway Station Gate 2',
      departure_time: 'Leaving in ~3 mins',
      verified_badge: '🛡️ Verified Campus Walker',
      rating: 4.92,
      walks_count: 31,
    },
    {
      session_id: 'walker_delhi_2',
      name: 'Kavita Singh',
      avatar: '👩‍🏫',
      origin_lat: 28.6340,
      origin_lng: 77.2150,
      origin_name: 'Barakhamba Road Crossing',
      dest_lat: 28.6328,
      dest_lng: 77.2195,
      dest_name: 'Rajiv Chowk Central Concourse',
      departure_time: 'Leaving in ~7 mins',
      verified_badge: '🛡️ Verified Civic Volunteer',
      rating: 4.98,
      walks_count: 53,
    },
  ];

  const nowTime = new Date().toISOString();
  for (const w of cowalkersList) {
    cowalkerStmt.run(
      w.session_id,
      w.name,
      w.avatar,
      w.origin_lat,
      w.origin_lng,
      w.origin_name,
      w.dest_lat,
      w.dest_lng,
      w.dest_name,
      w.departure_time,
      w.verified_badge,
      w.rating,
      w.walks_count,
      nowTime
    );
  }

  const signalCount = db.prepare('SELECT COUNT(*) as c FROM signals').get().c;
  const cctvCount = db.prepare('SELECT COUNT(*) as c FROM cctv_signals').get().c;
  const havenCount = db.prepare('SELECT COUNT(*) as c FROM safe_havens').get().c;
  const cowalkerCount = db.prepare('SELECT COUNT(*) as c FROM women_cowalkers').get().c;

  console.log(`✅ Seed Complete:`);
  console.log(`- ${signalCount} Crowdsourced Safety Signals`);
  console.log(`- ${cctvCount} Grid-Snapped CCTV Camera Coverage Signals (Radar Bot)`);
  console.log(`- ${havenCount} Safe Havens & Medical Centres (24/7 Verified Spots)`);
  console.log(`- ${cowalkerCount} Verified Women Co-Walkers (HerWalk Network)`);
}

runSeed();
db.close();
