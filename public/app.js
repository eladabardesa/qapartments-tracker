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
  document.getElementById('mainHeader').style.display = 'none';
  document.getElementById('adminView').classList.remove('active');
  document.getElementById('apartmentsListView').classList.remove('active');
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
function showHome() {
  document.getElementById('mainHeader').style.display = 'block';
  document.getElementById('apartmentView').classList.remove('active');
  document.getElementById('adminView').classList.remove('active');
  document.getElementById('apartmentsListView').classList.remove('active');
  populateSectionSelect();
}

function showApartmentsList() {
  document.getElementById('mainHeader').style.display = 'none';
  document.getElementById('apartmentsListView').classList.add('active');
  renderApartmentsList();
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
  document.getElementById('mainHeader').style.display = 'none';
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

// Excel Export (.xlsx) - local library, proper UTF-8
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

    const sortedApartments = Object.keys(apartmentData).sort((a, b) => {
      const numA = parseInt(a) || 0;
      const numB = parseInt(b) || 0;
      return numA - numB;
    });

    const exportData = [];
    sortedApartments.forEach(aptNum => {
      const aptData = apartmentData[aptNum];
      const aptDevices = aptData.devices || {};
      const installed = devices.filter(d => aptDevices[d]).length;
      const row = {
        'Apartment': aptNum,
        'Section/Étage': aptData.section || 'Not assigned',
        'Comments': aptData.comments || '',
        'Last Modified By': aptData.last_modified_by || '',
        'Last Modified': aptData.last_modified ? formatDate(aptData.last_modified) : ''
      };
      devices.forEach(device => {
        row[device] = aptDevices[device] ? 'Yes' : 'No';
      });
      row['Total Installed'] = `${installed}/${devices.length}`;
      row['Progress %'] = `${Math.round((installed / devices.length) * 100)}%`;
      exportData.push(row);
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = [
      { wch: 12 }, { wch: 20 }, { wch: 30 }, { wch: 15 }, { wch: 20 },
      ...devices.map(() => ({ wch: 15 })),
      { wch: 15 }, { wch: 12 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Q Apartments Devices');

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
