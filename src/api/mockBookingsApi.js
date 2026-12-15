import { ApiError } from './apiError';
import {
  ACTIVE_BOOKING_STATUSES,
  EMPTY_AVAILABILITY,
  getAvailableSlots,
  getDuration,
  isRangeAvailable,
  toMinutes,
  toTime,
  SLOT_DURATION_OPTIONS,
  BREAK_OPTIONS,
  BOOKING_NOTE_MAX_LENGTH,
  isBookingLocked,
} from '../utils/availability';
import { todayISO } from '../utils/schedule';

const DB_KEY = 'mockDb_bookings';
const USERS_KEY = 'mockDb_users';
const REQUESTS_KEY = 'mockDb_requests';
const SESSION_KEY = 'mockDb_session';
const NETWORK_DELAY_MS = 400;

function readBookings() {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) ?? [];
  } catch {
    return [];
  }
}

function writeBookings(bookings) {
  localStorage.setItem(DB_KEY, JSON.stringify(bookings));
}

function readUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY)) ?? [];
  } catch {
    return [];
  }
}

function writeUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function readRequests() {
  try {
    return JSON.parse(localStorage.getItem(REQUESTS_KEY)) ?? [];
  } catch {
    return [];
  }
}

function delay(ms = NETWORK_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSessionUser() {
  const sessionId = sessionStorage.getItem(SESSION_KEY);
  const user = readUsers().find((candidate) => candidate.id === sessionId);
  if (!user) throw new ApiError('Not authenticated', { status: 401 });
  return user;
}

function getPartner(partnerId) {
  const partner = readUsers().find((candidate) => candidate.id === partnerId && candidate.role === 'partner');
  if (!partner) throw new ApiError('Partner not found', { status: 404 });
  return partner;
}

async function getSlots(partnerId, date, duration, excludeBookingId = null) {
  await delay(200);

  const partner = getPartner(partnerId);
  const availability = partner.availability ?? EMPTY_AVAILABILITY;
  const bookings = readBookings().filter((booking) => booking.partnerId === partnerId && booking.id !== excludeBookingId);

  return getAvailableSlots(availability, bookings, date, duration);
}

async function createBooking({ partnerId, date, start, duration, note = '', requestId = null }) {
  await delay();

  const customer = getSessionUser();
  if (customer.role !== 'customer') {
    throw new ApiError('Only customers can book appointments', { status: 403 });
  }

  const partner = getPartner(partnerId);
  const availability = partner.availability ?? EMPTY_AVAILABILITY;
  if (!(availability.slotDurations ?? [60]).includes(duration)) {
    throw new ApiError('This appointment length is not offered', {
      status: 400,
      field: 'duration',
    });
  }

  if (note.trim().length > BOOKING_NOTE_MAX_LENGTH) {
    throw new ApiError(`The note must be ${BOOKING_NOTE_MAX_LENGTH} characters or less`, { status: 400, field: 'note' });
  }

  const ownRequest = readRequests().find((item) => item.id === requestId && item.userId === customer.id);

  const bookings = readBookings();

  const freeSlots = getAvailableSlots(
    availability,
    bookings.filter((booking) => booking.partnerId === partnerId),
    date,
    duration,
  );
  if (!freeSlots.includes(start)) {
    throw new ApiError('This time slot is no longer available', { status: 409, field: 'start' });
  }

  const newBooking = {
    id: crypto.randomUUID(),
    partnerId,
    customerId: customer.id,
    customerName: `${customer.firstName ?? ''} ${customer.lastName ?? ''}`.trim() || customer.email,
    date,
    start,
    end: toTime(toMinutes(start) + duration),
    note: note.trim(),
    requestId: ownRequest?.id ?? null,
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  };

  writeBookings([...bookings, newBooking]);
  return newBooking;
}

async function getMyBookings() {
  await delay();

  const user = getSessionUser();
  const field = user.role === 'partner' ? 'partnerId' : 'customerId';

  const requests = readRequests();
  const users = readUsers();
  const getName = (id) => {
    const found = users.find((candidate) => candidate.id === id);
    return `${found?.firstName ?? ''} ${found?.lastName ?? ''}`.trim();
  };

  return readBookings()
    .filter((booking) => booking[field] === user.id)
    .map((booking) => ({
      ...booking,
      partnerName: getName(booking.partnerId),
      requestDescription: requests.find((item) => item.id === booking.requestId)?.serviceDescription ?? null,
    }))
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

async function cancelBooking(id, cancelNote = '') {
  await delay();

  const user = getSessionUser();
  const bookings = readBookings();
  const index = bookings.findIndex((booking) => booking.id === id);

  if (index === -1) throw new ApiError('Booking not found', { status: 404 });
  if (bookings[index].customerId !== user.id && bookings[index].partnerId !== user.id) {
    throw new ApiError('Not allowed', { status: 403 });
  }
  if (!ACTIVE_BOOKING_STATUSES.includes(bookings[index].status)) {
    throw new ApiError('This booking is already cancelled', { status: 409 });
  }
  if (user.role === 'customer' && isBookingLocked(bookings[index])) {
    throw new ApiError('You can change a booking only until midnight before the appointment day', { status: 409 });
  }
  if (bookings[index].date < todayISO()) {
    throw new ApiError('Past bookings cannot be cancelled', { status: 409 });
  }
  if (cancelNote.trim().length > BOOKING_NOTE_MAX_LENGTH) {
    throw new ApiError(`The message must be ${BOOKING_NOTE_MAX_LENGTH} characters or less`, { status: 400 });
  }

  bookings[index] = { ...bookings[index], status: 'cancelled', cancelledBy: user.role, cancelNote: cancelNote.trim(), proposal: null };
  writeBookings(bookings);

  if (user.role === 'partner') {
    const { date, start, end } = bookings[index];
    const availability = user.availability ?? EMPTY_AVAILABILITY;
    const blockedRange = { id: crypto.randomUUID(), date, from: start, to: end };
    const updatedUser = {
      ...user,
      availability: { ...availability, blockedRanges: [...(availability.blockedRanges ?? []), blockedRange] },
    };
    writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));
  }

  return bookings[index];
}

