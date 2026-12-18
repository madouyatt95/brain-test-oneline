/**
 * Brain Test — One Line
 * Deterministic puzzle generator & Hamiltonian path solver (100% guaranteed solvable)
 */

(function (global) {
  'use strict';

  // Fast deterministic PRNG (Mulberry32)
  function createRNG(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function cellKey(r, c) {
    return `${r},${c}`;
  }

  function wallKey(r1, c1, r2, c2) {
    if (r1 < r2 || (r1 === r2 && c1 < c2)) {
      return `${r1},${c1}|${r2},${c2}`;
    }
    return `${r2},${c2}|${r1},${c1}`;
  }

  const DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  // Build adjacency graph for a level
  function buildGraph(level) {
    const active = new Set(level.cells.map(([r, c]) => cellKey(r, c)));
    const walls = new Set(level.walls || []);
    const adj = new Map();

    for (const [r, c] of level.cells) {
      const k = cellKey(r, c);
      const neighbors = [];
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        const nk = cellKey(nr, nc);
        if (active.has(nk) && !walls.has(wallKey(r, c, nr, nc))) {
          neighbors.push([nr, nc]);
        }
      }
      adj.set(k, neighbors);
    }
    return { active, walls, adj };
  }

  // Check if all unvisited nodes remain connected (BFS) — huge pruning speedup
  function isUnvisitedConnected(adj, visitedSet, totalCount, currentKey) {
    const remaining = totalCount - visitedSet.size;
    if (remaining <= 1) return true;

    // Start BFS from current node's unvisited neighbors
    let startKey = null;
    for (const [nr, nc] of adj.get(currentKey) || []) {
      const nk = cellKey(nr, nc);
      if (!visitedSet.has(nk)) {
        startKey = nk;
        break;
      }
    }
    if (!startKey) return false;

    const seen = new Set([startKey]);
    const queue = [startKey];
    let head = 0;
    let deadEnds = 0;

    while (head < queue.length) {
      const u = queue[head++];
      let unvisitedDeg = 0;
      const neighbors = adj.get(u) || [];
      for (let i = 0; i < neighbors.length; i++) {
        const nk = cellKey(neighbors[i][0], neighbors[i][1]);
        if (!visitedSet.has(nk)) {
          unvisitedDeg++;
          if (!seen.has(nk)) {
            seen.add(nk);
            queue.push(nk);
          }
        }
      }
      if (unvisitedDeg === 0 && remaining > 1) return false;
      if (unvisitedDeg === 1) {
        // Count unvisited nodes with only 1 unvisited neighbor (unless adjacent to currentKey)
        let adjToCurrent = false;
        for (let i = 0; i < neighbors.length; i++) {
          if (cellKey(neighbors[i][0], neighbors[i][1]) === currentKey) {
            adjToCurrent = true;
            break;
          }
        }
        if (!adjToCurrent) deadEnds++;
      }
    }

    if (seen.size !== remaining) return false;
    if (deadEnds > 1) return false;
    return true;
  }

  /**
   * Solve or complete a partial path on a level.
   * Respects:
   * - walls
   * - forcedStart (if path is empty)
   * - checkpoints: Map/Object of cellKey -> integer order (1, 2, 3...) that must be visited in ascending order
   * Returns a completed path array [[r,c], ...] or null.
   */
  function solveFromPath(level, partialPath, maxNodes = 8000) {
    const { adj } = buildGraph(level);
    const total = level.cells.length;
    const checkpoints = level.checkpoints || {};
    const cpKeys = Object.keys(checkpoints);
    const maxCp = cpKeys.length > 0 ? Math.max(...cpKeys.map((k) => checkpoints[k])) : 0;

    // Validate partial path checkpoints
    let nextCp = 1;
    const visited = new Set();
    const path = [];

    for (let i = 0; i < partialPath.length; i++) {
      const [r, c] = partialPath[i];
      const k = cellKey(r, c);
      if (!adj.has(k) || visited.has(k)) return null;
      if (i === 0 && level.forcedStart) {
        if (r !== level.forcedStart[0] || c !== level.forcedStart[1]) return null;
      }
      if (i > 0) {
        const prev = partialPath[i - 1];
        const prevNeighbors = adj.get(cellKey(prev[0], prev[1])) || [];
        const ok = prevNeighbors.some(([nr, nc]) => nr === r && nc === c);
        if (!ok) return null;
      }
      if (checkpoints[k] !== undefined) {
        if (checkpoints[k] !== nextCp) return null;
        nextCp++;
      }
      visited.add(k);
      path.push([r, c]);
    }

    if (path.length === total) {
      return nextCp > maxCp ? path : null;
    }

    let nodesExplored = 0;

    function dfs(r, c, currentNextCp) {
      if (++nodesExplored > maxNodes) return false;
      if (path.length === total) {
        return currentNextCp > maxCp;
      }

      const k = cellKey(r, c);
      if (!isUnvisitedConnected(adj, visited, total, k)) return false;

      // Collect valid next moves, ordered by Warnsdorff heuristic (fewest onward moves first)
      const neighbors = adj.get(k) || [];
      const candidates = [];
      for (let i = 0; i < neighbors.length; i++) {
        const [nr, nc] = neighbors[i];
        const nk = cellKey(nr, nc);
        if (visited.has(nk)) continue;
        const cp = checkpoints[nk];
        if (cp !== undefined && cp !== currentNextCp) continue;

        let deg = 0;
        const nn = adj.get(nk) || [];
        for (let j = 0; j < nn.length; j++) {
          if (!visited.has(cellKey(nn[j][0], nn[j][1]))) deg++;
        }
        candidates.push({ nr, nc, nk, deg, nextCp: cp !== undefined ? currentNextCp + 1 : currentNextCp });
      }

      candidates.sort((a, b) => a.deg - b.deg);

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];
        visited.add(cand.nk);
        path.push([cand.nr, cand.nc]);
        if (dfs(cand.nr, cand.nc, cand.nextCp)) return true;
        path.pop();
        visited.delete(cand.nk);
      }
      return false;
    }

    if (path.length > 0) {
      const last = path[path.length - 1];
      return dfs(last[0], last[1], nextCp) ? path : null;
    }

    // Empty path: try valid starting cells
    let starts = level.cells;
    if (level.forcedStart) {
      starts = [level.forcedStart];
    } else if (maxCp >= 1) {
      // Any start allowed unless checkpoint 1 is forced? Usually checkpoint 1 IS forcedStart when checkpoints exist
      starts = level.cells;
    }

    for (const [sr, sc] of starts) {
      const sk = cellKey(sr, sc);
      const cp = checkpoints[sk];
      if (cp !== undefined && cp !== 1) continue;
      visited.add(sk);
      path.push([sr, sc]);
      if (dfs(sr, sc, cp === 1 ? 2 : 1)) return path;
      path.pop();
      visited.delete(sk);
      if (nodesExplored > maxNodes) break;
    }
    return null;
  }

  /**
   * Count distinct solutions up to `limit` to gauge difficulty.
   */
  function countSolutions(level, limit = 15, maxNodes = 6000) {
    const { adj } = buildGraph(level);
    const total = level.cells.length;
    const checkpoints = level.checkpoints || {};
    const cpKeys = Object.keys(checkpoints);
    const maxCp = cpKeys.length > 0 ? Math.max(...cpKeys.map((k) => checkpoints[k])) : 0;

    let count = 0;
    let nodes = 0;
    const visited = new Set();

    function dfs(r, c, depth, currentNextCp) {
      if (count >= limit || ++nodes > maxNodes) return;
      if (depth === total) {
        if (currentNextCp > maxCp) count++;
        return;
      }
      const k = cellKey(r, c);
      if (!isUnvisitedConnected(adj, visited, total, k)) return;

      const neighbors = adj.get(k) || [];
      for (let i = 0; i < neighbors.length; i++) {
        const [nr, nc] = neighbors[i];
        const nk = cellKey(nr, nc);
        if (visited.has(nk)) continue;
        const cp = checkpoints[nk];
        if (cp !== undefined && cp !== currentNextCp) continue;

        visited.add(nk);
        dfs(nr, nc, depth + 1, cp !== undefined ? currentNextCp + 1 : currentNextCp);
        visited.delete(nk);
        if (count >= limit || nodes > maxNodes) return;
      }
    }

    const starts = level.forcedStart ? [level.forcedStart] : level.cells;
    for (const [sr, sc] of starts) {
      const sk = cellKey(sr, sc);
      const cp = checkpoints[sk];
      if (cp !== undefined && cp !== 1) continue;
      visited.add(sk);
      dfs(sr, sc, 1, cp === 1 ? 2 : 1);
      visited.delete(sk);
      if (count >= limit || nodes > maxNodes) break;
    }
    return count;
  }

  /**
   * Curated opening levels — smooth onboarding + iconic viral blackboard homage!
   */
  const CURATED_LEVELS = [
    // Level 1: Friendly 3x3 minus 1 corner — immediate "aha!" in 4 seconds
    {
      id: 1,
      title: 'Échauffement',
      subtitle: 'Relie tous les cercles en un seul trait',
      rows: 3,
      cols: 3,
      cells: [
        [0, 0], [0, 1], [0, 2],
        [1, 0], [1, 1], [1, 2],
        [2, 0], [2, 1],
      ],
      forcedStart: [0, 0],
      walls: [],
      checkpoints: {},
      solution: [[0, 0], [0, 1], [0, 2], [1, 2], [1, 1], [2, 1], [2, 0], [1, 0]],
    },
    // Level 2: 4x4 with 2 strategic holes (1 odd, 1 even removed -> 14 circles)
    {
      id: 2,
      title: 'Sans lever la craie',
      subtitle: 'Pas de diagonales !',
      rows: 4,
      cols: 4,
      cells: [
        [0, 0], [0, 1], [0, 2],
        [1, 0], [1, 1], [1, 2], [1, 3],
        [2, 0], [2, 1], [2, 2], [2, 3],
        [3, 0], [3, 1], [3, 2],
      ],
      forcedStart: [0, 2],
      walls: [],
      checkpoints: {},
      solution: null,
    },
    // Level 3: 4x4 with 1 center hole — free start! (15 circles: 8 odd, 7 even -> solvable!)
    {
      id: 3,
      title: 'Le trou central',
      subtitle: 'Départ libre — trouve le bon point de départ',
      rows: 4,
      cols: 4,
      cells: [
        [0, 0], [0, 1], [0, 2], [0, 3],
        [1, 0], [1, 2], [1, 3],
        [2, 0], [2, 1], [2, 2], [2, 3],
        [3, 0], [3, 1], [3, 2], [3, 3],
      ],
      forcedStart: null,
      walls: [],
      checkpoints: {},
      solution: null,
    },
    // Level 4: Hommage direct au tableau noir viral (5x5 avec les coins coupés — 20 cercles!)
    {
      id: 4,
      title: 'Le défi viral',
      subtitle: 'Inspiré du célèbre tableau noir !',
      rows: 5,
      cols: 5,
      cells: [
        [0, 0], [0, 1], [0, 2],
        [1, 0], [1, 1], [1, 2], [1, 3], [1, 4],
        [2, 0], [2, 1], [2, 2], [2, 3], [2, 4],
        [3, 1], [3, 2], [3, 3], [3, 4],
        [4, 1], [4, 2], [4, 3],
      ],
      forcedStart: [4, 3],
      walls: [],
      checkpoints: {},
      solution: [
        [4, 3], [4, 2], [4, 1], [3, 1], [3, 2], [3, 3], [3, 4],
        [2, 4], [1, 4], [1, 3], [2, 3], [2, 2], [2, 1], [2, 0],
        [1, 0], [1, 1], [1, 2], [0, 2], [0, 1], [0, 0],
      ],
    },
    // Level 5: Introduction aux murs rouges à la craie
    {
      id: 5,
      title: 'Barrières',
      subtitle: 'Interdit de traverser les traits rouges',
      rows: 4,
      cols: 4,
      cells: [
        [0, 0], [0, 1], [0, 2], [0, 3],
        [1, 0], [1, 1], [1, 2], [1, 3],
        [2, 0], [2, 1], [2, 2], [2, 3],
        [3, 0], [3, 1], [3, 2], [3, 3],
      ],
      forcedStart: [0, 0],
      walls: [
        wallKey(0, 0, 0, 1),
        wallKey(1, 1, 1, 2),
        wallKey(2, 1, 2, 2),
        wallKey(3, 1, 3, 2),
      ],
      checkpoints: {},
      solution: null,
    },
    // Level 6: Introduction aux étapes numérotées (1 → 2 → 3)
    {
      id: 6,
      title: 'Dans l’ordre',
      subtitle: 'Passe par 1, 2 puis 3 dans l’ordre',
      rows: 4,
      cols: 5,
      cells: [
        [0, 0], [0, 1], [0, 2], [0, 3], [0, 4],
        [1, 0], [1, 1], [1, 2], [1, 3], [1, 4],
        [2, 0], [2, 1], [2, 2], [2, 3], [2, 4],
        [3, 0], [3, 1], [3, 2], [3, 3],
      ],
      forcedStart: [0, 0],
      walls: [wallKey(1, 1, 1, 2)],
      checkpoints: {
        '0,0': 1,
        '2,2': 2,
        '0,4': 3,
      },
      solution: null, // auto-filled on init
    },
  ];

  // Auto-verify and fill exact solutions for all curated levels
  for (const lvl of CURATED_LEVELS) {
    // Check if existing solution is strictly valid
    const valid = lvl.solution && solveFromPath(lvl, lvl.solution, 100);
    if (!valid) {
      const solved = solveFromPath(lvl, [], 20000);
      if (!solved) {
        throw new Error(`Curated level ${lvl.id} is unsolvable!`);
      }
      lvl.solution = solved;
    }
  }

  /**
   * Generate a winding self-avoiding path of length `targetLen` inside `rows x cols`
   * using randomized backtracking with preference for turns & compact filling.
   */
  function generateWindingPath(rows, cols, targetLen, rng) {
    const totalBox = rows * cols;
    const len = Math.min(targetLen, totalBox);

    for (let attempt = 0; attempt < 40; attempt++) {
      const startR = Math.floor(rng() * rows);
      const startC = Math.floor(rng() * cols);
      const visited = new Set([cellKey(startR, startC)]);
      const path = [[startR, startC]];
      let steps = 0;

      function walk(r, c, lastDr, lastDc) {
        if (path.length === len) return true;
        if (++steps > 600) return false;

        // Score neighbors: slight preference for turning + staying compact + avoiding boxing self in
        const cands = [];
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const nk = cellKey(nr, nc);
          if (visited.has(nk)) continue;

          // Count free onward neighbors
          let freeDeg = 0;
          for (const [dr2, dc2] of DIRS) {
            const rr = nr + dr2;
            const cc = nc + dc2;
            if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && !visited.has(cellKey(rr, cc))) {
              freeDeg++;
            }
          }
          // Prefer turning rather than long straight corridors, plus gentle randomness
          const turned = (dr !== lastDr || dc !== lastDc) ? 1 : 0;
          // Prefer cells closer to existing visited cells to keep grid compact
          const score = (freeDeg === 0 && path.length + 1 < len ? -100 : 0)
            + turned * 0.55
            + (4 - freeDeg) * 0.35
            + rng() * 1.1;
          cands.push({ nr, nc, dr, dc, nk, score });
        }

        cands.sort((a, b) => b.score - a.score);

        for (const cand of cands) {
          visited.add(cand.nk);
          path.push([cand.nr, cand.nc]);
          if (walk(cand.nr, cand.nc, cand.dr, cand.dc)) return true;
          path.pop();
          visited.delete(cand.nk);
          if (steps > 600) return false;
        }
        return false;
      }

      if (walk(startR, startC, 0, 0)) {
        // Normalize bounding box to start at (0,0)
        let minR = rows, maxR = -1, minC = cols, maxC = -1;
        for (const [r, c] of path) {
          if (r < minR) minR = r;
          if (r > maxR) maxR = r;
          if (c < minC) minC = c;
          if (c > maxC) maxC = c;
        }
        const normR = maxR - minR + 1;
        const normC = maxC - minC + 1;
        // Require the shape to fill the target dimensions properly
        if (normR === rows && normC === cols) {
          return path.map(([r, c]) => [r - minR, c - minC]);
        }
      }
    }
    return null;
  }

  /**
   * Procedurally generate a guaranteed-solvable, fun level for any level number or seed!
   */
  function generateProceduralLevel(levelNum, customSeed = null, options = {}) {
    const seed = customSeed !== null ? customSeed : hashString(`braintest-v1-level-${levelNum}`);
    const rng = createRNG(seed);

    // Difficulty curve
    let rows, cols, holes, useForcedStart, wallCount, checkpointCount, difficultyLabel;

    if (options.daily) {
      // Daily challenge: meaty, super satisfying 5x6 or 6x6 puzzle!
      const isBig = rng() > 0.45;
      rows = isBig ? 6 : 5;
      cols = 5 + (isBig ? 0 : 1);
      if (isBig && rng() > 0.5) cols = 6;
      holes = Math.floor(rng() * 4) + 2;
      useForcedStart = true;
      wallCount = Math.floor(rng() * 3) + 2;
      checkpointCount = rng() > 0.35 ? 3 : 2;
      difficultyLabel = 'Défi du jour';
    } else if (levelNum <= 10) {
      rows = 5;
      cols = 5;
      holes = 3 + (levelNum % 3); // 3 to 5 holes => 20 to 22 circles
      useForcedStart = levelNum % 2 === 1;
      wallCount = levelNum >= 8 ? 2 : 0;
      checkpointCount = 0;
      difficultyLabel = 'Facile';
    } else if (levelNum <= 20) {
      rows = 5;
      cols = levelNum % 2 === 0 ? 5 : 6;
      holes = 2 + (levelNum % 4);
      useForcedStart = true;
      wallCount = 2 + (levelNum % 3);
      checkpointCount = levelNum >= 14 ? 3 : 0;
      difficultyLabel = 'Moyen';
    } else if (levelNum <= 35) {
      rows = 6;
      cols = 5;
      if (levelNum % 3 === 0) cols = 6;
      holes = 3 + (levelNum % 5);
      useForcedStart = true;
      wallCount = 3 + (levelNum % 3);
      checkpointCount = levelNum % 2 === 0 ? 3 : 4;
      difficultyLabel = 'Difficile';
    } else {
      rows = 6;
      cols = 6;
      holes = 3 + (levelNum % 5);
      useForcedStart = true;
      wallCount = 4 + (levelNum % 4);
      checkpointCount = 3 + (levelNum % 2);
      difficultyLabel = 'Expert';
    }

    const targetLen = rows * cols - holes;

    // Generate several candidates and pick the trickiest/most interesting one!
    let bestLevel = null;
    let bestScore = -Infinity;

    for (let tryIdx = 0; tryIdx < 8; tryIdx++) {
      const path = generateWindingPath(rows, cols, targetLen, rng);
      if (!path) continue;

      const cells = path.slice();
      const cellSet = new Set(cells.map(([r, c]) => cellKey(r, c)));

      // Edges actually used in our guaranteed solution
      const usedEdges = new Set();
      for (let i = 0; i < path.length - 1; i++) {
        usedEdges.add(wallKey(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]));
      }

      // Collect non-solution adjacent edges (candidate walls)
      const nonSolutionEdges = [];
      const seenEdges = new Set();
      for (const [r, c] of cells) {
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!cellSet.has(cellKey(nr, nc))) continue;
          const wk = wallKey(r, c, nr, nc);
          if (!usedEdges.has(wk) && !seenEdges.has(wk)) {
            seenEdges.add(wk);
            nonSolutionEdges.push(wk);
          }
        }
      }

      const walls = shuffle(nonSolutionEdges, rng).slice(0, Math.min(wallCount, nonSolutionEdges.length));

      // Place checkpoints along the guaranteed solution path
      const checkpoints = {};
      let forcedStart = useForcedStart ? path[0] : null;
      if (checkpointCount >= 2) {
        forcedStart = path[0];
        checkpoints[cellKey(path[0][0], path[0][1])] = 1;
        for (let cp = 2; cp <= checkpointCount; cp++) {
          const frac = cp === checkpointCount
            ? 0.65 + rng() * 0.25
            : (cp - 1) / checkpointCount + (rng() - 0.5) * 0.1;
          const idx = Math.max(2, Math.min(path.length - 2, Math.round(frac * (path.length - 1))));
          const ck = cellKey(path[idx][0], path[idx][1]);
          if (checkpoints[ck] === undefined) {
            checkpoints[ck] = cp;
          }
        }
        // Renumber sequentially in path order just in case
        let seq = 1;
        const cleanCp = {};
        for (const [r, c] of path) {
          const ck = cellKey(r, c);
          if (checkpoints[ck] !== undefined) {
            cleanCp[ck] = seq++;
          }
        }
        Object.keys(checkpoints).forEach((k) => delete checkpoints[k]);
        Object.assign(checkpoints, cleanCp);
      }

      // Measure path turns (more turns = less trivial zigzag!)
      let turns = 0;
      for (let i = 1; i < path.length - 1; i++) {
        const dr1 = path[i][0] - path[i - 1][0];
        const dc1 = path[i][1] - path[i - 1][1];
        const dr2 = path[i + 1][0] - path[i][0];
        const dc2 = path[i + 1][1] - path[i][1];
        if (dr1 !== dr2 || dc1 !== dc2) turns++;
      }

      const candidate = {
        id: levelNum,
        title: options.daily ? 'Défi du jour' : `Niveau ${levelNum}`,
        subtitle: buildSubtitle(forcedStart, walls, checkpoints),
        difficulty: difficultyLabel,
        rows,
        cols,
        cells,
        forcedStart,
        walls,
        checkpoints,
        solution: path,
      };

      // Score candidate: fewer alternative solutions + more turns = better puzzle!
      const solCount = countSolutions(candidate, 12, 3500);
      // Sweet spot: 1..5 solutions is super tight & rewarding
      const tightness = solCount <= 1 ? 14 : solCount <= 3 ? 12 : solCount <= 6 ? 8 : Math.max(0, 12 - solCount);
      const score = tightness + turns * 0.7;

      if (score > bestScore) {
        bestScore = score;
        bestLevel = candidate;
      }
    }

    // Fallback guarantee (should virtually never trigger)
    if (!bestLevel) {
      return CURATED_LEVELS[3];
    }
    return bestLevel;
  }

  function buildSubtitle(forcedStart, walls, checkpoints) {
    const parts = [];
    if (Object.keys(checkpoints || {}).length > 0) {
      parts.push('Suis les numéros');
    } else if (forcedStart) {
      parts.push('Pars de l’étoile');
    } else {
      parts.push('Départ libre');
    }
    if ((walls || []).length > 0) {
      parts.push('évite les barrières');
    }
    return parts.join(' • ');
  }

  function getLevel(levelNum) {
    if (levelNum >= 1 && levelNum <= CURATED_LEVELS.length) {
      const base = CURATED_LEVELS[levelNum - 1];
      return {
        ...base,
        difficulty: levelNum <= 2 ? 'Tutoriel' : levelNum <= 4 ? 'Classique' : 'Nouvelle règle',
      };
    }
    return generateProceduralLevel(levelNum);
  }

  function getDailyDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getDailyLevel(dateKey = getDailyDateKey()) {
    const seed = hashString(`braintest-daily-v1-${dateKey}`);
    const lvl = generateProceduralLevel(0, seed, { daily: true });
    lvl.dateKey = dateKey;
    lvl.title = `Défi du ${dateKey.split('-').reverse().join('/')}`;
    return lvl;
  }

  /**
   * Smart Hint Engine:
   * 1. If the player's current partial path can still be completed, return a valid completion from here!
   * 2. Otherwise, report `deadEnd: true` and return the longest solvable prefix + full reference solution.
   */
  function getSmartHint(level, currentPath) {
    if (currentPath.length === 0) {
      return {
        deadEnd: false,
        completion: level.solution,
        nextSteps: level.solution.slice(0, Math.min(3, level.solution.length)),
      };
    }

    const completion = solveFromPath(level, currentPath, 12000);
    if (completion) {
      return {
        deadEnd: false,
        completion,
        nextSteps: completion.slice(currentPath.length, Math.min(currentPath.length + 2, completion.length)),
      };
    }

    // Current path is in a dead end! Find longest still-solvable prefix
    let goodPrefixLen = 0;
    let recovered = level.solution;
    for (let len = currentPath.length - 1; len >= 1; len--) {
      const prefix = currentPath.slice(0, len);
      const sol = solveFromPath(level, prefix, 6000);
      if (sol) {
        goodPrefixLen = len;
        recovered = sol;
        break;
      }
    }

    return {
      deadEnd: true,
      goodPrefixLen,
      completion: recovered,
      nextSteps: recovered.slice(goodPrefixLen, Math.min(goodPrefixLen + 2, recovered.length)),
    };
  }

  const Engine = {
    cellKey,
    wallKey,
    buildGraph,
    solveFromPath,
    countSolutions,
    getLevel,
    getDailyLevel,
    getDailyDateKey,
    getSmartHint,
    CURATED_COUNT: CURATED_LEVELS.length,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Engine;
  } else {
    global.BrainTestEngine = Engine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
