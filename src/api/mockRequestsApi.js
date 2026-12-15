import { ApiError } from './apiError';
import { findMatches } from './matching';

const DB_KEY = 'mockDb_requests';
const SESSION_KEY = 'mockDb_session';
const USERS_KEY = 'mockDb_users';
const CHATS_KEY = 'mockDb_chats';
const NETWORK_DELAY_MS = 400;

function readRequests() {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) ?? [];
  } catch {
    return [];
  }
}

function readUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY)) ?? [];
  } catch {
    return [];
  }
}

function readChats() {
  try {
    return JSON.parse(localStorage.getItem(CHATS_KEY)) ?? [];
  } catch {
    return [];
  }
}

function writeChats(chats) {
  localStorage.setItem(CHATS_KEY, JSON.stringify(chats));
}

function writeRequests(requests) {
  localStorage.setItem(DB_KEY, JSON.stringify(requests));
}

function getMockRating(user) {
  if (user?.rating) return user.rating;
  let hash = 0;
  for (const char of user?.id ?? '') hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return { average: Math.round((3.8 + (hash % 13) / 10) * 10) / 10, count: 3 + (hash % 38) };
}

function withDealInfo(match, requestId, chats) {
  const chat = chats.find((item) => item.requestId === requestId && item.partnerId === match.partnerId);
  return {
    ...match,
    status: match.status ?? 'pending',
    dealId: chat?.id ?? null,
    workStarted: Boolean(chat?.workStartedAt),
  };
}

function delay(ms = NETWORK_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function requireSession() {
  const sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    throw new ApiError('Not authenticated', { status: 401 });
  }
  return sessionId;
}

async function createRequest({ location, serviceDescription, budgetFrom = null, budgetTo = null, currency = null, schedule = null }) {
  await delay();
  const userId = requireSession();

  if (!location) {
    throw new ApiError('Location is required', { status: 422, field: 'location' });
  }
  if (!serviceDescription) {
    throw new ApiError('Service description is required', { status: 422, field: 'serviceDescription' });
  }
  if (budgetFrom !== null && budgetTo !== null && budgetFrom > budgetTo) {
    throw new ApiError('Minimum budget cannot be greater than maximum budget', { status: 422, field: 'budgetFrom' });
  }
  if (schedule !== null && schedule?.type !== 'once' && schedule?.type !== 'recurring') {
    throw new ApiError('Schedule is invalid', { status: 422, field: 'schedule' });
  }

  const newRequest = {
    id: crypto.randomUUID(),
    userId,
    location,
    serviceDescription,
    budgetFrom,
    budgetTo,
    currency,
    schedule,
    createdAt: new Date().toISOString(),
  };

  const partners = readUsers().filter((candidate) => candidate.role === 'partner');
  try {
    newRequest.matches = (await findMatches(newRequest, partners)).map((match) => ({ ...match, status: 'pending' }));
    newRequest.matchingError = null;
  } catch (err) {
    if (err.status === 422) throw err;
    newRequest.matches = [];
    newRequest.matchingError = err.message;
  }

  writeRequests([...readRequests(), newRequest]);
  return newRequest;
}

async function getMyRequests() {
  await delay(100);
  const userId = requireSession();

  const chats = readChats();
  const users = readUsers();
  return readRequests()
    .filter((item) => item.userId === userId)
    .map((item) => ({
      ...item,
      matches: item.matches?.map((match) => ({
        ...withDealInfo(match, item.id, chats),
        partnerRating: getMockRating(users.find((candidate) => candidate.id === match.partnerId)),
      })),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function getIncomingRequests() {
  await delay(100);
  const userId = requireSession();
  const users = readUsers();
  const chats = readChats();

  return readRequests()
    .filter((item) => item.matches?.some((match) => match.partnerId === userId))
    .map((item) => {
      const customer = users.find((candidate) => candidate.id === item.userId);
      return {
        ...item,
        myMatch: withDealInfo(
          item.matches.find((match) => match.partnerId === userId),
          item.id,
          chats,
        ),
        customerRating: getMockRating(customer),
        customerName: customer ? `${customer.firstName ?? ''} ${customer.lastName ?? ''}`.trim() : 'Unknown customer',
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function respondToRequest(id, status) {
  await delay();
  const userId = requireSession();

  if (status !== 'accepted' && status !== 'declined') {
    throw new ApiError('Status must be either "accepted" or "declined"', { status: 422, field: 'status' });
  }

  const requests = readRequests();
  const target = requests.find((item) => item.id === id);
  const match = target?.matches?.find((item) => item.partnerId === userId);
  if (!target || !match) {
    throw new ApiError('Request not found', { status: 404 });
  }

  const chats = readChats();
  const chat = chats.find((item) => item.requestId === id && item.partnerId === userId);
  if (chat?.workStartedAt) {
    throw new ApiError('Work has already started, the decision can no longer be changed', { status: 409 });
  }

  match.status = status;
  writeRequests(requests);

  if (chat) {
    writeChats(chats.map((item) => (item.id === chat.id ? { ...item, confirmations: { customer: false, partner: false } } : item)));
  }

  return { status };
}

async function deleteRequest(id) {
  await delay();
  const userId = requireSession();

  const requests = readRequests();
  const target = requests.find((item) => item.id === id);
  if (!target) {
    throw new ApiError('Request not found', { status: 404 });
  }
  if (target.userId !== userId) {
    throw new ApiError('You can only delete your own requests', { status: 403 });
  }

  writeRequests(requests.filter((item) => item.id !== id));
  writeChats(readChats().filter((item) => item.requestId !== id));
}

export const mockRequestsApi = { createRequest, getMyRequests, getIncomingRequests, respondToRequest, deleteRequest };
