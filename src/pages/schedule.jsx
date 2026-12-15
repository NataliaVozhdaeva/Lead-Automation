import { useEffect, useState } from 'react';

import { bookingsApi } from '../api/bookingsApi';
import Btn from '../components/button';
import Nav from '../components/nav';
import Input from '../components/input';
import Select from '../components/select';
import SlotCalendar from '../components/slotCalendar';
import OptionChips from '../components/optionChips';
import TimeOff, { formatPeriod } from '../components/timeOff';
import LunchBreak from '../components/lunchBreak';
import Modal from '../components/modal';
import BookingInfo from '../components/bookingInfo';
import { useAuth } from '../context/authContext';
import {
  ACTIVE_BOOKING_STATUSES,
  getDaySlots,
  toMinutes,
  toTime,
  WEEK_DAYS,
  WORK_DAYS,
  SLOT_DURATION_OPTIONS,
  BREAK_OPTIONS,
} from '../utils/availability';
import { todayISO } from '../utils/schedule';
import '../styles/profile.css';
import '../styles/schedule.css';

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY_HOURS = { fromHour: '', fromMinute: '', toHour: '', toMinute: '' };

function parseTime(hour, minute) {
  if (hour === '') return null;
  const total = Number(hour) * 60 + Number(minute);
  return Number(minute) > 59 || total > 24 * 60 ? null : total;
}

