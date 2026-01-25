import { renderPropertyCard } from './components/card.js';
import { buildPropertiesUrl, resetFilterInputs } from './components/filters.js';
import { showAddProperty as moduleShowAddProperty, initForms } from './components/form.js';
import { initUsers, loadUsers as moduleLoadUsers } from './components/users.js';
import { escapeHtml, formatCurrencyM } from './components/utils.js';

const API_BASE = window.location.origin;
let currentPage = 1;
let isDarkMode = localStorage.getItem('darkMode') === 'true';
let typeChart = null;
let statusChart = null;

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast ${type}`;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

function initDarkMode() {
  if (isDarkMode) {
    document.body.classList.add('dark-mode');
  }
  const icon = document.getElementById('dark-mode-icon');
  const btn = document.getElementById('dark-mode-btn');
  if (icon && btn) {
    if (isDarkMode) {
      icon.textContent = '🌙';
      btn.innerHTML = '<span id="dark-mode-icon">🌙</span> Dark Mode';
    } else {
      icon.textContent = '☀️';
      btn.innerHTML = '<span id="dark-mode-icon">☀️</span> Light Mode';
    }
  }
}

function toggleDarkMode() {
  isDarkMode = !isDarkMode;
  localStorage.setItem('darkMode', isDarkMode);
  document.body.classList.toggle('dark-mode');
  const icon = document.getElementById('dark-mode-icon');
  const btn = document.getElementById('dark-mode-btn');
  if (icon && btn) {
    if (isDarkMode) {
      icon.textContent = '🌙';
      btn.innerHTML = '<span id="dark-mode-icon">🌙</span> Dark Mode';
    } else {
      icon.textContent = '☀️';
      btn.innerHTML = '<span id="dark-mode-icon">☀️</span> Light Mode';
    }
  }
}

function loadLogo() {
  const img = document.getElementById('logo');
  const url = localStorage.getItem('app_logo_url');
  if (url && img) {
    img.src = url;
    img.style.display = 'inline-block';
  }
}

function changeLogo() {
  const url = prompt('Enter logo image URL (or cancel to remove):');
  const img = document.getElementById('logo');
  if (!url) {
    localStorage.removeItem('app_logo_url');
    if (img) { img.style.display = 'none'; img.src = ''; }
    return;
  }
  try {
    const u = new URL(url);
    localStorage.setItem('app_logo_url', u.toString());
    if (img) { img.src = u.toString(); img.style.display = 'inline-block'; }
    showToast('Logo updated', 'success');
  } catch (e) {
    showToast('Invalid URL', 'error');
  }
}

function showSection(section) {
  document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));
  const el = document.getElementById(section);
  if (el) {
    el.classList.remove('hidden');
    if (section === 'dashboard') {
      loadStats();
      loadCharts();
    } else if (section === 'properties') {
      loadProperties(1);
    } else if (section === 'agents') {
      loadAgents();
    } else if (section === 'users') {
      if (window.loadUsers) window.loadUsers();
      else if (moduleLoadUsers) moduleLoadUsers();
    } else if (section === 'activity-logs') {
      loadActivityLogs();
    }
  }
}

async function loadStats() {
  try {
    const res = await fetch(API_BASE + '/api/stats');
    const data = await res.json();
    if (data && data.success) {
      document.getElementById('stat-total').textContent = data.data.totalProperties || '0';
      document.getElementById('stat-active').textContent = data.data.activeProperties || '0';
      document.getElementById('stat-agents').textContent = data.data.totalAgents || '0';
      document.getElementById('stat-value').textContent = formatCurrencyM(data.data.totalValue || 0);
    }
  } catch (e) {
    console.error('Error loading stats', e);
  }
}

async function loadCharts() {
  // Keep minimal chart logic; avoid complex templates here
  try {
    const res = await fetch(API_BASE + '/api/properties');
    const data = await res.json();
    if (!data || !data.success) return;
    const properties = data.data || [];
    const typeCounts = properties.reduce((acc, p) => { acc[p.type] = (acc[p.type] || 0) + 1; return acc; }, {});
    const statusCounts = properties.reduce((acc, p) => { acc[p.status] = (acc[p.status] || 0) + 1; return acc; }, {});
    // Chart rendering left minimal: caller can include Chart.js in page if needed
  } catch (e) {
    console.error('Error loading charts', e);
  }
}

async function loadProperties(page = 1) {
  currentPage = page;
  const loading = document.getElementById('loading');
  const list = document.getElementById('properties-list');
  if (loading) loading.classList.remove('hidden');
  if (list) list.innerHTML = '';

  try {
    const url = buildPropertiesUrl(page);
    const res = await fetch(url);
    const data = await res.json();
    if (loading) loading.classList.add('hidden');
    if (data && data.success) {
      if (!data.data || data.data.length === 0) {
        if (list) list.innerHTML = '<p class="col-span-full text-center text-gray-500 py-8">No properties found</p>';
        return;
      }
      if (list) list.innerHTML = data.data.map(renderPropertyCard).join('');
      // Pagination
      if (data.pagination) {
        const pagination = document.getElementById('pagination');
        if (pagination) {
          let html = '';
          if (data.pagination.hasPrev) {
            html += `<button data-action="page" data-page="${data.pagination.page - 1}" class="px-3 sm:px-4 py-2 border rounded text-sm">Previous</button>`;
          }
          html += ` <span class="px-3 sm:px-4 text-sm sm:text-base">Page ${data.pagination.page} of ${data.pagination.totalPages}</span>`;
          if (data.pagination.hasNext) {
            html += `<button data-action="page" data-page="${data.pagination.page + 1}" class="px-3 sm:px-4 py-2 border rounded text-sm">Next</button>`;
          }
          pagination.innerHTML = html;
        }
      }
    }
  } catch (e) {
    if (loading) loading.classList.add('hidden');
    showToast('Error loading properties: ' + e.message, 'error');
  }
}

function clearFilters() {
  resetFilterInputs();
  loadProperties(1);
}

async function viewProperty(id) {
  try {
    const loading = document.getElementById('loading');
    if (loading) loading.classList.remove('hidden');
    const res = await fetch(API_BASE + '/api/properties/' + id);
    const data = await res.json();
    if (loading) loading.classList.add('hidden');
    if (data && data.success) {
      const prop = data.data;
      const content = document.getElementById('property-detail-content');
      if (!content) return;
      // Build a safe detail view using only ASCII in the template
      content.innerHTML = `
        <div class="mb-4">
          <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4">
            <div>
              <h2 class="text-2xl sm:text-3xl font-bold mb-2">${escapeHtml(prop.title || '')}</h2>
              <p class="text-xl sm:text-2xl text-blue-600 font-bold mb-2">${formatCurrencyM(prop.price || 0)}</p>
            </div>
            <div class="flex gap-2 mt-2 sm:mt-0">
              <button data-action="edit-property" data-id="${prop.id}" class="px-4 py-2 bg-yellow-500 text-white rounded hover:bg-yellow-600 text-sm sm:text-base">Edit</button>
              <button data-action="delete-property" data-id="${prop.id}" data-title="${escapeHtml(prop.title || '')}" class="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 text-sm sm:text-base">Delete</button>
            </div>
          </div>

          <div class="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg mb-4">
            <p class="text-gray-600 mb-2 text-base">${escapeHtml(prop.location || '')}, Ward ${prop.ward || ''}</p>
            <div class="flex flex-wrap gap-2 mb-3">
              <span class="px-3 py-1 bg-blue-100 text-blue-800 rounded text-sm">${escapeHtml(prop.type || '')}</span>
              <span class="px-3 py-1 bg-green-100 text-green-800 rounded text-sm">${escapeHtml(prop.status || '')}</span>
              <span class="px-3 py-1 bg-gray-100 text-gray-800 rounded text-sm">${escapeHtml(prop.listingStatus || '')}</span>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 my-4">
            <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
              <div class="text-xs sm:text-sm text-gray-500">Bedrooms</div>
              <div class="text-lg sm:text-xl font-bold">${prop.bedrooms || ''}</div>
            </div>
            <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
              <div class="text-xs sm:text-sm text-gray-500">Bathrooms</div>
              <div class="text-lg sm:text-xl font-bold">${prop.bathrooms || ''}</div>
            </div>
            <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
              <div class="text-xs sm:text-sm text-gray-500">Area</div>
              <div class="text-lg sm:text-xl font-bold">${prop.area || ''} sq ft</div>
            </div>
            <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
              <div class="text-xs sm:text-sm text-gray-500">Commission</div>
              <div class="text-lg sm:text-xl font-bold">${prop.commissionPercent || ''}%</div>
            </div>
          </div>

          <div class="mb-4">
            <h3 class="font-bold mb-2 text-base sm:text-lg">Description</h3>
            <p class="text-sm sm:text-base bg-gray-50 dark:bg-gray-800 p-3 rounded">${escapeHtml(prop.description || 'No description provided')}</p>
          </div>

          <div class="mb-4">
            <h3 class="font-bold mb-2 text-base sm:text-lg">Contact Information</h3>
            <div class="bg-gray-50 dark:bg-gray-800 p-3 rounded">
              <p class="text-sm sm:text-base"><strong>Phone:</strong> <a href="tel:${escapeHtml(prop.phone || '')}" class="text-blue-600 hover:underline">${escapeHtml(prop.phone || '')}</a></p>
            </div>
          </div>

          <div class="text-xs sm:text-sm text-gray-500 mt-4">
            <p>Created: ${new Date(prop.createdAt).toLocaleString()}</p>
            <p>Last Updated: ${new Date(prop.updatedAt).toLocaleString()}</p>
          </div>
        </div>
      `;
      showSection('property-detail');
    } else {
      showToast('Property not found', 'error');
    }
  } catch (e) {
    showToast('Error loading property: ' + e.message, 'error');
  }
}

async function editProperty(id) {
  try {
    const loading = document.getElementById('loading');
    if (loading) loading.classList.remove('hidden');
    const res = await fetch(API_BASE + '/api/properties/' + id);
    const data = await res.json();
    if (loading) loading.classList.add('hidden');
    if (data && data.success) {
      const prop = data.data;
      const form = document.getElementById('edit-property-form');
      if (!form) return;
      form.innerHTML = `
        <div class="mb-4 p-4 bg-blue-50 dark:bg-blue-900 rounded">
          <p class="text-sm text-blue-800">Editing: <strong>${escapeHtml(prop.title || '')}</strong></p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label class="block mb-2 text-sm sm:text-base">Title *</label>
            <input type="text" id="edit-title" value="${escapeHtml(prop.title || '')}" required class="w-full border p-2 rounded text-sm sm:text-base">
          </div>
          <div>
            <label class="block mb-2 text-sm sm:text-base">Price (M MMK) *</label>
            <input type="number" id="edit-price" value="${((prop.price || 0) / 1000000).toFixed(1)}" required step="0.1" class="w-full border p-2 rounded text-sm sm:text-base">
            <small class="text-xs text-gray-500">Enter in millions (e.g., 500 for 500M MMK)</small>
          </div>
          <div>
            <label class="block mb-2 text-sm sm:text-base">Ward *</label>
            <input type="number" id="edit-ward" value="${prop.ward || ''}" required min="1" max="100" class="w-full border p-2 rounded text-sm sm:text-base">
          </div>
          <div>
            <label class="block mb-2 text-sm sm:text-base">Bedrooms</label>
            <input type="number" id="edit-bedrooms" value="${prop.bedrooms || ''}" min="0" class="w-full border p-2 rounded text-sm sm:text-base">
          </div>
          <div>
            <label class="block mb-2 text-sm sm:text-base">Bathrooms</label>
            <input type="number" id="edit-bathrooms" value="${prop.bathrooms || ''}" min="0" class="w-full border p-2 rounded text-sm sm:text-base">
          </div>
          <div class="md:col-span-2">
            <label class="block mb-2 text-sm sm:text-base">Description</label>
            <textarea id="edit-description" rows="4" class="w-full border p-2 rounded text-sm sm:text-base">${escapeHtml(prop.description || '')}</textarea>
          </div>
        </div>
        <div class="mt-3">
          <button data-action="save-edit" data-id="${prop.id}" class="px-4 py-2 bg-green-600 text-white rounded">Save</button>
          <button data-action="cancel-edit" class="px-4 py-2 ml-2 border rounded">Cancel</button>
        </div>
      `;
      showSection('edit-property');
    }
  } catch (e) {
    showToast('Error loading property for edit: ' + e.message, 'error');
  }
}

async function deleteProperty(id, title) {
  if (!confirm(`Delete property "${title}"? This action cannot be undone.`)) return;
  try {
    const res = await fetch(API_BASE + '/api/properties/' + id, { method: 'DELETE' });
    const data = await res.json();
    if (data && data.success) {
      showToast('Property deleted', 'success');
      loadProperties(currentPage);
    } else {
      showToast('Delete failed', 'error');
    }
  } catch (e) {
    showToast('Error deleting property: ' + e.message, 'error');
  }
}

async function saveEdit(id) {
  const title = document.getElementById('edit-title')?.value || '';
  const price = parseFloat(document.getElementById('edit-price')?.value || '0') * 1000000;
  const ward = parseInt(document.getElementById('edit-ward')?.value || '0', 10);
  const bedrooms = parseInt(document.getElementById('edit-bedrooms')?.value || '0', 10);
  const bathrooms = parseInt(document.getElementById('edit-bathrooms')?.value || '0', 10);
  const description = document.getElementById('edit-description')?.value || '';
  try {
    const res = await fetch(API_BASE + '/api/properties/' + id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, price, ward, bedrooms, bathrooms, description })
    });
    const data = await res.json();
    if (data && data.success) {
      showToast('Property updated', 'success');
      loadProperties(currentPage);
      showSection('properties');
    } else {
      showToast('Update failed', 'error');
    }
  } catch (e) {
    showToast('Error updating property: ' + e.message, 'error');
  }
}

// Minimal stubs for agents/activity until modules implemented
async function loadAgents() { /* Implement agent loading if needed */ }
async function loadActivityLogs() { /* Implement activity logs loading if needed */ }

// Delegated click handler for data-action attributes
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.getAttribute('data-action');
  const id = btn.getAttribute('data-id');
  switch (action) {
    case 'page':
      loadProperties(parseInt(btn.getAttribute('data-page') || '1', 10));
      break;
    case 'show-section':
      showSection(btn.getAttribute('data-section'));
      break;
    case 'add-property':
      moduleShowAddProperty();
      break;
    case 'edit-property':
      if (id) editProperty(id);
      break;
    case 'delete-property':
      deleteProperty(id, btn.getAttribute('data-title') || '');
      break;
    case 'save-edit':
      if (id) saveEdit(id);
      break;
    case 'cancel-edit':
      showSection('properties');
      break;
    case 'clear-filters':
      clearFilters();
      break;
    case 'change-logo':
      changeLogo();
      break;
    case 'toggle-dark':
      toggleDarkMode();
      break;
    default:
      // Unknown action
      break;
  }
});

// Initialize small pieces on load
window.addEventListener('DOMContentLoaded', () => {
  initDarkMode();
  loadLogo();
  initForms();
  initUsers();
  // load default section
  const initial = document.querySelector('.section:not(.hidden)');
  if (!initial) showSection('dashboard');
});

// Expose a few helpers globally for backward compatibility
window.loadProperties = loadProperties;
window.viewProperty = viewProperty;
window.editProperty = editProperty;
window.deleteProperty = deleteProperty;
window.changeLogo = changeLogo;
window.toggleDarkMode = toggleDarkMode;
window.clearFilters = clearFilters;

export {
  loadProperties,
  viewProperty,
  editProperty,
  deleteProperty
};
