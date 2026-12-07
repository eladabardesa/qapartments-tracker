// Q Apartments Tracker - Main Application

const api = new APIClient(API_URL);

let currentUser = null;
let devices = [];
let sections = [];
let apartmentData = {};
let currentApartment = null;
let users = [];

// Initialize app
async function initApp() {
  try {
    // Check if user is already logged in
    if (api.token) {
      await loadConfig();
      await loadApartments();
      showMainApp();
    } else {
      showLogin();
    }
  } catch (error) {
    console.error('Init error:', error);
    showLogin();
  }
}

function showLogin() {
  document.getElementById('loadingView').style.display = 'none';
  document.getElementById('loginView').style.display = 'block';
  document.getElementById('mainHeader').style.display = 'none';
}

function showMainApp() {
  document.getElementById('loadingView').style.display = 'none';
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('mainHeader').style.display = 'block';
  populateSectionSelect();
}

// Auth
async function login() {
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  const loginBtn = document.getElementById('loginBtn');

  if (!username || !password) {
    alert('Please enter username and password');
    return;
  }

  try {
    loginBtn.disabled = true;
    loginBtn.textContent = 'Logging in...';

    const result = await api.login(username, password);
    currentUser = username;
    document.getElementById('currentUser').textContent = `👤 ${username}`;
    
    if (result.message) {
      alert(result.message);
    }

    await loadConfig();
    await loadApartments();
    showMainApp();
  } catch (error) {
    alert('Login failed: ' + error.message);
    loginBtn.disabled = false;
    loginBtn.textContent = 'Login';
  }
}

function logout() {
  api.setToken(null);
  currentUser = null;
  devices = [];
  sections = [];
  apartmentData = {};
  users = [];
  
  showHome();
  showLogin();
  
  document.getElementById('loginUsername').value = '';
  document.getElementById('loginPassword').value = '';
}

// Config
async function loadConfig() {
  try {
    updateSyncIndicator(true);
    const config = await api.getConfig();
    devices = config.devices || [];
    sections = config.sections || [];
    updateSyncIndicator(false);
  } catch (error) {
    console.error('Load config error:', error);
    alert('Error loading configuration: ' + error.message);
  }
}

async function saveConfig() {
  try {
    updateSyncIndicator(true);
    await api.updateConfig(devices, sections);
    updateSyncIndicator(false);
  } catch (error) {
    console.error('Save config error:', error);
    alert('Error saving configuration: ' + error.message);
  }
}

// Apartments
async function loadApartments() {
  try {
    updateSyncIndicator(true);
    const apts = await api.getApartments();
    apartmentData = {};
    apts.forEach(apt => {
      apartmentData[apt.number] = {
        section: apt.section,
        devices: apt.devices,
        comments: apt.comments,
        last_modified: apt.last_modified,
        last_modified_by: apt.last_modified_by
      };
    });
    updateSyncIndicator(false);
  } catch (error) {
    console.error('Load apartments error:', error);
  }
}

function updateSyncIndicator(syncing) {
  const indicator = document.getElementById('syncIndicator');
  if (indicator) {
    if (syncing) {
      indicator.classList.add('syncing');
    } else {
      indicator.classList.remove('syncing');
    }
  }
}

function populateSectionSelect() {
  const select = document.getElementById('sectionSelect');
  select.innerHTML = '<option value="">Select Section/Étage</option>';
  sections.forEach(section => {
    const option = document.createElement('option');
    option.value = section;
    option.textContent = section;
    select.appendChild(option);
  });
}

async function goToApartment() {
  const input = document.getElementById('apartmentInput');
  const apartmentNum = input.value.trim();
  const sectionSelect = document.getElementById('sectionSelect');
  const selectedSection = sectionSelect.value;
  
  if (!apartmentNum) {
    alert('Please enter an apartment number');
    return;
  }

  currentApartment = apartmentNum;
  
  if (!apartmentData[apartmentNum]) {
    const newDevices = {};
    devices.forEach(device => {
      newDevices[device] = false;
    });
    
    apartmentData[apartmentNum] = {
      section: selectedSection,
      devices: newDevices,
      comments: '',
      last_modified: new Date().toISOString(),
      last_modified_by: currentUser
    };
    
    try {
      await api.saveApartment(apartmentNum, {
        section: selectedSection,
        devices: newDevices,
        comments: ''
      });
    } catch (error) {
      console.error('Create apartment error:', error);
    }
  }

  showApartment();
  input.value = '';
}

