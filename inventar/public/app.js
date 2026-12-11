// Q Apartments Inventar Checklist
const api = new APIClient(API_URL);

let currentUser = null;
let catalog = [];
let sections = [];
let meta = {};
let apartmentData = {};
let currentApartment = null;

const STATUS_OK = 'ok';
const STATUS_MISSING = 'missing';
const STATUS_WRONG = 'wrong_qty';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function updateSyncIndicator(busy) {
  const el = document.getElementById('syncIndicator');
  if (!el) return;
  el.textContent = busy ? 'Synkroniserer…' : '';
}

async function initApp() {
  try {
    if (api.token) {
      try {
        await loadAll();
        showLoggedIn();
      } catch (err) {
        console.warn('Token invalid, showing login', err);
        api.setToken(null);
        showLogin();
      }
    } else {
      showLogin();
    }
  } finally {
    document.getElementById('loadingView').style.display = 'none';
  }
}

function showLogin() {
  document.getElementById('loginView').style.display = 'block';
  document.getElementById('mainHeader').style.display = 'none';
  hideContentViews();
}

function hideContentViews() {
  ['apartmentView', 'adminView', 'apartmentsListView', 'overviewView'].forEach(id => {
    document.getElementById(id).classList.remove('active');
  });
  setWideLayout(false);
}

function showLoggedIn() {
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('mainHeader').style.display = 'block';
  document.getElementById('currentUser').textContent = currentUser || '';
  const note = document.getElementById('templateNote');
  if (note) {
    note.textContent = meta.templateLabel
      || 'Skabelon: 2 sov (Følager) — bruges til alle lejligheder';
  }
  populateSectionSelect();
}

async function login() {
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const btn = document.getElementById('loginBtn');
  if (!username || !password) {
    alert('Indtast brugernavn og adgangskode');
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Logger ind…';
  try {
    const data = await api.login(username, password);
    currentUser = data.username;
    await loadAll();
    showLoggedIn();
  } catch (error) {
    alert('Login fejlede: ' + error.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Log ind';
  }
}

function logout() {
  api.setToken(null);
  currentUser = null;
  catalog = [];
  sections = [];
  apartmentData = {};
  showLogin();
}

async function loadAll() {
  updateSyncIndicator(true);
  const config = await api.getConfig();
  catalog = Array.isArray(config.catalog) ? config.catalog : [];
  sections = Array.isArray(config.sections) ? config.sections : [];
  meta = config.meta || {};
  if (api.token) {
    // recover username from JWT payload (no verify needed client-side for display)
    try {
      const payload = JSON.parse(atob(api.token.split('.')[1]));
      currentUser = payload.username || currentUser;
    } catch (_) { /* ignore */ }
  }
  await loadApartments();
  updateSyncIndicator(false);
}

async function loadApartments() {
  const rows = await api.getApartments();
  apartmentData = {};
  rows.forEach(apt => {
    apartmentData[apt.number] = {
      section: apt.section || '',
      items: apt.items || {},
      comments: apt.comments || '',
      last_modified: apt.last_modified,
      last_modified_by: apt.last_modified_by
    };
  });
}

function populateSectionSelect() {
  const select = document.getElementById('sectionSelect');
  const current = select.value;
  select.innerHTML = '';
  const blank = document.createElement('option');
  blank.value = '';
  blank.textContent = 'Vælg lokation/opgang';
  select.appendChild(blank);
  sections.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    select.appendChild(opt);
  });
  if ([...select.options].some(o => o.value === current)) select.value = current;
}

function setWideLayout(enabled) {
  const container = document.getElementById('appContainer');
  if (container) container.classList.toggle('wide', !!enabled);
}

function hideAllViews() {
  document.getElementById('mainHeader').style.display = 'none';
  hideContentViews();
}

function showHome() {
  hideAllViews();
  document.getElementById('mainHeader').style.display = 'block';
  populateSectionSelect();
}

function formatDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString('da-DK', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit'
  });
}

function getLocationLabel(section) {
  return section && String(section).trim() ? String(section).trim() : 'Ikke tildelt';
}

