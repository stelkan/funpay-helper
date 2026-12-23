(() => {
  'use strict';

  const RU_MONTHS = {
    'января': 0, 'февраля': 1, 'марта': 2, 'апреля': 3,
    'мая': 4, 'июня': 5, 'июля': 6, 'августа': 7,
    'сентября': 8, 'октября': 9, 'ноября': 10, 'декабря': 11,
    'january': 0, 'february': 1, 'march': 2, 'april': 3,
    'may': 4, 'june': 5, 'july': 6, 'august': 7,
    'september': 8, 'october': 9, 'november': 10, 'december': 11
  };

  let forecastHours = 0;

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtMoney(val, cur = '₽') {
    const n = Number(val) || 0;
    return `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${cur}`;
  }

  function parseSignedAmount(text) {
    if (!text) return null;
    const cleaned = text.replace(/\u00A0/g, ' ').replace(/\u2212/g, '-').trim();
    const isNeg = cleaned.includes('-');
    const isPos = cleaned.includes('+');
    const m = cleaned.match(/[\d\s]+[.,]?\d*/);
    if (!m) return null;
    const abs = parseFloat(m[0].replace(/\s+/g, '').replace(',', '.'));
    if (Number.isNaN(abs)) return null;
    let currency = '₽';
    if (cleaned.includes('$') || cleaned.includes('USD')) currency = '$';
    else if (cleaned.includes('€') || cleaned.includes('EUR')) currency = '€';
    return {
      amount: isNeg ? -abs : abs,
      abs,
      sign: isNeg ? -1 : isPos ? 1 : 0,
      currency
    };
  }

  function parseFunPayDateTime(text) {
    const raw = String(text || '').toLowerCase().replace(/\u00A0/g, ' ').trim();
    const now = new Date();
    let baseDate = null;

    if (raw.includes('сегодня') || raw.includes('today')) {
      baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (raw.includes('вчера') || raw.includes('yesterday')) {
      baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    } else {
      const m = raw.match(/(\d{1,2})\s+([а-яa-z]+)(?:\s+(\d{4}))?/i);
      if (m) {
        const day = parseInt(m[1], 10);
        const month = RU_MONTHS[m[2].toLowerCase()];
        if (month !== undefined) {
          const year = m[3] ? parseInt(m[3], 10) : now.getFullYear();
          baseDate = new Date(year, month, day);
          if (!m[3] && baseDate > now) {
            baseDate = new Date(year - 1, month, day);
          }
        }
      }
    }

    if (!baseDate) return null;

    const timeMatch = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (timeMatch) {
      baseDate.setHours(
        parseInt(timeMatch[1], 10),
        parseInt(timeMatch[2], 10),
        timeMatch[3] ? parseInt(timeMatch[3], 10) : 0,
        0
      );
    } else {
      baseDate.setHours(12, 0, 0, 0);
    }

    return baseDate;
  }

  function formatCountdown(ms) {
    if (ms <= 0) return 'уже доступно';
    const totalMin = Math.ceil(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h <= 0) return `через ${m} мин`;
    return `через ${h} ч ${m} мин`;
  }

  function formatShortDateTime(date) {
    const d = String(date.getDate()).padStart(2, '0');
    const mo = String(date.getMonth() + 1).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const mi = String(date.getMinutes()).padStart(2, '0');
    return `${d}.${mo} ${h}:${mi}`;
  }

  /* ------------------ 1. One-click Order ID copy buttons ------------------ */

  function attachOrderCopyButtons(showToast) {
    const path = location.pathname;

    // A) Orders list tables (/orders/trade, /orders/)
    if (/^\/(?:en\/)?orders\/(?:trade\/?)?$/i.test(path)) {
      const cells = document.querySelectorAll('.tc-item .tc-order');
      for (const cell of cells) {
        if (cell.querySelector('.fph-order-copy-btn')) continue;
        const orderId = (cell.textContent || '').trim();
        if (!orderId) continue;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fph-order-copy-btn';
        btn.title = `Скопировать ${orderId}`;
        btn.textContent = '📋';
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            await navigator.clipboard.writeText(orderId);
            btn.textContent = '✓';
            setTimeout(() => { btn.textContent = '📋'; }, 1100);
            showToast?.(`Скопировано: ${orderId}`, 'success');
          } catch (_) {}
        });
        cell.appendChild(btn);
      }
    }

    // B) Single order detail page (/orders/<ID>/)
    if (/^\/(?:en\/)?orders\/[A-Z0-9]+\/?$/i.test(path)) {
      const heading = document.querySelector('h1.page-header, .order-header h1, h1');
      if (heading && !heading.querySelector('.fph-order-copy-btn')) {
        const m = (heading.textContent || '').match(/#[A-Z0-9]{5,}/i);
        if (m) {
          const orderId = m[0].toUpperCase();
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'fph-order-copy-btn is-lg';
          btn.title = `Скопировать номер заказа ${orderId}`;
          btn.textContent = `📋 ${orderId}`;
          btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
              await navigator.clipboard.writeText(orderId);
              btn.textContent = `✓ Скопировано`;
              setTimeout(() => { btn.textContent = `📋 ${orderId}`; }, 1200);
              showToast?.(`Номер заказа ${orderId} скопирован`, 'success');
            } catch (_) {}
          });
          heading.appendChild(btn);
        }
      }
    }
  }

  /* ------------------ 2. Finance Dashboard (/account/balance) -------------- */

  function isBalancePage() {
    return /^\/(?:en\/)?account\/balance\/?$/i.test(location.pathname);
  }

  function scrapeCurrentBalances() {
    const out = {};
    const valueEls = document.querySelectorAll('.balances-value, .balance-value');
    for (const el of valueEls) {
      const parsed = parseSignedAmount(el.textContent || '');
      if (parsed) {
        out[parsed.currency] = parsed.abs;
      }
    }
    if (!Object.keys(out).length) {
      const navBadge = document.querySelector('.badge-balance');
      const parsed = parseSignedAmount(navBadge?.textContent || '');
      if (parsed) out[parsed.currency] = parsed.abs;
    }
    if (!Object.keys(out).length) out['₽'] = 0;
    return out;
  }

  function scrapeFinanceOperations() {
    const rows = Array.from(document.querySelectorAll('.tc .tc-item, .tc-finance .tc-item, .table .tc-item'));
    const ops = [];

    for (const row of rows) {
      const dateRaw = (
        row.querySelector('.tc-date-time')?.textContent ||
        row.querySelector('.tc-date')?.textContent ||
        ''
      ).replace(/\s+/g, ' ').trim();
      const dateObj = parseFunPayDateTime(dateRaw);
      const descRaw = (
        row.querySelector('.tc-title')?.textContent ||
        row.querySelector('.tc-desc')?.textContent ||
        row.querySelector('.tc-operation')?.textContent ||
        ''
      ).replace(/\s+/g, ' ').trim();
      const statusEl = row.querySelector('.tc-status');
      const statusRaw = (statusEl?.textContent || '').replace(/\s+/g, ' ').trim();
      const statusLow = statusRaw.toLowerCase();
      const rowClasses = `${row.className} ${statusEl?.className || ''}`.toLowerCase();

      const priceText = (
        row.querySelector('.tc-price')?.textContent ||
        row.querySelector('.tc-amount')?.textContent ||
        ''
      ).trim();
      const parsed = parseSignedAmount(priceText);
      if (!parsed) continue;

      const isCancelled =
        rowClasses.includes('cancel') ||
        statusLow.includes('отмен') ||
        statusLow.includes('cancel') ||
        statusLow.includes('ошибк') ||
        statusLow.includes('fail');

      const isWaiting =
        rowClasses.includes('waiting') ||
        statusLow.includes('ожидан') ||
        statusLow.includes('обработк') ||
        statusLow.includes('wait') ||
        statusLow.includes('process');

      const descLow = descRaw.toLowerCase();
      const isWithdraw =
        descLow.includes('вывод') ||
        descLow.includes('выплат') ||
        descLow.includes('withdraw') ||
        descLow.includes('payout');
      const isOrderIncome =
        !isWithdraw &&
        (parsed.sign > 0 ||
          (!isWithdraw &&
            parsed.sign >= 0 &&
            (descLow.includes('заказ') || descLow.includes('order') || descLow.includes('продаж')) &&
            !descLow.includes('оплата')));

      let kind = 'other';
      if (isWithdraw) kind = 'withdraw';
      else if (parsed.amount < 0 || descLow.includes('оплата') || descLow.includes('покупк')) kind = 'expense';
      else if (isOrderIncome || parsed.amount > 0) kind = 'income';

      const orderMatch = descRaw.match(/#[A-Z0-9]{5,}/i);
      const unlockTs = dateObj ? dateObj.getTime() + 48 * 3600 * 1000 : null;

      ops.push({
        dateRaw,
        dateObj,
        desc: descRaw || 'Операция',
        orderId: orderMatch ? orderMatch[0].toUpperCase() : '',
        status: statusRaw || (isCancelled ? 'Отменено' : isWaiting ? 'В обработке' : 'Завершено'),
        isCancelled,
        isWaiting,
        kind,
        amount: kind === 'withdraw' || kind === 'expense' ? -parsed.abs : parsed.abs,
        abs: parsed.abs,
        currency: parsed.currency,
        unlockTs
      });
    }

    return ops;
  }

  function exportFinanceCsv(ops) {
    const header = ['Дата', 'Тип', 'Описание', 'Заказ', 'Статус', 'Сумма', 'Валюта', 'Разблокировка 48ч'];
    const lines = [header.join(';')];
    for (const op of ops) {
      const unlockStr = op.kind === 'income' && op.unlockTs ? formatShortDateTime(new Date(op.unlockTs)) : '';
      const row = [
        op.dateRaw,
        op.kind,
        op.desc,
        op.orderId,
        op.status,
        op.amount,
        op.currency,
        unlockStr
      ].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`);
      lines.push(row.join(';'));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    a.download = `funpay-finance-${iso}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderFinanceDashboard(settings, showToast) {
    if (!isBalancePage()) return;

    const existing = document.querySelector('.fph-fin-wrap');
    if (settings?.stats?.showFinanceWidget === false) {
      existing?.remove();
      return;
    }

    const anchor =
      document.querySelector('.balances-list') ||
      document.querySelector('.tc') ||
      document.querySelector('.page-content-full .page-header') ||
      document.querySelector('#content .container');
    if (!anchor) return;

    const balances = scrapeCurrentBalances();
    const ops = scrapeFinanceOperations();
    const mainCur = balances['₽'] !== undefined ? '₽' : Object.keys(balances)[0] || '₽';
    const currentBal = Number(balances[mainCur]) || 0;

    const nowMs = Date.now();
    const targetMs = nowMs + forecastHours * 3600 * 1000;

    let totalIn = 0;
    let totalWithdraw = 0;
    let totalSpent = 0;
    let heldNow = 0;
    let heldAtTarget = 0;
    const activeHolds = [];

    for (const op of ops) {
      if (op.isCancelled) continue;
      if (op.currency !== mainCur) continue;

      if (op.kind === 'income') {
        totalIn += op.abs;
        if (op.unlockTs && op.unlockTs > nowMs) {
          heldNow += op.abs;
          activeHolds.push(op);
        }
        if (op.unlockTs && op.unlockTs > targetMs) {
          heldAtTarget += op.abs;
        }
      } else if (op.kind === 'withdraw') {
        totalWithdraw += op.abs;
      } else if (op.kind === 'expense') {
        totalSpent += op.abs;
      }
    }

    activeHolds.sort((a, b) => (a.unlockTs || 0) - (b.unlockTs || 0));

    const clampedHeldNow = Math.min(currentBal, heldNow);
    const availableNow = Math.max(0, currentBal - clampedHeldNow);
    const clampedHeldTarget = Math.min(currentBal, heldAtTarget);
    const availableAtTarget = Math.max(0, currentBal - clampedHeldTarget);
    const availablePct = currentBal > 0 ? Math.min(100, Math.round((availableAtTarget / currentBal) * 100)) : 100;

    const wrap = existing || document.createElement('div');
    wrap.className = 'fph-fin-wrap';

    const targetDate = new Date(targetMs);
    const forecastLabel =
      forecastHours === 0
        ? 'Доступно прямо сейчас'
        : `Через ${forecastHours} ч (${formatShortDateTime(targetDate)})`;

    const holdsListHtml = activeHolds.length
      ? `<div class="fph-fin-holds-list">
          <div class="fph-fin-holds-title">⏳ Ближайшие разблокировки холда (${activeHolds.length}):</div>
          ${activeHolds
            .slice(0, 5)
            .map((h) => {
              const unlockedAtTarget = (h.unlockTs || 0) <= targetMs;
              return `
                <div class="fph-fin-hold-row ${unlockedAtTarget ? 'is-ready' : ''}">
                  <span class="fph-fin-hold-desc">${esc(h.orderId || h.desc)}</span>
                  <span class="fph-fin-hold-amt">+${fmtMoney(h.abs, h.currency)}</span>
                  <span class="fph-fin-hold-time">${unlockedAtTarget && forecastHours > 0 ? '✓ разблок.' : formatCountdown((h.unlockTs || 0) - nowMs)} (${formatShortDateTime(new Date(h.unlockTs))})</span>
                </div>
              `;
            })
            .join('')}
        </div>`
      : `<div class="fph-barter-muted" style="margin-top:6px;">За последние 48 часов новых поступлений в холде не найдено — весь баланс свободен к выводу.</div>`;

    const multiCurNote =
      Object.keys(balances).length > 1
        ? Object.entries(balances)
            .map(([c, v]) => fmtMoney(v, c))
            .join(' · ')
        : `Операций на странице: ${ops.length}`;

    wrap.innerHTML = `
      <div class="fph-an-header">
        <div class="fph-an-title">
          💳 Финансы и холд 48ч <span class="fph-badge">FunPay Helper</span>
        </div>
        <div class="fph-an-actions">
          <button type="button" class="fph-an-btn" data-act="privacy">${document.documentElement.classList.contains('fph-privacy') ? '👁 Показать суммы' : '🙈 Скрыть баланс'}</button>
          <button type="button" class="fph-an-btn is-green" data-act="export-csv">Экспорт CSV</button>
        </div>
      </div>

      <div class="fph-fin-kpis">
        <div class="fph-an-tile is-accent">
          <div class="fph-an-label">Текущий баланс</div>
          <div class="fph-an-val">${fmtMoney(currentBal, mainCur)}</div>
          <div class="fph-an-sub">${esc(multiCurNote)}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">Доступно сейчас для вывода</div>
          <div class="fph-an-val is-green">${fmtMoney(availableNow, mainCur)}</div>
          <div class="fph-an-sub">В холде 48ч: ~${fmtMoney(clampedHeldNow, mainCur)}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">Поступления / Выводы</div>
          <div class="fph-an-val">+${fmtMoney(totalIn, mainCur)}</div>
          <div class="fph-an-sub">Выведено: ${fmtMoney(totalWithdraw, mainCur)}${totalSpent > 0 ? ` · Покупки: ${fmtMoney(totalSpent, mainCur)}` : ''}</div>
        </div>
      </div>

      <div class="fph-fin-grid-bottom">
        <div class="fph-fin-box">
          <div class="fph-fin-box-head">
            <span>⏱ Прогноз вывода по времени: <b>${esc(forecastLabel)}</b></span>
            <strong class="fph-fin-ready-val">${fmtMoney(availableAtTarget, mainCur)} (${availablePct}%)</strong>
          </div>
          <div class="fph-fin-progress">
            <div class="fph-fin-progress-fill" style="width:${availablePct}%"></div>
          </div>
          <div class="fph-fin-slider-row">
            <input type="range" min="0" max="48" step="1" value="${forecastHours}" class="fph-fin-slider" data-role="hours">
            <div class="fph-fin-presets">
              <button type="button" class="fph-quick-btn ${forecastHours === 0 ? 'fph-barter-primary' : ''}" data-h="0">Сейчас</button>
              <button type="button" class="fph-quick-btn ${forecastHours === 12 ? 'fph-barter-primary' : ''}" data-h="12">+12ч</button>
              <button type="button" class="fph-quick-btn ${forecastHours === 24 ? 'fph-barter-primary' : ''}" data-h="24">+24ч</button>
              <button type="button" class="fph-quick-btn ${forecastHours === 48 ? 'fph-barter-primary' : ''}" data-h="48">+48ч</button>
            </div>
          </div>
          ${holdsListHtml}
        </div>
      </div>
    `;

    if (!existing) {
      if (anchor.classList.contains('balances-list') || anchor.classList.contains('page-header')) {
        anchor.insertAdjacentElement('afterend', wrap);
      } else {
        anchor.parentElement?.insertBefore(wrap, anchor);
      }
    }

    wrap.querySelector('[data-act="export-csv"]')?.addEventListener('click', () => {
      exportFinanceCsv(ops);
      showToast?.(`Экспортировано операций: ${ops.length}`, 'success');
    });

    wrap.querySelector('[data-act="privacy"]')?.addEventListener('click', () => {
      window.FPHPowerTools?.togglePrivacyMode?.();
      setTimeout(() => renderFinanceDashboard(settings, showToast), 60);
    });

    wrap.querySelector('[data-role="hours"]')?.addEventListener('input', (e) => {
      forecastHours = Number(e.target.value) || 0;
      renderFinanceDashboard(settings, showToast);
    });

    wrap.querySelectorAll('[data-h]').forEach((btn) => {
      btn.addEventListener('click', () => {
        forecastHours = Number(btn.dataset.h) || 0;
        renderFinanceDashboard(settings, showToast);
      });
    });
  }

  function initFinanceTools(settings, showToast) {
    attachOrderCopyButtons(showToast);
    renderFinanceDashboard(settings, showToast);
  }

  window.FPHFinanceTools = {
    initFinanceTools
  };
})();
