(function () {
  const Utils = {
    clamp(value, min, max) {
      return Math.max(min, Math.min(max, Number(value)));
    },
    deepClone(value) {
      // CORREÇÃO: Usar JSON.parse/stringify como fallback mais seguro para evitar loops
      // structuredClone pode falhar com referências circulares em alguns navegadores
      try {
        // Tentativa 1: structuredClone (mais rápido, preserva tipos como Date, Map, Set)
        if (typeof structuredClone === 'function') {
          return structuredClone(value);
        }
      } catch (e) {
        // structuredClone falhou (possivelmente devido a referências circulares)
        console.warn('structuredClone falhou, usando JSON fallback:', e.message);
      }

      // Tentativa 2: JSON.parse/stringify (mais seguro, remove referências circulares)
      try {
        return JSON.parse(JSON.stringify(value, (key, val) => {
          // Detectar e prevenir referências circulares simples
          if (val && typeof val === 'object') {
            if (val._isCircular) return undefined;
            // Marcar objetos já vistos (não funciona perfeitamente em todos os casos)
            if (val._visited) {
              console.warn('Referência circular detectada em deepClone');
              return undefined;
            }
          }
          return val;
        }));
      } catch (jsonError) {
        console.error('JSON clone também falhou:', jsonError);
        // Tentativa 3: retornar cópia rasa como último recurso
        return Array.isArray(value) ? [...value] : { ...value };
      }
    },
    generateId(prefix = 'id') {
      return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    },
    normalizeId(value) {
      return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    },
    uniqueCustomId(preferred, collection) {
      const base = Utils.normalizeId(preferred) || 'item';
      let id = base;
      let counter = 2;
      while (collection[id]) {
        id = `${base}_${counter}`;
        counter += 1;
      }
      return id;
    },
    readNumber(value, fallback = 0) {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    },
    cellKey(x, y) {
      return `${Number(x)},${Number(y)}`;
    },
    parseCellKey(key) {
      const [x, y] = String(key).split(',').map(Number);
      return { x, y };
    },
    columnLabel(index) {
      let n = Number(index) + 1;
      let result = '';
      while (n > 0) {
        const mod = (n - 1) % 26;
        result = String.fromCharCode(65 + mod) + result;
        n = Math.floor((n - 1) / 26);
      }
      return result;
    },
    coordToLabel(x, y) {
      return `${Utils.columnLabel(x)}${Number(y) + 1}`;
    },
    createSvgNode(tag, attrs = {}) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
      return node;
    },
    parseOffsets(text) {
      if (!text) return [];
      return String(text)
        .split(/[;\n]+/)
        .map((chunk) => chunk.trim())
        .filter(Boolean)
        .map((chunk) => chunk.split(',').map((part) => Number(part.trim())))
        .filter((pair) => pair.length === 2 && pair.every(Number.isFinite))
        .map(([x, y]) => ({ x, y }));
    },
    stringifyOffsets(offsets) {
      return (offsets || []).map((item) => `${item.x},${item.y}`).join('; ');
    },
    uniqueArray(items) {
      return Array.from(new Set((items || []).filter(Boolean)));
    },
    showToast(message, type = 'info', duration = 2800) {
      const container = document.getElementById('toastContainer');
      if (!container) return;
      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      toast.textContent = String(message);
      container.appendChild(toast);
      window.setTimeout(() => {
        toast.classList.add('toast-out');
        window.setTimeout(() => toast.remove(), 220);
      }, duration);
    },
    downloadJson(filename, data) {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    },
    debounce(fn, wait = 60) {
      let timer = null;
      return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), wait);
      };
    }
  };
  window.Utils = Utils;
})();