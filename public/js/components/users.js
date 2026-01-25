// Users admin UI: list users and change roles
const API_BASE = window.location.origin;

export function initUsers() {
  window.loadUsers = async function() {
    try {
      const token = localStorage.getItem('auth_token');
      const headers = token ? { 'Authorization': 'Bearer ' + token } : {};
      const res = await fetch(API_BASE + '/api/users', { headers });
      if (res.status === 401 || res.status === 403) {
        document.getElementById('users').innerHTML = `<div class="bg-white p-4 rounded shadow"><p class="text-sm text-red-600">You must be an admin to view users.</p></div>`;
        return;
      }
      const data = await res.json();
      if (!data.success) {
        document.getElementById('users').innerHTML = `<div class="bg-white p-4 rounded shadow"><p class="text-sm text-red-600">Error loading users: ${data.error || 'Unknown'}</p></div>`;
        return;
      }

      const users = data.data || [];
      const container = document.getElementById('users');
      container.innerHTML = `
        <h2 class="text-xl sm:text-2xl font-bold mb-4">User Management</h2>
        <div class="bg-white p-4 rounded shadow overflow-x-auto">
          <table class="w-full text-sm sm:text-base">
            <thead>
              <tr class="border-b">
                <th class="text-left p-2">Name</th>
                <th class="text-left p-2">Email</th>
                <th class="text-left p-2">Role</th>
                <th class="text-left p-2">Actions</th>
              </tr>
            </thead>
            <tbody id="users-table-body">
            </tbody>
          </table>
        </div>
      `;

      const tbody = document.getElementById('users-table-body');
      tbody.innerHTML = users.map(u => `
        <tr class="border-b">
          <td class="p-2">${u.name || ''}</td>
          <td class="p-2">${u.email}</td>
          <td class="p-2">
            <select data-user-id="${u.id}" class="role-select border p-1 rounded text-sm">
              <option value="user" ${u.role === 'user' ? 'selected' : ''}>user</option>
              <option value="agent" ${u.role === 'agent' ? 'selected' : ''}>agent</option>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
            </select>
          </td>
          <td class="p-2"><button data-user-id="${u.id}" class="save-role px-3 py-1 bg-blue-500 text-white rounded text-sm">Save</button></td>
        </tr>
      `).join('');

      // attach click handlers
      tbody.querySelectorAll('.save-role').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const userId = btn.getAttribute('data-user-id');
          const select = tbody.querySelector(`select[data-user-id="${userId}"]`);
          const role = select.value;
          try {
            const token = localStorage.getItem('auth_token');
            const headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = 'Bearer ' + token;
            const res = await fetch(API_BASE + '/api/users/' + userId + '/role', {
              method: 'PUT',
              headers,
              body: JSON.stringify({ role })
            });
            const data = await res.json();
            if (data.success) {
              if (window.showToast) window.showToast('Role updated', 'success');
            } else {
              if (window.showToast) window.showToast('Error: ' + (data.error || 'Failed'), 'error');
            }
          } catch (err) {
            if (window.showToast) window.showToast('Error updating role: ' + err.message, 'error');
          }
        });
      });

    } catch (err) {
      document.getElementById('users').innerHTML = `<div class="bg-white p-4 rounded shadow"><p class="text-sm text-red-600">Error: ${err.message}</p></div>`;
    }
  };
}
