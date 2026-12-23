(() => {
  'use strict';

  const CRM_TAGS = [
    { id: 'regular', label: 'Постоянник', color: '#34d399' },
    { id: 'vip', label: 'VIP', color: '#fbbf24' },
    { id: 'discount', label: 'Скидка', color: '#38bdf8' },
    { id: 'haggler', label: 'Торгуется', color: '#fb923c' },
    { id: 'blacklist', label: 'ЧС', color: '#f87171' }
  ];

  const DEFAULT_REMINDER_RU =
    'Здравствуйте! Заказ {order} полностью выполнен — проверьте, пожалуйста, всё ли в порядке. Если всё отлично, подтвердите выполнение заказа, и буду очень благодарен за отзыв!';
  const DEFAULT_REMINDER_EN =
    'Hi! Your order {order} is complete — please check that everything looks good. If all is well, kindly confirm the order and I would really appreciate a review!';

  let clientsCache = {};
  let buyerHistoryCache = {};
  let cacheLoaded = false;
  const translationCache = new Map();

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normUser(name) {
    return String(name || '').trim().toLowerCase();
  }

  function hasCyrillic(text) {
    return /[а-яё]/i.test(String(text || ''));
  }

  async function ensureCache() {
    if (cacheLoaded) return;
    const data = await chrome.storage.local.get(['fphClients', 'fphBuyerHistory']);
    clientsCache = data.fphClients || {};
    buyerHistoryCache = data.fphBuyerHistory || {};
    cacheLoaded = true;
  }

  async function saveClient(username, patch) {
    const key = normUser(username);
    if (!key) return null;
    await ensureCache();
    const prev = clientsCache[key] || {
      name: username.trim(),
      tags: [],
      server: '',
      bracket: '',
      hasSak2: '',
      hasSpeed: '',
      discord: '',
      note: ''
    };
    const next = { ...prev, ...patch, name: username.trim(), updatedAt: Date.now() };
    clientsCache[key] = next;
    await chrome.storage.local.set({ fphClients: clientsCache });
    return next;
  }

  function getClient(username) {
    return clientsCache[normUser(username)] || null;
  }

  function getBuyerHistory(username) {
    return buyerHistoryCache[normUser(username)] || null;
  }

  function getActiveChatBuyer() {
    // Private chat (/chat/?node=...) or order page (/orders/XXXX/)
    const isPublic =
      location.pathname === '/' ||
      location.pathname === '/en/' ||
      document.querySelector('.chat')?.dataset?.name === 'flood';
    if (isPublic) return null;

    const myName = document.querySelector('.user-link-name')?.textContent?.trim() || '';
    const headerLink = document.querySelector(
      '.chat-header .media-user-name a, .chat-header .media-user-name, .chat-full .chat-header a[href*="/users/"]'
    );
    if (headerLink) {
      const name = headerLink.textContent.trim();
      if (name && normUser(name) !== normUser(myName)) return name;
    }

    // Order page fallback
    const orderPartner = document.querySelector('.chat-header .media-user-name, .order-header .media-user-name');
    if (orderPartner) {
      const name = orderPartner.textContent.trim();
      if (name && normUser(name) !== normUser(myName)) return name;
    }
    return null;
  }

  function cleanOrderId(raw) {
    const s = String(raw || '').trim();
    return s.match(/#[A-Z0-9]+/i)?.[0] || s.replace(/[^\w#\-]/g, '').trim();
  }

  function detectCurrentPageUnconfirmedOrder(buyerName) {
    // 1. On /orders/<ID>/ page directly
    const orderMatch = location.pathname.match(/^\/(?:en\/)?orders\/([A-Z0-9]+)\/?/i);
    if (orderMatch) {
      const statusText = (
        document.querySelector('.param-item .text-primary, .order-status, .page-header')?.textContent || ''
      ).toLowerCase();
      const bodyText = document.querySelector('.param-list, .order-params')?.textContent?.toLowerCase() || '';
      if (
        (statusText.includes('оплачен') || bodyText.includes('оплачен') || bodyText.includes('paid')) &&
        !bodyText.includes('закрыт') &&
        !bodyText.includes('возврат')
      ) {
        return { orderId: `#${orderMatch[1].toUpperCase()}`, onOrderPage: true };
      }
    }

    // 2. From saved /orders/trade buyer history
    const hist = getBuyerHistory(buyerName);
    if (hist?.unconfirmed?.length) {
      return {
        orderId: cleanOrderId(hist.unconfirmed[0].orderId),
        onOrderPage: false,
        count: hist.unconfirmed.length
      };
    }
    return null;
  }

  function buildReminderText(orderId, server) {
    const cleanId = cleanOrderId(orderId);
    const isEn = String(server || '').toUpperCase() === 'EU' && !hasCyrillic(document.querySelector('.chat-message-list')?.textContent || '');
    const tpl = isEn ? DEFAULT_REMINDER_EN : DEFAULT_REMINDER_RU;
    return tpl.replace(/\{order\}/g, cleanId || '').replace(/\s{2,}/g, ' ').trim();
  }

  /* ----------------------- 1. Badges on Contact List ----------------------- */

  function renderContactBadges() {
    const items = document.querySelectorAll('.contact-list .contact-item');
    if (!items.length) return;

    for (const item of items) {
      const nameEl = item.querySelector('.media-user-name');
      if (!nameEl) continue;
      // Extract clean username without our previously injected badges
      let cleanName = nameEl.dataset.fphUser;
      if (!cleanName) {
        const clone = nameEl.cloneNode(true);
        clone.querySelectorAll('.fph-crm-badges, .fph-club-badge').forEach((n) => n.remove());
        cleanName = clone.textContent.trim();
        nameEl.dataset.fphUser = cleanName;
      }

      const client = getClient(cleanName);
      const hist = getBuyerHistory(cleanName);
      const tags = client?.tags || [];
      const hasNote = Boolean(client?.note?.trim());
      const hasUnconfirmed = Boolean(hist?.unconfirmed?.length);
      const closedCnt = hist?.closedCount || 0;

      let wrap = nameEl.querySelector('.fph-crm-badges');
      if (!tags.length && !hasNote && !hasUnconfirmed && closedCnt < 2) {
        wrap?.remove();
        continue;
      }

      if (!wrap) {
        wrap = document.createElement('span');
        wrap.className = 'fph-crm-badges';
        nameEl.appendChild(wrap);
      }

      const pills = [];
      for (const tagId of tags) {
        const def = CRM_TAGS.find((t) => t.id === tagId);
        if (def) {
          pills.push(
            `<span class="fph-crm-pill" style="--tag-c:${def.color}" title="${esc(def.label)}">${esc(def.label)}</span>`
          );
        }
      }
      if (closedCnt >= 2 && !tags.includes('regular')) {
        pills.push(
          `<span class="fph-crm-pill" style="--tag-c:#34d399" title="Постоянный покупатель (${closedCnt} зак.)">★${closedCnt}</span>`
        );
      }
      if (hasUnconfirmed) {
        pills.push(`<span class="fph-crm-pill" style="--tag-c:#fbbf24" title="Есть неподтверждённый заказ">⏳</span>`);
      }
      if (hasNote && !pills.length) {
        pills.push(`<span class="fph-crm-pill" style="--tag-c:#94a3b8" title="${esc(client.note)}">📝</span>`);
      }

      const html = pills.join('');
      if (wrap.innerHTML !== html) wrap.innerHTML = html;
    }
  }

  /* ----------------------- 2. Client CRM Card in Chat ---------------------- */

  async function renderClientCrmPanel(options = {}) {
    const { onApplyToBarter, onInsertMessage, showToast } = options;
    await ensureCache();
    renderContactBadges();

    const buyer = getActiveChatBuyer();
    const existing = document.querySelector('.fph-crm-card');
    if (!buyer) {
      existing?.remove();
      return;
    }

    const host =
      document.querySelector('.chat-detail-list') ||
      document.querySelector('.chat-detail') ||
      document.querySelector('.order-params, .param-list');
    if (!host) return;

    const key = normUser(buyer);
    if (existing && existing.dataset.buyerKey === key && !options.force) {
      return;
    }

    const client = getClient(buyer) || {
      name: buyer,
      tags: [],
      discord: '',
      note: ''
    };
    const hist = getBuyerHistory(buyer);
    const unconfirmed = detectCurrentPageUnconfirmedOrder(buyer);

    const card = existing || document.createElement('div');
    card.className = 'fph-crm-card';
    card.dataset.buyerKey = key;

    const histSummary = hist
      ? `Заказов: <b>${hist.totalCount}</b> (закрыто ${hist.closedCount}) · <b>${Math.round(hist.totalRub || 0).toLocaleString('ru-RU')} ₽</b>`
      : 'История заказов не загружена (открой «Продажи»)';

    const unconfirmedHtml = unconfirmed
      ? `<div class="fph-crm-alert">
          <span>⏳ Не подтверждён ${esc(unconfirmed.orderId)}${unconfirmed.count > 1 ? ` (+${unconfirmed.count - 1})` : ''}</span>
          <button type="button" class="fph-quick-btn fph-crm-remind-btn" data-act="remind">🔔 Напомнить</button>
        </div>`
      : '';

    const tagsHtml = CRM_TAGS.map((t) => {
      const active = (client.tags || []).includes(t.id);
      return `<button type="button" class="fph-crm-tag-btn ${active ? 'is-active' : ''}" data-tag="${t.id}" style="--tag-c:${t.color}">${esc(t.label)}</button>`;
    }).join('');

    card.innerHTML = `
      <div class="fph-crm-head">
        <span class="fph-crm-title">👤 CRM · ${esc(buyer)}</span>
        <span class="fph-badge">Заметка</span>
      </div>
      <div class="fph-crm-hist">${histSummary}</div>
      ${unconfirmedHtml}
      <div class="fph-crm-tags">${tagsHtml}</div>
      <input type="text" class="fph-crm-input" data-field="discord" placeholder="Discord / Telegram / контакт..." value="${esc(client.discord || '')}">
      <textarea class="fph-crm-note" data-field="note" rows="2" placeholder="Заметка о клиенте (скидки, особенности)...">${esc(client.note || '')}</textarea>
      <div class="fph-crm-foot">
        <span class="fph-crm-saved" data-role="saved"></span>
      </div>
    `;

    if (card.parentElement !== host) {
      host.appendChild(card);
    }

    const markSaved = () => {
      const el = card.querySelector('[data-role="saved"]');
      if (!el) return;
      el.textContent = '✓ Сохранено';
      clearTimeout(el._t);
      el._t = setTimeout(() => {
        el.textContent = '';
      }, 1500);
    };

    card.querySelectorAll('[data-tag]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tagId = btn.dataset.tag;
        const cur = getClient(buyer)?.tags || [];
        const nextTags = cur.includes(tagId) ? cur.filter((x) => x !== tagId) : [...cur, tagId];
        btn.classList.toggle('is-active', nextTags.includes(tagId));
        await saveClient(buyer, { tags: nextTags });
        renderContactBadges();
        markSaved();
      });
    });

    let debounceTimer = null;
    card.querySelectorAll('[data-field]').forEach((el) => {
      const handler = () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(async () => {
          const patch = {};
          patch[el.dataset.field] = el.value;
          await saveClient(buyer, patch);
          renderContactBadges();
          markSaved();
        }, 350);
      };
      el.addEventListener('input', handler);
    });

    card.querySelector('[data-act="remind"]')?.addEventListener('click', () => {
      const msg = buildReminderText(unconfirmed?.orderId, '');
      onInsertMessage?.(msg, false);
      showToast?.('Напоминание вставлено в чат', 'success');
    });
  }

  /* ----------------------- 3. Chat RU <-> EN Translator -------------------- */

  async function translateText(text, targetLang) {
    const clean = String(text || '').trim();
    if (!clean) return null;
    const tl = targetLang || (hasCyrillic(clean) ? 'en' : 'ru');
    const cacheKey = `${tl}:${clean}`;
    if (translationCache.has(cacheKey)) {
      return { text: translationCache.get(cacheKey), targetLang: tl };
    }

    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'FPH_TRANSLATE', text: clean, targetLang: tl }, (res) => {
          void chrome.runtime.lastError;
          if (res?.ok && res.translated) {
            translationCache.set(cacheKey, res.translated);
            resolve({ text: res.translated, targetLang: tl, detectedLang: res.detectedLang });
          } else {
            resolve(null);
          }
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function injectMessageTranslateButtons() {
    // Clean up any legacy per-message icons (replaced by unified translate button)
    document.querySelectorAll('.fph-msg-tr-btn').forEach((el) => el.remove());
  }

  async function toggleChatMessagesTranslation(showToast) {
    const msgList = document.querySelector('.chat-message-list, .chat-msg-list');
    if (!msgList) return;

    const existingBoxes = msgList.querySelectorAll('.fph-msg-translated');
    if (existingBoxes.length) {
      existingBoxes.forEach((b) => b.remove());
      showToast?.('Перевод сообщений скрыт.', 'info');
      return;
    }

    const myName = normUser(document.querySelector('.user-link-name')?.textContent || '');
    const allItems = Array.from(msgList.querySelectorAll('.chat-msg-item')).filter(
      (item) => !item.classList.contains('chat-msg-system') && item.querySelector('.chat-msg-text')?.textContent?.trim()
    );
    if (!allItems.length) {
      showToast?.('В чате нет сообщений для перевода.', 'warn');
      return;
    }

    // Track author for each message item (FunPay omits author header on consecutive messages)
    let curAuthor = '';
    const annotated = allItems.map((item) => {
      const aEl = item.querySelector('.chat-msg-author-link');
      if (aEl) curAuthor = normUser(aEl.textContent);
      const textEl = item.querySelector('.chat-msg-text');
      const raw = (textEl?.textContent || '').trim();
      return { item, textEl, raw, isMine: Boolean(myName && curAuthor === myName) };
    });

    // Prefer buyer messages (last 10); fallback to all last 10 if none
    const buyerMsgs = annotated.filter((m) => !m.isMine && m.raw.length >= 2).slice(-10);
    const targets = buyerMsgs.length ? buyerMsgs : annotated.filter((m) => m.raw.length >= 2).slice(-10);

    if (!targets.length) {
      showToast?.('Нет подходящих сообщений для перевода.', 'warn');
      return;
    }

    showToast?.(`Перевожу сообщения (${targets.length})...`, 'info');
    let translatedCount = 0;

    for (const t of targets) {
      const tl = hasCyrillic(t.raw) ? 'en' : 'ru';
      const res = await translateText(t.raw, tl);
      if (!res?.text) continue;
      if (res.text.trim().toLowerCase() === t.raw.trim().toLowerCase()) continue;
      const box = document.createElement('div');
      box.className = 'fph-msg-translated';
      box.innerHTML = `<span class="fph-tr-tag">${tl.toUpperCase()}</span> ${esc(res.text)}`;
      t.textEl.insertAdjacentElement('afterend', box);
      translatedCount++;
    }

    if (translatedCount > 0) {
      showToast?.(`Переведено сообщений: ${translatedCount} (нажмите ещё раз, чтобы скрыть)`, 'success');
    } else {
      showToast?.('Не удалось перевести сообщения.', 'warn');
    }
  }

  async function handleUnifiedTranslate(textarea, revert, showToast) {
    const current = (textarea?.value || '').trim();
    if (!current) {
      await toggleChatMessagesTranslation(showToast);
      return;
    }
    await translateChatInput(textarea, revert, showToast);
  }

  async function translateChatInput(textarea, revert, showToast) {
    if (!textarea) return;
    const current = textarea.value.trim();
    if (!current) {
      showToast?.('Введите текст в чат для перевода.', 'warn');
      return;
    }

    if (revert && textarea.dataset.fphOrigText) {
      textarea.value = textarea.dataset.fphOrigText;
      delete textarea.dataset.fphOrigText;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      showToast?.('Возвращён исходный текст.', 'info');
      return;
    }

    const targetLang = hasCyrillic(current) ? 'en' : 'ru';
    const res = await translateText(current, targetLang);
    if (!res?.text) {
      showToast?.('Не удалось перевести текст. Проверьте соединение.', 'warn');
      return;
    }

    textarea.dataset.fphOrigText = current;
    textarea.value = res.text;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
    showToast?.(`Переведено на ${targetLang.toUpperCase()} (Shift+клик — вернуть оригинал)`, 'success');
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.fphClients?.newValue) {
      clientsCache = changes.fphClients.newValue;
      renderContactBadges();
    }
    if (changes.fphBuyerHistory?.newValue) {
      buyerHistoryCache = changes.fphBuyerHistory.newValue;
      renderContactBadges();
    }
  });

  window.FPHCrmChat = {
    CRM_TAGS,
    ensureCache,
    getClient,
    getBuyerHistory,
    getActiveChatBuyer,
    detectCurrentPageUnconfirmedOrder,
    buildReminderText,
    renderContactBadges,
    renderClientCrmPanel,
    injectMessageTranslateButtons,
    toggleChatMessagesTranslation,
    handleUnifiedTranslate,
    translateChatInput
  };
})();