function Schedule() {
  const { user } = useAuth();
  const isPartner = user?.role === 'partner';
  const [date, setDate] = useState('');
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [openedBookings, setOpenedBookings] = useState([]);
  const [bookingsNotice, setBookingsNotice] = useState('');
  const [applyTo, setApplyTo] = useState('none');
  const [daySchedule, setDaySchedule] = useState('');
  const [availability, setAvailability] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [scheduleError, setScheduleError] = useState('');
  const [selectedDuration, setSelectedDuration] = useState(null);
  const [hours, setHours] = useState(Object.fromEntries(WEEK.map((day) => [day, EMPTY_HOURS])));

  const weekdayOptions = WEEK.map((weekday) => ({ value: weekday, label: weekday }));

  const handleHoursChange = (field, value) => {
    setHours((prev) => ({
      ...prev,
      [daySchedule]: { ...prev[daySchedule], [field]: value.replace(/\D/g, '') },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setScheduleError('');

    const { fromHour, fromMinute, toHour, toMinute } = hours[daySchedule];
    const from = parseTime(fromHour, fromMinute);
    const to = parseTime(toHour, toMinute);
    if (from === null || to === null || from >= to) {
      setScheduleError('Enter working hours: hours 0–24, minutes 0–59, "from" earlier than "to"');
      return;
    }

    try {
      const key = WEEK_DAYS[WEEK.indexOf(daySchedule)];
      const daysToWorkWith = applyTo === 'wholeweek' ? WEEK_DAYS : applyTo === 'weekdays' ? WORK_DAYS : [key];
      const newSlot = { from: toTime(from), to: toTime(to) };

      const conflictDay = daysToWorkWith.find((day) =>
        (availability.weekly[day] ?? []).some((slot) => newSlot.from < slot.to && slot.from < newSlot.to),
      );
      if (conflictDay) {
        setScheduleError(`${WEEK[WEEK_DAYS.indexOf(conflictDay)]} already has hours that overlap with this slot`);
        return;
      }

      const weekly = Object.fromEntries(
        daysToWorkWith.map((day) => {
          const existing = availability.weekly[day] ?? [];
          const allDaySlots = [...existing, newSlot].sort((a, b) => a.from.localeCompare(b.from));
          return [day, allDaySlots];
        }),
      );

      const updated = await bookingsApi.saveWeekly(weekly);
      setAvailability(updated);
      setDaySchedule('');
      setApplyTo('none');
      setHours((prev) => ({ ...prev, [daySchedule]: EMPTY_HOURS }));
    } catch (err) {
      setScheduleError(err.message);
    }
  };

  const handleRemoveSlot = async (key, slot) => {
    setScheduleError('');

    try {
      const conflicts = bookings.filter(
        (booking) =>
          ACTIVE_BOOKING_STATUSES.includes(booking.status) &&
          booking.date >= todayISO() &&
          WEEK_DAYS[new Date(`${booking.date}T00:00`).getDay()] === key &&
          toMinutes(booking.start) < toMinutes(slot.to) &&
          toMinutes(booking.end) > toMinutes(slot.from),
      );
      if (conflicts.length > 0) {
        setBookingsNotice('You have bookings during these hours. Cancel them before removing the hours.');
        setOpenedBookings(conflicts);
        return;
      }

      const remainingSlots = availability.weekly[key].filter((item) => item.from !== slot.from);
      const updated = await bookingsApi.saveWeekly({ [key]: remainingSlots });
      setAvailability(updated);
    } catch (err) {
      setScheduleError(err.message);
    }
  };

  const handleSettingsChange = async (settings, showError = setError) => {
    showError('');
    try {
      setAvailability(await bookingsApi.saveSettings(settings));
      return true;
    } catch (err) {
      showError(err.message);
      return false;
    }
  };

  const handleCancelBooking = async (id, cancelNote, showError) => {
    showError('');
    try {
      const cancelled = await bookingsApi.cancelBooking(id, cancelNote);
      const updatedAvailability = await bookingsApi.getMyAvailability();
      setAvailability(updatedAvailability);
      setBookings((prev) => prev.map((booking) => (booking.id === id ? { ...booking, ...cancelled } : booking)));
      setOpenedBookings((prev) => prev.filter((booking) => booking.id !== id));
      return true;
    } catch (err) {
      showError(err.message);
      return false;
    }
  };

  const handleProposeChange = async (id, payload, showError) => {
    showError('');
    try {
      const updated = await bookingsApi.proposeChange(id, payload);
      setBookings((prev) => prev.map((booking) => (booking.id === id ? { ...booking, ...updated } : booking)));
      setOpenedBookings((prev) => prev.map((booking) => (booking.id === id ? { ...booking, ...updated } : booking)));
      return true;
    } catch (err) {
      showError(err.message);
      return false;
    }
  };

  const handleDurationsChange = (next) => {
    if (next.length === 0) {
      next = [60];
    }
    handleSettingsChange({ slotDurations: [...next].sort((a, b) => a - b) });
  };

  useEffect(() => {
    if (!isPartner) return;
    Promise.all([bookingsApi.getMyAvailability(), bookingsApi.getMyBookings()])
      .then(([myAvailability, myBookings]) => {
        setAvailability(myAvailability);
        setBookings(myBookings);
      })
      .catch((err) => setError(err.message));
  }, [isPartner]);

  const handleToggle = async (slot, blockedRanges) => {
    setError('');
    try {
      if (blockedRanges.length > 0) {
        for (const range of blockedRanges) await bookingsApi.unblockRange(range.id);
      } else {
        await bookingsApi.blockRange({ date, from: slot, to: toTime(toMinutes(slot) + duration) });
      }
      setAvailability(await bookingsApi.getMyAvailability());
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDateChange = (next) => {
    setError('');
    setDate(next);
  };

  const handleBlockPeriod = async (from, to, showError = setError) => {
    showError('');
    try {
      setAvailability(await bookingsApi.blockPeriod({ from, to }));
      return true;
    } catch (err) {
      showError(err.message);
      return false;
    }
  };

  const handleUnblockPeriod = async (id, showError = setError) => {
    showError('');
    try {
      setAvailability(await bookingsApi.unblockPeriod(id));
    } catch (err) {
      showError(err.message);
    }
  };

  const offeredDurations = availability?.slotDurations ?? [60];
  const duration = offeredDurations.includes(selectedDuration) ? selectedDuration : offeredDurations[0];
  const breakMinutes = availability?.breakMinutes ?? 0;

  const daySlots = availability ? getDaySlots(availability, date, duration) : [];
  const dayBlockedRanges = (availability?.blockedRanges ?? []).filter((range) => range.date === date);
  const activeBookings = bookings.filter((booking) => ACTIVE_BOOKING_STATUSES.includes(booking.status));
  const dayBookings = activeBookings.filter((booking) => booking.date === date);
  const bookedDates = activeBookings.map((booking) => booking.date);
  const blockedPeriods = availability?.blockedPeriods ?? [];
  const dayPeriod = blockedPeriods.find((period) => date >= period.from && date <= period.to);

  return (
    <div className='profile contentContainer'>
      <Nav />
      {isPartner ? (
        <>
          <h1 className='title title--main'>{user.firstName}'s schedule</h1>
          <p>Create a schedule that allows your customers to make appointments.</p>
          <div className='content'>
            <div className='schedule-actions'>
              <button className='btn showSchedule' type='button' onClick={() => setIsScheduleOpen((prev) => !prev)}>
                {isScheduleOpen ? 'Hide schedule' : 'Show schedule'}
              </button>
              {availability && (
                <button className='btn showSchedule' type='button' onClick={() => setIsSettingsOpen(true)}>
                  Settings
                </button>
              )}
            </div>
            <Modal className='schedule-modal' isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)}>
              {availability && (
                <div className='schedule-settings'>
                  <div className='settings-section'>
                    <h3>Appointment lengths you offer</h3>
                    <p>Choose at least one</p>
                    <OptionChips
                      multiple
                      options={SLOT_DURATION_OPTIONS.map((item) => ({ value: item, label: `${item} min` }))}
                      value={availability.slotDurations}
                      onChange={handleDurationsChange}
                    />
                  </div>

                  <div className='breaks-row'>
                    <div className='settings-section'>
                      <h3>Break after each appointment</h3>
                      <OptionChips
                        options={BREAK_OPTIONS.map((item) => ({ value: item, label: item === 0 ? 'No break' : `${item} min` }))}
                        value={availability.breakMinutes}
                        onChange={(next) => handleSettingsChange({ breakMinutes: next })}
                      />
                    </div>

                    <div className='settings-section'>
                      <LunchBreak
                        lunchBreak={availability.fixedBreaks?.[0]}
                        onSave={(fixedBreaks, showError) => handleSettingsChange({ fixedBreaks }, showError)}
                      />
                    </div>
                  </div>

                  <TimeOff blockedPeriods={blockedPeriods} onBlock={handleBlockPeriod} onUnblock={handleUnblockPeriod} />
                </div>
              )}
            </Modal>
            {isScheduleOpen && (
              <div className='schedule-row'>
                <div className='schedule-editor'>
                  <form onSubmit={handleSave}>
                    <div className='schedule-input-container'>
                      <Select
                        className='select-WEEK'
                        options={weekdayOptions}
                        value={daySchedule}
                        onChange={setDaySchedule}
                        placeholder='Set a day'
                      />

                      {daySchedule && (
                        <>
                          <div className='schedule-input-wrapper'>
                            <div className='schedule-time'>
                              <Input
                                className='schedule-input'
                                inputMode='numeric'
                                maxLength={2}
                                placeholder='HH'
                                aria-label='From hours'
                                value={hours[daySchedule].fromHour}
                                onChange={(e) => handleHoursChange('fromHour', e.target.value)}
                              />
                              <span>:</span>
                              <Input
                                className='schedule-input'
                                inputMode='numeric'
                                maxLength={2}
                                placeholder='MM'
                                aria-label='From minutes'
                                value={hours[daySchedule].fromMinute}
                                onChange={(e) => handleHoursChange('fromMinute', e.target.value)}
                              />
                            </div>
                            <span> — </span>
                            <div className='schedule-time'>
                              <Input
                                className='schedule-input'
                                inputMode='numeric'
                                maxLength={2}
                                placeholder='HH'
                                aria-label='To hours'
                                value={hours[daySchedule].toHour}
                                onChange={(e) => handleHoursChange('toHour', e.target.value)}
                              />
                              <span>:</span>
                              <Input
                                className='schedule-input'
                                inputMode='numeric'
                                maxLength={2}
                                placeholder='MM'
                                aria-label='To minutes'
                                value={hours[daySchedule].toMinute}
                                onChange={(e) => handleHoursChange('toMinute', e.target.value)}
                              />
                            </div>
                          </div>
                          <div className='checkbox-container'>
                            <label className='everyDayCheckbox-label schedule-hint'>
                              <Input
                                className='checkbox everyDayCheckbox'
                                type='checkbox'
                                hidden
                                checked={applyTo === 'wholeweek'}
                                onChange={(e) => (e.target.checked ? setApplyTo('wholeweek') : setApplyTo('none'))}></Input>
                              <span className='checkbox-custom'></span>
                              <span>Apply to the whole week</span>
                            </label>
                            <label className='everyWeekDayCheckbox-label schedule-hint'>
                              <Input
                                className='checkbox everyWeekDayCheckbox'
                                type='checkbox'
                                hidden
                                checked={applyTo === 'weekdays'}
                                onChange={(e) => (e.target.checked ? setApplyTo('weekdays') : setApplyTo('none'))}></Input>
                              <span className='checkbox-custom'></span>
                              <span>Apply to all weekdays</span>
                            </label>

                            <span className='hint-text'>You can change it any time and for any day</span>
                          </div>

                          <Btn className='submitDaySchedule btn-green' type='submit'>
                            Add a slot
                          </Btn>
                        </>
                      )}

                      {scheduleError && <p className='error'>{scheduleError}</p>}
                    </div>
                  </form>
                  {availability &&
                    WEEK.map((weekday, index) => {
                      const key = WEEK_DAYS[index];
                      const slots = availability.weekly[key];

                      if (slots.length !== 0) {
                        return (
                          <div key={weekday} className='weekday-container'>
                            <div className='weekday-wrapper'>
                              <span className='weekday'>{weekday}</span>
                              <div className='time_slots'>
                                {slots.map((slot) => {
                                  return (
                                    <div key={slot.from} className='time_slot'>
                                      <span>{slot.from}</span>&nbsp;&ndash;&nbsp;<span>{slot.to}</span>
                                      <button className='btn remove-slot' type='button' onClick={() => handleRemoveSlot(key, slot)}>
                                        X
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      }
                    })}
                </div>
              </div>
            )}
            <SlotCalendar date={date} onDateChange={handleDateChange} bookedDates={bookedDates} blockedPeriods={blockedPeriods}>
              {availability === null && <p className='scan-industry'>Loading...</p>}
              {dayPeriod && (
                <>
                  <p className='scan-industry'>
                    {dayPeriod.from === dayPeriod.to ? 'This day is blocked' : `Blocked period: ${formatPeriod(dayPeriod)}`}
                  </p>
                  <Btn
                    className='time-off-btn btn-green'
                    text={dayPeriod.from === dayPeriod.to ? 'Unblock day' : 'Unblock whole period'}
                    onClick={() => handleUnblockPeriod(dayPeriod.id)}
                  />
                </>
              )}
              {availability && !dayPeriod && <Btn className='time-off-btn' text='Block whole day' onClick={() => handleBlockPeriod(date, date)} />}
              {availability && !dayPeriod && offeredDurations.length > 1 && (
                <OptionChips
                  options={offeredDurations.map((item) => ({ value: item, label: `${item} min` }))}
                  value={duration}
                  onChange={setSelectedDuration}
                />
              )}
              {availability && !dayPeriod && daySlots.length === 0 && <p className='scan-industry'>No working hours on this day</p>}
              {daySlots.length > 0 && (
                <div className='slots'>
                  {daySlots.map((slot) => {
                    const start = toMinutes(slot);
                    const end = start + duration;
                    const blockedRanges = dayBlockedRanges.filter((range) => start < toMinutes(range.to) && end > toMinutes(range.from));
                    const isBlocked = blockedRanges.length > 0;
                    const slotBookings = dayBookings.filter(
                      (booking) => start < toMinutes(booking.end) + breakMinutes && end + breakMinutes > toMinutes(booking.start),
                    );
                    const isBooked = slotBookings.length > 0;
                    const label = isBooked ? `${slot} · booked` : isBlocked ? `${slot} · blocked` : slot;

                    return (
                      <Btn
                        key={slot}
                        text={label}
                        className={isBooked ? 'btn-red' : isBlocked ? '' : 'btn-green'}
                        onClick={() => {
                          if (!isBooked) return handleToggle(slot, blockedRanges);
                          setBookingsNotice('');
                          setOpenedBookings(slotBookings);
                        }}
                      />
                    );
                  })}
                </div>
              )}

              {error && <p className='scan-industry'>{error}</p>}
            </SlotCalendar>
            <Modal className='schedule-modal' isOpen={openedBookings.length > 0} onClose={() => setOpenedBookings([])}>
              <h2 className='modal-title'>Booking details</h2>
              {bookingsNotice && <p className='error'>{bookingsNotice}</p>}
              {openedBookings.map((booking) => (
                <BookingInfo
                  key={booking.id}
                  booking={booking}
                  durations={offeredDurations}
                  availability={availability}
                  bookings={bookings}
                  partnerId={user.id}
                  onCancel={handleCancelBooking}
                  onPropose={handleProposeChange}
                />
              ))}
            </Modal>
          </div>
        </>
      ) : (
        <div>To see your schedule please login as a partner</div>
      )}
    </div>
  );
}

export default Schedule;
