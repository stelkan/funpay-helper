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

  const PALETTE = ['#5b8cff', '#34d399', '#a855f7', '#fbbf24', '#f87171', '#38bdf8', '#fb7185', '#94a3b8'];

  let activeTab = 'cards';
  let activePeriod = 'all';

  // Full multi-page state
  let fullOrdersCache = null; // Array of normalized order objects (all loaded pages)
  let loadedPagesCount = 1;
  let hasMorePages = false;
  let isLoadingAll = false;
  let loadingStatusText = '';
  let autoLoadTriggered = false;
  let fxRates = { '$': 92, '€': 100 };

  try {
    const savedFx = JSON.parse(localStorage.getItem('fph-fx-rates') || 'null');
    if (savedFx && typeof savedFx === 'object') {
      if (Number(savedFx['$']) > 0) fxRates['$'] = Number(savedFx['$']);
      if (Number(savedFx['€']) > 0) fxRates['€'] = Number(savedFx['€']);
    }
  } catch (_) {}

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function toRub(amount, currency) {
    const val = Number(amount) || 0;
    if (currency === '$') return val * (fxRates['$'] || 92);
    if (currency === '€') return val * (fxRates['€'] || 100);
    return val;
  }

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

  function parseFunPayDate(text) {
    const raw = String(text || '').toLowerCase().trim();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (raw.includes('сегодня') || raw.includes('today')) {
      return todayStart;
    }
    if (raw.includes('вчера') || raw.includes('yesterday')) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - 1);
      return d;
    }

    const m = raw.match(/(\d{1,2})\s+([а-яa-z]+)(?:\s+(\d{4}))?/i);
    if (m) {
      const day = parseInt(m[1], 10);
      const month = RU_MONTHS[m[2].toLowerCase()];
      if (month !== undefined) {
        let year = m[3] ? parseInt(m[3], 10) : now.getFullYear();
        let candidate = new Date(year, month, day);
        if (!m[3] && candidate > now) {
          candidate = new Date(year - 1, month, day);
        }
        return candidate;
      }
    }
    return null;
  }

  function formatLocalIso(date) {
    if (!date) return '';
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDayKey(date) {
    if (!date) return 'Неизв.';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${d}.${m}`;
  }

  function scrapeOrdersFromRoot(root, attachRowEl = false) {
    const rows = Array.from(root.querySelectorAll('.tc-item'));
    const orders = [];

    for (const row of rows) {
      const dateRaw = row.querySelector('.tc-date-time')?.textContent?.trim() || '';
      const dateObj = parseFunPayDate(dateRaw);
      const rawOrderText = row.querySelector('.tc-order')?.textContent?.trim() || '';
      const orderId = (rawOrderText.match(/#[A-Z0-9]+/i)?.[0] || rawOrderText.replace(/📋|✓/g, '').trim());

      const descContainer = row.querySelector('.order-desc');
      let title = '';
      let category = '';
      if (descContainer) {
        const divs = descContainer.querySelectorAll(':scope > div');
        title = divs[0]?.textContent?.trim() || descContainer.textContent.trim();
        category = divs[1]?.textContent?.trim() || descContainer.querySelector('.text-muted')?.textContent?.trim() || '';
      } else {
        title = row.querySelector('.tc-desc-text')?.textContent?.trim() || '';
      }

      const buyer = row.querySelector('.media-user-name')?.textContent?.trim() || 'Неизвестно';
      const statusEl = row.querySelector('.tc-status');
      const statusText = (statusEl?.textContent || '').toLowerCase();
      let status = 'other';
      if (statusEl?.classList.contains('text-success') || statusText.includes('закрыт') || statusText.includes('closed')) {
        status = 'closed';
      } else if (statusEl?.classList.contains('text-primary') || statusText.includes('оплачен') || statusText.includes('paid')) {
        status = 'paid';
      } else if (statusEl?.classList.contains('text-warning') || statusText.includes('возврат') || statusText.includes('refund')) {
        status = 'refunded';
      }

      const price = parsePrice(row.querySelector('.tc-price')?.textContent || '');
      const order = {
        dateRaw,
        dateTs: dateObj ? dateObj.getTime() : null,
        dateObj,
        dayKey: formatDayKey(dateObj),
        orderId,
        title: title.replace(/\s+/g, ' '),
        category: category.replace(/\s+/g, ' ') || 'Без категории',
        buyer,
        status,
        amount: price ? price.amount : 0,
        currency: price ? price.currency : '₽',
        href: row.getAttribute('href') || ''
      };
      if (attachRowEl) order.rowEl = row;
      orders.push(order);
    }
    return orders;
  }

  function hasActiveFunPayFilters() {
    const form = document.querySelector('form.orders-filter');
    if (!form) return false;
    const fields = form.querySelectorAll('input[name], select[name]');
    for (const f of fields) {
      if (f.type === 'hidden') continue;
      if (String(f.value || '').trim() !== '') return true;
    }
    return false;
  }

  function findContinueForm() {
    const inp = document.querySelector('form.dyn-table-form input[name="continue"], input[name="continue"]');
    if (!inp || !inp.value) return null;
    const form = inp.closest('form');
    return { input: inp, form, token: inp.value };
  }

  function mergeOrdersDedup(primaryOrders, olderOrders) {
    const seen = new Set();
    const out = [];
    for (const list of [primaryOrders, olderOrders]) {
      for (const o of list || []) {
        const key = o.orderId || `${o.dateRaw}|${o.buyer}|${o.amount}|${o.title}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(o);
      }
    }
    return out;
  }

  function persistBuyerHistory(orders) {
    const map = {};
    for (const o of orders) {
      const key = String(o.buyer || '').trim().toLowerCase();
      if (!key || key === 'неизвестно') continue;
      if (!map[key]) {
        map[key] = {
          name: o.buyer,
          totalCount: 0,
          closedCount: 0,
          paidCount: 0,
          totalRub: 0,
          unconfirmed: []
        };
      }
      const rec = map[key];
      rec.totalCount++;
      if (o.status === 'closed') {
        rec.closedCount++;
        rec.totalRub += toRub(o.amount, o.currency);
      } else if (o.status === 'paid') {
        rec.paidCount++;
        rec.unconfirmed.push({
          orderId: o.orderId,
          amount: o.amount,
          currency: o.currency,
          dateRaw: o.dateRaw,
          href: o.href
        });
      }
    }
    try {
      chrome.storage.local.set({ fphBuyerHistory: map });
    } catch (_) {}
  }

  function decorateUnconfirmedRows(domOrders, showToast) {
    for (const o of domOrders) {
      const row = o.rowEl;
      if (!row) continue;
      if (o.status !== 'paid') {
        row.classList.remove('fph-order-unconfirmed');
        continue;
      }
      row.classList.add('fph-order-unconfirmed');
      const statusCell = row.querySelector('.tc-status');
      if (!statusCell || statusCell.querySelector('.fph-remind-row-btn')) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fph-remind-row-btn';
      btn.textContent = '🔔 Напомнить';
      btn.title = 'Скопировать напоминание о подтверждении (Shift+клик — открыть заказ)';
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const text =
          window.FPHCrmChat?.buildReminderText?.(o.orderId, '') ||
          `Здравствуйте! Заказ ${o.orderId} выполнен — проверьте, пожалуйста, и подтвердите выполнение заказа. Буду очень благодарен за отзыв!`;
        try {
          await navigator.clipboard.writeText(text);
          showToast?.(`Напоминание для ${o.buyer} (${o.orderId}) скопировано!`, 'success');
        } catch (_) {}
        if (e.shiftKey && o.href) {
          window.open(o.href, '_blank');
        }
      });
      statusCell.appendChild(btn);
    }
  }

  function getOrdersPageMode() {
    if (/^\/(?:en\/)?orders\/trade(?:\/|$)/i.test(location.pathname)) return 'sales';
    if (/^\/(?:en\/)?orders\/?$/i.test(location.pathname)) return 'purchases';
    return null;
  }

  async function loadAllOrderPages(settings, onSnapshot, showToast, forceFull = false) {
    if (isLoadingAll) return;
    const mode = getOrdersPageMode();
    if (!mode) return;
    const isPurchases = mode === 'purchases';
    const archiveKey = isPurchases ? 'fphAllPurchasesArchive' : 'fphAllOrdersArchive';
    const nounGen = isPurchases ? 'покупки' : 'продажи';

    const cont = findContinueForm();
    const domOrders = scrapeOrdersFromRoot(document, true);

    if (!cont) {
      fullOrdersCache = domOrders;
      hasMorePages = false;
      loadedPagesCount = 1;
      renderAnalyticsDashboard(settings, onSnapshot, showToast);
      return;
    }

    isLoadingAll = true;
    loadedPagesCount = 1;
    loadingStatusText = `Загружаю все ${nounGen} (${domOrders.length})...`;
    renderAnalyticsDashboard(settings, null, showToast);

    const parser = new DOMParser();
    let collected = [...domOrders];
    const seenIds = new Set(domOrders.map((o) => o.orderId).filter(Boolean));
    let nextToken = cont.token;

    // Preserve any hidden / filter fields from FunPay's dyn-table-form & orders-filter
    const baseAction = cont.form?.getAttribute('action') || location.href;
    const actionUrl = new URL(baseAction, location.origin).href;
    const baseParams = new URLSearchParams();
    if (cont.form) {
      for (const el of cont.form.querySelectorAll('input[name], select[name]')) {
        if (el.name && el.name !== 'continue' && el.value) {
          baseParams.set(el.name, el.value);
        }
      }
    }
    const filterForm = document.querySelector('form.orders-filter');
    if (filterForm) {
      for (const el of filterForm.querySelectorAll('input[name], select[name]')) {
        if (el.name && el.value && !baseParams.has(el.name)) {
          baseParams.set(el.name, el.value);
        }
      }
    }

    // Try fast incremental stop if we have a cached unfiltered archive & not forced
    let cachedArchive = [];
    const filterActive = hasActiveFunPayFilters();
    const myUser = (document.querySelector('.user-link-name')?.textContent || '').trim().toLowerCase();
    if (!forceFull && !filterActive && myUser) {
      try {
        const stored = await chrome.storage.local.get(archiveKey);
        const arch = stored[archiveKey];
        if (arch && arch.user === myUser && Array.isArray(arch.orders) && arch.orders.length > domOrders.length) {
          cachedArchive = arch.orders.map((o) => ({
            ...o,
            dateObj: o.dateTs ? new Date(o.dateTs) : parseFunPayDate(o.dateRaw)
          }));
        }
      } catch (_) {}
    }

    const cachedIds = new Set(cachedArchive.map((o) => o.orderId).filter(Boolean));
    const overlapWithCache =
      cachedArchive.length > 0 && domOrders.some((o) => o.orderId && cachedIds.has(o.orderId));

    if (overlapWithCache) {
      collected = mergeOrdersDedup(domOrders, cachedArchive);
      fullOrdersCache = collected;
      hasMorePages = false;
      loadedPagesCount = Math.max(1, Math.ceil(collected.length / 100));
      isLoadingAll = false;
      loadingStatusText = '';
      if (!filterActive && myUser) {
        saveOrdersArchive(myUser, collected, archiveKey);
      }
      renderAnalyticsDashboard(settings, onSnapshot, showToast);
      return;
    }

    let pageGuard = 0;
    let reachedEnd = false;

    try {
      while (nextToken && pageGuard < 100) {
        pageGuard++;
        const payload = new URLSearchParams(baseParams);
        payload.set('continue', nextToken);

        const res = await fetch(actionUrl, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest'
          },
          body: payload.toString()
        });

        if (!res.ok) break;
        const html = await res.text();
        const doc = parser.parseFromString(html, 'text/html');
        const pageOrders = scrapeOrdersFromRoot(doc, false);

        if (!pageOrders.length) {
          reachedEnd = true;
          break;
        }

        let addedOnPage = 0;
        for (const o of pageOrders) {
          if (o.orderId && seenIds.has(o.orderId)) continue;
          if (o.orderId) seenIds.add(o.orderId);
          collected.push(o);
          addedOnPage++;
        }

        loadedPagesCount = pageGuard + 1;
        loadingStatusText = `Загружаю все ${nounGen}: ${collected.length} шт. (стр. ${loadedPagesCount})...`;

        const nextInp = doc.querySelector('input[name="continue"]');
        const candidateNext = nextInp?.value || '';

        if (!candidateNext || candidateNext === nextToken || addedOnPage === 0) {
          reachedEnd = true;
          break;
        }
        nextToken = candidateNext;

        if (pageGuard % 2 === 0) {
          fullOrdersCache = collected;
          renderAnalyticsDashboard(settings, null, showToast);
        }

        await delay(260);
      }
    } catch (_) {}

    fullOrdersCache = collected;
    hasMorePages = !reachedEnd && Boolean(nextToken);
    isLoadingAll = false;
    loadingStatusText = '';

    if (!filterActive && myUser && collected.length > 0) {
      saveOrdersArchive(myUser, collected, archiveKey);
    }

    renderAnalyticsDashboard(settings, onSnapshot, showToast);
    if (forceFull) {
      showToast?.(`Загружены все ${nounGen}: ${collected.length} зак. (${loadedPagesCount} стр.)`, 'success');
    }
  }

  function saveOrdersArchive(user, orders, archiveKey = 'fphAllOrdersArchive') {
    try {
      const compact = orders.map((o) => ({
        dateRaw: o.dateRaw,
        dateTs: o.dateObj ? o.dateObj.getTime() : o.dateTs || null,
        dayKey: o.dayKey,
        orderId: o.orderId,
        title: o.title,
        category: o.category,
        buyer: o.buyer,
        status: o.status,
        amount: o.amount,
        currency: o.currency,
        href: o.href
      }));
      chrome.storage.local.set({
        [archiveKey]: { user, updatedAt: Date.now(), orders: compact }
      });
    } catch (_) {}
  }

  function filterByPeriod(orders, period) {
    if (period === 'all') return orders;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let cutoff = todayStart;
    if (period === '7d') {
      cutoff = new Date(todayStart);
      cutoff.setDate(cutoff.getDate() - 7);
    } else if (period === '30d') {
      cutoff = new Date(todayStart);
      cutoff.setDate(cutoff.getDate() - 30);
    }
    return orders.filter((o) => o.dateObj && o.dateObj >= cutoff);
  }

  function computeMetrics(orders, commissionPercent) {
    const netFactor = 1 - Math.min(99, Math.max(0, Number(commissionPercent) || 0)) / 100;
    const byCurrency = {};
    const buyersMap = new Map();
    const itemsMap = new Map();
    const catsMap = new Map();
    const dailyMap = new Map();

    let closedCount = 0;
    let paidCount = 0;
    let refundedCount = 0;
    let maxOrder = null;
    let maxOrderRub = -1;
    let totalClosedRub = 0;
    let totalTodayRub = 0;
    let totalPaidRub = 0;
    let totalRefundedRub = 0;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    for (const o of orders) {
      if (!byCurrency[o.currency]) {
        byCurrency[o.currency] = { closed: 0, paid: 0, refunded: 0, today: 0, closedCnt: 0 };
      }
      const cur = byCurrency[o.currency];
      const rubAmt = toRub(o.amount, o.currency);

      if (o.status === 'closed') {
        closedCount++;
        cur.closed += o.amount;
        cur.closedCnt++;
        totalClosedRub += rubAmt;
        if (o.dateObj && o.dateObj >= todayStart) {
          cur.today += o.amount;
          totalTodayRub += rubAmt;
        }
        if (rubAmt > maxOrderRub) {
          maxOrderRub = rubAmt;
          maxOrder = o;
        }
      } else if (o.status === 'paid') {
        paidCount++;
        cur.paid += o.amount;
        totalPaidRub += rubAmt;
      } else if (o.status === 'refunded') {
        refundedCount++;
        cur.refunded += o.amount;
        totalRefundedRub += rubAmt;
      }

      const b = buyersMap.get(o.buyer) || { name: o.buyer, count: 0, closed: 0, sumRub: 0 };
      b.count++;
      if (o.status === 'closed') {
        b.closed++;
        b.sumRub += rubAmt;
      }
      buyersMap.set(o.buyer, b);

      if (o.title) {
        const it = itemsMap.get(o.title) || { name: o.title, count: 0 };
        it.count++;
        itemsMap.set(o.title, it);
      }

      const cat = catsMap.get(o.category) || { name: o.category, count: 0 };
      cat.count++;
      catsMap.set(o.category, cat);

      if (o.dateObj) {
        const iso = formatLocalIso(o.dateObj);
        const d = dailyMap.get(iso) || { iso, label: o.dayKey, orders: 0, revenue: 0 };
        d.orders++;
        if (o.status === 'closed') d.revenue += rubAmt * netFactor;
        dailyMap.set(iso, d);
      }
    }

    const currenciesUsed = Object.keys(byCurrency).filter(
      (c) => (byCurrency[c].closed || 0) > 0 || (byCurrency[c].paid || 0) > 0
    );
    const hasForeignCurrency = currenciesUsed.some((c) => c !== '₽');

    const topBuyers = Array.from(buyersMap.values()).sort((a, b) => b.count - a.count);
    const topItems = Array.from(itemsMap.values()).sort((a, b) => b.count - a.count);
    const topCats = Array.from(catsMap.values()).sort((a, b) => b.count - a.count);
    const daily = Array.from(dailyMap.values())
      .sort((a, b) => a.iso.localeCompare(b.iso))
      .slice(-14);

    return {
      totalCount: orders.length,
      closedCount,
      paidCount,
      refundedCount,
      uniqueBuyers: buyersMap.size,
      byCurrency,
      currenciesUsed,
      hasForeignCurrency,
      totalClosedRub,
      totalTodayRub,
      totalPaidRub,
      totalRefundedRub,
      netFactor,
      maxOrder,
      topBuyers,
      topItems,
      topCats,
      daily
    };
  }

  function formatCurMap(byCurrency, field, factor = 1) {
    const entries = Object.entries(byCurrency).filter(([, v]) => (v[field] || 0) > 0);
    if (!entries.length) return '0 ₽';
    return entries
      .map(([cur, v]) => `${((v[field] || 0) * factor).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${cur}`)
      .join(' + ');
  }

  function formatAvgCheck(byCurrency, factor = 1) {
    const entries = Object.entries(byCurrency).filter(([, v]) => v.closedCnt > 0);
    if (!entries.length) return '0 ₽';
    return entries
      .map(([cur, v]) => `${((v.closed / v.closedCnt) * factor).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${cur}`)
      .join(' · ');
  }

  function renderBarChartSvg(data, field, title, color) {
    if (!data.length) {
      return `<div class="fph-chart-card"><div class="fph-chart-title">${esc(title)}</div><div class="fph-barter-muted">Недостаточно данных за выбранный период.</div></div>`;
    }
    const maxVal = Math.max(1, ...data.map((d) => d[field]));
    const w = 560;
    const h = 150;
    const padX = 12;
    const padBottom = 24;
    const padTop = 18;
    const chartH = h - padBottom - padTop;
    const step = (w - padX * 2) / data.length;
    const barW = Math.max(10, Math.min(34, step * 0.62));

    const bars = data
      .map((d, idx) => {
        const val = d[field];
        const barH = Math.max(3, (val / maxVal) * chartH);
        const x = padX + idx * step + (step - barW) / 2;
        const y = padTop + (chartH - barH);
        const label = field === 'revenue' ? Math.round(val).toLocaleString('ru-RU') : String(val);
        return `
          <g class="fph-svg-bar">
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${color}" opacity="0.88">
              <title>${esc(d.label)}: ${esc(label)}${field === 'revenue' ? ' ₽' : ''}</title>
            </rect>
            <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.75">${esc(label)}</text>
            <text x="${(x + barW / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.6">${esc(d.label)}</text>
          </g>
        `;
      })
      .join('');

    return `
      <div class="fph-chart-card">
        <div class="fph-chart-title">${esc(title)}</div>
        <svg viewBox="0 0 ${w} ${h}" class="fph-svg-chart">${bars}</svg>
      </div>
    `;
  }

  function renderDonutCard(title, slices) {
    const total = slices.reduce((s, x) => s + x.value, 0);
    if (!total) {
      return `<div class="fph-donut-card"><div class="fph-chart-title">${esc(title)}</div><div class="fph-barter-muted">Нет данных</div></div>`;
    }
    const r = 42;
    const c = 2 * Math.PI * r;
    let offset = 0;

    const segs = slices
      .map((s, idx) => {
        const frac = s.value / total;
        const len = frac * c;
        const color = s.color || PALETTE[idx % PALETTE.length];
        const seg = `<circle cx="56" cy="56" r="${r}" fill="transparent" stroke="${color}" stroke-width="14" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 56 56)"><title>${esc(s.label)}: ${s.value}</title></circle>`;
        offset += len;
        return seg;
      })
      .join('');

    const legend = slices
      .map((s, idx) => {
        const color = s.color || PALETTE[idx % PALETTE.length];
        const pct = Math.round((s.value / total) * 100);
        return `
          <div class="fph-legend-row">
            <span class="fph-legend-dot" style="background:${color}"></span>
            <span class="fph-legend-name" title="${esc(s.label)}">${esc(s.label)}</span>
            <span class="fph-legend-val">${s.value} (${pct}%)</span>
          </div>
        `;
      })
      .join('');

    return `
      <div class="fph-donut-card">
        <div class="fph-chart-title">${esc(title)}</div>
        <div class="fph-donut-body">
          <svg viewBox="0 0 112 112" class="fph-svg-donut">
            ${segs}
            <text x="56" y="60" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${total}</text>
          </svg>
          <div class="fph-legend">${legend}</div>
        </div>
      </div>
    `;
  }

  function renderCardsSection(m, commission, scopeLabel, isPurchases = false) {
    const topBuyer = m.topBuyers[0];
    const topItem = m.topItems[0];
    const topCat = m.topCats[0];

    const earnedMain = m.hasForeignCurrency
      ? `≈ ${Math.round(m.totalClosedRub * m.netFactor).toLocaleString('ru-RU')} ₽`
      : formatCurMap(m.byCurrency, 'closed', m.netFactor);

    const earnedSub = m.hasForeignCurrency
      ? `${formatCurMap(m.byCurrency, 'closed', m.netFactor)} · Сегодня: ${formatCurMap(m.byCurrency, 'today', m.netFactor)}`
      : `Сегодня: ${formatCurMap(m.byCurrency, 'today', m.netFactor)}`;

    const avgMain =
      m.hasForeignCurrency && m.closedCount > 0
        ? `≈ ${Math.round((m.totalClosedRub * m.netFactor) / m.closedCount).toLocaleString('ru-RU')} ₽`
        : formatAvgCheck(m.byCurrency, m.netFactor);

    const avgSub = m.hasForeignCurrency
      ? formatAvgCheck(m.byCurrency, m.netFactor)
      : 'По закрытым заказам';

    const mainTitle = isPurchases
      ? 'Всего потрачено'
      : `Всего заработано${commission > 0 ? ` (-${commission}%)` : ''}`;
    const counterLabel = isPurchases ? 'Уникальных продавцов' : 'Уникальных покупателей';
    const topPersonLabel = isPurchases ? 'Самый частый продавец' : 'Самый активный покупатель';
    const maxOrderLabel = isPurchases ? 'Самая дорогая покупка' : 'Самая дорогая продажа';

    return `
      <div class="fph-an-grid-top">
        <div class="fph-an-tile is-accent">
          <div class="fph-an-label">${mainTitle}</div>
          <div class="fph-an-val ${isPurchases ? '' : 'is-green'}">${earnedMain}</div>
          <div class="fph-an-sub">${earnedSub}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">Всего заказов</div>
          <div class="fph-an-val">${m.totalCount}</div>
          <div class="fph-an-sub">${esc(scopeLabel)}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">Средний чек</div>
          <div class="fph-an-val">${avgMain}</div>
          <div class="fph-an-sub">${avgSub}</div>
        </div>
      </div>

      <div class="fph-an-grid-mid">
        <div class="fph-an-tile">
          <div class="fph-an-label">Закрыто</div>
          <div class="fph-an-val">${m.closedCount}</div>
          <div class="fph-an-sub">${formatCurMap(m.byCurrency, 'closed', 1)}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">В ожидании</div>
          <div class="fph-an-val">${m.paidCount}</div>
          <div class="fph-an-sub">${formatCurMap(m.byCurrency, 'paid', 1)}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">Возвраты</div>
          <div class="fph-an-val">${m.refundedCount}</div>
          <div class="fph-an-sub">${formatCurMap(m.byCurrency, 'refunded', 1)}</div>
        </div>
        <div class="fph-an-tile">
          <div class="fph-an-label">${counterLabel}</div>
          <div class="fph-an-val">${m.uniqueBuyers}</div>
          <div class="fph-an-sub">Повторных: ${Math.max(0, m.totalCount - m.uniqueBuyers)}</div>
        </div>
      </div>

      <div class="fph-an-insights">
        ${topBuyer ? `<div>🏆 ${topPersonLabel}: <b>${esc(topBuyer.name)}</b> (${topBuyer.count} зак. · ~${Math.round(topBuyer.sumRub).toLocaleString('ru-RU')} ₽)</div>` : ''}
        ${m.maxOrder ? `<div>💎 ${maxOrderLabel}: <b>${m.maxOrder.amount.toLocaleString('ru-RU')} ${esc(m.maxOrder.currency)}</b> (${esc(m.maxOrder.orderId)})</div>` : ''}
        ${topItem ? `<div>🔥 Самый популярный товар: <b>${esc(topItem.name)}</b> (${topItem.count} шт.)</div>` : ''}
        ${topCat ? `<div>📂 Самая популярная категория: <b>${esc(topCat.name)}</b> (${topCat.count} зак.)</div>` : ''}
      </div>
    `;
  }

  function renderChartsSection(m, isPurchases = false) {
    const revTitle = isPurchases
      ? 'Расходы по дням в ₽ (последние 14 активных дней)'
      : 'Выручка по дням в ₽ (последние 14 активных дней)';
    return `
      <div class="fph-charts-stack">
        ${renderBarChartSvg(m.daily, 'revenue', revTitle, 'var(--fph-accent, #a855f7)')}
        ${renderBarChartSvg(m.daily, 'orders', 'Количество заказов по дням', 'var(--fph-accent-hover, #5b8cff)')}
      </div>
    `;
  }

  function renderDonutsSection(m) {
    const statusSlices = [
      { label: 'Закрыто', value: m.closedCount, color: '#34d399' },
      { label: 'В ожидании', value: m.paidCount, color: '#fbbf24' },
      { label: 'Возвраты', value: m.refundedCount, color: '#f87171' }
    ].filter((s) => s.value > 0);

    const catTop = m.topCats.slice(0, 5).map((c) => ({ label: c.name, value: c.count }));
    const catRest = m.topCats.slice(5).reduce((sum, c) => sum + c.count, 0);
    if (catRest > 0) catTop.push({ label: 'Другие', value: catRest, color: '#64748b' });

    const curSlices = Object.entries(m.byCurrency)
      .map(([cur, v]) => ({ label: cur, value: v.closedCnt }))
      .filter((s) => s.value > 0);

    return `
      <div class="fph-donuts-grid">
        ${renderDonutCard('Заказы по статусам', statusSlices)}
        ${renderDonutCard('Заказы по категориям', catTop)}
        ${renderDonutCard('Закрытые по валютам', curSlices)}
      </div>
    `;
  }

  function renderTopListsSection(m, isPurchases = false) {
    const renderList = (title, items, fmtRight) => `
      <div class="fph-top-card">
        <div class="fph-chart-title">${esc(title)}</div>
        ${
          items.length
            ? items
                .slice(0, 7)
                .map(
                  (it, i) => `
              <div class="fph-top-row">
                <span class="fph-top-rank">${i + 1}</span>
                <span class="fph-top-name" title="${esc(it.name)}">${esc(it.name)}</span>
                <span class="fph-top-val">${esc(fmtRight(it))}</span>
              </div>
            `
                )
                .join('')
            : '<div class="fph-barter-muted">Нет данных</div>'
        }
      </div>
    `;

    return `
      <div class="fph-top-grid">
        ${renderList(isPurchases ? 'Топ продавцов' : 'Топ покупателей', m.topBuyers, (b) => `${b.count} зак.`)}
        ${renderList('Топ товаров', m.topItems, (i) => `${i.count} шт.`)}
        ${renderList('Топ категорий', m.topCats, (c) => `${c.count} зак.`)}
      </div>
    `;
  }

  function exportOrdersCsv(orders, isPurchases = false) {
    const header = ['Дата', 'Заказ', 'Описание', 'Категория', isPurchases ? 'Продавец' : 'Покупатель', 'Статус', 'Сумма', 'Валюта'];
    const lines = [header.join(';')];
    for (const o of orders) {
      const row = [o.dateRaw, o.orderId, o.title, o.category, o.buyer, o.status, o.amount, o.currency].map(
        (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
      );
      lines.push(row.join(';'));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `funpay-${isPurchases ? 'purchases' : 'sales'}-${formatLocalIso(new Date())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderAnalyticsDashboard(settings, onSnapshot, showToast) {
    const mode = getOrdersPageMode();
    if (!mode) return;
    const isPurchases = mode === 'purchases';

    const existing = document.querySelector('.fph-analytics-wrap');
    const enabled = isPurchases
      ? settings?.stats?.showWidgetOnPurchases !== false
      : Boolean(settings?.stats?.showWidgetOnOrders);
    if (!enabled) {
      existing?.remove();
      return;
    }

    const table = document.querySelector('.tc');
    if (!table) return;

    const domOrders = scrapeOrdersFromRoot(document, true);
    if (!isPurchases) {
      decorateUnconfirmedRows(domOrders, showToast);
    }

    const filterActive = hasActiveFunPayFilters();
    const cont = findContinueForm();
    if (!fullOrdersCache) {
      hasMorePages = Boolean(cont);
    }

    // Use full multi-page cache when no FunPay search filter is active
    const allOrders = !filterActive && fullOrdersCache && fullOrdersCache.length >= domOrders.length
      ? mergeOrdersDedup(domOrders, fullOrdersCache)
      : domOrders;

    if (!isPurchases && !filterActive) {
      persistBuyerHistory(allOrders);
    }

    const filtered = filterByPeriod(allOrders, activePeriod);
    const commission = isPurchases ? 0 : Number(settings?.stats?.commissionPercent) || 0;
    const m = computeMetrics(filtered, commission);
    const fullMetrics = computeMetrics(allOrders, commission);

    if (!isPurchases && typeof onSnapshot === 'function') {
      const byCur = {};
      for (const [k, v] of Object.entries(fullMetrics.byCurrency)) {
        byCur[k] = { closed: v.closed, paid: v.paid, today: v.today };
      }
      onSnapshot({
        totalCount: fullMetrics.totalCount,
        closedCount: fullMetrics.closedCount,
        paidCount: fullMetrics.paidCount,
        refundedCount: fullMetrics.refundedCount,
        byCurrency: byCur
      });
    }

    let scopeLabel = isPurchases ? 'Загружены все покупки' : 'Загружены все продажи';
    if (isLoadingAll) {
      scopeLabel = loadingStatusText || 'Загружаю все страницы...';
    } else if (filterActive) {
      scopeLabel = hasMorePages ? 'По фильтру (1-я стр.)' : 'По фильтру';
    } else if (hasMorePages) {
      scopeLabel = 'Только 1-я стр. (нажмите «Загрузить все»)';
    } else if (loadedPagesCount > 1) {
      scopeLabel = `За всё время (${loadedPagesCount} стр.)`;
    }

    const wrap = existing || document.createElement('div');
    wrap.className = 'fph-analytics-wrap';

    let bodyHtml = '';
    if (activeTab === 'cards') bodyHtml = renderCardsSection(m, commission, scopeLabel, isPurchases);
    else if (activeTab === 'charts') bodyHtml = renderChartsSection(m, isPurchases);
    else if (activeTab === 'donuts') bodyHtml = renderDonutsSection(m);
    else if (activeTab === 'tops') bodyHtml = renderTopListsSection(m, isPurchases);
    else {
      bodyHtml =
        renderCardsSection(m, commission, scopeLabel, isPurchases) +
        renderChartsSection(m, isPurchases) +
        renderDonutsSection(m) +
        renderTopListsSection(m, isPurchases);
    }

    const tabs = [
      { id: 'cards', label: 'Карточки' },
      { id: 'charts', label: 'Графики' },
      { id: 'donuts', label: 'Диаграммы' },
      { id: 'tops', label: 'ТОП-списки' },
      { id: 'all', label: 'Все данные' }
    ];

    const fxBarHtml = m.hasForeignCurrency
      ? `<div class="fph-fx-bar">
          <span>Конвертация в ₽:</span>
          ${m.currenciesUsed.includes('$') ? `<label>$ = <input type="number" step="1" min="1" class="fph-fx-input" data-fx="$" value="${fxRates['$']}"> ₽</label>` : ''}
          ${m.currenciesUsed.includes('€') ? `<label>€ = <input type="number" step="1" min="1" class="fph-fx-input" data-fx="€" value="${fxRates['€']}"> ₽</label>` : ''}
        </div>`
      : '';

    wrap.innerHTML = `
      <div class="fph-an-header">
        <div class="fph-an-title">
          ${isPurchases ? 'Статистика покупок' : 'Статистика продаж'} <span class="fph-badge">FunPay Helper</span>
          ${isLoadingAll ? `<span class="fph-an-loading">${esc(loadingStatusText)}</span>` : ''}
        </div>
        <div class="fph-an-actions">
          <button type="button" class="fph-an-btn is-blue" data-act="load-all" ${isLoadingAll ? 'disabled' : ''}>${isLoadingAll ? 'Загрузка...' : '⬇ Загрузить все'}</button>
          <button type="button" class="fph-an-btn is-green" data-act="export">Экспорт CSV</button>
          ${isPurchases ? '' : `<button type="button" class="fph-an-btn" data-act="copy-pending">Скопировать неподтверждённые</button>`}
          <select class="fph-barter-select" data-act="period">
            <option value="all" ${activePeriod === 'all' ? 'selected' : ''}>Всё время</option>
            <option value="today" ${activePeriod === 'today' ? 'selected' : ''}>Сегодня</option>
            <option value="7d" ${activePeriod === '7d' ? 'selected' : ''}>7 дней</option>
            <option value="30d" ${activePeriod === '30d' ? 'selected' : ''}>30 дней</option>
          </select>
        </div>
      </div>

      <div class="fph-an-tabs-row">
        <div class="fph-an-tabs">
          ${tabs
            .map(
              (t) =>
                `<button type="button" class="fph-an-tab ${activeTab === t.id ? 'is-active' : ''}" data-tab="${t.id}">${t.label}</button>`
            )
            .join('')}
        </div>
        ${fxBarHtml}
      </div>

      <div class="fph-an-body">${bodyHtml}</div>
    `;

    if (!existing) {
      table.parentElement?.insertBefore(wrap, table);

      // Watch FunPay's table for manual "Показать ещё" or filter changes
      if (!table.dataset.fphAnObserved) {
        table.dataset.fphAnObserved = '1';
        let tmr = null;
        const obs = new MutationObserver(() => {
          clearTimeout(tmr);
          tmr = setTimeout(() => {
            if (!isLoadingAll) {
              const curDom = scrapeOrdersFromRoot(document, true);
              if (!isPurchases) decorateUnconfirmedRows(curDom, showToast);
              if (hasActiveFunPayFilters()) {
                fullOrdersCache = null;
              } else if (fullOrdersCache) {
                fullOrdersCache = mergeOrdersDedup(curDom, fullOrdersCache);
              }
              renderAnalyticsDashboard(settings, onSnapshot, showToast);
            }
          }, 300);
        });
        obs.observe(table, { childList: true });
      }
    }

    wrap.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        renderAnalyticsDashboard(settings, null, showToast);
      });
    });

    wrap.querySelector('[data-act="period"]')?.addEventListener('change', (e) => {
      activePeriod = e.target.value;
      renderAnalyticsDashboard(settings, null, showToast);
    });

    wrap.querySelector('[data-act="load-all"]')?.addEventListener('click', () => {
      loadAllOrderPages(settings, onSnapshot, showToast, true);
    });

    wrap.querySelectorAll('[data-fx]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const cur = inp.dataset.fx;
        const val = Math.max(1, Number(inp.value) || fxRates[cur]);
        fxRates[cur] = val;
        inp.value = val;
        try {
          localStorage.setItem('fph-fx-rates', JSON.stringify(fxRates));
        } catch (_) {}
        renderAnalyticsDashboard(settings, null, showToast);
      });
    });

    wrap.querySelector('[data-act="export"]')?.addEventListener('click', () => {
      exportOrdersCsv(filtered, isPurchases);
      showToast?.(`Экспортировано заказов: ${filtered.length}`, 'success');
    });

    wrap.querySelector('[data-act="copy-pending"]')?.addEventListener('click', async () => {
      const pending = allOrders.filter((o) => o.status === 'paid');
      if (!pending.length) {
        showToast?.('Неподтверждённых заказов нет.', 'warn');
        return;
      }
      const text = pending.map((o) => `${o.orderId} — ${o.buyer} (${o.amount} ${o.currency})`).join('\n');
      try {
        await navigator.clipboard.writeText(text);
        showToast?.(`Скопировано неподтверждённых: ${pending.length}`, 'success');
      } catch (_) {}
    });

    // Auto-load all pages on first open of unfiltered /orders/trade
    if (!autoLoadTriggered && !filterActive && cont && !isLoadingAll) {
      autoLoadTriggered = true;
      setTimeout(() => {
        loadAllOrderPages(settings, onSnapshot, showToast, false);
      }, 250);
    }
  }

  window.FPHAnalytics = {
    renderAnalyticsDashboard
  };
})();
