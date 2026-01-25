

    // expose selected module functions to global window for existing onclick handlers
    window.showAddProperty = moduleShowAddProperty;
    window.handleAddProperty = moduleHandleAddProperty;
    window.handleUpdateProperty = moduleHandleUpdateProperty;

    const API_BASE = window.location.origin;
    let currentPage = 1;
    let typeChart, statusChart;
    let isDarkMode = localStorage.getItem('darkMode') === 'true';

    // Initialize dark mode
    function initDarkMode() {
      if (isDarkMode) {
        document.body.classList.add('dark-mode');
        document.getElementById('dark-mode-icon').textContent = 'â˜€ï¸';
        document.getElementById('dark-mode-btn').innerHTML = '<span id="dark-mode-icon">â˜€ï¸</span> Light Mode';
      }
    }

    function toggleDarkMode() {
      isDarkMode = !isDarkMode;
      localStorage.setItem('darkMode', isDarkMode);
      document.body.classList.toggle('dark-mode');
      const icon = document.getElementById('dark-mode-icon');
      const btn = document.getElementById('dark-mode-btn');
      if (isDarkMode) {
        icon.textContent = 'â˜€ï¸';
        btn.innerHTML = '<span id="dark-mode-icon">â˜€ï¸</span> Light Mode';
      } else {
        icon.textContent = 'ðŸŒ™';
        btn.innerHTML = '<span id="dark-mode-icon">ðŸŒ™</span> Dark Mode';
      }
    }

    // Logo management (client-side only)
    function changeLogo() {
      const url = prompt('Enter logo image URL (or cancel to remove):');
      const img = document.getElementById('logo');
      if (!url) {
        localStorage.removeItem('app_logo_url');
        if (img) { img.style.display = 'none'; img.src = ''; }
        return;
      }
      try {
        // Basic validation
        const u = new URL(url);
        localStorage.setItem('app_logo_url', u.toString());
        if (img) { img.src = u.toString(); img.style.display = 'inline-block'; }
        showToast('Logo updated', 'success');
      } catch (e) {
        showToast('Invalid URL', 'error');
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

    initDarkMode();

    function showToast(message, type = 'info') {
      const toast = document.getElementById('toast');
      toast.textContent = message;
      toast.className = `toast ${type}`;
      toast.classList.remove('hidden');
      setTimeout(() => toast.classList.add('hidden'), 3000);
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
          // load users via users module
          if (window.loadUsers) window.loadUsers();
        } else if (section === 'activity-logs') {
          loadActivityLogs();
        }
      }
    }

    function showAddProperty() {
      document.getElementById('property-form').reset();
      showSection('add-property');
    }

    async function loadStats() {
      try {
        const res = await fetch(API_BASE + '/api/stats');
        const data = await res.json();
        if (data.success) {
          document.getElementById('stat-total').textContent = data.data.totalProperties;
          document.getElementById('stat-active').textContent = data.data.activeProperties;
          document.getElementById('stat-agents').textContent = data.data.totalAgents;
          document.getElementById('stat-value').textContent = formatCurrencyM(data.data.totalValue);
        }
      } catch (e) {
        showToast('Error loading stats: ' + e.message, 'error');
      }
    }

    async function loadCharts() {
      try {
        const res = await fetch(API_BASE + '/api/properties');
        const data = await res.json();
        if (data.success) {
          const properties = data.data;
          
          // Type chart
          const typeCounts = properties.reduce((acc, p) => {
            acc[p.type] = (acc[p.type] || 0) + 1;
            return acc;
          }, {});
          
          if (typeChart) typeChart.destroy();
          const typeCtx = document.getElementById('typeChart').getContext('2d');
          typeChart = new Chart(typeCtx, {
            type: 'doughnut',
            data: {
              labels: Object.keys(typeCounts),
              datasets: [{
                data: Object.values(typeCounts),
                backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444']
              }]
            }
          });

          // Status chart
          const statusCounts = properties.reduce((acc, p) => {
            acc[p.status] = (acc[p.status] || 0) + 1;
            return acc;
          }, {});
          
          if (statusChart) statusChart.destroy();
          const statusCtx = document.getElementById('statusChart').getContext('2d');
          statusChart = new Chart(statusCtx, {
            type: 'bar',
            data: {
              labels: Object.keys(statusCounts),
              datasets: [{
                label: 'Properties',
                data: Object.values(statusCounts),
                backgroundColor: ['#3b82f6', '#10b981']
              }]
            }
          });
        }
      } catch (e) {
        console.error('Error loading charts:', e);
      }
    }

    async function loadProperties(page = 1) {
      currentPage = page;
      const loading = document.getElementById('loading');
      const list = document.getElementById('properties-list');
      loading.classList.remove('hidden');
      list.innerHTML = '';

      try {
        const search = document.getElementById('search')?.value || '';
        const minPrice = document.getElementById('min-price')?.value || '';
        const maxPrice = document.getElementById('max-price')?.value || '';
        const type = document.getElementById('filter-type')?.value || '';
        const status = document.getElementById('filter-status')?.value || '';
        const listingStatus = document.getElementById('filter-listing-status')?.value || '';
        const ward = document.getElementById('filter-ward')?.value || '';
        
        const url = buildPropertiesUrl(page);

        const res = await fetch(url);
        const data = await res.json();
        loading.classList.add('hidden');
        
        if (data.success) {
          if (data.data.length === 0) {
            list.innerHTML = '<p class="col-span-full text-center text-gray-500 py-8">No properties found</p>';
            return;
          }

          list.innerHTML = data.data.map(renderPropertyCard).join('');

          // Pagination
          if (data.pagination) {
            const pagination = document.getElementById('pagination');
            let html = '';
            if (data.pagination.hasPrev) {
              html += `<button data-action="page" data-page="${data.pagination.page - 1}" class="px-3 sm:px-4 py-2 border rounded text-sm">Previous</button>`;
            }
            html += ` <span class="px-3 sm:px-4 text-sm sm:text-base">á€…á€¬á€™á€»á€€á€ºá€”á€¾á€¯á€”á€ºá€¸ ${data.pagination.page} á€™á€¾ ${data.pagination.totalPages}</span>`;
            if (data.pagination.hasNext) {
              html += `<button data-action="page" data-page="${data.pagination.page + 1}" class="px-3 sm:px-4 py-2 border rounded text-sm">Next</button>`;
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
      // reset inputs via filters module then reload
      resetFilterInputs();
      loadProperties(1);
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
                  <h2 class="text-2xl sm:text-3xl font-bold mb-2 myanmar-font">\${escapeHtml(prop.title)}</h2>
                  <p class="text-xl sm:text-2xl text-blue-600 font-bold mb-2">\${formatCurrencyM(prop.price)}</p>
                </div>
                <div class="flex gap-2 mt-2 sm:mt-0">
                  <button data-action="edit-property" data-id="${prop.id}" class="px-4 py-2 bg-yellow-500 text-white rounded hover:bg-yellow-600 text-sm sm:text-base">âœï¸ Edit</button>
                  <button data-action="delete-property" data-id="${prop.id}" data-title="${escapeHtml(prop.title)}" class="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 text-sm sm:text-base">ðŸ—‘ï¸ Delete</button>
                </div>
              </div>
              
              <div class="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg mb-4">
                <p class="text-gray-600 mb-2 myanmar-font text-base sm:text-lg">ðŸ“ \${escapeHtml(prop.location)}, Ward \${prop.ward}</p>
                <div class="flex flex-wrap gap-2 mb-3">
                  <span class="px-3 py-1 bg-blue-100 text-blue-800 rounded text-sm">${escapeHtml(prop.type || '')}</span>
                  <span class="px-3 py-1 bg-green-100 text-green-800 rounded text-sm">${escapeHtml(prop.status || '')}</span>
                  <span class="px-3 py-1 ${prop.listingStatus === 'Active' ? 'bg-green-100 text-green-800' : prop.listingStatus === 'Under Contract' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'} rounded text-sm">${escapeHtml(prop.listingStatus || '')}</span>
                </div>
              </div>
              
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 my-4">
                <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
                  <div class="text-xs sm:text-sm text-gray-500">Bedrooms</div>
                  <div class="text-lg sm:text-xl font-bold">\${prop.bedrooms}</div>
                </div>
                <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
                  <div class="text-xs sm:text-sm text-gray-500">Bathrooms</div>
                  <div class="text-lg sm:text-xl font-bold">\${prop.bathrooms}</div>
                </div>
                <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
                  <div class="text-xs sm:text-sm text-gray-500">Area</div>
                  <div class="text-lg sm:text-xl font-bold">\${prop.area} sq ft</div>
                </div>
                <div class="bg-white dark:bg-gray-700 p-3 rounded shadow">
                  <div class="text-xs sm:text-sm text-gray-500">Commission</div>
                  <div class="text-lg sm:text-xl font-bold">\${prop.commissionPercent}%</div>
                </div>
              </div>
              
              <div class="mb-4">
                <h3 class="font-bold mb-2 text-base sm:text-lg">Description</h3>
                <p class="myanmar-font text-sm sm:text-base bg-gray-50 dark:bg-gray-800 p-3 rounded">\${escapeHtml(prop.description || 'No description provided')}</p>
              </div>
              
              <div class="mb-4">
                <h3 class="font-bold mb-2 text-base sm:text-lg">Contact Information</h3>
                <div class="bg-gray-50 dark:bg-gray-800 p-3 rounded">
                  <p class="text-sm sm:text-base"><strong>Phone:</strong> <a href="tel:\${escapeHtml(prop.phone)}" class="text-blue-600 hover:underline">\${escapeHtml(prop.phone)}</a></p>
                  \${prop.agentId ? '<p class="text-sm sm:text-base mt-2"><strong>Agent ID:</strong> ' + prop.agentId.substring(0, 8) + '...</p>' : ''}
                </div>
              </div>
              
              <div class="text-xs sm:text-sm text-gray-500 mt-4">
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
      try {
        const loading = document.getElementById('loading');
        loading.classList.remove('hidden');
        
        const res = await fetch(API_BASE + '/api/properties/' + id);
        const data = await res.json();
        loading.classList.add('hidden');
        
        if (data.success) {
          const prop = data.data;
          const form = document.getElementById('edit-property-form');
          form.innerHTML = \`
            <div class="mb-4 p-4 bg-blue-50 dark:bg-blue-900 rounded">
              <p class="text-sm text-blue-800 dark:text-blue-200">Editing: <strong class="myanmar-font">\${escapeHtml(prop.title)}</strong></p>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label class="block mb-2 text-sm sm:text-base">Title * <span class="text-xs text-gray-500">(Myanmar/English)</span></label>
                <input type="text" id="edit-title" value="\${escapeHtml(prop.title)}" required class="w-full border p-2 rounded text-sm sm:text-base myanmar-font">
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Price (M MMK) *</label>
                <input type="number" id="edit-price" value="\${(prop.price / 1000000).toFixed(1)}" required step="0.1" class="w-full border p-2 rounded text-sm sm:text-base">
                <small class="text-xs text-gray-500">Enter in millions (e.g., 500 for 500M MMK)</small>
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Ward *</label>
                <input type="number" id="edit-ward" value="\${prop.ward}" required min="1" max="100" class="w-full border p-2 rounded text-sm sm:text-base">
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Location * <span class="text-xs text-gray-500">(Myanmar/English)</span></label>
                <input type="text" id="edit-location" value="\${escapeHtml(prop.location)}" required class="w-full border p-2 rounded text-sm sm:text-base myanmar-font">
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Type *</label>
                <select id="edit-type" required class="w-full border p-2 rounded text-sm sm:text-base">
                  <option value="House" \${prop.type === 'House' ? 'selected' : ''}>House</option>
                  <option value="Apartment" \${prop.type === 'Apartment' ? 'selected' : ''}>Apartment</option>
                  <option value="Land" \${prop.type === 'Land' ? 'selected' : ''}>Land</option>
                  <option value="Shop" \${prop.type === 'Shop' ? 'selected' : ''}>Shop</option>
                </select>
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Status *</label>
                <select id="edit-status" required class="w-full border p-2 rounded text-sm sm:text-base">
                  <option value="For Sale" \${prop.status === 'For Sale' ? 'selected' : ''}>For Sale</option>
                  <option value="For Rent" \${prop.status === 'For Rent' ? 'selected' : ''}>For Rent</option>
                </select>
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Listing Status</label>
                <select id="edit-listing-status" class="w-full border p-2 rounded text-sm sm:text-base">
                  <option value="Active" \${prop.listingStatus === 'Active' ? 'selected' : ''}>Active</option>
                  <option value="Under Contract" \${prop.listingStatus === 'Under Contract' ? 'selected' : ''}>Under Contract</option>
                  <option value="Closed" \${prop.listingStatus === 'Closed' ? 'selected' : ''}>Closed</option>
                </select>
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Bedrooms</label>
                <input type="number" id="edit-bedrooms" value="\${prop.bedrooms}" min="0" class="w-full border p-2 rounded text-sm sm:text-base">
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Bathrooms</label>
                <input type="number" id="edit-bathrooms" value="\${prop.bathrooms}" min="0" class="w-full border p-2 rounded text-sm sm:text-base">
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Area (sq ft)</label>
                <input type="number" id="edit-area" value="\${prop.area}" min="0" class="w-full border p-2 rounded text-sm sm:text-base">
              </div>
              <div>
                <label class="block mb-2 text-sm sm:text-base">Phone *</label>
                <input type="text" id="edit-phone" value="\${escapeHtml(prop.phone)}" required pattern="[0-9]{10,11}" class="w-full border p-2 rounded text-sm sm:text-base">
              </div>
            </div>
            <div class="mt-4">
              <label class="block mb-2 text-sm sm:text-base">Description <span class="text-xs text-gray-500">(Myanmar/English)</span></label>
              <textarea id="edit-description" class="w-full border p-2 rounded text-sm sm:text-base myanmar-font" rows="4">\${escapeHtml(prop.description || '')}</textarea>
            </div>
            <div class="flex gap-2 mt-4">
              <button type="submit" class="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600 text-sm sm:text-base">ðŸ’¾ Update Property</button>
              <button type="button" data-section="properties" class="bg-gray-500 text-white px-6 py-2 rounded hover:bg-gray-600 text-sm sm:text-base">Cancel</button>
            </div>
          \`;
          form.onsubmit = (e) => {
            e.preventDefault();
            // call update handler from form module
            if (window.handleUpdateProperty) window.handleUpdateProperty(id);
          };
          showSection('edit-property');
        } else {
          showToast('Property not found', 'error');
        }
      } catch (e) {
        showToast('Error loading property: ' + e.message, 'error');
      }
    }

    // handleUpdateProperty moved to module (public/js/components/form.js)

    async function deleteProperty(id, title) {
      if (!confirm(\`Are you sure you want to delete "\${title}"?\\n\\nThis action cannot be undone.\`)) return;
      
      try {
        const res = await fetch(API_BASE + '/api/properties/' + id, {
          method: 'DELETE'
        });
        const result = await res.json();
        if (result.success) {
          showToast('Property deleted successfully!', 'success');
          // If we're on the detail page, go back to properties list
          if (document.getElementById('property-detail').classList.contains('hidden') === false) {
            showSection('properties');
          }
          loadProperties(currentPage);
          loadStats();
        } else {
          showToast('Error: ' + (result.error || 'Failed to delete'), 'error');
        }
      } catch (e) {
        showToast('Error deleting property: ' + e.message, 'error');
      }
    }

    // handleAddProperty moved to module (public/js/components/form.js)

    async function loadAgents() {
      try {
        const res = await fetch(API_BASE + '/api/agents');
        const data = await res.json();
        if (data.success) {
          const container = document.getElementById('agents-list');
          container.innerHTML = data.data.map(agent => \`
            <div class="bg-white p-3 sm:p-4 rounded shadow">
              <h3 class="font-bold text-base sm:text-lg">\${escapeHtml(agent.name)}</h3>
              <p class="text-gray-600 text-sm">\${escapeHtml(agent.phone)}</p>
              <p class="text-xs sm:text-sm text-gray-500">Commission: \${agent.commissionPercent}%</p>
              \${agent.email ? '<p class="text-xs sm:text-sm text-gray-500">' + escapeHtml(agent.email) + '</p>' : ''}
            </div>
          \`).join('');
        }
      } catch (e) {
        showToast('Error loading agents: ' + e.message, 'error');
      }
    }

    async function loadActivityLogs() {
      try {
        const res = await fetch(API_BASE + '/api/activity-logs?limit=50');
        const data = await res.json();
        if (data.success) {
          const container = document.getElementById('activity-logs-list');
          if (data.data.length === 0) {
            container.innerHTML = '<p class="text-center text-gray-500 py-8">No activity logs found</p>';
            return;
          }
          container.innerHTML = \`
            <div class="overflow-x-auto">
              <table class="w-full text-sm sm:text-base">
                <thead>
                  <tr class="border-b">
                    <th class="text-left p-2">Action</th>
                    <th class="text-left p-2">Entity</th>
                    <th class="text-left p-2">Date</th>
                    <th class="text-left p-2">IP Address</th>
                  </tr>
                </thead>
                <tbody>
                  \${data.data.map(log => \`
                    <tr class="border-b">
                      <td class="p-2"><span class="px-2 py-1 rounded text-xs \${log.action === 'created' ? 'bg-green-100 text-green-800' : log.action === 'updated' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}">\${log.action}</span></td>
                      <td class="p-2">\${log.entityType} (\${log.entityId.substring(0, 8)}...)</td>
                      <td class="p-2">\${new Date(log.createdAt).toLocaleString()}</td>
                      <td class="p-2">\${log.ipAddress || 'N/A'}</td>
                    </tr>
                  \`).join('')}
                </tbody>
              </table>
            </div>
          \`;
        }
      } catch (e) {
        showToast('Error loading activity logs: ' + e.message, 'error');
      }
    }

    async function exportToExcel() {
      try {
        const res = await fetch(API_BASE + '/api/properties/export');
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'properties.xlsx';
        a.click();
        window.URL.revokeObjectURL(url);
        showToast('Excel file downloaded!', 'success');
      } catch (e) {
        showToast('Error exporting: ' + e.message, 'error');
      }
    }

    // formatCurrencyM and escapeHtml are provided by `utils.js` and imported above

    async function addSampleProperties() {
      if (!confirm('Add 10 sample properties? This will create test data.')) return;
      
      const sampleProperties = [
        { title: "á€œá€¾á€•á€žá€±á€¬ á€¡á€­á€™á€ºá€›á€¬ - á€›á€”á€ºá€€á€¯á€”á€ºá€™á€¼á€­á€¯á€·", price: 450000000, ward: 5, location: "á€’á€±á€«á€„á€ºá€¸á€á€¬á€¸ á€›á€”á€ºá€€á€¯á€”á€º", type: "House", status: "For Sale", listingStatus: "Active", description: "á€¡á€œá€½á€”á€ºá€œá€¾á€•á€žá€±á€¬ á€¡á€­á€™á€ºá€›á€¬áŠ á€¥á€šá€»á€¬á€‰á€ºá€”á€¾á€„á€·á€ºá€¡á€á€°", bedrooms: 4, bathrooms: 3, area: 2500, phone: "09123456789", commissionPercent: 3, images: [] },
        { title: "Modern Apartment in Downtown", price: 300000000, ward: 3, location: "Inya Ward, Yangon", type: "Apartment", status: "For Sale", listingStatus: "Active", description: "Modern apartment with great city view", bedrooms: 3, bathrooms: 2, area: 1500, phone: "09234567890", commissionPercent: 2.5, images: [] },
        { title: "á€¡á€†á€„á€·á€ºá€™á€¼á€„á€·á€º á€€á€½á€”á€ºá€’á€­á€¯ - á€™á€¼á€±á€¬á€€á€ºá€’á€‚á€¯á€¶", price: 280000000, ward: 8, location: "á€™á€¼á€±á€¬á€€á€ºá€’á€‚á€¯á€¶ á€›á€”á€ºá€€á€¯á€”á€º", type: "Apartment", status: "For Rent", listingStatus: "Active", description: "á€¡á€†á€„á€·á€ºá€™á€¼á€„á€·á€º á€€á€½á€”á€ºá€’á€­á€¯áŠ á€œá€¯á€¶á€á€¼á€¯á€¶á€™á€¾á€¯á€›á€¾á€­á€žá€±á€¬ á€”á€±á€›á€¬", bedrooms: 2, bathrooms: 2, area: 1200, phone: "09345678901", commissionPercent: 3, images: [] },
        { title: "Commercial Land for Sale", price: 600000000, ward: 12, location: "Mingaladon, Yangon", type: "Land", status: "For Sale", listingStatus: "Active", description: "Prime commercial land, perfect for business development", bedrooms: 0, bathrooms: 0, area: 5000, phone: "09456789012", commissionPercent: 4, images: [] },
        { title: "á€†á€­á€¯á€„á€ºá€á€”á€ºá€¸ á€„á€¾á€¬á€¸á€›á€™á€ºá€¸á€›á€”á€º", price: 15000000, ward: 6, location: "á€—á€Ÿá€”á€ºá€¸ á€›á€”á€ºá€€á€¯á€”á€º", type: "Shop", status: "For Rent", listingStatus: "Active", description: "á€—á€Ÿá€”á€ºá€¸á€á€½á€„á€º á€†á€­á€¯á€„á€ºá€á€”á€ºá€¸ á€„á€¾á€¬á€¸á€›á€™á€ºá€¸á€›á€”á€º", bedrooms: 0, bathrooms: 1, area: 800, phone: "09567890123", commissionPercent: 2, images: [] },
        { title: "Luxury Villa with Garden", price: 800000000, ward: 10, location: "Golden Valley, Yangon", type: "House", status: "For Sale", listingStatus: "Under Contract", description: "Luxury villa with beautiful garden and swimming pool", bedrooms: 5, bathrooms: 4, area: 4000, phone: "09678901234", commissionPercent: 3.5, images: [] },
        { title: "á€¡á€œá€šá€ºá€á€”á€ºá€¸ á€¡á€­á€™á€ºá€›á€¬ - á€’á€‚á€¯á€¶", price: 350000000, ward: 7, location: "á€’á€‚á€¯á€¶ á€›á€”á€ºá€€á€¯á€”á€º", type: "House", status: "For Sale", listingStatus: "Active", description: "á€¡á€œá€šá€ºá€á€”á€ºá€¸ á€¡á€­á€™á€ºá€›á€¬áŠ á€™á€­á€žá€¬á€¸á€…á€¯á€”á€±á€‘á€­á€¯á€„á€ºá€›á€”á€º á€žá€„á€·á€ºá€á€±á€¬á€ºá€žá€Šá€º", bedrooms: 3, bathrooms: 2, area: 1800, phone: "09789012345", commissionPercent: 3, images: [] },
        { title: "Studio Apartment for Rent", price: 800000, ward: 4, location: "Bahan, Yangon", type: "Apartment", status: "For Rent", listingStatus: "Active", description: "Cozy studio apartment, fully furnished", bedrooms: 1, bathrooms: 1, area: 600, phone: "09890123456", commissionPercent: 2, images: [] },
        { title: "á€†á€­á€¯á€„á€ºá€á€”á€ºá€¸ á€›á€±á€¬á€„á€ºá€¸á€›á€”á€º", price: 250000000, ward: 9, location: "á€œá€™á€ºá€¸á€™á€á€±á€¬á€º á€›á€”á€ºá€€á€¯á€”á€º", type: "Shop", status: "For Sale", listingStatus: "Active", description: "á€œá€™á€ºá€¸á€™á€á€±á€¬á€ºá€á€½á€„á€º á€†á€­á€¯á€„á€ºá€á€”á€ºá€¸ á€›á€±á€¬á€„á€ºá€¸á€›á€”á€º", bedrooms: 0, bathrooms: 1, area: 1200, phone: "09901234567", commissionPercent: 3, images: [] },
        { title: "Residential Land Plot", price: 400000000, ward: 15, location: "Hlaing Tharyar, Yangon", type: "Land", status: "For Sale", listingStatus: "Active", description: "Residential land plot, ready for construction", bedrooms: 0, bathrooms: 0, area: 3000, phone: "09112345678", commissionPercent: 3.5, images: [] },
      ];

      let successCount = 0;
      let failCount = 0;
      
      for (const prop of sampleProperties) {
        try {
          const res = await fetch(API_BASE + '/api/properties', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(prop)
          });
          const data = await res.json();
          if (data.success) {
            successCount++;
          } else {
            failCount++;
          }
        } catch (e) {
          failCount++;
        }
      }
      
      showToast(\`Added \${successCount} properties successfully! \${failCount > 0 ? 'Failed: ' + failCount : ''}\`, successCount > 0 ? 'success' : 'error');
      loadProperties(1);
      loadStats();
    }

    function showAddAgentForm() {
      alert('Agent form can be implemented here');
    }

    // Delegated event handling for buttons and sections
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action], [data-section]');
      if (!target) return;
      // data-section: switch sections
      if (target.dataset.section) {
        e.preventDefault();
        const section = target.dataset.section;
        showSection(section);
        return;
      }

      const action = target.dataset.action;
      if (!action) return;

      // pagination
      if (action === 'page') {
        const p = parseInt(target.dataset.page, 10) || 1;
        loadProperties(p);
        return;
      }

      if (action === 'add-property') {
        e.preventDefault();
        showAddProperty();
        return;
      }

      if (action === 'add-agent') {
        e.preventDefault();
        if (window.showAddAgentForm) window.showAddAgentForm();
        return;
      }

      if (action === 'filter') {
        e.preventDefault();
        loadProperties(1);
        return;
      }

      if (action === 'clear-filters') {
        e.preventDefault();
        clearFilters();
        return;
      }

      if (action === 'export') {
        e.preventDefault();
        exportToExcel();
        return;
      }

      if (action === 'change-logo') {
        e.preventDefault();
        changeLogo();
        return;
      }

      if (action === 'toggle-dark') {
        e.preventDefault();
        toggleDarkMode();
        return;
      }

      if (action === 'page') return;

      if (action === 'edit-property') {
        const id = target.dataset.id;
        if (id) editProperty(id);
        return;
      }

      if (action === 'delete-property') {
        const id = target.dataset.id;
        const title = target.dataset.title || '';
        if (id) deleteProperty(id, title);
        return;
      }
    });

    // Initialize
    initForms();
    initUsers();
    // expose functions referenced by HTML attributes/templates
    window.changeLogo = changeLogo;
    window.toggleDarkMode = toggleDarkMode;
    window.exportToExcel = exportToExcel;
    window.showSection = showSection;
    window.showAddAgentForm = showAddAgentForm;
    window.viewProperty = viewProperty;
    window.editProperty = editProperty;
    window.deleteProperty = deleteProperty;
    window.clearFilters = clearFilters;

    loadLogo();
    loadStats();
  