function ensureApartment(number) {
  if (!apartmentData[number]) {
    apartmentData[number] = {
      section: document.getElementById('sectionSelect').value || '',
      items: {},
      comments: '',
      last_modified: null,
      last_modified_by: null
    };
  }
  return apartmentData[number];
}

function getItemState(aptData, itemId) {
  const raw = (aptData.items && aptData.items[itemId]) || {};
  return {
    status: raw.status || null,
    actualQty: raw.actualQty == null ? '' : raw.actualQty,
    comment: raw.comment || ''
  };
}

function getApartmentProgress(aptData) {
  const total = catalog.length || 0;
  let checked = 0;
  let ok = 0;
  let missing = 0;
  let wrong = 0;
  const issues = [];

  catalog.forEach(item => {
    const state = getItemState(aptData, item.id);
    if (state.status) {
      checked += 1;
      if (state.status === STATUS_OK) ok += 1;
      if (state.status === STATUS_MISSING) {
        missing += 1;
        issues.push(item.name);
      }
      if (state.status === STATUS_WRONG) {
        wrong += 1;
        issues.push(`${item.name} (antal)`);
      }
    }
  });

  const percentage = total ? Math.round((checked / total) * 100) : 0;
  let status = 'empty';
  if (total > 0 && checked === total) status = 'complete';
  else if (checked > 0) status = 'partial';

  return { total, checked, ok, missing, wrong, issues, percentage, status };
}

async function goToApartment() {
  const input = document.getElementById('apartmentInput');
  const apartmentNum = input.value.trim();
  if (!apartmentNum) {
    alert('Indtast lejlighedsnummer');
    return;
  }
  currentApartment = apartmentNum;
  const apt = ensureApartment(apartmentNum);
  if (!apt.section) {
    apt.section = document.getElementById('sectionSelect').value || '';
  }
  if (!apartmentData[apartmentNum].last_modified) {
    try {
      await api.saveApartment(apartmentNum, {
        section: apt.section,
        items: apt.items || {},
        comments: apt.comments || ''
      });
      await loadApartments();
    } catch (error) {
      console.error(error);
      alert('Kunne ikke oprette lejlighed: ' + error.message);
      return;
    }
  }
  showApartment();
}

function showApartment() {
  hideAllViews();
  document.getElementById('apartmentView').classList.add('active');
  const aptData = apartmentData[currentApartment];
  document.getElementById('apartmentNumber').textContent = `Lejl. ${currentApartment}`;
  document.getElementById('apartmentSection').textContent = aptData.section
    ? `Lokation: ${aptData.section}`
    : 'Ingen lokation';
  document.getElementById('apartmentMeta').textContent = aptData.last_modified_by
    ? `Sidst ændret af ${aptData.last_modified_by} · ${formatDate(aptData.last_modified)}`
    : 'Ikke gemt endnu';
  document.getElementById('apartmentComments').value = aptData.comments || '';
  populateCategoryFilter();
  renderChecklist();
}

function populateCategoryFilter() {
  const select = document.getElementById('categoryFilter');
  const current = select.value;
  const cats = [];
  catalog.forEach(item => {
    if (item.category && !cats.includes(item.category)) cats.push(item.category);
  });
  select.innerHTML = '';
  const all = document.createElement('option');
  all.value = '';
  all.textContent = 'Alle kategorier';
  select.appendChild(all);
  cats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    select.appendChild(opt);
  });
  if ([...select.options].some(o => o.value === current)) select.value = current;
}

