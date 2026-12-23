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

function dedupeNodes(nodes) {
  const map = new Map();
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (!n || !n.nodeId) continue;
    const key = String(n.nodeId);
    const prev = map.get(key);
    map.set(key, prev ? { ...prev, ...n, gameId: n.gameId || prev.gameId || '' } : { ...n });
  }
  return Array.from(map.values());
}

async function getSettings() {
  const data = await chrome.storage.local.get('fphSettings');
  const saved = data.fphSettings || {};
  const merged = mergeDefaults(DEFAULT_SETTINGS, saved);
  merged.autoRaise.nodes = dedupeNodes(merged.autoRaise.nodes);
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
  const nodes = dedupeNodes(settings?.autoRaise?.nodes);
  if (!settings?.autoRaise?.enabled || !nodes.length) return;

  const periodInMinutes = Math.max(1, Number(settings.autoRaise.intervalMinutes) || 15);
  const nextAt = Number(settings.autoRaise.nextRaiseAt) || 0;
  const now = Date.now();
  const useSmart = settings.autoRaise.smartCooldown !== false && nextAt > now + 10000;

  if (useSmart) {
    chrome.alarms.create(ALARM_AUTO_RAISE, {
      when: nextAt,
      periodInMinutes
    });
  } else {
    // Overdue or freshly enabled -> run quickly (~15s) instead of waiting 15 minutes
    chrome.alarms.create(ALARM_AUTO_RAISE, {
      delayInMinutes: 0.25,
      periodInMinutes
    });
  }
}

