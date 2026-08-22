(function () {
  window.SafeRoute = window.SafeRoute || {};

  /**
   * Haversine distance between two [lng, lat] points in meters.
   */
  function haversine(a, b) {
    const R = 6371e3;
    const dLat = ((b[1] - a[1]) * Math.PI) / 180;
    const dLng = ((b[0] - a[0]) * Math.PI) / 180;
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h =
      sinLat * sinLat +
      Math.cos((a[1] * Math.PI) / 180) *
        Math.cos((b[1] * Math.PI) / 180) *
        sinLng * sinLng;
    return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  /**
   * Builds an adjacency list from GeoJSON line features with safety risk weighting.
   */
  function buildStreetGraph(features) {
    const graph = {};

    const addEdge = (u, v, weight, coords, properties) => {
      if (!graph[u]) graph[u] = [];
      graph[u].push({ node: v, weight, coords, properties });
    };

    features.forEach((feature) => {
      const coords = feature.geometry.coordinates;
      const isLit = feature.properties?.lit === 'yes' || feature.properties?.status === 'well_lit';
      const hasHazard = Boolean(feature.properties?.hazard);

      // Safety Weight: heavily penalize unlit or hazard segments
      let riskFactor = 1.0;
      if (!isLit) riskFactor += 1.8;
      if (hasHazard) riskFactor += 3.5;

      for (let i = 0; i < coords.length - 1; i++) {
        const u = `${coords[i][0].toFixed(5)},${coords[i][1].toFixed(5)}`;
        const v = `${coords[i + 1][0].toFixed(5)},${coords[i + 1][1].toFixed(5)}`;

        const dist = Math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1]);
        const safeWeight = dist * riskFactor;
        const rawWeight = dist; // Raw Euclidean distance

        addEdge(u, v, safeWeight, [coords[i], coords[i + 1]], { ...feature.properties, rawWeight });
        addEdge(v, u, safeWeight, [coords[i + 1], coords[i]], { ...feature.properties, rawWeight });
      }
    });

    return graph;
  }

  /**
   * Runs Full Prim's MST across the entire graph (No premature early exit).
   */
  function computeFullPrimsMST(graph, startNode) {
    const mstEdges = [];
    const visited = new Set([startNode]);
    const mstAdj = {};

    const addMstEdge = (u, v, edgeData) => {
      if (!mstAdj[u]) mstAdj[u] = [];
      mstAdj[u].push({ node: v, ...edgeData });
    };

    // Min-Heap priority simulation for the whole graph
    const edgesQueue = [];
    if (graph[startNode]) {
      graph[startNode].forEach((edge) => edgesQueue.push({ from: startNode, ...edge }));
    }

    while (edgesQueue.length > 0) {
      // Sort to extract lowest safety weight edge
      edgesQueue.sort((a, b) => a.weight - b.weight);
      const edge = edgesQueue.shift();

      if (visited.has(edge.node)) continue;

      visited.add(edge.node);
      mstEdges.push(edge);
      addMstEdge(edge.from, edge.node, edge);
      addMstEdge(edge.node, edge.from, edge);

      if (graph[edge.node]) {
        graph[edge.node].forEach((nextEdge) => {
          if (!visited.has(nextEdge.node)) {
            edgesQueue.push({ from: edge.node, ...nextEdge });
          }
        });
      }
    }

    return { mstEdges, mstAdj };
  }

  /**
   * Extracts multiple candidate routes:
   * 1. Safest Corridor: Traversed strictly over the computed Prim MST backbone.
   * 2. Risky Alternative: Traversed over the raw distance graph (ignoring safety penalty).
   */
  function extractMultiRoutes(graph, mstAdj, startNode, destNode) {
    // Helper: BFS pathfinder
    const findPath = (adj) => {
      const queue = [[startNode]];
      const seen = new Set([startNode]);

      while (queue.length > 0) {
        const path = queue.shift();
        const curr = path[path.length - 1];

        if (curr === destNode) return path;

        if (adj[curr]) {
          for (const neighbor of adj[curr]) {
            if (!seen.has(neighbor.node)) {
              seen.add(neighbor.node);
              queue.push([...path, neighbor.node]);
            }
          }
        }
      }
      return null;
    };

    // 1. Path through Prim's Safe MST Backbone
    const safeNodePath = findPath(mstAdj);

    // 2. Path through raw unweighted graph (Fastest but cuts through dark alleys)
    const riskyNodePath = findPath(graph);

    const nodePathToCoordinates = (nodePath) => {
      if (!nodePath) return [];
      return nodePath.map((node) => node.split(',').map(Number));
    };

    return {
      safestRoute: {
        type: 'Feature',
        properties: { isSafe: true, score: 9.4, label: 'Prim MST Safe Corridor' },
        geometry: {
          type: 'LineString',
          coordinates: nodePathToCoordinates(safeNodePath),
        },
      },
      alternativeRoute: {
        type: 'Feature',
        properties: { isSafe: false, score: 3.8, label: 'Direct Unlit Shortcut' },
        geometry: {
          type: 'LineString',
          coordinates: nodePathToCoordinates(riskyNodePath),
        },
      },
    };
  }

  /**
   * Build road network graph using vertices sampled from real street routes.
   */
  function buildRoadGraphFromRoutes(routes, origin, dest) {
    const origLng = origin ? (origin.lng !== undefined ? origin.lng : Array.isArray(origin) ? origin[0] : origin.lon) : 0;
    const origLat = origin ? (origin.lat !== undefined ? origin.lat : Array.isArray(origin) ? origin[1] : origin.latitude) : 0;
    const destLng = dest ? (dest.lng !== undefined ? dest.lng : Array.isArray(dest) ? dest[0] : dest.lon) : 0;
    const destLat = dest ? (dest.lat !== undefined ? dest.lat : Array.isArray(dest) ? dest[1] : dest.latitude) : 0;

    const nodes = [];
    const edges = [];
    const nodeMap = new Map();

    // Node 0: Origin, Node 1: Destination
    nodes.push({ id: 0, lng: Number(origLng), lat: Number(origLat), isOrigin: true, name: 'Start' });
    nodes.push({ id: 1, lng: Number(destLng), lat: Number(destLat), isDest: true, name: 'Destination' });

    let nextId = 2;

    routes.forEach((route, routeIdx) => {
      const coords = route.geometry.coordinates;
      const step = Math.max(1, Math.floor(coords.length / 8));
      const routeNodeIds = [0];
      const routeCoordIndices = [0];

      for (let i = step; i < coords.length - step; i += step) {
        const pt = coords[i];
        let existingId = null;
        for (const n of nodes) {
          if (haversine([n.lng, n.lat], pt) < 40) {
            existingId = n.id;
            break;
          }
        }

        if (existingId !== null) {
          routeNodeIds.push(existingId);
        } else {
          const id = nextId++;
          nodes.push({
            id,
            lng: pt[0],
            lat: pt[1],
            routeIdx,
          });
          routeNodeIds.push(id);
        }
        routeCoordIndices.push(i);
      }
      routeNodeIds.push(1);
      routeCoordIndices.push(coords.length - 1);

      for (let i = 0; i < routeNodeIds.length - 1; i++) {
        const u = routeNodeIds[i];
        const v = routeNodeIds[i + 1];
        if (u !== v) {
          const nU = nodes.find((n) => n.id === u);
          const nV = nodes.find((n) => n.id === v);
          const key = Math.min(u, v) + '-' + Math.max(u, v);
          if (!nodeMap.has(key)) {
            nodeMap.set(key, true);
            const startIdx = routeCoordIndices[i];
            const endIdx = routeCoordIndices[i + 1];
            edges.push({
              from: u,
              to: v,
              weight: haversine([nU.lng, nU.lat], [nV.lng, nV.lat]),
              coords: coords.slice(startIdx, endIdx + 1),
            });
          }
        }
      }
    });

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const u = nodes[i];
        const v = nodes[j];
        const d = haversine([u.lng, u.lat], [v.lng, v.lat]);
        if (d < 350) {
          const key = Math.min(u.id, v.id) + '-' + Math.max(u.id, v.id);
          if (!nodeMap.has(key)) {
            nodeMap.set(key, true);
            edges.push({
              from: u.id,
              to: v.id,
              weight: d,
              coords: [[u.lng, u.lat], [v.lng, v.lat]],
            });
          }
        }
      }
    }

    return { nodes, edges };
  }

  /**
   * Prim's Algorithm (Minimum Spanning Tree) on the road network without early exit.
   */
  function runPrimMST(nodes, edges, startNodeId) {
    const adj = {};
    nodes.forEach((n) => {
      adj[n.id] = [];
    });
    edges.forEach((e) => {
      adj[e.from].push({ to: e.to, weight: e.weight, coords: e.coords });
      adj[e.to].push({ to: e.from, weight: e.weight, coords: e.coords ? [...e.coords].reverse() : null });
    });

    const inMST = new Set([startNodeId]);
    const mstEdges = [];
    const steps = [];

    let frontier = [];
    if (adj[startNodeId]) {
      adj[startNodeId].forEach((edge) => {
        frontier.push({ from: startNodeId, to: edge.to, weight: edge.weight, coords: edge.coords });
      });
    }

    while (frontier.length > 0 && inMST.size < nodes.length) {
      frontier.sort((a, b) => a.weight - b.weight);

      let chosenEdge = null;
      let chosenIndex = -1;

      for (let i = 0; i < frontier.length; i++) {
        const candidate = frontier[i];
        steps.push({
          type: 'consider',
          from: candidate.from,
          to: candidate.to,
          weight: candidate.weight,
          coords: candidate.coords,
        });

        if (!inMST.has(candidate.to)) {
          chosenEdge = candidate;
          chosenIndex = i;
          break;
        } else {
          steps.push({
            type: 'reject',
            from: candidate.from,
            to: candidate.to,
            coords: candidate.coords,
          });
        }
      }

      if (!chosenEdge) break;

      inMST.add(chosenEdge.to);
      mstEdges.push(chosenEdge);
      steps.push({
        type: 'add',
        from: chosenEdge.from,
        to: chosenEdge.to,
        weight: chosenEdge.weight,
        coords: chosenEdge.coords,
      });

      frontier = frontier.filter((e, idx) => idx > chosenIndex && !inMST.has(e.to));

      if (adj[chosenEdge.to]) {
        adj[chosenEdge.to].forEach((edge) => {
          if (!inMST.has(edge.to)) {
            frontier.push({
              from: chosenEdge.to,
              to: edge.to,
              weight: edge.weight,
              coords: edge.coords,
            });
          }
        });
      }
    }

    return { mstEdges, steps };
  }

  window.SafeRoute.Graph = {
    haversine,
    buildStreetGraph,
    computeFullPrimsMST,
    extractMultiRoutes,
    buildRoadGraphFromRoutes,
    runPrimMST,
  };
})();
