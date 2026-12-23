(() => {
  'use strict';

  const DRAFTS_KEY = 'fph-chat-drafts-v1';
  let pinnedIds = new Set();
  let pinsLoaded = false;
  let activeFilter = 'all'; // 'all' | 'unread' | 'pinned' | 'order' | 'crm'
  let contactSearchQuery = '';
  let lastDraftChatKey = null;
  let slashActiveIdx = 0;
  let latestChatSettings = null;

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadDrafts() {
    try {
      return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function saveDrafts(map) {
    try {
      const entries = Object.entries(map).slice(-80);
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch (_) {}
  }

  function getCurrentChatKey() {
    const node = new URLSearchParams(location.search).get('node');
    if (node) return `node:${node}`;
    const ord = location.pathname.match(/^\/(?:en\/)?orders\/([A-Z0-9]+)/i);
    if (ord) return `order:${ord[1].toUpperCase()}`;
    return null;
  }

  async function ensurePins() {
    if (pinsLoaded) return;
    try {
      const data = await chrome.storage.local.get('fphPinnedChats');
      pinnedIds = new Set(Array.isArray(data.fphPinnedChats) ? data.fphPinnedChats.map(String) : []);
    } catch (_) {}
    pinsLoaded = true;
  }

  async function togglePin(nodeId, showToast) {
    const id = String(nodeId || '');
    if (!id) return;
    await ensurePins();
    if (pinnedIds.has(id)) {
      pinnedIds.delete(id);
      showToast?.('Чат откреплён', 'info');
    } else {
      pinnedIds.add(id);
      showToast?.('Чат закреплён наверху списка 📌', 'success');
    }
    try {
      await chrome.storage.local.set({ fphPinnedChats: [...pinnedIds] });
    } catch (_) {}
    applyContactListEnhancements();
  }

  /* ------------------ 1. Drafts in Chat Input & Contact List ------------------ */

  function bindChatDrafts(settings) {
    if (settings?.chat?.enableDrafts === false) return;
    const chatKey = getCurrentChatKey();
    const form = document.querySelector('.chat-form, form.chat-form');
    const textarea = form?.querySelector('textarea.form-control, textarea[name="content"], textarea');
    if (!chatKey || !textarea || !textarea.offsetParent) return;

    const drafts = loadDrafts();

    // Restore draft once when entering a chat
    if (lastDraftChatKey !== chatKey) {
      lastDraftChatKey = chatKey;
      const saved = drafts[chatKey];
      if (saved && !textarea.value.trim()) {
        textarea.value = saved;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    if (textarea.dataset.fphDraftBound === chatKey) return;
    textarea.dataset.fphDraftBound = chatKey;

    const persistNow = () => {
      const key = getCurrentChatKey();
      if (!key) return;
      const all = loadDrafts();
      const val = textarea.value;
      if (val.trim()) all[key] = val;
      else delete all[key];
      saveDrafts(all);
      renderDraftBadgesInContacts();
    };

    textarea.addEventListener('input', persistNow);
    form.addEventListener('submit', () => {
      setTimeout(() => {
        const key = getCurrentChatKey();
        if (!key) return;
        const all = loadDrafts();
        delete all[key];
        saveDrafts(all);
        renderDraftBadgesInContacts();
      }, 60);
    });
  }

  function renderDraftBadgesInContacts() {
    const drafts = loadDrafts();
    document.querySelectorAll('.contact-list .contact-item').forEach((item) => {
      const id = item.dataset.id;
      const msgEl = item.querySelector('.contact-item-message');
      if (!id || !msgEl) return;
      const draft = drafts[`node:${id}`];
      const existing = msgEl.querySelector('.fph-draft-preview');
      if (draft && draft.trim()) {
        const preview = draft.trim().replace(/\s+/g, ' ').slice(0, 42);
        if (!msgEl.dataset.fphOrigMsg) msgEl.dataset.fphOrigMsg = msgEl.textContent;
        if (!existing) {
          const span = document.createElement('span');
          span.className = 'fph-draft-preview';
          span.innerHTML = `<b>Черновик:</b> ${esc(preview)}`;
          msgEl.prepend(span);
        } else {
          existing.innerHTML = `<b>Черновик:</b> ${esc(preview)}`;
        }
      } else if (existing) {
        existing.remove();
      }
    });
  }

  /* ------------------ 2. Pinned Chats & Smart Filter Bar ------------------ */

  function renderContactFilterBar(settings) {
    const contactsWrap = document.querySelector('.chat-contacts');
    const list = contactsWrap?.querySelector('.contact-list');
    if (!contactsWrap || !list) return;

    if (settings?.chat?.enablePinsAndFilters === false) {
      contactsWrap.querySelector('.fph-chat-tools')?.remove();
      return;
    }

    let bar = contactsWrap.querySelector('.fph-chat-tools');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'fph-chat-tools';
      bar.innerHTML = `
        <input type="search" class="fph-chat-search" placeholder="Поиск по диалогам..." value="${esc(contactSearchQuery)}">
        <div class="fph-chat-filter-pills">
          <button type="button" class="fph-cf-btn is-active" data-cf="all">Все</button>
          <button type="button" class="fph-cf-btn" data-cf="unread">Непроч.</button>
          <button type="button" class="fph-cf-btn" data-cf="pinned">📌</button>
          <button type="button" class="fph-cf-btn" data-cf="order">⏳ Заказ</button>
          <button type="button" class="fph-cf-btn" data-cf="crm">★ CRM</button>
        </div>
      `;
      list.parentElement?.insertBefore(bar, list);

      bar.querySelector('.fph-chat-search')?.addEventListener('input', (e) => {
        contactSearchQuery = e.target.value.trim().toLowerCase();
        applyContactListEnhancements();
      });

      bar.querySelectorAll('[data-cf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeFilter = btn.dataset.cf;
          bar.querySelectorAll('[data-cf]').forEach((b) => b.classList.toggle('is-active', b.dataset.cf === activeFilter));
          applyContactListEnhancements();
        });
      });
    }
  }

  function applyContactListEnhancements(settings, showToast) {
    const list = document.querySelector('.contact-list');
    if (!list) return;
    if (settings?.chat?.enablePinsAndFilters === false) return;

    list.classList.add('fph-contact-flex');
    const items = list.querySelectorAll('.contact-item');

    for (const item of items) {
      const id = String(item.dataset.id || '');
      const isPinned = Boolean(id && pinnedIds.has(id));
      item.classList.toggle('fph-contact-pinned', isPinned);

      if (id && !item.querySelector('.fph-pin-btn')) {
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'fph-pin-btn';
        pinBtn.innerHTML =
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
        pinBtn.title = 'Закрепить / открепить чат';
        pinBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          togglePin(id, showToast);
        });
        item.appendChild(pinBtn);
      }

      const nameEl = item.querySelector('.media-user-name');
      const username = (nameEl?.dataset?.fphUser || nameEl?.textContent || '').trim();
      const cli = window.FPHCrmChat?.getClient?.(username);
      const hist = window.FPHCrmChat?.getBuyerHistory?.(username);
      const isUnread = item.classList.contains('unread');
      const hasOrder = Boolean(hist?.unconfirmed?.length);
      const hasCrm = Boolean((cli?.tags && cli.tags.length) || cli?.note?.trim() || (hist?.closedCount || 0) >= 2);

      let visible = true;
      if (activeFilter === 'unread') visible = isUnread;
      else if (activeFilter === 'pinned') visible = isPinned;
      else if (activeFilter === 'order') visible = hasOrder;
      else if (activeFilter === 'crm') visible = hasCrm;

      if (visible && contactSearchQuery) {
        const hay = `${username} ${item.querySelector('.contact-item-message')?.textContent || ''}`.toLowerCase();
        visible = hay.includes(contactSearchQuery);
      }

      item.classList.toggle('fph-contact-hidden', !visible);
    }

    renderDraftBadgesInContacts();
  }

  /* ------------------ 3. Slash Commands (/) Autocomplete ------------------ */

  function bindSlashCommands(settings) {
    if (settings?.chat?.enableSlashCommands === false) return;
    const form = document.querySelector('.chat-form, form.chat-form');
    const textarea = form?.querySelector('textarea.form-control, textarea[name="content"], textarea');
    if (!form || !textarea || textarea.dataset.fphSlashBound) return;
    textarea.dataset.fphSlashBound = '1';

    let menu = null;

    const closeMenu = () => {
      menu?.remove();
      menu = null;
      slashActiveIdx = 0;
    };

    const getMatches = () => {
      if (latestChatSettings?.chat?.enableSlashCommands === false) return [];
      const val = textarea.value;
      if (!val.startsWith('/')) return [];
      const q = val.slice(1).trim().toLowerCase();
      const templates = latestChatSettings?.chat?.templates || [];
      return templates.filter((t) => !q || t.label.toLowerCase().includes(q) || t.text.toLowerCase().includes(q));
    };

    const applyTemplate = (tpl) => {
      textarea.value = tpl.text;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.focus();
      closeMenu();
    };

    const renderMenu = () => {
      const matches = getMatches();
      if (!matches.length) {
        closeMenu();
        return;
      }
      if (slashActiveIdx >= matches.length) slashActiveIdx = 0;

      if (!menu) {
        menu = document.createElement('div');
        menu.className = 'fph-slash-menu';
        const anchor = document.querySelector('.fph-quick-bar') || form;
        anchor.parentElement?.insertBefore(menu, anchor);
      }

      menu.innerHTML = `
        <div class="fph-slash-head">Быстрые шаблоны (↑↓ выбор · Enter вставить · Esc закрыть)</div>
        ${matches
          .slice(0, 8)
          .map(
            (t, idx) => `
          <button type="button" class="fph-slash-item ${idx === slashActiveIdx ? 'is-active' : ''}" data-idx="${idx}">
            <b>/${esc(t.label)}</b>
            <span>${esc(t.text)}</span>
          </button>
        `
          )
          .join('')}
      `;

      menu.querySelectorAll('.fph-slash-item').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const tpl = matches[Number(btn.dataset.idx)];
          if (tpl) applyTemplate(tpl);
        });
      });
    };

    textarea.addEventListener('input', renderMenu);
    textarea.addEventListener('blur', () => setTimeout(closeMenu, 150));
    textarea.addEventListener('keydown', (e) => {
      if (!menu) return;
      const matches = getMatches();
      if (!matches.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        slashActiveIdx = (slashActiveIdx + 1) % matches.length;
        renderMenu();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        slashActiveIdx = (slashActiveIdx - 1 + matches.length) % matches.length;
        renderMenu();
      } else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const tpl = matches[slashActiveIdx];
        if (tpl) applyTemplate(tpl);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
      }
    });
  }

  /* ------------------ 4. Hover Quote / Reply Button ------------------ */

  function injectHoverQuoteButtons(settings) {
    if (settings?.chat?.enableQuotes === false) return;
    const isPublic =
      location.pathname === '/' ||
      location.pathname === '/en/' ||
      document.querySelector('.chat')?.dataset?.name === 'flood';
    if (isPublic) return;

    const msgList = document.querySelector('.chat-message-list, .chat-msg-list');
    if (!msgList) return;

    msgList.querySelectorAll('.chat-msg-item').forEach((item) => {
      if (item.dataset.fphQuoteInit || item.classList.contains('chat-msg-system')) return;
      const textEl = item.querySelector('.chat-msg-text');
      if (!textEl) return;
      const raw = textEl.textContent.trim();
      if (!raw) return;

      item.dataset.fphQuoteInit = '1';
      item.classList.add('fph-msg-quotable');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fph-quote-hover-btn';
      btn.textContent = '↩';
      btn.title = 'Цитировать сообщение в ответ';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const textarea = document.querySelector('.chat-form textarea.form-control, .chat-form textarea');
        if (!textarea) return;
        const snippet = raw.replace(/\s+/g, ' ').slice(0, 120);
        const quote = `> «${snippet}${raw.length > 120 ? '…' : ''}»\n`;
        textarea.value = quote + (textarea.value ? `${textarea.value}` : '');
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.focus();
      });
      item.appendChild(btn);
    });
  }

  /* ------------------ 5. Quick Review Replies ------------------ */

  function injectReviewQuickReplies() {
    const forms = document.querySelectorAll('.review-item-answer-form, form.review-reply-form');
    const replies = [
      'Спасибо за отзыв и доверие! Буду рад видеть вас снова!',
      'Благодарю за 5★! Приятной игры!',
      'Спасибо за заказ! Обращайтесь в любое время.'
    ];
    for (const form of forms) {
      if (form.querySelector('.fph-rev-quick-bar')) continue;
      const ta = form.querySelector('textarea');
      if (!ta) continue;
      const bar = document.createElement('div');
      bar.className = 'fph-rev-quick-bar';
      for (const text of replies) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fph-quick-btn';
        b.textContent = text.slice(0, 26) + '…';
        b.title = text;
        b.addEventListener('click', () => {
          ta.value = text;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          ta.focus();
        });
        bar.appendChild(b);
      }
      ta.insertAdjacentElement('beforebegin', bar);
    }
  }

  async function refreshChatPro(settings, showToast) {
    latestChatSettings = settings;
    await ensurePins();
    renderContactFilterBar(settings);
    applyContactListEnhancements(settings, showToast);
    bindChatDrafts(settings);
    bindSlashCommands(settings);
    injectHoverQuoteButtons(settings);
    injectReviewQuickReplies();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.fphPinnedChats?.newValue) {
      pinnedIds = new Set(changes.fphPinnedChats.newValue.map(String));
      applyContactListEnhancements();
    }
  });

  window.FPHChatPro = {
    refreshChatPro
  };
})();
