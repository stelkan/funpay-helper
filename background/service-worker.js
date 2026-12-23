const ALARM_AUTO_RAISE = 'fph_auto_raise_alarm';

const DEFAULT_SETTINGS = {
  autoRaise: {
    enabled: false,
    intervalMinutes: 15,
    smartCooldown: true,
    nextRaiseAt: null,
    nodes: [], // [{ gameId, nodeId, title, url }]
    lastRunAt: null,
    lastResult: null
  },
  chat: {
    showQuickReplies: true,
    autoReplyEnabled: false,
    autoReplyCooldownSec: 60,
    afkEnabled: false,
    afkMessage: 'Здравствуйте! Сейчас отошёл от ПК, отвечу как только вернусь.',
    enableDrafts: true,
    enablePinsAndFilters: true,
    enableSlashCommands: true,
    enableQuotes: true,
    templates: [
      { id: 'tpl_1', label: 'Приветствие', text: 'Здравствуйте! Сейчас на месте, готов выполнить заказ.' },
      { id: 'tpl_2', label: 'Готово', text: 'Заказ выполнен! Проверьте, пожалуйста, и подтвердите получение.' },
      { id: 'tpl_3', label: 'Подождите', text: 'Здравствуйте! Освобожусь через 5–10 минут и сразу отвечу.' }
    ],
    autoReplyRules: [
      { id: 'rule_1', keyword: 'тут', reply: 'Да, я на месте! Чем могу помочь?', enabled: true },
      { id: 'rule_2', keyword: 'онлайн', reply: 'Да, в сети и готов к сделке.', enabled: true }
    ]
  },
  stats: {
    showWidgetOnOrders: true,
    showWidgetOnPurchases: true,
    showFinanceWidget: true,
    commissionPercent: 0,
    funpayFeePercent: 17.1,
    withdrawFeePercent: 3,
    lastSnapshot: null
  },
  theme: {
    darkEnabled: true,
    glassEnabled: true,
    wallpaperPreset: 'aurora',
    wallpaperUrl: '',
    bgDim: 0.32,
    compactTables: false,
    highlightUnread: true,
    privacyMode: false,
    ambientEffect: 'none', // 'none' | 'snow' | 'sakura' | 'sparks'
    palette: {
      mode: 'theme', // 'theme' | 'custom'
      accent: '#e11d48',
      glassColor: '#120b12',
      glassOpacity: 0.74,
      textColor: '#e6eaf2'
    }
  },
  favorites: [], // [{ title, url }]
  profileBanner: {
    url: '',
    posY: 50,
    syncWithTheme: false,
    favorites: []
  },
  club: {
    enabled: true,
    supabaseUrl: 'https://cyentvsuzeefuuuzxcel.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN5ZW50dnN1emVlZnV1dXp4Y2VsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMzA5MDMsImV4cCI6MjExMzYwNjkwM30.4L44oDtmBvatKhdDNYdFbSOvQcPbi0Cz1hQXohL2bS4',
    adminSecret: '',
    showFloatingChat: true,
    showPublicStyles: true,
    showPublicBanners: true,
    statusMode: 'online', // 'online' | 'afk' | 'dnd' | 'hidden'
    statusText: '',
    nickColor: 'default',
    nickFont: 'default',
    nickEffect: 'none',
    customBadge: 'bolt'
  },
  notifications: {
    enabled: true,
    onNewMessage: true,
    onNewOrder: true,
    onAutoRaise: false,
    soundEnabled: true,
    soundVolume: 0.8,
    messageSound: 'chime', // 'chime' | 'crystal' | 'drop' | 'retro' | 'cash' | 'custom' | 'none'
    orderSound: 'cash'
  },
  logs: []
};

async function getSettings() {
  const data = await chrome.storage.local.get('fphSettings');
  const saved = data.fphSettings || {};
  const merged = mergeDefaults(DEFAULT_SETTINGS, saved);
  // Auto-populate default public Supabase Club endpoint if saved config had empty strings
  if (!merged.club.supabaseUrl && DEFAULT_SETTINGS.club.supabaseUrl) {
    merged.club.supabaseUrl = DEFAULT_SETTINGS.club.supabaseUrl;
  }
  if (!merged.club.supabaseAnonKey && DEFAULT_SETTINGS.club.supabaseAnonKey) {
    merged.club.supabaseAnonKey = DEFAULT_SETTINGS.club.supabaseAnonKey;
  }
  return merged;
}

