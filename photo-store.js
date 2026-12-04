// Gestor y Persistencia de Fotos (IndexedDB + Carpeta fotos/ + Archivo Portable + JSON)
class DeltaPhotoStore {
  constructor() {
    this.dbName = 'DeltaAwards2026DB';
    this.storeName = 'photos';
    this.db = null;
    this.cache = new Map(); // id -> { dataUrl, posX, posY, zoom }
    this.listeners = [];
  }

  async init() {
    // 1. Cargar fotos precargadas si existen en window.DELTA_EMBEDDED_PHOTOS
    if (window.DELTA_EMBEDDED_PHOTOS && typeof window.DELTA_EMBEDDED_PHOTOS === 'object') {
      for (const [id, entry] of Object.entries(window.DELTA_EMBEDDED_PHOTOS)) {
        if (entry && entry.dataUrl) {
          this.cache.set(id, {
            dataUrl: entry.dataUrl,
            posX: entry.posX ?? 50,
            posY: entry.posY ?? 30,
            zoom: entry.zoom ?? 100
          });
        }
      }
    }

    // 2. Cargar configuradas manualmente en fotos/fotos.js
    if (window.DELTA_FOTOS_FOLDER && typeof window.DELTA_FOTOS_FOLDER === 'object') {
      for (const [id, fileName] of Object.entries(window.DELTA_FOTOS_FOLDER)) {
        if (fileName && !this.cache.has(id)) {
          this.cache.set(id, {
            dataUrl: `fotos/${fileName}`,
            posX: 50,
            posY: 30,
            zoom: 100,
            fromFolder: true
          });
        }
      }
    }

    // 3. Cargar desde IndexedDB (sobreescribe cualquier ajuste previo del usuario)
    try {
      this.db = await this._openDB();
      const rows = await this._getAllFromDB();
      for (const row of rows) {
        if (row && row.id && row.dataUrl) {
          this.cache.set(row.id, {
            dataUrl: row.dataUrl,
            posX: row.posX ?? 50,
            posY: row.posY ?? 30,
            zoom: row.zoom ?? 100
          });
        }
      }
    } catch (_) {
      // Fallback silencioso a memoria si IndexedDB está deshabilitado
    }

    this._notify();
  }

