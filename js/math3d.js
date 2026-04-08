(function () {
  const Math3D = {
    directions8: [
      { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
      { dx: 1, dy: 1 }, { dx: 1, dy: -1 }, { dx: -1, dy: 1 }, { dx: -1, dy: -1 }
    ],
    bresenhamLine(x0, y0, x1, y1) {
      const points = [];
      let x = Math.round(x0);
      let y = Math.round(y0);
      const tx = Math.round(x1);
      const ty = Math.round(y1);
      const dx = Math.abs(tx - x);
      const sx = x < tx ? 1 : -1;
      const dy = -Math.abs(ty - y);
      const sy = y < ty ? 1 : -1;
      let err = dx + dy;
      while (true) {
        points.push({ x, y });
        if (x === tx && y === ty) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x += sx; }
        if (e2 <= dx) { err += dx; y += sy; }
      }
      return points;
    },
    distance(a, b, metric = 'chebyshev') {
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      if (metric === 'manhattan') return dx + dy;
      if (metric === 'euclidean') return Math.hypot(dx, dy);
      return Math.max(dx, dy);
    },
    directionFromDelta(dx, dy, fallback = 'south') {
      if (!dx && !dy) return fallback;
      const angle = Math.atan2(dy, dx);
      const octant = Math.round((8 * angle) / (2 * Math.PI) + 8) % 8;
      return ['east', 'southEast', 'south', 'southWest', 'west', 'northWest', 'north', 'northEast'][octant];
    },
    lineOfSight(origin, target, blockingFn) {
      const line = Math3D.bresenhamLine(origin.x, origin.y, target.x, target.y);
      for (let i = 1; i < line.length - 1; i += 1) {
        const point = line[i];
        if (blockingFn(point.x, point.y)) return false;
      }
      return true;
    },
    aStar(start, goal, options = {}) {
      const cols = options.cols ?? state.data.grid.cols;
      const rows = options.rows ?? state.data.grid.rows;
      const allowDiagonal = options.allowDiagonal !== false;
      const movementCost = options.movementCost || ((x, y) => {
        const terrainId = state.data.grid.terrain.get(Utils.cellKey(x, y)) || 'normal';
        const terrain = CONFIG.getTerrains()[terrainId] || CONFIG.getTerrains().normal;
        return terrain.movementCost || 1;
      });
      const isBlocked = options.isBlocked || ((x, y) => state.isCellBlockedForMovement(x, y, options.ignoreEntityIds || []));
      const neighborDirs = allowDiagonal ? Math3D.directions8 : Math3D.directions8.slice(0, 4);
      const open = new Map();
      const closed = new Set();
      open.set(Utils.cellKey(start.x, start.y), { x: start.x, y: start.y, g: 0, f: 0, parent: null });
      while (open.size) {
        let current = null;
        open.forEach((node) => { if (!current || node.f < current.f) current = node; });
        if (!current) break;
        open.delete(Utils.cellKey(current.x, current.y));
        if (current.x === goal.x && current.y === goal.y) {
          const path = [];
          let node = current;
          while (node) { path.push({ x: node.x, y: node.y }); node = node.parent; }
          return path.reverse();
        }
        closed.add(Utils.cellKey(current.x, current.y));
        for (const dir of neighborDirs) {
          const nx = current.x + dir.dx;
          const ny = current.y + dir.dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const key = Utils.cellKey(nx, ny);
          if (closed.has(key)) continue;
          if (!(nx === goal.x && ny === goal.y) && isBlocked(nx, ny)) continue;
          const diagonal = dir.dx !== 0 && dir.dy !== 0;
          const cost = movementCost(nx, ny) * (diagonal ? 1.414 : 1);
          const g = current.g + cost;
          const h = Math3D.distance({ x: nx, y: ny }, goal, 'chebyshev');
          const f = g + h;
          const existing = open.get(key);
          if (!existing || g < existing.g) open.set(key, { x: nx, y: ny, g, f, parent: current });
        }
      }
      return [];
    }
  };
  window.Math3D = Math3D;
})();
