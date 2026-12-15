import { request } from './realAuthApi';

async function getOrCreateChat({ requestId, partnerId }) {
  return request('/chats', { body: JSON.stringify({ requestId, partnerId }) });
}

async function getChat(chatId) {
  return request(`/chats/${encodeURIComponent(chatId)}`, { method: 'GET' });
}

async function sendMessage(chatId, text) {
  return request(`/chats/${encodeURIComponent(chatId)}/messages`, { body: JSON.stringify({ text }) });
}

async function setWorkConfirmation(chatId, confirmed) {
  return request(`/chats/${encodeURIComponent(chatId)}/work-confirmation`, { method: 'PUT', body: JSON.stringify({ confirmed }) });
}

export const realChatApi = { getOrCreateChat, getChat, sendMessage, setWorkConfirmation };