function renderChecklist() {
  const root = document.getElementById('checklistRoot');
  root.innerHTML = '';
  const aptData = apartmentData[currentApartment];
  const catFilter = document.getElementById('categoryFilter')?.value || '';
  const statusFilter = document.getElementById('itemStatusFilter')?.value || '';

  let lastCategory = null;
  let visible = 0;

  catalog.forEach(item => {
    const state = getItemState(aptData, item.id);
    if (catFilter && item.category !== catFilter) return;
    if (statusFilter === 'unchecked' && state.status) return;
    if (statusFilter && statusFilter !== 'unchecked' && state.status !== statusFilter) return;

    if (item.category !== lastCategory) {
      lastCategory = item.category;
      const h = document.createElement('div');
      h.className = 'inventar-category';
      h.textContent = item.category || 'Andet';
      root.appendChild(h);
    }

    visible += 1;
    const card = document.createElement('div');
    card.className = 'inventar-item' + (state.status ? ` status-${state.status}` : '');
    card.dataset.itemId = item.id;

    const top = document.createElement('div');
    top.className = 'inventar-item-top';
    const left = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'inventar-item-name';
    name.textContent = item.name;
    const metaLine = document.createElement('div');
    metaLine.className = 'inventar-item-meta';
    metaLine.textContent = `Forventet: ${item.expectedQty} ${item.unit || ''}`.trim();
    left.appendChild(name);
    left.appendChild(metaLine);
    top.appendChild(left);
    card.appendChild(top);

    const row = document.createElement('div');
    row.className = 'inventar-status-row';
    [
      { key: STATUS_OK, label: 'OK', cls: 'active-ok' },
      { key: STATUS_MISSING, label: 'Mangler', cls: 'active-missing' },
      { key: STATUS_WRONG, label: 'Forkert antal', cls: 'active-wrong_qty' }
    ].forEach(btnDef => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = btnDef.label;
      if (state.status === btnDef.key) btn.classList.add(btnDef.cls);
      btn.onclick = () => setItemStatus(item.id, btnDef.key);
      row.appendChild(btn);
    });
    card.appendChild(row);

    const extra = document.createElement('div');
    extra.className = 'inventar-extra' + (state.status === STATUS_WRONG || state.comment ? ' visible' : '');
    if (state.status === STATUS_WRONG) {
      const qty = document.createElement('input');
      qty.type = 'number';
      qty.min = '0';
      qty.placeholder = `Faktisk antal (forventet ${item.expectedQty})`;
      qty.value = state.actualQty;
      qty.oninput = (e) => {
        ensureItemRecord(item.id).actualQty = e.target.value === '' ? null : Number(e.target.value);
      };
      extra.appendChild(qty);
    }
    const comment = document.createElement('textarea');
    comment.rows = 2;
    comment.placeholder = 'Kommentar (valgfri)…';
    comment.value = state.comment;
    comment.oninput = (e) => {
      ensureItemRecord(item.id).comment = e.target.value;
      // keep extra visible if comment typed while OK/missing
      extra.classList.add('visible');
    };
    extra.appendChild(comment);
    card.appendChild(extra);

    root.appendChild(card);
  });

  if (visible === 0) {
    root.textContent = 'Ingen poster matcher filtrene.';
  }

  const progress = getApartmentProgress(aptData);
  document.getElementById('progressText').textContent =
    `${progress.checked}/${progress.total} tjekket · OK ${progress.ok} · Mangler ${progress.missing} · Forkert antal ${progress.wrong}`;
}

function ensureItemRecord(itemId) {
  const apt = apartmentData[currentApartment];
  if (!apt.items) apt.items = {};
  if (!apt.items[itemId]) apt.items[itemId] = { status: null, actualQty: null, comment: '' };
  return apt.items[itemId];
}

function setItemStatus(itemId, status) {
  const rec = ensureItemRecord(itemId);
  if (rec.status === status) {
    rec.status = null;
  } else {
    rec.status = status;
  }
  if (rec.status !== STATUS_WRONG) {
    // keep actualQty if user already typed, but UI hides it
  }
  renderChecklist();
}

async function saveApartment() {
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Gemmer…';
  updateSyncIndicator(true);
  const aptData = apartmentData[currentApartment];
  aptData.comments = document.getElementById('apartmentComments').value;
  try {
    await api.saveApartment(currentApartment, {
      section: aptData.section,
      items: aptData.items || {},
      comments: aptData.comments
    });
    await loadApartments();
    const updated = apartmentData[currentApartment];
    document.getElementById('apartmentMeta').textContent =
      `Sidst ændret af ${updated.last_modified_by} · ${formatDate(updated.last_modified)}`;
    saveBtn.textContent = 'Gemt';
    setTimeout(() => {
      saveBtn.textContent = 'Gem ændringer';
      saveBtn.disabled = false;
    }, 1500);
  } catch (error) {
    alert('Fejl ved gem: ' + error.message);
    saveBtn.textContent = 'Gem ændringer';
    saveBtn.disabled = false;
  }
  updateSyncIndicator(false);
}

