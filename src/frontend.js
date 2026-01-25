export default `
// Real Estate App JavaScript
const API_BASE = window.location.origin;

// API Key for write operations (stored in localStorage, set via environment or user input)
let API_KEY = localStorage.getItem('api_key') || 'dev-api-key-change-in-production';
let currentPage = 1;
let typeChart, statusChart;
let isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
let currentUser = JSON.parse(localStorage.getItem('currentUser') || 'null');

// Helper function to get headers with API key or auth token for write operations
function getHeaders(includeApiKey = false) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('auth_token');
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (includeApiKey) {
    headers['X-API-Key'] = API_KEY;
  }
  return headers;
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  
  toast.textContent = message;
  toast.className = \`toast \${type}\`;
  toast.classList.remove('hidden');
  
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

function showSection(section) {
  try {
    console.log('Switching to section:', section);
    
    // Hide all sections with both class and style
    document.querySelectorAll('.section').forEach(s => {
      s.classList.add('hidden');
      s.style.display = 'none';
    });
    
    // Show selected section
    const el = document.getElementById(section);
    if (el) {
      el.classList.remove('hidden');
      el.style.display = 'block';
      console.log('Section displayed:', section);
      
      // Load section-specific data
      if (section === 'dashboard') {
        loadStats();
        loadCharts();
      } else if (section === 'properties') {
        loadProperties(1);
      } else if (section === 'agents') {
        loadAgents();
      } else if (section === 'users') {
        loadUsers();
      } else if (section === 'activity-logs') {
        loadActivityLogs();
      }
    } else {
      console.error('Section not found:', section);
      showToast('Section not found: ' + section, 'error');
    }
  } catch (e) {
    console.error('Error showing section:', e);
    showToast('Error: ' + e.message, 'error');
  }
}

// Auth Functions
function showLoginForm() {
  const modal = document.getElementById('login-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }
}

function closeLoginForm() {
  const modal = document.getElementById('login-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  try {
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    const res = await fetch(API_BASE + '/api/auth/login', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ email, password })
    });
    
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('auth_token', data.token);
      localStorage.setItem('currentUser', JSON.stringify(data.user));
      localStorage.setItem('isLoggedIn', 'true');
      currentUser = data.user;
      isLoggedIn = true;
      
      updateAuthUI();
      closeLoginForm();
      showToast('Login successful!', 'success');
      loadStats();
    } else {
      showToast('Login failed: ' + (data.error || 'Invalid credentials'), 'error');
    }
  } catch (e) {
    showToast('Login error: ' + e.message, 'error');
  }
}

function logout() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('currentUser');
  localStorage.removeItem('isLoggedIn');
  isLoggedIn = false;
  currentUser = null;
  updateAuthUI();
  showToast('Logged out successfully', 'info');
  showSection('dashboard');
}

function updateAuthUI() {
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const usersNavBtn = document.getElementById('users-nav-btn');
  
  if (isLoggedIn) {
    if (loginBtn) loginBtn.classList.add('hidden');
    if (logoutBtn) logoutBtn.classList.remove('hidden');
    // Show Users button only for admin users
    if (usersNavBtn) {
      if (currentUser && currentUser.role === 'admin') {
        usersNavBtn.classList.remove('hidden');
      } else {
        usersNavBtn.classList.add('hidden');
      }
    }
  } else {
    if (loginBtn) loginBtn.classList.remove('hidden');
    if (logoutBtn) logoutBtn.classList.add('hidden');
    if (usersNavBtn) usersNavBtn.classList.add('hidden');
  }
}

// Dark Mode
let isDarkMode = localStorage.getItem('darkMode') === 'true';

function initDarkMode() {
  if (isDarkMode) {
    document.documentElement.classList.add('dark');
    const icon = document.getElementById('dark-mode-icon');
    const btn = document.getElementById('dark-mode-btn');
    if (icon) icon.textContent = '☀️';
    if (btn) btn.innerHTML = '<span id="dark-mode-icon">☀️</span> Light Mode';
  }
}

function toggleDarkMode() {
  isDarkMode = !isDarkMode;
  localStorage.setItem('darkMode', isDarkMode.toString());
  
  if (isDarkMode) {
    document.documentElement.classList.add('dark');
    const icon = document.getElementById('dark-mode-icon');
    const btn = document.getElementById('dark-mode-btn');
    if (icon) icon.textContent = '☀️';
    if (btn) btn.innerHTML = '<span id="dark-mode-icon">☀️</span> Light Mode';
  } else {
    document.documentElement.classList.remove('dark');
    const icon = document.getElementById('dark-mode-icon');
    const btn = document.getElementById('dark-mode-btn');
    if (icon) icon.textContent = '🌙';
    if (btn) btn.innerHTML = '<span id="dark-mode-icon">🌙</span> Dark Mode';
  }
}

// Dashboard Functions
async function loadStats() {
  try {
    const res = await fetch(API_BASE + '/api/stats');
    if (!res.ok) {
      throw new Error('Failed to load stats: ' + res.status);
    }
    const data = await res.json();
    if (data.success) {
      const totalEl = document.getElementById('stat-total');
      const activeEl = document.getElementById('stat-active');
      const agentsEl = document.getElementById('stat-agents');
      const valueEl = document.getElementById('stat-value');
      
      if (totalEl) totalEl.textContent = data.data.totalProperties || 0;
      if (activeEl) activeEl.textContent = data.data.activeProperties || 0;
      if (agentsEl) agentsEl.textContent = data.data.totalAgents || 0;
      if (valueEl) valueEl.textContent = formatCurrencyM(data.data.totalValue || 0);
    } else {
      throw new Error(data.error || 'Failed to load stats');
    }
  } catch (e) {
    console.error('Error loading stats:', e);
    showToast('Error loading stats: ' + e.message, 'error');
    // Set default values on error
    const totalEl = document.getElementById('stat-total');
    const activeEl = document.getElementById('stat-active');
    const agentsEl = document.getElementById('stat-agents');
    const valueEl = document.getElementById('stat-value');
    if (totalEl) totalEl.textContent = '0';
    if (activeEl) activeEl.textContent = '0';
    if (agentsEl) agentsEl.textContent = '0';
    if (valueEl) valueEl.textContent = '0 M MMK';
  }
}

function loadCharts() {
  // This would load chart data - simplified for now
}

// Property Functions
function showAddProperty() {
  try {
    console.log('Showing add property form');
    const form = document.getElementById('property-form');
    if (form) {
      form.reset();
      showSection('add-property');
      showToast('Add property form opened', 'info');
    } else {
      console.error('Property form not found');
      showToast('Property form not found', 'error');
    }
  } catch (e) {
    console.error('Error showing add property form:', e);
    showToast('Error: ' + e.message, 'error');
  }
}

async function loadProperties(page = 1) {
  try {
    const loading = document.getElementById('loading');
    const propertiesList = document.getElementById('properties-list');
    
    loading.classList.remove('hidden');
    propertiesList.innerHTML = '';

    // Get filter values
    const filters = {};
    const search = document.getElementById('search')?.value;
    const minPrice = document.getElementById('min-price')?.value;
    const maxPrice = document.getElementById('max-price')?.value;
    const type = document.getElementById('filter-type')?.value;
    const status = document.getElementById('filter-status')?.value;
    const listingStatus = document.getElementById('filter-listing-status')?.value;
    const ward = document.getElementById('filter-ward')?.value;

    if (search) filters.search = search;
    if (minPrice) filters.minPrice = parseFloat(minPrice) * 1000000;
    if (maxPrice) filters.maxPrice = parseFloat(maxPrice) * 1000000;
    if (type) filters.type = type;
    if (status) filters.status = status;
    if (listingStatus) filters.listingStatus = listingStatus;
    if (ward) filters.ward = parseInt(ward);

    const params = new URLSearchParams({
      page: page,
      limit: 12,
      ...filters
    });

    const res = await fetch(API_BASE + '/api/properties?' + params.toString());
    const data = await res.json();
    
    loading.classList.add('hidden');
    
    if (data.success) {
      const properties = data.data || [];
      if (properties.length === 0) {
        propertiesList.innerHTML = '<p class="text-center text-gray-500 py-8">No properties found</p>';
        return;
      }

      let html = properties.map(prop => \`
        <div class="bg-white dark:bg-gray-800 p-4 rounded-lg shadow hover:shadow-lg transition-shadow">
          <div class="mb-3">
            <h3 class="font-bold text-lg mb-1">\${escapeHtml(prop.title)}</h3>
            <p class="text-blue-600 font-bold text-xl">\${formatCurrencyM(prop.price)}</p>
          </div>
          <div class="text-sm text-gray-600 dark:text-gray-400 mb-2">
            <p>📍 \${escapeHtml(prop.location)}, Ward \${prop.ward}</p>
            <div class="flex gap-2 mt-1">
              <span class="px-2 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded text-xs">\${prop.type}</span>
              <span class="px-2 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded text-xs">\${prop.status}</span>
              <span class="px-2 py-1 \${prop.listingStatus === 'Active' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : prop.listingStatus === 'Under Contract' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-gray-200 text-gray-800 dark:bg-gray-600 dark:text-gray-200'} rounded text-xs">\${prop.listingStatus}</span>
            </div>
          </div>
          <div class="text-xs text-gray-500 mb-3">
            <span>\${prop.bedrooms} bed</span> • <span>\${prop.bathrooms} bath</span> • <span>\${prop.area} sq ft</span>
          </div>
          <div class="flex gap-2">
            <button onclick="viewProperty('\${prop.id}')" class="flex-1 bg-blue-500 text-white px-3 py-1.5 rounded-md text-xs sm:text-sm hover:bg-blue-600">View</button>
            <button onclick="editProperty('\${prop.id}')" class="flex-1 bg-yellow-500 text-white px-3 py-1.5 rounded-md text-xs sm:text-sm hover:bg-yellow-600">Edit</button>
            <button onclick="deleteProperty('\${prop.id}', '\${escapeHtml(prop.title)}')" class="flex-1 bg-red-500 text-white px-3 py-1.5 rounded-md text-xs sm:text-sm hover:bg-red-600">Delete</button>
          </div>
        </div>
      \`).join('');

      propertiesList.innerHTML = html;

      // Pagination
      if (data.pagination) {
        const pagination = document.getElementById('pagination');
        let html = '';
        if (data.pagination.hasPrev) {
          html += \`<button onclick="loadProperties(\${data.pagination.page - 1})" class="px-3 sm:px-4 py-2 border dark:border-gray-600 rounded-lg text-sm">Previous</button>\`;
        }
        html += \`<span class="px-3 sm:px-4 text-sm sm:text-base">Page \${data.pagination.page} of \${data.pagination.totalPages}</span>\`;
        if (data.pagination.hasNext) {
          html += \`<button onclick="loadProperties(\${data.pagination.page + 1})" class="px-3 sm:px-4 py-2 border dark:border-gray-600 rounded-lg text-sm">Next</button>\`;
        }
        pagination.innerHTML = html;
      }
    }
  } catch (e) {
    loading.classList.add('hidden');
    showToast('Error loading properties: ' + e.message, 'error');
  }
}

function clearFilters() {
  document.getElementById('search').value = '';
  document.getElementById('min-price').value = '';
  document.getElementById('max-price').value = '';
  document.getElementById('filter-type').value = '';
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-listing-status').value = '';
  document.getElementById('filter-ward').value = '';
  loadProperties(1);
}

async function handleAddProperty(e) {
  e.preventDefault();
  try {
    const priceInput = document.getElementById('prop-price').value;
    const price = parseFloat(priceInput) * 1000000; // Convert M MMK to MMK
    
    const data = {
      title: document.getElementById('prop-title').value,
      price: price,
      ward: parseInt(document.getElementById('prop-ward').value),
      location: document.getElementById('prop-location').value,
      type: document.getElementById('prop-type').value,
      status: document.getElementById('prop-status').value,
      listingStatus: document.getElementById('prop-listing-status').value,
      bedrooms: parseInt(document.getElementById('prop-bedrooms').value) || 0,
      bathrooms: parseInt(document.getElementById('prop-bathrooms').value) || 0,
      area: parseFloat(document.getElementById('prop-area').value) || 0,
      phone: document.getElementById('prop-phone').value,
      description: document.getElementById('prop-description').value,
      images: [],
    };

    const res = await fetch(API_BASE + '/api/properties', {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (result.success) {
      showToast('Property added successfully!', 'success');
      document.getElementById('property-form').reset();
      showSection('properties');
      loadProperties(1);
    } else {
      const errorMsg = result.error || (result.errors ? JSON.stringify(result.errors) : 'Failed to add property');
      showToast('Error: ' + errorMsg, 'error');
    }
  } catch (e) {
    showToast('Error adding property: ' + e.message, 'error');
  }
}

async function viewProperty(id) {
  try {
    const loading = document.getElementById('loading');
    loading.classList.remove('hidden');
    
    const res = await fetch(API_BASE + '/api/properties/' + id);
    const data = await res.json();
    loading.classList.add('hidden');
    
    if (data.success) {
      const prop = data.data;
      const content = document.getElementById('property-detail-content');
      content.innerHTML = \`
        <div class="mb-4">
          <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4">
            <div>
              <h2 class="text-2xl sm:text-3xl font-bold mb-2">\${escapeHtml(prop.title)}</h2>
              <p class="text-xl sm:text-2xl text-blue-600 font-bold mb-2">\${formatCurrencyM(prop.price)}</p>
            </div>
            <div class="flex gap-2 mt-2 sm:mt-0">
              <button onclick="editProperty('\${prop.id}')" class="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 text-sm sm:text-base">✏️ Edit</button>
              <button onclick="deleteProperty('\${prop.id}', '\${escapeHtml(prop.title)}')" class="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 text-sm sm:text-base">🗑️ Delete</button>
            </div>
          </div>
          
          <div class="bg-gray-100 dark:bg-gray-700 p-4 rounded-lg mb-4">
            <p class="text-gray-600 dark:text-gray-300 mb-2 text-base sm:text-lg">📍 \${escapeHtml(prop.location)}, Ward \${prop.ward}</p>
            <div class="flex flex-wrap gap-2 mb-3">
              <span class="px-3 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded-full text-sm">\${prop.type}</span>
              <span class="px-3 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded-full text-sm">\${prop.status}</span>
              <span class="px-3 py-1 \${prop.listingStatus === 'Active' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : prop.listingStatus === 'Under Contract' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-gray-200 text-gray-800 dark:bg-gray-600 dark:text-gray-200'} rounded-full text-sm">\${prop.listingStatus}</span>
            </div>
          </div>
          
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 my-4">
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Bedrooms</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.bedrooms}</div>
            </div>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Bathrooms</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.bathrooms}</div>
            </div>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Area</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.area} sq ft</div>
            </div>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg shadow">
              <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Commission</div>
              <div class="text-lg sm:text-xl font-bold">\${prop.commissionPercent}%</div>
            </div>
          </div>
          
          <div class="mb-4">
            <h3 class="font-bold mb-2 text-base sm:text-lg">Description</h3>
            <p class="text-sm sm:text-base bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">\${escapeHtml(prop.description || 'No description provided')}</p>
          </div>
          
          <div class="mb-4">
            <h3 class="font-bold mb-2 text-base sm:text-lg">Contact Information</h3>
            <div class="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">
              <p class="text-sm sm:text-base"><strong>Phone:</strong> <a href="tel:\${escapeHtml(prop.phone)}" class="text-blue-600 hover:underline">\${escapeHtml(prop.phone)}</a></p>
              \${prop.agentId ? '<p class="text-sm sm:text-base mt-2"><strong>Agent ID:</strong> ' + prop.agentId.substring(0, 8) + '...</p>' : ''}
            </div>
          </div>
          
          <div class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-4">
            <p>Created: \${new Date(prop.createdAt).toLocaleString()}</p>
            <p>Last Updated: \${new Date(prop.updatedAt).toLocaleString()}</p>
          </div>
        </div>
      \`;
      showSection('property-detail');
    } else {
      showToast('Property not found', 'error');
    }
  } catch (e) {
    showToast('Error loading property: ' + e.message, 'error');
  }
}

async function editProperty(id) {
  // Implementation for edit property
  showToast('Edit property feature coming soon', 'info');
}

async function deleteProperty(id, title) {
  if (!confirm(\`Are you sure you want to delete "\${title}"?\`)) return;
  
  try {
    const res = await fetch(API_BASE + '/api/properties/' + id, {
      method: 'DELETE',
      headers: getHeaders(true)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('Property deleted successfully!', 'success');
      loadProperties(1);
      loadStats();
    } else {
      showToast('Error: ' + (result.error || 'Failed to delete property'), 'error');
    }
  } catch (e) {
    showToast('Error deleting property: ' + e.message, 'error');
  }
}

// Agent Functions
function showAddAgentForm() {
  const modal = document.getElementById('add-agent-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    // reset form
    const form = document.getElementById('agent-form');
    if (form) form.reset();
  } else {
    alert('Add Agent form not available');
  }
}

function closeAddAgentForm() {
  const modal = document.getElementById('add-agent-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function loadAgents() {
  try {
    const res = await fetch(API_BASE + '/api/agents');
    if (!res.ok) {
      throw new Error('Failed to load agents: ' + res.status);
    }
    const data = await res.json();
    if (data.success) {
      // Implementation for loading agents
      showToast('Agents loaded successfully', 'success');
    }
  } catch (e) {
    showToast('Error loading agents: ' + e.message, 'error');
  }
}

async function handleAddAgent(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('agent-name').value.trim();
    const email = document.getElementById('agent-email').value.trim();
    const phone = document.getElementById('agent-phone').value.trim();
    const license = document.getElementById('agent-license').value.trim();
    const experience = parseInt(document.getElementById('agent-experience').value) || 0;

    const payload = {
      name: name,
      email: email,
      phone: phone,
      license: license,
      experience: experience,
      commissionPercent: 2.5 // Default commission
    };

    const res = await fetch(API_BASE + '/api/agents', {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('Agent added successfully!', 'success');
      closeAddAgentForm();
      loadAgents();
    } else {
      showToast('Error: ' + (result.error || 'Failed to add agent'), 'error');
    }
  } catch (e) {
    showToast('Error adding agent: ' + e.message, 'error');
  }
}

// User Management Functions
function showAddUserForm() {
  const modal = document.getElementById('add-user-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    // reset form
    const form = document.getElementById('user-form');
    if (form) form.reset();
  } else {
    alert('Add User form not available');
  }
}

function closeAddUserForm() {
  const modal = document.getElementById('add-user-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function loadUsers() {
  try {
    const loading = document.getElementById('loading-users');
    const usersList = document.getElementById('users-list');
    
    loading.classList.remove('hidden');
    usersList.innerHTML = '';

    const res = await fetch(API_BASE + '/api/users', {
      headers: getHeaders()
    });
    
    if (!res.ok) {
      throw new Error('Failed to load users: ' + res.status);
    }
    
    const data = await res.json();
    loading.classList.add('hidden');
    
    if (data.success) {
      const users = data.data || [];
      if (users.length === 0) {
        usersList.innerHTML = '<p class="text-center text-gray-500 py-8">No users found</p>';
        return;
      }

      let html = \`
        <div class="overflow-x-auto">
          <table class="w-full text-sm sm:text-base">
            <thead>
              <tr class="border-b dark:border-gray-700">
                <th class="text-left p-2">Name</th>
                <th class="text-left p-2">Email</th>
                <th class="text-left p-2">Role</th>
                <th class="text-left p-2">Created</th>
                <th class="text-left p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
      \`;

      users.forEach(user => {
        const roleColor = user.role === 'admin' ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' : 
                        user.role === 'agent' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' : 
                        'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200';
        
        html += \`
          <tr class="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
            <td class="p-2">\${escapeHtml(user.name)}</td>
            <td class="p-2">\${escapeHtml(user.email)}</td>
            <td class="p-2">
              <span class="px-2 py-1 rounded-full text-xs \${roleColor}">\${user.role}</span>
            </td>
            <td class="p-2 text-xs">\${new Date(user.createdAt).toLocaleDateString()}</td>
            <td class="p-2">
              <div class="flex gap-1">
                <button onclick="updateUserRole('\${user.id}', '\${user.role}')" class="px-2 py-1 bg-yellow-500 text-white rounded text-xs hover:bg-yellow-600">Change Role</button>
                \${user.id !== currentUser?.id ? \`<button onclick="deleteUser('\${user.id}', '\${escapeHtml(user.name)}')" class="px-2 py-1 bg-red-500 text-white rounded text-xs hover:bg-red-600">Delete</button>\` : ''}
              </div>
            </td>
          </tr>
        \`;
      });

      html += '</tbody></table></div>';
      usersList.innerHTML = html;
    } else {
      throw new Error(data.error || 'Failed to load users');
    }
  } catch (e) {
    console.error('Error loading users:', e);
    const usersList = document.getElementById('users-list');
    usersList.innerHTML = '<p class="text-center text-red-500 py-8">Error loading users: ' + e.message + '</p>';
  }
}

async function handleAddUser(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('user-name').value.trim();
    const email = document.getElementById('user-email').value.trim();
    const password = document.getElementById('user-password').value;
    const role = document.getElementById('user-role').value;

    const payload = {
      name: name,
      email: email,
      password: password,
      role: role
    };

    const res = await fetch(API_BASE + '/api/users/register', {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('User added successfully!', 'success');
      closeAddUserForm();
      loadUsers();
    } else {
      showToast('Error: ' + (result.error || 'Failed to add user'), 'error');
    }
  } catch (e) {
    showToast('Error adding user: ' + e.message, 'error');
  }
}

async function updateUserRole(userId, currentRole) {
  const newRole = prompt(\`Change role from "\${currentRole}" to:\n1. admin\n2. agent\n3. user\n\nEnter number (1-3):\`);
  
  if (!newRole) return;
  
  const roleMap = { '1': 'admin', '2': 'agent', '3': 'user' };
  const selectedRole = roleMap[newRole];
  
  if (!selectedRole || selectedRole === currentRole) {
    showToast('Invalid selection or no change made', 'error');
    return;
  }

  try {
    const res = await fetch(API_BASE + '/api/users/' + userId + '/role', {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify({ role: selectedRole })
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('User role updated successfully!', 'success');
      loadUsers();
    } else {
      showToast('Error: ' + (result.error || 'Failed to update role'), 'error');
    }
  } catch (e) {
    showToast('Error updating role: ' + e.message, 'error');
  }
}

async function deleteUser(userId, userName) {
  if (!confirm(\`Are you sure you want to delete user "\${userName}"? This action cannot be undone.\`)) return;

  try {
    const res = await fetch(API_BASE + '/api/users/' + userId, {
      method: 'DELETE',
      headers: getHeaders(true)
    });
    
    const result = await res.json();
    if (result.success) {
      showToast('User deleted successfully!', 'success');
      loadUsers();
    } else {
      showToast('Error: ' + (result.error || 'Failed to delete user'), 'error');
    }
  } catch (e) {
    showToast('Error deleting user: ' + e.message, 'error');
  }
}

// Logo Management Functions
function showLogoUploadModal() {
  const modal = document.getElementById('logo-upload-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    // Reset preview
    const preview = document.getElementById('preview-image');
    preview.classList.add('hidden');
    preview.src = '';
  }
}

function closeLogoUploadModal() {
  const modal = document.getElementById('logo-upload-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

function uploadLogo() {
  const fileInput = document.getElementById('logo-file');
  const file = fileInput.files[0];
  
  if (!file) {
    showToast('Please select a file first', 'error');
    return;
  }

  // Check file size (2MB limit)
  if (file.size > 2 * 1024 * 1024) {
    showToast('File size must be less than 2MB', 'error');
    return;
  }

  // Check file type
  if (!file.type.startsWith('image/')) {
    showToast('Please select an image file', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const logoData = e.target.result;
    
    // Save to localStorage
    localStorage.setItem('appLogo', logoData);
    
    // Update logo display
    updateLogoDisplay(logoData);
    
    // Close modal
    closeLogoUploadModal();
    
    showToast('Logo updated successfully!', 'success');
  };
  
  reader.readAsDataURL(file);
}

function resetLogo() {
  // Remove from localStorage
  localStorage.removeItem('appLogo');
  
  // Reset to default
  const defaultLogo = "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiByeD0iOCIgZmlsbD0iIzRmNDZlNSIvPgo8cGF0aCBkPSJNMjAgMTBDMTguOSAxMCAxOCAxMC45IDE4IDEyVjIwQzE4IDIxLjEgMTguOSAyMiAyMCAyMkMyMS4xIDIyIDIyIDIxLjEgMjIgMjBWMTJDMjIgMTAuOSAyMS4xIDEwIDIwIDEwWiIgZmlsbD0id2hpdGUiLz4KPHBhdGggZD0iTTEwIDIwQzguOSAyMCA4IDIwLjkgOCAyMlYzMkM4IDMzLjEgOC45IDM0IDEwIDM0SDMwQzMxLjEgMzQgMzIgMzMuMSAzMiAzMlYyMkMzMiAyMC45IDMxLjEgMjAgMzAgMjBIMTBaIiBmaWxsPSJ3aGl0ZSIvPgo8L3N2Zz4K";
  
  // Update display
  updateLogoDisplay(defaultLogo);
  
  // Close modal
  closeLogoUploadModal();
  
  showToast('Logo reset to default', 'info');
}

function updateLogoDisplay(logoData) {
  const logoImg = document.getElementById('app-logo');
  if (logoImg && logoData) {
    logoImg.src = logoData;
  }
}

function loadSavedLogo() {
  const savedLogo = localStorage.getItem('appLogo');
  if (savedLogo) {
    updateLogoDisplay(savedLogo);
  }
}

// Utility Functions
function formatCurrencyM(amount) {
  const millions = amount / 1000000;
  return new Intl.NumberFormat('en-MM', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1 
  }).format(millions) + ' M MMK';
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Activity Logs
async function loadActivityLogs() {
  try {
    const res = await fetch(API_BASE + '/api/activity-logs', {
      headers: getHeaders()
    });
    const data = await res.json();
    if (data.success) {
      // Implementation for loading activity logs
      showToast('Activity logs loaded', 'success');
    }
  } catch (e) {
    showToast('Error loading activity logs', 'error');
  }
}

// Suggestion Functions
function showSuggestionForm() {
  const modal = document.getElementById('suggestion-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
  }
}

function closeSuggestionForm() {
  const modal = document.getElementById('suggestion-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function handleSuggestion(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('suggest-name').value.trim();
    const email = document.getElementById('suggest-email').value.trim();
    const message = document.getElementById('suggest-message').value.trim();

    const payload = { name, email, message };

    const res = await fetch(API_BASE + '/api/suggestions', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (result.success) {
      showToast('Suggestion sent — thank you!', 'success');
      closeSuggestionForm();
    } else {
      showToast('Error: ' + (result.error || 'Failed to send suggestion'), 'error');
    }
  } catch (err) {
    showToast('Error sending suggestion: ' + (err.message || String(err)), 'error');
  }
}

// Excel Export
async function exportToExcel() {
  try {
    showToast('Exporting to Excel...', 'info');
    const res = await fetch(API_BASE + '/api/properties/export', {
      headers: getHeaders()
    });
    
    if (res.ok) {
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'properties-export.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast('Excel export completed!', 'success');
    } else {
      throw new Error('Export failed');
    }
  } catch (e) {
    showToast('Error exporting to Excel: ' + e.message, 'error');
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

function initialize() {
  try {
    // Set up form event listeners
    const propertyForm = document.getElementById('property-form');
    if (propertyForm) {
      propertyForm.addEventListener('submit', handleAddProperty);
    }
    
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', handleLogin);
    }

    const userForm = document.getElementById('user-form');
    if (userForm) {
      userForm.addEventListener('submit', handleAddUser);
    }

    const suggestionForm = document.getElementById('suggestion-form');
    if (suggestionForm) {
      suggestionForm.addEventListener('submit', handleSuggestion);
    }

    const agentForm = document.getElementById('agent-form');
    if (agentForm) {
      agentForm.addEventListener('submit', handleAddAgent);
    }

    // Close modal when clicking outside
    const loginModal = document.getElementById('login-modal');
    if (loginModal) {
      loginModal.addEventListener('click', (e) => {
        if (e.target === loginModal) {
          closeLoginForm();
        }
      });
    }

    const addUserModal = document.getElementById('add-user-modal');
    if (addUserModal) {
      addUserModal.addEventListener('click', (e) => {
        if (e.target === addUserModal) {
          closeAddUserForm();
        }
      });
    }

    const logoUploadModal = document.getElementById('logo-upload-modal');
    if (logoUploadModal) {
      logoUploadModal.addEventListener('click', (e) => {
        if (e.target === logoUploadModal) {
          closeLogoUploadModal();
        }
      });
    }

    const suggestionModal = document.getElementById('suggestion-modal');
    if (suggestionModal) {
      suggestionModal.addEventListener('click', (e) => {
        if (e.target === suggestionModal) {
          closeSuggestionForm();
        }
      });
    }

    const addAgentModal = document.getElementById('add-agent-modal');
    if (addAgentModal) {
      addAgentModal.addEventListener('click', (e) => {
        if (e.target === addAgentModal) {
          closeAddAgentForm();
        }
      });
    }

    // Logo file input preview
    const logoFileInput = document.getElementById('logo-file');
    if (logoFileInput) {
      logoFileInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        const preview = document.getElementById('preview-image');
        
        if (file && file.type.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = function(e) {
            preview.src = e.target.result;
            preview.classList.remove('hidden');
          };
          reader.readAsDataURL(file);
        } else {
          preview.classList.add('hidden');
          preview.src = '';
        }
      });
    }
    
    // Update auth UI
    updateAuthUI();
    
    // Load saved logo
    loadSavedLogo();
    
    // Initialize dark mode safely
    initDarkMode();
    
    // Load initial data
    loadStats();
    
    // Show dashboard by default
    showSection('dashboard');
  } catch (e) {
    console.error('Initialization error:', e);
    showToast('Error initializing application: ' + e.message, 'error');
  }

  // Make functions globally accessible for onclick handlers
  window.showSection = showSection;
  window.showAddProperty = showAddProperty;
  window.toggleDarkMode = toggleDarkMode;
  window.exportToExcel = exportToExcel;
  window.showLoginForm = showLoginForm;
  window.closeLoginForm = closeLoginForm;
  window.logout = logout;
  window.viewProperty = viewProperty;
  window.editProperty = editProperty;
  window.deleteProperty = deleteProperty;
  window.loadProperties = loadProperties;
  window.clearFilters = clearFilters;
  window.showAddAgentForm = showAddAgentForm;
  window.closeAddAgentForm = closeAddAgentForm;
  window.showAddUserForm = showAddUserForm;
  window.closeAddUserForm = closeAddUserForm;
  window.loadUsers = loadUsers;
  window.updateUserRole = updateUserRole;
  window.deleteUser = deleteUser;
  window.showLogoUploadModal = showLogoUploadModal;
  window.closeLogoUploadModal = closeLogoUploadModal;
  window.uploadLogo = uploadLogo;
  window.resetLogo = resetLogo;
  window.showSuggestionForm = showSuggestionForm;
  window.closeSuggestionForm = closeSuggestionForm;
}
`;
