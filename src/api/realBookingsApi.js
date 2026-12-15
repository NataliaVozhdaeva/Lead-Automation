import { request } from './realAuthApi';

async function getSlots(partnerId, date, duration, excludeBookingId = null) {
  const query = new URLSearchParams({ date, duration });
  if (excludeBookingId) query.set('exclude', excludeBookingId);
  return request(`/partners/${encodeURIComponent(partnerId)}/slots?${query}`, { method: 'GET' });
}

async function createBooking({ partnerId, date, start, duration, note = '', requestId = null }) {
  return request('/bookings', { body: JSON.stringify({ partnerId, date, start, duration, note, requestId }) });
}

async function getMyBookings() {
  return request('/bookings', { method: 'GET' });
}

async function cancelBooking(id, cancelNote = '') {
  return request(`/bookings/${encodeURIComponent(id)}/cancel`, { method: 'PUT', body: JSON.stringify({ cancelNote }) });
}

async function proposeChange(id, { date, start, extendBy = 0, message = '' }) {
  return request(`/bookings/${encodeURIComponent(id)}/proposal`, { body: JSON.stringify({ date, start, extendBy, message }) });
}

async function respondToProposal(id, accepted) {
  return request(`/bookings/${encodeURIComponent(id)}/proposal`, { method: 'PUT', body: JSON.stringify({ accepted }) });
}

async function blockRange({ date, from, to }) {
  return request('/partners/me/blocked-ranges', { body: JSON.stringify({ date, from, to }) });
}

async function unblockRange(id) {
  return request(`/partners/me/blocked-ranges/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

async function blockPeriod({ from, to }) {
  return request('/partners/me/blocked-periods', { body: JSON.stringify({ from, to }) });
}

async function unblockPeriod(id) {
  return request(`/partners/me/blocked-periods/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

async function getMyAvailability() {
  return request('/partners/me/availability', { method: 'GET' });
}

async function saveWeekly(weekly) {
  return request('/partners/me/availability', { method: 'PUT', body: JSON.stringify({ weekly }) });
}

async function getBookingOptions(partnerId) {
  return request(`/partners/${encodeURIComponent(partnerId)}/booking-options`, { method: 'GET' });
}

async function saveSettings(settings) {
  return request('/partners/me/availability', { method: 'PATCH', body: JSON.stringify(settings) });
}

export const realBookingsApi = {
  getSlots,
  createBooking,
  getMyBookings,
  cancelBooking,
  proposeChange,
  respondToProposal,
  blockRange,
  unblockRange,
  blockPeriod,
  unblockPeriod,
  getMyAvailability,
  saveWeekly,
  getBookingOptions,
  saveSettings,
};
