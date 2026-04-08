(function () {
  const CustomizationManager = {
    saveLibraryItem(type, formData, existingId = '') {
      const collection = state.data.libraries[type];
      if (!collection) return null;
      const requestedId = Utils.normalizeId(formData.id || formData.name);
      let id = requestedId || Utils.uniqueCustomId(formData.name, collection);
      let renamed = false;
      if ((!existingId || existingId !== id) && collection[id]) { id = Utils.uniqueCustomId(id, collection); renamed = true; }
      let item = null;
      if (type === 'textures') item = { id, name: formData.name || id, background: formData.background || formData.color || '#475569' };
      if (type === 'terrains') item = { id, name: formData.name || id, color: formData.color || '#475569', textureId: formData.textureId || '', movementCost: Utils.readNumber(formData.movementCost, 1) };
      if (type === 'props') item = { id, name: formData.name || id, icon: formData.icon || '⬛', color: formData.color || '#64748b', textureId: formData.textureId || '', visualLayer: formData.visualLayer || 'object', blocksMovement: Boolean(formData.blocksMovement), blocksLOS: Boolean(formData.blocksLOS) };
      if (type === 'shapes') item = { id, name: formData.name || id, type: 'custom', offsets: Utils.parseOffsets(formData.offsets) };
      if (!item) return null;
      if (existingId && existingId !== id && collection[existingId]) state.applyOperation({ type: 'library/remove', libraryType: type, id: existingId }, { recordHistory: false, broadcast: false });
      state.applyOperation({ type: 'library/upsert', libraryType: type, id, item }, { recordHistory: false });
      try { localStorage.setItem('rpg_grid_pro_v9_libraries', JSON.stringify(state.data.libraries)); } catch (error) {}
      Utils.showToast(renamed ? `ID já existia. Item salvo como "${id}".` : 'Item salvo na biblioteca.', renamed ? 'warning' : 'success');
      return { id, item };
    },
    removeLibraryItem(type, id) {
      if (!id) return;
      state.applyOperation({ type: 'library/remove', libraryType: type, id }, { recordHistory: false });
      try { localStorage.setItem('rpg_grid_pro_v9_libraries', JSON.stringify(state.data.libraries)); } catch (error) {}
      Utils.showToast('Item removido da biblioteca.', 'success');
    },
    loadSavedLibraries() {
      try { const raw = localStorage.getItem('rpg_grid_pro_v9_libraries'); if (raw) state.data.libraries = { ...state.data.libraries, ...JSON.parse(raw) }; } catch (error) {}
    },
    exportLibraries() { Utils.downloadJson(`rpg-grid-pro-libraries-${Date.now()}.json`, { version: CONFIG.VERSION, libraries: state.data.libraries }); },
    importLibraries(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try { const parsed = JSON.parse(reader.result); state.data.libraries = { ...state.data.libraries, ...(parsed.libraries || {}) }; localStorage.setItem('rpg_grid_pro_v9_libraries', JSON.stringify(state.data.libraries)); state.emit('state:changed', { op: { type: 'library/import' }, source: 'local' }); Utils.showToast('Bibliotecas importadas.', 'success'); }
        catch (error) { Utils.showToast('Arquivo de bibliotecas inválido.', 'error'); }
      };
      reader.readAsText(file);
    }
  };
  window.CustomizationManager = CustomizationManager;
})();
