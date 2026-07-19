const state = {
  items: [],
  filtered: [],
  activeType: 'all',
  activeProject: 'all',
  query: '',
  selectedId: null,
};

const el = {
  list: document.getElementById('list'),
  detail: document.getElementById('detail'),
  search: document.getElementById('search'),
  typeFilter: document.getElementById('type-filter'),
  projectFilter: document.getElementById('project-filter'),
  count: document.getElementById('count'),
};

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Minimal markdown renderer covering the subset memory files actually use:
// headers, bold, inline code, unordered lists, paragraphs, [[wiki links]]
// and regular [text](url) links.
function renderMarkdown(body) {
  const lines = body.split(/\r?\n/);
  let html = '';
  let inList = false;

  const closeList = () => {
    if (inList) {
      html += '</ul>';
      inList = false;
    }
  };

  const inline = (text) => {
    let t = escapeHtml(text);
    t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/`(.+?)`/g, '<code>$1</code>');
    t = t.replace(/\[\[([^\]]+)\]\]/g, '<a href="#" class="wikilink" data-name="$1">$1</a>');
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return t;
  };

  for (const line of lines) {
    if (!line.trim()) {
      closeList();
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      const level = h[1].length;
      html += `<h${level}>${inline(h[2])}</h${level}>`;
      continue;
    }
    const li = line.match(/^[-*]\s+(.*)$/);
    if (li) {
      if (!inList) {
        html += '<ul>';
        inList = true;
      }
      html += `<li>${inline(li[1])}</li>`;
      continue;
    }
    closeList();
    html += `<p>${inline(line)}</p>`;
  }
  closeList();
  return html;
}

function projectOptions(items) {
  const seen = new Map();
  for (const it of items) {
    seen.set(it.project.encoded, it.project.label);
  }
  return [...seen.entries()];
}

function applyFilters() {
  const q = state.query.trim().toLowerCase();
  state.filtered = state.items.filter((it) => {
    if (state.activeType !== 'all' && it.type !== state.activeType) return false;
    if (state.activeProject !== 'all' && it.project.encoded !== state.activeProject) return false;
    if (!q) return true;
    return (
      it.name.toLowerCase().includes(q) ||
      it.description.toLowerCase().includes(q) ||
      it.body.toLowerCase().includes(q)
    );
  });
  renderList();
}

function renderList() {
  el.count.textContent = `${state.filtered.length} / ${state.items.length}`;
  el.list.innerHTML = '';
  for (const it of state.filtered) {
    const row = document.createElement('button');
    row.className = 'item' + (it.id === state.selectedId ? ' active' : '');
    row.innerHTML = `
      <span class="badge badge-${it.type}">${it.type}</span>
      <div class="item-body">
        <div class="item-name">${escapeHtml(it.name)}</div>
        <div class="item-desc">${escapeHtml(it.description)}</div>
        <div class="item-project">${escapeHtml(it.project.label)}</div>
      </div>
    `;
    row.addEventListener('click', () => selectItem(it.id));
    el.list.appendChild(row);
  }
}

function findByName(name, preferProject) {
  const candidates = state.items.filter((it) => it.name === name);
  if (candidates.length === 0) return null;
  if (preferProject) {
    const same = candidates.find((it) => it.project.encoded === preferProject);
    if (same) return same;
  }
  return candidates[0];
}

function selectItem(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it) return;
  state.selectedId = id;
  renderList();

  el.detail.innerHTML = `
    <div class="detail-header">
      <span class="badge badge-${it.type}">${it.type}</span>
      <h2>${escapeHtml(it.name)}</h2>
      <div class="detail-meta">
        <span>${escapeHtml(it.project.label)}</span>
        <span>${escapeHtml(it.file)}</span>
        <span>${new Date(it.mtime).toLocaleString()}</span>
      </div>
    </div>
    <div class="detail-body">${renderMarkdown(it.body)}</div>
  `;

  el.detail.querySelectorAll('a.wikilink').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = findByName(a.dataset.name, it.project.encoded);
      if (target) {
        state.query = '';
        el.search.value = '';
        state.activeType = 'all';
        state.activeProject = 'all';
        el.typeFilter.value = 'all';
        el.projectFilter.value = 'all';
        applyFilters();
        selectItem(target.id);
      } else {
        a.classList.add('broken');
        a.title = 'Not found';
      }
    });
  });
}

async function init() {
  const res = await fetch('/api/memories');
  state.items = await res.json();

  for (const [encoded, label] of projectOptions(state.items)) {
    const opt = document.createElement('option');
    opt.value = encoded;
    opt.textContent = label;
    el.projectFilter.appendChild(opt);
  }

  el.search.addEventListener('input', (e) => {
    state.query = e.target.value;
    applyFilters();
  });
  el.typeFilter.addEventListener('change', (e) => {
    state.activeType = e.target.value;
    applyFilters();
  });
  el.projectFilter.addEventListener('change', (e) => {
    state.activeProject = e.target.value;
    applyFilters();
  });

  applyFilters();
  if (state.filtered.length > 0) selectItem(state.filtered[0].id);
}

init();
