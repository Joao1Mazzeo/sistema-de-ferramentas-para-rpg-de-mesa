(function () {
  const TextureManager = {
    getTexture(textureId, fallbackColor = '#334155') {
      const textures = CONFIG.getTextures();
      return textures[textureId] || { background: fallbackColor };
    },
    getBackgroundStyle(textureId, fallbackColor = '#334155') {
      const texture = this.getTexture(textureId, fallbackColor);
      return { background: texture.background || fallbackColor };
    },
    applyPreview(element, options = {}) {
      if (!element) return;
      const texture = this.getTexture(options.textureId, options.color || '#334155');
      element.style.background = texture.background || options.color || '#334155';
      element.style.color = '#fff';
      element.innerHTML = `<span>${options.icon || 'Preview'}</span>`;
    }
  };
  window.TextureManager = TextureManager;
})();