function showApartmentsList() {
  hideAllViews();
  document.getElementById('apartmentsListView').classList.add('active');
  renderApartmentsList();
}

function renderApartmentsList() {
  const list = document.getElementById('apartmentsList');
  list.innerHTML = '';
  const sorted = sortApartmentNumbers(Object.keys(apartmentData));
  if (sorted.length === 0) {
    list.textContent = 'Ingen lejligheder endnu';
    return;
  }
  sorted.forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const progress = getApartmentProgress(aptData);
    let statusClass = '';
    if (progress.status === 'complete') statusClass = 'complete';
    else if (progress.status === 'partial') statusClass = 'partial';

    const card = document.createElement('div');
    card.className = `apartment-card ${statusClass}`;
    card.onclick = () => { currentApartment = aptNum; showApartment(); };

    const header = document.createElement('div');
    header.className = 'apartment-card-header';
    const number = document.createElement('div');
    number.className = 'apartment-card-number';
    number.textContent = `Lejl. ${aptNum}`;
    const prog = document.createElement('div');
    prog.className = 'apartment-card-progress';
    prog.textContent = `${progress.checked}/${progress.total} (${progress.percentage}%)`;
    header.appendChild(number);
    header.appendChild(prog);

    const metaEl = document.createElement('div');
    metaEl.className = 'apartment-card-meta';
    metaEl.textContent = `${getLocationLabel(aptData.section)} · mangler ${progress.missing}, forkert ${progress.wrong}`;

    card.appendChild(header);
    card.appendChild(metaEl);
    list.appendChild(card);
  });
}

async function showOverview() {
  hideAllViews();
  setWideLayout(true);
  document.getElementById('overviewView').classList.add('active');
  await loadApartments();
  populateOverviewLocationFilter();
  renderOverview();
}

async function refreshOverview() {
  await loadApartments();
  populateOverviewLocationFilter();
  renderOverview();
}

function populateOverviewLocationFilter() {
  const select = document.getElementById('overviewLocationFilter');
  if (!select) return;
  const current = select.value;
  const locations = new Set();
  Object.values(apartmentData).forEach(apt => locations.add(getLocationLabel(apt.section)));
  sections.forEach(s => locations.add(getLocationLabel(s)));
  const sorted = Array.from(locations).sort((a, b) => {
    if (a === 'Ikke tildelt') return 1;
    if (b === 'Ikke tildelt') return -1;
    return a.localeCompare(b, 'da');
  });
  select.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'Alle lokationer / opgang';
  select.appendChild(allOpt);
  sorted.forEach(loc => {
    const opt = document.createElement('option');
    opt.value = loc;
    opt.textContent = loc;
    select.appendChild(opt);
  });
  if ([...select.options].some(o => o.value === current)) select.value = current;
}

