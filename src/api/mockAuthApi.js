import { ApiError } from './apiError';
import { MOCK_PARTNERS } from './mockPartners';
import { MOCK_CUSTOMERS } from './mockCustomers';

const DB_KEY = 'mockDb_users';
const SESSION_KEY = 'mockDb_session';
const NETWORK_DELAY_MS = 400;

function readUsers() {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) ?? [];
  } catch {
    return [];
  }
}

function writeUsers(users) {
  localStorage.setItem(DB_KEY, JSON.stringify(users));
}

function delay(ms = NETWORK_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function seedMockPartners() {
  const users = readUsers();
  const existingIds = new Set(users.map((user) => user.id));
  const missing = [...MOCK_PARTNERS, ...MOCK_CUSTOMERS].filter((mockUser) => !existingIds.has(mockUser.id));
  if (missing.length > 0) {
    writeUsers([...users, ...missing]);
  }
}

function toPublicUser(user) {
  const publicUser = { ...user };
  delete publicUser.password;
  return publicUser;
}

async function register({
  email,
  password,
  repeatPassword,
  contact,
  phone,
  firstName,
  lastName,
  role,
  industry,
  activities,
  locations,
  priceFrom,
  priceTo,
}) {
  await delay();

  if (!email || !password) {
    throw new ApiError('Email and password are required', { status: 422, field: !email ? 'email' : 'password' });
  }
  if (password !== repeatPassword) {
    throw new ApiError('Passwords do not match', { status: 422, field: 'repeatPassword' });
  }
  if (role !== 'customer' && role !== 'partner') {
    throw new ApiError('Role must be either "customer" or "partner"', { status: 422, field: 'role' });
  }
  if (contact === 'phone' && !phone) {
    throw new ApiError('Phone number is required', { status: 422, field: 'phone' });
  }
  if (role === 'partner' && !industry) {
    throw new ApiError('Industry is required', { status: 422, field: 'industry' });
  }

  const users = readUsers();
  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) {
    throw new ApiError('An account with this email already exists', { status: 409, field: 'email' });
  }

  const newUser = {
    id: crypto.randomUUID(),
    email,
    password,
    contact: contact ?? null,
    ...(contact === 'phone' && { phone }),
    firstName,
    lastName,
    role,
    ...(role === 'partner' && { industry, activities, locations, priceFrom, priceTo }),
    createdAt: new Date().toISOString(),
  };

  writeUsers([...users, newUser]);
  sessionStorage.setItem(SESSION_KEY, newUser.id);

  return toPublicUser(newUser);
}

async function login({ email, password }) {
  await delay();

  const users = readUsers();
  const user = users.find((candidate) => candidate.email.toLowerCase() === email.toLowerCase());

  if (!user) {
    throw new ApiError('No account found with this email', { status: 404, field: 'email' });
  }
  if (user.password !== password) {
    throw new ApiError('Incorrect password', { status: 401, field: 'password' });
  }

  sessionStorage.setItem(SESSION_KEY, user.id);
  return toPublicUser(user);
}

async function updateProfile(updates) {
  await delay();

  const sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    throw new ApiError('Not authenticated', { status: 401 });
  }

  const users = readUsers();
  const index = users.findIndex((candidate) => candidate.id === sessionId);
  if (index === -1) {
    throw new ApiError('Not authenticated', { status: 401 });
  }

  const {
    email,
    password,
    repeatPassword,
    contact,
    phone,
    role,
    industry,
    activities,
    locations,
    priceFrom,
    priceTo,
    ...rest
  } = updates;

  if (role !== 'customer' && role !== 'partner') {
    throw new ApiError('Role must be either "customer" or "partner"', { status: 422, field: 'role' });
  }
  if (contact === 'phone' && !phone) {
    throw new ApiError('Phone number is required', { status: 422, field: 'phone' });
  }
  if (role === 'partner' && !industry) {
    throw new ApiError('Industry is required', { status: 422, field: 'industry' });
  }

  const updatedUser = {
    ...users[index],
    ...rest,
    contact: contact ?? null,
    phone: undefined,
    ...(contact === 'phone' && { phone }),
    role,
    industry: undefined,
    activities: undefined,
    locations: undefined,
    priceFrom: undefined,
    priceTo: undefined,
    ...(role === 'partner' && { industry, activities, locations, priceFrom, priceTo }),
    ...(role !== 'partner' && { services: undefined }),
  };

  users[index] = updatedUser;
  writeUsers(users);

  return toPublicUser(updatedUser);
}

async function updateCurrency(currency) {
  await delay(100);

  const sessionId = sessionStorage.getItem(SESSION_KEY);
  const users = readUsers();
  const index = users.findIndex((candidate) => candidate.id === sessionId);
  if (!sessionId || index === -1) {
    throw new ApiError('Not authenticated', { status: 401 });
  }

  users[index] = { ...users[index], currency };
  writeUsers(users);

  return toPublicUser(users[index]);
}

async function updateServices(services) {
  await delay();

  const sessionId = sessionStorage.getItem(SESSION_KEY);
  const users = readUsers();
  const index = users.findIndex((candidate) => candidate.id === sessionId);
  if (!sessionId || index === -1) {
    throw new ApiError('Not authenticated', { status: 401 });
  }
  if (users[index].role !== 'partner') {
    throw new ApiError('Only partners can have services', { status: 403 });
  }
  if (services.some((service) => !service.name || service.price == null)) {
    throw new ApiError('Each service needs both a name and a price', { status: 422, field: 'services' });
  }

  users[index] = { ...users[index], services };
  writeUsers(users);

  return toPublicUser(users[index]);
}

function toPublicProfile(user) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    contact: user.contact ?? null,
    ...(user.contact === 'email' && { email: user.email }),
    ...(user.contact === 'phone' && { phone: user.phone }),
    currency: user.currency ?? null,
    createdAt: user.createdAt,
    ...(user.role === 'partner' && {
      industry: user.industry ?? null,
      activities: user.activities,
      locations: user.locations,
      priceFrom: user.priceFrom,
      priceTo: user.priceTo,
      services: user.services ?? [],
    }),
  };
}

async function getPublicProfile(id) {
  await delay();

  const user = readUsers().find((candidate) => candidate.id === id);
  if (!user) {
    throw new ApiError('Profile not found', { status: 404 });
  }

  return toPublicProfile(user);
}

async function logout() {
  await delay(100);
  sessionStorage.removeItem(SESSION_KEY);
}

async function getCurrentUser() {
  await delay(100);

  const sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) return null;

  const user = readUsers().find((candidate) => candidate.id === sessionId);
  return user ? toPublicUser(user) : null;
}

export const mockAuthApi = { register, login, logout, getCurrentUser, updateProfile, updateCurrency, updateServices, getPublicProfile };