function showApartment() {
  hideAllViews();
  document.getElementById('apartmentView').classList.add('active');

  const aptData = apartmentData[currentApartment];
  if (!aptData) return;

  document.getElementById('apartmentNumber').textContent = `Apt ${currentApartment}`;
  
  const sectionText = aptData.section ? `Section: ${aptData.section}` : 'No section assigned';
  document.getElementById('apartmentSection').textContent = sectionText;

  const metaText = aptData.last_modified_by 
    ? `Last edited by ${aptData.last_modified_by} on ${formatDate(aptData.last_modified)}`
    : 'Not yet edited';
  document.getElementById('apartmentMeta').textContent = metaText;

  document.getElementById('apartmentComments').value = aptData.comments || '';

  const deviceList = document.getElementById('deviceList');
  deviceList.innerHTML = '';

  const aptDevices = aptData.devices || {};
  let checkedCount = 0;
  
  devices.forEach(device => {
    const checked = aptDevices[device] || false;
    if (checked) checkedCount++;

    const li = document.createElement('li');
    li.className = 'device-item' + (checked ? ' checked' : '');
    li.onclick = () => toggleDevice(device);
    
    const checkbox = document.createElement('div');
    checkbox.className = 'checkbox';
    const deviceName = document.createElement('div');
    deviceName.className = 'device-name';
    deviceName.textContent = device;
    li.appendChild(checkbox);
    li.appendChild(deviceName);
    
    deviceList.appendChild(li);
  });

  document.getElementById('progressText').textContent = 
    `${checkedCount} of ${devices.length} devices installed`;
}

function toggleDevice(device) {
  const aptData = apartmentData[currentApartment];
  if (!aptData.devices) aptData.devices = {};
  aptData.devices[device] = !aptData.devices[device];
  
  const deviceList = document.getElementById('deviceList');
  const deviceItems = deviceList.querySelectorAll('.device-item');
  deviceItems.forEach((item, index) => {
    if (devices[index] === device) {
      if (aptData.devices[device]) {
        item.classList.add('checked');
      } else {
        item.classList.remove('checked');
      }
    }
  });

  const checkedCount = devices.filter(d => aptData.devices[d]).length;
  document.getElementById('progressText').textContent = 
    `${checkedCount} of ${devices.length} devices installed`;
}

async function saveApartment() {
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = '💾 Saving...';
  
  updateSyncIndicator(true);
  
  const aptData = apartmentData[currentApartment];
  aptData.comments = document.getElementById('apartmentComments').value;
  
  try {
    await api.saveApartment(currentApartment, {
      section: aptData.section,
      devices: aptData.devices,
      comments: aptData.comments
    });
    
    // Reload to get updated metadata
    await loadApartments();
    const updatedData = apartmentData[currentApartment];
    
    const metaText = `Last edited by ${updatedData.last_modified_by} on ${formatDate(updatedData.last_modified)}`;
    document.getElementById('apartmentMeta').textContent = metaText;
    
    saveBtn.textContent = '✓ Saved!';
    setTimeout(() => {
      saveBtn.textContent = '💾 Save Changes';
      saveBtn.disabled = false;
    }, 2000);
  } catch (error) {
    console.error('Save apartment error:', error);
    alert('Error saving: ' + error.message);
    saveBtn.textContent = '💾 Save Changes';
    saveBtn.disabled = false;
  }
  
  updateSyncIndicator(false);
}