function renderOverview() {
  const tbody = document.getElementById('overviewTableBody');
  const empty = document.getElementById('overviewEmpty');
  const statsEl = document.getElementById('overviewStats');
  if (!tbody || !statsEl) return;

  const locationFilter = document.getElementById('overviewLocationFilter')?.value || '';
  const statusFilter = document.getElementById('overviewStatusFilter')?.value || '';
  const commentsOnly = document.getElementById('overviewCommentsOnly')?.checked;
  const search = (document.getElementById('overviewSearch')?.value || '').trim().toLowerCase();

  const sortedApartments = sortApartmentNumbers(Object.keys(apartmentData));
  let total = 0, complete = 0, incomplete = 0, withComments = 0, withIssues = 0;

  sortedApartments.forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const progress = getApartmentProgress(aptData);
    total += 1;
    if (progress.status === 'complete') complete += 1;
    else incomplete += 1;
    if ((aptData.comments || '').trim()) withComments += 1;
    if (progress.missing + progress.wrong > 0) withIssues += 1;
  });

  statsEl.innerHTML = '';
  [
    { label: 'Lejligheder', value: total, cls: '' },
    { label: 'Færdige', value: complete, cls: 'complete' },
    { label: 'Ufuldstændige', value: incomplete, cls: 'partial' },
    { label: 'Med afvigelser', value: withIssues, cls: 'issues' }
  ].forEach(stat => {
    const div = document.createElement('div');
    div.className = `overview-stat ${stat.cls}`.trim();
    const label = document.createElement('div');
    label.className = 'overview-stat-label';
    label.textContent = stat.label;
    const value = document.createElement('div');
    value.className = 'overview-stat-value';
    value.textContent = String(stat.value);
    div.appendChild(label);
    div.appendChild(value);
    statsEl.appendChild(div);
  });

  tbody.innerHTML = '';
  let visible = 0;

  sortedApartments.forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const location = getLocationLabel(aptData.section);
    const progress = getApartmentProgress(aptData);
    const hasComments = !!(aptData.comments || '').trim();
    const hasIssues = progress.missing + progress.wrong > 0;

    if (locationFilter && location !== locationFilter) return;
    if (statusFilter === 'incomplete' && progress.status === 'complete') return;
    if (statusFilter === 'complete' && progress.status !== 'complete') return;
    if (statusFilter === 'empty' && progress.status !== 'empty') return;
    if (statusFilter === 'issues' && !hasIssues) return;
    if (commentsOnly && !hasComments) return;
    if (search && !String(aptNum).toLowerCase().includes(search)) return;

    visible += 1;
    const tr = document.createElement('tr');
    tr.className = progress.status;
    tr.onclick = () => { currentApartment = aptNum; showApartment(); };

    const aptTd = document.createElement('td');
    const aptSpan = document.createElement('div');
    aptSpan.className = 'overview-apt';
    aptSpan.textContent = aptNum;
    aptTd.appendChild(aptSpan);

    const locTd = document.createElement('td');
    locTd.textContent = location;

    const progTd = document.createElement('td');
    progTd.className = 'overview-progress-cell';
    const bar = document.createElement('div');
    bar.className = 'overview-progress-bar';
    const fill = document.createElement('div');
    fill.className = `overview-progress-fill ${progress.status}`;
    fill.style.width = `${progress.percentage}%`;
    bar.appendChild(fill);
    const progText = document.createElement('div');
    progText.className = 'overview-progress-text';
    progText.textContent = `${progress.checked}/${progress.total} (${progress.percentage}%)`;
    progTd.appendChild(bar);
    progTd.appendChild(progText);

    const issueTd = document.createElement('td');
    const issueDiv = document.createElement('div');
    issueDiv.className = 'missing-devices';
    if (!hasIssues) issueDiv.textContent = '—';
    else if (progress.issues.length <= 3) issueDiv.textContent = progress.issues.join(', ');
    else {
      issueDiv.textContent = `${progress.issues.slice(0, 3).join(', ')} +${progress.issues.length - 3}`;
      issueDiv.title = progress.issues.join(', ');
    }
    issueTd.appendChild(issueDiv);

    const flagsTd = document.createElement('td');
    const flags = document.createElement('div');
    flags.className = 'overview-flags';
    if (hasComments) {
      const flag = document.createElement('span');
      flag.className = 'flag comment';
      flag.textContent = 'Kommentar';
      flag.title = aptData.comments;
      flags.appendChild(flag);
    }
    if (progress.missing > 0) {
      const flag = document.createElement('span');
      flag.className = 'flag missing';
      flag.textContent = `${progress.missing} mangler`;
      flags.appendChild(flag);
    }
    if (progress.wrong > 0) {
      const flag = document.createElement('span');
      flag.className = 'flag wrong';
      flag.textContent = `${progress.wrong} antal`;
      flags.appendChild(flag);
    }
    if (!hasIssues && progress.status === 'complete') {
      const flag = document.createElement('span');
      flag.className = 'flag ok';
      flag.textContent = 'OK';
      flags.appendChild(flag);
    }
    flagsTd.appendChild(flags);

    const editedTd = document.createElement('td');
    editedTd.textContent = aptData.last_modified_by
      ? `${aptData.last_modified_by} · ${formatDate(aptData.last_modified)}`
      : '—';

    tr.appendChild(aptTd);
    tr.appendChild(locTd);
    tr.appendChild(progTd);
    tr.appendChild(issueTd);
    tr.appendChild(flagsTd);
    tr.appendChild(editedTd);
    tbody.appendChild(tr);
  });

  empty.style.display = visible === 0 ? 'block' : 'none';
}

