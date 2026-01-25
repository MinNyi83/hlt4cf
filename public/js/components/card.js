// Card component: render a property card as an HTML string
import { escapeHtml, formatCurrencyM } from './utils.js';

export function renderPropertyCard(prop) {
  return `
    <div class="bg-white p-3 sm:p-4 rounded shadow hover:shadow-lg transition">
      <h3 class="font-bold text-base sm:text-lg mb-2 myanmar-font">${escapeHtml(prop.title)}</h3>
      <p class="text-gray-600 text-xs sm:text-sm mb-2 myanmar-font">📍 ${escapeHtml(prop.location)}, Ward ${escapeHtml(String(prop.ward || ''))}</p>
      <p class="text-blue-600 font-bold text-lg sm:text-xl mb-2">${formatCurrencyM(prop.price)}</p>
      <p class="text-xs sm:text-sm text-gray-500 mb-2">${escapeHtml(prop.type || '')} - ${escapeHtml(prop.status || '')}</p>
      <p class="text-xs sm:text-sm mb-3">${escapeHtml(String(prop.bedrooms || 0))} bed, ${escapeHtml(String(prop.bathrooms || 0))} bath, ${escapeHtml(String(prop.area || 0))} sq ft</p>
      <div class="flex flex-col sm:flex-row gap-2">
        <button data-action="view" data-id="${prop.id}" class="flex-1 bg-blue-500 text-white px-3 py-1.5 rounded text-xs sm:text-sm hover:bg-blue-600">View</button>
        <button data-action="edit" data-id="${prop.id}" class="flex-1 bg-yellow-500 text-white px-3 py-1.5 rounded text-xs sm:text-sm hover:bg-yellow-600">Edit</button>
        <button data-action="delete" data-id="${prop.id}" data-title="${escapeHtml(prop.title)}" class="flex-1 bg-red-500 text-white px-3 py-1.5 rounded text-xs sm:text-sm hover:bg-red-600">Delete</button>
      </div>
    </div>
  `;
}