async function proposeChange(id, { date, start, extendBy = 0, message = '' }) {
  await delay();

  const user = getSessionUser();
  const bookings = readBookings();
  const index = bookings.findIndex((booking) => booking.id === id);

  if (index === -1) throw new ApiError('Booking not found', { status: 404 });
  const booking = bookings[index];
  if (user.role !== 'partner' || booking.partnerId !== user.id) throw new ApiError('Not allowed', { status: 403 });
  if (!ACTIVE_BOOKING_STATUSES.includes(booking.status)) throw new ApiError('This booking is already cancelled', { status: 409 });
  if (booking.date < todayISO()) throw new ApiError('Past bookings cannot be changed', { status: 409 });
  if (message.trim().length > BOOKING_NOTE_MAX_LENGTH) {
    throw new ApiError(`The message must be ${BOOKING_NOTE_MAX_LENGTH} characters or less`, { status: 400, field: 'message' });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;
  if (extendBy !== 0 && !(availability.slotDurations ?? [60]).includes(extendBy)) {
    throw new ApiError('This extension is not offered', { status: 400, field: 'extendBy' });
  }

  const newDate = date ?? booking.date;
  const newStart = start ?? booking.start;
  if (newDate === booking.date && newStart === booking.start && extendBy === 0) {
    throw new ApiError('Choose a new time or an extension', { status: 400 });
  }

  const newEnd = toTime(toMinutes(newStart) + getDuration(booking) + extendBy);
  const nowISO = todayISO();
  const now = new Date();
  const isPast = newDate < nowISO || (newDate === nowISO && newStart !== booking.start && toMinutes(newStart) <= now.getHours() * 60 + now.getMinutes());
  if (isPast) throw new ApiError('The new time is in the past', { status: 400, field: 'start' });

  const others = bookings.filter((item) => item.partnerId === user.id && item.id !== id);
  if (!isRangeAvailable(availability, others, newDate, newStart, newEnd)) {
    throw new ApiError('This time is not available', { status: 409, field: 'start' });
  }

  bookings[index] = {
    ...booking,
    proposal: { date: newDate, start: newStart, end: newEnd, message: message.trim(), status: 'pending', proposedAt: new Date().toISOString() },
  };
  writeBookings(bookings);
  return bookings[index];
}

async function respondToProposal(id, accepted) {
  await delay();

  const user = getSessionUser();
  const bookings = readBookings();
  const index = bookings.findIndex((booking) => booking.id === id);

  if (index === -1) throw new ApiError('Booking not found', { status: 404 });
  const booking = bookings[index];
  if (user.role !== 'customer' || booking.customerId !== user.id) throw new ApiError('Not allowed', { status: 403 });
  if (!ACTIVE_BOOKING_STATUSES.includes(booking.status) || booking.proposal?.status !== 'pending') {
    throw new ApiError('There is no change to answer', { status: 409 });
  }

  if (!accepted) {
    bookings[index] = { ...booking, proposal: { ...booking.proposal, status: 'declined' } };
    writeBookings(bookings);
    return bookings[index];
  }

  const { date, start, end } = booking.proposal;
  const availability = getPartner(booking.partnerId).availability ?? EMPTY_AVAILABILITY;
  const others = bookings.filter((item) => item.partnerId === booking.partnerId && item.id !== id);
  if (!isRangeAvailable(availability, others, date, start, end)) {
    throw new ApiError('This time is no longer available', { status: 409 });
  }

  bookings[index] = { ...booking, date, start, end, proposal: null };
  writeBookings(bookings);
  return bookings[index];
}

async function blockRange({ date, from, to }) {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners can block slots', { status: 403 });
  }

  if (toMinutes(from) >= toMinutes(to)) {
    throw new ApiError('"From" must be earlier than "to"', { status: 400 });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;
  const newSlot = { id: crypto.randomUUID(), date, from, to };

  const updatedUser = {
    ...user,
    availability: { ...availability, blockedRanges: [...(availability.blockedRanges ?? []), newSlot] },
  };

  writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));
  return newSlot;
}

