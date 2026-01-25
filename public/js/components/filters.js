// Filters component: build properties query URL and provide filter helpers
export function buildPropertiesUrl(page = 1) {
  const API_BASE = window.location.origin;
  const search = document.getElementById('search')?.value || '';
  const minPrice = document.getElementById('min-price')?.value || '';
  const maxPrice = document.getElementById('max-price')?.value || '';
  const type = document.getElementById('filter-type')?.value || '';
  const status = document.getElementById('filter-status')?.value || '';
  const listingStatus = document.getElementById('filter-listing-status')?.value || '';
  const ward = document.getElementById('filter-ward')?.value || '';

  let url = API_BASE + '/api/properties?paginate=true&page=' + page + '&limit=12';
  if (search) url += '&search=' + encodeURIComponent(search);
  if (minPrice) url += '&minPrice=' + (parseFloat(minPrice) * 1000000);
  if (maxPrice) url += '&maxPrice=' + (parseFloat(maxPrice) * 1000000);
  if (type) url += '&type=' + encodeURIComponent(type);
  if (status) url += '&status=' + encodeURIComponent(status);
  if (listingStatus) url += '&listingStatus=' + encodeURIComponent(listingStatus);
  if (ward) url += '&ward=' + encodeURIComponent(ward);
  return url;
}

// Resets filter input fields (does not trigger load by itself)
export function resetFilterInputs() {
  const inputs = ['search','min-price','max-price','filter-type','filter-status','filter-listing-status','filter-ward'];
  inputs.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === 'SELECT' || el.type === 'text' || el.type === 'number') el.value = '';
  });
}
