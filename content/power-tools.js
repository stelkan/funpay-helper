(() => {
  'use strict';

  const SOUND_PACKS = [
    { id: 'chime', label: 'Колокольчик (мягкий)' },
    { id: 'crystal', label: 'Кристалл (чистый)' },
    { id: 'drop', label: 'Капля (вода)' },
    { id: 'retro', label: 'Ретро (8-bit)' },
    { id: 'cash', label: 'Касса / Монеты (заказ)' },
    { id: 'none', label: 'Без звука' }
  ];

  const AMBIENT_MODES = [
    { id: 'none', label: 'Выключено' },
    { id: 'snow', label: '❄ Снег' },
    { id: 'sakura', label: '🌸 Лепестки сакуры' },
    { id: 'sparks', label: '✨ Искры' }
  ];

  const EXT_VER = (() => {
    try { return chrome.runtime?.getManifest?.()?.version || '3.2.3'; } catch (_) { return '3.2.3'; }
  })();

  let latestSettings = null;
  let latestCallbacks = {};
  let audioCtx = null;
  let activeCustomAudio = null;
  let customSoundsCache = { message: null, order: null };
  let customSoundsLoaded = false;

  async function ensureCustomSounds() {
    if (customSoundsLoaded) return customSoundsCache;
    try {
      const data = await chrome.storage.local.get('fphCustomSounds');
      if (data?.fphCustomSounds && typeof data.fphCustomSounds === 'object') {
        customSoundsCache = {
          message: data.fphCustomSounds.message || null,
          order: data.fphCustomSounds.order || null
        };
      }
    } catch (_) {}
    customSoundsLoaded = true;
    return customSoundsCache;
  }

  function getCustomSounds() {
    return customSoundsCache;
  }

  async function saveCustomSound(slot, name, dataUrl) {
    await ensureCustomSounds();
    const key = slot === 'order' ? 'order' : 'message';
    customSoundsCache = {
      ...customSoundsCache,
      [key]: dataUrl ? { name: String(name || 'custom-audio'), dataUrl } : null
    };
    await chrome.storage.local.set({ fphCustomSounds: customSoundsCache });
    return customSoundsCache;
  }

  async function deleteCustomSound(slot) {
    return saveCustomSound(slot, '', null);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.fphCustomSounds?.newValue) {
      const nv = changes.fphCustomSounds.newValue;
      customSoundsCache = {
        message: nv.message || null,
        order: nv.order || null
      };
      customSoundsLoaded = true;
    }
  });

  // Ambient canvas state
  let ambientMode = 'none';
  let ambientRaf = null;
  let ambientCanvas = null;
  let ambientParticles = [];
  let ambientResizeBound = false;

  // Command Palette state
  let cmdkOpen = false;
  let cmdkSelected = 0;
  let cmdkItems = [];
  let keyListenerBound = false;

  // Hub modal state
  let hubActiveTab = 'quick';
  let hubSearchQuery = '';

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj || {}));
  }

  function saveSettingsPatch(mutator, toastMsg) {
    if (!latestSettings) return;
    const next = clone(latestSettings);
    mutator(next);
    latestSettings = next;
    try {
      if (typeof latestCallbacks.saveSettings === 'function') {
        latestCallbacks.saveSettings(next);
      } else {
        chrome.storage.local.set({ fphSettings: next });
      }
    } catch (_) {}
    if (toastMsg) latestCallbacks.showToast?.(toastMsg, 'success');
  }

  /* ===================== 1. WebAudio 6-Sound Synth ===================== */

  function getAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(ctx, freq, startOffset, duration, type = 'sine', gainPeak = 0.08, endFreq = null) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const t0 = ctx.currentTime + startOffset;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  async function playCustomSound(preset = 'chime', kind = 'message', volumeOverride = null) {
    if (!preset || preset === 'none') return;
    const vol = Math.min(
      1,
      Math.max(0.05, Number(volumeOverride ?? latestSettings?.notifications?.soundVolume ?? 0.8))
    );

    if (preset === 'custom') {
      try {
        await ensureCustomSounds();
        const slot = kind === 'order' ? 'order' : 'message';
        const entry = customSoundsCache[slot] || customSoundsCache.message || customSoundsCache.order;
        if (!entry?.dataUrl) return;
        if (activeCustomAudio) {
          try {
            activeCustomAudio.pause();
            activeCustomAudio.currentTime = 0;
          } catch (_) {}
        }
        const audio = new Audio(entry.dataUrl);
        audio.volume = vol;
        activeCustomAudio = audio;
        audio.play().catch(() => {});
      } catch (_) {}
      return;
    }

    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const g = (base) => Math.max(0.005, base * vol);
      if (preset === 'chime') {
        playTone(ctx, 784, 0, 0.18, 'sine', g(0.10));
        playTone(ctx, 1046.5, 0.09, 0.24, 'sine', g(0.09));
      } else if (preset === 'crystal') {
        playTone(ctx, 1174.66, 0, 0.22, 'triangle', g(0.09));
        playTone(ctx, 1567.98, 0.07, 0.26, 'sine', g(0.075));
        playTone(ctx, 2093.0, 0.14, 0.34, 'sine', g(0.055));
      } else if (preset === 'drop') {
        playTone(ctx, 980, 0, 0.11, 'sine', g(0.11), 440);
        playTone(ctx, 640, 0.09, 0.15, 'sine', g(0.075), 920);
      } else if (preset === 'retro') {
        playTone(ctx, 523.25, 0, 0.07, 'square', g(0.05));
        playTone(ctx, 659.25, 0.07, 0.07, 'square', g(0.05));
        playTone(ctx, 783.99, 0.14, 0.11, 'square', g(0.05));
      } else if (preset === 'cash') {
        playTone(ctx, 1318.5, 0, 0.12, 'triangle', g(0.11));
        playTone(ctx, 1975.5, 0.08, 0.22, 'sine', g(0.10));
        playTone(ctx, 2637.0, 0.15, 0.30, 'sine', g(0.07));
      }
    } catch (_) {}
  }

  /* ===================== 2. Privacy / Streamer Mode ===================== */

  function applyPrivacyMode(enabled) {
    const on = Boolean(enabled);
    document.documentElement.classList.toggle('fph-privacy', on);
    try {
      localStorage.setItem('fph-privacy', on ? '1' : '0');
    } catch (_) {}
    const btn = document.querySelector('.fph-nav-privacy-btn');
    if (btn) {
      btn.classList.toggle('is-active', on);
      btn.textContent = on ? '🙈' : '👁';
      btn.title = on
        ? 'Режим приватности ВКЛ (Alt+P) — наведите на скрытый текст, чтобы увидеть'
        : 'Режим приватности / стримера (Alt+P)';
    }
  }

  function togglePrivacyMode() {
    const nextVal = !document.documentElement.classList.contains('fph-privacy');
    applyPrivacyMode(nextVal);
    saveSettingsPatch(
      (s) => {
        if (!s.theme) s.theme = {};
        s.theme.privacyMode = nextVal;
      },
      nextVal ? 'Режим приватности включён (наведение открывает текст)' : 'Режим приватности выключен'
    );
  }

  /* ===================== 3. Live Ambient Canvas FX ===================== */

  function spawnParticle(mode, w, h, randomY = false) {
    if (mode === 'sparks') {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : h + 12,
        r: 1.4 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 0.7,
        vy: -(0.5 + Math.random() * 1.1),
        a: 0.3 + Math.random() * 0.55,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.04
      };
    }
    if (mode === 'sakura') {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : -14,
        r: 4 + Math.random() * 4,
        vx: -0.5 - Math.random() * 0.8,
        vy: 0.65 + Math.random() * 0.9,
        a: 0.35 + Math.random() * 0.45,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.045,
        phase: Math.random() * Math.PI * 2
      };
    }
    // snow
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -10,
      r: 1.5 + Math.random() * 2.8,
      vx: (Math.random() - 0.5) * 0.45,
      vy: 0.55 + Math.random() * 0.95,
      a: 0.28 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2
    };
  }

  function stopAmbient() {
    if (ambientRaf) {
      cancelAnimationFrame(ambientRaf);
      ambientRaf = null;
    }
    ambientCanvas?.remove();
    ambientCanvas = null;
    ambientParticles = [];
  }

  function applyAmbientEffect(mode) {
    const cleanMode = AMBIENT_MODES.some((m) => m.id === mode) ? mode : 'none';
    if (cleanMode === ambientMode && (cleanMode === 'none' || ambientCanvas)) return;
    ambientMode = cleanMode;
    stopAmbient();
    if (cleanMode === 'none') return;

    const canvas = document.createElement('canvas');
    canvas.className = 'fph-ambient-canvas';
    document.body.appendChild(canvas);
    ambientCanvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      if (!ambientCanvas) return;
      ambientCanvas.width = window.innerWidth;
      ambientCanvas.height = window.innerHeight;
    };
    resize();

    if (!ambientResizeBound) {
      ambientResizeBound = true;
      window.addEventListener('resize', resize);
    }

    const count = cleanMode === 'sakura' ? 24 : 34;
    ambientParticles = Array.from({ length: count }, () =>
      spawnParticle(cleanMode, canvas.width, canvas.height, true)
    );

    const tick = () => {
      if (!ambientCanvas || ambientMode === 'none') return;
      ambientRaf = requestAnimationFrame(tick);
      if (document.hidden) return;

      const w = ambientCanvas.width;
      const h = ambientCanvas.height;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < ambientParticles.length; i++) {
        const p = ambientParticles[i];
        p.phase = (p.phase || 0) + 0.015;
        p.x += p.vx + (ambientMode === 'sparks' ? Math.sin(p.phase) * 0.35 : Math.sin(p.phase) * 0.25);
        p.y += p.vy;
        if (p.rot !== undefined) p.rot += p.vr || 0;

        const outOfBounds =
          ambientMode === 'sparks'
            ? p.y < -16 || p.x < -20 || p.x > w + 20
            : p.y > h + 16 || p.x < -24 || p.x > w + 24;
        if (outOfBounds) {
          ambientParticles[i] = spawnParticle(ambientMode, w, h, false);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.a;
        if (ambientMode === 'snow') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (ambientMode === 'sakura') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = '#f9a8d4';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (ambientMode === 'sparks') {
          ctx.fillStyle = '#fbbf24';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    ambientRaf = requestAnimationFrame(tick);
  }

  /* ===================== 4. Favorite Categories (★) ===================== */

  function isCategorizablePage() {
    return /^\/(?:en\/)?(?:lots|chips)\/\d+(?:\/trade)?\/?$/i.test(location.pathname);
  }

  function getCurrentFavoriteMeta() {
    const cleanUrl = `${location.origin}${location.pathname}`;
    const h1 = document.querySelector('h1.page-header, .content-with-cd h1, h1');
    let title = (h1?.textContent || document.title || '')
      .replace(/☆\s*В избранное|★\s*В избранном|✓\s*В автоподнятии|\+\s*В автоподнятие|⏸\s*Автоподнятие выкл|⏳\s*Поднимаем\.{0,3}|☆|★|В избранн[а-я]+/gi, '')
      .replace(/\s*\/\s*FunPay.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!title) title = location.pathname;
    return { title, url: cleanUrl };
  }

  function toggleCurrentFavorite() {
    if (!latestSettings) return;
    const meta = getCurrentFavoriteMeta();
    const list = Array.isArray(latestSettings.favorites) ? [...latestSettings.favorites] : [];
    const idx = list.findIndex((f) => f.url === meta.url);
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.unshift(meta);
      added = true;
    }
    saveSettingsPatch(
      (s) => {
        s.favorites = list.slice(0, 30);
      },
      added ? `Добавлено в избранное: ${meta.title}` : `Убрано из избранного: ${meta.title}`
    );
    mountFavoriteButton();
  }

  function mountFavoriteButton() {
    if (!isCategorizablePage()) return;
    const h1 = document.querySelector('h1.page-header, .content-with-cd h1, h1');
    if (!h1) return;

    const meta = getCurrentFavoriteMeta();
    const favs = Array.isArray(latestSettings?.favorites) ? latestSettings.favorites : [];
    const isFav = favs.some((f) => f.url === meta.url);

    let btn = h1.querySelector('.fph-fav-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fph-fav-btn';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleCurrentFavorite();
      });
      h1.appendChild(btn);
    }
    btn.classList.toggle('is-active', isFav);
    btn.textContent = isFav ? '★ В избранном' : '☆ В избранное';
    btn.title = isFav
      ? 'Убрать раздел из избранного (доступно по Ctrl+K)'
      : 'Сохранить раздел для быстрого перехода (Ctrl+K)';
  }

  /* ===================== 5. Navbar Utility Buttons ===================== */

  function mountNavbarTools() {
    const navRight = document.querySelector('#header .navbar-right.logged, #header .navbar-right');
    if (!navRight) return;

    const onHelper = /^\/(?:en\/)?helper(?:\/|$)/i.test(location.pathname);

    if (!navRight.querySelector('.fph-nav-hub-item')) {
      const hubLi = document.createElement('li');
      hubLi.className = `fph-nav-hub-item${onHelper ? ' active' : ''}`;
      hubLi.innerHTML = `<a href="https://funpay.com/helper" class="fph-nav-hub-link" title="Открыть отдельную вкладку настроек FunPay Helper">⚡ Helper</a>`;
      const anchorLi = navRight.querySelector('.fph-nav-themes-item');
      if (anchorLi) anchorLi.insertAdjacentElement('afterend', hubLi);
      else navRight.prepend(hubLi);
    }

    if (navRight.querySelector('.fph-nav-tool-item')) {
      applyPrivacyMode(Boolean(latestSettings?.theme?.privacyMode));
      return;
    }

    const li = document.createElement('li');
    li.className = 'fph-nav-tool-item';
    li.innerHTML = `
      <div class="fph-nav-tools">
        <button type="button" class="fph-nav-icon-btn" data-tool="cmdk" title="Быстрые команды и поиск по нику (Ctrl+K)">⌘</button>
        <button type="button" class="fph-nav-icon-btn fph-nav-privacy-btn" data-tool="privacy" title="Режим приватности / стримера (Alt+P)">👁</button>
      </div>
    `;

    li.querySelector('[data-tool="cmdk"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      openCommandPalette();
    });
    li.querySelector('[data-tool="privacy"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      togglePrivacyMode();
    });

    const hubAnchor = navRight.querySelector('.fph-nav-hub-item');
    if (hubAnchor) {
      hubAnchor.insertAdjacentElement('afterend', li);
    } else {
      navRight.prepend(li);
    }

    applyPrivacyMode(Boolean(latestSettings?.theme?.privacyMode));
  }

  /* ===================== 6. Command Palette (Ctrl+K) ===================== */

  function closeCommandPalette() {
    cmdkOpen = false;
    document.querySelector('.fph-cmdk-overlay')?.remove();
  }

  async function buildCommandItems(query) {
    const q = String(query || '').trim();
    const ql = q.toLowerCase();
    const items = [];

    const profileHref = document.querySelector('a.user-link-dropdown')?.getAttribute('href') || '/users/';

    const routes = [
      { group: 'Навигация', icon: '📊', title: 'Мои продажи', sub: '/orders/trade', run: () => { location.href = '/orders/trade'; } },
      { group: 'Навигация', icon: '🛒', title: 'Мои покупки', sub: '/orders/', run: () => { location.href = '/orders/'; } },
      { group: 'Навигация', icon: '💬', title: 'Сообщения (чат)', sub: '/chat/', run: () => { location.href = '/chat/'; } },
      { group: 'Навигация', icon: '💳', title: 'Финансы и баланс', sub: '/account/balance', run: () => { location.href = '/account/balance'; } },
      { group: 'Навигация', icon: '👤', title: 'Мой профиль FunPay', sub: profileHref, run: () => { location.href = profileHref; } },
      { group: 'Навигация', icon: '🛠', title: 'Настройки FunPay', sub: '/account/settings', run: () => { location.href = '/account/settings'; } }
    ];

    const isPrivacy = document.documentElement.classList.contains('fph-privacy');
    const isAfk = Boolean(latestSettings?.chat?.afkEnabled);

    const actions = [
      {
        group: 'Действия Helper',
        icon: isPrivacy ? '👁' : '🙈',
        title: isPrivacy ? 'Выключить режим приватности' : 'Включить режим приватности (стримера)',
        sub: 'Горячая клавиша Alt+P',
        run: () => togglePrivacyMode()
      },
      {
        group: 'Действия Helper',
        icon: '💤',
        title: isAfk ? 'Выключить режим «Нет на месте (AFK)»' : 'Включить режим «Нет на месте (AFK)»',
        sub: 'Автоответчик на входящие сообщения',
        run: () => {
          const nextAfk = !Boolean(latestSettings?.chat?.afkEnabled);
          saveSettingsPatch(
            (s) => {
              if (!s.chat) s.chat = {};
              s.chat.afkEnabled = nextAfk;
            },
            nextAfk ? 'Режим AFK включён' : 'Режим AFK выключен'
          );
        }
      },
      {
        group: 'Действия Helper',
        icon: '🎨',
        title: 'Открыть Темы, Баннеры и Палитру',
        sub: 'Оформление FunPay',
        run: () => {
          if (typeof latestCallbacks.openThemes === 'function') latestCallbacks.openThemes();
          else document.querySelector('.fph-nav-themes-link')?.click();
        }
      },
      {
        group: 'Действия Helper',
        icon: '⚡',
        title: 'Открыть вкладку FunPay Helper (/helper)',
        sub: 'Полный центр управления настройками на странице FunPay',
        run: () => {
          location.href = 'https://funpay.com/helper';
        }
      }
    ];

    const favs = Array.isArray(latestSettings?.favorites) ? latestSettings.favorites : [];
    const favItems = favs.map((f) => ({
      group: 'Избранные разделы ★',
      icon: '★',
      title: f.title,
      sub: f.url.replace(/^https?:\/\/[^/]+/, ''),
      run: () => { location.href = f.url; }
    }));

    const allStatic = [...favItems, ...actions, ...routes];
    for (const it of allStatic) {
      if (!ql || it.title.toLowerCase().includes(ql) || it.sub.toLowerCase().includes(ql) || it.group.toLowerCase().includes(ql)) {
        items.push(it);
      }
    }

    // Search in local buyer CRM history + nickname lookup
    if (q.length >= 2) {
      try {
        const stored = await chrome.storage.local.get(['fphBuyerHistory', 'fphClients']);
        const history = stored.fphBuyerHistory || {};
        const clients = stored.fphClients || {};
        const matches = [];
        for (const [k, rec] of Object.entries(history)) {
          if (k.includes(ql)) {
            const crm = clients[k];
            matches.push({
              group: 'Клиенты из истории продаж',
              icon: crm?.tag === 'vip' ? '⭐' : crm?.tag === 'bad' ? '⛔' : '👤',
              title: rec.name,
              sub: `${rec.totalCount} зак. · ~${Math.round(rec.totalRub || 0).toLocaleString('ru-RU')} ₽${crm?.note ? ` · ${crm.note}` : ''}`,
              run: () => {
                location.href = `/orders/trade?buyer=${encodeURIComponent(rec.name)}`;
              }
            });
          }
          if (matches.length >= 5) break;
        }
        items.unshift(...matches);
      } catch (_) {}

      items.push({
        group: 'Поиск по нику',
        icon: '🔍',
        title: `Найти «${q}» в моих продажах`,
        sub: `/orders/trade?buyer=${q}`,
        run: () => {
          location.href = `/orders/trade?buyer=${encodeURIComponent(q)}`;
        }
      });
      items.push({
        group: 'Поиск по нику',
        icon: '🌐',
        title: `Найти профиль «${q}» на FunPay`,
        sub: 'Поиск профиля через Google (site:funpay.com/users)',
        run: () => {
          window.open(`https://www.google.com/search?q=${encodeURIComponent(`site:funpay.com/users "${q}"`)}`, '_blank');
        }
      });
    }

    return items.slice(0, 16);
  }

  async function openCommandPalette() {
    if (cmdkOpen) {
      closeCommandPalette();
      return;
    }
    cmdkOpen = true;
    cmdkSelected = 0;

    const overlay = document.createElement('div');
    overlay.className = 'fph-cmdk-overlay';
    overlay.innerHTML = `
      <div class="fph-cmdk-modal" role="dialog" aria-label="Командная палитра FunPay Helper">
        <div class="fph-cmdk-head">
          <span class="fph-cmdk-icon">⌘</span>
          <input type="text" class="fph-cmdk-input" placeholder="Команда, раздел, избранное или ник покупателя..." autocomplete="off">
          <kbd class="fph-kbd">Esc</kbd>
        </div>
        <div class="fph-cmdk-list"></div>
        <div class="fph-cmdk-foot">
          <span>↑↓ выбор · Enter выполнить · Alt+P приватность</span>
          <span>FunPay Helper v${esc(EXT_VER)}</span>
        </div>
      </div>
    `;

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeCommandPalette();
    });

    document.body.appendChild(overlay);
    const input = overlay.querySelector('.fph-cmdk-input');
    const listEl = overlay.querySelector('.fph-cmdk-list');

    const renderList = async () => {
      cmdkItems = await buildCommandItems(input.value);
      if (cmdkSelected >= cmdkItems.length) cmdkSelected = 0;

      if (!cmdkItems.length) {
        listEl.innerHTML = `<div class="fph-cmdk-empty">Ничего не найдено</div>`;
        return;
      }

      let lastGroup = '';
      listEl.innerHTML = cmdkItems
        .map((it, i) => {
          const groupHtml =
            it.group !== lastGroup
              ? `<div class="fph-cmdk-group">${esc(it.group)}</div>`
              : '';
          lastGroup = it.group;
          return `${groupHtml}
            <button type="button" class="fph-cmdk-item ${i === cmdkSelected ? 'is-active' : ''}" data-idx="${i}">
              <span class="fph-cmdk-item-icon">${it.icon}</span>
              <span class="fph-cmdk-item-main">
                <span class="fph-cmdk-item-title">${esc(it.title)}</span>
                <span class="fph-cmdk-item-sub">${esc(it.sub)}</span>
              </span>
            </button>`;
        })
        .join('');

      listEl.querySelectorAll('.fph-cmdk-item').forEach((btn) => {
        btn.addEventListener('mouseenter', () => {
          cmdkSelected = Number(btn.dataset.idx);
          listEl.querySelectorAll('.fph-cmdk-item').forEach((b, k) => b.classList.toggle('is-active', k === cmdkSelected));
        });
        btn.addEventListener('click', () => {
          const item = cmdkItems[Number(btn.dataset.idx)];
          closeCommandPalette();
          item?.run?.();
        });
      });
    };

    input.addEventListener('input', () => {
      cmdkSelected = 0;
      renderList();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCommandPalette();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdkItems.length) {
          cmdkSelected = (cmdkSelected + 1) % cmdkItems.length;
          renderList();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (cmdkItems.length) {
          cmdkSelected = (cmdkSelected - 1 + cmdkItems.length) % cmdkItems.length;
          renderList();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const item = cmdkItems[cmdkSelected];
        closeCommandPalette();
        item?.run?.();
      }
    });

    await renderList();
    input.focus();
  }

  /* ===================== 7. In-Page Settings Hub Modal ===================== */

  function closeSettingsHub() {
    document.querySelector('.fph-hub-overlay')?.remove();
  }

  function openSettingsHub(initialTab = null) {
    if (initialTab) hubActiveTab = initialTab;
    closeSettingsHub();
    if (!latestSettings) return;

    const overlay = document.createElement('div');
    overlay.className = 'fph-hub-overlay';
    document.body.appendChild(overlay);

    const renderHub = () => {
      const s = latestSettings;
      const q = hubSearchQuery.trim().toLowerCase();

      const tabs = [
        { id: 'quick', label: '⚡ Быстрые' },
        { id: 'chat', label: '💬 Чат и AFK' },
        { id: 'stats', label: '📊 Аналитика' },
        { id: 'sounds', label: '🔔 Звуки' },
        { id: 'favs', label: `★ Избранное (${(s.favorites || []).length})` }
      ];

      const rowToggle = (tab, key, title, desc, checked) => {
        if (q && !`${title} ${desc}`.toLowerCase().includes(q)) return '';
        if (!q && tab !== hubActiveTab) return '';
        return `
          <label class="fph-hub-row ${checked ? 'is-on' : ''}">
            <div class="fph-hub-row-info">
              <div class="fph-hub-row-title">${esc(title)}</div>
              <div class="fph-hub-row-desc">${esc(desc)}</div>
            </div>
            <div class="fph-tcard-ctrl">
              <span class="fph-state-pill ${checked ? 'is-on' : 'is-off'}">${checked ? 'ВКЛ' : 'ВЫКЛ'}</span>
              <span class="fph-pill-switch">
                <input type="checkbox" data-toggle="${key}" ${checked ? 'checked' : ''}>
                <span class="fph-pill-track"><span class="fph-pill-knob"></span></span>
              </span>
            </div>
          </label>
        `;
      };

      const rowsHtml = [
        rowToggle('quick', 'autoRaise.enabled', 'Автоподнятие предложений', 'Автоматически поднимает выбранные разделы в фоне', s.autoRaise?.enabled),
        rowToggle('quick', 'theme.privacyMode', 'Режим стримера / приватности (Alt+P)', 'Размывает баланс, ники, номера заказов и сообщения. Наведение курсора показывает текст', s.theme?.privacyMode),
        rowToggle('quick', 'chat.afkEnabled', 'Режим «Нет на месте (AFK)»', 'Автоматически отвечает покупателям вашим AFK-сообщением, пока вы отошли', s.chat?.afkEnabled),
        rowToggle('chat', 'chat.enableDrafts', 'Черновики чатов', 'Сохраняет недописанный текст при переключении диалогов и показывает превью «Черновик:»', s.chat?.enableDrafts !== false),
        rowToggle('chat', 'chat.enablePinsAndFilters', 'Закрепы и фильтры диалогов', 'Безлимитные закрепы чатов сверху + фильтры (Непрочитанные, Закрепы, Ожидают заказ, CRM)', s.chat?.enablePinsAndFilters !== false),
        rowToggle('chat', 'chat.enableSlashCommands', 'Слэш-команды «/» в чате', 'Введите «/» в поле чата для мгновенной вставки сохранённых шаблонов стрелками и Enter', s.chat?.enableSlashCommands !== false),
        rowToggle('chat', 'chat.enableQuotes', 'Цитирование сообщений и быстрые ответы на отзывы', 'Кнопка цитаты при наведении на сообщение + чипсы благодарности над формой ответа на отзыв', s.chat?.enableQuotes !== false),
        rowToggle('chat', 'chat.autoReplyEnabled', 'Автоответчик по ключевым словам', 'Отправляет автоответ в открытом чате, если сообщение содержит ключевое слово', s.chat?.autoReplyEnabled),
        rowToggle('stats', 'stats.showWidgetOnOrders', 'Аналитика продаж (/orders/trade)', 'Карточки, графики, диаграммы, ТОП-списки, автозагрузка всех страниц и CSV-экспорт', s.stats?.showWidgetOnOrders !== false),
        rowToggle('stats', 'stats.showWidgetOnPurchases', 'Аналитика покупок (/orders/)', 'Подробная статистика ваших трат, продавцов и категорий на странице покупок', s.stats?.showWidgetOnPurchases !== false),
        rowToggle('stats', 'stats.showFinanceWidget', 'Финансы и прогноз вывода (холд 48ч)', 'Показывает доступную сумму к выводу и прогноз разблокировки на /account/balance', s.stats?.showFinanceWidget !== false),
        rowToggle('sounds', 'notifications.soundEnabled', 'Звуковые сигналы уведомлений', 'Воспроизводит выбранные звуки при новых сообщениях и заказах', s.notifications?.soundEnabled !== false),
        rowToggle('sounds', 'notifications.onNewMessage', 'Уведомления о новых сообщениях', 'Звук и браузерное уведомление при входящем сообщении в чате', s.notifications?.onNewMessage !== false),
        rowToggle('sounds', 'notifications.onNewOrder', 'Уведомления о новых заказах', 'Отдельный звук и оповещение при новом заказе', s.notifications?.onNewOrder !== false)
      ].filter(Boolean).join('');

      let extraBlock = '';

      if (!q && hubActiveTab === 'quick') {
        extraBlock = `
          <div class="fph-hub-block">
            <div class="fph-hub-row-title">Живой эффект фона (Canvas)</div>
            <div class="fph-hub-pills">
              ${AMBIENT_MODES.map(
                (m) =>
                  `<button type="button" class="fph-quick-btn ${(s.theme?.ambientEffect || 'none') === m.id ? 'fph-barter-primary' : ''}" data-ambient="${m.id}">${m.label}</button>`
              ).join('')}
            </div>
          </div>
          <div class="fph-hub-block fph-hub-shortcuts">
            <button type="button" class="fph-an-btn" data-hub-act="themes">🎨 Темы и палитра</button>
            <button type="button" class="fph-an-btn" data-hub-act="cmdk">⌘ Командная палитра (Ctrl+K)</button>
          </div>
        `;
      } else if (!q && hubActiveTab === 'chat') {
        extraBlock = `
          <div class="fph-hub-block">
            <label class="fph-hub-row-title" style="display:block;margin-bottom:6px;">Текст сообщения «Нет на месте (AFK)»:</label>
            <textarea class="fph-hub-textarea" data-role="afkText" rows="3">${esc(s.chat?.afkMessage || '')}</textarea>
            <button type="button" class="fph-an-btn is-blue" style="margin-top:8px;" data-hub-act="saveAfk">Сохранить текст AFK</button>
          </div>
        `;
      } else if (!q && hubActiveTab === 'sounds') {
        const msgSnd = s.notifications?.messageSound || 'chime';
        const ordSnd = s.notifications?.orderSound || 'cash';
        extraBlock = `
          <div class="fph-hub-block">
            <div class="fph-hub-sound-row">
              <span>Звук сообщения:</span>
              <select class="fph-barter-select" data-sound="messageSound">
                ${SOUND_PACKS.map((p) => `<option value="${p.id}" ${msgSnd === p.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
              </select>
              <button type="button" class="fph-quick-btn" data-test-sound="messageSound">▶ Тест</button>
            </div>
            <div class="fph-hub-sound-row" style="margin-top:10px;">
              <span>Звук нового заказа:</span>
              <select class="fph-barter-select" data-sound="orderSound">
                ${SOUND_PACKS.map((p) => `<option value="${p.id}" ${ordSnd === p.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
              </select>
              <button type="button" class="fph-quick-btn" data-test-sound="orderSound">▶ Тест</button>
            </div>
          </div>
        `;
      } else if (!q && hubActiveTab === 'favs') {
        const favs = Array.isArray(s.favorites) ? s.favorites : [];
        extraBlock = `
          <div class="fph-hub-block">
            <div class="fph-hub-favs-head">
              <span>Сохранённые разделы для быстрого перехода (доступны и по Ctrl+K):</span>
              ${isCategorizablePage() ? `<button type="button" class="fph-quick-btn fph-barter-primary" data-hub-act="toggleFavHere">★ Текущий раздел</button>` : ''}
            </div>
            ${
              favs.length
                ? `<div class="fph-hub-fav-list">${favs
                    .map(
                      (f, idx) => `
                  <div class="fph-hub-fav-item">
                    <a href="${esc(f.url)}">★ ${esc(f.title)}</a>
                    <button type="button" class="fph-quick-btn" data-del-fav="${idx}" title="Удалить">✕</button>
                  </div>`
                    )
                    .join('')}</div>`
                : `<div class="fph-barter-muted" style="margin-top:8px;">Пока пусто. Зайдите в любой раздел игры (например, Услуги или Предметы) и нажмите «☆ В избранное» рядом с заголовком!</div>`
            }
          </div>
        `;
      }

      overlay.innerHTML = `
        <div class="fph-hub-modal" role="dialog" aria-label="Центр управления FunPay Helper">
          <div class="fph-hub-head">
            <div class="fph-hub-title">⚙ FunPay Helper <span class="fph-badge">v${esc(EXT_VER)}</span></div>
            <input type="search" class="fph-hub-search" data-role="hubSearch" placeholder="Поиск по настройкам..." value="${esc(hubSearchQuery)}">
            <button type="button" class="fph-modal-close" data-hub-act="close" title="Закрыть">✕</button>
          </div>
          <div class="fph-hub-tabs">
            ${tabs
              .map(
                (t) =>
                  `<button type="button" class="fph-an-tab ${hubActiveTab === t.id && !q ? 'is-active' : ''}" data-hub-tab="${t.id}">${t.label}</button>`
              )
              .join('')}
          </div>
          <div class="fph-hub-body">
            ${rowsHtml || (!extraBlock ? '<div class="fph-barter-muted" style="padding:18px 0;text-align:center;">Ничего не найдено по запросу.</div>' : '')}
            ${extraBlock}
          </div>
        </div>
      `;

      overlay.querySelector('[data-hub-act="close"]')?.addEventListener('click', closeSettingsHub);

      overlay.querySelectorAll('[data-hub-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          hubActiveTab = btn.dataset.hubTab;
          hubSearchQuery = '';
          renderHub();
        });
      });

      const searchEl = overlay.querySelector('[data-role="hubSearch"]');
      if (searchEl) {
        searchEl.addEventListener('input', () => {
          const caret = searchEl.selectionStart;
          hubSearchQuery = searchEl.value;
          renderHub();
          const nextEl = overlay.querySelector('[data-role="hubSearch"]');
          if (nextEl) {
            nextEl.focus();
            try { nextEl.setSelectionRange(caret, caret); } catch (_) {}
          }
        });
      }

      overlay.querySelectorAll('[data-toggle]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const [sec, prop] = chk.dataset.toggle.split('.');
          const val = chk.checked;
          if (sec === 'theme' && prop === 'privacyMode') {
            applyPrivacyMode(val);
          }
          saveSettingsPatch((st) => {
            if (!st[sec]) st[sec] = {};
            st[sec][prop] = val;
          });
          renderHub();
        });
      });

      overlay.querySelectorAll('[data-ambient]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.ambient;
          applyAmbientEffect(mode);
          saveSettingsPatch((st) => {
            if (!st.theme) st.theme = {};
            st.theme.ambientEffect = mode;
          });
          renderHub();
        });
      });

      overlay.querySelector('[data-hub-act="saveAfk"]')?.addEventListener('click', () => {
        const text = overlay.querySelector('[data-role="afkText"]')?.value?.trim() || '';
        saveSettingsPatch(
          (st) => {
            if (!st.chat) st.chat = {};
            st.chat.afkMessage = text;
          },
          'Текст AFK сохранён'
        );
      });

      overlay.querySelectorAll('[data-sound]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const key = sel.dataset.sound;
          const val = sel.value;
          playCustomSound(val);
          saveSettingsPatch((st) => {
            if (!st.notifications) st.notifications = {};
            st.notifications[key] = val;
          });
        });
      });

      overlay.querySelectorAll('[data-test-sound]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.testSound;
          const sel = overlay.querySelector(`[data-sound="${key}"]`);
          playCustomSound(sel?.value || 'chime');
        });
      });

      overlay.querySelectorAll('[data-del-fav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.delFav);
          saveSettingsPatch((st) => {
            st.favorites = (st.favorites || []).filter((_, i) => i !== idx);
          });
          mountFavoriteButton();
          renderHub();
        });
      });

      overlay.querySelector('[data-hub-act="toggleFavHere"]')?.addEventListener('click', () => {
        toggleCurrentFavorite();
        renderHub();
      });

      overlay.querySelector('[data-hub-act="themes"]')?.addEventListener('click', () => {
        closeSettingsHub();
        if (typeof latestCallbacks.openThemes === 'function') latestCallbacks.openThemes();
        else document.querySelector('.fph-nav-themes-link')?.click();
      });

      overlay.querySelector('[data-hub-act="cmdk"]')?.addEventListener('click', () => {
        closeSettingsHub();
        openCommandPalette();
      });
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeSettingsHub();
    });

    renderHub();
  }

  /* ===================== 8. Global Hotkeys & Init ===================== */

  function bindGlobalHotkeys() {
    if (keyListenerBound) return;
    keyListenerBound = true;
    document.addEventListener('keydown', (e) => {
      // Ctrl+K or Cmd+K -> Command Palette
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) {
        e.preventDefault();
        openCommandPalette();
        return;
      }
      // Alt+P -> Streamer / Privacy Mode
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'p' || e.code === 'KeyP')) {
        e.preventDefault();
        togglePrivacyMode();
        return;
      }
      if (e.key === 'Escape') {
        if (cmdkOpen) closeCommandPalette();
        else if (document.querySelector('.fph-hub-overlay')) closeSettingsHub();
      }
    });
  }

  function initPowerTools(settings, callbacks = {}) {
    latestSettings = settings;
    latestCallbacks = callbacks;
    ensureCustomSounds();
    bindGlobalHotkeys();
    applyPrivacyMode(Boolean(settings?.theme?.privacyMode));
    applyAmbientEffect(settings?.theme?.ambientEffect || 'none');
    mountNavbarTools();
    mountFavoriteButton();
  }

  window.FPHPowerTools = {
    SOUND_PACKS,
    AMBIENT_MODES,
    initPowerTools,
    ensureCustomSounds,
    getCustomSounds,
    saveCustomSound,
    deleteCustomSound,
    playCustomSound,
    applyPrivacyMode,
    togglePrivacyMode,
    applyAmbientEffect,
    openCommandPalette,
    openSettingsHub
  };
})();
