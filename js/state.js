(function () {
  // Variável de controle fora do objeto state para proteger contra reentradas (loops)
  let isProcessing = false;

  function baseState() {
    return {
      grid: { 
        cols: CONFIG.DEFAULT_COLS, 
        rows: CONFIG.DEFAULT_ROWS, 
        cellSize: CONFIG.DEFAULT_CELL_SIZE, 
        terrain: new Map(), 
        props: new Map(), 
        fog: new Map(),
        occupancy: new Map() // NOVO: O nosso Mapa de Colisão de altíssima velocidade (Spatial Hash)
      },
      entities: new Map(),
      selection: { entityIds: [], cell: null },
      view: { panX: 120, panY: 120, zoom: 1 },
      tool: 'select',
      layers: Utils.deepClone(CONFIG.LAYER_DEFAULTS),
      tactical: { enabled: false, originMode: 'selected', origin: null, target: null, shape: 'circle', customShapeId: '', range: 6, size: 2, color: '#f59e0b', presetId: 'fireball', cells: [], arrow: null },
      ruler: { active: false, start: null, end: null, metric: 'chebyshev' },
      settings: { autoRevealLOS: false, sightRange: 8, showGridCoords: false },
      network: { sessionId: 'default', isConnected: false, mode: 'broadcast', clientId: Utils.generateId('client') },
      libraries: { textures: {}, terrains: {}, props: {}, factions: {}, attributes: {}, conditions: {}, shapes: {}, spells: {} },
      previewPath: [],
      ui: { libraryType: 'terrains', sidebarCollapsed: false },
      history: { undo: [], redo: [] }
    };
  }

  const state = {
    data: baseState(),
    listeners: new Set(),
    subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); },
    emit(event, payload) { this.listeners.forEach((listener) => listener(event, payload)); },
    
    toSnapshot() {
      return {
        grid: { cols: this.data.grid.cols, rows: this.data.grid.rows, cellSize: this.data.grid.cellSize, terrain: Array.from(this.data.grid.terrain.entries()), props: Array.from(this.data.grid.props.entries()), fog: Array.from(this.data.grid.fog.entries()) },
        entities: Array.from(this.data.entities.entries()),
        selection: Utils.deepClone(this.data.selection),
        view: Utils.deepClone(this.data.view),
        tool: this.data.tool,
        layers: Utils.deepClone(this.data.layers),
        tactical: Utils.deepClone(this.data.tactical),
        ruler: Utils.deepClone(this.data.ruler),
        settings: Utils.deepClone(this.data.settings),
        network: { ...this.data.network, isConnected: false },
        libraries: Utils.deepClone(this.data.libraries),
        previewPath: Utils.deepClone(this.data.previewPath),
        ui: Utils.deepClone(this.data.ui)
      };
    },
    
    restoreSnapshot(snapshot, emit = true) {
      const next = baseState();
      next.grid.cols = snapshot.grid?.cols ?? next.grid.cols;
      next.grid.rows = snapshot.grid?.rows ?? next.grid.rows;
      next.grid.cellSize = snapshot.grid?.cellSize ?? next.grid.cellSize;
      next.grid.terrain = new Map(snapshot.grid?.terrain || []);
      next.grid.props = new Map(snapshot.grid?.props || []);
      next.grid.fog = new Map(snapshot.grid?.fog || []);
      next.entities = new Map(snapshot.entities || []);
      next.selection = Utils.deepClone(snapshot.selection || next.selection);
      next.view = Utils.deepClone(snapshot.view || next.view);
      next.tool = snapshot.tool || next.tool;
      next.layers = Utils.deepClone(snapshot.layers || next.layers);
      next.tactical = Utils.deepClone(snapshot.tactical || next.tactical);
      next.ruler = Utils.deepClone(snapshot.ruler || next.ruler);
      next.settings = Utils.deepClone(snapshot.settings || next.settings);
      next.network = { ...next.network, ...(snapshot.network || {}), isConnected: this.data.network.isConnected, clientId: this.data.network.clientId };
      next.libraries = Utils.deepClone(snapshot.libraries || next.libraries);
      next.previewPath = Utils.deepClone(snapshot.previewPath || []);
      next.ui = Utils.deepClone(snapshot.ui || next.ui);
      
      next.history = this.data.history;
      this.data = next;
      
      this.rebuildOccupancy(); // Reconstrói o mapa de colisões
      
      if (emit) this.emit('snapshot:restored', {});
    },

    pushUndo(entry) {
      this.data.history.undo.push(entry);
      if (this.data.history.undo.length > CONFIG.HISTORY_LIMIT) this.data.history.undo.shift();
      this.data.history.redo = [];
    },

    undo() {
      const entry = this.data.history.undo.pop();
      if (!entry) return;
      
      if (entry.isSnapshot) {
        this.data.history.redo.push({ isSnapshot: true, data: this.toSnapshot() });
        this.restoreSnapshot(entry.data);
      } else if (entry.isDelta) {
        const redoOps = [];
        for (const invOp of entry.ops) {
            const rev = this.generateInverseOps(invOp);
            if (rev) redoOps.unshift(...rev); 
        }
        this.data.history.redo.push({ isDelta: true, ops: redoOps });
        
        for (const invOp of entry.ops) {
            this.applyOperation(invOp, { recordHistory: false, broadcast: true, source: 'local' });
        }
      }
      Utils.showToast('Desfazer (Undo).', 'info');
    },

    redo() {
      const entry = this.data.history.redo.pop();
      if (!entry) return;
      
      if (entry.isSnapshot) {
        this.data.history.undo.push({ isSnapshot: true, data: this.toSnapshot() });
        this.restoreSnapshot(entry.data);
      } else if (entry.isDelta) {
        const undoOps = [];
        for (const redoOp of entry.ops) {
            const rev = this.generateInverseOps(redoOp);
            if (rev) undoOps.unshift(...rev);
        }
        this.data.history.undo.push({ isDelta: true, ops: undoOps });
        
        for (const redoOp of entry.ops) {
            this.applyOperation(redoOp, { recordHistory: false, broadcast: true, source: 'local' });
        }
      }
      Utils.showToast('Refazer (Redo).', 'info');
    },

    generateInverseOps(op) {
      const inverses = [];
      switch (op.type) {
        case 'terrain/paint': {
          const key = Utils.cellKey(op.x, op.y);
          const oldId = this.data.grid.terrain.get(key) || 'normal';
          inverses.push({ type: 'terrain/paint', x: op.x, y: op.y, terrainId: oldId });
          break;
        }
        case 'prop/place': {
          if (!op.prop.id) op.prop.id = Utils.generateId('prop');
          inverses.push({ type: 'prop/remove', x: op.x, y: op.y, propId: op.prop.id });
          break;
        }
        case 'prop/remove': {
          const props = this.getCellProps(op.x, op.y);
          if (props.length) {
            if (op.propId) {
              const p = props.find(p => p.id === op.propId);
              if (p) inverses.push({ type: 'prop/place', x: op.x, y: op.y, prop: Utils.deepClone(p) });
            } else {
              const p = props[props.length - 1];
              inverses.push({ type: 'prop/place', x: op.x, y: op.y, prop: Utils.deepClone(p) });
            }
          }
          break;
        }
        case 'entity/create': {
          inverses.push({ type: 'entity/remove', ids: [op.entity.id] });
          break;
        }
        case 'entity/remove': {
          (op.ids || []).forEach(id => {
            const ent = this.data.entities.get(id);
            if (ent) inverses.push({ type: 'entity/create', entity: Utils.deepClone(ent) });
          });
          break;
        }
        case 'entity/update': {
          const ent = this.data.entities.get(op.id);
          if (ent) {
            const oldChanges = {};
            for (const k in op.changes) oldChanges[k] = ent[k];
            inverses.push({ type: 'entity/update', id: op.id, changes: Utils.deepClone(oldChanges) });
          }
          break;
        }
        case 'entity/move': {
          const oldMoves = [];
          (op.moves || []).forEach(m => {
            const ent = this.data.entities.get(m.id);
            if (ent) oldMoves.push({ id: ent.id, x: ent.x, y: ent.y, direction: ent.direction });
          });
          inverses.push({ type: 'entity/move', moves: oldMoves });
          break;
        }
        case 'fog/set': 
        case 'fog/restore': {
          const oldFogs = (op.cells || []).map(c => ({
            x: c.x, y: c.y, mode: this.data.grid.fog.get(Utils.cellKey(c.x, c.y)) || 'clear'
          }));
          inverses.push({ type: 'fog/restore', cells: oldFogs });
          break;
        }
        case 'grid/resize':
        case 'grid/clear':
        case 'library/upsert':
        case 'library/remove':
          return null; 
        default:
          return null; 
      }
      return inverses;
    },

    // --- NOVO: Reconstrução do Mapa de Colisão ---
    rebuildOccupancy() {
      this.data.grid.occupancy.clear();
      for (const entity of this.data.entities.values()) {
        const sizeDef = CONFIG.ENTITY_SIZES[entity.size] || CONFIG.ENTITY_SIZES.medium;
        // Preenche o cache com as células ocupadas pelo tamanho real da entidade
        for (let ox = 0; ox < sizeDef.cells; ox += 1) {
          for (let oy = 0; oy < sizeDef.cells; oy += 1) {
            const key = Utils.cellKey(entity.x + ox, entity.y + oy);
            if (!this.data.grid.occupancy.has(key)) {
              this.data.grid.occupancy.set(key, new Set());
            }
            this.data.grid.occupancy.get(key).add(entity.id);
          }
        }
      }
    },

    getSelectedEntities() { return this.data.selection.entityIds.map((id) => this.data.entities.get(id)).filter(Boolean); },
    getPrimarySelectedEntity() { return this.getSelectedEntities()[0] || null; },
    getCellProps(x, y) { return this.data.grid.props.get(Utils.cellKey(x, y)) || []; },
    
    // --- ATUALIZADO: Verificação de Movimento Instantânea O(1) ---
    isCellBlockedForMovement(x, y, ignoreEntityIds = []) {
      if (x < 0 || y < 0 || x >= this.data.grid.cols || y >= this.data.grid.rows) return true;
      if (this.getCellProps(x, y).some((item) => item.blocksMovement)) return true;
      
      // Procura imediata no nosso cache! Chega de loops lentos!
      const occupants = this.data.grid.occupancy.get(Utils.cellKey(x, y));
      if (occupants) {
        for (const id of occupants) {
          if (!ignoreEntityIds.includes(id)) return true;
        }
      }
      return false;
    },

    applyOperation(op, options = {}) {
      if (isProcessing) {
        console.warn('Operação ignorada para evitar loop:', op.type);
        return;
      }
      isProcessing = true;

      try {
        const { recordHistory = true, broadcast = true, source = 'local' } = options;
        const nonHistorical = ['ui/tool', 'ui/view', 'ui/tactical', 'ui/ruler', 'ui/layer', 'ui/sidebar', 'selection/set', 'preview/path', 'settings/update'];
        const shouldRecord = recordHistory && !nonHistorical.includes(op.type);
        
        let historyEntry = null;
        
        if (shouldRecord) {
          const inverses = this.generateInverseOps(op);
          if (inverses) {
              historyEntry = { isDelta: true, ops: inverses };
          } else {
              historyEntry = { isSnapshot: true, data: this.toSnapshot() };
          }
        }
        
        switch (op.type) {
          case 'grid/resize':
            this.data.grid.cols = Utils.clamp(op.cols, 5, CONFIG.MAX_GRID_SIZE);
            this.data.grid.rows = Utils.clamp(op.rows, 5, CONFIG.MAX_GRID_SIZE);
            this.data.grid.cellSize = Utils.clamp(op.cellSize, CONFIG.MIN_CELL_SIZE, CONFIG.MAX_CELL_SIZE);
            break;
          case 'grid/clear':
            this.data.grid.terrain.clear(); this.data.grid.props.clear(); this.data.grid.fog.clear(); this.data.entities.clear(); this.data.selection = { entityIds: [], cell: null }; this.data.previewPath = []; this.data.tactical.cells = []; this.data.tactical.arrow = null; break;
          case 'terrain/paint':
            if (op.terrainId && op.terrainId !== 'normal') this.data.grid.terrain.set(Utils.cellKey(op.x, op.y), op.terrainId); else this.data.grid.terrain.delete(Utils.cellKey(op.x, op.y));
            break;
          case 'prop/place': {
            const key = Utils.cellKey(op.x, op.y); const items = this.getCellProps(op.x, op.y).slice(); items.push({ id: op.prop.id, ...Utils.deepClone(op.prop) }); this.data.grid.props.set(key, items); break; }
          case 'prop/remove': {
            const key = Utils.cellKey(op.x, op.y); const items = this.getCellProps(op.x, op.y).slice(); if (!items.length) break; if (op.propId) { const next = items.filter((item) => item.id !== op.propId); if (next.length) this.data.grid.props.set(key, next); else this.data.grid.props.delete(key); } else { items.pop(); if (items.length) this.data.grid.props.set(key, items); else this.data.grid.props.delete(key); } break; }
          case 'entity/create':
            this.data.entities.set(op.entity.id, Utils.deepClone(op.entity));
            break;
          case 'entity/update': {
            const entity = this.data.entities.get(op.id); if (entity) Object.assign(entity, Utils.deepClone(op.changes || {})); break; }
          case 'entity/move':
            (op.moves || []).forEach((move) => { const entity = this.data.entities.get(move.id); if (entity) { entity.x = move.x; entity.y = move.y; if (move.direction) entity.direction = move.direction; } });
            break;
          case 'entity/remove':
            (op.ids || []).forEach((id) => this.data.entities.delete(id)); this.data.selection.entityIds = this.data.selection.entityIds.filter((id) => !(op.ids || []).includes(id));
            break;
          case 'fog/set':
            (op.cells || []).forEach((cell) => { const key = Utils.cellKey(cell.x, cell.y); if (!op.mode || op.mode === 'clear') this.data.grid.fog.delete(key); else this.data.grid.fog.set(key, op.mode); });
            break;
          case 'fog/restore':
            (op.cells || []).forEach((c) => { 
                const key = Utils.cellKey(c.x, c.y); 
                if (c.mode === 'clear') this.data.grid.fog.delete(key); 
                else this.data.grid.fog.set(key, c.mode); 
            });
            break;
          case 'ui/tool': this.data.tool = op.tool; break;
          case 'ui/view': Object.assign(this.data.view, op.view || {}); break;
          case 'ui/tactical': Object.assign(this.data.tactical, Utils.deepClone(op.tactical || {})); break;
          case 'ui/ruler': Object.assign(this.data.ruler, Utils.deepClone(op.ruler || {})); break;
          case 'ui/layer': if (this.data.layers[op.layer]) Object.assign(this.data.layers[op.layer], op.changes || {}); break;
          case 'ui/sidebar': this.data.ui.sidebarCollapsed = Boolean(op.collapsed); break;
          case 'selection/set': this.data.selection.entityIds = Utils.uniqueArray(op.entityIds || []); this.data.selection.cell = op.cell || null; break;
          case 'preview/path': this.data.previewPath = Utils.deepClone(op.path || []); break;
          case 'settings/update': Object.assign(this.data.settings, Utils.deepClone(op.settings || {})); break;
          case 'library/upsert': this.data.libraries[op.libraryType][op.id] = Utils.deepClone(op.item); break;
          case 'library/remove': delete this.data.libraries[op.libraryType][op.id]; break;
          case 'snapshot/load': this.restoreSnapshot(op.snapshot, false); break;
          default: break;
        }

        // Mantém o mapa de colisões permanentemente atualizado!
        if (op.type.startsWith('entity/') || op.type === 'grid/clear') {
          this.rebuildOccupancy();
        }

        if (shouldRecord && historyEntry) this.pushUndo(historyEntry);
        
        this.emit('state:changed', { op, source });
        if (broadcast && source === 'local' && window.Network?.sendOperation) window.Network.sendOperation(op);

      } finally {
        isProcessing = false;
      }
    }
  };
  window.state = state;
})();