function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString('da-DK', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Navigation
function setWideLayout(enabled) {
  const container = document.getElementById('appContainer');
  if (container) {
    container.classList.toggle('wide', !!enabled);
  }
}

function hideAllViews() {
  document.getElementById('mainHeader').style.display = 'none';
  document.getElementById('apartmentView').classList.remove('active');
  document.getElementById('adminView').classList.remove('active');
  document.getElementById('apartmentsListView').classList.remove('active');
  document.getElementById('overviewView').classList.remove('active');
  setWideLayout(false);
}

function showHome() {
  hideAllViews();
  document.getElementById('mainHeader').style.display = 'block';
  populateSectionSelect();
}

function showApartmentsList() {
  hideAllViews();
  document.getElementById('apartmentsListView').classList.add('active');
  renderApartmentsList();
}

function getApartmentProgress(aptData) {
  const aptDevices = (aptData && aptData.devices) || {};
  const checkedCount = devices.filter(d => aptDevices[d]).length;
  const total = devices.length || 0;
  const missing = devices.filter(d => !aptDevices[d]);
  const percentage = total ? Math.round((checkedCount / total) * 100) : 0;
  let status = 'empty';
  if (percentage === 100 && total > 0) status = 'complete';
  else if (checkedCount > 0) status = 'partial';
  return { checkedCount, total, missing, percentage, status };
}

function getLocationLabel(section) {
  return section && String(section).trim() ? String(section).trim() : 'Unassigned';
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
  Object.values(apartmentData).forEach(apt => {
    locations.add(getLocationLabel(apt.section));
  });
  sections.forEach(s => locations.add(getLocationLabel(s)));

  const sorted = Array.from(locations).sort((a, b) => {
    if (a === 'Unassigned') return 1;
    if (b === 'Unassigned') return -1;
    return a.localeCompare(b, 'da');
  });

  select.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'All locations / opgang';
  select.appendChild(allOpt);

  sorted.forEach(loc => {
    const opt = document.createElement('option');
    opt.value = loc;
    opt.textContent = loc;
    select.appendChild(opt);
  });

  if ([...select.options].some(o => o.value === current)) {
    select.value = current;
  }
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

  const sortedApartments = Object.keys(apartmentData).sort((a, b) => {
    const numA = parseInt(a, 10);
    const numB = parseInt(b, 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && String(numA) === a && String(numB) === b) {
      return numA - numB;
    }
    return a.localeCompare(b, 'da', { numeric: true });
  });

  let total = 0;
  let complete = 0;
  let incomplete = 0;
  let withComments = 0;

  sortedApartments.forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const progress = getApartmentProgress(aptData);
    total += 1;
    if (progress.status === 'complete') complete += 1;
    else incomplete += 1;
    if ((aptData.comments || '').trim()) withComments += 1;
  });

  statsEl.innerHTML = '';
  const statDefs = [
    { label: 'Apartments', value: total, cls: '' },
    { label: 'Complete', value: complete, cls: 'complete' },
    { label: 'Incomplete', value: incomplete, cls: 'partial' },
    { label: 'With comments', value: withComments, cls: 'issues' }
  ];
  statDefs.forEach(stat => {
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

    if (locationFilter && location !== locationFilter) return;
    if (statusFilter === 'incomplete' && progress.status === 'complete') return;
    if (statusFilter === 'complete' && progress.status !== 'complete') return;
    if (statusFilter === 'empty' && progress.status !== 'empty') return;
    if (commentsOnly && !hasComments) return;
    if (search && !String(aptNum).toLowerCase().includes(search)) return;

    visible += 1;
    const tr = document.createElement('tr');
    tr.className = progress.status;
    tr.onclick = () => {
      currentApartment = aptNum;
      showApartment();
    };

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
    progText.textContent = `${progress.checkedCount}/${progress.total} (${progress.percentage}%)`;
    progTd.appendChild(bar);
    progTd.appendChild(progText);

    const missingTd = document.createElement('td');
    const missingDiv = document.createElement('div');
    missingDiv.className = 'missing-devices';
    if (progress.missing.length === 0) {
      missingDiv.textContent = '—';
    } else if (progress.missing.length <= 3) {
      missingDiv.textContent = progress.missing.join(', ');
    } else {
      missingDiv.textContent = `${progress.missing.slice(0, 3).join(', ')} +${progress.missing.length - 3}`;
      missingDiv.title = progress.missing.join(', ');
    }
    missingTd.appendChild(missingDiv);

    const flagsTd = document.createElement('td');
    const flags = document.createElement('div');
    flags.className = 'overview-flags';
    if (hasComments) {
      const flag = document.createElement('span');
      flag.className = 'flag comment';
      flag.textContent = 'Comment';
      flag.title = aptData.comments;
      flags.appendChild(flag);
    }
    if (progress.missing.length > 0) {
      const flag = document.createElement('span');
      flag.className = 'flag missing';
      flag.textContent = `${progress.missing.length} missing`;
      flags.appendChild(flag);
    } else if (progress.total > 0) {
      const flag = document.createElement('span');
      flag.className = 'flag ok';
      flag.textContent = 'Done';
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
    tr.appendChild(missingTd);
    tr.appendChild(flagsTd);
    tr.appendChild(editedTd);
    tbody.appendChild(tr);
  });

  empty.style.display = visible === 0 ? 'block' : 'none';
}

