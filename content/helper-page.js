(() => {
  'use strict';

  const TABS = [
    { id: 'overview', label: '⚡ Обзор и лоты' },
    { id: 'club', label: '🌐 Клуб и чат' },
    { id: 'themes', label: '🎨 Темы и палитра' },
    { id: 'chat', label: '💬 Чат и AFK' },
    { id: 'finance', label: '📊 Заказы и финансы' },
    { id: 'sounds', label: '🔔 Уведомления и звуки' },
    { id: 'favs', label: '★ Избранное и бэкап' }
  ];

  const PAL_SWATCHES = [
    { name: 'Алый', accent: '#e11d48', glass: '#140a10' },
    { name: 'Сакура', accent: '#f472b6', glass: '#180e18' },
    { name: 'Фиолет', accent: '#a855f7', glass: '#120c1d' },
    { name: 'Синий', accent: '#5b8cff', glass: '#0c1220' },
    { name: 'Бирюза', accent: '#22d3ee', glass: '#08141c' },
    { name: 'Изумруд', accent: '#34d399', glass: '#091612' },
    { name: 'Золото', accent: '#f59e0b', glass: '#17120a' },
    { name: 'Монохром', accent: '#e2e8f0', glass: '#0f1116' }
  ];

  const EXT_VER = (() => {
    try { return chrome.runtime?.getManifest?.()?.version || '3.2.3'; } catch (_) { return '3.2.3'; }
  })();

  let activeTab = 'overview';
  let searchQuery = '';
  let nickQuery = '';
  let latestSettings = null;
  let latestApi = {};
  let crmCache = { history: {}, clients: {} };
  let clubSubscribed = false;
  let showAdminPanel = false;

  function isHelperPage() {
    return /^\/(?:en\/)?helper(?:\/|$)/i.test(location.pathname);
  }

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

  function readInitialTab() {
    const hash = location.hash.replace('#', '').trim().toLowerCase();
    if (TABS.some((t) => t.id === hash)) activeTab = hash;
  }

  async function loadCrmCache() {
    try {
      const data = await chrome.storage.local.get(['fphBuyerHistory', 'fphClients']);
      crmCache = {
        history: data.fphBuyerHistory || {},
        clients: data.fphClients || {}
      };
    } catch (_) {}
  }

  async function patchSettings(mutator, toastMsg = '', reRender = true) {
    if (!latestSettings) return;
    const next = clone(latestSettings);
    mutator(next);
    latestSettings = next;
    try {
      if (typeof latestApi.saveSettings === 'function') {
        await latestApi.saveSettings(next);
      } else {
        await chrome.storage.local.set({ fphSettings: next });
      }
      latestApi.applyTheme?.(next);
      window.FPHThemes?.applyProfileBanner?.(next);
    } catch (_) {}
    if (toastMsg) latestApi.showToast?.(toastMsg, 'success');
    if (reRender) renderHelperPage();
  }

  function ensurePalette(st) {
    if (!st.theme) st.theme = {};
    if (!st.theme.palette) {
      st.theme.palette = {
        mode: 'theme',
        accent: '#e11d48',
        glassColor: '#120b12',
        glassOpacity: 0.74,
        textColor: '#e6eaf2'
      };
    }
    return st.theme.palette;
  }

  function getAllToggleDefs(s) {
    return [
      {
        tab: 'overview',
        key: 'autoRaise.enabled',
        title: 'Автоподнятие предложений',
        desc: 'Автоматически поднимает разделы, отмеченные зелёной кнопкой «✓ В автоподнятии»',
        checked: Boolean(s.autoRaise?.enabled)
      },
      {
        tab: 'overview',
        key: 'theme.privacyMode',
        title: 'Режим стримера / приватности (Alt+P)',
        desc: 'Размывает баланс, ники, номера заказов и переписку; наведение плавно открывает текст',
        checked: Boolean(s.theme?.privacyMode)
      },
      {
        tab: 'overview',
        key: 'chat.afkEnabled',
        title: 'Режим «Нет на месте (AFK)»',
        desc: 'Автоматически отправляет ваше AFK-сообщение покупателям в открытом чате',
        checked: Boolean(s.chat?.afkEnabled)
      },
      {
        tab: 'overview',
        key: 'theme.compactTables',
        title: 'Компактные таблицы лотов',
        desc: 'Уменьшает отступы строк на витрине лотов — помещается больше предложений',
        checked: Boolean(s.theme?.compactTables)
      },
      {
        tab: 'overview',
        key: 'theme.highlightUnread',
        title: 'Подсветка непрочитанных диалогов',
        desc: 'Выделяет непрочитанные чаты акцентной полосой в списке контактов',
        checked: s.theme?.highlightUnread !== false
      },
      {
        tab: 'chat',
        key: 'chat.showQuickReplies',
        title: 'Панель быстрых шаблонов над чатом',
        desc: 'Кнопки вставки ответов (клик — вставить, Shift+клик — сразу отправить)',
        checked: s.chat?.showQuickReplies !== false
      },
      {
        tab: 'chat',
        key: 'chat.enableDrafts',
        title: 'Черновики чатов',
        desc: 'Сохраняет недописанный текст отдельно для каждого диалога и показывает «Черновик:»',
        checked: s.chat?.enableDrafts !== false
      },
      {
        tab: 'chat',
        key: 'chat.enablePinsAndFilters',
        title: 'Закрепы и умные фильтры диалогов',
        desc: 'Безлимитные закрепы сверху списка + поиск и вкладки (Непроч., Закрепы, Заказ, CRM)',
        checked: s.chat?.enablePinsAndFilters !== false
      },
      {
        tab: 'chat',
        key: 'chat.enableSlashCommands',
        title: 'Слэш-команды «/» в поле ввода',
        desc: 'Введите «/» в чате для быстрого выбора шаблона стрелками и Enter',
        checked: s.chat?.enableSlashCommands !== false
      },
      {
        tab: 'chat',
        key: 'chat.enableQuotes',
        title: 'Цитирование и быстрые ответы на отзывы',
        desc: 'Кнопка цитаты «↩» при наведении на сообщение + чипсы благодарности над формой отзыва',
        checked: s.chat?.enableQuotes !== false
      },
      {
        tab: 'chat',
        key: 'chat.autoReplyEnabled',
        title: 'Автоответчик по ключевым словам',
        desc: 'Отвечает автоматически в открытом чате, если сообщение содержит заданное ключевое слово',
        checked: Boolean(s.chat?.autoReplyEnabled)
      },
      {
        tab: 'finance',
        key: 'stats.showWidgetOnOrders',
        title: 'Аналитика продаж (/orders/trade)',
        desc: 'Автозагрузка всех страниц, карточки выручки, графики, ТОП покупателей и CSV-экспорт',
        checked: s.stats?.showWidgetOnOrders !== false
      },
      {
        tab: 'finance',
        key: 'stats.showWidgetOnPurchases',
        title: 'Аналитика покупок (/orders/)',
        desc: 'Подробная статистика ваших трат, продавцов и категорий на странице покупок',
        checked: s.stats?.showWidgetOnPurchases !== false
      },
      {
        tab: 'finance',
        key: 'stats.showFinanceWidget',
        title: 'Финансы и прогноз вывода (холд 48ч)',
        desc: 'Показывает сколько доступно сейчас для вывода и прогноз разблокировки на /account/balance',
        checked: s.stats?.showFinanceWidget !== false
      },
      {
        tab: 'sounds',
        key: 'notifications.enabled',
        title: 'Уведомления браузера',
        desc: 'Общий переключатель всплывающих уведомлений рабочего стола',
        checked: s.notifications?.enabled !== false
      },
      {
        tab: 'sounds',
        key: 'notifications.onNewMessage',
        title: 'Оповещения о новых сообщениях',
        desc: 'Уведомление при появлении новых непрочитанных сообщений в чате',
        checked: s.notifications?.onNewMessage !== false
      },
      {
        tab: 'sounds',
        key: 'notifications.onNewOrder',
        title: 'Оповещения о новых заказах',
        desc: 'Отдельное уведомление при поступлении новой продажи',
        checked: s.notifications?.onNewOrder !== false
      },
      {
        tab: 'sounds',
        key: 'notifications.onAutoRaise',
        title: 'Уведомления об автоподнятии',
        desc: 'Показывать системное уведомление после каждого успешного поднятия лотов',
        checked: Boolean(s.notifications?.onAutoRaise)
      },
      {
        tab: 'sounds',
        key: 'notifications.soundEnabled',
        title: 'Звуковые сигналы (WebAudio)',
        desc: 'Включает выбранные ниже звуки для сообщений и новых заказов',
        checked: s.notifications?.soundEnabled !== false
      },
      {
        tab: 'club',
        key: 'club.enabled',
        title: 'Включить Клуб FunPay Helper',
        desc: 'Доступ к закрытому чату, живому онлайну и синхронизации вашего статуса/ника',
        checked: s.club?.enabled !== false
      },
      {
        tab: 'club',
        key: 'club.showFloatingChat',
        title: 'Мини-кнопка чата Клуба в углу FunPay',
        desc: 'Показывает компактную таблетку «⚡ Клуб · 🟢 N» внизу справа на страницах FunPay',
        checked: s.club?.showFloatingChat !== false
      },
      {
        tab: 'club',
        key: 'club.showPublicStyles',
        title: 'Показывать стили ников и значки участников',
        desc: 'Отображает цветные/анимированные ники и бейджи ⚡ Helper на FunPay',
        checked: s.club?.showPublicStyles !== false
      },
      {
        tab: 'club',
        key: 'club.showPublicBanners',
        title: 'Показывать публичные баннеры профилей',
        desc: 'При заходе в профиль другого пользователя Helper показывает его кастомный баннер',
        checked: s.club?.showPublicBanners !== false
      }
    ];
  }

  function renderToggleCard(def) {
    return `
      <label class="fph-tcard ${def.checked ? 'is-on' : 'is-off'}">
        <div class="fph-tcard-info">
          <div class="fph-tcard-title">${esc(def.title)}</div>
          <div class="fph-tcard-desc">${esc(def.desc)}</div>
        </div>
        <div class="fph-tcard-ctrl">
          <span class="fph-state-pill ${def.checked ? 'is-on' : 'is-off'}">${def.checked ? 'ВКЛ' : 'ВЫКЛ'}</span>
          <span class="fph-pill-switch">
            <input type="checkbox" data-toggle-key="${esc(def.key)}" ${def.checked ? 'checked' : ''}>
            <span class="fph-pill-track"><span class="fph-pill-knob"></span></span>
          </span>
        </div>
      </label>
    `;
  }

  function renderOverviewTab(s, defs) {
    const cards = defs.filter((d) => d.tab === 'overview').map(renderToggleCard).join('');
    const ambModes = window.FPHPowerTools?.AMBIENT_MODES || [
      { id: 'none', label: 'Выключено' },
      { id: 'snow', label: '❄ Снег' },
      { id: 'sakura', label: '🌸 Лепестки сакуры' },
      { id: 'sparks', label: '✨ Искры' }
    ];
    const curAmb = s.theme?.ambientEffect || 'none';
    const nodes = s.autoRaise?.nodes || [];

    return `
      <div class="fph-bento-grid">${cards}</div>

      <div class="fph-page-two-col">
        <div class="fph-page-card">
          <div class="fph-page-card-head">
            <div>
              <div class="fph-page-card-title">✨ Живой эффект обоев (Canvas)</div>
              <div class="fph-page-card-sub">Лёгкая анимация поверх фона, ставится на паузу в неактивной вкладке</div>
            </div>
            <span class="fph-state-pill ${curAmb !== 'none' ? 'is-on' : 'is-off'}">${curAmb === 'none' ? 'ВЫКЛ' : 'АКТИВНО'}</span>
          </div>
          <div class="fph-choice-row">
            ${ambModes
              .map(
                (m) => `
              <button type="button" class="fph-choice-btn ${curAmb === m.id ? 'is-selected' : ''}" data-ambient="${m.id}">
                ${curAmb === m.id ? '<span class="fph-check-dot">✓</span>' : ''}${esc(m.label)}
              </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="fph-page-card">
          <div class="fph-page-card-head">
            <div>
              <div class="fph-page-card-title">🚀 Разделы автоподнятия (${nodes.length})</div>
              <div class="fph-page-card-sub">Разделы, отмеченные зелёной кнопкой «✓ В автоподнятии» на FunPay</div>
            </div>
          </div>
          ${
            nodes.length
              ? `<div class="fph-page-list">${nodes
                  .map(
                    (n, i) => `
                  <div class="fph-page-list-item">
                    <a href="${esc(n.url || `/lots/${n.nodeId}/trade`)}" class="fph-page-list-link">${esc(n.title)} <span>#${esc(n.nodeId)}</span></a>
                    <button type="button" class="fph-quick-btn" data-del-node="${i}" title="Удалить раздел">✕</button>
                  </div>`
                  )
                  .join('')}</div>`
              : `<div class="fph-barter-muted">Список разделов пуст. Откройте страницу своих предложений (<code>/lots/.../trade</code>) и нажмите зелёную кнопку <b>«+ В автоподнятие»</b> рядом с заголовком.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderThemesTab(s) {
    const t = s.theme || {};
    const darkOn = Boolean(t.darkEnabled);
    const glassOn = t.glassEnabled !== false;
    const currentPack = t.wallpaperPreset || 'aurora';
    const customUrl = t.wallpaperUrl || '';
    const dim = Number(t.bgDim ?? 0.34);
    const syncBanner = Boolean(s.profileBanner?.syncWithTheme);
    const pal = ensurePalette(clone(s));
    const palCustom = pal.mode === 'custom';

    const packs = window.FPHThemes?.THEME_PACKS || [];
    const pinPacks = packs.filter((p) => p.group === 'pinterest');
    const mainPacks = packs.filter((p) => p.group !== 'pinterest');

    const renderPackCard = (p) => {
      const isAct = darkOn && glassOn && !customUrl && currentPack === p.id;
      return `
        <div class="fph-theme-card fph-page-theme-card ${isAct ? 'is-active' : ''}" data-pack="${esc(p.id)}">
          <div class="fph-theme-thumb" style="background-image: url('${esc(p.image)}'), ${p.gradient};">
            <div class="fph-theme-mini-ui" style="border-color:${p.glassBorder || 'rgba(255,255,255,0.12)'}">
              <span class="fph-mini-line"></span>
              <span class="fph-mini-line short"></span>
              <span class="fph-mini-pill" style="background:${p.accent}"></span>
            </div>
            ${isAct ? '<span class="fph-active-ribbon">✓ Активна</span>' : ''}
          </div>
          <div class="fph-theme-name">${esc(p.name)}</div>
        </div>
      `;
    };

    const activeMode = !darkOn ? 'light' : !glassOn ? 'dark' : 'glass';

    return `
      <div class="fph-page-card">
        <div class="fph-page-card-head">
          <div>
            <div class="fph-page-card-title">Режим оформления FunPay</div>
            <div class="fph-page-card-sub">Активный режим подсвечен акцентом и галочкой</div>
          </div>
          <div class="fph-choice-row" style="margin:0;">
            <button type="button" class="fph-choice-btn ${activeMode === 'light' ? 'is-selected' : ''}" data-mode="light">${activeMode === 'light' ? '<span class="fph-check-dot">✓</span>' : ''}☀️ Светлая</button>
            <button type="button" class="fph-choice-btn ${activeMode === 'dark' ? 'is-selected' : ''}" data-mode="dark">${activeMode === 'dark' ? '<span class="fph-check-dot">✓</span>' : ''}🌙 Тёмная</button>
            <button type="button" class="fph-choice-btn ${activeMode === 'glass' ? 'is-selected' : ''}" data-mode="glass">${activeMode === 'glass' ? '<span class="fph-check-dot">✓</span>' : ''}✨ Стекло + обои</button>
            <button type="button" class="fph-choice-btn" data-act="random-theme">🎲 Случайная</button>
            <a href="https://www.pinterest.com/search/pins/?q=dark%20aesthetic%20desktop%20wallpaper%204k" target="_blank" rel="noopener" class="fph-choice-btn">📌 Pinterest ↗</a>
          </div>
        </div>

        <div class="fph-themes-group-label" style="margin-top:12px;">📌 Коллекция Pinterest (HD локально)</div>
        <div class="fph-page-themes-grid">${pinPacks.map(renderPackCard).join('')}</div>

        <div class="fph-themes-group-label" style="margin-top:16px;">🎨 Стандартная коллекция</div>
        <div class="fph-page-themes-grid">${mainPacks.map(renderPackCard).join('')}</div>
      </div>

      <div class="fph-page-two-col">
        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:10px;">🖼 Свои обои и затемнение</div>
          <div class="fph-slider-field">
            <span>Затемнение фона: <b>${Math.round(dim * 100)}%</b></span>
            <input type="range" min="0.1" max="0.85" step="0.02" value="${dim}" data-act="bg-dim">
          </div>
          <div class="fph-inline-form" style="margin-top:10px;">
            <input type="text" class="fph-page-input" data-role="customBgUrl" placeholder="Прямая ссылка на картинку (https://i.pinimg.com/...)" value="${esc(customUrl.startsWith('data:') ? '' : customUrl)}">
            <button type="button" class="fph-an-btn is-blue" data-act="apply-bg-url">Применить</button>
            <label class="fph-an-btn" style="margin:0;cursor:pointer;">
              📁 С ПК
              <input type="file" accept="image/*" style="display:none;" data-act="upload-bg-file">
            </label>
          </div>
          <div style="margin-top:12px;">
            ${renderToggleCard({
              key: 'profileBanner.syncWithTheme',
              title: 'Синхронизировать баннер профиля с темой',
              desc: 'Автоматически обновляет верхнюю арку профиля под выбранную тему',
              checked: syncBanner
            })}
          </div>
        </div>

        <div class="fph-page-card">
          <div class="fph-page-card-head" style="margin-bottom:10px;">
            <div class="fph-page-card-title">🎨 Отдельная палитра интерфейса</div>
            <button type="button" class="fph-quick-btn" data-act="pal-reset">Сбросить к теме</button>
          </div>
          ${renderToggleCard({
            key: 'theme.palette.custom',
            title: 'Своя палитра независимо от обоев',
            desc: 'Сохраняет ваши цвета интерфейса при переключении картинок тем',
            checked: palCustom
          })}
          <div class="fph-pal-swatches" style="margin-top:12px;">
            ${PAL_SWATCHES.map(
              (sw) =>
                `<button type="button" class="fph-pal-swatch ${palCustom && pal.accent?.toLowerCase() === sw.accent ? 'is-active' : ''}" data-sw-accent="${sw.accent}" data-sw-glass="${sw.glass}" style="--sw:${sw.accent}" title="${sw.name}"></button>`
            ).join('')}
          </div>
          <div class="fph-pal-pickers" style="margin-top:12px;">
            <label>Акцент <input type="color" data-pal="accent" value="${esc(pal.accent)}"></label>
            <label>Стекло <input type="color" data-pal="glassColor" value="${esc(pal.glassColor)}"></label>
            <label>Текст <input type="color" data-pal="textColor" value="${esc(pal.textColor)}"></label>
          </div>
          <div class="fph-slider-field" style="margin-top:10px;">
            <span>Плотность стекла: <b>${Math.round((pal.glassOpacity ?? 0.74) * 100)}%</b></span>
            <input type="range" min="0.35" max="0.94" step="0.02" value="${pal.glassOpacity ?? 0.74}" data-pal="glassOpacity">
          </div>
        </div>
      </div>
    `;
  }

  function renderChatTab(s, defs) {
    const cards = defs.filter((d) => d.tab === 'chat').map(renderToggleCard).join('');
    const templates = s.chat?.templates || [];
    const rules = s.chat?.autoReplyRules || [];

    return `
      <div class="fph-bento-grid">${cards}</div>

      <div class="fph-page-card">
        <div class="fph-page-card-head">
          <div>
            <div class="fph-page-card-title">💤 Настройка режима «Нет на месте (AFK)»</div>
            <div class="fph-page-card-sub">Статус: ${s.chat?.afkEnabled ? 'Включён — автоответ активен' : 'Выключен'}</div>
          </div>
          <label class="fph-inline-num">
            <span>Пауза на чат (сек):</span>
            <input type="number" min="5" max="3600" value="${s.chat?.autoReplyCooldownSec || 60}" class="fph-page-input is-sm" data-num="chat.autoReplyCooldownSec">
          </label>
        </div>
        ${renderToggleCard({
          key: 'chat.afkEnabled',
          title: 'Включить режим «Нет на месте (AFK)»',
          desc: 'Отвечает всем входящим в открытом чате текстом ниже (также переключается кнопкой 💤 AFK в чате)',
          checked: Boolean(s.chat?.afkEnabled)
        })}
        <textarea class="fph-hub-textarea" style="margin-top:10px;" rows="2" data-role="afkMsgInput" placeholder="Текст AFK-ответа...">${esc(s.chat?.afkMessage || '')}</textarea>
        <div style="margin-top:8px;">
          <button type="button" class="fph-an-btn is-blue" data-act="save-afk-msg">Сохранить текст AFK</button>
        </div>
      </div>

      <div class="fph-page-two-col">
        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:8px;">⚡ Шаблоны ответов и слэш-команд «/» (${templates.length})</div>
          <div class="fph-page-list">
            ${
              templates.length
                ? templates
                    .map(
                      (tpl, i) => `
                  <div class="fph-page-list-item">
                    <div class="fph-page-list-text"><b>/${esc(tpl.label)}</b><span>${esc(tpl.text)}</span></div>
                    <button type="button" class="fph-quick-btn" data-del-tpl="${i}" title="Удалить">✕</button>
                  </div>`
                    )
                    .join('')
                : '<div class="fph-barter-muted">Шаблонов пока нет.</div>'
            }
          </div>
          <div class="fph-stack-form" style="margin-top:10px;">
            <input type="text" class="fph-page-input" data-role="newTplLabel" placeholder="Название (напр. Готово)">
            <input type="text" class="fph-page-input" data-role="newTplText" placeholder="Текст ответа...">
            <button type="button" class="fph-an-btn is-blue" data-act="add-tpl">+ Добавить шаблон</button>
          </div>
        </div>

        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:8px;">🤖 Правила автоответчика (${rules.length})</div>
          <div class="fph-page-list">
            ${
              rules.length
                ? rules
                    .map(
                      (r, i) => `
                  <div class="fph-page-list-item">
                    <div class="fph-page-list-text"><b>Ключ: «${esc(r.keyword)}»</b><span>${esc(r.reply)}</span></div>
                    <button type="button" class="fph-quick-btn" data-del-rule="${i}" title="Удалить">✕</button>
                  </div>`
                    )
                    .join('')
                : '<div class="fph-barter-muted">Правил пока нет.</div>'
            }
          </div>
          <div class="fph-stack-form" style="margin-top:10px;">
            <input type="text" class="fph-page-input" data-role="newRuleKey" placeholder="Ключевое слово (напр. тут)">
            <input type="text" class="fph-page-input" data-role="newRuleReply" placeholder="Ответ покупателю...">
            <button type="button" class="fph-an-btn is-blue" data-act="add-rule">+ Добавить правило</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderFinanceTab(s, defs) {
    const cards = defs.filter((d) => d.tab === 'finance').map(renderToggleCard).join('');
    return `
      <div class="fph-bento-grid">${cards}</div>

      <div class="fph-page-two-col">
        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:10px;">🧮 Комиссии и коэффициенты расчёта</div>
          <div class="fph-num-grid">
            <label class="fph-num-box">
              <span>Учёт комиссии в статистике (%)</span>
              <input type="number" min="0" max="99" step="0.5" value="${s.stats?.commissionPercent ?? 0}" class="fph-page-input" data-num="stats.commissionPercent">
            </label>
            <label class="fph-num-box">
              <span>Наценка FunPay (СБП) для покупателя (%)</span>
              <input type="number" min="0" max="60" step="0.1" value="${s.stats?.funpayFeePercent ?? 17.1}" class="fph-page-input" data-num="stats.funpayFeePercent">
            </label>
          </div>
        </div>

        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:10px;">⚡ Быстрые разделы аналитики</div>
          <div class="fph-page-card-sub" style="margin-bottom:12px;">Откройте нужный раздел — виджет FunPay Helper встроится прямо над таблицей.</div>
          <div class="fph-choice-row">
            <a href="/orders/trade" class="fph-an-btn is-blue">📊 Мои продажи ↗</a>
            <a href="/orders/" class="fph-an-btn">🛒 Мои покупки ↗</a>
            <a href="/account/balance" class="fph-an-btn is-green">💳 Финансы и холд 48ч ↗</a>
          </div>
        </div>
      </div>
    `;
  }

  function renderSoundsTab(s, defs) {
    const cards = defs.filter((d) => d.tab === 'sounds').map(renderToggleCard).join('');
    const packs = window.FPHPowerTools?.SOUND_PACKS || [
      { id: 'chime', label: 'Колокольчик' },
      { id: 'crystal', label: 'Кристалл' },
      { id: 'drop', label: 'Капля' },
      { id: 'retro', label: 'Ретро 8-bit' },
      { id: 'cash', label: 'Касса / Монеты' },
      { id: 'none', label: 'Без звука' }
    ];
    const msgSnd = s.notifications?.messageSound || 'chime';
    const ordSnd = s.notifications?.orderSound || 'cash';
    const vol = Math.min(1, Math.max(0.05, Number(s.notifications?.soundVolume ?? 0.8)));
    const customMap = window.FPHPowerTools?.getCustomSounds?.() || { message: null, order: null };

    const renderSoundSection = (title, field, slot, current) => {
      const customEntry = customMap[slot];
      const hasCustom = Boolean(customEntry?.dataUrl);
      const isCustomSelected = current === 'custom';
      const customLabel = hasCustom ? customEntry.name : 'Свой звук (загрузите файл)';

      const padsHtml = packs
        .map(
          (p) => `
        <button type="button" class="fph-sound-pad ${current === p.id ? 'is-selected' : ''}" data-sound-field="${field}" data-sound-slot="${slot}" data-sound-id="${p.id}">
          <span class="fph-sound-pad-name">${p.id === 'none' ? '🔇' : '🔊'} ${esc(p.label)}</span>
          <span class="fph-state-pill ${current === p.id ? 'is-on' : 'is-off'}">${current === p.id ? '✓ ВЫБРАН' : 'Тест ▶'}</span>
        </button>`
        )
        .join('');

      return `
        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:8px;">${title}</div>
          <div class="fph-sound-grid">
            ${padsHtml}
            <button type="button" class="fph-sound-pad is-custom ${isCustomSelected ? 'is-selected' : ''}" data-sound-field="${field}" data-sound-slot="${slot}" data-sound-id="custom">
              <span class="fph-sound-pad-name" title="${esc(customLabel)}">🎵 ${esc(customLabel)}</span>
              <span class="fph-state-pill ${isCustomSelected ? 'is-on' : 'is-off'}">${isCustomSelected ? '✓ ВЫБРАН' : hasCustom ? 'Тест ▶' : 'Загрузить'}</span>
            </button>
          </div>
          <div class="fph-custom-sound-bar">
            <label class="fph-an-btn is-blue" style="margin:0;cursor:pointer;">
              📁 Загрузить свой звук (.mp3 / .wav / .ogg)
              <input type="file" accept="audio/*" style="display:none;" data-upload-sound-slot="${slot}" data-upload-sound-field="${field}">
            </label>
            ${
              hasCustom
                ? `<button type="button" class="fph-quick-btn" data-del-sound-slot="${slot}" data-del-sound-field="${field}" title="Удалить загруженный файл">🗑 Удалить файл</button>`
                : `<span class="fph-barter-muted">До 2 МБ · сохраняется локально</span>`
            }
          </div>
        </div>
      `;
    };

    return `
      <div class="fph-bento-grid">${cards}</div>

      <div class="fph-page-card">
        <div class="fph-slider-field">
          <span>🔉 Громкость звуков уведомлений: <b>${Math.round(vol * 100)}%</b></span>
          <input type="range" min="0.1" max="1" step="0.05" value="${vol}" data-act="sound-vol">
        </div>
      </div>

      <div class="fph-page-two-col">
        ${renderSoundSection('💬 Звук нового сообщения', 'messageSound', 'message', msgSnd)}
        ${renderSoundSection('💰 Звук нового заказа', 'orderSound', 'order', ordSnd)}
      </div>
    `;
  }

  function renderClubTab(s, defs) {
    const club = s.club || {};
    const Club = window.FPHClub;
    const st = Club?.getState?.() || {
      configured: false,
      connectionState: 'unconfigured',
      onlineCount: 0,
      myRole: 'member',
      me: { nickname: 'Продавец', avatarUrl: '/img/layout/avatar.png', userId: 0 }
    };

    const colors = Club?.NICK_COLORS || [];
    const fonts = Club?.NICK_FONTS || [];
    const effects = Club?.NICK_EFFECTS || [];
    const badges = Club?.NICK_BADGES || [];
    const statuses = Club?.STATUS_MODES || [];

    const hasTg = Boolean(st.myTgVerified || st.myRole === 'admin');
    const curBadge = hasTg ? (club.customBadge || 'bolt') : 'bolt';
    const curEffect = !hasTg && ['rainbow', 'fire', 'glitch'].includes(club.nickEffect) ? 'none' : (club.nickEffect || 'none');
    const previewProf = {
      nick_color: club.nickColor || 'default',
      nick_font: club.nickFont || 'default',
      nick_effect: curEffect
    };
    const previewCls = Club?.nickClasses?.(previewProf) || '';
    const cards = defs.filter((d) => d.tab === 'club').map(renderToggleCard).join('');
    const myNick = st.me?.nickname || 'Ваш ник';
    const myAv = st.me?.avatarUrl || '/img/layout/avatar.png';
    const myUid = Number(st.me?.userId) || 0;
    const isAdmin = st.myRole === 'admin';
    const badgeEmoji = Club?.getBadgeEmoji?.(curBadge) || '⚡';
    const previewIcon = isAdmin ? (badgeEmoji !== '⚡' ? `👑${badgeEmoji}` : '👑') : badgeEmoji;
    const curMode = club.statusMode || 'online';
    const curStatusLabel = statuses.find((x) => x.id === curMode)?.label || '🟢 В сети';
    const botLink = myUid
      ? `https://t.me/${st.botUsername || 'funpayhelper_ext_bot'}?start=fp_${myUid}`
      : `https://t.me/${st.botUsername || 'funpayhelper_ext_bot'}`;

    return `
      <div class="fph-page-card fph-tg-perk-card ${hasTg ? 'is-unlocked' : ''}">
        <div class="fph-page-card-head" style="margin-bottom:0;">
          <div>
            <div class="fph-page-card-title">🎁 Бонусы за подписку на Telegram-канал @funpayhelper_ext</div>
            <div class="fph-page-card-sub">
              ${
                hasTg
                  ? 'Все эксклюзивные эффекты ника (🌈 Радуга, 🔥 Пламя, ⚡ Кибер-глитч) и значки (🔥 💎 🚀 👾 ★) разблокированы для вашего профиля!'
                  : 'Подпишитесь на наш канал и подтвердите в боте — бесплатно откроются эффекты 🌈 Радуга, 🔥 Пламя, ⚡ Кибер-глитч и выбор значков (🔥 💎 🚀 👾 ★)!'
              }
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            ${
              hasTg
                ? `<span class="fph-live-chip is-on">✓ Бонусы активны</span>
                   <a href="${esc(st.channelUrl || 'https://t.me/funpayhelper_ext')}" target="_blank" rel="noopener" class="fph-quick-btn">✈ Открыть канал</a>`
                : `<a href="${esc(botLink)}" target="_blank" rel="noopener" class="fph-an-btn is-blue">✈ Открыть бонусы в боте</a>
                   <button type="button" class="fph-quick-btn" data-act="check-tg-perks">🔄 Проверить подписку</button>`
            }
          </div>
        </div>
      </div>

      <div class="fph-page-card">
        <div class="fph-page-card-head">
          <div>
            <div class="fph-page-card-title">🌐 Закрытый чат «Клуб FunPay Helper»</div>
            <div class="fph-page-card-sub">Видят только пользователи расширения · антиспам 4 сек · ответы и роли</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="fph-live-chip ${st.configured && st.connectionState === 'connected' ? 'is-on' : 'is-warn'}">
              ${st.configured && st.connectionState === 'connected' ? `🟢 Подключено (${st.onlineCount} онлайн)` : '⏳ Подключение...'}
            </span>
            ${st.configured ? `<button type="button" class="fph-quick-btn" data-act="club-refresh">🔄 Обновить</button>` : ''}
            <button type="button" class="fph-quick-btn" data-act="toggle-mod-panel" title="Панель модератора Клуба">🛡</button>
          </div>
        </div>
        <div data-club-full-chat></div>
      </div>

      <div class="fph-page-two-col">
        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:8px;">✨ Публичный стиль ника (100% бесплатно)</div>
          <div class="fph-club-preview-box">
            <div class="fph-club-preview-av" style="background-image:url('${esc(myAv)}')"></div>
            <div class="fph-club-preview-meta">
              <div class="fph-club-preview-row">
                <span class="fph-club-preview-nick ${previewCls}">${esc(myNick)}</span>
                <span class="fph-club-profile-pill ${isAdmin ? 'is-admin' : hasTg ? 'is-tg' : ''}">${previewIcon} ${isAdmin ? 'Создатель Helper' : hasTg ? 'FunPay Helper · TG' : 'FunPay Helper'} · ${esc(curStatusLabel)}</span>
              </div>
              ${club.statusText ? `<div class="fph-club-preview-status">«${esc(club.statusText)}»</div>` : '<div class="fph-barter-muted" style="font-size:11.5px;">Так ваш ник и статус видят все пользователи FunPay Helper</div>'}
            </div>
          </div>

          <div class="fph-club-sublabel">Цвет ника:</div>
          <div class="fph-choice-row">
            ${colors
              .map(
                (c) => `
              <button type="button" class="fph-choice-btn ${(club.nickColor || 'default') === c.id ? 'is-selected' : ''}" data-nick-color="${c.id}">
                <span class="fph-color-dot" style="background:${c.swatch}"></span>${esc(c.label)}
              </button>`
              )
              .join('')}
          </div>

          <div class="fph-club-sublabel">Шрифт:</div>
          <div class="fph-choice-row">
            ${fonts
              .map(
                (f) => `
              <button type="button" class="fph-choice-btn ${(club.nickFont || 'default') === f.id ? 'is-selected' : ''}" data-nick-font="${f.id}">
                ${(club.nickFont || 'default') === f.id ? '<span class="fph-check-dot">✓</span>' : ''}${esc(f.label)}
              </button>`
              )
              .join('')}
          </div>

          <div class="fph-club-sublabel">Эффект:</div>
          <div class="fph-choice-row">
            ${effects
              .map((e) => {
                const locked = Boolean(e.tgOnly && !hasTg);
                const selected = !locked && curEffect === e.id;
                return `
              <button type="button" class="fph-choice-btn ${selected ? 'is-selected' : ''} ${locked ? 'is-locked' : ''}" data-nick-effect="${e.id}" data-tg-locked="${locked ? '1' : '0'}">
                ${selected ? '<span class="fph-check-dot">✓</span>' : ''}${esc(e.label)}${locked ? '<span class="fph-tg-lock">🔒 TG</span>' : ''}
              </button>`;
              })
              .join('')}
          </div>

          <div class="fph-club-sublabel">Значок рядом с ником:</div>
          <div class="fph-choice-row">
            ${badges
              .map((b) => {
                const locked = Boolean(b.tgOnly && !hasTg);
                const selected = !locked && curBadge === b.id;
                return `
              <button type="button" class="fph-choice-btn ${selected ? 'is-selected' : ''} ${locked ? 'is-locked' : ''}" data-nick-badge="${b.id}" data-tg-locked="${locked ? '1' : '0'}">
                ${selected ? '<span class="fph-check-dot">✓</span>' : ''}${esc(b.label)}${locked ? '<span class="fph-tg-lock">🔒 TG</span>' : ''}
              </button>`;
              })
              .join('')}
          </div>
        </div>

        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:8px;">🟢 Статус и видимость</div>
          <div class="fph-club-sublabel" style="margin-top:0;">Ваш статус в Клубе и на FunPay:</div>
          <div class="fph-choice-row">
            ${statuses
              .map(
                (m) => `
              <button type="button" class="fph-choice-btn ${curMode === m.id ? 'is-selected' : ''}" data-club-status="${m.id}">
                ${curMode === m.id ? '<span class="fph-check-dot">✓</span>' : ''}${esc(m.label)}
              </button>`
              )
              .join('')}
          </div>

          <div class="fph-club-sublabel">Свой короткий статус в профиле (до 60 символов):</div>
          <div class="fph-inline-form">
            <input type="text" maxlength="60" class="fph-page-input" data-role="clubStatusText" placeholder="Напр. Быстрая выдача 24/7" value="${esc(club.statusText || '')}">
            <button type="button" class="fph-an-btn is-blue" data-act="save-club-status">Сохранить</button>
          </div>

          <div class="fph-club-sublabel" style="margin-top:14px;">Публичный баннер профиля:</div>
          <div class="fph-barter-muted" style="font-size:12px;">
            Автоматически синхронизируется с вашим баннером/темой (если выбрана тема из коллекции или https-ссылка). Локальные фото с ПК остаются приватными.
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
            ${cards}
          </div>
        </div>
      </div>

      ${
        showAdminPanel || st.lastConnectionError === 'admin_auth_required' || Boolean(club.adminSecret)
          ? `<div class="fph-page-card">
              <div class="fph-page-card-head">
                <div>
                  <div class="fph-page-card-title">🛡 Панель модератора Клуба</div>
                  <div class="fph-page-card-sub">${
                    st.lastConnectionError === 'admin_auth_required'
                      ? 'Этот аккаунт защищён как администратор Клуба — введите ваш секретный ключ, чтобы активировать права.'
                      : 'Ключ хранится только локально в вашем браузере и нужен для удаления сообщений и бана нарушителей.'
                  }</div>
                </div>
              </div>
              <div class="fph-inline-form">
                <input type="password" class="fph-page-input" data-role="sbAdminSecret" placeholder="Секретный ключ администратора..." value="${esc(club.adminSecret || '')}">
                <button type="button" class="fph-an-btn is-blue" data-act="save-admin-secret">🛡 Сохранить и активировать</button>
              </div>
            </div>`
          : ''
      }
    `;
  }

  function renderFavsTab(s) {
    const favs = Array.isArray(s.favorites) ? s.favorites : [];
    const nq = nickQuery.trim();
    const nql = nq.toLowerCase();

    const crmMatches = [];
    if (nql.length >= 1) {
      for (const [k, rec] of Object.entries(crmCache.history || {})) {
        if (k.includes(nql)) {
          const cli = crmCache.clients?.[k];
          crmMatches.push({
            name: rec.name,
            totalCount: rec.totalCount || 0,
            totalRub: Math.round(rec.totalRub || 0),
            note: cli?.note || '',
            tags: cli?.tags || []
          });
        }
        if (crmMatches.length >= 8) break;
      }
    }

    return `
      <div class="fph-page-two-col">
        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:6px;">🔍 Поиск игрока по нику и базе CRM</div>
          <div class="fph-page-card-sub" style="margin-bottom:10px;">Мгновенно ищет по истории ваших продаж + открывает поиск профиля на FunPay.</div>
          <div class="fph-inline-form">
            <input type="search" class="fph-page-input" data-role="nickSearch" placeholder="Введите ник игрока..." value="${esc(nickQuery)}">
            ${nq ? `<a href="/orders/trade?buyer=${encodeURIComponent(nq)}" class="fph-an-btn is-blue">В продажах</a>` : ''}
            ${nq ? `<a href="https://www.google.com/search?q=${encodeURIComponent(`site:funpay.com/users "${nq}"`)}" target="_blank" rel="noopener" class="fph-an-btn">Профиль ↗</a>` : ''}
          </div>
          ${
            crmMatches.length
              ? `<div class="fph-page-list" style="margin-top:10px;">${crmMatches
                  .map(
                    (m) => `
                <div class="fph-page-list-item">
                  <div class="fph-page-list-text">
                    <b>${esc(m.name)}</b>
                    <span>${m.totalCount} зак. · ~${m.totalRub.toLocaleString('ru-RU')} ₽${m.note ? ` · ${esc(m.note)}` : ''}</span>
                  </div>
                  <a href="/orders/trade?buyer=${encodeURIComponent(m.name)}" class="fph-quick-btn">Заказы ↗</a>
                </div>`
                  )
                  .join('')}</div>`
              : nq
                ? `<div class="fph-barter-muted" style="margin-top:10px;">В локальной истории продаж совпадений нет — нажмите «Профиль ↗» выше.</div>`
                : `<div class="fph-barter-muted" style="margin-top:10px;">В локальной базе клиентов: <b>${Object.keys(crmCache.history || {}).length}</b> записей.</div>`
          }
        </div>

        <div class="fph-page-card">
          <div class="fph-page-card-title" style="margin-bottom:6px;">★ Избранные разделы (${favs.length})</div>
          <div class="fph-page-card-sub" style="margin-bottom:10px;">Добавляйте любимые категории игр кнопкой «☆ В избранное» рядом с заголовком раздела.</div>
          ${
            favs.length
              ? `<div class="fph-page-list">${favs
                  .map(
                    (f, idx) => `
                  <div class="fph-page-list-item">
                    <a href="${esc(f.url)}" class="fph-page-list-link">★ ${esc(f.title)}</a>
                    <button type="button" class="fph-quick-btn" data-del-fav="${idx}" title="Удалить">✕</button>
                  </div>`
                  )
                  .join('')}</div>`
              : `<div class="fph-barter-muted">Пока нет сохранённых разделов.</div>`
          }
        </div>
      </div>

      <div class="fph-page-card">
        <div class="fph-page-card-head">
          <div>
            <div class="fph-page-card-title">💾 Резервная копия настроек (JSON)</div>
            <div class="fph-page-card-sub">Сохраняет все темы, палитру, шаблоны, правила автоответа, CRM-клиентов, избранное и закрепы чатов.</div>
          </div>
          <div class="fph-choice-row" style="margin:0;">
            <button type="button" class="fph-an-btn is-blue" data-act="export-json">⬇ Экспорт JSON</button>
            <label class="fph-an-btn" style="margin:0;cursor:pointer;">
              ⬆ Импорт JSON
              <input type="file" accept=".json,application/json" style="display:none;" data-act="import-json">
            </label>
          </div>
        </div>
      </div>
    `;
  }

  function renderHelperPage() {
    if (!isHelperPage() || !latestSettings) return;
    const contentEl = document.querySelector('#content');
    if (!contentEl) return;

    document.title = 'FunPay Helper — Центр управления';
    let root = contentEl.querySelector('.fph-page-root');
    if (!root) {
      root = document.createElement('div');
      root.className = 'fph-page-root container';
      contentEl.prepend(root);
    }

    const s = latestSettings;
    const defs = getAllToggleDefs(s);
    const q = searchQuery.trim().toLowerCase();

    const activePackName = s.theme?.wallpaperUrl
      ? 'Свои обои'
      : window.FPHThemes?.getThemePack?.(s.theme?.wallpaperPreset)?.name || 'Стандартная';
    const ambMap = { none: 'Выкл', snow: '❄ Снег', sakura: '🌸 Сакура', sparks: '✨ Искры' };

    let bodyHtml = '';
    if (q) {
      const matched = defs.filter((d) => `${d.title} ${d.desc}`.toLowerCase().includes(q));
      bodyHtml = `
        <div class="fph-page-search-banner">Результаты поиска по «<b>${esc(searchQuery)}</b>»: найдено ${matched.length}</div>
        ${
          matched.length
            ? `<div class="fph-bento-grid">${matched.map(renderToggleCard).join('')}</div>`
            : `<div class="fph-page-card"><div class="fph-barter-muted">Ничего не найдено. Попробуйте другое слово.</div></div>`
        }
      `;
    } else if (activeTab === 'overview') bodyHtml = renderOverviewTab(s, defs);
    else if (activeTab === 'club') bodyHtml = renderClubTab(s, defs);
    else if (activeTab === 'themes') bodyHtml = renderThemesTab(s);
    else if (activeTab === 'chat') bodyHtml = renderChatTab(s, defs);
    else if (activeTab === 'finance') bodyHtml = renderFinanceTab(s, defs);
    else if (activeTab === 'sounds') bodyHtml = renderSoundsTab(s, defs);
    else if (activeTab === 'favs') bodyHtml = renderFavsTab(s);

    root.innerHTML = `
      <div class="fph-page-hero">
        <div class="fph-page-hero-top">
          <div>
            <div class="fph-page-brand">⚡ FunPay Helper <span class="fph-badge">v${esc(EXT_VER)}</span></div>
            <div class="fph-page-status-strip">
              <span class="fph-live-chip ${s.autoRaise?.enabled ? 'is-on' : ''}">Автоподнятие: ${s.autoRaise?.enabled ? 'ВКЛ' : 'ВЫКЛ'}</span>
              <span class="fph-live-chip ${s.chat?.afkEnabled ? 'is-warn' : ''}">AFK: ${s.chat?.afkEnabled ? 'ВКЛ' : 'ВЫКЛ'}</span>
              <span class="fph-live-chip ${s.theme?.privacyMode ? 'is-on' : ''}">Приватность: ${s.theme?.privacyMode ? 'ВКЛ' : 'ВЫКЛ'}</span>
              <span class="fph-live-chip is-info">Тема: ${esc(activePackName)}</span>
              <span class="fph-live-chip ${s.theme?.ambientEffect && s.theme.ambientEffect !== 'none' ? 'is-on' : ''}">Эффект: ${esc(ambMap[s.theme?.ambientEffect || 'none'] || 'Выкл')}</span>
            </div>
          </div>
          <div class="fph-page-hero-actions">
            <input type="search" class="fph-page-search" data-role="globalSearch" placeholder="🔍 Поиск по всем настройкам..." value="${esc(searchQuery)}">
            <a href="https://t.me/funpayhelper_ext" target="_blank" rel="noopener" class="fph-an-btn is-blue" title="Официальный Telegram-канал: обновления, идеи и поддержка">✈ Telegram</a>
            <button type="button" class="fph-an-btn" data-act="open-cmdk" title="Командная палитра Ctrl+K">⌘ Ctrl+K</button>
          </div>
        </div>

        <div class="fph-page-tabs">
          ${TABS.map(
            (t) =>
              `<button type="button" class="fph-page-tab ${!q && activeTab === t.id ? 'is-active' : ''}" data-page-tab="${t.id}">${t.label}</button>`
          ).join('')}
        </div>
      </div>

      <div class="fph-page-body">${bodyHtml}</div>
    `;

    bindPageEvents(root);

    // Mount live Club Chat feed when on #club tab
    const clubSlot = root.querySelector('[data-club-full-chat]');
    if (clubSlot && window.FPHClub?.renderClubChatInto) {
      window.FPHClub.renderClubChatInto(clubSlot, { compact: false });
      window.FPHClub.activateChat?.();
    }
  }

  function bindPageEvents(root) {
    // Tabs
    root.querySelectorAll('[data-page-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.pageTab;
        searchQuery = '';
        try {
          history.replaceState(null, '', `#${activeTab}`);
        } catch (_) {}
        renderHelperPage();
      });
    });

    // Global search
    const gSearch = root.querySelector('[data-role="globalSearch"]');
    if (gSearch) {
      gSearch.addEventListener('input', () => {
        const pos = gSearch.selectionStart;
        searchQuery = gSearch.value;
        renderHelperPage();
        const next = document.querySelector('.fph-page-root [data-role="globalSearch"]');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    // Hero buttons
    root.querySelector('[data-act="open-cmdk"]')?.addEventListener('click', () => {
      window.FPHPowerTools?.openCommandPalette?.();
    });

    // All toggle switches
    root.querySelectorAll('[data-toggle-key]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const key = chk.dataset.toggleKey;
        const val = chk.checked;
        if (key === 'theme.palette.custom') {
          patchSettings((st) => {
            ensurePalette(st).mode = val ? 'custom' : 'theme';
          });
          return;
        }
        const [sec, prop] = key.split('.');
        if (sec === 'theme' && prop === 'privacyMode') {
          window.FPHPowerTools?.applyPrivacyMode?.(val);
        }
        patchSettings((st) => {
          if (!st[sec]) st[sec] = {};
          st[sec][prop] = val;
        });
      });
    });

    // Ambient effect choices
    root.querySelectorAll('[data-ambient]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.ambient;
        window.FPHPowerTools?.applyAmbientEffect?.(mode);
        patchSettings((st) => {
          if (!st.theme) st.theme = {};
          st.theme.ambientEffect = mode;
        });
      });
    });

    // Numeric inputs
    root.querySelectorAll('[data-num]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const [sec, prop] = inp.dataset.num.split('.');
        const val = Number(inp.value);
        if (Number.isNaN(val)) return;
        patchSettings(
          (st) => {
            if (!st[sec]) st[sec] = {};
            st[sec][prop] = Math.max(0, val);
          },
          'Значение сохранено'
        );
      });
    });

    // Auto-raise node delete
    root.querySelectorAll('[data-del-node]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delNode);
        patchSettings((st) => {
          st.autoRaise.nodes = (st.autoRaise.nodes || []).filter((_, i) => i !== idx);
        }, 'Раздел убран из автоподнятия');
      });
    });

    // Themes mode buttons
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        patchSettings((st) => {
          if (!st.theme) st.theme = {};
          if (m === 'light') {
            st.theme.darkEnabled = false;
            st.theme.glassEnabled = false;
          } else if (m === 'dark') {
            st.theme.darkEnabled = true;
            st.theme.glassEnabled = false;
          } else {
            st.theme.darkEnabled = true;
            st.theme.glassEnabled = true;
          }
        });
      });
    });

    // Random theme
    root.querySelector('[data-act="random-theme"]')?.addEventListener('click', () => {
      const packs = window.FPHThemes?.THEME_PACKS || [];
      if (!packs.length) return;
      const pick = packs[Math.floor(Math.random() * packs.length)];
      patchSettings((st) => {
        st.theme.darkEnabled = true;
        st.theme.glassEnabled = true;
        st.theme.wallpaperPreset = pick.id;
        st.theme.wallpaperUrl = '';
        if (pick.defaultDim !== undefined) st.theme.bgDim = pick.defaultDim;
      }, `Применена тема «${pick.name}»`);
    });

    // Theme pack cards
    root.querySelectorAll('[data-pack]').forEach((card) => {
      card.addEventListener('click', () => {
        const pack = window.FPHThemes?.getThemePack?.(card.dataset.pack);
        if (!pack) return;
        patchSettings((st) => {
          st.theme.darkEnabled = true;
          st.theme.glassEnabled = true;
          st.theme.wallpaperPreset = pack.id;
          st.theme.wallpaperUrl = '';
          if (pack.defaultDim !== undefined) st.theme.bgDim = pack.defaultDim;
        }, `Тема «${pack.name}» применена`);
      });
    });

    // Background dim slider
    root.querySelector('[data-act="bg-dim"]')?.addEventListener('input', (e) => {
      const val = Number(e.target.value) || 0.34;
      const lbl = e.target.closest('.fph-slider-field')?.querySelector('b');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
      patchSettings((st) => {
        st.theme.bgDim = val;
      }, '', false);
    });

    // Custom BG URL
    root.querySelector('[data-act="apply-bg-url"]')?.addEventListener('click', async () => {
      const rawUrl = root.querySelector('[data-role="customBgUrl"]')?.value?.trim() || '';
      if (window.FPHThemes?.validateDirectImageUrl && !window.FPHThemes.validateDirectImageUrl(rawUrl, latestApi.showToast)) return;
      const url = rawUrl && window.FPHThemes?.upgradePinterestUrl ? await window.FPHThemes.upgradePinterestUrl(rawUrl) : rawUrl;
      patchSettings((st) => {
        st.theme.darkEnabled = true;
        st.theme.glassEnabled = true;
        st.theme.wallpaperUrl = url;
      }, url ? 'Свои обои применены!' : 'Свои обои очищены');
    });

    // Upload BG from PC
    root.querySelector('[data-act="upload-bg-file"]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !window.FPHThemes?.fileToCompressedDataUrl) return;
      try {
        const dataUrl = await window.FPHThemes.fileToCompressedDataUrl(file, 1920);
        patchSettings((st) => {
          st.theme.darkEnabled = true;
          st.theme.glassEnabled = true;
          st.theme.wallpaperUrl = dataUrl;
        }, 'Обои с ПК применены!');
      } catch (_) {
        latestApi.showToast?.('Не удалось загрузить картинку.', 'warn');
      }
    });

    // Custom Palette controls
    root.querySelector('[data-act="pal-reset"]')?.addEventListener('click', () => {
      patchSettings((st) => {
        ensurePalette(st).mode = 'theme';
      }, 'Палитра сброшена к цветам темы');
    });

    root.querySelectorAll('[data-sw-accent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        patchSettings((st) => {
          const p = ensurePalette(st);
          p.mode = 'custom';
          p.accent = btn.dataset.swAccent;
          p.glassColor = btn.dataset.swGlass;
        });
      });
    });

    root.querySelectorAll('[data-pal]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const field = inp.dataset.pal;
        const val = field === 'glassOpacity' ? Number(e.target.value) : e.target.value;
        if (field === 'glassOpacity') {
          const lbl = inp.closest('.fph-slider-field')?.querySelector('b');
          if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
        }
        patchSettings((st) => {
          const p = ensurePalette(st);
          p.mode = 'custom';
          p[field] = val;
        }, '', false);
      });
    });

    // AFK text save
    root.querySelector('[data-act="save-afk-msg"]')?.addEventListener('click', () => {
      const val = root.querySelector('[data-role="afkMsgInput"]')?.value?.trim() || '';
      patchSettings((st) => {
        st.chat.afkMessage = val;
      }, 'Текст AFK сохранён');
    });

    // Templates add / del
    root.querySelector('[data-act="add-tpl"]')?.addEventListener('click', () => {
      const label = root.querySelector('[data-role="newTplLabel"]')?.value?.trim() || '';
      const text = root.querySelector('[data-role="newTplText"]')?.value?.trim() || '';
      if (!label || !text) {
        latestApi.showToast?.('Заполните название и текст шаблона.', 'warn');
        return;
      }
      patchSettings((st) => {
        st.chat.templates = [...(st.chat.templates || []), { id: `tpl_${Date.now()}`, label, text }];
      }, `Шаблон «${label}» добавлен`);
    });

    root.querySelectorAll('[data-del-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delTpl);
        patchSettings((st) => {
          st.chat.templates = (st.chat.templates || []).filter((_, i) => i !== idx);
        });
      });
    });

    // Auto-reply rules add / del
    root.querySelector('[data-act="add-rule"]')?.addEventListener('click', () => {
      const keyword = root.querySelector('[data-role="newRuleKey"]')?.value?.trim() || '';
      const reply = root.querySelector('[data-role="newRuleReply"]')?.value?.trim() || '';
      if (!keyword || !reply) {
        latestApi.showToast?.('Заполните ключевое слово и ответ.', 'warn');
        return;
      }
      patchSettings((st) => {
        st.chat.autoReplyRules = [...(st.chat.autoReplyRules || []), { id: `rule_${Date.now()}`, keyword, reply, enabled: true }];
      }, `Правило «${keyword}» добавлено`);
    });

    root.querySelectorAll('[data-del-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delRule);
        patchSettings((st) => {
          st.chat.autoReplyRules = (st.chat.autoReplyRules || []).filter((_, i) => i !== idx);
        });
      });
    });

    // Sound volume slider
    root.querySelector('[data-act="sound-vol"]')?.addEventListener('input', (e) => {
      const val = Number(e.target.value) || 0.8;
      const lbl = e.target.closest('.fph-slider-field')?.querySelector('b');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
      patchSettings((st) => {
        if (!st.notifications) st.notifications = {};
        st.notifications.soundVolume = val;
      }, '', false);
    });

    // Sound pads
    root.querySelectorAll('[data-sound-field]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.soundField;
        const slot = btn.dataset.soundSlot || (field === 'orderSound' ? 'order' : 'message');
        const id = btn.dataset.soundId;
        if (id === 'custom') {
          const customMap = window.FPHPowerTools?.getCustomSounds?.() || {};
          if (!customMap[slot]?.dataUrl) {
            const fileInp = root.querySelector(`[data-upload-sound-slot="${slot}"]`);
            if (fileInp) fileInp.click();
            return;
          }
        }
        window.FPHPowerTools?.playCustomSound?.(id, slot);
        patchSettings((st) => {
          if (!st.notifications) st.notifications = {};
          st.notifications[field] = id;
        });
      });
    });

    // Upload custom audio file
    root.querySelectorAll('[data-upload-sound-slot]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const slot = inp.dataset.uploadSoundSlot;
        const field = inp.dataset.uploadSoundField;
        if (file.size > 2 * 1024 * 1024) {
          latestApi.showToast?.('Файл слишком большой (максимум 2 МБ). Выберите короткий звук.', 'warn');
          return;
        }
        try {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('read_failed'));
            reader.readAsDataURL(file);
          });
          if (!dataUrl.startsWith('data:audio/') && !dataUrl.startsWith('data:video/')) {
            latestApi.showToast?.('Выберите аудиофайл (.mp3, .wav, .ogg, .m4a).', 'warn');
            return;
          }
          await window.FPHPowerTools?.saveCustomSound?.(slot, file.name, dataUrl);
          await patchSettings(
            (st) => {
              if (!st.notifications) st.notifications = {};
              st.notifications[field] = 'custom';
              st.notifications.soundEnabled = true;
            },
            `Звук «${file.name}» загружен и выбран!`
          );
          window.FPHPowerTools?.playCustomSound?.('custom', slot);
        } catch (_) {
          latestApi.showToast?.('Не удалось загрузить аудиофайл.', 'warn');
        }
      });
    });

    // Delete custom audio file
    root.querySelectorAll('[data-del-sound-slot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slot = btn.dataset.delSoundSlot;
        const field = btn.dataset.delSoundField;
        await window.FPHPowerTools?.deleteCustomSound?.(slot);
        await patchSettings(
          (st) => {
            if (st.notifications?.[field] === 'custom') {
              st.notifications[field] = slot === 'order' ? 'cash' : 'chime';
            }
          },
          'Свой звук удалён'
        );
      });
    });

    // Nick search
    const nSearch = root.querySelector('[data-role="nickSearch"]');
    if (nSearch) {
      nSearch.addEventListener('input', () => {
        const pos = nSearch.selectionStart;
        nickQuery = nSearch.value;
        renderHelperPage();
        const next = document.querySelector('.fph-page-root [data-role="nickSearch"]');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    // Favorite delete
    root.querySelectorAll('[data-del-fav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delFav);
        patchSettings((st) => {
          st.favorites = (st.favorites || []).filter((_, i) => i !== idx);
        });
      });
    });

    // Club nickname style & status controls
    root.querySelectorAll('[data-nick-color]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await patchSettings((st) => {
          if (!st.club) st.club = {};
          st.club.nickColor = btn.dataset.nickColor;
        });
        window.FPHClub?.syncMyProfile?.(latestSettings, true);
      });
    });

    root.querySelectorAll('[data-nick-font]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await patchSettings((st) => {
          if (!st.club) st.club = {};
          st.club.nickFont = btn.dataset.nickFont;
        });
        window.FPHClub?.syncMyProfile?.(latestSettings, true);
      });
    });

    root.querySelectorAll('[data-nick-effect]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (btn.dataset.tgLocked === '1') {
          latestApi.showToast?.('Этот эффект открывается за подписку на @funpayhelper_ext — нажмите «✈ Открыть бонусы в боте» выше!', 'warn');
          root.querySelector('.fph-tg-perk-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        await patchSettings((st) => {
          if (!st.club) st.club = {};
          st.club.nickEffect = btn.dataset.nickEffect;
        });
        window.FPHClub?.syncMyProfile?.(latestSettings, true);
      });
    });

    root.querySelectorAll('[data-nick-badge]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (btn.dataset.tgLocked === '1') {
          latestApi.showToast?.('Этот значок открывается за подписку на @funpayhelper_ext — нажмите «✈ Открыть бонусы в боте» выше!', 'warn');
          root.querySelector('.fph-tg-perk-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        await patchSettings((st) => {
          if (!st.club) st.club = {};
          st.club.customBadge = btn.dataset.nickBadge;
        });
        window.FPHClub?.syncMyProfile?.(latestSettings, true);
      });
    });

    root.querySelector('[data-act="check-tg-perks"]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Проверяю...';
      const ok = await window.FPHClub?.checkTgVerification?.();
      btn.disabled = false;
      btn.textContent = '🔄 Проверить подписку';
      if (ok) {
        latestApi.showToast?.('🎉 Подписка на Telegram подтверждена! Все бонусные эффекты и значки открыты!', 'success');
      } else {
        latestApi.showToast?.('Подписка пока не подтверждена — откройте @funpayhelper_ext_bot и нажмите «Проверить».', 'warn');
      }
      renderHelperPage();
    });

    root.querySelectorAll('[data-club-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await patchSettings((st) => {
          if (!st.club) st.club = {};
          st.club.statusMode = btn.dataset.clubStatus;
        });
        window.FPHClub?.syncMyProfile?.(latestSettings, true);
      });
    });

    root.querySelector('[data-act="save-club-status"]')?.addEventListener('click', async () => {
      const val = root.querySelector('[data-role="clubStatusText"]')?.value?.trim()?.slice(0, 60) || '';
      await patchSettings(
        (st) => {
          if (!st.club) st.club = {};
          st.club.statusText = val;
        },
        'Статус обновлён!'
      );
      window.FPHClub?.syncMyProfile?.(latestSettings, true);
    });

    root.querySelector('[data-act="club-refresh"]')?.addEventListener('click', async () => {
      await Promise.all([window.FPHClub?.fetchProfiles?.(), window.FPHClub?.fetchMessages?.()]);
      latestApi.showToast?.('Клуб обновлён', 'info');
    });

    root.querySelector('[data-act="toggle-mod-panel"]')?.addEventListener('click', () => {
      showAdminPanel = !showAdminPanel;
      renderHelperPage();
    });

    root.querySelector('[data-act="save-admin-secret"]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const secret = root.querySelector('[data-role="sbAdminSecret"]')?.value?.trim() || '';
      if (!secret) {
        await patchSettings(
          (st) => {
            if (!st.club) st.club = {};
            st.club.adminSecret = '';
          },
          'Ключ администратора очищен'
        );
        renderHelperPage();
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Проверяю ключ...';
      const check = await window.FPHClub?.verifyAdminSecret?.(secret);
      btn.disabled = false;
      btn.textContent = '🛡 Сохранить и активировать';

      if (!check?.ok) {
        await patchSettings((st) => {
          if (!st.club) st.club = {};
          st.club.adminSecret = '';
        }, '', false);
        latestApi.showToast?.(
          check?.error === 'not_logged_in'
            ? 'Сначала войдите в аккаунт FunPay.'
            : 'Неверный ключ администратора — права не активированы.',
          'warn'
        );
        renderHelperPage();
        return;
      }

      await patchSettings(
        (st) => {
          if (!st.club) st.club = {};
          st.club.adminSecret = secret;
        },
        '',
        false
      );
      await window.FPHClub?.syncMyProfile?.(latestSettings, true);
      latestApi.showToast?.('Права администратора Клуба подтверждены 👑', 'success');
      renderHelperPage();
    });

    // Export / Import JSON
    root.querySelector('[data-act="export-json"]')?.addEventListener('click', async () => {
      const data = await chrome.storage.local.get(['fphSettings', 'fphClients', 'fphBuyerHistory', 'fphPinnedChats']);
      const safeSettings = clone(data.fphSettings || latestSettings);
      if (safeSettings?.club) safeSettings.club.adminSecret = '';
      const payload = {
        app: 'FunPay Helper',
        version: EXT_VER,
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
      latestApi.showToast?.('Резервная копия JSON сохранена!', 'success');
    });

    root.querySelector('[data-act="import-json"]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== 'object' || (!parsed.fphSettings && !parsed.fphClients)) {
          throw new Error('Неверный формат файла');
        }
        const toSave = {};
        if (parsed.fphSettings) toSave.fphSettings = parsed.fphSettings;
        if (parsed.fphClients) toSave.fphClients = parsed.fphClients;
        if (parsed.fphBuyerHistory) toSave.fphBuyerHistory = parsed.fphBuyerHistory;
        if (Array.isArray(parsed.fphPinnedChats)) toSave.fphPinnedChats = parsed.fphPinnedChats;
        await chrome.storage.local.set(toSave);
        if (toSave.fphSettings) {
          latestSettings = toSave.fphSettings;
          latestApi.applyTheme?.(latestSettings);
        }
        await loadCrmCache();
        renderHelperPage();
        latestApi.showToast?.('Настройки успешно восстановлены!', 'success');
      } catch (err) {
        latestApi.showToast?.(`Ошибка импорта: ${err?.message || 'файл повреждён'}`, 'warn');
      }
    });
  }

  async function mountHelperPage(settings, api = {}) {
    if (!isHelperPage()) return;
    latestSettings = settings;
    latestApi = api;
    readInitialTab();
    await Promise.all([loadCrmCache(), window.FPHPowerTools?.ensureCustomSounds?.()]);
    if (!clubSubscribed && window.FPHClub?.subscribe) {
      clubSubscribed = true;
      window.FPHClub.subscribe(() => {
        const slot = document.querySelector('.fph-page-root [data-club-full-chat]');
        if (slot) {
          window.FPHClub.renderClubChatInto(slot, { compact: false });
        }
      });
    }
    renderHelperPage();
  }

  window.FPHHelperPage = {
    isHelperPage,
    mountHelperPage
  };
})();
