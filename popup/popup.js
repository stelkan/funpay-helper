(() => {
  'use strict';

  let settings = null;

  const $ = (id) => document.getElementById(id);

  async function loadSettings() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'FPH_GET_SETTINGS' }, (res) => {
        settings = res?.settings || null;
        resolve(settings);
      });
    });
  }

  async function saveSettings() {
    if (!settings) return;
    await chrome.storage.local.set({ fphSettings: settings });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function playPreviewSound(preset, slot = 'message') {
    if (!preset || preset === 'none') return;
    if (preset === 'custom') {
      try {
        const data = await chrome.storage.local.get('fphCustomSounds');
        const map = data?.fphCustomSounds || {};
        const entry = map[slot] || map.message || map.order;
        if (entry?.dataUrl) {
          const audio = new Audio(entry.dataUrl);
          audio.volume = Math.min(1, Math.max(0.05, Number(settings?.notifications?.soundVolume ?? 0.8)));
          audio.play().catch(() => {});
        }
      } catch (_) {}
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const tone = (freq, start, dur, type = 'sine', peak = 0.08, endFreq = null) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        const t0 = ctx.currentTime + start;
        osc.frequency.setValueAtTime(freq, t0);
        if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      };
      if (preset === 'chime') {
        tone(784, 0, 0.18, 'sine', 0.08);
        tone(1046.5, 0.09, 0.24, 'sine', 0.07);
      } else if (preset === 'crystal') {
        tone(1174.66, 0, 0.22, 'triangle', 0.07);
        tone(1567.98, 0.07, 0.26, 'sine', 0.06);
        tone(2093.0, 0.14, 0.34, 'sine', 0.045);
      } else if (preset === 'drop') {
        tone(980, 0, 0.11, 'sine', 0.09, 440);
        tone(640, 0.09, 0.15, 'sine', 0.06, 920);
      } else if (preset === 'retro') {
        tone(523.25, 0, 0.07, 'square', 0.04);
        tone(659.25, 0.07, 0.07, 'square', 0.04);
        tone(783.99, 0.14, 0.11, 'square', 0.04);
      } else if (preset === 'cash') {
        tone(1318.5, 0, 0.12, 'triangle', 0.09);
        tone(1975.5, 0.08, 0.22, 'sine', 0.08);
        tone(2637.0, 0.15, 0.30, 'sine', 0.055);
      }
    } catch (_) {}
  }

  /* ------------------------------ Tabs ------------------------------ */

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      $(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  /* --------------------------- Renderers ---------------------------- */

  function renderAll() {
    if (!settings) return;

    // Auto-raise
    $('raiseEnabled').checked = Boolean(settings.autoRaise.enabled);
    renderNodes();

    // Chat
    $('showQuickReplies').checked = Boolean(settings.chat.showQuickReplies);
    $('autoReplyEnabled').checked = Boolean(settings.chat.autoReplyEnabled);
    $('autoReplyCooldown').value = settings.chat.autoReplyCooldownSec || 60;
    $('afkEnabled').checked = Boolean(settings.chat.afkEnabled);
    $('afkMessage').value = settings.chat.afkMessage || '';
    $('enableDrafts').checked = settings.chat.enableDrafts !== false;
    $('enablePinsAndFilters').checked = settings.chat.enablePinsAndFilters !== false;
    $('enableSlashCommands').checked = settings.chat.enableSlashCommands !== false;
    $('enableQuotes').checked = settings.chat.enableQuotes !== false;
    renderTemplates();
    renderRules();

    // Stats
    $('showStatsWidget').checked = Boolean(settings.stats.showWidgetOnOrders);
    $('showPurchasesWidget').checked = settings.stats.showWidgetOnPurchases !== false;
    $('showFinanceWidget').checked = settings.stats.showFinanceWidget !== false;
    $('commissionPercent').value = settings.stats.commissionPercent || 0;
    renderStats();

    // Theme & notifications
    $('darkEnabled').checked = Boolean(settings.theme.darkEnabled);
    $('glassEnabled').checked = settings.theme.glassEnabled !== false;
    $('wallpaperPreset').value = settings.theme.wallpaperPreset || 'aurora';
    $('wallpaperUrl').value = settings.theme.wallpaperUrl || '';
    $('bgDim').value = settings.theme.bgDim ?? 0.42;
    $('compactTables').checked = Boolean(settings.theme.compactTables);
    $('highlightUnread').checked = Boolean(settings.theme.highlightUnread);
    $('privacyMode').checked = Boolean(settings.theme.privacyMode);
    $('ambientEffect').value = settings.theme.ambientEffect || 'none';

    const pal = settings.theme.palette || {
      mode: 'theme',
      accent: '#e11d48',
      glassColor: '#120b12',
      glassOpacity: 0.74,
      textColor: '#e6eaf2'
    };
    $('paletteCustomMode').checked = pal.mode === 'custom';
    $('paletteAccent').value = pal.accent || '#e11d48';
    $('paletteGlassColor').value = pal.glassColor || '#120b12';
    $('paletteTextColor').value = pal.textColor || '#e6eaf2';
    $('paletteGlassOpacity').value = pal.glassOpacity ?? 0.74;

    $('notifEnabled').checked = Boolean(settings.notifications.enabled);
    $('notifMessage').checked = Boolean(settings.notifications.onNewMessage);
    $('notifOrder').checked = Boolean(settings.notifications.onNewOrder);
    $('notifRaise').checked = Boolean(settings.notifications.onAutoRaise);
    $('notifSound').checked = Boolean(settings.notifications.soundEnabled);
    $('messageSound').value = settings.notifications.messageSound || 'chime';
    $('orderSound').value = settings.notifications.orderSound || 'cash';

    renderLogs();
  }

  function renderNodes() {
    const container = $('nodesList');
    const nodes = settings.autoRaise.nodes || [];
    if (!nodes.length) {
      container.innerHTML = '<div class="hint">Список разделов пока пуст.</div>';
      return;
    }
    container.innerHTML = nodes
      .map(
        (n, idx) => `
      <div class="list-item">
        <div class="list-item-main">
          <div class="list-item-title">${escapeHtml(n.title)}</div>
          <div class="list-item-sub">ID раздела: ${escapeHtml(n.nodeId)}</div>
        </div>
        <button class="icon-btn" data-remove-node="${idx}" title="Удалить">×</button>
      </div>
    `
      )
      .join('');

    container.querySelectorAll('[data-remove-node]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        settings.autoRaise.nodes.splice(Number(btn.dataset.removeNode), 1);
        await saveSettings();
        renderNodes();
      });
    });
  }

  function renderTemplates() {
    const container = $('templatesList');
    const list = settings.chat.templates || [];
    if (!list.length) {
      container.innerHTML = '<div class="hint">Шаблонов пока нет.</div>';
      return;
    }
    container.innerHTML = list
      .map(
        (tpl, idx) => `
      <div class="list-item">
        <div class="list-item-main">
          <div class="list-item-title">${escapeHtml(tpl.label)}</div>
          <div class="list-item-sub">${escapeHtml(tpl.text)}</div>
        </div>
        <button class="icon-btn" data-remove-tpl="${idx}" title="Удалить">×</button>
      </div>
    `
      )
      .join('');

    container.querySelectorAll('[data-remove-tpl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        settings.chat.templates.splice(Number(btn.dataset.removeTpl), 1);
        await saveSettings();
        renderTemplates();
      });
    });
  }

  function renderRules() {
    const container = $('rulesList');
    const list = settings.chat.autoReplyRules || [];
    if (!list.length) {
      container.innerHTML = '<div class="hint">Правил автоответа пока нет.</div>';
      return;
    }
    container.innerHTML = list
      .map(
        (rule, idx) => `
      <div class="list-item">
        <div class="list-item-main">
          <div class="list-item-title">Ключ: «${escapeHtml(rule.keyword)}»</div>
          <div class="list-item-sub">${escapeHtml(rule.reply)}</div>
        </div>
        <button class="icon-btn" data-remove-rule="${idx}" title="Удалить">×</button>
      </div>
    `
      )
      .join('');

    container.querySelectorAll('[data-remove-rule]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        settings.chat.autoReplyRules.splice(Number(btn.dataset.removeRule), 1);
        await saveSettings();
        renderRules();
      });
    });
  }

  function renderStats() {
    const container = $('statsSummary');
    const snap = settings.stats.lastSnapshot;
    if (!snap) {
      container.innerHTML =
        '<div class="hint" style="grid-column:1/-1;">Откройте страницу <b>Мои продажи</b> на FunPay, чтобы подсчитать и сохранить статистику.</div>';
      return;
    }

    const commission = Math.min(99, Math.max(0, Number(settings.stats.commissionPercent) || 0));
    const factor = 1 - commission / 100;

    const fmt = (field, applyNet) => {
      const entries = Object.entries(snap.byCurrency || {});
      if (!entries.length) return '0 ₽';
      return entries
        .map(([cur, v]) => `${((applyNet ? v[field] * factor : v[field]) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${cur}`)
        .join(' / ');
    };

    const updated = new Date(snap.updatedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    container.innerHTML = `
      <div class="stat-tile">
        <div class="stat-tile-label">Закрыто (${snap.closedCount})</div>
        <div class="stat-tile-val">${fmt('closed', true)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Сегодня</div>
        <div class="stat-tile-val">${fmt('today', true)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">В процессе (${snap.paidCount})</div>
        <div class="stat-tile-val">${fmt('paid', false)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Возвраты · обн. ${updated}</div>
        <div class="stat-tile-val">${snap.refundedCount}</div>
      </div>
    `;
  }

  function renderLogs() {
    const container = $('logsList');
    const logs = settings.logs || [];
    if (!logs.length) {
      container.innerHTML = '<div class="hint">Событий пока нет.</div>';
      return;
    }
    container.innerHTML = logs
      .map(
        (l) => `
      <div class="log-item ${escapeHtml(l.type)}">
        <span class="log-time">${escapeHtml(l.time)}</span>${escapeHtml(l.text)}
      </div>
    `
      )
      .join('');
  }

  /* ---------------------------- Bindings ---------------------------- */

  function bindEvents() {
    $('raiseEnabled').addEventListener('change', async (e) => {
      settings.autoRaise.enabled = e.target.checked;
      await saveSettings();
    });

    $('showQuickReplies').addEventListener('change', async (e) => {
      settings.chat.showQuickReplies = e.target.checked;
      await saveSettings();
    });

    $('autoReplyEnabled').addEventListener('change', async (e) => {
      settings.chat.autoReplyEnabled = e.target.checked;
      await saveSettings();
    });

    $('autoReplyCooldown').addEventListener('change', async (e) => {
      settings.chat.autoReplyCooldownSec = Math.max(5, Number(e.target.value) || 60);
      e.target.value = settings.chat.autoReplyCooldownSec;
      await saveSettings();
    });

    $('btnAddTemplate').addEventListener('click', async () => {
      const label = $('newTplLabel').value.trim();
      const text = $('newTplText').value.trim();
      if (!label || !text) return;
      settings.chat.templates.push({ id: `tpl_${Date.now()}`, label, text });
      $('newTplLabel').value = '';
      $('newTplText').value = '';
      await saveSettings();
      renderTemplates();
    });

    $('btnAddRule').addEventListener('click', async () => {
      const keyword = $('newRuleKeyword').value.trim();
      const reply = $('newRuleReply').value.trim();
      if (!keyword || !reply) return;
      settings.chat.autoReplyRules.push({ id: `rule_${Date.now()}`, keyword, reply, enabled: true });
      $('newRuleKeyword').value = '';
      $('newRuleReply').value = '';
      await saveSettings();
      renderRules();
    });

    $('afkEnabled').addEventListener('change', async (e) => {
      settings.chat.afkEnabled = e.target.checked;
      await saveSettings();
    });

    $('afkMessage').addEventListener('change', async (e) => {
      settings.chat.afkMessage = e.target.value.trim();
      await saveSettings();
    });

    $('enableDrafts').addEventListener('change', async (e) => {
      settings.chat.enableDrafts = e.target.checked;
      await saveSettings();
    });

    $('enablePinsAndFilters').addEventListener('change', async (e) => {
      settings.chat.enablePinsAndFilters = e.target.checked;
      await saveSettings();
    });

    $('enableSlashCommands').addEventListener('change', async (e) => {
      settings.chat.enableSlashCommands = e.target.checked;
      await saveSettings();
    });

    $('enableQuotes').addEventListener('change', async (e) => {
      settings.chat.enableQuotes = e.target.checked;
      await saveSettings();
    });

    $('showStatsWidget').addEventListener('change', async (e) => {
      settings.stats.showWidgetOnOrders = e.target.checked;
      await saveSettings();
    });

    $('showPurchasesWidget').addEventListener('change', async (e) => {
      settings.stats.showWidgetOnPurchases = e.target.checked;
      await saveSettings();
    });

    $('showFinanceWidget').addEventListener('change', async (e) => {
      settings.stats.showFinanceWidget = e.target.checked;
      await saveSettings();
    });

    $('commissionPercent').addEventListener('change', async (e) => {
      settings.stats.commissionPercent = Math.min(99, Math.max(0, Number(e.target.value) || 0));
      await saveSettings();
      renderStats();
    });

    $('darkEnabled').addEventListener('change', async (e) => {
      settings.theme.darkEnabled = e.target.checked;
      await saveSettings();
    });

    $('glassEnabled').addEventListener('change', async (e) => {
      settings.theme.glassEnabled = e.target.checked;
      await saveSettings();
    });

    $('wallpaperPreset').addEventListener('change', async (e) => {
      settings.theme.wallpaperPreset = e.target.value;
      await saveSettings();
    });

    $('wallpaperUrl').addEventListener('change', async (e) => {
      settings.theme.wallpaperUrl = e.target.value.trim();
      await saveSettings();
    });

    $('bgDim').addEventListener('input', async (e) => {
      settings.theme.bgDim = Number(e.target.value) || 0.42;
      await saveSettings();
    });

    $('compactTables').addEventListener('change', async (e) => {
      settings.theme.compactTables = e.target.checked;
      await saveSettings();
    });

    $('highlightUnread').addEventListener('change', async (e) => {
      settings.theme.highlightUnread = e.target.checked;
      await saveSettings();
    });

    $('privacyMode').addEventListener('change', async (e) => {
      settings.theme.privacyMode = e.target.checked;
      await saveSettings();
    });

    $('ambientEffect').addEventListener('change', async (e) => {
      settings.theme.ambientEffect = e.target.value;
      await saveSettings();
    });

    const ensurePalette = () => {
      if (!settings.theme.palette) {
        settings.theme.palette = {
          mode: 'theme',
          accent: '#e11d48',
          glassColor: '#120b12',
          glassOpacity: 0.74,
          textColor: '#e6eaf2'
        };
      }
      return settings.theme.palette;
    };

    $('paletteCustomMode').addEventListener('change', async (e) => {
      ensurePalette().mode = e.target.checked ? 'custom' : 'theme';
      await saveSettings();
    });

    $('paletteAccent').addEventListener('input', async (e) => {
      const pal = ensurePalette();
      pal.mode = 'custom';
      pal.accent = e.target.value;
      $('paletteCustomMode').checked = true;
      await saveSettings();
    });

    $('paletteGlassColor').addEventListener('input', async (e) => {
      const pal = ensurePalette();
      pal.mode = 'custom';
      pal.glassColor = e.target.value;
      $('paletteCustomMode').checked = true;
      await saveSettings();
    });

    $('paletteTextColor').addEventListener('input', async (e) => {
      const pal = ensurePalette();
      pal.mode = 'custom';
      pal.textColor = e.target.value;
      $('paletteCustomMode').checked = true;
      await saveSettings();
    });

    $('paletteGlassOpacity').addEventListener('input', async (e) => {
      const pal = ensurePalette();
      pal.mode = 'custom';
      pal.glassOpacity = Number(e.target.value) || 0.74;
      $('paletteCustomMode').checked = true;
      await saveSettings();
    });

    document.querySelectorAll('#paletteSwatches .palette-swatch').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pal = ensurePalette();
        pal.mode = 'custom';
        pal.accent = btn.dataset.palAccent;
        pal.glassColor = btn.dataset.palGlass;
        $('paletteCustomMode').checked = true;
        $('paletteAccent').value = pal.accent;
        $('paletteGlassColor').value = pal.glassColor;
        await saveSettings();
      });
    });

    $('btnResetPalette').addEventListener('click', async () => {
      const pal = ensurePalette();
      pal.mode = 'theme';
      $('paletteCustomMode').checked = false;
      await saveSettings();
    });

    $('notifEnabled').addEventListener('change', async (e) => {
      settings.notifications.enabled = e.target.checked;
      await saveSettings();
    });

    $('notifMessage').addEventListener('change', async (e) => {
      settings.notifications.onNewMessage = e.target.checked;
      await saveSettings();
    });

    $('notifOrder').addEventListener('change', async (e) => {
      settings.notifications.onNewOrder = e.target.checked;
      await saveSettings();
    });

    $('notifRaise').addEventListener('change', async (e) => {
      settings.notifications.onAutoRaise = e.target.checked;
      await saveSettings();
    });

    $('notifSound').addEventListener('change', async (e) => {
      settings.notifications.soundEnabled = e.target.checked;
      await saveSettings();
    });

    $('messageSound').addEventListener('change', async (e) => {
      settings.notifications.messageSound = e.target.value;
      playPreviewSound(e.target.value, 'message');
      await saveSettings();
    });

    $('orderSound').addEventListener('change', async (e) => {
      settings.notifications.orderSound = e.target.value;
      playPreviewSound(e.target.value, 'order');
      await saveSettings();
    });

    $('btnTestMsgSound').addEventListener('click', () => {
      playPreviewSound($('messageSound').value, 'message');
    });

    $('btnTestOrderSound').addEventListener('click', () => {
      playPreviewSound($('orderSound').value, 'order');
    });

    $('btnClearLogs').addEventListener('click', async () => {
      settings.logs = [];
      await saveSettings();
      renderLogs();
    });

    // Backup Export / Import (JSON)
    const showBackupStatus = (msg, ok = true) => {
      const el = $('backupStatus');
      if (!el) return;
      el.style.display = 'block';
      el.style.color = ok ? '#34d399' : '#f87171';
      el.textContent = msg;
    };

    $('btnExportBackup').addEventListener('click', async () => {
      const data = await chrome.storage.local.get(['fphSettings', 'fphClients', 'fphBuyerHistory', 'fphPinnedChats']);
      const safeSettings = JSON.parse(JSON.stringify(data.fphSettings || settings || {}));
      if (safeSettings?.club) safeSettings.club.adminSecret = '';
      const ver = chrome.runtime?.getManifest?.()?.version || '3.2.3';
      const payload = {
        app: 'FunPay Helper',
        version: ver,
        exportedAt: new Date().toISOString(),
        fphSettings: safeSettings,
        fphClients: data.fphClients || {},
        fphBuyerHistory: data.fphBuyerHistory || {},
        fphPinnedChats: data.fphPinnedChats || []
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `funpay-helper-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const clientCount = Object.keys(payload.fphClients).length;
      showBackupStatus(`Бэкап сохранён (CRM-клиентов: ${clientCount}).`, true);
    });

    $('btnImportBackup').addEventListener('click', () => {
      $('importBackupFile').value = '';
      $('importBackupFile').click();
    });

    $('importBackupFile').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || (!parsed.fphSettings && !parsed.fphClients)) {
          throw new Error('Неверный формат файла бэкапа.');
        }
        const toSave = {};
        if (parsed.fphSettings && typeof parsed.fphSettings === 'object') {
          toSave.fphSettings = parsed.fphSettings;
        }
        if (parsed.fphClients && typeof parsed.fphClients === 'object') {
          toSave.fphClients = parsed.fphClients;
        }
        if (parsed.fphBuyerHistory && typeof parsed.fphBuyerHistory === 'object') {
          toSave.fphBuyerHistory = parsed.fphBuyerHistory;
        }
        if (Array.isArray(parsed.fphPinnedChats)) {
          toSave.fphPinnedChats = parsed.fphPinnedChats;
        }
        await chrome.storage.local.set(toSave);
        await loadSettings();
        renderAll();
        showBackupStatus(
          `Настройки восстановлены! (клиентов CRM: ${Object.keys(toSave.fphClients || {}).length})`,
          true
        );
      } catch (err) {
        showBackupStatus(`Ошибка импорта: ${err?.message || 'файл повреждён'}`, false);
      }
    });
  }

  /* ----------------------------- Init ------------------------------- */

  (async () => {
    try {
      const ver = chrome.runtime?.getManifest?.()?.version;
      if (ver && $('extVersionSub')) {
        $('extVersionSub').textContent = `Помощник продавца · v${ver}`;
      }
    } catch (_) {}
    await loadSettings();
    renderAll();
    bindEvents();
  })();
})();
