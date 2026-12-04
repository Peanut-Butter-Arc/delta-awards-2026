// Controlador Principal de la Presentación — Delta Awards 2026
(function () {
  'use strict';

  const DATA = window.DELTA_DATA;
  const ASSETS = window.DELTA_ASSETS || {};
  const audio = window.deltaAudio;
  const fx = window.deltaParticles;
  const photos = window.deltaPhotos;

  const assetSrc = (key, fallback) => ASSETS[key] || fallback;

  // Lista de diapositivas: 0=Telón, 1=Intro Memphis, 2..17=16 Integrantes, 18=Muro, 19=Gracias
  const slides = [
    { type: 'curtain', label: 'Inicio' },
    { type: 'intro', label: 'Presentación' },
    ...DATA.members.map((m) => ({ type: 'member', member: m, label: m.shortName })),
    { type: 'wall', label: 'Muro de Ganadores' },
    { type: 'gracias', label: '¡¡Gracias!!' }
  ];

  const state = {
    slideIndex: 0,
    phase: 1, // 1=Suspenso, 2=Pista/Tensión, 3=Revelación Foto
    autoMode: false,
    projectorClean: false,
    autoTimers: [],
    finaleTimer: null,
    activeUploadTargetId: null
  };

  // Referencias DOM
  const stageEl = document.getElementById('stage');
  const overlayEl = document.getElementById('transition-overlay');
  const counterEl = document.getElementById('hud-slide-counter');
  const progressFillEl = document.getElementById('progress-fill');
  const phasePillsEl = document.getElementById('phase-pills');
  const btnPrev = document.getElementById('btn-prev');
  const btnPrimary = document.getElementById('btn-primary-action');
  const primaryText = document.getElementById('primary-action-text');
  const btnReplay = document.getElementById('btn-replay-suspense');
  const btnAuto = document.getElementById('btn-auto-mode');
  const autoLabel = document.getElementById('auto-state-label');
  const photoBadge = document.getElementById('photo-count-badge');
  const btnProjector = document.getElementById('btn-projector-mode');
  const btnRestoreHud = document.getElementById('hud-restore-pill');
  const audioMuteIco = document.getElementById('audio-mute-ico');

  // Input oculto reutilizable para subir foto individual desde un Polaroid
  const singlePhotoInput = document.createElement('input');
  singlePhotoInput.type = 'file';
  singlePhotoInput.accept = 'image/*';
  singlePhotoInput.hidden = true;
  document.body.appendChild(singlePhotoInput);

  singlePhotoInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const targetId = state.activeUploadTargetId;
    singlePhotoInput.value = '';
    if (!file || !targetId) return;
    await photos.setPhotoFromFile(targetId, file);
    showToast(`📸 Foto guardada para #${targetId}`);
    if (getCurrentSlide().type === 'member' || getCurrentSlide().type === 'wall') {
      refreshPhotoSlotsInStage();
    }
    if (!document.getElementById('photo-modal').classList.contains('hidden')) {
      renderPhotoManagerGrid();
    }
  });

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getCurrentSlide() {
    return slides[state.slideIndex];
  }

  function clearTimers() {
    for (const t of state.autoTimers) clearTimeout(t);
    state.autoTimers = [];
    if (state.finaleTimer) {
      clearInterval(state.finaleTimer);
      state.finaleTimer = null;
    }
  }

  // =========================================================
  // GENERADORES DE GRÁFICOS DE MARCA DELTA (SVG)
  // =========================================================
  function buildHeaderLogosHtml() {
    return `
      <div class="delta-slide-header">
        <div class="header-left">
          <img class="logo-robotica-img" src="${assetSrc('logoRobotica', 'assets/logo-robotica.png')}" alt="Robótica Anáhuac Querétaro">
        </div>
        <div class="header-center">
          <img class="logo-delta-img" src="${assetSrc('logoDelta', 'assets/logo-delta.png')}" alt="Delta Robótica">
        </div>
        <div class="header-right">
          <img class="logo-anahuac-img" src="${assetSrc('logoAnahuac', 'assets/logo-anahuac.png')}" alt="Anáhuac Querétaro">
        </div>
      </div>
    `;
  }

  function buildRibbonHtml() {
    const tileSet = `
      <svg class="ribbon-tile" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100" height="100" fill="#FF5A00"/>
        <path d="M0,25 L35,0 L45,15 L15,45 L55,20 L65,35 L20,75 L80,35 L95,55 L40,100 L10,100 L45,65 L0,90 Z" fill="#FF8533" opacity="0.72"/>
      </svg>
      <svg class="ribbon-tile" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100" height="100" fill="#F79B5C"/>
        <rect x="14" y="14" width="72" height="72" rx="18" fill="none" stroke="#FAD0AE" stroke-width="6"/>
        <rect x="30" y="30" width="40" height="40" rx="12" fill="none" stroke="#FAD0AE" stroke-width="6"/>
        <circle cx="50" cy="50" r="8" fill="#FAD0AE"/>
      </svg>
      <svg class="ribbon-tile" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100" height="100" fill="#8C5CD8"/>
        <circle cx="50" cy="0" r="32" fill="none" stroke="#B89BF0" stroke-width="7"/>
        <circle cx="50" cy="0" r="56" fill="none" stroke="#B89BF0" stroke-width="7"/>
        <circle cx="50" cy="0" r="80" fill="none" stroke="#B89BF0" stroke-width="7"/>
      </svg>
      <svg class="ribbon-tile" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100" height="100" fill="#C63A77"/>
        <g fill="#DC6D9D" opacity="0.85">
          <polygon points="50,100 0,30 15,15"/>
          <polygon points="50,100 28,0 45,0"/>
          <polygon points="50,100 62,0 80,0"/>
          <polygon points="50,100 92,18 100,38"/>
        </g>
      </svg>
      <svg class="ribbon-tile" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100" height="100" fill="#C69E2D"/>
        <circle cx="0" cy="100" r="36" fill="none" stroke="#DEC264" stroke-width="7"/>
        <circle cx="0" cy="100" r="62" fill="none" stroke="#DEC264" stroke-width="7"/>
        <circle cx="0" cy="100" r="88" fill="none" stroke="#DEC264" stroke-width="7"/>
      </svg>
    `;
    const repeated = tileSet.repeat(5);
    return `
      <div class="delta-bottom-ribbon" aria-hidden="true">
        <div class="ribbon-track">${repeated}</div>
        <div class="ribbon-track">${repeated}</div>
      </div>
    `;
  }

  function buildDarkDeltaBgHtml(animateClaws = false) {
    return `
      <div class="topo-bg" aria-hidden="true">
        <svg viewBox="0 0 1200 700" preserveAspectRatio="none">
          <g fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2">
            <path d="M-80,120 Q220,40 460,150 T960,110 T1280,180"/>
            <path d="M-80,210 Q260,120 510,240 T990,200 T1280,260"/>
            <path d="M-80,310 Q240,220 530,340 T1020,290 T1280,360"/>
            <path d="M-80,430 Q290,340 590,450 T1060,410 T1280,480"/>
            <path d="M-80,550 Q320,470 620,580 T1090,530 T1280,610"/>
            <ellipse cx="220" cy="180" rx="180" ry="85"/>
            <ellipse cx="220" cy="180" rx="110" ry="50"/>
            <ellipse cx="960" cy="520" rx="220" ry="110"/>
            <ellipse cx="960" cy="520" rx="135" ry="65"/>
          </g>
        </svg>
      </div>
      <div class="halftone-corner bl" aria-hidden="true"></div>
      <div class="halftone-corner tr" aria-hidden="true"></div>
      <svg class="claw-scars ${animateClaws ? 'animate-in' : ''}" viewBox="0 0 500 320" aria-hidden="true">
        <path d="M-20,65 Q180,20 340,-10 L355,16 Q175,65 -10,118 Z"/>
        <path d="M-20,145 Q210,85 415,15 L432,48 Q210,135 -10,202 Z"/>
        <path d="M-20,235 Q195,165 390,98 L405,128 Q200,208 -10,284 Z"/>
      </svg>
      <svg class="circuit-overlay" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <path class="circuit-line" d="M0,740 L160,740 L210,690 L380,690"/>
        <path class="circuit-line orange" d="M1440,180 L1240,180 L1180,240 L1020,240"/>
        <path class="circuit-line" d="M1440,780 L1210,780 L1150,720 L980,720"/>
        <circle cx="380" cy="690" r="6" fill="#9B7AD6"/>
        <circle cx="1020" cy="240" r="6" fill="#FF5500"/>
        <circle cx="980" cy="720" r="6" fill="#9B7AD6"/>
      </svg>
    `;
  }

  function buildMemphisSvgHtml() {
    return `
      <svg class="memphis-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="1600" height="900" fill="#7C45B8"/>
        <path d="M0,450 L740,450 Q700,820 360,900 L0,900 Z" fill="#B23A6F"/>
        <path d="M1600,0 L1600,450 L850,450 Q920,90 1320,0 Z" fill="#FF5E14"/>
        <g class="memphis-rays" opacity="0.24" fill="#E8D8FF">
          <polygon points="80,450 -100,80 -30,40"/>
          <polygon points="80,450 -30,220 35,175"/>
          <polygon points="80,450 20,350 90,320"/>
          <polygon points="80,450 20,550 90,580"/>
          <polygon points="80,450 -30,680 35,725"/>
          <polygon points="80,450 -100,820 -30,860"/>
        </g>
        <g class="memphis-waves" fill="none" stroke="#FFAE70" stroke-width="14" stroke-linecap="round" opacity="0.38">
          <path d="M1330,-20 C1400,110 1270,210 1360,340 C1430,440 1290,560 1380,690 C1440,780 1350,860 1400,940"/>
          <path d="M1410,-20 C1480,110 1350,210 1440,340 C1510,440 1370,560 1460,690 C1520,780 1430,860 1480,940"/>
          <path d="M1490,-20 C1560,110 1430,210 1520,340 C1590,440 1450,560 1540,690 C1600,780 1510,860 1560,940"/>
        </g>
        <g class="memphis-rings" fill="none" stroke="#9B7AD6" stroke-width="18" stroke-dasharray="160 28">
          <circle cx="800" cy="450" r="230"/>
          <circle cx="800" cy="450" r="295"/>
          <circle cx="800" cy="450" r="360"/>
        </g>
        <g class="memphis-rings-rev" fill="none" stroke="#B699EA" stroke-width="14" stroke-dasharray="110 38" opacity="0.72">
          <circle cx="800" cy="450" r="420"/>
          <circle cx="800" cy="450" r="485"/>
        </g>
      </svg>
    `;
  }

  function buildAwardIconSvg(theme) {
    const icons = {
      mvp: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 18h18v2H3v-2zm0-2L2 6l5 4 5-6 5 6 5-4-1 10H3z"/></svg>`,
      spirit: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
      allterrain: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5m7.43-2.53l2.11-1.65-2-3.46-2.49 1a7.44 7.44 0 0 0-1.69-.98L15 3h-4l-.36 2.88a7.44 7.44 0 0 0-1.69.98l-2.49-1-2 3.46 2.11 1.65a7.2 7.2 0 0 0 0 1.96l-2.11 1.65 2 3.46 2.49-1a7.44 7.44 0 0 0 1.69.98L11 21h4l.36-2.88a7.44 7.44 0 0 0 1.69-.98l2.49 1 2-3.46-2.11-1.65a7.2 7.2 0 0 0 0-1.96z"/></svg>`,
      comedy: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-3.5 7a1.5 1.5 0 1 1-1.5 1.5A1.5 1.5 0 0 1 8.5 9zm7 0a1.5 1.5 0 1 1-1.5 1.5A1.5 1.5 0 0 1 15.5 9zM12 18a5.5 5.5 0 0 1-5-3.2h10A5.5 5.5 0 0 1 12 18z"/></svg>`,
      social: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5C23 14.17 18.33 13 16 13z"/></svg>`,
      chaos: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"/></svg>`,
      spark: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 2v11h3v9l7-12h-4l4-8z"/></svg>`,
      influencer: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>`,
      rookie: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 7.4h7.6l-6.1 4.5 2.3 7.1L12 16.5 5.8 21l2.3-7.1L2 9.4h7.6z"/></svg>`,
      leader: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"/></svg>`,
      tenacious: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L2 9l10 13L22 9 12 2zm0 3.2L17.6 9 12 16.3 6.4 9 12 5.2z"/></svg>`,
      hype: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z"/></svg>`,
      astronaut: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C9 2 7 4.2 7 7c0 1.5.7 2.9 1.7 3.8C6.5 11.7 5 13.8 5 16.5V21h14v-4.5c0-2.7-1.5-4.8-3.7-5.7C16.3 9.9 17 8.5 17 7c0-2.8-2-5-5-5zm0 2.5c1.5 0 2.5 1.1 2.5 2.5S13.5 9.5 12 9.5 9.5 8.4 9.5 7 10.5 4.5 12 4.5z"/></svg>`,
      star: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>`
    };
    return icons[theme] || icons.star;
  }

  function highlightKeywordsHtml(text, keywords = [], animateWords = false) {
    const words = text.split(' ');
    const norm = (s) => s.toLowerCase().replace(/[.,¡!¿?()]/g, '');
    const kwTokens = new Set();
    keywords.forEach((phrase) => {
      phrase.split(' ').forEach((w) => {
        if (w.length > 2) kwTokens.add(norm(w));
      });
    });

    return words
      .map((word, idx) => {
        const isKw = kwTokens.has(norm(word));
        if (animateWords) {
          return `<span class="clue-word ${isKw ? 'kw' : ''}" style="animation-delay:${idx * 52}ms">${esc(word)}</span>`;
        }
        return `<span class="${isKw ? 'kw' : ''}">${esc(word)}</span>`;
      })
      .join(' ');
  }

  // =========================================================
  // EFECTOS DE TRANSICIÓN EN PANTALLA COMPLETA
  // =========================================================
  function triggerOverlay(classes = ['do-claws']) {
    overlayEl.className = '';
    void overlayEl.offsetWidth; // Reflow para reiniciar animación CSS
    classes.forEach((c) => overlayEl.classList.add(c));
    setTimeout(() => {
      overlayEl.className = '';
    }, 850);
  }

  // =========================================================
  // RENDERIZADO DE DIAPOSITIVAS
  // =========================================================
  function renderCurrentSlide(withTransition = false) {
    clearTimers();
    const slide = getCurrentSlide();
    document.body.className = document.body.classList.contains('projector-clean') ? 'projector-clean' : '';

    if (slide.type === 'curtain') {
      document.body.classList.add('mode-curtain');
      renderCurtain();
      fx.setAmbientMode('curtain');
    } else if (slide.type === 'intro') {
      renderMemphisIntro();
      fx.setAmbientMode('celebration');
    } else if (slide.type === 'member') {
      renderMemberSlide(slide.member, withTransition);
    } else if (slide.type === 'wall') {
      renderWallSlide();
      fx.setAmbientMode('celebration');
    } else if (slide.type === 'gracias') {
      renderGraciasSlide();
      fx.setAmbientMode('celebration');
    }

    updateHud();
  }

  function renderCurtain() {
    const count = photos.countLoaded();
    stageEl.innerHTML = `
      <section class="slide bg-dark-delta">
        ${buildDarkDeltaBgHtml(true)}
        <div class="curtain-content">
          <div class="curtain-logos-row">
            <img class="logo-robotica-img" src="${assetSrc('logoRobotica', 'assets/logo-robotica.png')}" alt="Robótica Anáhuac Querétaro">
            <img class="logo-delta-img" src="${assetSrc('logoDelta', 'assets/logo-delta.png')}" alt="Delta">
            <img class="logo-anahuac-img" src="${assetSrc('logoAnahuac', 'assets/logo-anahuac.png')}" alt="Anáhuac Querétaro">
          </div>

          <div class="curtain-title-wrap">
            <div class="curtain-kicker">ROBÓTICA ANÁHUAC QUERÉTARO PRESENTA</div>
            <h1 class="curtain-title">DELTA <span>AWARDS</span> 2026</h1>
          </div>

          <p class="curtain-sub">
            Ceremonia oficial de ganadores y reconocimientos del equipo Delta — con suspenso, música en vivo y revelación de cada integrante.
          </p>

          <div class="curtain-cta-row">
            <button id="curtain-start-btn" class="cta-mega-btn">
              <span>⚡ INICIAR CEREMONIA</span>
            </button>
            <button id="curtain-photos-btn" class="cta-secondary-btn">
              <span>📸 Preparar Fotos (<span id="curtain-photo-count">${count}</span>/16)</span>
            </button>
          </div>

          <div class="curtain-features">
            <span class="feat-chip">🎵 Música de Suspenso + Efectos</span>
            <span class="feat-chip">🦁 16 Integrantes con Polaroid 3D</span>
            <span class="feat-chip">✨ Confeti & Animaciones Delta</span>
            <span class="feat-chip">⌨️ Avanza con Espacio / Flechas / Clic</span>
          </div>
        </div>
      </section>
    `;

    document.getElementById('curtain-start-btn').addEventListener('click', () => {
      audio.init();
      audio.playIntroPowerUp();
      triggerOverlay(['do-claws', 'do-shockwave']);
      fx.burstConfetti(window.innerWidth * 0.5, window.innerHeight * 0.5, 90);
      goToSlide(1);
    });

    document.getElementById('curtain-photos-btn').addEventListener('click', () => {
      openModal('photo-modal');
    });
  }

  function renderMemphisIntro() {
    audio.stopSuspense();
    stageEl.innerHTML = `
      <section class="slide bg-memphis-delta">
        ${buildMemphisSvgHtml()}
        <div class="memphis-center-stage">
          <div class="curtain-logos-row" style="margin-bottom: 6px;">
            <img class="logo-delta-img" src="${assetSrc('logoDelta', 'assets/logo-delta.png')}" alt="Delta">
          </div>
          <div class="memphis-orange-card">
            <div class="slab-main">01 · Delta Awards 2026</div>
            <div class="slab-sub">Ganadores y reconocimientos del equipo Delta</div>
          </div>
          <div class="memphis-stats-row">
            <div class="memphis-stat-pill">🏆 16 Reconocimientos</div>
            <div class="memphis-stat-pill">🕵️ Modo Suspenso Activado</div>
            <div class="memphis-stat-pill">🦁 Orgullo Robótica Anáhuac</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderMemberSlide(member, animateEntry) {
    const phase = state.phase;
    if (phase === 1 || phase === 2) {
      renderMemberSuspense(member, phase, animateEntry);
    } else {
      renderMemberReveal(member);
    }
  }

  function renderMemberSuspense(member, phase, animateEntry) {
    const isTension = phase === 2;
    fx.setAmbientMode(isTension ? 'tension' : 'suspense');

    if (phase === 1) {
      audio.startSuspense(1);
      if (animateEntry) audio.playClawSlash();
    } else {
      audio.escalateSuspense();
      audio.playLaserLock();
      fx.burstSparks(window.innerWidth * 0.68, window.innerHeight * 0.5, 34, '#FF5500');
    }

    const clueBodyHtml = isTension
      ? `<div class="clue-text" id="clue-type-target">${highlightKeywordsHtml(member.description, member.keywords, true)}</div>`
      : `<div class="clue-locked-msg"><span class="lock-ico">🔒</span><span>Pista clasificada... Presiona <strong>Espacio</strong> o haz clic para revelar la pista del ganador</span></div>`;

    stageEl.innerHTML = `
      <section class="slide member-slide ${isTension ? 'phase-tension' : 'phase-suspense'}">
        ${buildDarkDeltaBgHtml(phase === 1)}
        <div class="suspense-stage">
          <div class="suspense-left">
            <div class="award-number-row">
              <span class="award-chip">${esc(member.badgeTag)}</span>
              <span class="audio-eq-pill">
                <span class="eq-bars"><span></span><span></span><span></span><span></span></span>
                <span>${isTension ? 'TENSIÓN MÁXIMA' : 'MÚSICA DE SUSPENSO'}</span>
              </span>
            </div>

            <div class="suspense-kicker">RECONOCIMIENTO OFICIAL · EQUIPO DELTA</div>
            <h1 class="suspense-award-title">${esc(member.award)}</h1>

            <div class="clue-box">
              <div class="clue-label">
                <span>${isTension ? '⚡ PISTA DESCLASIFICADA' : '🕵️ EXPEDIENTE DELTA'}</span>
              </div>
              ${clueBodyHtml}
            </div>

            <div class="suspense-question-banner" id="suspense-advance-banner" style="cursor:pointer;">
              <span>${isTension ? '🔥 ¿Ya sabes quién es? Haz clic o presiona Espacio para REVELAR SU FOTO' : '🥁 ¿Quién del equipo Delta se lleva este premio?'}</span>
            </div>
          </div>

          <div class="suspense-right">
            <div class="mystery-crate" id="mystery-crate-trigger" style="cursor:pointer;" title="Clic para avanzar">
              <img class="polaroid-lion-stamp" src="${assetSrc('logoLionHead', 'assets/logo-lion-head.png')}" alt="Delta León">
              <div class="mystery-inner">
                <div class="mystery-radar"></div>
                <div class="hazard-strip top">DELTA CLASSIFIED // TOP SECRET</div>
                <div class="mystery-qmark">?</div>
                <div class="mystery-status-tag">${isTension ? 'DESBLOQUEANDO 99%...' : 'IDENTIDAD OCULTA'}</div>
                <div class="hazard-strip bottom">NO ABRIR HASTA REVELAR</div>
                <div class="laser-scanner"></div>
              </div>
              <div class="mystery-caption">¿Quién será...?</div>
            </div>
          </div>
        </div>
      </section>
    `;

    // Sonido sutil de tipeo cuando aparecen las palabras en Fase 2
    if (isTension) {
      const wordCount = member.description.split(' ').length;
      for (let i = 0; i < Math.min(wordCount, 22); i++) {
        const t = setTimeout(() => {
          if (getCurrentSlide().type === 'member' && state.phase === 2) {
            audio.playTypeTick();
          }
        }, i * 55);
        state.autoTimers.push(t);
      }
    }

    // Clic sobre la caja misteriosa o banner avanza fase
    document.getElementById('mystery-crate-trigger').addEventListener('click', () => nextStep());
    document.getElementById('suspense-advance-banner').addEventListener('click', () => nextStep());

    // Modo Auto-Suspenso opcional
    if (state.autoMode) {
      if (phase === 1) {
        state.autoTimers.push(setTimeout(() => {
          if (getCurrentSlide().member?.id === member.id && state.phase === 1) nextStep();
        }, 3200));
      } else if (phase === 2) {
        state.autoTimers.push(setTimeout(() => {
          if (getCurrentSlide().member?.id === member.id && state.phase === 2) nextStep();
        }, 3800));
      }
    }
  }

  function renderMemberReveal(member) {
    fx.setAmbientMode('celebration');
    triggerOverlay(['do-flash', 'do-shockwave', 'do-claws']);
    audio.playRevealFanfare();

    // Explosión de confeti enfocada en la Polaroid y laterales
    setTimeout(() => {
      fx.burstConfetti(window.innerWidth * 0.7, window.innerHeight * 0.48, 150);
      if (member.fxTheme === 'spark' || member.fxTheme === 'chaos') {
        fx.burstSparks(window.innerWidth * 0.7, window.innerHeight * 0.45, 60, '#FF8800');
      }
    }, 80);

    const wordsHtml = member.name
      .split(' ')
      .map((w, idx) => {
        const isLast = idx >= member.name.split(' ').length - 2;
        return `<span class="name-word ${isLast ? 'highlight' : ''}" style="animation-delay:${120 + idx * 85}ms">${esc(w)}</span>`;
      })
      .join('');

    const extraThemeMarkup =
      member.fxTheme === 'influencer'
        ? `<div class="rec-overlay"><span class="rec-dot"></span> REC · DELTA CAM</div>`
        : '';

    const extraPolaroidOutside =
      member.fxTheme === 'astronaut'
        ? `<div class="orbit-moon" aria-hidden="true">🌙✨</div>`
        : '';

    stageEl.innerHTML = `
      <section class="slide member-slide phase-reveal screen-shake theme-fx-${esc(member.fxTheme)}">
        <div class="reveal-bg-halo" aria-hidden="true">
          <svg class="reveal-ring-deco" viewBox="0 0 500 500">
            <circle cx="250" cy="250" r="220" fill="none" stroke="#7C45B8" stroke-width="18" stroke-dasharray="90 25"/>
            <circle cx="250" cy="250" r="165" fill="none" stroke="#FF5500" stroke-width="12" stroke-dasharray="60 30"/>
            <circle cx="250" cy="250" r="110" fill="none" stroke="#B23A6F" stroke-width="8"/>
          </svg>
        </div>

        ${buildHeaderLogosHtml()}

        <div class="reveal-stage">
          <div class="reveal-left">
            <div class="reveal-award-pill">
              <span class="reveal-theme-icon">${buildAwardIconSvg(member.fxTheme)}</span>
              <span>${esc(member.badgeTag)}</span>
            </div>

            <h1 class="reveal-winner-name">${wordsHtml}</h1>
            <div class="reveal-underline"></div>

            <div class="reveal-award-headline">🏆 ${esc(member.award)}</div>

            <div class="reveal-desc-card">
              <p>${highlightKeywordsHtml(member.description, member.keywords, false)}</p>
            </div>

            <div class="reveal-footer-meta">
              <span class="meta-tag">🦁 Equipo Delta 2026</span>
              <span>Robótica Anáhuac Querétaro</span>
            </div>
          </div>

          <div class="reveal-right">
            <div class="polaroid-3d-wrap">
              ${extraPolaroidOutside}
              <div class="delta-polaroid">
                <img class="polaroid-lion-stamp" src="${assetSrc('logoLionHead', 'assets/logo-lion-head.png')}" alt="Delta León">
                <div class="polaroid-deco deco-badge-float" aria-hidden="true">
                  ${buildAwardIconSvg(member.fxTheme)}
                </div>

                <div class="polaroid-photo-slot" id="active-polaroid-slot" data-member-id="${esc(member.id)}" title="Clic o arrastra aquí la foto de ${esc(member.shortName)}">
                  ${extraThemeMarkup}
                  ${buildPolaroidInnerHtml(member)}
                  <div class="polaroid-sheen"></div>
                  <button type="button" class="polaroid-upload-pill">📷 Cambiar foto</button>
                </div>

                <div class="polaroid-caption">${esc(member.polaroidCaption)}</div>
              </div>
            </div>
          </div>
        </div>

        ${buildRibbonHtml()}
      </section>
    `;

    bindPolaroidSlotInteractions(document.getElementById('active-polaroid-slot'), member.id);
  }

  function buildPolaroidInnerHtml(member) {
    const rec = photos.get(member.id);
    if (rec && rec.dataUrl) {
      const scale = (rec.zoom || 100) / 100;
      return `
        <img
          class="polaroid-img"
          src="${esc(rec.dataUrl)}"
          alt="Foto de ${esc(member.name)}"
          style="object-position: ${rec.posX ?? 50}% ${rec.posY ?? 30}%; transform: scale(${scale});"
        >
      `;
    }
    return `
      <div class="photo-placeholder">
        <div class="placeholder-avatar">${esc(member.initials)}</div>
        <div class="placeholder-label">ESPACIO PARA FOTO</div>
        <div class="photo-edit-hint">📷 Clic o arrastra la foto aquí</div>
      </div>
    `;
  }

  function refreshPhotoSlotsInStage() {
    const slide = getCurrentSlide();
    if (slide.type === 'member' && state.phase === 3) {
      const slot = document.getElementById('active-polaroid-slot');
      if (slot) {
        const extraRec =
          slide.member.fxTheme === 'influencer'
            ? `<div class="rec-overlay"><span class="rec-dot"></span> REC · DELTA CAM</div>`
            : '';
        slot.innerHTML = `
          ${extraRec}
          ${buildPolaroidInnerHtml(slide.member)}
          <div class="polaroid-sheen"></div>
          <button type="button" class="polaroid-upload-pill">📷 Cambiar foto</button>
        `;
        bindPolaroidSlotInteractions(slot, slide.member.id);
      }
    } else if (slide.type === 'wall') {
      renderWallSlide();
    }
  }

  function bindPolaroidSlotInteractions(slotEl, memberId) {
    if (!slotEl) return;
    slotEl.addEventListener('click', (e) => {
      e.stopPropagation();
      state.activeUploadTargetId = memberId;
      singlePhotoInput.click();
    });
    slotEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      slotEl.classList.add('drag-over');
    });
    slotEl.addEventListener('dragleave', () => {
      slotEl.classList.remove('drag-over');
    });
    slotEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      slotEl.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/')) {
        await photos.setPhotoFromFile(memberId, file);
        fx.burstSparks(window.innerWidth * 0.7, window.innerHeight * 0.5, 40, '#FF5500');
        showToast(`📸 Foto actualizada para #${memberId}`);
        refreshPhotoSlotsInStage();
      }
    });
  }

  function renderWallSlide() {
    audio.stopSuspense();
    const cardsHtml = DATA.members
      .map((m, idx) => {
        const rec = photos.get(m.id);
        const media = rec?.dataUrl
          ? `<img src="${esc(rec.dataUrl)}" alt="${esc(m.name)}" style="object-position:${rec.posX ?? 50}% ${rec.posY ?? 30}%;">`
          : `<span class="wall-mini-initials">${esc(m.initials)}</span>`;
        return `
          <div class="wall-mini-card" data-jump-member="${idx}" style="animation-delay:${idx * 45}ms" title="Clic para ver a ${esc(m.name)}">
            <div class="wall-mini-photo">${media}</div>
            <div class="wall-mini-name">${esc(m.shortName)}</div>
            <div class="wall-mini-award">${esc(m.polaroidCaption)}</div>
          </div>
        `;
      })
      .join('');

    stageEl.innerHTML = `
      <section class="slide wall-slide">
        ${buildHeaderLogosHtml()}
        <div class="wall-stage">
          <div class="wall-title-row">
            <h2>🏆 Muro de Ganadores — Delta Awards 2026</h2>
            <span>Clic en cualquier integrante para repetir su revelación</span>
          </div>
          <div class="wall-grid">${cardsHtml}</div>
        </div>
        ${buildRibbonHtml()}
      </section>
    `;

    stageEl.querySelectorAll('[data-jump-member]').forEach((card) => {
      card.addEventListener('click', () => {
        const mIdx = Number(card.getAttribute('data-jump-member'));
        goToSlide(2 + mIdx, 1);
      });
    });
  }

  function renderGraciasSlide() {
    audio.stopSuspense();
    audio.playRevealFanfare();
    fx.burstConfetti(window.innerWidth * 0.35, window.innerHeight * 0.45, 130);

    stageEl.innerHTML = `
      <section class="slide gracias-slide">
        ${buildHeaderLogosHtml()}
        <div class="gracias-stage">
          <div class="gracias-left">
            <div>
              <h1 class="gracias-headline">¡¡Gracias!!</h1>
              <div class="gracias-sub">DELTA AWARDS 2026 · ORGULLO ANÁHUAC</div>
            </div>
            <div class="gracias-uni-logos">
              <img src="${assetSrc('logoIngenierias', 'assets/logo-ingenierias.png')}" alt="División de Ingenierías">
              <img src="${assetSrc('logoMecatronica', 'assets/logo-mecatronica.png')}" alt="Ingeniería Mecatrónica">
            </div>
          </div>
          <div class="gracias-right">
            <div class="team-photo-frame">
              <img src="${assetSrc('fotoEquipo', 'assets/foto-equipo-delta.jpg')}" alt="Equipo Delta Robótica Anáhuac Querétaro">
            </div>
          </div>
        </div>
        ${buildRibbonHtml()}
      </section>
    `;

    // Fuegos artificiales suaves cada 2.2s en la diapositiva final
    state.finaleTimer = setInterval(() => {
      if (getCurrentSlide().type !== 'gracias') return;
      const x = window.innerWidth * (0.2 + Math.random() * 0.6);
      const y = window.innerHeight * (0.2 + Math.random() * 0.4);
      fx.burstFirework(x, y);
      audio.playFinaleFirework();
    }, 2400);
  }

  // =========================================================
  // NAVEGACIÓN Y CHOREOGRAPHY ENGINE
  // =========================================================
  function goToSlide(index, startPhase = 1) {
    const clamped = Math.max(0, Math.min(slides.length - 1, index));
    if (clamped !== state.slideIndex) {
      audio.playTransitionWhoosh();
    }
    state.slideIndex = clamped;
    state.phase = startPhase;
    renderCurrentSlide(true);
  }

  function nextStep() {
    audio.init();
    const slide = getCurrentSlide();

    if (slide.type === 'curtain') {
      audio.playIntroPowerUp();
      triggerOverlay(['do-claws', 'do-shockwave']);
      fx.burstConfetti(window.innerWidth * 0.5, window.innerHeight * 0.5, 90);
      goToSlide(1);
      return;
    }

    if (slide.type === 'member') {
      if (state.phase === 1) {
        state.phase = 2;
        renderMemberSlide(slide.member, false);
        updateHud();
        return;
      }
      if (state.phase === 2) {
        state.phase = 3;
        renderMemberSlide(slide.member, false);
        updateHud();
        return;
      }
    }

    if (state.slideIndex < slides.length - 1) {
      if (slides[state.slideIndex + 1].type === 'member') {
        triggerOverlay(['do-memphis']);
      }
      goToSlide(state.slideIndex + 1, 1);
    }
  }

  function prevStep() {
    audio.init();
    const slide = getCurrentSlide();
    if (slide.type === 'member' && state.phase > 1) {
      state.phase--;
      renderMemberSlide(slide.member, false);
      updateHud();
      return;
    }
    if (state.slideIndex > 0) {
      const prevIdx = state.slideIndex - 1;
      const prevIsMember = slides[prevIdx].type === 'member';
      goToSlide(prevIdx, prevIsMember ? 3 : 1);
    }
  }

  function replayCurrentSuspense() {
    const slide = getCurrentSlide();
    if (slide.type !== 'member') return;
    triggerOverlay(['do-claws']);
    state.phase = 1;
    renderMemberSlide(slide.member, true);
    updateHud();
  }

  // =========================================================
  // ACTUALIZACIÓN DEL HUD
  // =========================================================
  function updateHud() {
    const slide = getCurrentSlide();
    const total = slides.length - 1;
    if (slide.type === 'curtain') {
      counterEl.textContent = 'INICIO';
    } else if (slide.type === 'member' && state.phase < 3) {
      counterEl.textContent = `${String(state.slideIndex).padStart(2, '0')} / ${total} · MISTERIO #${slide.member.id}`;
    } else {
      counterEl.textContent = `${String(state.slideIndex).padStart(2, '0')} / ${total} · ${slide.label.toUpperCase()}`;
    }

    const pct = (state.slideIndex / total) * 100;
    progressFillEl.style.width = `${pct}%`;

    btnPrev.disabled = state.slideIndex === 0;

    if (slide.type === 'member') {
      phasePillsEl.classList.remove('hidden');
      phasePillsEl.querySelectorAll('.phase-dot').forEach((dot) => {
        const p = Number(dot.getAttribute('data-phase'));
        dot.classList.toggle('active', p === state.phase);
        dot.classList.toggle('done', p < state.phase);
      });
      btnReplay.classList.remove('hidden');

      if (state.phase === 1) primaryText.textContent = '🔍 MOSTRAR PISTA';
      else if (state.phase === 2) primaryText.textContent = '⚡ ¡REVELAR FOTO!';
      else primaryText.textContent = 'SIGUIENTE INTEGRANTE';
    } else {
      phasePillsEl.classList.add('hidden');
      btnReplay.classList.add('hidden');

      if (slide.type === 'curtain') primaryText.textContent = 'INICIAR CEREMONIA';
      else if (slide.type === 'intro') primaryText.textContent = 'COMENZAR PREMIACIÓN';
      else if (slide.type === 'wall') primaryText.textContent = 'CIERRE FINAL';
      else primaryText.textContent = 'VOLVER AL INICIO';
    }

    if (slide.type === 'gracias') {
      btnPrimary.onclick = () => goToSlide(0);
    } else {
      btnPrimary.onclick = () => nextStep();
    }

    const loaded = photos.countLoaded();
    photoBadge.textContent = `${loaded}/16`;
    const curtainCount = document.getElementById('curtain-photo-count');
    if (curtainCount) curtainCount.textContent = String(loaded);
  }

  // =========================================================
  // MODALES: FOTOS, AUDIO, ÍNDICE Y AYUDA
  // =========================================================
  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
    if (id === 'photo-modal') renderPhotoManagerGrid();
    if (id === 'grid-modal') renderIndexGrid();
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
  }

  function renderPhotoManagerGrid() {
    const grid = document.getElementById('photo-grid');
    grid.innerHTML = DATA.members
      .map((m) => {
        const rec = photos.get(m.id);
        const has = Boolean(rec?.dataUrl);
        return `
          <div class="pm-card" data-pm-id="${esc(m.id)}">
            <div class="pm-drop ${has ? 'has-photo' : ''}" data-pm-drop="${esc(m.id)}" title="Clic o arrastra la foto de ${esc(m.name)}">
              ${
                has
                  ? `<img src="${esc(rec.dataUrl)}" alt="${esc(m.name)}" style="object-position:${rec.posX ?? 50}% ${rec.posY ?? 30}%; transform:scale(${(rec.zoom ?? 100) / 100});">`
                  : `<div class="pm-drop-empty"><strong>${esc(m.initials)}</strong>Arrastra o haz clic para subir foto</div>`
              }
            </div>
            <div class="pm-meta">
              <div>
                <div class="pm-name">${esc(m.id)}. ${esc(m.name)}</div>
                <div class="pm-award">${esc(m.award)}</div>
              </div>
              <span class="pm-badge ${has ? 'ok' : ''}">${has ? '✅ Lista' : 'Vacía'}</span>
            </div>
            ${
              has
                ? `
              <div class="pm-controls">
                <div class="pm-slider-row">
                  <span>Altura</span>
                  <input type="range" min="0" max="100" value="${rec.posY ?? 30}" data-pos-y="${esc(m.id)}">
                </div>
                <div class="pm-slider-row">
                  <span>Zoom</span>
                  <input type="range" min="100" max="180" value="${rec.zoom ?? 100}" data-zoom="${esc(m.id)}">
                </div>
                <div class="pm-actions-row">
                  <button type="button" class="mini-btn" data-pm-pick="${esc(m.id)}">Cambiar</button>
                  <button type="button" class="mini-btn" data-pm-jump="${esc(m.id)}">Ir a slide</button>
                  <button type="button" class="mini-btn danger" data-pm-del="${esc(m.id)}">Quitar</button>
                </div>
              </div>
            `
                : `
              <div class="pm-actions-row">
                <button type="button" class="mini-btn" data-pm-pick="${esc(m.id)}">📷 Elegir foto</button>
                <button type="button" class="mini-btn" data-pm-jump="${esc(m.id)}">Ver slide</button>
              </div>
            `
            }
          </div>
        `;
      })
      .join('');

    // Listeners de cada tarjeta
    grid.querySelectorAll('[data-pm-drop]').forEach((drop) => {
      const id = drop.getAttribute('data-pm-drop');
      const card = drop.closest('.pm-card');
      drop.addEventListener('click', () => {
        state.activeUploadTargetId = id;
        singlePhotoInput.click();
      });
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', async (e) => {
        e.preventDefault();
        card.classList.remove('drag-over');
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith('image/')) {
          await photos.setPhotoFromFile(id, file);
          renderPhotoManagerGrid();
          refreshPhotoSlotsInStage();
          showToast(`📸 Foto guardada para #${id}`);
        }
      });
    });

    grid.querySelectorAll('[data-pm-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeUploadTargetId = btn.getAttribute('data-pm-pick');
        singlePhotoInput.click();
      });
    });

    grid.querySelectorAll('[data-pm-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-pm-del');
        await photos.remove(id);
        renderPhotoManagerGrid();
        refreshPhotoSlotsInStage();
      });
    });

    grid.querySelectorAll('[data-pm-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pm-jump');
        const idx = DATA.members.findIndex((m) => m.id === id);
        if (idx >= 0) {
          closeModal('photo-modal');
          goToSlide(2 + idx, 3);
        }
      });
    });

    grid.querySelectorAll('[data-pos-y]').forEach((slider) => {
      slider.addEventListener('input', async (e) => {
        const id = slider.getAttribute('data-pos-y');
        const val = Number(e.target.value);
        await photos.updateFraming(id, { posY: val });
        const img = slider.closest('.pm-card').querySelector('.pm-drop img');
        if (img) img.style.objectPosition = `50% ${val}%`;
        refreshPhotoSlotsInStage();
      });
    });

    grid.querySelectorAll('[data-zoom]').forEach((slider) => {
      slider.addEventListener('input', async (e) => {
        const id = slider.getAttribute('data-zoom');
        const val = Number(e.target.value);
        await photos.updateFraming(id, { zoom: val });
        const img = slider.closest('.pm-card').querySelector('.pm-drop img');
        if (img) img.style.transform = `scale(${val / 100})`;
        refreshPhotoSlotsInStage();
      });
    });
  }

  function renderIndexGrid() {
    const grid = document.getElementById('slide-index-grid');
    grid.innerHTML = slides
      .map((s, idx) => {
        const sub =
          s.type === 'member'
            ? `${s.member.award} ${photos.get(s.member.id) ? '· 📸' : '· ⬜'}`
            : s.type === 'curtain'
            ? 'Pantalla de arranque'
            : s.type === 'intro'
            ? 'Portada Delta Awards'
            : s.type === 'wall'
            ? '16 Polaroids juntos'
            : 'Cierre y foto grupal';
        return `
          <button type="button" class="index-tile ${idx === state.slideIndex ? 'current' : ''}" data-idx="${idx}">
            <span class="index-num">${idx === 0 ? 'INICIO' : `DIAPOSITIVA ${String(idx).padStart(2, '0')}`}</span>
            <span class="index-title">${esc(s.label)}</span>
            <span class="index-sub">${esc(sub)}</span>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-idx]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const idx = Number(tile.getAttribute('data-idx'));
        closeModal('grid-modal');
        goToSlide(idx, 1);
      });
    });
  }

  // =========================================================
  // TOAST DE CONFIRMACIÓN DISCRETO
  // =========================================================
  function showToast(msg) {
    let el = document.getElementById('delta-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'delta-toast';
      el.style.cssText =
        'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:130;background:#1d152b;color:#fff;border:2px solid #FF5500;padding:10px 20px;border-radius:999px;font-weight:800;font-size:0.84rem;box-shadow:0 12px 32px rgba(0,0,0,0.45);transition:opacity .3s ease;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      el.style.opacity = '0';
    }, 3000);
  }

  // =========================================================
  // INICIALIZACIÓN DE EVENTOS DEL HUD, TECLADO Y AUDIO
  // =========================================================
  function toggleProjectorMode() {
    state.projectorClean = !state.projectorClean;
    document.body.classList.toggle('projector-clean', state.projectorClean);
    btnRestoreHud.classList.toggle('hidden', !state.projectorClean);
  }

  function toggleAutoMode() {
    state.autoMode = !state.autoMode;
    autoLabel.textContent = state.autoMode ? 'ON' : 'OFF';
    btnAuto.classList.toggle('active', state.autoMode);
    showToast(state.autoMode ? '🤖 Modo Auto-Suspenso ACTIVADO' : '⚡ Modo Manual ACTIVADO');
  }

  function bindGlobalEvents() {
    btnPrev.addEventListener('click', () => prevStep());
    btnReplay.addEventListener('click', () => replayCurrentSuspense());
    btnAuto.addEventListener('click', () => toggleAutoMode());
    btnProjector.addEventListener('click', () => toggleProjectorMode());
    btnRestoreHud.addEventListener('click', () => toggleProjectorMode());

    document.getElementById('btn-open-photos').addEventListener('click', () => openModal('photo-modal'));
    document.getElementById('btn-open-audio').addEventListener('click', () => openModal('audio-modal'));
    document.getElementById('btn-open-grid').addEventListener('click', () => openModal('grid-modal'));
    document.getElementById('btn-open-help').addEventListener('click', () => openModal('help-modal'));

    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close')));
    });

    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.add('hidden');
      });
    });

    // Controles del Gestor de Fotos
    document.getElementById('batch-photo-input').addEventListener('change', async (e) => {
      if (!e.target.files?.length) return;
      const matched = await photos.importBatch(e.target.files, DATA.members);
      e.target.value = '';
      renderPhotoManagerGrid();
      refreshPhotoSlotsInStage();
      showToast(`✅ Se cargaron ${matched} foto(s)`);
    });

    document.getElementById('btn-export-html').addEventListener('click', async () => {
      const res = await photos.exportPortableHtml();
      if (res.mode === 'html') {
        showToast('📦 Descargado Delta_Awards_2026_Completo.html con fotos incluidas');
      } else {
        showToast('📦 Descargado fotos-embebidas.js — guárdalo dentro de fotos/');
      }
    });

    document.getElementById('btn-export-json').addEventListener('click', () => {
      photos.exportJSON();
      showToast('💾 Respaldo JSON descargado');
    });

    document.getElementById('import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const n = await photos.importJSON(file);
      renderPhotoManagerGrid();
      refreshPhotoSlotsInStage();
      showToast(`📥 Restauradas ${n} fotos desde respaldo`);
    });

    document.getElementById('btn-clear-photos').addEventListener('click', async () => {
      await photos.clearAll();
      renderPhotoManagerGrid();
      refreshPhotoSlotsInStage();
      showToast('🗑️ Espacios de fotos limpiados');
    });

    // Controles del Modal de Audio
    const volSlider = document.getElementById('vol-master');
    const volVal = document.getElementById('vol-master-val');
    volSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      volVal.textContent = `${v}%`;
      audio.setVolume(v / 100);
    });

    document.getElementById('chk-music').addEventListener('change', (e) => {
      audio.setMusicEnabled(e.target.checked);
    });
    document.getElementById('chk-sfx').addEventListener('change', (e) => {
      audio.setSfxEnabled(e.target.checked);
    });

    document.getElementById('test-suspense').addEventListener('click', () => audio.startSuspense(1));
    document.getElementById('test-riser').addEventListener('click', () => audio.escalateSuspense());
    document.getElementById('test-reveal').addEventListener('click', () => audio.playRevealFanfare());
    document.getElementById('test-stop').addEventListener('click', () => audio.stopSuspense());

    const customSus = document.getElementById('custom-suspense-file');
    const customSusName = document.getElementById('custom-suspense-name');
    const clearSus = document.getElementById('clear-custom-suspense');
    customSus.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      audio.setCustomTrack('suspense', URL.createObjectURL(f));
      customSusName.textContent = f.name;
      clearSus.classList.remove('hidden');
    });
    clearSus.addEventListener('click', () => {
      audio.setCustomTrack('suspense', null);
      customSus.value = '';
      customSusName.textContent = 'Sintetizador Pro (Integrado)';
      clearSus.classList.add('hidden');
    });

    const customRev = document.getElementById('custom-reveal-file');
    const customRevName = document.getElementById('custom-reveal-name');
    const clearRev = document.getElementById('clear-custom-reveal');
    customRev.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      audio.setCustomTrack('reveal', URL.createObjectURL(f));
      customRevName.textContent = f.name;
      clearRev.classList.remove('hidden');
    });
    clearRev.addEventListener('click', () => {
      audio.setCustomTrack('reveal', null);
      customRev.value = '';
      customRevName.textContent = 'Fanfarria Delta (Integrada)';
      clearRev.classList.add('hidden');
    });

    // Atajos de teclado
    window.addEventListener('keydown', (e) => {
      const modalOpen = Array.from(document.querySelectorAll('.modal-backdrop')).some(
        (m) => !m.classList.contains('hidden')
      );
      if (e.key === 'Escape') {
        if (modalOpen) closeAllModals();
        else if (state.projectorClean) toggleProjectorMode();
        return;
      }
      if (modalOpen) return;

      if (e.code === 'Space' || e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        nextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevStep();
      } else if (e.key === 'r' || e.key === 'R') {
        replayCurrentSuspense();
      } else if (e.key === 'f' || e.key === 'F') {
        openModal('photo-modal');
      } else if (e.key === 'a' || e.key === 'A') {
        toggleAutoMode();
      } else if (e.key === 'h' || e.key === 'H') {
        toggleProjectorMode();
      } else if (e.key === 'g' || e.key === 'G') {
        openModal('grid-modal');
      } else if (e.key === 's' || e.key === 'S') {
        openModal('audio-modal');
      } else if (e.key === 'm' || e.key === 'M') {
        const isMuted = audio.toggleMute();
        audioMuteIco.textContent = isMuted ? '🔇' : '🔊';
        showToast(isMuted ? '🔇 Audio silenciado' : '🔊 Audio activo');
      } else if (e.key === '?') {
        openModal('help-modal');
      }
    });

    photos.subscribe(() => {
      updateHud();
    });
  }

  // Arranque
  async function boot() {
    await photos.init();
    bindGlobalEvents();
    renderCurrentSlide(false);
  }

  boot();
})();
