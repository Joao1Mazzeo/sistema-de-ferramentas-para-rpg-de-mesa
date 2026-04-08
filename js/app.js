(function () {
  const SAFETY_LIMITS = {
    maxStackDepth: 100,
    maxOperationsPerFrame: 50
  };

  let operationCount = 0;
  let lastResetTime = Date.now();

  function checkOperationSafety() {
    const now = Date.now();
    if (now - lastResetTime > 16) {
      operationCount = 0;
      lastResetTime = now;
    }
    operationCount++;
    if (operationCount > SAFETY_LIMITS.maxOperationsPerFrame) {
      console.warn('Limite de operações por frame excedido - possível loop detectado');
      return false;
    }
    return true;
  }

  const directionTargets = {
    north: { x2: 50, y2: 6, ax: 50, ay: 0, bx: 44, by: 14, cx: 56, cy: 14 },
    northEast: { x2: 93, y2: 7, ax: 100, ay: 0, bx: 82, by: 6, cx: 94, cy: 18 },
    east: { x2: 94, y2: 50, ax: 100, ay: 50, bx: 86, by: 44, cx: 86, cy: 56 },
    southEast: { x2: 93, y2: 93, ax: 100, ay: 100, bx: 94, by: 82, cx: 82, cy: 94 },
    south: { x2: 50, y2: 94, ax: 50, ay: 100, bx: 44, by: 86, cx: 56, cy: 86 },
    southWest: { x2: 7, y2: 93, ax: 0, ay: 100, bx: 18, by: 94, cx: 6, cy: 82 },
    west: { x2: 6, y2: 50, ax: 0, ay: 50, bx: 14, by: 44, cx: 14, cy: 56 },
    northWest: { x2: 7, y2: 7, ax: 0, ay: 0, bx: 6, by: 18, cx: 18, cy: 6 }
  };

  window.GridManager = {
    refs: {},
    terrainPool: [],
    propPool: [],
    fogPool: [],
    
    init() {
      this.refs.viewport = document.getElementById('viewport');
      this.refs.world = document.getElementById('world');
      this.refs.terrainLayer = document.getElementById('terrainLayer');
      this.refs.propLayer = document.getElementById('propLayer');
      this.refs.fogLayer = document.getElementById('fogLayer');
      this.refs.overlayLayer = document.getElementById('overlayLayer');
      window.addEventListener('resize', Utils.debounce(() => this.render(), 30));
      state.subscribe((event) => {
        if (['state:changed', 'snapshot:restored', 'ui:update', 'selection:changed'].includes(event)) this.render();
      });
      this.render();
    },
    updateWorldMetrics() {
      const width = state.data.grid.cols * state.data.grid.cellSize;
      const height = state.data.grid.rows * state.data.grid.cellSize;
      this.refs.world.style.width = `${width}px`;
      this.refs.world.style.height = `${height}px`;
      this.refs.overlayLayer.setAttribute('viewBox', `0 0 ${width} ${height}`);
      this.refs.overlayLayer.setAttribute('width', width);
      this.refs.overlayLayer.setAttribute('height', height);
    },
    setTransform() {
      const { panX, panY, zoom } = state.data.view;
      this.refs.world.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    },
    getVisibleBounds() {
      const { panX, panY, zoom } = state.data.view;
      const { cellSize, cols, rows } = state.data.grid;
      const overscan = CONFIG.VIRTUAL_OVERSCAN_CELLS * cellSize;
      const vw = this.refs.viewport.clientWidth;
      const vh = this.refs.viewport.clientHeight;
      const left = (-panX / zoom) - overscan;
      const top = (-panY / zoom) - overscan;
      const right = ((vw - panX) / zoom) + overscan;
      const bottom = ((vh - panY) / zoom) + overscan;
      return {
        startCol: Utils.clamp(Math.floor(left / cellSize), 0, cols - 1),
        endCol: Utils.clamp(Math.ceil(right / cellSize), 0, cols - 1),
        startRow: Utils.clamp(Math.floor(top / cellSize), 0, rows - 1),
        endRow: Utils.clamp(Math.ceil(bottom / cellSize), 0, rows - 1)
      };
    },
    render() {
      if (!this.refs.viewport) return;
      this.updateWorldMetrics();
      this.setTransform();
      this.renderTerrainAndProps();
      this.renderFog();
      this.renderOverlay();
    },
    renderTerrainAndProps() {
      const bounds = this.getVisibleBounds();
      const { cellSize } = state.data.grid;
      const terrains = CONFIG.getTerrains();
      const layers = state.data.layers;
      
      this.refs.terrainLayer.style.opacity = layers.terrain.opacity;
      this.refs.terrainLayer.style.display = layers.terrain.visible ? 'block' : 'none';
      this.refs.propLayer.style.display = (layers.ground.visible || layers.objects.visible || layers.overhead.visible) ? 'block' : 'none';
      
      let tIndex = 0; 
      let pIndex = 0; 

      for (let y = bounds.startRow; y <= bounds.endRow; y += 1) {
        for (let x = bounds.startCol; x <= bounds.endCol; x += 1) {
          const key = Utils.cellKey(x, y);
          
          const terrainId = state.data.grid.terrain.get(key) || 'normal';
          const terrain = terrains[terrainId] || terrains.normal;
          
          let cell = this.terrainPool[tIndex];
          if (!cell) {
            cell = document.createElement('div');
            cell.className = 'cell';
            const terrainTile = document.createElement('div');
            terrainTile.className = 'terrain-tile';
            cell.appendChild(terrainTile);
            this.refs.terrainLayer.appendChild(cell);
            this.terrainPool.push(cell);
          }

          cell.style.display = 'flex';
          cell.dataset.x = x;
          cell.dataset.y = y;
          cell.dataset.label = Utils.coordToLabel(x, y);
          cell.style.left = `${x * cellSize}px`;
          cell.style.top = `${y * cellSize}px`;
          cell.style.width = `${cellSize}px`;
          cell.style.height = `${cellSize}px`;
          cell.style.setProperty('--show-coords', state.data.settings.showGridCoords ? 1 : 0);
          
          const terrainTile = cell.firstChild;
          terrainTile.style.backgroundColor = terrain.color || '#1e293b';
          Object.assign(terrainTile.style, TextureManager.getBackgroundStyle(terrain.textureId, terrain.color));
          
          tIndex++;

          const props = state.getCellProps(x, y);
          if (props.length) {
            let propCell = this.propPool[pIndex];
            if (!propCell) {
              propCell = document.createElement('div');
              propCell.className = 'cell';
              propCell.style.background = 'transparent';
              propCell.style.borderColor = 'transparent';
              this.refs.propLayer.appendChild(propCell);
              this.propPool.push(propCell);
            }
            
            propCell.style.display = 'block';
            propCell.style.left = `${x * cellSize}px`;
            propCell.style.top = `${y * cellSize}px`;
            propCell.style.width = `${cellSize}px`;
            propCell.style.height = `${cellSize}px`;
            propCell.innerHTML = ''; 

            props.forEach((prop) => {
              const visualLayer = prop.visualLayer || 'object';
              const layerConfig = visualLayer === 'ground' ? layers.ground : visualLayer === 'overhead' ? layers.overhead : layers.objects;
              if (!layerConfig.visible) return;
              
              const tile = document.createElement('div');
              tile.className = 'prop-tile';
              tile.style.opacity = layerConfig.opacity;
              tile.style.zIndex = visualLayer === 'ground' ? 1 : visualLayer === 'overhead' ? 3 : 2;
              
              const visual = document.createElement('div');
              visual.className = `prop-visual layer-${visualLayer}`;
              visual.title = `${prop.name || prop.type}${prop.blocksLOS ? ' • bloqueia visão' : ''}${prop.blocksMovement ? ' • bloqueia movimento' : ''}`;
              visual.style.color = '#fff';
              visual.style.backgroundColor = prop.color || '#64748b';
              Object.assign(visual.style, TextureManager.getBackgroundStyle(prop.textureId, prop.color || '#64748b'));
              visual.innerHTML = `<span>${prop.icon || '⬛'}</span>`;
              
              tile.appendChild(visual);
              propCell.appendChild(tile);
            });
            pIndex++;
          }
        }
      }

      for (let i = tIndex; i < this.terrainPool.length; i++) {
        this.terrainPool[i].style.display = 'none';
      }
      for (let i = pIndex; i < this.propPool.length; i++) {
        this.propPool[i].style.display = 'none';
      }
    },
    renderFog() {
      const bounds = this.getVisibleBounds();
      const { cellSize } = state.data.grid;
      const layer = state.data.layers.fog;
      
      this.refs.fogLayer.style.display = layer.visible ? 'block' : 'none';
      this.refs.fogLayer.style.opacity = layer.opacity;
      
      let fIndex = 0;

      for (let y = bounds.startRow; y <= bounds.endRow; y += 1) {
        for (let x = bounds.startCol; x <= bounds.endCol; x += 1) {
          const fogState = state.data.grid.fog.get(Utils.cellKey(x, y));
          if (!fogState) continue;
          
          let fCell = this.fogPool[fIndex];
          if (!fCell) {
            fCell = document.createElement('div');
            this.refs.fogLayer.appendChild(fCell);
            this.fogPool.push(fCell);
          }
          
          fCell.style.display = 'block';
          fCell.className = `fog-cell ${fogState}`;
          fCell.style.left = `${x * cellSize}px`;
          fCell.style.top = `${y * cellSize}px`;
          fCell.style.width = `${cellSize}px`;
          fCell.style.height = `${cellSize}px`;
          
          fIndex++;
        }
      }
      
      for (let i = fIndex; i < this.fogPool.length; i++) {
        this.fogPool[i].style.display = 'none';
      }
    },
    renderOverlay() {
      const svg = this.refs.overlayLayer;
      svg.innerHTML = '';
      const effectsLayer = state.data.layers.effects;
      svg.style.display = effectsLayer.visible ? 'block' : 'none';
      svg.style.opacity = effectsLayer.opacity;
      const { cellSize } = state.data.grid;
      const path = state.data.previewPath || [];
      path.forEach((cell) => {
        const rect = Utils.createSvgNode('rect', { x: cell.x * cellSize + 2, y: cell.y * cellSize + 2, width: cellSize - 4, height: cellSize - 4, rx: Math.max(4, cellSize * 0.14), fill: 'rgba(56,189,248,0.25)', stroke: 'rgba(125,211,252,0.8)', 'stroke-width': 2 });
        svg.appendChild(rect);
      });
      const tactical = state.data.tactical;
      (tactical.cells || []).forEach((cell) => {
        const rect = Utils.createSvgNode('rect', { x: cell.x * cellSize + 2, y: cell.y * cellSize + 2, width: cellSize - 4, height: cellSize - 4, rx: Math.max(4, cellSize * 0.14), fill: tactical.color ? `${tactical.color}44` : 'rgba(245,158,11,0.25)', stroke: tactical.color || '#f59e0b', 'stroke-width': 2 });
        svg.appendChild(rect);
      });
      if (tactical.arrow) svg.appendChild(Utils.createSvgNode('line', { x1: tactical.arrow.x1, y1: tactical.arrow.y1, x2: tactical.arrow.x2, y2: tactical.arrow.y2, stroke: tactical.color || '#f59e0b', 'stroke-width': 4, 'stroke-linecap': 'round' }));
      const ruler = state.data.ruler;
      if (ruler.active && ruler.start && ruler.end) {
        const x1 = (ruler.start.x + 0.5) * cellSize, y1 = (ruler.start.y + 0.5) * cellSize, x2 = (ruler.end.x + 0.5) * cellSize, y2 = (ruler.end.y + 0.5) * cellSize;
        svg.appendChild(Utils.createSvgNode('line', { x1, y1, x2, y2, stroke: '#f8fafc', 'stroke-width': 3, 'stroke-dasharray': '10 6' }));
        const dist = Math3D.distance(ruler.start, ruler.end, ruler.metric);
        const labelX = (x1 + x2) / 2, labelY = (y1 + y2) / 2 - 10;
        const rect = Utils.createSvgNode('rect', { x: labelX - 46, y: labelY - 18, width: 92, height: 28, rx: 10, fill: 'rgba(15,23,42,0.92)', stroke: 'rgba(255,255,255,0.15)' });
        const text = Utils.createSvgNode('text', { x: labelX, y: labelY, fill: '#f8fafc', 'font-size': 12, 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
        text.textContent = `${dist.toFixed(ruler.metric === 'euclidean' ? 1 : 0)} cél.`;
        svg.appendChild(rect); svg.appendChild(text);
      }
    },
    cellFromClient(clientX, clientY) {
      const rect = this.refs.viewport.getBoundingClientRect();
      const { panX, panY, zoom } = state.data.view;
      const { cellSize, cols, rows } = state.data.grid;
      const worldX = (clientX - rect.left - panX) / zoom;
      const worldY = (clientY - rect.top - panY) / zoom;
      const x = Math.floor(worldX / cellSize), y = Math.floor(worldY / cellSize);
      if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
      return { x, y };
    },
    centerCellToViewport(x, y) {
      const { cellSize } = state.data.grid;
      const zoom = state.data.view.zoom;
      const targetX = (x + 0.5) * cellSize, targetY = (y + 0.5) * cellSize;
      const panX = this.refs.viewport.clientWidth / 2 - targetX * zoom;
      const panY = this.refs.viewport.clientHeight / 2 - targetY * zoom;
      state.applyOperation({ type: 'ui/view', view: { panX, panY } }, { recordHistory: false, broadcast: false });
    }
  };

  window.EntityManager = {
    init() {
      this.layer = document.getElementById('entityLayer');
      state.subscribe((event) => { if (['state:changed', 'snapshot:restored', 'selection:changed'].includes(event)) this.render(); });
      this.render();
    },
    createEntityAt(x, y) {
      const nameBase = document.getElementById('newEntityName')?.value || 'Entidade';
      const faction = document.getElementById('newEntityFaction')?.value || 'neutral';
      const size = document.getElementById('newEntitySize')?.value || 'medium';
      const avatar = document.getElementById('newEntityAvatar')?.value || '';
      const entity = { id: Utils.generateId('entity'), name: `${nameBase} ${state.data.entities.size + 1}`, x, y, size, faction, avatar, direction: 'south', auraColor: '', conditions: [], stats: { hpCurrent: 10, hpMax: 10 } };
      state.applyOperation({ type: 'entity/create', entity });
      state.applyOperation({ type: 'selection/set', entityIds: [entity.id] }, { recordHistory: false, broadcast: false });
      return entity;
    },
    removeSelected() {
      const ids = state.data.selection.entityIds.slice();
      if (!ids.length) return;
      state.applyOperation({ type: 'entity/remove', ids });
      Utils.showToast('Entidades removidas.', 'success');
    },
    moveSelectionTo(targetX, targetY) {
      const selected = state.getSelectedEntities();
      if (!selected.length) return [];
      const primary = selected[0], dx = targetX - primary.x, dy = targetY - primary.y, moves = [];
      for (const entity of selected) {
        const nextX = entity.x + dx, nextY = entity.y + dy;
        if (nextX < 0 || nextY < 0 || nextX >= state.data.grid.cols || nextY >= state.data.grid.rows) { Utils.showToast('Movimento em grupo bloqueado pelo limite do mapa.', 'warning'); return []; }
        moves.push({ id: entity.id, x: nextX, y: nextY, direction: Math3D.directionFromDelta(dx, dy, entity.direction) });
      }
      state.applyOperation({ type: 'entity/move', moves });
      return moves;
    },
    movePrimaryWithPath(targetX, targetY) {
      const selected = state.getSelectedEntities();
      if (!selected.length) return [];
      if (selected.length > 1) return this.moveSelectionTo(targetX, targetY);
      const entity = selected[0];
      const path = Math3D.aStar({ x: entity.x, y: entity.y }, { x: targetX, y: targetY }, { ignoreEntityIds: [entity.id] });
      if (!path.length) { Utils.showToast('Sem caminho válido até o destino.', 'warning'); state.applyOperation({ type: 'preview/path', path: [] }, { recordHistory: false, broadcast: false }); return []; }
      state.applyOperation({ type: 'preview/path', path }, { recordHistory: false, broadcast: false });
      state.applyOperation({ type: 'entity/move', moves: [{ id: entity.id, x: targetX, y: targetY, direction: Math3D.directionFromDelta(targetX - entity.x, targetY - entity.y, entity.direction) }] });
      return path;
    },
    
    // CORREÇÃO: Adicionamos opções para permitir revelação "silenciosa" do nevoeiro
    revealSelectedSight(options = {}) {
      const entity = state.getPrimarySelectedEntity();
      if (!entity) { 
        if (options.showToast !== false) Utils.showToast('Selecione uma entidade para revelar visão.', 'warning'); 
        return; 
      }
      const range = Utils.readNumber(state.data.settings.sightRange, 8), cells = [];
      for (let y = entity.y - range; y <= entity.y + range; y += 1) {
        for (let x = entity.x - range; x <= entity.x + range; x += 1) {
          if (x < 0 || y < 0 || x >= state.data.grid.cols || y >= state.data.grid.rows) continue;
          if (Math3D.distance({ x: entity.x, y: entity.y }, { x, y }, 'chebyshev') > range) continue;
          const visible = Math3D.lineOfSight({ x: entity.x, y: entity.y }, { x, y }, (tx, ty) => state.getCellProps(tx, ty).some((item) => item.blocksLOS));
          if (visible) cells.push({ x, y });
        }
      }
      state.applyOperation({ type: 'fog/set', cells, mode: 'clear' }, options);
      if (options.showToast !== false) Utils.showToast('Visão revelada.', 'success');
    },
    
    render() {
      if (!this.layer) return;
      this.layer.innerHTML = '';
      const fragment = document.createDocumentFragment(), cellSize = state.data.grid.cellSize, layerConfig = state.data.layers.entities;
      this.layer.style.display = layerConfig.visible ? 'block' : 'none'; this.layer.style.opacity = layerConfig.opacity;
      const selectedIds = new Set(state.data.selection.entityIds);
      Array.from(state.data.entities.values()).sort((a, b) => (a.y - b.y) || (a.x - b.x)).forEach((entity) => {
        const sizeDef = CONFIG.ENTITY_SIZES[entity.size] || CONFIG.ENTITY_SIZES.medium;
        const wrapper = document.createElement('div'); wrapper.className = 'entity-wrapper'; wrapper.dataset.entityId = entity.id;
        wrapper.style.left = `${entity.x * cellSize}px`; wrapper.style.top = `${entity.y * cellSize}px`; wrapper.style.width = `${sizeDef.cells * cellSize}px`; wrapper.style.height = `${sizeDef.cells * cellSize}px`; wrapper.style.zIndex = String(40 + entity.y + sizeDef.cells * 5);
        const faction = CONFIG.getFactions()[entity.faction] || CONFIG.getFactions().neutral;
        wrapper.style.setProperty('--faction-color', faction.color || '#cbd5e1');
        if (entity.auraColor) { wrapper.classList.add('has-aura'); wrapper.style.setProperty('--aura-color', entity.auraColor); }
        if (selectedIds.has(entity.id)) { wrapper.classList.add('selected'); if (selectedIds.size > 1) wrapper.classList.add('multi-selected'); }
        const token = document.createElement('div'); token.className = 'token'; token.dataset.entityId = entity.id;
        const tokenScale = sizeDef.tokenScale || 0.82, tokenSize = sizeDef.cells === 1 ? cellSize * tokenScale : sizeDef.cells * cellSize * tokenScale;
        const insetX = (sizeDef.cells * cellSize - tokenSize) / 2, insetY = (sizeDef.cells * cellSize - tokenSize) / 2;
        token.style.left = `${insetX}px`; token.style.top = `${insetY}px`; token.style.width = `${tokenSize}px`; token.style.height = `${tokenSize}px`; token.style.setProperty('--faction-color', faction.color || '#cbd5e1');
        if (entity.avatar) token.style.backgroundImage = `url("${entity.avatar.replace(/"/g, '&quot;')}")`;
        const label = document.createElement('div'); label.className = 'token-label'; label.textContent = entity.avatar ? '' : entity.name.slice(0, 2).toUpperCase(); token.appendChild(label);
        const svg = Utils.createSvgNode('svg', { class: 'token-arrow', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }); const target = directionTargets[entity.direction] || directionTargets.south;
        svg.appendChild(Utils.createSvgNode('line', { x1: 50, y1: 50, x2: target.x2, y2: target.y2 })); svg.appendChild(Utils.createSvgNode('polygon', { points: `${target.ax},${target.ay} ${target.bx},${target.by} ${target.cx},${target.cy}` })); token.appendChild(svg);
        const bars = document.createElement('div'); bars.className = 'token-bars'; const hpTrack = document.createElement('div'); hpTrack.className = 'bar-track'; const hpFill = document.createElement('div'); hpFill.className = 'bar-fill'; const hpPct = entity.stats?.hpMax ? Utils.clamp((entity.stats.hpCurrent / entity.stats.hpMax) * 100, 0, 100) : 100; hpFill.style.width = `${hpPct}%`; hpTrack.appendChild(hpFill); bars.appendChild(hpTrack); token.appendChild(bars);
        if ((entity.conditions || []).length) { const conditions = document.createElement('div'); conditions.className = 'conditions'; entity.conditions.forEach((conditionId) => { const condition = CONFIG.getConditions()[conditionId] || { icon: '•', color: '#94a3b8', name: conditionId }; const pill = document.createElement('div'); pill.className = 'condition-pill'; pill.style.background = condition.color || '#94a3b8'; pill.title = condition.name || conditionId; pill.textContent = condition.icon || '•'; conditions.appendChild(pill); }); token.appendChild(conditions); }
        if (sizeDef.cells > 1) { const badge = document.createElement('div'); badge.className = 'size-badge'; badge.textContent = `${sizeDef.cells}x${sizeDef.cells}`; wrapper.appendChild(badge); }
        wrapper.appendChild(token); fragment.appendChild(wrapper);
      });
      this.layer.appendChild(fragment);
    }
  };

  window.UI = {
    refs: {},
    init() {
      this.cacheRefs(); this.bindCoreButtons(); this.renderLayers(); this.renderEntityList(); this.updateSelectionSummary(); this.updateInfoBar(); this.bindModalCloseButtons(); this.bindEntityModal(); this.bindLibraryModal(); this.populateStaticOptions();
      
      state.subscribe((event, payload) => { 
        if (['state:changed', 'snapshot:restored', 'selection:changed', 'ui:update'].includes(event)) {
          const opType = payload?.op?.type || '';
          const fullRebuild = event === 'snapshot:restored' || event === 'ui:update' || opType.startsWith('library/');
          this.refreshDynamicUi(fullRebuild);
        }
      });
    },
    cacheRefs() {
      ['btnCollapseSidebar','btnSidebarFloatToggle','gridCols','gridRows','cellSize','btnGenerateGrid','btnResetView','btnClearMap','toolGrid','activeTerrain','activeProp','newEntityFaction','newEntitySize','spellPreset','tacticalShape','tacticalCustomShape','tacticalOriginMode','tacticalRange','tacticalSize','tacticalColor','btnToggleTemplate','btnClearTemplate','layerList','connStatus','measureMetric','btnUndo','btnRedo','btnRevealSelected','autoRevealLos','visionRange','btnExportMap','btnImportMapProxy','importMapFile','btnExportLibraries','btnImportLibrariesProxy','importLibrariesFile','btnOpenTerrainLibrary','btnOpenPropLibrary','btnOpenTextureLibrary','btnOpenShapeLibrary','selectionSummary','entityList','btnEditSelected','btnDeleteSelected','infoBar','editEntityId','editEntityName','editEntityFaction','editEntitySize','editEntityAvatar','editEntityDirection','editEntityAura','editEntityHpCurrent','editEntityHpMax','editEntityConditions','btnSaveEntity','libraryModalTitle','libraryExistingItems','libraryPreview','libraryName','libraryId','libraryIcon','libraryColor','libraryTextureId','libraryVisualLayer','libraryOffsets','libraryBlocksMovement','libraryBlocksLOS','btnDeleteLibraryItem','btnSaveLibraryItem'].forEach((id) => { this.refs[id] = document.getElementById(id); });
    },
    bindCoreButtons() {
      this.refs.btnCollapseSidebar.addEventListener('click', () => this.toggleSidebar()); this.refs.btnSidebarFloatToggle.addEventListener('click', () => this.toggleSidebar());
      this.refs.btnGenerateGrid.addEventListener('click', () => state.applyOperation({ type: 'grid/resize', cols: Utils.readNumber(this.refs.gridCols.value, CONFIG.DEFAULT_COLS), rows: Utils.readNumber(this.refs.gridRows.value, CONFIG.DEFAULT_ROWS), cellSize: Utils.readNumber(this.refs.cellSize.value, CONFIG.DEFAULT_CELL_SIZE) }));
      this.refs.btnResetView.addEventListener('click', () => state.applyOperation({ type: 'ui/view', view: { panX: 120, panY: 120, zoom: 1 } }, { recordHistory: false, broadcast: false }));
      this.refs.btnClearMap.addEventListener('click', () => { if (window.confirm('Limpar mapa, entidades, props e nevoeiro?')) state.applyOperation({ type: 'grid/clear' }); });
      this.refs.toolGrid.addEventListener('click', (event) => { const button = event.target.closest('[data-tool]'); if (button) state.applyOperation({ type: 'ui/tool', tool: button.dataset.tool }, { recordHistory: false, broadcast: false }); });
      this.refs.measureMetric.addEventListener('change', () => state.applyOperation({ type: 'ui/ruler', ruler: { metric: this.refs.measureMetric.value } }, { recordHistory: false, broadcast: false }));
      this.refs.spellPreset.addEventListener('change', () => this.applySpellPreset()); ['tacticalShape','tacticalCustomShape','tacticalOriginMode','tacticalRange','tacticalSize','tacticalColor'].forEach((id) => this.refs[id].addEventListener('change', () => this.syncTacticalInputs()));
      this.refs.btnToggleTemplate.addEventListener('click', () => state.applyOperation({ type: 'ui/tactical', tactical: { enabled: !state.data.tactical.enabled } }, { recordHistory: false, broadcast: false }));
      this.refs.btnClearTemplate.addEventListener('click', () => state.applyOperation({ type: 'ui/tactical', tactical: { cells: [], arrow: null, origin: null, target: null, enabled: false } }, { recordHistory: false, broadcast: false }));
      
      this.refs.btnUndo.addEventListener('click', () => state.undo()); this.refs.btnRedo.addEventListener('click', () => state.redo()); this.refs.btnRevealSelected.addEventListener('click', () => EntityManager.revealSelectedSight());
      this.refs.autoRevealLos.addEventListener('change', () => state.applyOperation({ type: 'settings/update', settings: { autoRevealLOS: this.refs.autoRevealLos.checked } }, { recordHistory: false, broadcast: false }));
      this.refs.visionRange.addEventListener('change', () => state.applyOperation({ type: 'settings/update', settings: { sightRange: Utils.readNumber(this.refs.visionRange.value, 8) } }, { recordHistory: false, broadcast: false }));
      this.refs.btnExportMap.addEventListener('click', () => Utils.downloadJson(`rpg-grid-map-${Date.now()}.json`, { version: CONFIG.VERSION, snapshot: state.toSnapshot() }));
      this.refs.btnImportMapProxy.addEventListener('click', () => this.refs.importMapFile.click());
      this.refs.importMapFile.addEventListener('change', (event) => this.importMap(event.target.files?.[0]));
      this.refs.btnExportLibraries.addEventListener('click', () => CustomizationManager.exportLibraries()); this.refs.btnImportLibrariesProxy.addEventListener('click', () => this.refs.importLibrariesFile.click()); this.refs.importLibrariesFile.addEventListener('change', (event) => CustomizationManager.importLibraries(event.target.files?.[0]));
      this.refs.btnOpenTerrainLibrary.addEventListener('click', () => this.openLibraryModal('terrains')); this.refs.btnOpenPropLibrary.addEventListener('click', () => this.openLibraryModal('props')); this.refs.btnOpenTextureLibrary.addEventListener('click', () => this.openLibraryModal('textures')); this.refs.btnOpenShapeLibrary.addEventListener('click', () => this.openLibraryModal('shapes'));
      this.refs.btnEditSelected.addEventListener('click', () => this.openEntityEditor()); this.refs.btnDeleteSelected.addEventListener('click', () => EntityManager.removeSelected());
      this.refs.entityList.addEventListener('click', (event) => { const card = event.target.closest('.entity-card'); if (!card) return; const id = card.dataset.entityId; state.applyOperation({ type: 'selection/set', entityIds: [id] }, { recordHistory: false, broadcast: false }); const entity = state.data.entities.get(id); if (entity) GridManager.centerCellToViewport(entity.x, entity.y); });
    },
    bindModalCloseButtons() {
      document.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', () => document.getElementById(button.getAttribute('data-close-modal'))?.classList.remove('active')));
      document.querySelectorAll('.modal-overlay').forEach((overlay) => overlay.addEventListener('click', (event) => { if (event.target === overlay) overlay.classList.remove('active'); }));
    },
    bindEntityModal() {
      this.refs.btnSaveEntity.addEventListener('click', () => {
        const id = this.refs.editEntityId.value; if (!id) return;
        state.applyOperation({ type: 'entity/update', id, changes: { name: this.refs.editEntityName.value || 'Entidade', faction: this.refs.editEntityFaction.value || 'neutral', size: this.refs.editEntitySize.value || 'medium', avatar: this.refs.editEntityAvatar.value || '', direction: this.refs.editEntityDirection.value || 'south', auraColor: this.refs.editEntityAura.value || '', stats: { hpCurrent: Utils.readNumber(this.refs.editEntityHpCurrent.value, 10), hpMax: Utils.readNumber(this.refs.editEntityHpMax.value, 10) }, conditions: this.refs.editEntityConditions.value.split(',').map((item) => Utils.normalizeId(item)).filter(Boolean) } });
        document.getElementById('entityModal').classList.remove('active');
      });
    },
    bindLibraryModal() {
      document.querySelectorAll('[data-library-type]').forEach((button) => button.addEventListener('click', () => this.openLibraryModal(button.dataset.libraryType)));
      this.refs.libraryExistingItems.addEventListener('change', () => this.loadLibraryItemIntoForm()); ['libraryName','libraryId','libraryIcon','libraryColor','libraryTextureId','libraryVisualLayer','libraryOffsets'].forEach((id) => this.refs[id].addEventListener('input', () => this.updateLibraryPreview())); ['libraryBlocksMovement','libraryBlocksLOS'].forEach((id) => this.refs[id].addEventListener('change', () => this.updateLibraryPreview()));
      this.refs.btnSaveLibraryItem.addEventListener('click', () => { const type = state.data.ui.libraryType; const existingId = this.refs.libraryExistingItems.value; const formData = { id: this.refs.libraryId.value, name: this.refs.libraryName.value, icon: this.refs.libraryIcon.value, color: this.refs.libraryColor.value, textureId: this.refs.libraryTextureId.value, visualLayer: this.refs.libraryVisualLayer.value, offsets: this.refs.libraryOffsets.value, blocksMovement: this.refs.libraryBlocksMovement.checked, blocksLOS: this.refs.libraryBlocksLOS.checked, movementCost: 1, background: this.refs.libraryColor.value }; const saved = CustomizationManager.saveLibraryItem(type, formData, existingId); if (saved) this.openLibraryModal(type, saved.id); });
      this.refs.btnDeleteLibraryItem.addEventListener('click', () => { const type = state.data.ui.libraryType, id = this.refs.libraryExistingItems.value; if (!id) return; if (!window.confirm('Excluir item da biblioteca?')) return; CustomizationManager.removeLibraryItem(type, id); this.openLibraryModal(type); });
    },
    openEntityEditor() {
      const entity = state.getPrimarySelectedEntity(); if (!entity) { Utils.showToast('Selecione uma entidade.', 'warning'); return; }
      this.refs.editEntityId.value = entity.id; this.refs.editEntityName.value = entity.name || ''; this.refs.editEntityFaction.value = entity.faction || 'neutral'; this.refs.editEntitySize.value = entity.size || 'medium'; this.refs.editEntityAvatar.value = entity.avatar || ''; this.refs.editEntityDirection.value = entity.direction || 'south'; this.refs.editEntityAura.value = entity.auraColor || '#22c55e'; this.refs.editEntityHpCurrent.value = entity.stats?.hpCurrent ?? 10; this.refs.editEntityHpMax.value = entity.stats?.hpMax ?? 10; this.refs.editEntityConditions.value = (entity.conditions || []).join(', '); document.getElementById('entityModal').classList.add('active');
    },
    openLibraryModal(type, selectedId = '') {
      state.data.ui.libraryType = type; this.refs.libraryModalTitle.textContent = `Biblioteca • ${type}`;
      const baseCollection = type === 'terrains' ? CONFIG.TERRAINS : type === 'props' ? CONFIG.PROP_TYPES : type === 'textures' ? CONFIG.TEXTURES : CONFIG.SHAPES;
      const items = { ...baseCollection, ...state.data.libraries[type] };
      this.refs.libraryExistingItems.innerHTML = '<option value="">Novo item</option>' + Object.values(items).map((item) => `<option value="${item.id}">${item.name}</option>`).join('');
      this.refs.libraryExistingItems.value = selectedId || ''; this.populateTextureSelects(); this.loadLibraryItemIntoForm(); document.getElementById('libraryModal').classList.add('active');
    },
    loadLibraryItemIntoForm() {
      const type = state.data.ui.libraryType, id = this.refs.libraryExistingItems.value;
      const baseCollection = type === 'terrains' ? CONFIG.TERRAINS : type === 'props' ? CONFIG.PROP_TYPES : type === 'textures' ? CONFIG.TEXTURES : CONFIG.SHAPES;
      const item = id ? { ...baseCollection, ...state.data.libraries[type] }[id] : null;
      this.refs.libraryId.value = item?.id || ''; this.refs.libraryName.value = item?.name || ''; this.refs.libraryIcon.value = item?.icon || ''; this.refs.libraryColor.value = item?.color || '#64748b'; this.refs.libraryTextureId.value = item?.textureId || ''; this.refs.libraryVisualLayer.value = item?.visualLayer || 'object'; this.refs.libraryOffsets.value = item?.offsets ? Utils.stringifyOffsets(item.offsets) : ''; this.refs.libraryBlocksMovement.checked = Boolean(item?.blocksMovement); this.refs.libraryBlocksLOS.checked = Boolean(item?.blocksLOS); this.updateLibraryPreview();
    },
    updateLibraryPreview() {
      const type = state.data.ui.libraryType, name = this.refs.libraryName.value || 'Preview', icon = this.refs.libraryIcon.value || (type === 'textures' ? '🧩' : type === 'shapes' ? '📐' : '⬛'), color = this.refs.libraryColor.value || '#64748b', textureId = this.refs.libraryTextureId.value;
      if (type === 'textures') { this.refs.libraryPreview.style.background = color; this.refs.libraryPreview.innerHTML = `<span>${name}</span>`; return; }
      TextureManager.applyPreview(this.refs.libraryPreview, { color, textureId, icon }); if (type === 'shapes') { const offsets = Utils.parseOffsets(this.refs.libraryOffsets.value); this.refs.libraryPreview.innerHTML = `<span>${offsets.length || 0} células</span>`; }
    },
    toggleSidebar() { const collapsed = !document.body.classList.contains('sidebar-collapsed'); document.body.classList.toggle('sidebar-collapsed', collapsed); state.applyOperation({ type: 'ui/sidebar', collapsed }, { recordHistory: false, broadcast: false }); },
    populateStaticOptions() {
      this.refs.newEntityFaction.innerHTML = Object.values(CONFIG.getFactions()).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); this.refs.editEntityFaction.innerHTML = this.refs.newEntityFaction.innerHTML;
      const sizeOptions = Object.entries(CONFIG.ENTITY_SIZES).map(([id, item]) => `<option value="${id}">${item.label}</option>`).join(''); this.refs.newEntitySize.innerHTML = sizeOptions; this.refs.editEntitySize.innerHTML = sizeOptions;
      this.refs.editEntityDirection.innerHTML = CONFIG.DIRECTIONS.map((dir) => `<option value="${dir}">${dir}</option>`).join('');
      this.populateTerrainAndPropSelects(); this.populateTacticalSelects(); this.populateTextureSelects();
    },
    populateTerrainAndPropSelects() { 
      const prevTerrain = this.refs.activeTerrain.value;
      const prevProp = this.refs.activeProp.value;
      this.refs.activeTerrain.innerHTML = Object.values(CONFIG.getTerrains()).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); 
      this.refs.activeProp.innerHTML = Object.values(CONFIG.getProps()).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); 
      if (prevTerrain) this.refs.activeTerrain.value = prevTerrain;
      if (prevProp) this.refs.activeProp.value = prevProp;
    },
    populateTacticalSelects() { 
      this.refs.spellPreset.innerHTML = Object.values(CONFIG.getSpellPresets()).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); 
      this.refs.tacticalShape.innerHTML = Object.values(CONFIG.getShapes()).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); 
      this.refs.tacticalCustomShape.innerHTML = '<option value="">Nenhuma</option>' + Object.values(state.data.libraries.shapes).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); 
      this.refs.spellPreset.value = state.data.tactical.presetId || 'fireball';
      this.refs.tacticalShape.value = state.data.tactical.shape || 'circle';
      this.refs.tacticalCustomShape.value = state.data.tactical.customShapeId || '';
    },
    populateTextureSelects() { const options = '<option value="">Nenhuma</option>' + Object.values(CONFIG.getTextures()).map((item) => `<option value="${item.id}">${item.name}</option>`).join(''); this.refs.libraryTextureId.innerHTML = options; },
    renderLayers() {
      this.refs.layerList.innerHTML = Object.entries(state.data.layers).map(([id, layer]) => `<label class="layer-item"><input type="checkbox" data-layer-visible="${id}" ${layer.visible ? 'checked' : ''} /><span>${layer.label}</span><input type="range" min="0" max="100" value="${Math.round(layer.opacity * 100)}" data-layer-opacity="${id}" /></label>`).join('');
      this.refs.layerList.querySelectorAll('[data-layer-visible]').forEach((input) => input.addEventListener('change', () => state.applyOperation({ type: 'ui/layer', layer: input.dataset.layerVisible, changes: { visible: input.checked } }, { recordHistory: false, broadcast: false })));
      this.refs.layerList.querySelectorAll('[data-layer-opacity]').forEach((input) => input.addEventListener('input', () => state.applyOperation({ type: 'ui/layer', layer: input.dataset.layerOpacity, changes: { opacity: Utils.readNumber(input.value, 100) / 100 } }, { recordHistory: false, broadcast: false })));
    },
    applySpellPreset() {
      const preset = CONFIG.getSpellPresets()[this.refs.spellPreset.value]; if (!preset) return; this.refs.tacticalShape.value = preset.shape; this.refs.tacticalRange.value = preset.range; this.refs.tacticalSize.value = preset.size; this.refs.tacticalColor.value = preset.color; this.syncTacticalInputs();
    },
    syncTacticalInputs(skipPresetUpdate = false) {
      const current = state.data.tactical;
      const next = {
        originMode: this.refs.tacticalOriginMode.value,
        shape: this.refs.tacticalShape.value,
        customShapeId: this.refs.tacticalCustomShape.value,
        range: Utils.readNumber(this.refs.tacticalRange.value, 6),
        size: Utils.readNumber(this.refs.tacticalSize.value, 2),
        color: this.refs.tacticalColor.value,
        presetId: skipPresetUpdate ? current.presetId : this.refs.spellPreset.value
      };

      const hasChanged = JSON.stringify(current) !== JSON.stringify({...current, ...next});
      if (hasChanged) {
        state.applyOperation({ type: 'ui/tactical', tactical: next }, { recordHistory: false, broadcast: false });
      }
    },
    importMap(file) {
      if (!file) return; const reader = new FileReader(); reader.onload = () => { try { const parsed = JSON.parse(reader.result); if (!checkOperationSafety()) { Utils.showToast('Operação bloqueada por segurança', 'error'); return; }
      state.applyOperation({ type: 'snapshot/load', snapshot: parsed.snapshot || parsed }, { recordHistory: false, broadcast: true }); Utils.showToast('Mapa importado.', 'success'); } catch (error) { Utils.showToast('Arquivo de mapa inválido.', 'error'); } }; reader.readAsText(file);
    },
    
    refreshDynamicUi(fullRebuild = false) {
      this.refs.gridCols.value = state.data.grid.cols; 
      this.refs.gridRows.value = state.data.grid.rows; 
      this.refs.cellSize.value = state.data.grid.cellSize; 
      this.refs.measureMetric.value = state.data.ruler.metric; 
      this.refs.autoRevealLos.checked = state.data.settings.autoRevealLOS; 
      this.refs.visionRange.value = state.data.settings.sightRange; 
      
      if (this.refs.connStatus) {
        this.refs.connStatus.textContent = 'Offline (Local)';
        this.refs.connStatus.classList.remove('online');
      }

      this.refs.btnToggleTemplate.textContent = state.data.tactical.enabled ? 'Prévia ativa' : 'Ativar prévia'; 
      this.refs.tacticalOriginMode.value = state.data.tactical.originMode || 'selected';
      this.refs.tacticalRange.value = state.data.tactical.range || 6;
      this.refs.tacticalSize.value = state.data.tactical.size || 2;
      this.refs.tacticalColor.value = state.data.tactical.color || '#f59e0b';

      this.refs.toolGrid.querySelectorAll('[data-tool]').forEach((button) => button.classList.toggle('active', button.dataset.tool === state.data.tool)); 
      
      this.renderLayers(); 
      this.renderEntityList(); 
      this.updateSelectionSummary(); 
      this.updateInfoBar();

      if (fullRebuild) {
        this.populateTerrainAndPropSelects(); 
        this.populateTacticalSelects(); 
        this.populateTextureSelects();
      }
    },
    
    renderEntityList() {
      const items = Array.from(state.data.entities.values()).sort((a, b) => a.name.localeCompare(b.name)).map((entity) => `<div class="entity-card" data-entity-id="${entity.id}"><strong>${entity.name}</strong><small>${CONFIG.ENTITY_SIZES[entity.size]?.label || entity.size} • ${CONFIG.getFactions()[entity.faction]?.name || entity.faction} • ${Utils.coordToLabel(entity.x, entity.y)}</small></div>`).join('');
      this.refs.entityList.innerHTML = items || '<div class="entity-card"><small>Sem entidades no mapa.</small></div>';
    },
    updateSelectionSummary() {
      const selected = state.getSelectedEntities(); if (!selected.length) { this.refs.selectionSummary.textContent = 'Nada selecionado.'; return; } if (selected.length === 1) { const entity = selected[0]; this.refs.selectionSummary.textContent = `${entity.name} • ${Utils.coordToLabel(entity.x, entity.y)} • ${CONFIG.ENTITY_SIZES[entity.size]?.label || entity.size}`; return; } this.refs.selectionSummary.textContent = `${selected.length} entidades selecionadas.`;
    },
    updateInfoBar() {
      const selected = state.getSelectedEntities(); if (selected.length === 1) { const entity = selected[0]; this.refs.infoBar.textContent = `${entity.name} • ${Utils.coordToLabel(entity.x, entity.y)} • HP ${entity.stats?.hpCurrent ?? 0}/${entity.stats?.hpMax ?? 0}`; return; } if (selected.length > 1) { this.refs.infoBar.textContent = `${selected.length} entidades selecionadas.`; return; } this.refs.infoBar.textContent = `Ferramenta atual: ${state.data.tool}.`;
    }
  };

  window.Input = {
    mode: { panning: false, painting: false, dragTool: '', marquee: false, draggingEntity: null }, 
    points: { lastX: 0, lastY: 0, marqueeStart: null },
    
    init() {
      this.viewport = document.getElementById('viewport');
      this.selectionRect = document.getElementById('selectionRect');
      this.bindViewport();
      this.bindKeyboard();
      this.bindEntityClicks();
      
      state.subscribe((event) => {
        if (event === 'state:changed' && state.data.tool !== 'move') {
          if (state.data.previewPath && state.data.previewPath.length > 0) {
            state.applyOperation({ type: 'preview/path', path: [] }, { recordHistory: false, broadcast: false });
          }
        }
      });
    },
    bindViewport() {
      this.viewport.addEventListener('contextmenu', (event) => event.preventDefault()); this.viewport.addEventListener('wheel', (event) => this.handleWheel(event), { passive: false }); this.viewport.addEventListener('mousedown', (event) => this.handleMouseDown(event)); window.addEventListener('mousemove', (event) => this.handleMouseMove(event)); window.addEventListener('mouseup', (event) => this.handleMouseUp(event)); this.viewport.addEventListener('click', (event) => this.handleClick(event));
    },
    bindKeyboard() {
      document.addEventListener('keydown', (event) => { if (['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)) return; if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) state.redo(); else state.undo(); return; } if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); state.redo(); return; } if (event.key === 'Delete') EntityManager.removeSelected(); });
    },
    bindEntityClicks() {
      document.getElementById('entityLayer').addEventListener('click', (event) => { const wrapper = event.target.closest('.entity-wrapper'); if (!wrapper) return; event.stopPropagation(); const id = wrapper.dataset.entityId, current = state.data.selection.entityIds.slice(); if (event.shiftKey) { if (current.includes(id)) state.applyOperation({ type: 'selection/set', entityIds: current.filter((item) => item !== id) }, { recordHistory: false, broadcast: false }); else state.applyOperation({ type: 'selection/set', entityIds: [...current, id] }, { recordHistory: false, broadcast: false }); } else state.applyOperation({ type: 'selection/set', entityIds: [id] }, { recordHistory: false, broadcast: false }); });
      document.getElementById('entityLayer').addEventListener('dblclick', (event) => { const wrapper = event.target.closest('.entity-wrapper'); if (!wrapper) return; event.stopPropagation(); state.applyOperation({ type: 'selection/set', entityIds: [wrapper.dataset.entityId] }, { recordHistory: false, broadcast: false }); UI.openEntityEditor(); });
      document.getElementById('entityLayer').addEventListener('contextmenu', (event) => { const wrapper = event.target.closest('.entity-wrapper'); if (!wrapper) return; event.preventDefault(); const entity = state.data.entities.get(wrapper.dataset.entityId); if (!entity) return; const dirs = CONFIG.DIRECTIONS, index = dirs.indexOf(entity.direction || 'south'), next = dirs[(index + 1) % dirs.length]; state.applyOperation({ type: 'entity/update', id: entity.id, changes: { direction: next } }); });
    },
    handleWheel(event) {
      event.preventDefault(); const rect = this.viewport.getBoundingClientRect(), mouseX = event.clientX - rect.left, mouseY = event.clientY - rect.top; const beforeWorldX = (mouseX - state.data.view.panX) / state.data.view.zoom, beforeWorldY = (mouseY - state.data.view.panY) / state.data.view.zoom; const factor = event.deltaY > 0 ? 0.92 : 1.08; const newZoom = Utils.clamp(state.data.view.zoom * factor, 0.25, 3); const panX = mouseX - beforeWorldX * newZoom, panY = mouseY - beforeWorldY * newZoom; state.applyOperation({ type: 'ui/view', view: { zoom: newZoom, panX, panY } }, { recordHistory: false, broadcast: false });
    },
    handleMouseDown(event) {
      const cell = GridManager.cellFromClient(event.clientX, event.clientY); const clickedEntity = event.target.closest('.entity-wrapper'); const isBackground = !clickedEntity;
      
      if (event.button === 1 || event.button === 2 || event.altKey || (isBackground && event.target === this.viewport)) { this.mode.panning = true; this.points.lastX = event.clientX; this.points.lastY = event.clientY; this.viewport.classList.add('panning'); return; }
      if (event.button !== 0) return;

      if (state.data.tool === 'select' && clickedEntity) {
        const entityId = clickedEntity.dataset.entityId;
        this.mode.draggingEntity = entityId; 
        
        if (!state.data.selection.entityIds.includes(entityId)) {
          state.applyOperation({ type: 'selection/set', entityIds: [entityId] }, { recordHistory: false, broadcast: false });
        }
        return; 
      }

      if (state.data.tool === 'select' && isBackground) { this.mode.marquee = true; this.points.marqueeStart = { x: event.clientX, y: event.clientY }; Object.assign(this.selectionRect.style, { display: 'block', left: `${event.clientX}px`, top: `${event.clientY}px`, width: '0px', height: '0px' }); }
      if (['terrain','prop','fog'].includes(state.data.tool) && cell) { this.mode.painting = true; this.mode.dragTool = state.data.tool; this.paintAtCell(cell.x, cell.y); }
      if (state.data.tool === 'ruler' && cell) state.applyOperation({ type: 'ui/ruler', ruler: { active: true, start: cell, end: cell } }, { recordHistory: false, broadcast: false });
      if (state.data.tool === 'attack' && cell && state.data.tactical.enabled) this.handleTacticalCell(cell);
    },
    
    handleMouseMove(event) {
      if (this.mode.panning) { const dx = event.clientX - this.points.lastX, dy = event.clientY - this.points.lastY; this.points.lastX = event.clientX; this.points.lastY = event.clientY; state.applyOperation({ type: 'ui/view', view: { panX: state.data.view.panX + dx, panY: state.data.view.panY + dy } }, { recordHistory: false, broadcast: false }); return; }
      const cell = GridManager.cellFromClient(event.clientX, event.clientY);
      
      if (this.mode.draggingEntity && cell) {
        const entity = state.data.entities.get(this.mode.draggingEntity);
        if (entity && (entity.x !== cell.x || entity.y !== cell.y)) {
          // Atualiza a posição da entidade
          state.applyOperation({ 
            type: 'entity/move', 
            moves: [{ id: entity.id, x: cell.x, y: cell.y }] 
          }, { recordHistory: false, broadcast: false });

          // CORREÇÃO: Revela o nevoeiro SILENCIOSAMENTE enquanto arrasta
          if (state.data.settings.autoRevealLOS) {
            EntityManager.revealSelectedSight({ recordHistory: false, broadcast: false, showToast: false });
          }
        }
        return;
      }

      if (this.mode.painting && cell) this.paintAtCell(cell.x, cell.y);
      if (state.data.tool === 'move' && cell && state.getSelectedEntities().length === 1) { const entity = state.getPrimarySelectedEntity(); const path = Math3D.aStar({ x: entity.x, y: entity.y }, cell, { ignoreEntityIds: [entity.id] }); state.applyOperation({ type: 'preview/path', path }, { recordHistory: false, broadcast: false }); }
      if (this.mode.marquee) { const sx = this.points.marqueeStart.x, sy = this.points.marqueeStart.y, left = Math.min(sx, event.clientX), top = Math.min(sy, event.clientY), width = Math.abs(event.clientX - sx), height = Math.abs(event.clientY - sy); Object.assign(this.selectionRect.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }); }
      if (state.data.tool === 'ruler' && state.data.ruler.active && cell) state.applyOperation({ type: 'ui/ruler', ruler: { end: cell } }, { recordHistory: false, broadcast: false });
    },
    
    handleMouseUp() { 
      if (this.mode.panning) { this.mode.panning = false; this.viewport.classList.remove('panning'); } 
      if (this.mode.painting) { this.mode.painting = false; this.mode.dragTool = ''; } 
      if (this.mode.marquee) { this.mode.marquee = false; this.selectionRect.style.display = 'none'; this.selectEntitiesInRect(); } 
      if (state.data.tool === 'ruler' && state.data.ruler.active) state.applyOperation({ type: 'ui/ruler', ruler: { active: false } }, { recordHistory: false, broadcast: false }); 
      
      if (this.mode.draggingEntity) {
        const entity = state.data.entities.get(this.mode.draggingEntity);
        if (entity) {
          // Grava permanentemente a jogada
          state.applyOperation({ 
            type: 'entity/move', 
            moves: [{ id: entity.id, x: entity.x, y: entity.y }] 
          }, { recordHistory: true, broadcast: true });
          
          // E dá um feedback visual ao soltar
          if (state.data.settings.autoRevealLOS) {
            EntityManager.revealSelectedSight({ showToast: true });
          }
        }
        this.mode.draggingEntity = null; 
      }
    },
    
    handleClick(event) {
      const cell = GridManager.cellFromClient(event.clientX, event.clientY); if (!cell) return; if (event.target.closest('.entity-wrapper')) return;
      switch (state.data.tool) {
        case 'select': if (!event.shiftKey) state.applyOperation({ type: 'selection/set', entityIds: [], cell }, { recordHistory: false, broadcast: false }); break;
        case 'entity': EntityManager.createEntityAt(cell.x, cell.y); break;
        case 'move': if (state.getSelectedEntities().length) { EntityManager.movePrimaryWithPath(cell.x, cell.y); if (state.data.settings.autoRevealLOS) EntityManager.revealSelectedSight({ showToast: false }); } break;
        case 'delete': this.deleteAtCell(cell); break;
        case 'attack': if (state.data.tactical.enabled) this.handleTacticalCell(cell); break;
        default: break;
      }
    },
    paintAtCell(x, y) {
      if (this.mode.dragTool === 'terrain') state.applyOperation({ type: 'terrain/paint', x, y, terrainId: document.getElementById('activeTerrain').value });
      else if (this.mode.dragTool === 'prop') { const propDef = CONFIG.getProps()[document.getElementById('activeProp').value]; if (!propDef) return; state.applyOperation({ type: 'prop/place', x, y, prop: { type: propDef.id, name: propDef.name, icon: propDef.icon, color: propDef.color, textureId: propDef.textureId, visualLayer: propDef.visualLayer, blocksMovement: propDef.blocksMovement, blocksLOS: propDef.blocksLOS } }); }
      else if (this.mode.dragTool === 'fog') state.applyOperation({ type: 'fog/set', cells: [{ x, y }], mode: document.getElementById('fogMode').value });
    },
    deleteAtCell(cell) {
      const entityIds = [];
      for (const entity of state.data.entities.values()) { const sizeDef = CONFIG.ENTITY_SIZES[entity.size] || CONFIG.ENTITY_SIZES.medium; if (cell.x >= entity.x && cell.x < entity.x + sizeDef.cells && cell.y >= entity.y && cell.y < entity.y + sizeDef.cells) entityIds.push(entity.id); }
      if (entityIds.length) { state.applyOperation({ type: 'entity/remove', ids: entityIds }); return; }
      if (state.getCellProps(cell.x, cell.y).length) { state.applyOperation({ type: 'prop/remove', x: cell.x, y: cell.y }); return; }
      state.applyOperation({ type: 'terrain/paint', x: cell.x, y: cell.y, terrainId: 'normal' }); state.applyOperation({ type: 'fog/set', cells: [{ x: cell.x, y: cell.y }], mode: 'clear' });
    },
    selectEntitiesInRect() {
      const rect = this.selectionRect.getBoundingClientRect(), viewportRect = this.viewport.getBoundingClientRect(), left = rect.left - viewportRect.left, right = rect.right - viewportRect.left, top = rect.top - viewportRect.top, bottom = rect.bottom - viewportRect.top, selectedIds = [], cellSize = state.data.grid.cellSize, { panX, panY, zoom } = state.data.view;
      state.data.entities.forEach((entity) => { const sizeDef = CONFIG.ENTITY_SIZES[entity.size] || CONFIG.ENTITY_SIZES.medium, x = panX + entity.x * cellSize * zoom, y = panY + entity.y * cellSize * zoom, width = sizeDef.cells * cellSize * zoom, height = sizeDef.cells * cellSize * zoom; if (x < right && x + width > left && y < bottom && y + height > top) selectedIds.push(entity.id); });
      state.applyOperation({ type: 'selection/set', entityIds: selectedIds }, { recordHistory: false, broadcast: false });
    },
    handleTacticalCell(cell) {
      const tactical = state.data.tactical; let origin = tactical.origin;
      if (tactical.originMode === 'selected') { const entity = state.getPrimarySelectedEntity(); if (!entity) { Utils.showToast('Selecione uma entidade para usar como origem.', 'warning'); return; } origin = { x: entity.x, y: entity.y }; }
      else if (!origin) { state.applyOperation({ type: 'ui/tactical', tactical: { origin: cell, target: null, cells: [], arrow: null } }, { recordHistory: false, broadcast: false }); return; }
      const target = cell, preview = this.buildTacticalPreview(origin, target); state.applyOperation({ type: 'ui/tactical', tactical: { origin, target, cells: preview.cells, arrow: preview.arrow } }, { recordHistory: false, broadcast: false });
    },
    buildTacticalPreview(origin, target) {
      const tactical = state.data.tactical; const shape = tactical.customShapeId ? (state.data.libraries.shapes[tactical.customShapeId] || CONFIG.getShapes()[tactical.customShapeId]) : CONFIG.getShapes()[tactical.shape]; const size = Utils.readNumber(tactical.size, 2), cells = [], dx = target.x - origin.x, dy = target.y - origin.y, dirX = Math.sign(dx), dirY = Math.sign(dy);
      if (!shape) return { cells: [], arrow: null };
      if (shape.type === 'custom' && Array.isArray(shape.offsets)) shape.offsets.forEach((offset) => cells.push({ x: target.x + offset.x, y: target.y + offset.y }));
      else if (shape.id === 'line') cells.push(...Math3D.bresenhamLine(origin.x, origin.y, target.x, target.y).slice(1, size + 1));
      else if (shape.id === 'cone') { for (let step = 1; step <= size; step += 1) { for (let side = -step; side <= step; side += 1) { const x = origin.x + dirX * step + (dirY !== 0 ? side : 0), y = origin.y + dirY * step + (dirX !== 0 ? side : 0); cells.push({ x, y }); } } }
      else if (shape.id === 'burst') { for (let y = -size; y <= size; y += 1) for (let x = -size; x <= size; x += 1) if (Math.abs(x) + Math.abs(y) <= size) cells.push({ x: target.x + x, y: target.y + y }); }
      else if (shape.id === 'square') { for (let y = -size; y <= size; y += 1) for (let x = -size; x <= size; x += 1) cells.push({ x: target.x + x, y: target.y + y }); }
      else { for (let y = -size; y <= size; y += 1) for (let x = -size; x <= size; x += 1) if (Math.hypot(x, y) <= size + 0.25) cells.push({ x: target.x + x, y: target.y + y }); }
      const filtered = cells.filter((c) => c.x >= 0 && c.y >= 0 && c.x < state.data.grid.cols && c.y < state.data.grid.rows), cellSize = state.data.grid.cellSize;
      return { cells: filtered, arrow: { x1: (origin.x + 0.5) * cellSize, y1: (origin.y + 0.5) * cellSize, x2: (target.x + 0.5) * cellSize, y2: (target.y + 0.5) * cellSize } };
    }
  };

  const app = {
    init() {
      CustomizationManager.loadSavedLibraries();
      GridManager.init();
      EntityManager.init();
      UI.init();
      Input.init();
      Utils.showToast(`RPG Grid Pro v${CONFIG.VERSION} pronto. FOW Dinâmico Ativo!`, 'success');
    }
  };

  window.app = app;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => app.init());
  else app.init();
})();