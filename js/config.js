(function () {
  const CONFIG = {
    VERSION: '9.0',
    WS_URL: '',
    DEFAULT_COLS: 18,
    DEFAULT_ROWS: 18,
    DEFAULT_CELL_SIZE: 56,
    MIN_CELL_SIZE: 28,
    MAX_CELL_SIZE: 96,
    MAX_GRID_SIZE: 160,
    HISTORY_LIMIT: 60,
    VIRTUAL_OVERSCAN_CELLS: 3,
    DIRECTIONS: ['north', 'northEast', 'east', 'southEast', 'south', 'southWest', 'west', 'northWest'],
    ENTITY_SIZES: {
      tiny: { label: 'Minúsculo', cells: 1, tokenScale: 0.55 },
      small: { label: 'Pequeno', cells: 1, tokenScale: 0.72 },
      medium: { label: 'Médio', cells: 1, tokenScale: 0.82 },
      large: { label: 'Grande', cells: 2, tokenScale: 0.92 },
      huge: { label: 'Enorme', cells: 3, tokenScale: 0.94 },
      gargantuan: { label: 'Imenso', cells: 4, tokenScale: 0.95 }
    },
    LAYER_DEFAULTS: {
      terrain: { label: 'Terreno', visible: true, opacity: 1 },
      ground: { label: 'Objetos de chão', visible: true, opacity: 1 },
      objects: { label: 'Objetos', visible: true, opacity: 1 },
      overhead: { label: 'Overhead', visible: true, opacity: 1 },
      entities: { label: 'Entidades', visible: true, opacity: 1 },
      effects: { label: 'Efeitos', visible: true, opacity: 1 },
      fog: { label: 'Fog of war', visible: true, opacity: 1 }
    },
    TEXTURES: {
      plain_stone: { id: 'plain_stone', name: 'Pedra lisa', background: 'linear-gradient(180deg,#334155,#1e293b)' },
      grass: { id: 'grass', name: 'Grama', background: 'radial-gradient(circle at 20% 20%, rgba(255,255,255,.1), transparent 18%), linear-gradient(180deg,#166534,#14532d)' },
      dirt: { id: 'dirt', name: 'Terra', background: 'linear-gradient(180deg,#7c4a22,#5f3316)' },
      water: { id: 'water', name: 'Água', background: 'repeating-linear-gradient(135deg,#2563eb,#2563eb 8px,#1d4ed8 8px,#1d4ed8 16px)' },
      lava: { id: 'lava', name: 'Lava', background: 'repeating-linear-gradient(135deg,#f97316,#f97316 8px,#b91c1c 8px,#b91c1c 16px)' },
      brick: { id: 'brick', name: 'Tijolo', background: 'repeating-linear-gradient(0deg,#7f1d1d,#7f1d1d 10px,#991b1b 10px,#991b1b 20px), repeating-linear-gradient(90deg,transparent,transparent 18px,rgba(0,0,0,.18) 18px,rgba(0,0,0,.18) 20px)' },
      wood: { id: 'wood', name: 'Madeira', background: 'repeating-linear-gradient(90deg,#8b5a2b,#8b5a2b 7px,#6f3f18 7px,#6f3f18 14px)' }
    },
    TERRAINS: {
      normal: { id: 'normal', name: 'Normal', color: '#1e293b', textureId: 'plain_stone', movementCost: 1 },
      grass: { id: 'grass', name: 'Grama', color: '#166534', textureId: 'grass', movementCost: 1 },
      dirt: { id: 'dirt', name: 'Terra', color: '#7c4a22', textureId: 'dirt', movementCost: 1 },
      difficult: { id: 'difficult', name: 'Difícil', color: '#4b5563', textureId: 'dirt', movementCost: 2 },
      water: { id: 'water', name: 'Água', color: '#1d4ed8', textureId: 'water', movementCost: 3 },
      lava: { id: 'lava', name: 'Lava', color: '#dc2626', textureId: 'lava', movementCost: 4 }
    },
    PROP_TYPES: {
      wall: { id: 'wall', name: 'Parede', icon: '🧱', color: '#64748b', textureId: 'brick', visualLayer: 'object', blocksMovement: true, blocksLOS: true },
      door: { id: 'door', name: 'Porta', icon: '🚪', color: '#8b5a2b', textureId: 'wood', visualLayer: 'object', blocksMovement: true, blocksLOS: true, openable: true },
      pillar: { id: 'pillar', name: 'Pilar', icon: '🗿', color: '#94a3b8', textureId: 'plain_stone', visualLayer: 'object', blocksMovement: true, blocksLOS: true },
      crate: { id: 'crate', name: 'Caixote', icon: '📦', color: '#92400e', textureId: 'wood', visualLayer: 'object', blocksMovement: true, blocksLOS: false },
      blood: { id: 'blood', name: 'Sangue', icon: '🩸', color: '#991b1b', textureId: 'lava', visualLayer: 'ground', blocksMovement: false, blocksLOS: false },
      canopy: { id: 'canopy', name: 'Copa', icon: '🌿', color: '#166534', textureId: 'grass', visualLayer: 'overhead', blocksMovement: false, blocksLOS: true }
    },
    FACTIONS: {
      neutral: { id: 'neutral', name: 'Neutro', color: '#cbd5e1' },
      player: { id: 'player', name: 'Jogador', color: '#22c55e' },
      ally: { id: 'ally', name: 'Aliado', color: '#60a5fa' },
      enemy: { id: 'enemy', name: 'Inimigo', color: '#ef4444' },
      boss: { id: 'boss', name: 'Chefe', color: '#f59e0b' }
    },
    CONDITIONS: {
      poisoned: { id: 'poisoned', name: 'Envenenado', icon: '☠️', color: '#84cc16' },
      stunned: { id: 'stunned', name: 'Atordoado', icon: '💫', color: '#f59e0b' },
      prone: { id: 'prone', name: 'Caído', icon: '🛌', color: '#60a5fa' },
      burning: { id: 'burning', name: 'Em chamas', icon: '🔥', color: '#f97316' },
      concentrating: { id: 'concentrating', name: 'Concentrando', icon: '🧠', color: '#38bdf8' }
    },
    SHAPES: {
      line: { id: 'line', name: 'Linha', type: 'line' },
      cone: { id: 'cone', name: 'Cone', type: 'cone' },
      burst: { id: 'burst', name: 'Explosão', type: 'burst' },
      circle: { id: 'circle', name: 'Círculo', type: 'circle' },
      square: { id: 'square', name: 'Quadrado', type: 'square' }
    },
    SPELL_PRESETS: {
      fireball: { id: 'fireball', name: 'Bola de Fogo', shape: 'circle', size: 4, range: 18, color: '#f97316' },
      cone_of_cold: { id: 'cone_of_cold', name: 'Cone de Frio', shape: 'cone', size: 6, range: 9, color: '#60a5fa' },
      lightning_bolt: { id: 'lightning_bolt', name: 'Relâmpago', shape: 'line', size: 8, range: 18, color: '#fde047' },
      burning_hands: { id: 'burning_hands', name: 'Mãos Flamejantes', shape: 'cone', size: 3, range: 3, color: '#ef4444' },
      shatter: { id: 'shatter', name: 'Despedaçar', shape: 'circle', size: 2, range: 12, color: '#a855f7' },
      grease: { id: 'grease', name: 'Graxa', shape: 'square', size: 2, range: 12, color: '#a3a3a3' }
    }
  };
  CONFIG.getTextures = () => ({ ...CONFIG.TEXTURES, ...(window.state?.data?.libraries?.textures || {}) });
  CONFIG.getTerrains = () => ({ ...CONFIG.TERRAINS, ...(window.state?.data?.libraries?.terrains || {}) });
  CONFIG.getProps = () => ({ ...CONFIG.PROP_TYPES, ...(window.state?.data?.libraries?.props || {}) });
  CONFIG.getFactions = () => ({ ...CONFIG.FACTIONS, ...(window.state?.data?.libraries?.factions || {}) });
  CONFIG.getConditions = () => ({ ...CONFIG.CONDITIONS, ...(window.state?.data?.libraries?.conditions || {}) });
  CONFIG.getShapes = () => ({ ...CONFIG.SHAPES, ...(window.state?.data?.libraries?.shapes || {}) });
  CONFIG.getSpellPresets = () => ({ ...CONFIG.SPELL_PRESETS, ...(window.state?.data?.libraries?.spells || {}) });
  window.CONFIG = CONFIG;
})();
