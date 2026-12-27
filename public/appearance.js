(() => {
  'use strict';

  const key = 'xgit.appearance.v1';
  const choices = [
    ['theme', '主题', [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']]],
    ['layout', '卡片布局', [['normal', '普通'], ['compact', '紧凑'], ['list', '列表']]],
    ['size', '阅读字号', [[14, '14 px'], [16, '16 px'], [18, '18 px'], [20, '20 px']]],
  ];
  function preferences(saved) {
    const result = {theme: 'system', layout: 'normal', size: 16};
    for (const [field, , values] of choices) {
      if (values.some(([value]) => value === saved?.[field])) result[field] = saved[field];
    }
    return result;
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  // Read only the requested language; an immersive translation can also include
  // a second, hidden copy of the original links. Never clone a heading or image.
  function title(heading, mode) {
    const en = heading.querySelector('.xbi-en');
    const zh = heading.querySelector('.xbi-zh');
    const text = zh && mode !== 'original'
      ? Array.from(zh.childNodes, n => n.classList?.contains('xbi-links') ? '' : n.textContent).join('')
      : (en || heading).textContent;
    return (text.trim() || heading.querySelector('img[alt]')?.alt || '无标题')
      .replace(/[\p{Cf}\s]+/gu, ' ').trim().slice(0, 120);
  }

  function navigation(bar, scroll, copy) {
    const nav = el('div', 'xga-nav');
    const headings = [...copy.querySelectorAll('.xg-md :is(h1,h2,h3,h4,h5,h6)')]
      .filter(h => !h.closest('pre,code,kbd'));
    if (headings.length) {
      // Native picker: no floating layer over the document, or competing back
      // handler. Page large outlines to bound the number of native menu items.
      const toc = el('select', 'xga-toc');
      toc.setAttribute('aria-label', '标题目录');
      const pageSize = 100;
      let start = 0;
      function labels() {
        const mode = scroll.dataset.xbi || 'original';
        for (const option of toc.querySelectorAll('option[data-index]')) {
          const i = Number(option.dataset.index), h = headings[i];
          const indent = '\u3000'.repeat(Number(h.tagName[1]) - 1);
          const label = `${indent}${i + 1}. ${title(h, mode)}`;
          if (option.textContent !== label) option.textContent = label;
        }
      }
      function page() {
        const end = Math.min(start + pageSize, headings.length);
        toc.replaceChildren(new Option('目录', ''));
        if (start) toc.add(new Option('‹ 上一页', 'prev'));
        for (let i = start; i < end; i++) {
          const option = new Option('', String(i + 1));
          option.dataset.index = String(i);
          toc.add(option);
        }
        if (end < headings.length) toc.add(new Option(`下一页 › 共 ${headings.length} 节`, 'next'));
        labels();
      }
      page();
      // Translation is asynchronous. Refresh on demand, not on each paragraph.
      toc.onfocus = toc.onpointerdown = toc.onkeydown = labels;
      toc.onchange = () => {
        const value = toc.value;
        toc.selectedIndex = 0;
        if (value === 'next' || value === 'prev') {
          start += value === 'next' ? pageSize : -pageSize;
          page();
          return;
        }
        const heading = headings[Number(value) - 1];
        if (!heading || !scroll.contains(heading)) return;
        for (let n = heading.parentElement; n && n !== copy; n = n.parentElement) {
          if (n.tagName === 'DETAILS') n.open = true;
        }
        scroll.scrollTop += heading.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12;
      };
      nav.append(toc);
    }
    const top = el('button', 'xga-top', '↑');
    top.type = 'button';
    top.setAttribute('aria-label', '返回顶部');
    top.title = '返回顶部';
    top.onclick = () => { scroll.scrollTop = 0; };
    nav.append(top);
    bar.insertBefore(nav, bar.lastElementChild);
  }

  function watchReaders(stopped) {
    // Both dialogs are created lazily and can restore a parked page. Watch only
    // direct child changes on the dialog and the async document slot, never the
    // feed, Markdown subtree, translated paragraphs, code viewer or AI output.
    const watched = new WeakSet();
    function watch(dialog) {
      if (!dialog.matches?.('dialog#xgit-reader,dialog#bookshelf-dialog') || watched.has(dialog)) return;
      watched.add(dialog);
      const shelf = dialog.id === 'bookshelf-dialog';
      const load = new MutationObserver(refresh);
      function refresh() {
        load.disconnect();
        if (!dialog.open || stopped()) return;
        const bar = dialog.querySelector(shelf ? '.xb-bar' : '.xr-bar');
        const scroll = dialog.querySelector(shelf ? '.xb-scroll' : '.xr-scroll');
        if (!bar || !scroll) return;
        bar.querySelector('.xga-nav')?.remove();
        // README is in a card; Markdown files use the code browser's group.
        const slot = shelf ? scroll : scroll.querySelector('.xr-content > .xr-tabs ~ .xr-group') ||
          scroll.querySelector('.xr-content > .xr-tabs ~ .xr-card');
        if (!slot) return;
        load.observe(slot, {childList: true});
        const copy = slot.querySelector(shelf ? ':scope > .xb-copy' : ':scope > .xr-copy, :scope > .xr-card > .xr-copy');
        if (copy) navigation(bar, scroll, copy);
      }
      new MutationObserver(refresh).observe(dialog, {childList: true, attributeFilter: ['open']});
      refresh();
    }
    document.querySelectorAll('body > dialog').forEach(watch);
    new MutationObserver(records => {
      for (const record of records) record.addedNodes.forEach(watch);
    }).observe(document.body, {childList: true});
  }

  function create({storage, toast, stopped = () => false}) {
    let saved;
    try { saved = JSON.parse(storage.getItem ? storage.getItem(key) : storage[key] || 'null'); }
    catch { /* Invalid or unavailable storage: use defaults without writing. */ }
    let prefs = preferences(saved);
    const root = document.documentElement;
    const system = window.matchMedia?.('(prefers-color-scheme: dark)');
    function apply() {
      root.dataset.xgTheme = prefs.theme === 'system' ? (system?.matches ? 'dark' : 'light') : prefs.theme;
      root.dataset.xgLayout = prefs.layout;
      root.style.setProperty('--xg-reader-size', `${prefs.size}px`);
    }
    function changed() {
      if (prefs.theme === 'system' && !stopped()) apply();
    }
    if (system?.addEventListener) system.addEventListener('change', changed);
    else system?.addListener?.(changed);
    apply();
    watchReaders(stopped);

    function settings(container) {
      container.classList.add('xg2', 'xga-settings');
      container.replaceChildren(el('h3', '', '外观与阅读'));
      for (const [field, label, values] of choices) {
        const group = el('div', 'xga-row');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', label);
        group.append(el('span', '', label));
        const options = el('div', 'xga-options');
        for (const [value, text] of values) {
          const button = el('button', '', text);
          button.type = 'button';
          button.setAttribute('data-xga-' + field, value);
          button.setAttribute('aria-pressed', String(value === prefs[field]));
          button.onclick = event => {
            event.stopPropagation();
            if (stopped() || !button.isConnected || prefs[field] === value) return;
            prefs[field] = value;
            for (const b of options.children) b.setAttribute('aria-pressed', String(b === button));
            apply();
            try {
              const data = JSON.stringify(prefs);
              if (storage.setItem) storage.setItem(key, data);
              else storage[key] = data;
            } catch { toast?.('外观仅本次生效，未能保存到本机'); }
          };
          options.append(button);
        }
        group.append(options);
        container.append(group);
      }
      container.append(el('div', 'xga-sample', '字号预览 · README 与离线读物正文'));
    }
    function clear() {
      // Called after the host stops accepting writes. Let erase failures reach it.
      if (storage.removeItem) storage.removeItem(key);
      else delete storage[key];
      prefs = preferences();
      apply();
      document.querySelectorAll('.xga-settings').forEach(settings);
    }
    return Object.freeze({settings, clear});
  }
  window.xgitAppearance = Object.freeze({create});
})();
