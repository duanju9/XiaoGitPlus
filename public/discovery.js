// Explicit, device-only preferences. Never change the query or add candidates.
(() => {
  'use strict';
  const key = 'xgit.discovery.v1';
  const limit = 100;
  const scope = '只调整「发现 · 推荐」下一批或刷新时的顺序，不影响搜索。';
  const valid = t => typeof t === 'string' && /^[a-z0-9][a-z0-9-]{0,49}$/.test(t);
  const empty = () => ({v: 1, heat: 0, gap: 0, topics: new Map()});

  function tags(item) {
    const values = Array.isArray(item?.topics) && item.topics.length ? item.topics : [item?.lang];
    const unique = new Set();
    for (const value of values) {
      if (typeof value !== 'string') continue;
      const tag = value.toLowerCase();
      if (valid(tag)) unique.add(tag);
    }
    return [...unique];
  }

  function decode(raw) {
    if (raw === null) return empty();
    if (typeof raw !== 'string' || raw.length > 16384) throw Error();
    const data = JSON.parse(raw);
    if (data?.v !== 1 || Object.keys(data).length !== 4 || ![-1, 0, 1].includes(data.heat) ||
        ![0, 1, 3].includes(data.gap) || !Array.isArray(data.topics) || data.topics.length > limit) throw Error();
    const topics = new Map();
    for (const row of data.topics) {
      if (!Array.isArray(row) || row.length !== 2 || !valid(row[0]) || topics.has(row[0]) ||
          ![-1, 1].includes(row[1])) throw Error();
      topics.set(row[0], row[1]);
    }
    return {...data, topics};
  }

  function node(name, text, cls) {
    const el = document.createElement(name);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function button(text, click) {
    const el = node('button', text);
    el.type = 'button';
    el.onclick = click;
    return el;
  }
  function card(container) {
    container.classList.add('xg2');
    const box = node('section', '', 'xg-card');
    // Do not feed clicks to the app's activity logger or arrows to detail navigation.
    box.onclick = box.onkeydown = e => e.stopPropagation();
    container.replaceChildren(box);
    return box;
  }
  function choices(name, options, current, change) {
    const row = node('div', '', 'xg-actions');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', name);
    for (const [value, label] of options) {
      const on = current === value;
      const b = button(label, () => { if (!on) change(value); });
      b.setAttribute('aria-pressed', String(on));
      row.append(b);
    }
    return row;
  }

  function create({storage, toast = () => {}, stopped = () => false, enabled = () => false, refresh = () => {}}) {
    let raw, data, detail, panel, available = [], selected;
    const active = () => !stopped() && enabled() === true;
    const unreadable = '无法读取本机推荐微调，已暂停使用和写入，原数据未改动。';

    function current() {
      if (!active()) return null;
      if (data === undefined) {
        try {
          raw = storage.getItem(key);
          data = decode(raw);
        } catch { data = null; }
      }
      return data;
    }

    function adjust(item) {
      const prefs = current();
      if (!prefs) return 0;
      // One saved repo gives its main topic about 61 points at the default weight.
      // Opposite votes cancel; tag-heavy projects cannot stack the bonus.
      let votes = 0;
      if (prefs.topics.size) for (const tag of tags(item)) votes += prefs.topics.get(tag) || 0;
      const stars = item?.stars;
      const heat = prefs.heat && Number.isSafeInteger(stars) && stars >= 0
        ? prefs.heat * Math.min(24, 8 * Math.log10(1 + stars) - 24) : 0;
      return Math.sign(votes) * 60 + heat;
    }

    function order(items) {
      const out = items.slice();
      const gap = current()?.gap;
      if (!gap) return out;
      // Only promote nearby alternatives. Keep the first satisfactory candidate,
      // or the least recently shown author if there are too few distinct authors.
      const owner = item => typeof item?.id === 'string' ? item.id.split('/', 1)[0].toLowerCase() : '';
      const last = new Map();
      for (let i = 0; i < out.length; i++) {
        const first = owner(out[i]);
        if (!first) continue;
        let pick = i, seen = last.get(first) ?? -Infinity;
        for (let j = i + 1; seen >= i - gap && j < out.length && j <= i + 2 * gap + 1; j++) {
          const name = owner(out[j]);
          if (!name) continue;
          const previous = last.get(name) ?? -Infinity;
          if (previous < seen) { pick = j; seen = previous; }
        }
        const chosen = out[pick];
        if (pick !== i) {
          out.copyWithin(i + 1, i, pick);
          out[i] = chosen;
        }
        last.set(owner(chosen), i);
      }
      return out;
    }

    function redraw() {
      if (detail) showDetail();
      if (panel) showSettings();
    }
    window.addEventListener('storage', event => {
      if (stopped() || (event.key !== key && event.key !== null)) return;
      data = undefined;
      redraw();
    });

    function save(from, patch) {
      if (!from || from !== current()) return;
      const next = {...from, ...patch};
      const encoded = next.heat || next.gap || next.topics.size
        ? JSON.stringify({...next, topics: [...next.topics]}) : null;
      if (raw === encoded) return;
      try {
        if (storage.getItem(key) !== raw) {
          data = undefined;
          redraw();
          return toast('另一页面已修改推荐微调，请核对后重试');
        }
        if (encoded === null) storage.removeItem(key);
        else storage.setItem(key, encoded);
      } catch { return toast('未保存，请检查本机存储空间或权限'); }
      raw = encoded;
      data = next;
      redraw();
      refresh();
      toast('已保存到本机，下一批或刷新后生效');
    }

    function vote(from, tag, value) {
      if (!active()) return;
      const topics = new Map(from.topics);
      topics.delete(tag);
      if (value) topics.set(tag, value);
      if (topics.size > limit) return toast(`最多调整 ${limit} 个主题，请先在设置中撤销一些偏好`);
      save(from, {topics});
    }
    const caption = (tag, value) => '#' + tag + (value ? (value > 0 ? ' · 多看' : ' · 少看') : '');
    function controls(container, item) {
      detail = container;
      available = active() ? tags(item) : [];
      selected = available[0];
      showDetail();
    }
    function showDetail() {
      if (!active() || !available.length) return detail.replaceChildren();
      const box = card(detail), prefs = current();
      if (!prefs) return box.append(node('small', unreadable));
      const label = node('label', '调整推荐主题');
      const select = node('select');
      select.setAttribute('aria-label', '调整推荐主题');
      for (const tag of available) {
        const option = node('option', caption(tag, prefs.topics.get(tag)));
        option.value = tag;
        select.append(option);
      }
      select.value = selected;
      label.append(select);
      const actions = node('div');
      function showVote() {
        const tag = select.value;
        if (!available.includes(tag)) return;
        selected = tag;
        const value = prefs.topics.get(tag);
        const row = choices('#' + tag, [[1, '多看'], [-1, '少看']], value, n => vote(prefs, tag, n));
        if (value) row.append(button('撤销', () => vote(prefs, tag, 0)));
        actions.replaceChildren(row);
      }
      select.onchange = showVote;
      showVote();
      box.append(label, actions, node('small', scope));
    }

    function settings(container) {
      panel = container;
      showSettings();
    }
    function showSettings() {
      const box = card(panel);
      box.append(node('h3', '推荐微调'));
      if (!active()) return box.append(node('small', '个性化推荐已关闭。开启后可调整，关闭期间不使用这些偏好。'));
      const prefs = current();
      if (!prefs) return box.append(node('small', unreadable));
      box.append(node('small', scope + '点选即保存，仅存本机，不发送给 AI。'),
        node('h4', 'Star 偏好'),
        choices('Star 偏好', [[-1, '偏小众'], [0, '不调整'], [1, '偏热门']], prefs.heat, heat => save(prefs, {heat})),
        node('small', '按项目的 Star 数微调排序，不会隐藏项目。'),
        node('h4', '作者多样性'),
        choices('作者多样性', [[0, '不调整'], [1, '适度'], [3, '更分散']], prefs.gap, gap => save(prefs, {gap})),
        node('small', '只在同批相近位置中挑选。适度：尽量错开相邻作者；更分散：尽量避开前 3 项的作者。'),
        node('h4', '主题偏好 · ' + prefs.topics.size));
      if (!prefs.topics.size) box.append(node('small', '在项目详情中选择主题，点「多看」或「少看」。'));
      for (const [tag, value] of [...prefs.topics].reverse()) {
        const row = node('div', '', 'xg-actions');
        const undo = button('撤销', () => vote(prefs, tag, 0));
        undo.setAttribute('aria-label', '撤销 #' + tag);
        row.append(node('span', caption(tag, value)), undo);
        box.append(row);
      }
      if (!prefs.heat && !prefs.gap && !prefs.topics.size) return;
      const actions = node('div', '', 'xg-actions');
      const reset = button('清空推荐微调', () => {
        actions.replaceChildren(node('small', '清空这里的全部微调？原兴趣画像和收藏不变。'),
          button('取消', () => actions.replaceChildren(reset)), button('确认清空', () => save(prefs, empty())));
      });
      actions.append(reset);
      box.append(actions);
    }

    // Full account erasure also runs while stopped, including for unreadable data.
    function clear() {
      storage.removeItem(key);
      raw = null;
      data = empty();
      redraw();
    }
    return {adjust, order, controls, settings, clear};
  }
  window.xgitDiscovery = Object.freeze({create});
})();
