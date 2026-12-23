(() => {
  'use strict';

  let monitorState = {
    query: '',
    server: 'ALL',
    collapsed: false,
    showNetPrices: false
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseRowPrice(row) {
    const priceEl = row.querySelector('.tc-price');
    if (!priceEl) return null;
    const dataS = priceEl.getAttribute('data-s');
    if (dataS && !Number.isNaN(Number(dataS))) {
      return Number(dataS);
    }
    const text = (priceEl.textContent || '').replace(/\u00A0/g, ' ').trim();
    const m = text.match(/[\d\s]+[.,]?\d*/);
    if (!m) return null;
    const val = parseFloat(m[0].replace(/\s+/g, '').replace(',', '.'));
    return Number.isNaN(val) ? null : val;
  }

  function fmtRub(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '—';
    const opts = n < 10 ? { maximumFractionDigits: 2 } : { maximumFractionDigits: 0 };
    return `${n.toLocaleString('ru-RU', opts)} ₽`;
  }

  /* ------------------ 1. Competitor Monitor (/lots/<id>/) ------------------ */

  function isPublicLotsPage() {
    return /^\/(?:en\/)?(?:lots|chips)\/\d+\/?$/.test(location.pathname);
  }

  function initCompetitorMonitor(settingsOrToast, maybeToast) {
    if (!isPublicLotsPage()) return;
    const settings = typeof settingsOrToast === 'object' ? settingsOrToast : null;
    const showToast = typeof settingsOrToast === 'function' ? settingsOrToast : maybeToast;
    const feePct = Number(settings?.stats?.funpayFeePercent ?? 17.1);
    const feeDiv = 1 + Math.max(0, feePct) / 100;

    const table = document.querySelector('.showcase-table .tc, .tc');
    if (!table) return;

    const myName = (document.querySelector('.user-link-name')?.textContent || '').trim().toLowerCase();
    const existing = document.querySelector('.fph-comp-wrap');

    const wrap = existing || document.createElement('div');
    wrap.className = 'fph-comp-wrap';

    const analyzeAndRender = () => {
      const rows = Array.from(table.querySelectorAll('.tc-item'));
      const q = monitorState.query.trim().toLowerCase();
      const srvFilter = monitorState.server;

      const discoveredServers = [];
      for (const r of rows) {
        const s = (r.querySelector('.tc-server')?.textContent || '').trim();
        if (s && !discoveredServers.includes(s) && discoveredServers.length < 6) {
          discoveredServers.push(s);
        }
      }

      const matchedCompetitors = [];
      const matchedMine = [];
      let visibleIndex = 0;

      for (const row of rows) {
        const seller = (row.querySelector('.media-user-name')?.textContent || '').trim();
        const isMine = Boolean(myName && seller.toLowerCase() === myName);

        if (isMine) {
          row.classList.add('fph-my-lot');
          const descEl = row.querySelector('.tc-desc-text');
          if (descEl && !descEl.querySelector('.fph-my-lot-badge')) {
            const badge = document.createElement('span');
            badge.className = 'fph-my-lot-badge';
            badge.textContent = 'ВАШ ЛОТ';
            descEl.prepend(badge);
          }
        }

        // Toggle net seller payout hint under buyer price
        const priceCell = row.querySelector('.tc-price');
        if (priceCell) {
          const oldNet = priceCell.querySelector('.fph-net-price-tag');
          const rowPriceVal = parseRowPrice(row);
          if (monitorState.showNetPrices && rowPriceVal !== null && rowPriceVal > 0) {
            const netVal = rowPriceVal / feeDiv;
            const tag = oldNet || document.createElement('div');
            tag.className = 'fph-net-price-tag';
            tag.title = `Примерная чистая цена продавца (без наценки ~${feePct}%)`;
            tag.textContent = `≈ ${fmtRub(netVal)} чист.`;
            if (!oldNet) priceCell.appendChild(tag);
          } else if (oldNet) {
            oldNet.remove();
          }
        }

        // Respect FunPay's own visibility (hidden class or display:none)
        const hiddenByFp = row.classList.contains('hidden') || row.style.display === 'none';
        if (hiddenByFp) continue;

        visibleIndex++;
        const srv = (row.querySelector('.tc-server')?.textContent || '').trim();
        const desc = (row.querySelector('.tc-desc-text')?.textContent || row.textContent || '').toLowerCase();
        const price = parseRowPrice(row);
        if (price === null || price <= 0) continue;

        if (srvFilter !== 'ALL' && srv.toLowerCase() !== srvFilter.toLowerCase()) continue;
        if (q && !desc.includes(q)) continue;

        const entry = { row, seller, srv, price, rank: visibleIndex };
        if (isMine) matchedMine.push(entry);
        else matchedCompetitors.push(entry);
      }

      const compPrices = matchedCompetitors.map((e) => e.price).sort((a, b) => a - b);
      const minComp = compPrices.length ? compPrices[0] : null;
      const avgComp = compPrices.length
        ? compPrices.reduce((s, p) => s + p, 0) / compPrices.length
        : null;
      const medComp = compPrices.length
        ? compPrices[Math.floor(compPrices.length / 2)]
        : null;

      matchedMine.sort((a, b) => a.price - b.price);
      const myBestPrice = matchedMine.length ? matchedMine[0].price : null;
      const myBestRank = matchedMine.length ? Math.min(...matchedMine.map((e) => e.rank)) : null;

      let statusHtml = `<span class="fph-comp-status is-neutral">Нет ваших лотов по фильтру</span>`;
      if (myBestPrice !== null) {
        if (minComp === null || myBestPrice <= minComp) {
          statusHtml = `<span class="fph-comp-status is-win">✓ Лучшая цена (${fmtRub(myBestPrice)})</span>`;
        } else {
          const diff = myBestPrice - minComp;
          statusHtml = `<span class="fph-comp-status is-warn">⚠ Дешевле на ${fmtRub(diff)} (мин. ${fmtRub(minComp)})</span>`;
        }
      }

      const srvSegHtml =
        discoveredServers.length > 1
          ? `<div class="fph-barter-seg">
              <button type="button" class="fph-seg-btn ${srvFilter === 'ALL' ? 'is-active' : ''}" data-srv="ALL">Все</button>
              ${discoveredServers
                .map(
                  (s) =>
                    `<button type="button" class="fph-seg-btn ${srvFilter === s ? 'is-active' : ''}" data-srv="${esc(s)}">${esc(s)}</button>`
                )
                .join('')}
            </div>`
          : '';

      wrap.innerHTML = `
        <div class="fph-comp-head">
          <div class="fph-comp-title">
            📊 Монитор конкурентов <span class="fph-badge">FunPay Helper</span>
            ${statusHtml}
          </div>
          <div class="fph-comp-head-actions">
            <button type="button" class="fph-quick-btn ${monitorState.showNetPrices ? 'fph-barter-primary' : ''}" data-act="toggle-net" title="Показать под ценой примерный чистый доход продавца без наценки FunPay">💰 Чистая цена</button>
            ${matchedMine.length ? `<button type="button" class="fph-quick-btn" data-act="jump-mine">К моему лоту</button>` : ''}
            <button type="button" class="fph-quick-btn" data-act="toggle">${monitorState.collapsed ? 'Развернуть' : 'Свернуть'}</button>
          </div>
        </div>
        ${
          monitorState.collapsed
            ? ''
            : `
        <div class="fph-comp-controls">
          ${srvSegHtml}
          <input type="search" class="fph-comp-search" data-role="search" placeholder="Фильтр конкурентов по названию лота..." value="${esc(monitorState.query)}">
        </div>
        <div class="fph-comp-kpis">
          <div class="fph-comp-kpi">
            <span>Конкурентов</span>
            <b>${matchedCompetitors.length}</b>
          </div>
          <div class="fph-comp-kpi">
            <span>Мин. у конкурентов</span>
            <b>${fmtRub(minComp)}</b>
          </div>
          <div class="fph-comp-kpi">
            <span>Медиана / Средняя</span>
            <b>${fmtRub(medComp)} <small>/ ${fmtRub(avgComp)}</small></b>
          </div>
          <div class="fph-comp-kpi">
            <span>Ваши лоты (${matchedMine.length})</span>
            <b>${myBestRank ? `#${myBestRank} · ${fmtRub(myBestPrice)}` : '—'}</b>
          </div>
        </div>
        `
        }
      `;

      wrap.querySelector('[data-act="toggle"]')?.addEventListener('click', () => {
        monitorState.collapsed = !monitorState.collapsed;
        analyzeAndRender();
      });

      wrap.querySelector('[data-act="toggle-net"]')?.addEventListener('click', () => {
        monitorState.showNetPrices = !monitorState.showNetPrices;
        analyzeAndRender();
      });

      wrap.querySelector('[data-act="jump-mine"]')?.addEventListener('click', () => {
        const target = matchedMine[0]?.row;
        if (!target) return;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('fph-lot-flash');
        setTimeout(() => target.classList.remove('fph-lot-flash'), 1600);
      });

      wrap.querySelectorAll('[data-srv]').forEach((btn) => {
        btn.addEventListener('click', () => {
          monitorState.server = btn.dataset.srv;
          analyzeAndRender();
        });
      });

      const searchEl = wrap.querySelector('[data-role="search"]');
      if (searchEl) {
        searchEl.addEventListener('input', () => {
          const caret = searchEl.selectionStart;
          monitorState.query = searchEl.value;
          analyzeAndRender();
          const nextSearch = wrap.querySelector('[data-role="search"]');
          if (nextSearch) {
            nextSearch.focus();
            try {
              nextSearch.setSelectionRange(caret, caret);
            } catch (_) {}
          }
        });
      }
    };

    if (!existing) {
      table.parentElement?.insertBefore(wrap, table);
      // Re-run when FunPay's native filters change visibility
      const filterForm = document.querySelector('.showcase-filters, .lot-filters');
      if (filterForm && !filterForm.dataset.fphObserved) {
        filterForm.dataset.fphObserved = '1';
        filterForm.addEventListener('input', () => setTimeout(analyzeAndRender, 120));
        filterForm.addEventListener('change', () => setTimeout(analyzeAndRender, 120));
      }
    }

    analyzeAndRender();
  }

  /* ------------------ 2. OfferEdit Profit Calculator ----------------------- */

  function isOfferEditPage() {
    return /^\/(?:en\/)?lots\/offerEdit/i.test(location.pathname);
  }

  function initOfferEditCalculator(settings, showToast) {
    if (!isOfferEditPage()) return;
    if (document.querySelector('.fph-profit-calc')) return;

    const priceInput = document.querySelector('input[name="price"], input.js-price-input');
    if (!priceInput) return;

    const formGroup = priceInput.closest('.form-group') || priceInput.parentElement;
    if (!formGroup) return;

    const defaultMarkup = Number(settings?.stats?.funpayFeePercent ?? 17.1);
    const urlOfferId =
      new URLSearchParams(location.search).get('offer') ||
      document.querySelector('input[name="offer_id"]')?.value ||
      '';
    const hasEnFields = Boolean(
      document.querySelector('[name="fields[summary][en]"], [name="fields[desc][en]"]')
    );

    const box = document.createElement('div');
    box.className = 'fph-profit-calc';
    box.innerHTML = `
      <div class="fph-profit-head">
        <span>💰 Калькулятор и инструменты лота</span>
        <span class="fph-badge">СБП +<span data-role="rateLabel">${defaultMarkup}</span>%</span>
      </div>
      <div class="fph-profit-stats" data-role="stats">Введите цену лота выше.</div>
      <div class="fph-profit-tools">
        <label class="fph-profit-rev">
          <span>Покупатель должен видеть (₽):</span>
          <input type="number" step="1" min="1" class="fph-profit-input" data-role="buyerTarget" placeholder="Напр. 1890">
        </label>
        <button type="button" class="fph-quick-btn fph-barter-primary" data-act="applyTarget">Подставить</button>
        <button type="button" class="fph-quick-btn" data-act="sub" data-delta="1">−1 ₽</button>
        <button type="button" class="fph-quick-btn" data-act="sub" data-delta="5">−5 ₽</button>
        <button type="button" class="fph-quick-btn" data-act="sub" data-delta="10">−10 ₽</button>
      </div>
      <div class="fph-profit-extras">
        ${hasEnFields ? `<button type="button" class="fph-quick-btn" data-act="translate-en" title="Автоматически перевести русские поля (название, описание, сообщение после оплаты) в английскую вкладку">🌐 Перевести лот на EN</button>` : ''}
        ${urlOfferId ? `<button type="button" class="fph-quick-btn" data-act="copy-link" title="Скопировать прямую публичную ссылку на этот лот">🔗 Ссылка на лот (#${esc(urlOfferId)})</button>` : ''}
      </div>
    `;

    formGroup.insertAdjacentElement('afterend', box);

    const rate = 1 + defaultMarkup / 100;
    const statsEl = box.querySelector('[data-role="stats"]');
    const targetInput = box.querySelector('[data-role="buyerTarget"]');

    const setPriceValue = (val) => {
      const clean = Math.max(1, Math.round(val * 100) / 100);
      priceInput.value = String(clean);
      priceInput.dispatchEvent(new Event('input', { bubbles: true }));
      priceInput.dispatchEvent(new Event('change', { bubbles: true }));
      updateStats();
    };

    const updateStats = () => {
      const val = parseFloat(String(priceInput.value || '').replace(',', '.'));
      if (!val || Number.isNaN(val) || val <= 0) {
        statsEl.innerHTML = `<span class="fph-barter-muted">Введите цену — покажу цену для покупателя (СБП) и выдачу.</span>`;
        return;
      }
      const buyerPays = val * rate;
      const feeRub = buyerPays - val;
      statsEl.innerHTML = `Вы получите: <b>${val.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽</b> · Покупатель увидит (СБП): <b>~${buyerPays.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽</b> <small>(наценка ~${Math.round(feeRub)} ₽)</small>`;
    };

    priceInput.addEventListener('input', updateStats);
    priceInput.addEventListener('change', updateStats);

    box.querySelector('[data-act="applyTarget"]')?.addEventListener('click', () => {
      const target = parseFloat(String(targetInput.value || '').replace(',', '.'));
      if (!target || Number.isNaN(target) || target <= 0) {
        showToast?.('Укажите желаемую цену для покупателя.', 'warn');
        return;
      }
      const sellerVal = target / rate;
      setPriceValue(sellerVal);
      showToast?.(`Подставлена цена ${sellerVal.toFixed(2)} ₽ (покупателю ~${target} ₽)`, 'success');
    });

    box.querySelectorAll('[data-act="sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = parseFloat(String(priceInput.value || '').replace(',', '.'));
        if (!cur || Number.isNaN(cur)) return;
        const delta = Number(btn.dataset.delta) || 1;
        setPriceValue(Math.max(1, cur - delta));
      });
    });

    box.querySelector('[data-act="copy-link"]')?.addEventListener('click', async () => {
      if (!urlOfferId) return;
      const buyerUrl = `${location.origin}/lots/offer?id=${encodeURIComponent(urlOfferId)}`;
      try {
        await navigator.clipboard.writeText(buyerUrl);
        showToast?.(`Ссылка скопирована: ${buyerUrl}`, 'success');
      } catch (_) {}
    });

    box.querySelector('[data-act="translate-en"]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const pairs = [
        ['fields[summary][ru]', 'fields[summary][en]'],
        ['fields[desc][ru]', 'fields[desc][en]'],
        ['fields[payment_msg][ru]', 'fields[payment_msg][en]']
      ];
      const jobs = [];
      for (const [ruName, enName] of pairs) {
        const ruEl = document.querySelector(`[name="${ruName}"]`);
        const enEl = document.querySelector(`[name="${enName}"]`);
        const text = (ruEl?.value || '').trim();
        if (ruEl && enEl && text) jobs.push({ text, enEl });
      }
      if (!jobs.length) {
        showToast?.('Сначала заполните русское название или описание лота.', 'warn');
        return;
      }
      btn.disabled = true;
      const prev = btn.textContent;
      btn.textContent = '🌐 Перевожу...';
      let done = 0;
      try {
        for (const job of jobs) {
          const resp = await chrome.runtime.sendMessage({
            type: 'FPH_TRANSLATE',
            text: job.text,
            targetLang: 'en'
          });
          if (resp?.ok && resp.translated) {
            job.enEl.value = resp.translated;
            job.enEl.dispatchEvent(new Event('input', { bubbles: true }));
            job.enEl.dispatchEvent(new Event('change', { bubbles: true }));
            done++;
          }
        }
        if (done > 0) {
          showToast?.(`Переведено полей на EN: ${done} из ${jobs.length}`, 'success');
        } else {
          showToast?.('Не удалось перевести. Проверьте сеть.', 'error');
        }
      } catch (_) {
        showToast?.('Ошибка перевода.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = prev;
      }
    });

    updateStats();
  }

  window.FPHMarketTools = {
    initCompetitorMonitor,
    initOfferEditCalculator
  };
})();
