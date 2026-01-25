// Form component: handles add and update property forms
const API_BASE = window.location.origin;

export function showAddProperty() {
  const form = document.getElementById('property-form');
  if (form) form.reset();
  if (window.showSection) window.showSection('add-property');
}

export async function handleAddProperty(e) {
  e.preventDefault();
  try {
    const priceInput = document.getElementById('prop-price').value;
    const price = parseFloat(priceInput) * 1000000;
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (result.success) {
      if (window.showToast) window.showToast('Property added successfully!', 'success');
      const form = document.getElementById('property-form');
      if (form) form.reset();
      if (window.showSection) window.showSection('properties');
      if (window.loadProperties) window.loadProperties(1);
    } else {
      const errorMsg = result.error || (result.errors ? JSON.stringify(result.errors) : 'Failed to add property');
      if (window.showToast) window.showToast('Error: ' + errorMsg, 'error');
    }
  } catch (e) {
    if (window.showToast) window.showToast('Error adding property: ' + e.message, 'error');
  }
}

export async function handleUpdateProperty(id) {
  try {
    const priceInput = document.getElementById('edit-price').value;
    const price = parseFloat(priceInput) * 1000000;
    const data = {
      title: document.getElementById('edit-title').value,
      price: price,
      ward: parseInt(document.getElementById('edit-ward').value),
      location: document.getElementById('edit-location').value,
      type: document.getElementById('edit-type').value,
      status: document.getElementById('edit-status').value,
      listingStatus: document.getElementById('edit-listing-status').value,
      bedrooms: parseInt(document.getElementById('edit-bedrooms').value) || 0,
      bathrooms: parseInt(document.getElementById('edit-bathrooms').value) || 0,
      area: parseFloat(document.getElementById('edit-area').value) || 0,
      phone: document.getElementById('edit-phone').value,
      description: document.getElementById('edit-description').value,
    };

    const res = await fetch(API_BASE + '/api/properties/' + id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (result.success) {
      if (window.showToast) window.showToast('Property updated successfully!', 'success');
      if (window.showSection) window.showSection('properties');
      if (window.loadProperties) window.loadProperties(window.currentPage || 1);
    } else {
      if (window.showToast) window.showToast('Error: ' + (result.error || 'Failed to update'), 'error');
    }
  } catch (e) {
    if (window.showToast) window.showToast('Error updating property: ' + e.message, 'error');
  }
}

export function initForms() {
  const form = document.getElementById('property-form');
  if (form) {
    form.removeEventListener('submit', handleAddProperty);
    form.addEventListener('submit', handleAddProperty);
  }
}