function mergeDefaults(defaults, saved) {
  const result = {};
  for (const key of Object.keys(defaults)) {
    const defVal = defaults[key];
    const savVal = saved ? saved[key] : undefined;
    if (savVal === undefined) {
      result[key] = structuredClone(defVal);
    } else if (defVal && typeof defVal === 'object' && !Array.isArray(defVal)) {
      result[key] = mergeDefaults(defVal, savVal);
    } else {
      result[key] = savVal;
    }
  }
  return result;
}

async function saveSettings(settings) {
  await chrome.storage.local.set({ fphSettings: settings });
}

async function appendLog(text, type = 'info') {
  const settings = await getSettings();
  const entry = {
    time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    text,
    type
  };
  settings.logs = [entry, ...(settings.logs || [])].slice(0, 30);
  await saveSettings(settings);
}

async function syncAutoRaiseAlarm(settings) {
  await chrome.alarms.clear(ALARM_AUTO_RAISE);
  if (settings.autoRaise.enabled) {
    const periodInMinutes = Math.max(1, Number(settings.autoRaise.intervalMinutes) || 15);
    const nextAt = Number(settings.autoRaise.nextRaiseAt) || 0;
    const useSmart = settings.autoRaise.smartCooldown !== false && nextAt > Date.now() + 10000;
    if (useSmart) {
      chrome.alarms.create(ALARM_AUTO_RAISE, {
        when: nextAt,
        periodInMinutes
      });
    } else {
      chrome.alarms.create(ALARM_AUTO_RAISE, {
        delayInMinutes: periodInMinutes,
        periodInMinutes
      });
    }
  }
}

async function translateTextViaGoogle(text, targetLang) {
  const tl = encodeURIComponent(targetLang || 'ru');
  const q = encodeURIComponent(String(text || '').slice(0, 1800));
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${q}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const segments = Array.isArray(data?.[0]) ? data[0] : [];
  const translated = segments.map((s) => (Array.isArray(s) ? s[0] || '' : '')).join('');
  return { translated, detectedLang: data?.[2] || 'auto' };
}

