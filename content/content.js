(() => {
  'use strict';

  let currentSettings = null;
  let lastUnreadChat = null;
  let lastActiveOrders = null;
  const autoReplyCooldownMap = new Map();
  const processedMessageIds = new Set();
  let lastStatsSignature = null;
  let lastBadgeCount = null;

  let contextAlive = true;
  let counterTimer = null;
  let bodyObserverRef = null;

  function isContextAlive() {
    try {
      return Boolean(chrome.runtime?.id);
    } catch (_) {
      return false;
    }
  }

  // Stop everything quietly if the extension was reloaded / updated
  function shutdown() {
    if (!contextAlive) return;
    contextAlive = false;
    if (counterTimer) clearInterval(counterTimer);
    bodyObserverRef?.disconnect();
  }

  function safeSend(message, callback) {
    if (!contextAlive || !isContextAlive()) {
      shutdown();
      if (callback) callback(undefined);
      return;
    }
    try {
      chrome.runtime.sendMessage(message, (res) => {
        void chrome.runtime.lastError; // suppress "receiving end does not exist"
        if (callback) callback(res);
      });
    } catch (_) {
      shutdown();
      if (callback) callback(undefined);
    }
  }

  /* ----------------------------- Utilities ----------------------------- */

  async function loadSettings() {
    // Fast direct local storage read (<1ms) — avoids cold-starting MV3 service worker on every FunPay page!
    try {
      const data = await chrome.storage.local.get('fphSettings');
      if (data?.fphSettings && data.fphSettings.theme && data.fphSettings.club) {
        currentSettings = data.fphSettings;
        return currentSettings;
      }
    } catch (_) {}

    // Fallback to service worker only on first install / schema migration
    return new Promise((resolve) => {
      safeSend({ type: 'FPH_GET_SETTINGS' }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          resolve(null);
          return;
        }
        currentSettings = res.settings;
        resolve(currentSettings);
      });
    });
  }

  function showToast(text, type = 'info') {
    let container = document.querySelector('.fph-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'fph-toast-container';
      document.body?.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `fph-toast ${type === 'success' ? 'is-success' : type === 'warn' ? 'is-warn' : ''}`;
    toast.textContent = text;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }

  function playNotificationSound(kind = 'message') {
    if (!currentSettings?.notifications?.soundEnabled) return;
    const preset =
      kind === 'order'
        ? currentSettings.notifications.orderSound || 'cash'
        : currentSettings.notifications.messageSound || 'chime';
    if (window.FPHPowerTools?.playCustomSound) {
      window.FPHPowerTools.playCustomSound(preset, kind, currentSettings.notifications.soundVolume ?? 0.8);
      return;
    }
    if (preset === 'none') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch (_) {
      // Ignore autoplay restrictions
    }
  }

  function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  /* ----------------------------- 1. Theme ------------------------------ */

  const WALLPAPER_PRESETS = {
    aurora:
      'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.28), transparent 45%), radial-gradient(circle at 75% 18%, rgba(52, 211, 153, 0.26), transparent 48%), radial-gradient(circle at 52% 72%, rgba(168, 85, 247, 0.28), transparent 52%), radial-gradient(circle at 85% 82%, rgba(236, 72, 153, 0.20), transparent 46%), linear-gradient(135deg, #070b14 0%, #0d1628 45%, #120f24 100%)',
    cyber:
      'radial-gradient(circle at 20% 80%, rgba(236, 72, 153, 0.28), transparent 48%), radial-gradient(circle at 80% 20%, rgba(59, 130, 246, 0.30), transparent 48%), linear-gradient(135deg, #080915 0%, #140f2d 50%, #091826 100%)',
    emerald:
      'radial-gradient(circle at 25% 25%, rgba(16, 185, 129, 0.26), transparent 48%), radial-gradient(circle at 75% 75%, rgba(14, 165, 233, 0.24), transparent 50%), linear-gradient(135deg, #061214 0%, #0b1c22 50%, #07111a 100%)',
    none: 'none'
  };

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    if (!/^[0-9a-f]{6}$/i.test(full)) return null;
    const n = parseInt(full, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function shiftHexColor(hex, delta) {
    const rgb = hexToRgb(hex);
    if (!rgb) return hex;
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const toHex = (v) => clamp(v).toString(16).padStart(2, '0');
    return `#${toHex(rgb.r + delta)}${toHex(rgb.g + delta)}${toHex(rgb.b + delta)}`;
  }

  function contrastOnHex(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return '#ffffff';
    const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    return lum > 0.62 ? '#12151e' : '#ffffff';
  }

  function applyTheme(settings) {
    if (!settings?.theme) return;
    const root = document.documentElement;
    const dark = Boolean(settings.theme.darkEnabled);
    const glass = dark && settings.theme.glassEnabled !== false;
    root.classList.toggle('fph-dark', dark);
    root.classList.toggle('fph-glass', glass);
    root.classList.toggle('fph-compact', Boolean(settings.theme.compactTables));
    root.classList.toggle('fph-highlight-unread', Boolean(settings.theme.highlightUnread));

    // Reset text override before applying theme/custom palette
    root.style.removeProperty('--fph-text');

    if (glass) {
      const customUrl = (settings.theme.wallpaperUrl || '').trim();
      const presetKey = settings.theme.wallpaperPreset || 'aurora';
      const pack = window.FPHThemes?.getThemePack?.(presetKey);
      let wpVal = WALLPAPER_PRESETS[presetKey] || WALLPAPER_PRESETS.aurora;
      if (customUrl) {
        wpVal = `url("${customUrl.replace(/"/g, '\\"')}")`;
        root.style.removeProperty('--fph-accent');
        root.style.removeProperty('--fph-accent-hover');
        root.style.removeProperty('--fph-glass-bg');
        root.style.removeProperty('--fph-glass-bg-strong');
        root.style.removeProperty('--fph-glass-border');
        root.style.removeProperty('--fph-accent-soft');
        root.style.removeProperty('--fph-on-accent');
      } else if (pack) {
        wpVal = `url("${pack.image}"), ${pack.gradient}`;
        root.style.setProperty('--fph-accent', pack.accent);
        root.style.setProperty('--fph-accent-hover', pack.accentHover);
        root.style.setProperty('--fph-accent-soft', pack.accentSoft || 'rgba(91, 140, 255, 0.18)');
        root.style.setProperty('--fph-on-accent', pack.onAccent || '#ffffff');
        if (pack.glassBg) root.style.setProperty('--fph-glass-bg', pack.glassBg);
        else root.style.removeProperty('--fph-glass-bg');
        if (pack.glassBgStrong) root.style.setProperty('--fph-glass-bg-strong', pack.glassBgStrong);
        else root.style.removeProperty('--fph-glass-bg-strong');
        if (pack.glassBorder) root.style.setProperty('--fph-glass-border', pack.glassBorder);
        else root.style.removeProperty('--fph-glass-border');
      }
      const dim = Math.min(0.88, Math.max(0.1, Number(settings.theme.bgDim ?? 0.34)));
      root.style.setProperty('--fph-wallpaper', wpVal);
      root.style.setProperty('--fph-bg-dim', String(dim));
    } else {
      root.style.removeProperty('--fph-accent');
      root.style.removeProperty('--fph-accent-hover');
      root.style.removeProperty('--fph-accent-soft');
      root.style.removeProperty('--fph-on-accent');
      root.style.removeProperty('--fph-glass-bg');
      root.style.removeProperty('--fph-glass-bg-strong');
      root.style.removeProperty('--fph-glass-border');
    }

    // Apply standalone Custom Palette if enabled (independent of wallpaper theme)
    const pal = settings.theme.palette;
    if (dark && pal?.mode === 'custom') {
      const accRgb = hexToRgb(pal.accent || '#e11d48');
      const glRgb = hexToRgb(pal.glassColor || '#120b12');
      const op = Math.min(0.95, Math.max(0.32, Number(pal.glassOpacity ?? 0.74)));
      const opStrong = Math.min(0.97, op + 0.14);

      if (accRgb) {
        root.style.setProperty('--fph-accent', pal.accent);
        root.style.setProperty('--fph-accent-hover', shiftHexColor(pal.accent, -18));
        root.style.setProperty('--fph-accent-soft', `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, 0.22)`);
        root.style.setProperty('--fph-on-accent', contrastOnHex(pal.accent));
        root.style.setProperty('--fph-glass-border', `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, 0.26)`);
      }
      if (glRgb) {
        root.style.setProperty('--fph-glass-bg', `rgba(${glRgb.r}, ${glRgb.g}, ${glRgb.b}, ${op})`);
        root.style.setProperty('--fph-glass-bg-strong', `rgba(${glRgb.r}, ${glRgb.g}, ${glRgb.b}, ${opStrong})`);
      }
      if (pal.textColor && hexToRgb(pal.textColor)) {
        root.style.setProperty('--fph-text', pal.textColor);
      }
    }

    try {
      localStorage.setItem('fph-dark', dark ? '1' : '0');
      localStorage.setItem('fph-glass', glass ? '1' : '0');
      localStorage.setItem('fph-privacy', settings.theme.privacyMode ? '1' : '0');
      // Cache active CSS vars so early-boot.js paints wallpaper & colors at t=0ms with zero delay
      const cachedVars = {};
      const varKeys = [
        '--fph-wallpaper',
        '--fph-bg-dim',
        '--fph-accent',
        '--fph-accent-hover',
        '--fph-accent-soft',
        '--fph-on-accent',
        '--fph-glass-bg',
        '--fph-glass-bg-strong',
        '--fph-glass-border',
        '--fph-text'
      ];
      for (const vk of varKeys) {
        const val = root.style.getPropertyValue(vk).trim();
        // Skip storing huge base64 data: URLs in localStorage
        if (val && !(vk === '--fph-wallpaper' && val.includes('data:'))) {
          cachedVars[vk] = val;
        }
      }
      localStorage.setItem('fph-theme-vars', JSON.stringify(cachedVars));
    } catch (_) {}

    if (window.FPHPowerTools) {
      window.FPHPowerTools.applyPrivacyMode(Boolean(settings.theme.privacyMode));
      window.FPHPowerTools.applyAmbientEffect(settings.theme.ambientEffect || 'none');
    } else {
      root.classList.toggle('fph-privacy', Boolean(settings.theme.privacyMode));
    }
  }

  function tagInlineGameChatBar() {
    if (!/^\/(?:en\/)?(?:lots|chips)\/\d+\/?$/.test(location.pathname)) return;
    const triggers = document.querySelectorAll('a.btn, button.btn, a[href*="/chat/"]');
    for (const el of triggers) {
      const txt = (el.textContent || '').trim();
      if (!/^(?:открыть чат|open chat)$/i.test(txt)) continue;
      let cur = el.parentElement;
      let target = null;
      for (let i = 0; i < 4 && cur; i++) {
        if (
          cur.matches('.content-with-cd, .content-with-cd-wide, .container, #content, section, body')
        ) {
          break;
        }
        if (cur.querySelector('.avatar-photo, .media-user-photo, img')) {
          target = cur;
          break;
        }
        target = cur;
        cur = cur.parentElement;
      }
      if (target && !target.classList.contains('fph-inline-game-chat')) {
        target.classList.add('fph-inline-game-chat');
      }
    }
  }

  // Instant (synchronous) theme, privacy & /helper route apply — no flash
  try {
    if (/^\/(?:en\/)?helper(?:\/|$)/i.test(location.pathname)) {
      document.documentElement.classList.add('fph-hub-page');
    }
    if (localStorage.getItem('fph-dark') === '1') {
      document.documentElement.classList.add('fph-dark');
      if (localStorage.getItem('fph-glass') !== '0') {
        document.documentElement.classList.add('fph-glass');
      }
    }
    if (localStorage.getItem('fph-privacy') === '1') {
      document.documentElement.classList.add('fph-privacy');
    }
  } catch (_) {}

  chrome.storage.local.get('fphSettings', (data) => {
    if (data?.fphSettings) {
      currentSettings = data.fphSettings;
      applyTheme(currentSettings);
    }
  });

  // Only react to changes of user-facing config (not logs / stats snapshots)
  function configSignature(s) {
    if (!s) return '';
    return JSON.stringify([
      s.theme,
      s.profileBanner,
      s.club,
      s.chat,
      s.favorites,
      s.stats?.showWidgetOnOrders,
      s.stats?.showWidgetOnPurchases,
      s.stats?.showFinanceWidget,
      s.stats?.commissionPercent,
      s.stats?.withdrawFeePercent,
      s.notifications?.messageSound,
      s.notifications?.orderSound,
      s.autoRaise?.enabled,
      s.autoRaise?.nextRaiseAt,
      s.autoRaise?.lastResult,
      (s.autoRaise?.nodes || []).map((n) => n.nodeId)
    ]);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (!contextAlive) return;
    if (area !== 'local' || !changes.fphSettings?.newValue) return;
    const prevSig = configSignature(currentSettings);
    currentSettings = changes.fphSettings.newValue;
    if (configSignature(currentSettings) === prevSig) return;
    applyTheme(currentSettings);
    window.FPHThemes?.applyProfileBanner(currentSettings);
    renderNavbarRaiseTimer();
    renderQuickReplyBar(true);
    renderSalesStats();
    window.FPHChatPro?.refreshChatPro(currentSettings, showToast);
    window.FPHFinanceTools?.initFinanceTools(currentSettings, showToast);
    window.FPHPowerTools?.initPowerTools(currentSettings, getPowerToolsCallbacks());
    injectTradeNodeRegisterButton();
    window.FPHClub?.initClub(currentSettings, showToast);
    if (window.FPHHelperPage?.isHelperPage?.()) {
      window.FPHHelperPage.mountHelperPage(currentSettings, getHelperPageApi());
    }
  });

  /* --------------------------- 2. Auto-Raise --------------------------- */

  function detectCurrentTradeNode() {
    const raiseBtn = document.querySelector('button.js-lot-raise, .js-lot-raise');
    if (!raiseBtn) return null;
    const gameId = raiseBtn.getAttribute('data-game') || '';
    const nodeId = raiseBtn.getAttribute('data-node') || (location.pathname.match(/\/lots\/(\d+)\/trade/)?.[1] || '');
    if (!nodeId) return null;
    const titleEl = document.querySelector('h1, .inside h1, .content-with-cd-wide h1');
    const cleanTitle = titleEl
      ? titleEl.textContent
          .replace(/☆\s*В избранное|★\s*В избранном|✓\s*В автоподнятии|\+\s*В автоподнятие|⏸\s*Автоподнятие выкл|⏳\s*Поднимаем\.{0,3}/gi, '')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
    const title = cleanTitle || `Раздел #${nodeId}`;
    return { gameId, nodeId, title, url: location.href };
  }

  function formatDurationShort(ms) {
    const totalMin = Math.max(1, Math.ceil(ms / 60000));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0 && m > 0) return `${h} ч ${m} мин`;
    if (h > 0) return `${h} ч`;
    return `${m} мин`;
  }

  function buildRaisePillTooltip(saved, enabled) {
    if (!saved) {
      return 'Добавить этот раздел в автоподнятие, включить его и сразу поднять предложения';
    }
    if (!enabled) {
      return 'Раздел сохранён, но автоподнятие выключено. Клик — включить автоподнятие и сразу проверить.';
    }
    const parts = ['Автоподнятие активно'];
    const nextAt = Number(currentSettings?.autoRaise?.nextRaiseAt) || 0;
    if (nextAt > Date.now() + 15000) {
      const timeStr = new Date(nextAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      parts.push(`Следующая попытка: ~${timeStr} (через ${formatDurationShort(nextAt - Date.now())})`);
    }
    if (currentSettings?.autoRaise?.lastResult) {
      parts.push(`Последний статус: ${currentSettings.autoRaise.lastResult}`);
    }
    parts.push('Клик — убрать из автоподнятия · Shift+клик — поднять сейчас');
    return parts.join('\n');
  }

  function syncRaiseButtonVisual(btn, node) {
    if (!btn || !node) return;
    if (btn.dataset.fphBusy === '1') return;
    const nodes = currentSettings?.autoRaise?.nodes || [];
    const saved = nodes.some((n) => String(n.nodeId) === String(node.nodeId));
    const enabled = Boolean(currentSettings?.autoRaise?.enabled);

    btn.classList.toggle('is-saved', saved && enabled);
    btn.classList.toggle('is-paused', saved && !enabled);
    btn.classList.remove('is-busy');

    if (saved && enabled) {
      btn.textContent = '✓ В автоподнятии';
    } else if (saved && !enabled) {
      btn.textContent = '⏸ Автоподнятие выкл';
    } else {
      btn.textContent = '+ В автоподнятие';
    }
    btn.title = buildRaisePillTooltip(saved, enabled);
  }

  function injectTradeNodeRegisterButton() {
    const raiseBtn = document.querySelector('button.js-lot-raise, .js-lot-raise');
    if (!raiseBtn) return;
    const node = detectCurrentTradeNode();
    if (!node) return;

    const existing = document.querySelector('.fph-raise-toggle');
    if (existing) {
      syncRaiseButtonVisual(existing, node);
      const h1 = document.querySelector('h1.page-header, .content-with-cd h1, .content-with-cd-wide h1, h1');
      const favBtn = h1?.querySelector('.fph-fav-btn');
      if (favBtn && favBtn.nextElementSibling !== existing) {
        favBtn.insertAdjacentElement('afterend', existing);
      }
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fph-raise-toggle';
    syncRaiseButtonVisual(btn, node);

    const runImmediateRaiseForNode = async (targetNode, prefixLabel) => {
      btn.dataset.fphBusy = '1';
      btn.classList.add('is-busy');
      btn.textContent = '⏳ Поднимаем...';
      try {
        const res = await raiseSingleNode(targetNode);
        const nextRaiseAt = res.cooldownMs ? Date.now() + res.cooldownMs : null;
        const summary = res.raised
          ? `${targetNode.title}: предложения подняты!`
          : `${targetNode.title}: ${res.msg}`;

        if (currentSettings?.autoRaise) {
          currentSettings.autoRaise.lastRunAt = Date.now();
          currentSettings.autoRaise.lastResult = summary;
          if (nextRaiseAt) {
            const cur = Number(currentSettings.autoRaise.nextRaiseAt) || 0;
            if (!cur || cur <= Date.now() || nextRaiseAt < cur) {
              currentSettings.autoRaise.nextRaiseAt = nextRaiseAt;
            }
          }
        }

        safeSend({
          type: 'FPH_SET_NEXT_RAISE',
          nextRaiseAt,
          summary,
          nodeId: targetNode.nodeId,
          gameId: res.gameId || targetNode.gameId,
          log: true,
          logLevel: res.raised ? 'success' : 'info'
        });

        if (res.raised) {
          showToast(`✓ Предложения подняты! Автоподнятие активно (след. через ~4 ч).`, 'success');
        } else if (res.cooldownMs) {
          showToast(
            `${prefixLabel} ${res.msg} — поднимем автоматически через ${formatDurationShort(res.cooldownMs)}.`,
            'info'
          );
        } else {
          showToast(`${prefixLabel} ${res.msg}`, 'warn');
        }
      } catch (_) {
        showToast(`${prefixLabel} Автоподнятие включено в фоне.`, 'info');
      } finally {
        btn.dataset.fphBusy = '0';
        syncRaiseButtonVisual(btn, targetNode);
      }
    };

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (btn.dataset.fphBusy === '1') return;

      if (!currentSettings) await loadSettings();
      if (!currentSettings) return;
      if (!currentSettings.autoRaise) {
        currentSettings.autoRaise = { enabled: true, intervalMinutes: 15, smartCooldown: true, nodes: [] };
      }

      const freshNode = detectCurrentTradeNode() || node;
      const nodes = Array.isArray(currentSettings.autoRaise.nodes) ? currentSettings.autoRaise.nodes : [];
      const saved = nodes.some((n) => String(n.nodeId) === String(freshNode.nodeId));
      const enabled = Boolean(currentSettings.autoRaise.enabled);

      // Shift+Click while active -> immediate manual raise check
      if (e.shiftKey && saved && enabled) {
        await runImmediateRaiseForNode(freshNode, 'Проверка:');
        return;
      }

      // Already saved & enabled -> remove cleanly (strip ALL duplicates if any)
      if (saved && enabled) {
        currentSettings.autoRaise.nodes = nodes.filter((n) => String(n.nodeId) !== String(freshNode.nodeId));
        await chrome.storage.local.set({ fphSettings: currentSettings });
        syncRaiseButtonVisual(btn, freshNode);
        showToast(`Раздел «${freshNode.title}» убран из автоподнятия.`, 'warn');
        return;
      }

      // Not saved OR saved while globally disabled -> register + enable + immediately raise/sync cooldown
      const deduped = nodes.filter((n) => String(n.nodeId) !== String(freshNode.nodeId));
      deduped.push(freshNode);
      currentSettings.autoRaise.nodes = deduped;
      currentSettings.autoRaise.enabled = true;

      await new Promise((resolve) => {
        safeSend({ type: 'FPH_REGISTER_NODE', node: freshNode }, async (res) => {
          if (res?.ok && res?.nodes) {
            currentSettings.autoRaise.nodes = res.nodes;
          } else {
            try {
              await chrome.storage.local.set({ fphSettings: currentSettings });
            } catch (_) {}
          }
          currentSettings.autoRaise.enabled = true;
          resolve();
        });
      });

      await runImmediateRaiseForNode(
        freshNode,
        saved ? 'Автоподнятие включено!' : 'Добавлено в автоподнятие!'
      );
    });

    // Place neatly inline next to "Ваши предложения" & "★ В избранное"
    const h1 = document.querySelector('h1.page-header, .content-with-cd h1, .content-with-cd-wide h1, h1');
    const favBtn = h1?.querySelector('.fph-fav-btn');
    if (favBtn) {
      favBtn.insertAdjacentElement('afterend', btn);
    } else if (h1) {
      h1.appendChild(btn);
    } else {
      raiseBtn.insertAdjacentElement('afterend', btn);
    }
  }

  function parseRaiseCooldownMs(msg) {
    const raw = String(msg || '').toLowerCase();
    if (!raw) return null;

    let hours = 0;
    let mins = 0;
    let secs = 0;
    let matched = false;

    const hMatch = raw.match(/(\d+)\s*(?:ч(?:ас(?:а|ов)?)?\.?|h(?:our(?:s)?)?)/i);
    if (hMatch) {
      hours = parseInt(hMatch[1], 10);
      matched = true;
    }
    const mMatch = raw.match(/(\d+)\s*(?:мин(?:ут(?:у|ы)?)?\.?|m(?:in(?:ute(?:s)?)?)?)/i);
    if (mMatch) {
      mins = parseInt(mMatch[1], 10);
      matched = true;
    }
    const sMatch = raw.match(/(\d+)\s*(?:сек(?:унд(?:у|ы)?)?\.?|s(?:ec(?:ond(?:s)?)?)?)/i);
    if (sMatch) {
      secs = parseInt(sMatch[1], 10);
      matched = true;
    }

    // Handle "через час" / "подождите еще час" / "через минуту" without explicit digit
    if (!hMatch && /(?:через|подождите|ещ[её]|wait)\s+(?:an?\s+)?(?:час|hour)(?![а-яa-z])/i.test(raw)) {
      hours = 1;
      matched = true;
    }
    if (!mMatch && /(?:через|подождите|ещ[её]|wait)\s+(?:a\s+)?(?:минут[уы]|minute)(?![а-яa-z])/i.test(raw)) {
      mins = 1;
      matched = true;
    }
    if (!matched && /(?:меньше\s+минут|несколько\s+секунд|less\s+than\s+a\s+minute|few\s+seconds)/i.test(raw)) {
      secs = 55;
      matched = true;
    }

    if (!matched) return null;
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    return totalMs > 0 ? totalMs : null;
  }

  function extractModalRaiseData(modalHtml) {
    if (!modalHtml || typeof modalHtml !== 'string') {
      return { nodeIds: [], gameId: '', nodeId: '' };
    }
    try {
      const doc = new DOMParser().parseFromString(modalHtml, 'text/html');
      const box = doc.querySelector('.raise-box');
      const gameId = box?.getAttribute('data-game') || '';
      const nodeId = box?.getAttribute('data-node') || '';
      const boxes = Array.from(doc.querySelectorAll('input[type="checkbox"]'));
      const checked = boxes.filter((el) => el.checked || el.hasAttribute('checked')).map((el) => el.value).filter(Boolean);
      const all = boxes.map((el) => el.value).filter(Boolean);
      const unique = Array.from(new Set(checked.length ? checked : all));
      if (unique.length) return { nodeIds: unique, gameId, nodeId };
    } catch (_) {}

    // Regex fallback matching any checkbox input with numeric value
    const allIds = [];
    const checkedIds = [];
    const inputRe = /<input\b[^>]*>/gi;
    let m;
    while ((m = inputRe.exec(modalHtml)) !== null) {
      const tag = m[0];
      if (!/type\s*=\s*["']?checkbox["']?/i.test(tag)) continue;
      const vm = tag.match(/value\s*=\s*["']?(\d+)["']?/i);
      if (!vm) continue;
      if (!allIds.includes(vm[1])) allIds.push(vm[1]);
      if (/\bchecked\b/i.test(tag) && !checkedIds.includes(vm[1])) checkedIds.push(vm[1]);
    }
    const gm = modalHtml.match(/data-game\s*=\s*["'](\d+)["']/i);
    const nm = modalHtml.match(/data-node\s*=\s*["'](\d+)["']/i);
    return {
      nodeIds: checkedIds.length ? checkedIds : allIds,
      gameId: gm ? gm[1] : '',
      nodeId: nm ? nm[1] : ''
    };
  }

  async function resolveNodeGameId(node) {
    if (node.gameId) return String(node.gameId);
    const cur = detectCurrentTradeNode();
    if (cur && String(cur.nodeId) === String(node.nodeId) && cur.gameId) {
      return String(cur.gameId);
    }
    try {
      const url = node.url || `https://funpay.com/lots/${node.nodeId}/trade`;
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) return '';
      const html = await res.text();
      const gm =
        html.match(/js-lot-raise[^>]*data-game\s*=\s*["'](\d+)["']|data-game\s*=\s*["'](\d+)["'][^>]*js-lot-raise/i) ||
        html.match(/data-game\s*=\s*["'](\d+)["']/i);
      return gm ? (gm[1] || gm[2] || '') : '';
    } catch (_) {
      return '';
    }
  }

  async function postRaisePayload(params) {
    const res = await fetch('https://funpay.com/lots/raise', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json, text/javascript, */*; q=0.01'
      },
      body: params.toString()
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_) {}
    return { ok: res.ok, status: res.status, json, text };
  }

  async function raiseSingleNode(node) {
    const gameId = await resolveNodeGameId(node);
    const body = new URLSearchParams();
    if (gameId) body.set('game_id', String(gameId));
    body.set('node_id', String(node.nodeId));

    let resp = await postRaisePayload(body);
    let json = resp.json;

    // Handle FunPay multi-category modal (matches FunPay lots.min.js: input[type="checkbox"])
    if (json && json.modal) {
      const modalData = extractModalRaiseData(json.modal);
      const modalNodeIds = modalData.nodeIds.length ? modalData.nodeIds : [String(node.nodeId)];
      const body2 = new URLSearchParams();
      const effGame = modalData.gameId || gameId;
      const effNode = modalData.nodeId || String(node.nodeId);
      if (effGame) body2.set('game_id', String(effGame));
      body2.set('node_id', String(effNode));
      for (const nid of modalNodeIds) body2.append('node_ids[]', String(nid));
      resp = await postRaisePayload(body2);
      json = resp.json;
    }

    // FunPay's lots.min.js treats `!json.error && !json.modal` as success (error may be 0, false, or omitted)
    if (resp.ok && json && !json.modal && !json.error) {
      return {
        raised: true,
        gameId,
        msg: json.msg || 'Лоты подняты',
        cooldownMs: 4 * 3600 * 1000 + 45 * 1000
      };
    }

    const msg =
      json?.msg ||
      (resp.status === 401 || resp.status === 403 ? 'Требуется вход на FunPay' : `Ответ сервера (${resp.status})`);
    const parsedCd = parseRaiseCooldownMs(msg);
    return {
      raised: false,
      gameId,
      msg,
      cooldownMs: parsedCd ? parsedCd + 15000 : null
    };
  }

  async function handleAutoRaiseRequest(nodes) {
    const list = Array.isArray(nodes) && nodes.length ? nodes : [];
    const currentNode = detectCurrentTradeNode();

    // If user hasn't saved specific nodes yet, try current trade page
    const targets = list.length ? list : (currentNode ? [currentNode] : []);

    if (!targets.length) {
      return {
        ok: false,
        raisedCount: 0,
        message: 'Нет разделов для поднятия. Откройте страницу своих предложений (/lots/.../trade) и нажмите «+ В автоподнятие».'
      };
    }

    let raisedCount = 0;
    const details = [];
    let minCooldownMs = null;
    const resolvedGames = {};

    for (const node of targets) {
      try {
        const result = await raiseSingleNode(node);
        if (result.gameId) resolvedGames[String(node.nodeId)] = result.gameId;
        if (result.raised) {
          raisedCount++;
          details.push(`${node.title}: поднято`);
        } else {
          details.push(`${node.title}: ${result.msg}`);
        }
        if (result.cooldownMs && (minCooldownMs === null || result.cooldownMs < minCooldownMs)) {
          minCooldownMs = result.cooldownMs;
        }
      } catch (err) {
        details.push(`${node.title}: ошибка запроса`);
      }
      if (targets.length > 1) await delay(1200);
    }

    const nextRaiseAt = minCooldownMs ? Date.now() + minCooldownMs : null;
    const summary = raisedCount > 0
      ? `Поднято разделов: ${raisedCount} из ${targets.length}.`
      : `Поднятие не выполнено (${details[0] || 'таймаут еще не прошёл'}).`;

    showToast(summary, raisedCount > 0 ? 'success' : 'warn');
    return { ok: raisedCount > 0, raisedCount, message: summary, nextRaiseAt, resolvedGames };
  }

  function renderNavbarRaiseTimer() {
    // Navbar raise/timer button intentionally removed per user request
    document.querySelector('.fph-nav-raise-item')?.remove();
  }

  /* ------------------- 3. Chat Templates & Auto-Reply ------------------ */

  function getChatInputElements() {
    const form = document.querySelector('.chat-form, form.chat-form');
    if (!form) return null;
    const textarea = form.querySelector('textarea.form-control, textarea[name="content"], textarea');
    const submitBtn = form.querySelector('button[type="submit"], .chat-form-btn button');
    if (!textarea) return null;
    return { form, textarea, submitBtn };
  }

  function insertAndSendChatMessage(text, autoSend = false) {
    const els = getChatInputElements();
    if (!els) return false;
    els.textarea.focus();
    els.textarea.value = text;
    els.textarea.dispatchEvent(new Event('input', { bubbles: true }));
    els.textarea.dispatchEvent(new Event('change', { bubbles: true }));

    if (autoSend && els.submitBtn) {
      els.submitBtn.click();
    }
    return true;
  }

  function renderQuickReplyBar(force = false) {
    const existing = document.querySelector('.fph-quick-bar');
    const showTemplates = Boolean(currentSettings?.chat?.showQuickReplies);
    const hasCrm = Boolean(window.FPHCrmChat);

    if (!showTemplates && !hasCrm) {
      existing?.remove();
      return;
    }

    // Show only in private/order chats (never in public Secret Chat on homepage)
    const els = getChatInputElements();
    const chatForm = els?.form;
    const chatRoot = chatForm?.closest('.chat');
    const isPublicFloodChat =
      location.pathname === '/' ||
      location.pathname === '/en/' ||
      chatRoot?.dataset?.name === 'flood' ||
      /торговля в чате запрещена/i.test(els?.textarea?.placeholder || '');
    const noDialogOpen = location.pathname.startsWith('/chat') && !new URLSearchParams(location.search).get('node');
    if (!chatForm || !els.textarea.offsetParent || noDialogOpen || isPublicFloodChat) {
      existing?.remove();
      return;
    }

    const templates = showTemplates ? (currentSettings.chat.templates || []) : [];
    if (!templates.length && !hasCrm) {
      existing?.remove();
      return;
    }

    const activeBuyer = window.FPHCrmChat?.getActiveChatBuyer?.() || '';
    const unconf = activeBuyer ? window.FPHCrmChat?.detectCurrentPageUnconfirmedOrder?.(activeBuyer) : null;
    const afkOn = Boolean(currentSettings?.chat?.afkEnabled);
    const barSig = `${activeBuyer}|${unconf?.orderId || ''}|${afkOn ? '1' : '0'}`;

    // Already rendered and nothing changed — do NOT touch the DOM (prevents observer loop)
    if (existing && !force && existing.nextElementSibling === chatForm && existing.dataset.fphSig === barSig) return;

    const bar = existing || document.createElement('div');
    // Preserve external extension buttons (e.g. FunPay Stalcraft) when rebuilding bar
    const externalBtns = Array.from(bar.querySelectorAll('.fpsc-barter-trigger'));
    bar.className = 'fph-quick-bar';
    bar.dataset.fphSig = barSig;
    bar.innerHTML = '';
    for (const extBtn of externalBtns) bar.appendChild(extBtn);

    if (window.FPHCrmChat) {
      const trBtn = document.createElement('button');
      trBtn.type = 'button';
      trBtn.className = 'fph-quick-btn fph-tr-trigger';
      trBtn.textContent = '🌐 Перевод';
      trBtn.title = 'С текстом в поле — перевести ответ (RU↔EN, Shift+клик — оригинал). С пустым полем — перевести чат.';
      trBtn.addEventListener('click', (e) => {
        const cur = getChatInputElements();
        window.FPHCrmChat.handleUnifiedTranslate(cur?.textarea, e.shiftKey, showToast);
      });
      bar.appendChild(trBtn);

      const afkBtn = document.createElement('button');
      afkBtn.type = 'button';
      afkBtn.className = `fph-quick-btn fph-afk-trigger ${afkOn ? 'is-active' : ''}`;
      afkBtn.textContent = afkOn ? '💤 AFK: ВКЛ' : '💤 AFK';
      afkBtn.title = afkOn
        ? 'Режим «Нет на месте» включён — клик выключит автоответ AFK'
        : 'Включить режим «Нет на месте (AFK)» — будет отвечать покупателям автоматически';
      afkBtn.addEventListener('click', async () => {
        if (!currentSettings) return;
        currentSettings.chat.afkEnabled = !Boolean(currentSettings.chat.afkEnabled);
        await chrome.storage.local.set({ fphSettings: currentSettings });
        renderQuickReplyBar(true);
        showToast(
          currentSettings.chat.afkEnabled ? 'Режим «Нет на месте (AFK)» включён' : 'Режим AFK выключен',
          currentSettings.chat.afkEnabled ? 'warn' : 'info'
        );
      });
      bar.appendChild(afkBtn);

      if (unconf) {
        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'fph-quick-btn fph-remind-trigger';
        remBtn.textContent = `🔔 Напомнить (${unconf.orderId})`;
        remBtn.title = 'Вставить вежливое напоминание о подтверждении заказа и отзыве (Shift+клик — сразу отправить)';
        remBtn.addEventListener('click', (e) => {
          const msg = window.FPHCrmChat.buildReminderText(unconf.orderId, '');
          insertAndSendChatMessage(msg, e.shiftKey);
        });
        bar.appendChild(remBtn);
      }
    }

    if (templates.length) {
      const title = document.createElement('span');
      title.className = 'fph-quick-title';
      title.textContent = 'Шаблоны:';
      bar.appendChild(title);

      for (const tpl of templates) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fph-quick-btn';
        btn.textContent = tpl.label;
        btn.title = `${tpl.text}\n(Клик — вставить, Shift+клик — сразу отправить)`;
        btn.addEventListener('click', (e) => {
          insertAndSendChatMessage(tpl.text, e.shiftKey);
        });
        bar.appendChild(btn);
      }
    }

    if (bar.nextElementSibling !== chatForm) {
      chatForm.parentElement?.insertBefore(bar, chatForm);
    }
  }

  function setupAutoResponder() {
    const msgList = document.querySelector('.chat-message-list, .chat-msg-list');
    if (!msgList || msgList.dataset.fphObserved) return;
    msgList.dataset.fphObserved = '1';

    // Mark existing messages as already seen so we never reply to old history
    msgList.querySelectorAll('.chat-msg-item').forEach((item) => {
      const id = item.id || item.dataset.id || item.textContent.slice(0, 80);
      processedMessageIds.add(id);
    });

    const observer = new MutationObserver(() => {
      const autoReplyOn = Boolean(currentSettings?.chat?.autoReplyEnabled);
      const afkOn = Boolean(currentSettings?.chat?.afkEnabled);
      if (!autoReplyOn && !afkOn) return;

      const items = msgList.querySelectorAll('.chat-msg-item');
      if (!items.length) return;
      const lastItem = items[items.length - 1];
      const msgId = lastItem.id || lastItem.dataset.id || lastItem.textContent.slice(0, 80);

      if (processedMessageIds.has(msgId)) return;
      processedMessageIds.add(msgId);

      // Skip own messages or system notifications
      if (
        lastItem.classList.contains('chat-msg-with-head') === false &&
        lastItem.querySelector('.chat-msg-author-link') === null &&
        lastItem.classList.contains('chat-msg-system')
      ) {
        return;
      }

      const myName = document.querySelector('.user-link-name')?.textContent?.trim();
      const authorName = lastItem.querySelector('.chat-msg-author-link')?.textContent?.trim();
      if (myName && authorName && myName === authorName) return;

      const textEl = lastItem.querySelector('.chat-msg-text');
      const incomingRaw = (textEl?.textContent || '').trim();
      const incomingText = incomingRaw.toLowerCase();
      if (!incomingText) return;

      const chatKey = location.search || authorName || 'active_chat';
      const cooldownMs = Math.max(5, Number(currentSettings.chat.autoReplyCooldownSec) || 60) * 1000;

      const lastReplyTime = autoReplyCooldownMap.get(chatKey) || 0;
      if (Date.now() - lastReplyTime < cooldownMs) return;

      // Priority 1: AFK "Not at PC" auto-responder
      if (afkOn) {
        const afkMsg = (currentSettings.chat.afkMessage || '').trim();
        if (afkMsg) {
          autoReplyCooldownMap.set(chatKey, Date.now());
          insertAndSendChatMessage(afkMsg, true);
          showToast('AFK-автоответ отправлен в чат', 'info');
          safeSend({
            type: 'FPH_LOG',
            text: `AFK-автоответ отправлен (${authorName || 'чат'}).`,
            level: 'info'
          });
          return;
        }
      }

      if (!autoReplyOn) return;

      const rules = (currentSettings.chat.autoReplyRules || []).filter((r) => r.enabled && r.keyword);
      const matched = rules.find((r) => incomingText.includes(r.keyword.toLowerCase()));
      if (!matched) return;

      autoReplyCooldownMap.set(chatKey, Date.now());
      insertAndSendChatMessage(matched.reply, true);
      showToast(`Автоответчик сработал по слову «${matched.keyword}»`, 'success');
      safeSend({
        type: 'FPH_LOG',
        text: `Автоответчик ответил в чате (ключ: «${matched.keyword}»).`,
        level: 'success'
      });
    });

    observer.observe(msgList, { childList: true, subtree: true });
  }

  /* ------------------ 4. Sales Stats & Revenue Widget ------------------ */

  function parsePrice(text) {
    if (!text) return null;
    const cleaned = text.replace(/\u00A0/g, ' ').trim();
    const numMatch = cleaned.match(/[\d\s]+[.,]?\d*/);
    if (!numMatch) return null;
    const amount = parseFloat(numMatch[0].replace(/\s+/g, '').replace(',', '.'));
    if (Number.isNaN(amount)) return null;

    let currency = '₽';
    if (cleaned.includes('$') || cleaned.includes('USD')) currency = '$';
    else if (cleaned.includes('€') || cleaned.includes('EUR')) currency = '€';
    return { amount, currency };
  }

  function renderSalesStats() {
    if (!/^\/(?:en\/)?orders\/(?:trade\/?)?$/i.test(location.pathname)) return;
    if (window.FPHAnalytics?.renderAnalyticsDashboard) {
      window.FPHAnalytics.renderAnalyticsDashboard(
        currentSettings,
        (snapshotCore) => {
          const sig = JSON.stringify(snapshotCore);
          if (sig !== lastStatsSignature) {
            lastStatsSignature = sig;
            safeSend({
              type: 'FPH_SAVE_STATS',
              snapshot: { updatedAt: Date.now(), ...snapshotCore }
            });
          }
        },
        showToast
      );
    }
  }

  /* ------------------ 4b. Profile Lot Management Bar ------------------- */

  function injectProfileLotToolbar() {
    if (!/^\/users\/\d+/.test(location.pathname)) return;
    if (document.querySelector('.fph-profile-bar')) return;

    const firstOffer = document.querySelector('.offer');
    if (!firstOffer) return;

    const bar = document.createElement('div');
    bar.className = 'fph-profile-bar';
    bar.innerHTML = `
      <div class="fph-profile-bar-title">Управление лотами <span class="fph-badge">FunPay Helper</span></div>
      <div class="fph-profile-bar-actions">
        <button type="button" class="fph-an-btn" data-act="export-lots">Экспорт лотов (JSON)</button>
      </div>
      <input type="search" class="fph-profile-search" placeholder="Поиск лотов: раздел, сервер или название...">
    `;

    firstOffer.parentElement?.insertBefore(bar, firstOffer);

    bar.querySelector('[data-act="raise-all"]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const origText = btn.textContent;
      btn.textContent = 'Поднимаем...';

      try {
        // Discover all /lots/{nodeId}/trade links right on the profile page
        const editLinks = Array.from(document.querySelectorAll('.offer a[href*="/lots/"][href*="/trade"]'));
        const discoveredNodes = [];
        const seenIds = new Set();

        for (const a of editLinks) {
          const href = a.href;
          const m = href.match(/\/lots\/(\d+)\/trade/);
          if (!m || seenIds.has(m[1])) continue;
          seenIds.add(m[1]);
          const nodeId = m[1];
          const sec = a.closest('.offer');
          const title = sec?.querySelector('.offer-list-title a, .offer-list-title')?.textContent?.trim() || `Раздел #${nodeId}`;

          // Fetch trade page to get exact data-game attribute
          let gameId = '';
          try {
            const resp = await fetch(href, { credentials: 'include' });
            const html = await resp.text();
            const gm = html.match(/data-game=["'](\d+)["']/);
            if (gm) gameId = gm[1];
          } catch (_) {}

          const node = { gameId, nodeId, title, url: href };
          discoveredNodes.push(node);
          safeSend({ type: 'FPH_REGISTER_NODE', node });
        }

        const targets = discoveredNodes.length
          ? discoveredNodes
          : (currentSettings?.autoRaise?.nodes || []);

        if (!targets.length) {
          showToast('Не удалось найти разделы для поднятия. Откройте свой профиль или страницу /lots/.../trade.', 'warn');
        } else {
          const raiseRes = await handleAutoRaiseRequest(targets);
          if (raiseRes?.nextRaiseAt) {
            safeSend({
              type: 'FPH_SET_NEXT_RAISE',
              nextRaiseAt: raiseRes.nextRaiseAt,
              summary: raiseRes.message
            }, () => {
              if (currentSettings?.autoRaise) currentSettings.autoRaise.nextRaiseAt = raiseRes.nextRaiseAt;
              renderNavbarRaiseTimer();
            });
          }
        }
      } finally {
        btn.disabled = false;
        btn.textContent = origText;
      }
    });

    bar.querySelector('[data-act="export-lots"]')?.addEventListener('click', () => {
      const offers = [];
      document.querySelectorAll('.offer').forEach((sec) => {
        const category = sec.querySelector('.offer-list-title a, .offer-list-title')?.textContent?.trim() || '';
        sec.querySelectorAll('.tc-item').forEach((row) => {
          offers.push({
            category,
            server: row.querySelector('.tc-server')?.textContent?.trim() || '',
            description: row.querySelector('.tc-desc-text')?.textContent?.trim() || '',
            amount: row.querySelector('.tc-amount')?.textContent?.trim() || '',
            price: row.querySelector('.tc-price')?.textContent?.trim() || '',
            href: row.getAttribute('href') || ''
          });
        });
      });
      const blob = new Blob([JSON.stringify(offers, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `funpay-lots-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Экспортировано лотов: ${offers.length}`, 'success');
    });

    bar.querySelector('.fph-profile-search')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('.offer').forEach((sec) => {
        const catText = (sec.querySelector('.offer-list-title')?.textContent || '').toLowerCase();
        let visibleInSec = 0;
        sec.querySelectorAll('.tc-item').forEach((row) => {
          const text = `${catText} ${row.textContent || ''}`.toLowerCase();
          const match = !q || text.includes(q);
          row.style.display = match ? '' : 'none';
          if (match) visibleInSec++;
        });
        sec.style.display = !q || visibleInSec > 0 ? '' : 'none';
      });
    });
  }

  /* ------------------ 5. Notifications & Badge Watcher ----------------- */

  function readCounter(selector) {
    const el = document.querySelector(selector);
    if (!el) return 0;
    const num = parseInt(el.textContent.replace(/\D+/g, ''), 10);
    return Number.isNaN(num) ? 0 : num;
  }

  function checkNavbarCounters() {
    if (!contextAlive || !isContextAlive()) {
      shutdown();
      return;
    }
    const unreadChat = readCounter('.badge-chat');
    const activeOrders = readCounter('.badge-trade');
    const total = unreadChat + activeOrders;

    if (total !== lastBadgeCount) {
      lastBadgeCount = total;
      safeSend({ type: 'FPH_UPDATE_BADGE', count: total });
    }

    if (lastUnreadChat !== null && unreadChat > lastUnreadChat) {
      playNotificationSound('message');
      safeSend({
        type: 'FPH_NOTIFY',
        category: 'message',
        title: 'Новое сообщение на FunPay',
        body: `Непрочитанных сообщений: ${unreadChat}`
      });
    }

    if (lastActiveOrders !== null && activeOrders > lastActiveOrders) {
      playNotificationSound('order');
      safeSend({
        type: 'FPH_NOTIFY',
        category: 'order',
        title: 'Новый заказ на FunPay!',
        body: `Активных продаж: ${activeOrders}`
      });
    }

    lastUnreadChat = unreadChat;
    lastActiveOrders = activeOrders;
  }

  /* ------------------------ Message Listener --------------------------- */

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'FPH_RUN_AUTO_RAISE') {
      handleAutoRaiseRequest(message.nodes).then(sendResponse);
      return true;
    }
    if (message.type === 'FPH_REFRESH_STATS') {
      renderSalesStats();
      sendResponse({ ok: true });
      return false;
    }
  });

  /* ---------------------------- Bootstrap ------------------------------ */

  function getPowerToolsCallbacks() {
    return {
      showToast,
      saveSettings: async (nextSettings) => {
        currentSettings = nextSettings;
        await chrome.storage.local.set({ fphSettings: currentSettings });
      },
      triggerRaise: () => {
        safeSend({ type: 'FPH_MANUAL_RAISE' }, async (res) => {
          await loadSettings();
          renderNavbarRaiseTimer();
          if (res?.message) showToast(res.message, res.ok ? 'success' : 'warn');
        });
      },
      openThemes: () => {
        document.querySelector('.fph-nav-themes-link')?.click();
      }
    };
  }

  function getHelperPageApi() {
    return {
      showToast,
      applyTheme,
      saveSettings: async (nextSettings) => {
        currentSettings = nextSettings;
        await chrome.storage.local.set({ fphSettings: currentSettings });
      },
      triggerRaise: () => {
        safeSend({ type: 'FPH_MANUAL_RAISE' }, async (res) => {
          await loadSettings();
          renderNavbarRaiseTimer();
          if (res?.message) showToast(res.message, res.ok ? 'success' : 'warn');
        });
      }
    };
  }

  async function init() {
    await Promise.all([
      loadSettings(),
      window.FPHCrmChat?.ensureCache ? window.FPHCrmChat.ensureCache() : Promise.resolve()
    ]);
    applyTheme(currentSettings);
    injectProfileLotToolbar();
    if (window.FPHThemes) {
      const saveSettingsFromPage = async (nextSettings) => {
        currentSettings = nextSettings;
        await chrome.storage.local.set({ fphSettings: currentSettings });
      };
      window.FPHThemes.applyProfileBanner(currentSettings);
      setTimeout(() => window.FPHThemes?.applyProfileBanner(currentSettings), 350);
      window.FPHThemes.injectBannerButton(() => currentSettings, saveSettingsFromPage, showToast);
      window.FPHThemes.injectNavbarThemeButton(() => currentSettings, saveSettingsFromPage, applyTheme, showToast);
    }
    renderNavbarRaiseTimer();
    window.FPHPowerTools?.initPowerTools(currentSettings, getPowerToolsCallbacks());
    injectTradeNodeRegisterButton();
    if (currentSettings?.autoRaise?.enabled && currentSettings?.autoRaise?.nodes?.length) {
      safeSend({ type: 'FPH_ENSURE_RAISE_ALARM' });
    }
    window.FPHClub?.initClub(currentSettings, showToast);
    if (window.FPHHelperPage?.isHelperPage?.()) {
      await window.FPHHelperPage.mountHelperPage(currentSettings, getHelperPageApi());
    }
    renderQuickReplyBar();
    setupAutoResponder();
    renderSalesStats();
    window.FPHChatPro?.refreshChatPro(currentSettings, showToast);
    window.FPHFinanceTools?.initFinanceTools(currentSettings, showToast);
    window.FPHCrmChat?.renderClientCrmPanel({
      onInsertMessage: insertAndSendChatMessage,
      showToast
    });
    window.FPHCrmChat?.injectMessageTranslateButtons();
    window.FPHMarketTools?.initCompetitorMonitor(currentSettings, showToast);
    window.FPHMarketTools?.initOfferEditCalculator(currentSettings, showToast);
    tagInlineGameChatBar();
    checkNavbarCounters();

    // Watch for dynamic updates (chat switching via AJAX) — debounced,
    // and ignoring mutations caused by our own elements
    let scheduled = false;
    const bodyObserver = new MutationObserver((mutations) => {
      if (scheduled) return;
      const relevant = mutations.some((m) => {
        const t = m.target;
        return !(
          t instanceof Element &&
          t.closest(
            '.fph-quick-bar, .fph-toast-container, .fph-stats-card, .fph-analytics-wrap, .fph-profile-bar, .fph-modal-overlay, .fph-custom-banner, .fph-nav-themes-item, .fph-nav-raise-item, .fph-nav-hub-item, .fph-nav-tool-item, .fph-page-root, .fph-crm-card, .fph-crm-badges, .fph-msg-tr-btn, .fph-msg-translated, .fph-comp-wrap, .fph-profit-calc, .fph-chat-tools, .fph-slash-menu, .fph-quote-hover-btn, .fph-rev-quick-bar, .fph-fin-wrap, .fph-order-copy-btn, .fph-cmdk-overlay, .fph-hub-overlay, .fph-fav-btn, .fph-raise-toggle, .fph-ambient-canvas, .fph-net-price-tag, .fph-club-drawer-wrap, .fph-club-badge, .fph-club-profile-pill, .fpsc-quick-bar, .fpsc-barter-panel, .fpsc-barter-hint, .fpsc-client-card, .fpsc-lot-chips-bar, .fpsc-toast-container'
          )
        );
      });
      if (!relevant) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        renderQuickReplyBar();
        setupAutoResponder();
        tagInlineGameChatBar();
        window.FPHChatPro?.refreshChatPro(currentSettings, showToast);
        window.FPHFinanceTools?.initFinanceTools(currentSettings, showToast);
        window.FPHClub?.decorateFunPayWithClub(currentSettings);
        window.FPHCrmChat?.renderClientCrmPanel({
          onInsertMessage: insertAndSendChatMessage,
          showToast
        });
        window.FPHCrmChat?.injectMessageTranslateButtons();
      }, 400);
    });
    bodyObserverRef = bodyObserver;
    if (document.body) {
      bodyObserver.observe(document.body, { childList: true, subtree: true });
    }

    counterTimer = setInterval(() => {
      checkNavbarCounters();
      renderNavbarRaiseTimer();
    }, 10000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
