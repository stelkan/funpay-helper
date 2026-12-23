(() => {
  'use strict';

  const NICK_COLORS = [
    { id: 'default', label: 'Обычный', swatch: '#e2e8f0' },
    { id: 'crimson', label: 'Алый', swatch: '#f43f5e' },
    { id: 'neon', label: 'Неон', swatch: '#38bdf8' },
    { id: 'sakura', label: 'Сакура', swatch: '#f472b6' },
    { id: 'gold', label: 'Золото', swatch: '#fbbf24' },
    { id: 'emerald', label: 'Изумруд', swatch: '#34d399' },
    { id: 'violet', label: 'Аметист', swatch: '#c084fc' },
    { id: 'sunset', label: 'Закат', swatch: '#fb923c' },
    { id: 'ice', label: 'Лёд', swatch: '#93c5fd' },
    { id: 'silver', label: 'Серебро', swatch: '#ffffff' }
  ];

  const NICK_FONTS = [
    { id: 'default', label: 'Стандартный' },
    { id: 'mono', label: 'Моноширинный' },
    { id: 'serif', label: 'Классический' },
    { id: 'wide', label: 'Широкий' }
  ];

  const TG_CHANNEL_URL = 'https://t.me/funpayhelper_ext';
  const TG_BOT_USERNAME = 'funpayhelper_ext_bot';

  const NICK_EFFECTS = [
    { id: 'none', label: 'Без эффекта' },
    { id: 'glow', label: 'Свечение' },
    { id: 'gradient', label: 'Градиент' },
    { id: 'pulse', label: 'Пульсация' },
    { id: 'rainbow', label: '🌈 Радуга', tgOnly: true },
    { id: 'fire', label: '🔥 Пламя', tgOnly: true },
    { id: 'glitch', label: '⚡ Кибер-глитч', tgOnly: true }
  ];

  const NICK_BADGES = [
    { id: 'bolt', icon: '⚡', label: '⚡ Стандарт' },
    { id: 'fire', icon: '🔥', label: '🔥 Огонь', tgOnly: true },
    { id: 'gem', icon: '💎', label: '💎 Кристалл', tgOnly: true },
    { id: 'rocket', icon: '🚀', label: '🚀 Ракета', tgOnly: true },
    { id: 'alien', icon: '👾', label: '👾 Кибер', tgOnly: true },
    { id: 'star', icon: '★', label: '★ Звезда', tgOnly: true }
  ];

  const STATUS_MODES = [
    { id: 'online', label: '🟢 В сети' },
    { id: 'afk', label: '💤 Отошёл (AFK)' },
    { id: 'dnd', label: '⛔ Не беспокоить' },
    { id: 'hidden', label: '👻 Скрытый' }
  ];

  const ONLINE_WINDOW_MS = 135 * 1000;
  const ANTI_SPAM_MS = 4000;
  const PROFILES_CACHE_TTL_MS = 60 * 1000;
  const HEARTBEAT_TTL_MS = 45 * 1000;

  let latestSettings = null;
  let latestShowToast = null;
  let profilesById = new Map();
  let profilesByNick = new Map();
  let messages = [];
  let myRole = 'member';
  let myBanned = false;
  let myTgVerified = false;
  let lastConnectionError = '';
  let connectionState = 'unconfigured'; // 'unconfigured' | 'connecting' | 'connected' | 'error'
  let lastSentAt = 0;
  let replyDraft = null; // { id, author, snippet }
  let floatingOpen = false;
  let unreadClubCount = 0;
  let lastSeenMsgId = 0;

  let heartbeatTimer = null;
  let pollTimer = null;
  let deferredSyncTimer = null;
  let ws = null;
  let wsHeartbeat = null;
  let wsConnectedUrl = '';
  let lastProfileSyncSig = '';

  async function getOrCreateSessionToken(userId) {
    const key = String(userId || '');
    if (!key) return '';
    try {
      const data = await chrome.storage.local.get('fphClubTokens');
      const map = (data?.fphClubTokens && typeof data.fphClubTokens === 'object') ? { ...data.fphClubTokens } : {};
      if (map[key] && typeof map[key] === 'string' && map[key].length >= 16) {
        return map[key];
      }
      const rand =
        typeof crypto?.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 16)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.padEnd(32, 'x');
      map[key] = rand;
      await chrome.storage.local.set({ fphClubTokens: map });
      return rand;
    } catch (_) {
      return '';
    }
  }

  function sanitizeCssImageUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    if (/^\/img\/[A-Za-z0-9/_\.\-]+$/.test(u)) return u;
    if (/^https:\/\/[^\s"'<>()\\]+$/.test(u)) return u;
    return '';
  }

  function isChatViewOpen() {
    return floatingOpen || Boolean(document.querySelector('[data-club-full-chat]'));
  }

  function hasTgPerks() {
    return Boolean(myTgVerified || myRole === 'admin');
  }

  function getBadgeEmoji(badgeId) {
    const found = NICK_BADGES.find((b) => b.id === badgeId);
    return found ? found.icon : '⚡';
  }

  async function hydrateProfilesFromCache() {
    try {
      const data = await chrome.storage.local.get(['fphClubProfilesCache', 'fphClubMyRole', 'fphClubMyTgVerified']);
      if (data?.fphClubMyRole) myRole = data.fphClubMyRole;
      if (typeof data?.fphClubMyTgVerified === 'boolean') myTgVerified = data.fphClubMyTgVerified;
      const cache = data?.fphClubProfilesCache;
      if (cache && Array.isArray(cache.list)) {
        for (const p of cache.list) upsertLocalCache(p);
        return {
          fresh: Date.now() - Number(cache.updatedAt || 0) < PROFILES_CACHE_TTL_MS,
          count: cache.list.length
        };
      }
    } catch (_) {}
    return { fresh: false, count: 0 };
  }

  function saveProfilesToCache(list) {
    try {
      chrome.storage.local.set({
        fphClubProfilesCache: { updatedAt: Date.now(), list },
        fphClubMyRole: myRole,
        fphClubMyTgVerified: myTgVerified
      });
    } catch (_) {}
  }

  const changeListeners = new Set();

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function notifyListeners() {
    for (const fn of changeListeners) {
      try { fn(); } catch (_) {}
    }
    updateFloatingDrawer();
  }

  function subscribe(fn) {
    changeListeners.add(fn);
    return () => changeListeners.delete(fn);
  }

  /* ===================== 1. FunPay Identity & Banner ===================== */

  function getCurrentFunPayUser() {
    let userId = 0;
    try {
      const appData = JSON.parse(document.body?.dataset?.appData || '{}');
      userId = Number(appData?.userId) || 0;
    } catch (_) {}

    if (!userId) {
      const profileHref = document.querySelector('a.user-link-dropdown')?.getAttribute('href') || '';
      const m = profileHref.match(/\/users\/(\d+)/);
      if (m) userId = Number(m[1]) || 0;
    }

    const nickname = (document.querySelector('.user-link-name')?.textContent || '').trim();
    const avatarUrl = (document.querySelector('.user-link-photo img')?.getAttribute('src') || '').trim();
    return { userId, nickname, avatarUrl };
  }

  function resolvePublicBannerToSend(settings) {
    if (!settings) return { url: '', posY: 50 };
    const pb = settings.profileBanner || {};
    const posY = Math.min(100, Math.max(0, Number(pb.posY ?? 50)));

    if (pb.syncWithTheme) {
      const customWp = (settings.theme?.wallpaperUrl || '').trim();
      if (customWp.startsWith('https://')) {
        return { url: customWp.slice(0, 500), posY };
      }
      const preset = settings.theme?.wallpaperPreset || '';
      if (preset) return { url: `theme:${preset}`, posY };
    }

    const raw = String(pb.url || '').trim();
    if (!raw) return { url: '', posY };
    if (raw.startsWith('https://')) return { url: raw.slice(0, 500), posY };

    // Match local bundled chrome-extension:// URL back to theme:<id> so other users resolve it locally!
    const packs = window.FPHThemes?.THEME_PACKS || [];
    for (const p of packs) {
      if (p.image && p.image === raw) {
        return { url: `theme:${p.id}`, posY };
      }
    }
    return { url: '', posY };
  }

  function resolveBannerUrlForDisplay(storedUrl) {
    const raw = String(storedUrl || '').trim();
    if (!raw) return '';
    if (raw.startsWith('theme:')) {
      const id = raw.slice(6);
      const pack = window.FPHThemes?.getThemePack?.(id);
      return pack?.image || '';
    }
    if (raw.startsWith('https://')) return sanitizeCssImageUrl(raw);
    return '';
  }

  function isConfigured(settings = latestSettings) {
    const c = settings?.club;
    return Boolean(c?.supabaseUrl && c?.supabaseAnonKey && /^https:\/\/[a-z0-9\-]+\.supabase\.co$/i.test(c.supabaseUrl.trim()));
  }

  /* ===================== 2. Supabase REST Proxy ===================== */

  function clubApi(path, method = 'GET', body = undefined, overrides = {}) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: 'FPH_CLUB_API',
            path,
            method,
            body,
            urlOverride: overrides.urlOverride,
            keyOverride: overrides.keyOverride
          },
          (res) => {
            void chrome.runtime.lastError;
            resolve(res || { ok: false, error: 'no_response' });
          }
        );
      } catch (err) {
        resolve({ ok: false, error: String(err?.message || err) });
      }
    });
  }

  function isOnline(profile) {
    if (!profile || profile.status_mode === 'hidden') return false;
    const ts = Date.parse(profile.last_seen || '');
    return !Number.isNaN(ts) && Date.now() - ts <= ONLINE_WINDOW_MS;
  }

  function getOnlineProfiles() {
    const out = [];
    for (const p of profilesById.values()) {
      if (isOnline(p)) out.push(p);
    }
    out.sort((a, b) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (b.role === 'admin' && a.role !== 'admin') return 1;
      return String(a.nickname || '').localeCompare(String(b.nickname || ''));
    });
    return out;
  }

  function buildLocalSelfProfile(settings) {
    const me = getCurrentFunPayUser();
    if (!me.userId || !me.nickname) return null;
    const c = settings?.club || {};
    const effMode =
      c.statusMode === 'hidden'
        ? 'hidden'
        : settings?.chat?.afkEnabled
          ? 'afk'
          : c.statusMode || 'online';
    const banner = resolvePublicBannerToSend(settings);
    const unlocked = hasTgPerks();
    const rawFx = c.nickEffect || 'none';
    const rawBadge = c.customBadge || 'bolt';
    const effFx = !unlocked && ['rainbow', 'fire', 'glitch'].includes(rawFx) ? 'none' : rawFx;
    const effBadge = !unlocked ? 'bolt' : rawBadge;
    return {
      funpay_id: me.userId,
      nickname: me.nickname,
      avatar_url: me.avatarUrl,
      role: myRole,
      tg_verified: unlocked,
      status_mode: effMode,
      status_text: String(c.statusText || '').trim().slice(0, 60),
      nick_color: c.nickColor || 'default',
      nick_font: c.nickFont || 'default',
      nick_effect: effFx,
      custom_badge: effBadge,
      banner_url: banner.url,
      banner_pos_y: banner.posY,
      last_seen: new Date().toISOString()
    };
  }

  function upsertLocalCache(profile) {
    if (!profile || !profile.funpay_id) return;
    profilesById.set(Number(profile.funpay_id), profile);
    if (profile.nickname) {
      profilesByNick.set(String(profile.nickname).trim().toLowerCase(), profile);
    }
  }

  async function syncMyProfile(settings = latestSettings, force = false) {
    const selfProf = buildLocalSelfProfile(settings);
    if (!selfProf) return { ok: false, error: 'not_logged_in' };

    // Always put self into local cache so local style preview works immediately
    upsertLocalCache(selfProf);

    if (!settings?.club?.enabled || !isConfigured(settings)) {
      connectionState = 'unconfigured';
      decorateFunPayWithClub(settings);
      notifyListeners();
      return { ok: false, error: 'not_configured' };
    }

    const sig = JSON.stringify([
      selfProf.funpay_id,
      selfProf.nickname,
      selfProf.status_mode,
      selfProf.status_text,
      selfProf.nick_color,
      selfProf.nick_font,
      selfProf.nick_effect,
      selfProf.custom_badge,
      selfProf.banner_url,
      selfProf.banner_pos_y
    ]);

    if (!force && sig === lastProfileSyncSig && connectionState === 'connected') {
      return { ok: true };
    }

    // Cross-tab heartbeat throttle so opening 5 FunPay tabs doesn't fire 5 duplicate upserts
    if (!force) {
      try {
        const hb = await chrome.storage.local.get('fphClubLastSync');
        const prev = hb?.fphClubLastSync;
        if (prev && prev.sig === sig && Date.now() - Number(prev.ts || 0) < HEARTBEAT_TTL_MS) {
          lastProfileSyncSig = sig;
          connectionState = 'connected';
          return { ok: true };
        }
      } catch (_) {}
    }

    const sessionToken = await getOrCreateSessionToken(selfProf.funpay_id);
    const adminSecret = String(settings?.club?.adminSecret || '').trim();

    const res = await clubApi('rpc/club_upsert_profile', 'POST', {
      p_funpay_id: selfProf.funpay_id,
      p_nickname: selfProf.nickname,
      p_avatar_url: selfProf.avatar_url,
      p_status_mode: selfProf.status_mode,
      p_status_text: selfProf.status_text,
      p_nick_color: selfProf.nick_color,
      p_nick_font: selfProf.nick_font,
      p_nick_effect: selfProf.nick_effect,
      p_banner_url: selfProf.banner_url,
      p_banner_pos_y: selfProf.banner_pos_y,
      p_session_token: sessionToken,
      p_admin_secret: adminSecret,
      p_custom_badge: selfProf.custom_badge
    });

    if (res.ok && res.data?.ok) {
      lastProfileSyncSig = sig;
      myRole = res.data.role || 'member';
      myBanned = Boolean(res.data.is_banned);
      myTgVerified = Boolean(res.data.tg_verified || myRole === 'admin');
      selfProf.role = myRole;
      selfProf.tg_verified = myTgVerified;
      upsertLocalCache(selfProf);
      connectionState = 'connected';
      lastConnectionError = '';
      try {
        chrome.storage.local.set({
          fphClubLastSync: { sig, ts: Date.now() },
          fphClubMyRole: myRole,
          fphClubMyTgVerified: myTgVerified
        });
      } catch (_) {}
      return { ok: true, role: myRole, tg_verified: myTgVerified };
    }

    const errCode = res.data?.error || res.error || 'connection_error';
    if (errCode === 'admin_auth_required') {
      connectionState = 'connected';
      lastConnectionError = 'admin_auth_required';
      notifyListeners();
      return { ok: false, error: 'admin_auth_required' };
    }

    connectionState = 'error';
    lastConnectionError = errCode;
    notifyListeners();
    return { ok: false, error: lastConnectionError };
  }

  async function fetchProfiles() {
    if (!latestSettings?.club?.enabled || !isConfigured(latestSettings)) return;
    const res = await clubApi('club_profiles?select=*&order=last_seen.desc&limit=400', 'GET');
    if (res.ok && Array.isArray(res.data)) {
      profilesById.clear();
      profilesByNick.clear();
      for (const p of res.data) {
        upsertLocalCache(p);
      }
      const selfProf = buildLocalSelfProfile(latestSettings);
      if (selfProf && selfProf.status_mode !== 'hidden') {
        const existingSelf = profilesById.get(selfProf.funpay_id);
        if (existingSelf?.role) myRole = existingSelf.role;
        if (typeof existingSelf?.tg_verified === 'boolean') myTgVerified = existingSelf.tg_verified;
        upsertLocalCache({ ...selfProf, role: myRole, tg_verified: hasTgPerks() });
      }
      saveProfilesToCache(Array.from(profilesById.values()));
      connectionState = 'connected';
      lastConnectionError = '';
      decorateFunPayWithClub(latestSettings);
      notifyListeners();
    } else if (!res.ok) {
      connectionState = 'error';
      lastConnectionError = res.error || 'Не удалось загрузить профили';
      notifyListeners();
    }
  }

  async function fetchMessages() {
    if (!latestSettings?.club?.enabled || !isConfigured(latestSettings)) return;
    const res = await clubApi('club_messages?is_deleted=eq.false&order=created_at.desc&limit=80', 'GET');
    if (res.ok && Array.isArray(res.data)) {
      const next = [...res.data].reverse();
      const prevLastId = lastSeenMsgId;
      const newestId = next.length ? Number(next[next.length - 1].id) : 0;

      if (prevLastId > 0 && newestId > prevLastId && !floatingOpen && !window.FPHHelperPage?.isHelperPage?.()) {
        const me = getCurrentFunPayUser();
        const incoming = next.filter((m) => Number(m.id) > prevLastId && Number(m.funpay_id) !== me.userId);
        unreadClubCount += incoming.length;
      }
      if (newestId > lastSeenMsgId) lastSeenMsgId = newestId;

      messages = next;
      connectionState = 'connected';
      lastConnectionError = '';
      notifyListeners();
    }
  }

  async function sendMessage(body) {
    const text = String(body || '').trim();
    if (!text) return { ok: false, error: 'empty' };
    if (!isConfigured(latestSettings)) {
      latestShowToast?.('Сначала подключите Supabase во вкладке «🌐 Клуб».', 'warn');
      return { ok: false, error: 'not_configured' };
    }
    const me = getCurrentFunPayUser();
    if (!me.userId) {
      latestShowToast?.('Войдите в аккаунт FunPay, чтобы писать в Клубе.', 'warn');
      return { ok: false, error: 'not_logged_in' };
    }

    const waitMs = ANTI_SPAM_MS - (Date.now() - lastSentAt);
    if (myRole !== 'admin' && waitMs > 0) {
      latestShowToast?.(`Антиспам: подождите ${Math.ceil(waitMs / 1000)} сек.`, 'warn');
      return { ok: false, error: 'rate_limited' };
    }

    // Ensure profile exists in Supabase before first message
    const syncRes = await syncMyProfile(latestSettings, false);
    if (!syncRes.ok) {
      if (syncRes.error === 'admin_auth_required') {
        latestShowToast?.('Для аккаунта администратора введите ключ модератора (иконка 🛡 в /helper#club).', 'warn');
      } else if (syncRes.error === 'token_mismatch') {
        latestShowToast?.('Этот FunPay-профиль уже привязан к другому браузеру.', 'warn');
      }
      return { ok: false, error: syncRes.error };
    }

    const sessionToken = await getOrCreateSessionToken(me.userId);

    const payload = {
      p_funpay_id: me.userId,
      p_body: text.slice(0, 500),
      p_reply_to_id: replyDraft?.id || null,
      p_reply_author: replyDraft?.author || '',
      p_reply_snippet: replyDraft?.snippet || '',
      p_session_token: sessionToken
    };

    const res = await clubApi('rpc/club_send_message', 'POST', payload);
    if (res.ok && res.data?.ok) {
      lastSentAt = Date.now();
      replyDraft = null;
      await fetchMessages();
      return { ok: true };
    }

    const errCode = res.data?.error || res.error || 'send_failed';
    const errMsg =
      errCode === 'rate_limited'
        ? 'Антиспам: отправлять сообщения можно раз в 4 секунды.'
        : errCode === 'banned'
          ? 'Вы заблокированы в чате Клуба.'
          : errCode === 'invalid_token'
            ? 'Сессия профиля не подтверждена. Обновите страницу.'
            : `Ошибка отправки: ${errCode}`;
    latestShowToast?.(errMsg, 'warn');
    return { ok: false, error: errCode };
  }

  async function moderate(action, messageId = null, targetId = null) {
    const me = getCurrentFunPayUser();
    const secret = String(latestSettings?.club?.adminSecret || '').trim();
    if (!me.userId || !secret) {
      latestShowToast?.('Укажите секретный ключ администратора в настройках Клуба.', 'warn');
      return { ok: false };
    }
    const res = await clubApi('rpc/club_moderate', 'POST', {
      p_admin_id: me.userId,
      p_admin_secret: secret,
      p_action: action,
      p_message_id: messageId,
      p_target_id: targetId
    });
    if (res.ok && res.data?.ok) {
      latestShowToast?.(
        action === 'delete_message'
          ? 'Сообщение удалено'
          : action === 'ban_user'
            ? 'Пользователь заблокирован в Клубе'
            : 'Пользователь разблокирован',
        'success'
      );
      await Promise.all([fetchMessages(), fetchProfiles()]);
      return { ok: true };
    }
    latestShowToast?.('Нет прав модерации (проверьте Admin Secret в Supabase SQL).', 'warn');
    return { ok: false };
  }

  async function verifyAdminSecret(secret) {
    const me = getCurrentFunPayUser();
    const clean = String(secret || '').trim();
    if (!me.userId) return { ok: false, error: 'not_logged_in' };
    if (!clean) return { ok: false, error: 'empty' };
    const res = await clubApi('rpc/club_moderate', 'POST', {
      p_admin_id: me.userId,
      p_admin_secret: clean,
      p_action: 'verify'
    });
    if (res.ok && (res.data?.ok === true || res.data?.error === 'unknown_action')) {
      return { ok: true };
    }
    return { ok: false, error: res.data?.error || res.error || 'forbidden' };
  }

  async function testConnection(url, key) {
    const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
    const cleanKey = String(key || '').trim();
    const res = await clubApi('club_profiles?select=funpay_id&limit=1', 'GET', undefined, {
      urlOverride: cleanUrl,
      keyOverride: cleanKey
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: res.error || 'Неверный URL, ключ или не запущен schema.sql' };
  }

  /* ===================== 3. Supabase Realtime WebSocket ===================== */

  function disconnectRealtime() {
    if (wsHeartbeat) {
      clearInterval(wsHeartbeat);
      wsHeartbeat = null;
    }
    if (ws) {
      try { ws.close(); } catch (_) {}
      ws = null;
    }
    wsConnectedUrl = '';
  }

  function connectRealtime() {
    if (!latestSettings?.club?.enabled || !isConfigured(latestSettings)) {
      disconnectRealtime();
      return;
    }
    const base = latestSettings.club.supabaseUrl.trim().replace(/\/+$/, '');
    const key = latestSettings.club.supabaseAnonKey.trim();
    const wsUrl = `${base.replace(/^https:/i, 'wss:')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`;
    if (ws && wsConnectedUrl === wsUrl && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    disconnectRealtime();
    wsConnectedUrl = wsUrl;

    try {
      const sock = new WebSocket(wsUrl);
      ws = sock;
      let refCounter = 1;

      sock.addEventListener('open', () => {
        sock.send(
          JSON.stringify({
            topic: 'realtime:public:club_messages',
            event: 'phx_join',
            payload: {
              config: {
                broadcast: { self: false },
                presence: { key: '' },
                postgres_changes: [
                  { event: 'INSERT', schema: 'public', table: 'club_messages' },
                  { event: 'UPDATE', schema: 'public', table: 'club_messages' }
                ]
              }
            },
            ref: String(refCounter++)
          })
        );
        wsHeartbeat = setInterval(() => {
          if (sock.readyState === WebSocket.OPEN) {
            sock.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(refCounter++) }));
          }
        }, 25000);
      });

      sock.addEventListener('message', (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === 'postgres_changes') {
            const rec = msg.payload?.data?.record;
            const evType = msg.payload?.data?.type;
            if (evType === 'INSERT' && rec && !rec.is_deleted) {
              if (!messages.some((m) => Number(m.id) === Number(rec.id))) {
                messages = [...messages, rec].slice(-80);
                const me = getCurrentFunPayUser();
                if (!floatingOpen && !window.FPHHelperPage?.isHelperPage?.() && Number(rec.funpay_id) !== me.userId) {
                  unreadClubCount++;
                }
                if (Number(rec.id) > lastSeenMsgId) lastSeenMsgId = Number(rec.id);
                notifyListeners();
              }
            } else if (evType === 'UPDATE' && rec) {
              if (rec.is_deleted) {
                messages = messages.filter((m) => Number(m.id) !== Number(rec.id));
              } else {
                messages = messages.map((m) => (Number(m.id) === Number(rec.id) ? rec : m));
              }
              notifyListeners();
            }
          }
        } catch (_) {}
      });

      sock.addEventListener('close', () => {
        if (ws === sock) {
          ws = null;
          if (wsHeartbeat) { clearInterval(wsHeartbeat); wsHeartbeat = null; }
        }
      });
    } catch (_) {}
  }

  /* ===================== 4. Nick Style Helpers & Page Decorator ===================== */

  function nickClasses(profile) {
    const c = profile?.nick_color || 'default';
    const f = profile?.nick_font || 'default';
    const fx = profile?.nick_effect || 'none';
    const list = ['fph-styled-nick'];
    if (c !== 'default') list.push(`fph-nc-${c}`);
    if (f !== 'default') list.push(`fph-nf-${f}`);
    if (fx !== 'none') list.push(`fph-nfx-${fx}`);
    return list.join(' ');
  }

  function applyNickStyleToElement(el, profile) {
    if (!el || !profile) return;
    // Clear old style classes
    for (const cls of Array.from(el.classList)) {
      if (cls.startsWith('fph-nc-') || cls.startsWith('fph-nf-') || cls.startsWith('fph-nfx-') || cls === 'fph-styled-nick') {
        el.classList.remove(cls);
      }
    }
    if (latestSettings?.club?.showPublicStyles === false) return;
    for (const cls of nickClasses(profile).split(' ')) {
      if (cls) el.classList.add(cls);
    }
  }

  function buildBadgeHtml(profile, compact = true) {
    if (!profile) return '';
    const on = isOnline(profile);
    const isAdmin = profile.role === 'admin';
    const customEmoji = getBadgeEmoji(profile.custom_badge);
    const icon = isAdmin ? (customEmoji !== '⚡' ? `👑${customEmoji}` : '👑') : customEmoji;
    const isTgSub = Boolean(profile.tg_verified && !isAdmin);
    const statusDot =
      !on
        ? ''
        : profile.status_mode === 'afk'
          ? '💤'
          : profile.status_mode === 'dnd'
            ? '⛔'
            : '🟢';
    const statusLabel =
      !on
        ? 'Оффлайн'
        : profile.status_mode === 'afk'
          ? 'Отошёл (AFK)'
          : profile.status_mode === 'dnd'
            ? 'Не беспокоить'
            : 'В сети';
    const roleDesc = isAdmin
      ? 'Создатель FunPay Helper'
      : isTgSub
        ? 'Подписчик FunPay Helper (TG)'
        : 'Пользователь FunPay Helper';
    const tip = `${roleDesc} · ${statusLabel}${profile.status_text ? ` — «${profile.status_text}»` : ''}`;
    if (compact) {
      return `<span class="fph-club-badge ${isAdmin ? 'is-admin' : isTgSub ? 'is-tg' : ''}" title="${esc(tip)}">${icon}${statusDot}</span>`;
    }
    return `<span class="fph-club-profile-pill ${isAdmin ? 'is-admin' : isTgSub ? 'is-tg' : ''}" title="${esc(tip)}">${icon} ${isAdmin ? 'Создатель Helper' : isTgSub ? 'FunPay Helper · TG' : 'FunPay Helper'} ${statusDot ? `· ${statusDot} ${esc(statusLabel)}` : ''}${profile.status_text ? ` <em class="fph-club-status-quote">«${esc(profile.status_text)}»</em>` : ''}</span>`;
  }

  function decorateFunPayWithClub(settings = latestSettings) {
    if (!settings?.club?.enabled) return;

    const me = getCurrentFunPayUser();

    // 1) Profile page (/users/<id>/)
    const profMatch = location.pathname.match(/^\/(?:en\/)?users\/(\d+)/i);
    if (profMatch) {
      const targetId = Number(profMatch[1]);
      const prof = profilesById.get(targetId);
      if (prof) {
        const nameEl = document.querySelector('.profile-header .mr4');
        if (nameEl) {
          applyNickStyleToElement(nameEl, prof);
          let pill = document.querySelector('.fph-club-profile-pill');
          const html = buildBadgeHtml(prof, false);
          if (!pill) {
            const wrap = document.createElement('div');
            wrap.innerHTML = html;
            pill = wrap.firstElementChild;
            if (pill) nameEl.insertAdjacentElement('afterend', pill);
          } else {
            const tmp = document.createElement('div');
            tmp.innerHTML = html;
            if (tmp.firstElementChild) pill.replaceWith(tmp.firstElementChild);
          }
        }

        // Apply ANOTHER user's public profile banner when visiting their profile
        if (targetId !== me.userId && settings.club.showPublicBanners !== false && prof.banner_url) {
          const resolved = resolveBannerUrlForDisplay(prof.banner_url);
          if (resolved) {
            window.FPHThemes?.applyPublicProfileBanner?.(resolved, prof.banner_pos_y ?? 50);
          }
        }
      }
    }

    // 2) Usernames in lots, chats, contacts, reviews (avoid double-decorating nested .chat-msg-author-link inside .media-user-name)
    const userEls = document.querySelectorAll('.media-user-name, .chat-msg-author-link, .review-item-user a');
    for (const el of userEls) {
      if (el.closest('.fph-club-msg, .fph-page-root, .fph-club-drawer')) continue;
      if (el.matches('.chat-msg-author-link') && el.closest('.media-user-name')) continue;
      if (el.matches('.review-item-user a') && el.closest('.media-user-name')) continue;
      // Extract pure nickname without injected badges
      let rawNick = el.dataset.fphClubNick;
      if (!rawNick) {
        const cloneEl = el.cloneNode(true);
        cloneEl.querySelectorAll('.fph-club-badge, .fph-crm-badges').forEach((n) => n.remove());
        rawNick = (cloneEl.textContent || '').trim();
        if (rawNick) el.dataset.fphClubNick = rawNick;
      }
      if (!rawNick) continue;

      let prof = null;
      const link = el.matches('a[href*="/users/"]') ? el : el.querySelector('a[href*="/users/"]');
      const idM = link?.getAttribute('href')?.match(/\/users\/(\d+)/);
      if (idM) prof = profilesById.get(Number(idM[1]));
      if (!prof) prof = profilesByNick.get(rawNick.toLowerCase());
      if (!prof) continue;

      const styleTarget = link || el;
      const badgeSig = `${prof.funpay_id}|${prof.role}|${prof.tg_verified ? '1' : '0'}|${prof.custom_badge || 'bolt'}|${isOnline(prof) ? '1' : '0'}|${prof.status_mode}|${prof.status_text || ''}|${prof.nick_color}|${prof.nick_font}|${prof.nick_effect}|${settings.club.showPublicStyles !== false}`;
      if (el.dataset.fphClubSig === badgeSig && el.querySelector('.fph-club-badge')) continue;
      el.dataset.fphClubSig = badgeSig;

      applyNickStyleToElement(styleTarget, prof);

      const oldBadge = el.querySelector('.fph-club-badge');
      const tmp = document.createElement('div');
      tmp.innerHTML = buildBadgeHtml(prof, true);
      const nextBadge = tmp.firstElementChild;
      if (nextBadge) {
        if (oldBadge) oldBadge.replaceWith(nextBadge);
        else el.appendChild(nextBadge);
      }
    }
  }

  /* ===================== 5. Shared Club Chat Renderer ===================== */

  function formatMsgTime(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function renderClubChatInto(container, opts = {}) {
    if (!container) return;
    const compact = Boolean(opts.compact);
    const configured = isConfigured(latestSettings);
    const me = getCurrentFunPayUser();
    const canModerate = Boolean(myRole === 'admin' && latestSettings?.club?.adminSecret);
    const online = getOnlineProfiles();

    const feedHtml = !configured
      ? `<div class="fph-club-empty">
          <div style="font-size:22px;margin-bottom:6px;">🌐</div>
          <b>Клубный чат готов к запуску!</b>
          <div class="fph-barter-muted" style="margin-top:4px;">Подключите бесплатный проект Supabase в настройках ниже (2 минуты), и чат сразу заработает в реальном времени.</div>
        </div>`
      : connectionState === 'error'
        ? `<div class="fph-club-empty">
            <b>Нет связи с сервером Клуба</b>
            <div class="fph-barter-muted" style="margin-top:4px;">${esc(lastConnectionError)}</div>
          </div>`
        : !messages.length
          ? `<div class="fph-club-empty">Пока нет сообщений — напишите первым! 👋</div>`
          : messages
              .map((m) => {
                const isMine = Number(m.funpay_id) === me.userId;
                const isAdmin = m.role === 'admin';
                const customIcon = m.custom_badge && m.custom_badge !== 'bolt' ? getBadgeEmoji(m.custom_badge) : '';
                const roleTag = isAdmin
                  ? `<span class="fph-club-role is-admin">👑${customIcon} Создатель</span>`
                  : customIcon
                    ? `<span class="fph-club-badge is-tg" title="Подписчик Telegram @funpayhelper_ext">${customIcon}</span>`
                    : '';
                const replyHtml = m.reply_snippet
                  ? `<div class="fph-club-reply-ref">↩ <b>${esc(m.reply_author)}</b>: ${esc(m.reply_snippet)}</div>`
                  : '';
                const av = sanitizeCssImageUrl(m.avatar_url) || '/img/layout/avatar.png';
                return `
                  <div class="fph-club-msg ${isMine ? 'is-mine' : ''}" data-msg-id="${m.id}">
                    <a href="https://funpay.com/users/${Number(m.funpay_id) || 0}/" target="_blank" class="fph-club-av" style="background-image:url('${esc(av)}')" title="Профиль ${esc(m.nickname)}"></a>
                    <div class="fph-club-msg-body">
                      <div class="fph-club-msg-head">
                        <a href="https://funpay.com/users/${Number(m.funpay_id) || 0}/" target="_blank" class="fph-club-author ${nickClasses(m)}">${esc(m.nickname)}</a>
                        ${roleTag}
                        <span class="fph-club-time">${formatMsgTime(m.created_at)}</span>
                        <div class="fph-club-msg-acts">
                          <button type="button" class="fph-club-act-btn" data-club-reply="${m.id}" title="Ответить">↩</button>
                          ${canModerate ? `<button type="button" class="fph-club-act-btn is-danger" data-club-del="${m.id}" title="Удалить сообщение">🗑</button>` : ''}
                          ${canModerate && !isMine ? `<button type="button" class="fph-club-act-btn is-danger" data-club-ban="${m.funpay_id}" title="Забанить пользователя в Клубе">⛔</button>` : ''}
                        </div>
                      </div>
                      ${replyHtml}
                      <div class="fph-club-msg-text">${esc(m.body)}</div>
                    </div>
                  </div>
                `;
              })
              .join('');

    const onlineStrip =
      !compact && configured
        ? `<div class="fph-club-online-strip">
            <span class="fph-live-chip is-on">🟢 Онлайн: ${online.length}</span>
            ${online
              .slice(0, 14)
              .map(
                (p) =>
                  `<a href="https://funpay.com/users/${p.funpay_id}/" target="_blank" class="fph-club-online-user ${nickClasses(p)}" title="${esc(p.status_text || p.status_mode)}">${p.role === 'admin' ? '👑 ' : ''}${p.status_mode === 'afk' ? '💤 ' : ''}${esc(p.nickname)}</a>`
              )
              .join('')}
          </div>`
        : '';

    const replyBanner = replyDraft
      ? `<div class="fph-club-reply-bar">
          <span>↩ Ответ для <b>${esc(replyDraft.author)}</b>: ${esc(replyDraft.snippet)}</span>
          <button type="button" class="fph-quick-btn" data-club-cancel-reply>✕</button>
        </div>`
      : '';

    // Preserve active input value across re-renders
    const prevVal = container.querySelector('[data-club-input]')?.value || '';
    const wasFocused = document.activeElement === container.querySelector('[data-club-input]');

    container.innerHTML = `
      ${onlineStrip}
      <div class="fph-club-feed ${compact ? 'is-compact' : ''}" data-club-feed>${feedHtml}</div>
      ${replyBanner}
      <form class="fph-club-form" data-club-form>
        <input type="text" class="fph-page-input" data-club-input maxlength="500" placeholder="${
          !configured
            ? 'Клуб временно недоступен...'
            : !me.userId
              ? 'Войдите в аккаунт FunPay, чтобы писать в Клубе...'
              : myBanned
                ? 'Доступ к чату ограничен'
                : 'Написать в Клуб FunPay Helper... (Enter)'
        }" ${!configured || !me.userId || myBanned ? 'disabled' : ''} value="${esc(prevVal)}">
        <button type="submit" class="fph-an-btn is-blue" ${!configured || !me.userId || myBanned ? 'disabled' : ''}>Отправить</button>
      </form>
    `;

    const feedEl = container.querySelector('[data-club-feed]');
    if (feedEl) feedEl.scrollTop = feedEl.scrollHeight;

    const inp = container.querySelector('[data-club-input]');
    if (wasFocused && inp) {
      inp.focus();
      try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (_) {}
    }

    container.querySelector('[data-club-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!inp) return;
      const val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      await sendMessage(val);
    });

    container.querySelector('[data-club-cancel-reply]')?.addEventListener('click', () => {
      replyDraft = null;
      notifyListeners();
    });

    container.querySelectorAll('[data-club-reply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = messages.find((x) => String(x.id) === btn.dataset.clubReply);
        if (!m) return;
        replyDraft = { id: m.id, author: m.nickname, snippet: String(m.body || '').slice(0, 70) };
        notifyListeners();
        container.querySelector('[data-club-input]')?.focus();
      });
    });

    container.querySelectorAll('[data-club-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moderate('delete_message', Number(btn.dataset.clubDel), null);
      });
    });

    container.querySelectorAll('[data-club-ban]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = Number(btn.dataset.clubBan);
        if (confirm(`Забанить пользователя #${uid} и удалить его сообщения в чате Клуба?`)) {
          moderate('ban_user', null, uid);
        }
      });
    });
  }

  /* ===================== 6. Compact Floating Club Drawer ===================== */

  function updateFloatingDrawer() {
    const onHelper = Boolean(window.FPHHelperPage?.isHelperPage?.());
    const enabled = Boolean(latestSettings?.club?.enabled && latestSettings?.club?.showFloatingChat && !onHelper);
    let wrap = document.querySelector('.fph-club-drawer-wrap');

    if (!enabled) {
      wrap?.remove();
      return;
    }

    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'fph-club-drawer-wrap';
      document.body?.appendChild(wrap);
    }

    const onlineCnt = getOnlineProfiles().length;

    if (!floatingOpen) {
      wrap.innerHTML = `
        <button type="button" class="fph-club-fab" data-fab-open title="Открыть закрытый чат Клуба FunPay Helper">
          <span>⚡ Клуб</span>
          <span class="fph-club-fab-online">🟢 ${isConfigured() ? onlineCnt : '—'}</span>
          ${unreadClubCount > 0 ? `<span class="fph-club-fab-unread">${unreadClubCount > 99 ? '99+' : unreadClubCount}</span>` : ''}
        </button>
      `;
      wrap.querySelector('[data-fab-open]')?.addEventListener('click', () => {
        floatingOpen = true;
        unreadClubCount = 0;
        if (isConfigured()) {
          fetchMessages();
          fetchProfiles();
          connectRealtime();
        }
        updateFloatingDrawer();
      });
      return;
    }

    let drawer = wrap.querySelector('.fph-club-drawer');
    if (!drawer) {
      wrap.innerHTML = `
        <div class="fph-club-drawer">
          <div class="fph-club-drawer-head">
            <div class="fph-club-drawer-title">⚡ Клуб Helper <span class="fph-club-fab-online" data-drawer-online>🟢 ${onlineCnt}</span></div>
            <div style="display:flex;gap:5px;align-items:center;">
              <a href="https://funpay.com/helper#club" class="fph-quick-btn" title="Открыть на весь экран и настроить стиль ника">↗</a>
              <button type="button" class="fph-quick-btn" data-fab-close title="Свернуть">✕</button>
            </div>
          </div>
          <div class="fph-club-drawer-body" data-drawer-body></div>
        </div>
      `;
      wrap.querySelector('[data-fab-close]')?.addEventListener('click', () => {
        floatingOpen = false;
        if (!document.querySelector('[data-club-full-chat]')) {
          disconnectRealtime();
        }
        updateFloatingDrawer();
      });
    } else {
      const cntEl = drawer.querySelector('[data-drawer-online]');
      if (cntEl) cntEl.textContent = `🟢 ${isConfigured() ? onlineCnt : '—'}`;
    }

    const bodyEl = wrap.querySelector('[data-drawer-body]');
    if (bodyEl) renderClubChatInto(bodyEl, { compact: true });
  }

  /* ===================== 7. Lifecycle & Timers ===================== */

  function startClubLoops() {
    if (!heartbeatTimer) {
      heartbeatTimer = setInterval(() => {
        if (document.hidden || !latestSettings?.club?.enabled || !isConfigured(latestSettings)) return;
        syncMyProfile(latestSettings, true);
        fetchProfiles();
      }, 45000);
    }
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (document.hidden || !latestSettings?.club?.enabled || !isConfigured(latestSettings)) return;
        const chatVisible = floatingOpen || Boolean(document.querySelector('[data-club-full-chat]'));
        if (chatVisible && (!ws || ws.readyState !== WebSocket.OPEN)) {
          fetchMessages();
        }
      }, 6000);
    }
  }

  async function initClub(settings, showToast) {
    latestSettings = settings;
    latestShowToast = showToast;

    if (!settings?.club?.enabled) {
      disconnectRealtime();
      document.querySelector('.fph-club-drawer-wrap')?.remove();
      return;
    }

    // 1. Hydrate instantly from local 60s cache (zero network delay!)
    const cacheInfo = await hydrateProfilesFromCache();
    const selfProf = buildLocalSelfProfile(settings);
    if (selfProf) upsertLocalCache(selfProf);
    decorateFunPayWithClub(settings);
    updateFloatingDrawer();

    if (!isConfigured(settings)) {
      connectionState = 'unconfigured';
      disconnectRealtime();
      notifyListeners();
      return;
    }

    connectionState = cacheInfo.count > 0 ? 'connected' : 'connecting';
    startClubLoops();

    // 2. Defer Supabase network sync until after FunPay finishes painting so page load stays instant
    const runNetworkSync = async () => {
      await syncMyProfile(settings, false);
      const chatVisible = isChatViewOpen();
      if (!cacheInfo.fresh || chatVisible) {
        await fetchProfiles();
      }
      if (chatVisible) {
        await fetchMessages();
        connectRealtime();
      }
    };

    clearTimeout(deferredSyncTimer);
    if (isChatViewOpen()) {
      runNetworkSync();
    } else {
      const scheduleAfterLoad = () => {
        deferredSyncTimer = setTimeout(runNetworkSync, 750);
      };
      if (document.readyState === 'complete') scheduleAfterLoad();
      else window.addEventListener('load', scheduleAfterLoad, { once: true });
    }
  }

  async function checkTgVerification() {
    await fetchProfiles();
    await syncMyProfile(latestSettings, true);
    return hasTgPerks();
  }

  function getState() {
    return {
      configured: isConfigured(latestSettings),
      connectionState,
      lastConnectionError,
      myRole,
      myBanned,
      myTgVerified: hasTgPerks(),
      botUsername: TG_BOT_USERNAME,
      channelUrl: TG_CHANNEL_URL,
      onlineCount: getOnlineProfiles().length,
      onlineList: getOnlineProfiles(),
      totalKnownUsers: profilesById.size,
      me: getCurrentFunPayUser()
    };
  }

  let lastActivateAt = 0;

  function activateChat() {
    if (!latestSettings?.club?.enabled || !isConfigured(latestSettings)) return;
    if (Date.now() - lastActivateAt < 5000 && ws && ws.readyState === WebSocket.OPEN) return;
    lastActivateAt = Date.now();
    fetchMessages();
    fetchProfiles();
    connectRealtime();
  }

  window.FPHClub = {
    NICK_COLORS,
    NICK_FONTS,
    NICK_EFFECTS,
    NICK_BADGES,
    STATUS_MODES,
    TG_CHANNEL_URL,
    TG_BOT_USERNAME,
    hasTgPerks,
    getBadgeEmoji,
    checkTgVerification,
    initClub,
    activateChat,
    syncMyProfile,
    fetchProfiles,
    fetchMessages,
    sendMessage,
    moderate,
    verifyAdminSecret,
    testConnection,
    decorateFunPayWithClub,
    renderClubChatInto,
    nickClasses,
    subscribe,
    getState
  };
})();