function parseRaiseCooldownMsSW(msg) {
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

function extractModalRaiseDataSW(modalHtml) {
  if (!modalHtml || typeof modalHtml !== 'string') return { nodeIds: [], gameId: '', nodeId: '' };
  const nodeIds = [];
  const checkedIds = [];
  const inputRe = /<input\b[^>]*>/gi;
  let m;
  while ((m = inputRe.exec(modalHtml)) !== null) {
    const tag = m[0];
    if (!/type\s*=\s*["']?checkbox["']?/i.test(tag)) continue;
    const valMatch = tag.match(/value\s*=\s*["']?(\d+)["']?/i);
    if (!valMatch) continue;
    const id = valMatch[1];
    if (!nodeIds.includes(id)) nodeIds.push(id);
    if (/\bchecked\b/i.test(tag) && !checkedIds.includes(id)) checkedIds.push(id);
  }
  const gMatch = modalHtml.match(/data-game\s*=\s*["'](\d+)["']/i);
  const nMatch = modalHtml.match(/data-node\s*=\s*["'](\d+)["']/i);
  return {
    nodeIds: checkedIds.length ? checkedIds : nodeIds,
    gameId: gMatch ? gMatch[1] : '',
    nodeId: nMatch ? nMatch[1] : ''
  };
}

async function resolveGameIdSW(node) {
  if (node.gameId) return String(node.gameId);
  try {
    const url = node.url || `https://funpay.com/lots/${node.nodeId}/trade`;
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return '';
    const html = await res.text();
    const gm = html.match(/js-lot-raise[^>]*data-game\s*=\s*["'](\d+)["']|data-game\s*=\s*["'](\d+)["'][^>]*js-lot-raise/i) ||
      html.match(/data-game\s*=\s*["'](\d+)["']/i);
    return gm ? (gm[1] || gm[2] || '') : '';
  } catch (_) {
    return '';
  }
}

async function postRaiseSW(params) {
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

async function raiseSingleNodeDirectSW(node) {
  const gameId = await resolveGameIdSW(node);
  const body = new URLSearchParams();
  if (gameId) body.set('game_id', String(gameId));
  body.set('node_id', String(node.nodeId));

  let resp = await postRaiseSW(body);
  let json = resp.json;

  // FunPay multi-category modal (e.g. multiple categories under the same game)
  if (json && json.modal) {
    const modalData = extractModalRaiseDataSW(json.modal);
    const ids = modalData.nodeIds.length ? modalData.nodeIds : [String(node.nodeId)];
    const body2 = new URLSearchParams();
    const effGame = modalData.gameId || gameId;
    const effNode = modalData.nodeId || String(node.nodeId);
    if (effGame) body2.set('game_id', String(effGame));
    body2.set('node_id', String(effNode));
    for (const nid of ids) body2.append('node_ids[]', String(nid));
    resp = await postRaiseSW(body2);
    json = resp.json;
  }

  if (resp.ok && json && !json.modal && !json.error) {
    return {
      raised: true,
      gameId,
      msg: json.msg || 'Лоты подняты',
      cooldownMs: 4 * 3600 * 1000 + 45 * 1000
    };
  }

  const msg = json?.msg || (resp.status === 401 || resp.status === 403 ? 'Требуется вход на FunPay' : `Ответ сервера (${resp.status})`);
  const parsedCd = parseRaiseCooldownMsSW(msg);
  return {
    raised: false,
    gameId,
    msg,
    cooldownMs: parsedCd ? parsedCd + 15000 : null
  };
}

async function runDirectAutoRaiseInSW(nodes) {
  if (!nodes.length) {
    return {
      ok: false,
      raisedCount: 0,
      message: 'Нет разделов для поднятия. Откройте /lots/.../trade и нажмите «+ В автоподнятие».'
    };
  }
  let raisedCount = 0;
  const details = [];
  let minCooldownMs = null;
  const resolvedGames = {};

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    try {
      const result = await raiseSingleNodeDirectSW(node);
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
    } catch (_) {
      details.push(`${node.title}: ошибка запроса`);
    }
    if (i < nodes.length - 1) {
      await new Promise((r) => setTimeout(r, 1200));
    }
  }

  const nextRaiseAt = minCooldownMs ? Date.now() + minCooldownMs : null;
  const summary =
    raisedCount > 0
      ? `Поднято разделов: ${raisedCount} из ${nodes.length}.`
      : `Поднятие не выполнено (${details[0] || 'таймаут ещё не прошёл'}).`;
  return { ok: raisedCount > 0, raisedCount, message: summary, nextRaiseAt, details, resolvedGames };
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

async function triggerAutoRaiseOnTabs(manual = false, overrideNodes = null) {
  const settings = await getSettings();
  if (!manual && !settings.autoRaise.enabled) return { ok: false, reason: 'disabled' };

  const targetNodes = dedupeNodes(overrideNodes || settings.autoRaise.nodes || []);
  const tabs = await chrome.tabs.query({ url: 'https://funpay.com/*' });

  // Prefer live (non-discarded) /trade tabs, then active FunPay tabs, then any live FunPay tab
  const liveTabs = tabs
    .filter((t) => t.id && !t.discarded && t.status !== 'unloaded')
    .sort((a, b) => {
      const aScore = (a.url?.includes('/trade') ? 4 : 0) + (a.active ? 2 : 0);
      const bScore = (b.url?.includes('/trade') ? 4 : 0) + (b.active ? 2 : 0);
      return bScore - aScore;
    });

  let response = null;
  for (const tab of liveTabs) {
    try {
      const res = await chrome.tabs.sendMessage(tab.id, {
        type: 'FPH_RUN_AUTO_RAISE',
        nodes: targetNodes
      });
      if (res && typeof res === 'object') {
        response = res;
        break;
      }
    } catch (_) {
      // Tab might be sleeping/frozen or pre-init — try next live tab
    }
  }

  // Fallback: execute directly from the MV3 service worker (works even if all FunPay tabs are closed or sleeping!)
  if (!response) {
    response = await runDirectAutoRaiseInSW(targetNodes);
  }

  const fresh = await getSettings();
  if (response?.resolvedGames) {
    for (const n of fresh.autoRaise.nodes) {
      const gid = response.resolvedGames[String(n.nodeId)];
      if (gid && !n.gameId) n.gameId = gid;
    }
  }

  const summary = response?.message || 'Запрос на поднятие отправлен.';
  fresh.autoRaise.lastRunAt = Date.now();
  fresh.autoRaise.lastResult = summary;
  if (response?.nextRaiseAt && Number(response.nextRaiseAt) > Date.now()) {
    fresh.autoRaise.nextRaiseAt = Number(response.nextRaiseAt);
  } else if (response?.raisedCount > 0) {
    fresh.autoRaise.nextRaiseAt = Date.now() + 4 * 3600 * 1000 + 45 * 1000;
  } else if (!fresh.autoRaise.nextRaiseAt || fresh.autoRaise.nextRaiseAt <= Date.now()) {
    // Clear expired nextRaiseAt so periodic fallback retries cleanly
    fresh.autoRaise.nextRaiseAt = Date.now() + Math.max(5, Number(fresh.autoRaise.intervalMinutes) || 15) * 60 * 1000;
  }
  await saveSettings(fresh);
  await syncAutoRaiseAlarm(fresh);
  await appendLog(summary, response?.ok ? 'success' : 'warn');

  if (fresh.notifications.enabled && fresh.notifications.onAutoRaise && response?.raisedCount > 0) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: 'FunPay Helper — Автоподнятие',
      message: summary
    });
  }
  return response || { ok: true, message: summary };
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
    const oldNodeIds = (oldAR.nodes || []).map((n) => String(n?.nodeId || '')).join(',');
    const newNodeIds = (newAR.nodes || []).map((n) => String(n?.nodeId || '')).join(',');
    if (
      oldAR.enabled !== newAR.enabled ||
      oldAR.intervalMinutes !== newAR.intervalMinutes ||
      oldAR.smartCooldown !== newAR.smartCooldown ||
      oldAR.nextRaiseAt !== newAR.nextRaiseAt ||
      oldNodeIds !== newNodeIds
    ) {
      const newSettings = mergeDefaults(DEFAULT_SETTINGS, changes.fphSettings.newValue || {});
      newSettings.autoRaise.nodes = dedupeNodes(newSettings.autoRaise.nodes);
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
        const idx = settings.autoRaise.nodes.findIndex((n) => String(n.nodeId) === String(node.nodeId));
        if (idx >= 0) {
          settings.autoRaise.nodes[idx] = {
            ...settings.autoRaise.nodes[idx],
            ...node,
            gameId: node.gameId || settings.autoRaise.nodes[idx].gameId || ''
          };
        } else {
          settings.autoRaise.nodes.push(node);
        }
        settings.autoRaise.nodes = dedupeNodes(settings.autoRaise.nodes);
        // Clicking "+ В автоподнятие" automatically activates auto-raise!
        settings.autoRaise.enabled = true;
        await saveSettings(settings);
        await syncAutoRaiseAlarm(settings);
        await appendLog(`Добавлен раздел для автоподнятия: ${node.title}`, 'success');
      }
      sendResponse({ ok: true, enabled: settings.autoRaise.enabled, nodes: settings.autoRaise.nodes });
      return;
    }

    if (message.type === 'FPH_ENSURE_RAISE_ALARM') {
      const settings = await getSettings();
      if (settings.autoRaise.enabled && settings.autoRaise.nodes.length) {
        const existing = await chrome.alarms.get(ALARM_AUTO_RAISE);
        const overdue = !settings.autoRaise.nextRaiseAt || settings.autoRaise.nextRaiseAt <= Date.now() - 30000;
        if (!existing || overdue) {
          await syncAutoRaiseAlarm(settings);
        }
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'FPH_SET_NEXT_RAISE') {
      const settings = await getSettings();
      const now = Date.now();
      const incoming = Number(message.nextRaiseAt) || 0;
      if (incoming > now) {
        const cur = Number(settings.autoRaise.nextRaiseAt) || 0;
        if (message.replace || !cur || cur <= now || incoming < cur) {
          settings.autoRaise.nextRaiseAt = incoming;
        }
      }
      settings.autoRaise.lastRunAt = now;
      if (message.summary) settings.autoRaise.lastResult = message.summary;
      if (message.gameId && message.nodeId) {
        const found = settings.autoRaise.nodes.find((n) => String(n.nodeId) === String(message.nodeId));
        if (found && !found.gameId) found.gameId = String(message.gameId);
      }
      await saveSettings(settings);
      await syncAutoRaiseAlarm(settings);
      if (message.log && message.summary) {
        await appendLog(message.summary, message.logLevel || 'info');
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