async function unblockRange(id) {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners can unblock slots', { status: 403 });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;
  const blockedRanges = availability.blockedRanges ?? [];
  if (!blockedRanges.some((slot) => slot.id === id)) {
    throw new ApiError('Blocked slot not found', { status: 404 });
  }

  const updatedUser = {
    ...user,
    availability: { ...availability, blockedRanges: blockedRanges.filter((slot) => slot.id !== id) },
  };

  writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));
}

async function blockPeriod({ from, to }) {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners can block days', { status: 403 });
  }

  if (!from || !to) {
    throw new ApiError('Choose both dates', { status: 400 });
  }

  if (from > to) {
    throw new ApiError('"From" must not be later than "to"', { status: 400 });
  }

  if (from < todayISO()) {
    throw new ApiError('You cannot block past days', { status: 400 });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;
  const blockedPeriods = availability.blockedPeriods ?? [];

  if (blockedPeriods.some((period) => from <= period.to && to >= period.from)) {
    throw new ApiError('These dates overlap with an already blocked period', { status: 409 });
  }

  const bookedDates = readBookings()
    .filter(
      (booking) =>
        booking.partnerId === user.id &&
        ACTIVE_BOOKING_STATUSES.includes(booking.status) &&
        booking.date >= from &&
        booking.date <= to,
    )
    .map((booking) => booking.date);

  if (bookedDates.length > 0) {
    const dates = [...new Set(bookedDates)].sort().join(', ');
    throw new ApiError(`You have bookings on: ${dates}`, { status: 409 });
  }

  const newPeriod = { id: crypto.randomUUID(), from, to };
  const updatedUser = {
    ...user,
    availability: { ...availability, blockedPeriods: [...blockedPeriods, newPeriod] },
  };

  writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));
  return updatedUser.availability;
}

async function unblockPeriod(id) {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners can unblock days', { status: 403 });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;
  const blockedPeriods = availability.blockedPeriods ?? [];
  if (!blockedPeriods.some((period) => period.id === id)) {
    throw new ApiError('Blocked period not found', { status: 404 });
  }

  const updatedUser = {
    ...user,
    availability: { ...availability, blockedPeriods: blockedPeriods.filter((period) => period.id !== id) },
  };

  writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));
  return updatedUser.availability;
}

async function getMyAvailability() {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners have availability', { status: 403 });
  }

  return user.availability ?? EMPTY_AVAILABILITY;
}

async function saveWeekly(weekly) {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners can edit schedule', { status: 403 });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;
  const updatedUser = {
    ...user,
    availability: { ...availability, weekly: { ...availability.weekly, ...weekly } },
  };

  writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));
  return updatedUser.availability;
}

async function saveSettings(settings) {
  await delay();

  const user = getSessionUser();
  if (user.role !== 'partner') {
    throw new ApiError('Only partners have availability', { status: 403 });
  }

  const availability = user.availability ?? EMPTY_AVAILABILITY;

  if (settings.slotDurations) {
    const isValid = settings.slotDurations.length > 0 && settings.slotDurations.every((item) => SLOT_DURATION_OPTIONS.includes(item));
    if (!isValid) throw new ApiError('Choose at least one valid appointment length', { status: 400 });
  }

  if (settings.breakMinutes !== undefined && !BREAK_OPTIONS.includes(settings.breakMinutes)) {
    throw new ApiError('Invalid break length', { status: 400 });
  }

  if (settings.fixedBreaks) {
    if (settings.fixedBreaks.length > 1) {
      throw new ApiError('Only one lunch break is allowed', { status: 400 });
    }

    if (settings.fixedBreaks.some((item) => !item.from || !item.to)) {
      throw new ApiError('Enter both times', { status: 400 });
    }

    if (settings.fixedBreaks.some((item) => toMinutes(item.from) >= toMinutes(item.to))) {
      throw new ApiError('"From" must be earlier than "to"', { status: 400 });
    }

    const conflictDates = readBookings()
      .filter(
        (booking) =>
          booking.partnerId === user.id &&
          ACTIVE_BOOKING_STATUSES.includes(booking.status) &&
          booking.date >= todayISO() &&
          settings.fixedBreaks.some(
            (item) => toMinutes(booking.start) < toMinutes(item.to) && toMinutes(booking.end) > toMinutes(item.from),
          ),
      )
      .map((booking) => booking.date);

    if (conflictDates.length > 0) {
      const dates = [...new Set(conflictDates)].sort().join(', ');
      throw new ApiError(`You have bookings during this time on: ${dates}`, { status: 409 });
    }
  }

  const updatedUser = {
    ...user,
    availability: { ...availability, ...settings },
  };

  writeUsers(readUsers().map((candidate) => (candidate.id === user.id ? updatedUser : candidate)));

  return updatedUser.availability;
}

async function getBookingOptions(partnerId) {
  await delay(200);
  const partner = getPartner(partnerId);
  const availability = partner.availability ?? EMPTY_AVAILABILITY;
  return { slotDurations: availability.slotDurations ?? [60] };
}

export const mockBookingsApi = {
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