function renderApartmentsList() {
  const list = document.getElementById('apartmentsList');
  list.innerHTML = '';

  const sortedApartments = Object.keys(apartmentData).sort((a, b) => {
    const numA = parseInt(a) || 0;
    const numB = parseInt(b) || 0;
    return numA - numB;
  });

  if (sortedApartments.length === 0) {
    list.innerHTML = '<div style="color: #999; padding: 20px; text-align: center;">No apartments tracked yet</div>';
    return;
  }

  sortedApartments.forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const aptDevices = aptData.devices || {};
    const checkedCount = devices.filter(d => aptDevices[d]).length;
    const percentage = Math.round((checkedCount / devices.length) * 100);

    let statusClass = '';
    if (percentage === 100) statusClass = 'complete';
    else if (percentage > 0) statusClass = 'partial';

    const card = document.createElement('div');
    card.className = `apartment-card ${statusClass}`;
    card.onclick = () => {
      currentApartment = aptNum;
      showApartment();
    };

    const header = document.createElement('div');
    header.className = 'apartment-card-header';
    
    const number = document.createElement('div');
    number.className = 'apartment-card-number';
    number.textContent = `Apt ${aptNum}`;
    
    const progress = document.createElement('div');
    progress.className = 'apartment-card-progress';
    progress.textContent = `${checkedCount}/${devices.length} (${percentage}%)`;
    
    header.appendChild(number);
    header.appendChild(progress);
    
    const meta = document.createElement('div');
    meta.className = 'apartment-card-meta';
    let metaText = '';
    if (aptData.section) metaText += `Section: ${aptData.section} • `;
    metaText += aptData.last_modified_by 
      ? `Edited by ${aptData.last_modified_by} - ${formatDate(aptData.last_modified)}`
      : 'Not yet edited';
    meta.textContent = metaText;
    
    card.appendChild(header);
    card.appendChild(meta);
    list.appendChild(card);
  });
}

// Admin
function showAdminView() {
  hideAllViews();
  document.getElementById('adminView').classList.add('active');
  renderAdmin();
}

async function renderAdmin() {
  renderSectionList();
  renderDeviceList();
  await renderUserList();
  renderEditApartmentsList();
}