async function triggerAutoRaiseOnTabs(manual = false) {
  const settings = await getSettings();
  if (!manual && !settings.autoRaise.enabled) return { ok: false, reason: 'disabled' };

  const tabs = await chrome.tabs.query({ url: 'https://funpay.com/*' });
  if (!tabs.length) {
    const msg = 'Нет открытых вкладок FunPay для поднятия лотов.';
    await appendLog(msg, 'warn');
    settings.autoRaise.lastRunAt = Date.now();
    settings.autoRaise.lastResult = msg;
    await saveSettings(settings);
    return { ok: false, message: msg };
  }

  // Prefer a trade page tab if open, otherwise use the first FunPay tab
  const targetTab = tabs.find(t => t.url && t.url.includes('/trade')) || tabs[0];

  try {
    const response = await chrome.tabs.sendMessage(targetTab.id, {
      type: 'FPH_RUN_AUTO_RAISE',
      nodes: settings.autoRaise.nodes || []
    });

    const summary = response?.message || 'Запрос на поднятие отправлен.';
    settings.autoRaise.lastRunAt = Date.now();
    settings.autoRaise.lastResult = summary;
    if (response?.nextRaiseAt && Number(response.nextRaiseAt) > Date.now()) {
      settings.autoRaise.nextRaiseAt = Number(response.nextRaiseAt);
    }
    await saveSettings(settings);
    await syncAutoRaiseAlarm(settings);
    await appendLog(summary, response?.ok ? 'success' : 'warn');

    if (settings.notifications.enabled && settings.notifications.onAutoRaise && response?.raisedCount > 0) {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: 'FunPay Helper — Автоподнятие',
        message: summary
      });
    }
    return response || { ok: true, message: summary };
  } catch (err) {
    const msg = 'Не удалось связаться со вкладкой FunPay. Обновите страницу FunPay.';
    await appendLog(msg, 'error');
    return { ok: false, message: msg };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettings();
  await saveSettings(settings);
  await syncAutoRaiseAlarm(settings);
  await appendLog('Расширение FunPay Helper запущено.', 'info');
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await getSettings();
  await syncAutoRaiseAlarm(settings);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_AUTO_RAISE) {
    await triggerAutoRaiseOnTabs(false);
  }
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local' && changes.fphSettings) {
    const oldAR = changes.fphSettings.oldValue?.autoRaise || {};
    const newAR = changes.fphSettings.newValue?.autoRaise || {};
    // Re-create the alarm only when enable flag or interval changed (not on every log write)
    if (
      oldAR.enabled !== newAR.enabled ||
      oldAR.intervalMinutes !== newAR.intervalMinutes ||
      oldAR.smartCooldown !== newAR.smartCooldown ||
      oldAR.nextRaiseAt !== newAR.nextRaiseAt
    ) {
      const newSettings = mergeDefaults(DEFAULT_SETTINGS, changes.fphSettings.newValue || {});
      await syncAutoRaiseAlarm(newSettings);
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message.type === 'FPH_GET_SETTINGS') {
      const settings = await getSettings();
      sendResponse({ ok: true, settings });
      return;
    }

    if (message.type === 'FPH_MANUAL_RAISE') {
      const result = await triggerAutoRaiseOnTabs(true);
      sendResponse(result);
      return;
    }

    if (message.type === 'FPH_NOTIFY') {
      const settings = await getSettings();
      if (!settings.notifications.enabled) {
        sendResponse({ ok: false, reason: 'disabled' });
        return;
      }
      const allowed =
        (message.category === 'message' && settings.notifications.onNewMessage) ||
        (message.category === 'order' && settings.notifications.onNewOrder) ||
        (message.category === 'raise' && settings.notifications.onAutoRaise);

      if (allowed) {
        chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon128.png'),
          title: message.title || 'FunPay Helper',
          message: message.body || ''
        });
        await appendLog(`${message.title}: ${message.body}`, 'info');
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'FPH_LOG') {
      await appendLog(message.text, message.level || 'info');
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'FPH_UPDATE_BADGE') {
      const count = Number(message.count) || 0;
      await chrome.action.setBadgeText({ text: count > 0 ? String(count > 99 ? '99+' : count) : '' });
      await chrome.action.setBadgeBackgroundColor({ color: '#4f7cff' });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'FPH_SAVE_STATS') {
      const settings = await getSettings();
      settings.stats.lastSnapshot = message.snapshot;
      await saveSettings(settings);
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'FPH_REGISTER_NODE') {
      const settings = await getSettings();
      const node = message.node;
      if (node && node.nodeId) {
        const exists = settings.autoRaise.nodes.some(n => String(n.nodeId) === String(node.nodeId));
        if (!exists) {
          settings.autoRaise.nodes.push(node);
          await saveSettings(settings);
          await appendLog(`Добавлен раздел для автоподнятия: ${node.title}`, 'success');
        }
      }
      sendResponse({ ok: true, nodes: settings.autoRaise.nodes });
      return;
    }

    if (message.type === 'FPH_SET_NEXT_RAISE') {
      const settings = await getSettings();
      if (message.nextRaiseAt && Number(message.nextRaiseAt) > Date.now()) {
        settings.autoRaise.nextRaiseAt = Number(message.nextRaiseAt);
        settings.autoRaise.lastRunAt = Date.now();
        if (message.summary) settings.autoRaise.lastResult = message.summary;
        await saveSettings(settings);
        await syncAutoRaiseAlarm(settings);
      }
      sendResponse({ ok: true, nextRaiseAt: settings.autoRaise.nextRaiseAt });
      return;
    }

    if (message.type === 'FPH_TRANSLATE') {
      try {
        const result = await translateTextViaGoogle(message.text, message.targetLang);
        sendResponse({ ok: true, ...result });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
      return;
    }

    if (message.type === 'FPH_CLUB_API') {
      try {
        const settings = await getSettings();
        const baseUrl = String(message.urlOverride || settings.club?.supabaseUrl || '').trim().replace(/\/+$/, '');
        const anonKey = String(message.keyOverride || settings.club?.supabaseAnonKey || '').trim();
        if (!baseUrl || !anonKey || !/^https:\/\/[a-z0-9\-]+\.supabase\.co$/i.test(baseUrl)) {
          sendResponse({ ok: false, error: 'not_configured' });
          return;
        }
        const endpoint = `${baseUrl}/rest/v1/${String(message.path || '').replace(/^\/+/, '')}`;
        const method = (message.method || 'GET').toUpperCase();
        const headers = {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          Accept: 'application/json'
        };
        const fetchOpts = { method, headers };
        if (method !== 'GET' && message.body !== undefined) {
          headers['Content-Type'] = 'application/json';
          fetchOpts.body = JSON.stringify(message.body);
        }
        const res = await fetch(endpoint, fetchOpts);
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status, error: data?.message || data?.error || `HTTP ${res.status}`, data });
          return;
        }
        sendResponse({ ok: true, status: res.status, data });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
      return;
    }

    sendResponse({ ok: false, reason: 'unknown_message' });
  })();

  return true; // keep channel open for async response
});