function showAdminView() {
  hideAllViews();
  document.getElementById('adminView').classList.add('active');
  renderAdmin();
}

async function renderAdmin() {
  renderSectionList();
  renderCatalogList();
  await renderUserList();
  renderEditApartmentsList();
}

function renderSectionList() {
  const list = document.getElementById('sectionList');
  list.innerHTML = '';
  sections.forEach((section, index) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = section;
    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.textContent = 'Slet';
    btn.onclick = async () => {
      sections.splice(index, 1);
      await api.updateConfig(catalog, sections, meta);
      renderSectionList();
      populateSectionSelect();
    };
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

async function addSection() {
  const input = document.getElementById('newSectionInput');
  const value = input.value.trim();
  if (!value) return;
  if (sections.includes(value)) {
    alert('Lokationen findes allerede');
    return;
  }
  sections.push(value);
  await api.updateConfig(catalog, sections, meta);
  input.value = '';
  renderSectionList();
  populateSectionSelect();
}

function renderCatalogList() {
  const list = document.getElementById('catalogList');
  list.innerHTML = '';
  catalog.forEach((item, index) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = `${item.category}: ${item.name} (${item.expectedQty} ${item.unit || ''})`;
    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.textContent = 'Slet';
    btn.onclick = async () => {
      if (!confirm(`Fjern "${item.name}" fra kataloget?`)) return;
      catalog.splice(index, 1);
      await api.updateConfig(catalog, sections, meta);
      renderCatalogList();
    };
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function slugify(s) {
  return String(s).toLowerCase().trim()
    .replace(/[^a-z0-9æøåäöüéè +\-/.()]/g, '')
    .replace(/\s+/g, '-')
    .replace(/\/+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60) || 'item';
}

async function addCatalogItem() {
  const name = document.getElementById('newItemName').value.trim();
  const category = document.getElementById('newItemCategory').value.trim() || 'Andet';
  const qty = Number(document.getElementById('newItemQty').value || 1);
  const unit = document.getElementById('newItemUnit').value.trim() || 'stk/pcs';
  if (!name) {
    alert('Produktnavn kræves');
    return;
  }
  let id = `${slugify(category)}__${slugify(name)}`;
  let n = 2;
  while (catalog.some(i => i.id === id)) {
    id = `${slugify(category)}__${slugify(name)}-${n++}`;
  }
  catalog.push({
    id,
    name,
    category,
    expectedQty: Number.isFinite(qty) ? qty : 1,
    unit,
    source: 'admin'
  });
  await api.updateConfig(catalog, sections, meta);
  document.getElementById('newItemName').value = '';
  renderCatalogList();
}

async function resetCatalogFromTemplate() {
  if (!confirm('Nulstil katalog til 2 sov-skabelon + elektriske devices? (lejlighedsdata bevares)')) return;
  await api.resetCatalog();
  await loadAll();
  renderCatalogList();
  alert(`Katalog nulstillet (${catalog.length} produkter)`);
}

async function renderUserList() {
  const list = document.getElementById('userList');
  list.innerHTML = '';
  const users = await api.getUsers();
  users.forEach(user => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = user.username;
    li.appendChild(span);
    if (user.username !== currentUser) {
      const btn = document.createElement('button');
      btn.className = 'delete-btn';
      btn.textContent = 'Slet';
      btn.onclick = async () => {
        if (!confirm(`Slet bruger ${user.username}?`)) return;
        await api.deleteUser(user.username);
        renderUserList();
      };
      li.appendChild(btn);
    }
    list.appendChild(li);
  });
}

async function addUser() {
  const username = document.getElementById('newUsername').value.trim();
  const password = document.getElementById('newUserPassword').value;
  if (!username || !password) {
    alert('Brugernavn og adgangskode kræves');
    return;
  }
  await api.addUser(username, password);
  document.getElementById('newUsername').value = '';
  document.getElementById('newUserPassword').value = '';
  renderUserList();
}

function renderEditApartmentsList() {
  const list = document.getElementById('editApartmentsList');
  list.innerHTML = '';
  sortApartmentNumbers(Object.keys(apartmentData)).forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.style.flex = '1';
    const title = document.createElement('span');
    title.style.fontWeight = 'bold';
    title.textContent = `Lejl. ${aptNum}`;
    const sub = document.createElement('div');
    sub.style.fontSize = '12px';
    sub.style.color = '#666';
    sub.textContent = aptData.section || 'Ingen lokation';
    info.appendChild(title);
    info.appendChild(sub);

    const numBtn = document.createElement('button');
    numBtn.className = 'edit-btn';
    numBtn.textContent = 'Nummer';
    numBtn.style.backgroundColor = '#4CAF50';
    numBtn.style.marginRight = '5px';
    numBtn.onclick = () => editApartmentNumber(aptNum);

    const locBtn = document.createElement('button');
    locBtn.className = 'edit-btn';
    locBtn.textContent = 'Lokation';
    locBtn.style.backgroundColor = '#2196F3';
    locBtn.style.marginRight = '5px';
    locBtn.onclick = () => editApartmentSection(aptNum);

    const delBtn = document.createElement('button');
    delBtn.className = 'delete-btn';
    delBtn.textContent = 'Slet';
    delBtn.onclick = async () => {
      if (!confirm(`Slet lejlighed ${aptNum}?`)) return;
      await api.deleteApartment(aptNum);
      delete apartmentData[aptNum];
      renderEditApartmentsList();
    };

    li.appendChild(info);
    li.appendChild(numBtn);
    li.appendChild(locBtn);
    li.appendChild(delBtn);
    list.appendChild(li);
  });
}

async function editApartmentNumber(oldNumber) {
  const newNumber = prompt(`Nyt nummer for ${oldNumber}:`, oldNumber);
  if (!newNumber || !newNumber.trim() || newNumber.trim() === oldNumber) return;
  await api.renameApartment(oldNumber, newNumber.trim());
  await loadApartments();
  renderEditApartmentsList();
}

async function editApartmentSection(aptNum) {
  const aptData = apartmentData[aptNum];
  const answer = prompt(
    `Ny lokation for ${aptNum}\nTilgængelige: ${sections.join(', ') || '(ingen)'}`,
    aptData.section || ''
  );
  if (answer === null) return;
  await api.saveApartment(aptNum, {
    section: answer.trim(),
    items: aptData.items || {},
    comments: aptData.comments || ''
  });
  await loadApartments();
  renderEditApartmentsList();
}

function sortApartmentNumbers(nums) {
  return nums.slice().sort((a, b) => {
    const numA = parseInt(a, 10);
    const numB = parseInt(b, 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && String(numA) === a && String(numB) === b) {
      return numA - numB;
    }
    return String(a).localeCompare(String(b), 'da', { numeric: true });
  });
}

function sanitizeSheetName(name, usedNames) {
  let base = String(name || 'Ark')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) base = 'Ark';
  if (base.length > 31) base = base.slice(0, 31).trim();
  let candidate = base;
  let i = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${i})`;
    candidate = (base.slice(0, Math.max(1, 31 - suffix.length)) + suffix).trim();
    i += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function statusLabel(status) {
  if (status === STATUS_OK) return 'OK';
  if (status === STATUS_MISSING) return 'Mangler';
  if (status === STATUS_WRONG) return 'Forkert antal';
  return 'Ikke tjekket';
}

function buildApartmentDetailRows(aptNums) {
  return aptNums.map(aptNum => {
    const aptData = apartmentData[aptNum] || {};
    const progress = getApartmentProgress(aptData);
    const row = {
      'Lejlighed': aptNum,
      'Lokation/Opgang': getLocationLabel(aptData.section),
      'Kommentarer': aptData.comments || '',
      'Mangler': progress.missing,
      'Forkert antal': progress.wrong,
      'Afvigelser': progress.issues.join(', '),
      'Sidst ændret af': aptData.last_modified_by || '',
      'Sidst ændret': aptData.last_modified ? formatDate(aptData.last_modified) : '',
      'Tjekket': `${progress.checked}/${progress.total}`,
      'Fremgang %': `${progress.percentage}%`,
      'Status': progress.status === 'complete' ? 'Færdig'
        : (progress.status === 'partial' ? 'Delvis' : 'Ikke startet')
    };
    catalog.forEach(item => {
      const state = getItemState(aptData, item.id);
      let cell = statusLabel(state.status);
      if (state.status === STATUS_WRONG && state.actualQty !== '' && state.actualQty != null) {
        cell += ` (${state.actualQty}/${item.expectedQty})`;
      }
      if (state.comment) cell += ` — ${state.comment}`;
      row[`${item.category}: ${item.name}`] = cell;
    });
    return row;
  });
}

function applySheetColumns(ws, rowSample) {
  if (!rowSample) return;
  ws['!cols'] = Object.keys(rowSample).map(key => {
    if (key === 'Kommentarer' || key === 'Afvigelser') return { wch: 32 };
    if (key.startsWith('Køkken:') || key.includes(':')) return { wch: 18 };
    return { wch: 14 };
  });
}

function exportToExcel() {
  try {
    if (typeof XLSX === 'undefined') {
      alert('Excel-biblioteket kunne ikke indlæses. Hard-refresh og prøv igen.');
      return;
    }
    if (Object.keys(apartmentData).length === 0) {
      alert('Ingen lejlighedsdata at eksportere endnu');
      return;
    }

    const sortedApartments = sortApartmentNumbers(Object.keys(apartmentData));
    const byLocation = {};
    sortedApartments.forEach(aptNum => {
      const loc = getLocationLabel(apartmentData[aptNum].section);
      if (!byLocation[loc]) byLocation[loc] = [];
      byLocation[loc].push(aptNum);
    });

    const locationNames = Object.keys(byLocation).sort((a, b) => {
      if (a === 'Ikke tildelt') return 1;
      if (b === 'Ikke tildelt') return -1;
      return a.localeCompare(b, 'da');
    });

    const summaryRows = locationNames.map(loc => {
      const aptNums = byLocation[loc];
      let completeCount = 0;
      let withComments = 0;
      let checked = 0;
      let possible = 0;
      let missing = 0;
      let wrong = 0;
      aptNums.forEach(aptNum => {
        const progress = getApartmentProgress(apartmentData[aptNum]);
        if (progress.status === 'complete') completeCount += 1;
        if ((apartmentData[aptNum].comments || '').trim()) withComments += 1;
        checked += progress.checked;
        possible += progress.total;
        missing += progress.missing;
        wrong += progress.wrong;
      });
      const pct = possible ? Math.round((checked / possible) * 100) : 0;
      return {
        'Lokation/Opgang': loc,
        'Lejligheder': aptNums.length,
        'Færdige': completeCount,
        'Ufuldstændige': aptNums.length - completeCount,
        'Med kommentarer': withComments,
        'Mangler (poster)': missing,
        'Forkert antal (poster)': wrong,
        'Tjekket': `${checked}/${possible}`,
        'Fremgang %': `${pct}%`
      };
    });

    const wb = XLSX.utils.book_new();
    const usedNames = new Set();
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    applySheetColumns(summarySheet, summaryRows[0]);
    XLSX.utils.book_append_sheet(wb, summarySheet, sanitizeSheetName('Oversigt', usedNames));

    locationNames.forEach(loc => {
      const rows = buildApartmentDetailRows(byLocation[loc]);
      const ws = XLSX.utils.json_to_sheet(rows);
      applySheetColumns(ws, rows[0]);
      XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(loc, usedNames));
    });

    const date = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `qapartments-inventar-${date}.xlsx`);
  } catch (error) {
    console.error('Export error:', error);
    alert('Export-fejl: ' + error.message);
  }
}

document.getElementById('apartmentInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') goToApartment();
});
document.getElementById('loginUsername').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') document.getElementById('loginPassword').focus();
});
document.getElementById('loginPassword').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') login();
});

initApp();