function renderSectionList() {
  const list = document.getElementById('sectionList');
  list.innerHTML = '';

  if (sections.length === 0) {
    list.innerHTML = '<div style="color: #999; padding: 15px; text-align: center;">No sections added yet</div>';
    return;
  }

  sections.forEach((section, index) => {
    const li = document.createElement('li');
    li.className = 'item';
    const span = document.createElement('span');
    span.textContent = section;
    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.textContent = 'Delete';
    btn.onclick = () => removeSection(index);
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function renderDeviceList() {
  const list = document.getElementById('deviceList2');
  list.innerHTML = '';

  devices.forEach((device, index) => {
    const li = document.createElement('li');
    li.className = 'item';
    const span = document.createElement('span');
    span.textContent = device;
    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.textContent = 'Delete';
    btn.onclick = () => removeDevice(index);
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

async function renderUserList() {
  const list = document.getElementById('userList');
  list.innerHTML = '';

  try {
    users = await api.getUsers();
    
    if (users.length === 0) {
      list.innerHTML = '<div style="color: #999; padding: 15px; text-align: center;">No users added yet</div>';
      return;
    }

    users.forEach(user => {
      const li = document.createElement('li');
      li.className = 'item';
      const span = document.createElement('span');
      span.textContent = user.username;
      const btn = document.createElement('button');
      btn.className = 'delete-btn';
      btn.textContent = 'Delete';
      btn.onclick = () => removeUser(user.username);
      li.appendChild(span);
      li.appendChild(btn);
      list.appendChild(li);
    });
  } catch (error) {
    console.error('Load users error:', error);
  }
}

async function addSection() {
  const input = document.getElementById('newSectionInput');
  const sectionName = input.value.trim();

  if (!sectionName) {
    alert('Please enter a section name');
    return;
  }

  if (sections.includes(sectionName)) {
    alert('This section already exists');
    return;
  }

  sections.push(sectionName);
  await saveConfig();
  input.value = '';
  renderSectionList();
  populateSectionSelect();
}

async function removeSection(index) {
  if (confirm('Remove this section? Apartments in this section will not be deleted.')) {
    sections.splice(index, 1);
    await saveConfig();
    renderSectionList();
    populateSectionSelect();
  }
}

async function addDevice() {
  const input = document.getElementById('newDeviceInput');
  const deviceName = input.value.trim();

  if (!deviceName) {
    alert('Please enter a device name');
    return;
  }

  if (devices.includes(deviceName)) {
    alert('This device is already in the list');
    return;
  }

  devices.push(deviceName);
  
  // Add device to all existing apartments
  Object.keys(apartmentData).forEach(aptNum => {
    if (!apartmentData[aptNum].devices) {
      apartmentData[aptNum].devices = {};
    }
    apartmentData[aptNum].devices[deviceName] = false;
  });

  await saveConfig();
  input.value = '';
  renderDeviceList();
}

async function removeDevice(index) {
  if (confirm('Remove this device? This will clear its status from all apartments.')) {
    const removedDevice = devices[index];
    devices.splice(index, 1);
    
    // Remove device from all apartments
    Object.keys(apartmentData).forEach(aptNum => {
      if (apartmentData[aptNum].devices) {
        delete apartmentData[apartNum].devices[removedDevice];
      }
    });
    
    await saveConfig();
    renderDeviceList();
  }
}

async function addUser() {
  const username = document.getElementById('newUsername').value.trim();
  const password = document.getElementById('newUserPassword').value.trim();

  if (!username || !password) {
    alert('Please enter both username and password');
    return;
  }

  try {
    await api.addUser(username, password);
    document.getElementById('newUsername').value = '';
    document.getElementById('newUserPassword').value = '';
    await renderUserList();
  } catch (error) {
    alert('Error adding user: ' + error.message);
  }
}

async function removeUser(username) {
  if (username === currentUser) {
    alert('You cannot delete your own account while logged in');
    return;
  }

  if (confirm(`Remove user "${username}"?`)) {
    try {
      await api.deleteUser(username);
      await renderUserList();
    } catch (error) {
      alert('Error removing user: ' + error.message);
    }
  }
}

// Apartment Editing
function renderEditApartmentsList() {
  const list = document.getElementById('editApartmentsList');
  list.innerHTML = '';

  const apartments = Object.keys(apartmentData).sort((a, b) => {
    const numA = parseInt(a) || 0;
    const numB = parseInt(b) || 0;
    return numA - numB;
  });

  if (apartments.length === 0) {
    list.innerHTML = '<div style="color: #999; padding: 15px; text-align: center;">No apartments created yet</div>';
    return;
  }

  apartments.forEach(aptNum => {
    const aptData = apartmentData[aptNum];
    const li = document.createElement('li');
    li.className = 'item';
    
    const infoDiv = document.createElement('div');
    infoDiv.style.flex = '1';
    
    const numberSpan = document.createElement('span');
    numberSpan.textContent = `Apartment ${aptNum}`;
    numberSpan.style.fontWeight = 'bold';
    
    const sectionSpan = document.createElement('div');
    sectionSpan.textContent = aptData.section || 'No section';
    sectionSpan.style.fontSize = '12px';
    sectionSpan.style.color = '#666';
    
    infoDiv.appendChild(numberSpan);
    infoDiv.appendChild(sectionSpan);
    
    const editBtn = document.createElement('button');
    editBtn.className = 'edit-btn';
    editBtn.textContent = 'Number';
    editBtn.style.backgroundColor = '#4CAF50';
    editBtn.style.marginRight = '5px';
    editBtn.onclick = () => editApartmentNumber(aptNum);

    const sectionBtn = document.createElement('button');
    sectionBtn.className = 'edit-btn';
    sectionBtn.textContent = 'Location';
    sectionBtn.style.backgroundColor = '#2196F3';
    sectionBtn.style.marginRight = '5px';
    sectionBtn.onclick = () => editApartmentSection(aptNum);
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = 'Delete';
    deleteBtn.onclick = () => deleteApartmentFromAdmin(aptNum);
    
    li.appendChild(infoDiv);
    li.appendChild(editBtn);
    li.appendChild(sectionBtn);
    li.appendChild(deleteBtn);
    list.appendChild(li);
  });
}

async function editApartmentNumber(oldNumber) {
  const newNumber = prompt(`Edit apartment number:\n\nCurrent: ${oldNumber}\n\nEnter new number:`, oldNumber);
  
  if (!newNumber || newNumber.trim() === '') {
    return;
  }

  const trimmedNew = newNumber.trim();
  
  if (trimmedNew === oldNumber) {
    alert('New number is the same as the old number');
    return;
  }

  if (apartmentData[trimmedNew]) {
    alert(`Apartment ${trimmedNew} already exists. Please choose a different number.`);
    return;
  }

  try {
    updateSyncIndicator(true);
    
    // Call API to rename apartment
    await api.renameApartment(oldNumber, trimmedNew);
    
    // Update local data
    apartmentData[trimmedNew] = apartmentData[oldNumber];
    delete apartmentData[oldNumber];
    
    updateSyncIndicator(false);
    renderEditApartmentsList();
    alert(`Apartment renamed from ${oldNumber} to ${trimmedNew}`);
  } catch (error) {
    updateSyncIndicator(false);
    alert('Error renaming apartment: ' + error.message);
  }
}

async function editApartmentSection(aptNum) {
  const aptData = apartmentData[aptNum];
  if (!aptData) return;

  const options = sections.length
    ? sections.map((s, i) => `${i + 1}. ${s}`).join('\n')
    : '(no sections defined yet - add them in Admin first)';

  const current = aptData.section || '(none)';
  const answer = prompt(
    `Change location/section for Apt ${aptNum}\n\nCurrent: ${current}\n\nAvailable:\n${options}\n\nType the exact section name (or leave blank to clear):`,
    aptData.section || ''
  );

  if (answer === null) return; // cancelled

  const newSection = answer.trim();
  if (newSection && sections.length && !sections.includes(newSection)) {
    const ok = confirm(`"${newSection}" is not in the section list. Save it anyway?`);
    if (!ok) return;
  }

  try {
    updateSyncIndicator(true);
    await api.saveApartment(aptNum, {
      section: newSection,
      devices: aptData.devices || {},
      comments: aptData.comments || ''
    });
    await loadApartments();
    updateSyncIndicator(false);
    renderEditApartmentsList();
    alert(`Apt ${aptNum} location set to: ${newSection || '(none)'}`);
  } catch (error) {
    updateSyncIndicator(false);
    alert('Error updating location: ' + error.message);
  }
}

async function deleteApartmentFromAdmin(aptNum) {
  if (!confirm(`Delete apartment ${aptNum}?\n\nThis will permanently remove all data for this apartment.`)) {
    return;
  }

  try {
    updateSyncIndicator(true);
    await api.deleteApartment(aptNum);
    delete apartmentData[aptNum];
    updateSyncIndicator(false);
    renderEditApartmentsList();
    alert(`Apartment ${aptNum} deleted successfully`);
  } catch (error) {
    updateSyncIndicator(false);
    alert('Error deleting apartment: ' + error.message);
  }
}

// Excel helpers - keep Danish/UTF-8 names via SheetJS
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
  let base = String(name || 'Sheet')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) base = 'Sheet';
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

function buildApartmentDetailRows(aptNums) {
  return aptNums.map(aptNum => {
    const aptData = apartmentData[aptNum] || {};
    const aptDevices = aptData.devices || {};
    const progress = getApartmentProgress(aptData);
    const row = {
      'Lejlighed': aptNum,
      'Lokation/Opgang': getLocationLabel(aptData.section),
      'Kommentarer': aptData.comments || '',
      'Manglende enheder': progress.missing.join(', '),
      'Sidst ændret af': aptData.last_modified_by || '',
      'Sidst ændret': aptData.last_modified ? formatDate(aptData.last_modified) : ''
    };
    devices.forEach(device => {
      row[device] = aptDevices[device] ? 'Ja' : 'Nej';
    });
    row['Installeret'] = `${progress.checkedCount}/${progress.total}`;
    row['Fremgang %'] = `${progress.percentage}%`;
    row['Status'] = progress.status === 'complete'
      ? 'Færdig'
      : (progress.status === 'partial' ? 'Delvis' : 'Ikke startet');
    return row;
  });
}

function applySheetColumns(ws, rowSample) {
  if (!rowSample) return;
  ws['!cols'] = Object.keys(rowSample).map(key => {
    if (key === 'Kommentarer' || key === 'Manglende enheder') return { wch: 32 };
    if (devices.includes(key)) return { wch: 14 };
    if (key === 'Lokation/Opgang' || key === 'Sidst ændret') return { wch: 20 };
    return { wch: 14 };
  });
}

// Excel Export (.xlsx) - Summary + one sheet per location/opgang
function exportToExcel() {
  try {
    if (typeof XLSX === 'undefined') {
      alert('Excel library failed to load. Please refresh the page and try again.');
      return;
    }

    if (Object.keys(apartmentData).length === 0) {
      alert('No apartment data to export yet!');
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
      if (a === 'Unassigned') return 1;
      if (b === 'Unassigned') return -1;
      return a.localeCompare(b, 'da');
    });

    const summaryRows = locationNames.map(loc => {
      const aptNums = byLocation[loc];
      let completeCount = 0;
      let withComments = 0;
      let installed = 0;
      let possible = 0;
      aptNums.forEach(aptNum => {
        const progress = getApartmentProgress(apartmentData[aptNum]);
        if (progress.status === 'complete') completeCount += 1;
        if ((apartmentData[aptNum].comments || '').trim()) withComments += 1;
        installed += progress.checkedCount;
        possible += progress.total;
      });
      const pct = possible ? Math.round((installed / possible) * 100) : 0;
      return {
        'Lokation/Opgang': loc,
        'Lejligheder': aptNums.length,
        'Færdige': completeCount,
        'Ufuldstændige': aptNums.length - completeCount,
        'Med kommentarer': withComments,
        'Enheder installeret': `${installed}/${possible}`,
        'Fremgang %': `${pct}%`
      };
    });

    const totalComplete = summaryRows.reduce((s, r) => s + r['Færdige'], 0);
    const totalIncomplete = summaryRows.reduce((s, r) => s + r['Ufuldstændige'], 0);
    const totalComments = summaryRows.reduce((s, r) => s + r['Med kommentarer'], 0);
    const totalInstalled = summaryRows.reduce((sum, row) => {
      const [a, b] = String(row['Enheder installeret']).split('/').map(n => parseInt(n, 10) || 0);
      return [sum[0] + a, sum[1] + b];
    }, [0, 0]);
    summaryRows.push({
      'Lokation/Opgang': 'TOTAL',
      'Lejligheder': sortedApartments.length,
      'Færdige': totalComplete,
      'Ufuldstændige': totalIncomplete,
      'Med kommentarer': totalComments,
      'Enheder installeret': `${totalInstalled[0]}/${totalInstalled[1]}`,
      'Fremgang %': totalInstalled[1]
        ? `${Math.round((totalInstalled[0] / totalInstalled[1]) * 100)}%`
        : '0%'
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
    XLSX.writeFile(wb, `qapartments-devices-${date}.xlsx`);
  } catch (error) {
    console.error('Export error:', error);
    alert('Error exporting: ' + error.message);
  }
}

// Event listeners
document.getElementById('apartmentInput').addEventListener('keypress', function(e) {
  if (e.key === 'Enter') {
    goToApartment();
  }
});

document.getElementById('newDeviceInput').addEventListener('keypress', function(e) {
  if (e.key === 'Enter') {
    addDevice();
  }
});

document.getElementById('newSectionInput').addEventListener('keypress', function(e) {
  if (e.key === 'Enter') {
    addSection();
  }
});

document.getElementById('loginUsername').addEventListener('keypress', function(e) {
  if (e.key === 'Enter') {
    document.getElementById('loginPassword').focus();
  }
});

document.getElementById('loginPassword').addEventListener('keypress', function(e) {
  if (e.key === 'Enter') {
    login();
  }
});

// Initialize
initApp();