  _openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('No IndexedDB'));
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  _getAllFromDB() {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async _putInDB(record) {
    if (!this.db) return;
    return new Promise((resolve) => {
      const tx = this.db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async _deleteFromDB(id) {
    if (!this.db) return;
    return new Promise((resolve) => {
      const tx = this.db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async _clearDB() {
    if (!this.db) return;
    return new Promise((resolve) => {
      const tx = this.db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  subscribe(fn) {
    this.listeners.push(fn);
  }

  _notify() {
    for (const fn of this.listeners) fn(this);
  }

  get(id) {
    return this.cache.get(id) || null;
  }

  countLoaded() {
    return this.cache.size;
  }

  async setPhotoFromFile(id, file) {
    const dataUrl = await this._readAndOptimizeImage(file);
    const existing = this.cache.get(id);
    const record = {
      id,
      dataUrl,
      posX: existing?.posX ?? 50,
      posY: existing?.posY ?? 30,
      zoom: existing?.zoom ?? 100
    };
    this.cache.set(id, record);
    await this._putInDB(record);
    this._notify();
    return record;
  }

  async updateFraming(id, { posX, posY, zoom }) {
    const current = this.cache.get(id);
    if (!current) return;
    const updated = {
      ...current,
      id,
      posX: posX ?? current.posX,
      posY: posY ?? current.posY,
      zoom: zoom ?? current.zoom
    };
    this.cache.set(id, updated);
    await this._putInDB(updated);
    this._notify();
  }

  async remove(id) {
    this.cache.delete(id);
    await this._deleteFromDB(id);
    this._notify();
  }

  async clearAll() {
    this.cache.clear();
    await this._clearDB();
    this._notify();
  }

  async importBatch(fileList, members) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    let matched = 0;
    const usedIds = new Set();

    const norm = (str) =>
      str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    // 1. Intentar emparejar por número (01..16) o nombre del integrante
    const unmatchedFiles = [];
    for (const file of files) {
      const cleanName = norm(file.name.replace(/\.[^.]+$/, ''));
      let target = null;

      // Buscar prefijo numérico exacto
      const numMatch = cleanName.match(/\b(0?[1-9]|1[0-6])\b/);
      if (numMatch) {
        const padded = numMatch[1].padStart(2, '0');
        const byNum = members.find((m) => m.id === padded && !usedIds.has(m.id));
        if (byNum) target = byNum;
      }

      // Buscar coincidencia por nombre o apellido único
      if (!target) {
        let bestScore = 0;
        for (const m of members) {
          if (usedIds.has(m.id)) continue;
          const parts = norm(m.name).split(' ');
          let score = 0;
          for (const p of parts) {
            if (p.length >= 3 && cleanName.includes(p)) score += p.length;
          }
          if (score > bestScore) {
            bestScore = score;
            target = m;
          }
        }
        if (bestScore < 3) target = null;
      }

      if (target) {
        usedIds.add(target.id);
        await this.setPhotoFromFile(target.id, file);
        matched++;
      } else {
        unmatchedFiles.push(file);
      }
    }

    // 2. Si sobraron archivos sin nombre reconocible, asignarlos a espacios vacíos en orden
    for (const file of unmatchedFiles) {
      const nextEmpty = members.find((m) => !this.cache.has(m.id));
      if (!nextEmpty) break;
      await this.setPhotoFromFile(nextEmpty.id, file);
      matched++;
    }

    return matched;
  }

  exportJSON() {
    const payload = {};
    for (const [id, val] of this.cache.entries()) {
      payload[id] = val;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    this._triggerDownload(blob, 'delta-awards-2026-fotos.json');
  }

  async importJSON(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    let count = 0;
    for (const [id, val] of Object.entries(parsed)) {
      if (val && val.dataUrl) {
        const rec = {
          id,
          dataUrl: val.dataUrl,
          posX: val.posX ?? 50,
          posY: val.posY ?? 30,
          zoom: val.zoom ?? 100
        };
        this.cache.set(id, rec);
        await this._putInDB(rec);
        count++;
      }
    }
    this._notify();
    return count;
  }

  exportEmbeddedJs() {
    const payload = {};
    for (const [id, val] of this.cache.entries()) {
      payload[id] = {
        dataUrl: val.dataUrl,
        posX: val.posX,
        posY: val.posY,
        zoom: val.zoom
      };
    }
    const content = `// Archivo generado por Delta Awards 2026. Reemplaza fotos/fotos-embebidas.js para portabilidad offline.\nwindow.DELTA_EMBEDDED_PHOTOS = ${JSON.stringify(payload)};\n`;
    const blob = new Blob([content], { type: 'application/javascript' });
    this._triggerDownload(blob, 'fotos-embebidas.js');
  }

  async exportPortableHtml() {
    // Si estamos en http(s):// podemos empaquetar todo en un único HTML autocontenido
    const embeddedObj = {};
    for (const [id, val] of this.cache.entries()) {
      embeddedObj[id] = { dataUrl: val.dataUrl, posX: val.posX, posY: val.posY, zoom: val.zoom };
    }

    try {
      if (location.protocol === 'file:') {
        throw new Error('file-protocol');
      }
      const [css, dataJs, audioJs, partJs, storeJs, appJs, assetsJs] = await Promise.all([
        fetch('styles.css').then((r) => r.text()),
        fetch('data.js').then((r) => r.text()),
        fetch('audio-engine.js').then((r) => r.text()),
        fetch('particles.js').then((r) => r.text()),
        fetch('photo-store.js').then((r) => r.text()),
        fetch('app.js').then((r) => r.text()),
        fetch('assets/assets-data.js').then((r) => r.text())
      ]);

      const docClone = document.documentElement.cloneNode(true);
      // Limpiar dinámicos
      const st = docClone.querySelector('#stage');
      if (st) st.innerHTML = '';
      docClone.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
      // Reemplazar CSS y scripts externos
      const linkCss = docClone.querySelector('link[href="styles.css"]');
      if (linkCss) {
        const styleEl = document.createElement('style');
        styleEl.textContent = css;
        linkCss.replaceWith(styleEl);
      }
      const inlineMap = {
        'assets/assets-data.js': assetsJs,
        'fotos/fotos.js': 'window.DELTA_FOTOS_FOLDER = {};',
        'fotos/fotos-embebidas.js': `window.DELTA_EMBEDDED_PHOTOS = ${JSON.stringify(embeddedObj)};`,
        'data.js': dataJs,
        'audio-engine.js': audioJs,
        'particles.js': partJs,
        'photo-store.js': storeJs,
        'app.js': appJs
      };
      docClone.querySelectorAll('script[src]').forEach((sc) => {
        const src = sc.getAttribute('src');
        if (inlineMap[src] !== undefined) {
          const newSc = document.createElement('script');
          newSc.textContent = inlineMap[src];
          sc.replaceWith(newSc);
        }
      });

      const finalHtml = '<!DOCTYPE html>\n' + docClone.outerHTML;
      this._triggerDownload(new Blob([finalHtml], { type: 'text/html' }), 'Delta_Awards_2026_Completo.html');
      return { mode: 'html' };
    } catch (_) {
      // En file:// el navegador bloquea fetch() local: exportamos fotos-embebidas.js
      this.exportEmbeddedJs();
      return { mode: 'js-fallback' };
    }
  }

  _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  _readAndOptimizeImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const rawUrl = reader.result;
        const img = new Image();
        img.onerror = () => resolve(rawUrl);
        img.onload = () => {
          const maxDim = 1280;
          if (img.width <= maxDim && img.height <= maxDim && file.size < 450 * 1024) {
            resolve(rawUrl);
            return;
          }
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mime, 0.9));
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }
}

window.deltaPhotos = new DeltaPhotoStore();
