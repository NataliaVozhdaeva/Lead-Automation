import { useEffect, useState } from 'react';
import { DayPicker } from 'react-day-picker';

import { bookingsApi } from '../api/bookingsApi';
import Btn from './button';
import OptionChips from './optionChips';
import Textarea from './textarea';
import { BOOKING_NOTE_MAX_LENGTH, getAvailableSlots, getDuration, toMinutes, toTime } from '../utils/availability';

import 'react-day-picker/style.css';

const NOT_SUITABLE_HINT = " If you agree but the new time doesn't suit you, just cancel this booking and choose a new slot in my schedule.";

function formatWhen({ date, start, end }) {
  const day = new Date(`${date}T00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return `${day}, ${start}–${end}`;
}

function getDefaultMessage({ mode, newWhen, newEnd }) {
  const proposal = newWhen ? ` How about ${newWhen}?` : '';
  const messages = {
    move: `Sorry, I need to move this appointment.${proposal}`,
    extend: `I think this appointment needs more time: it would end at ${newEnd}. Please confirm the longer slot.`,
    both: `Sorry, I need to move this appointment, and I think it needs more time.${proposal}`,
  };
  return messages[mode] + NOT_SUITABLE_HINT;
}

function BookingChangeForm({ booking, partnerId, durations, availability, bookings, mode, onSubmit, onBack }) {
  const isMove = mode === 'move' || mode === 'both';
  const isExtend = mode === 'extend' || mode === 'both';

  const [extendBy, setExtendBy] = useState(durations[0]);
  const [date, setDate] = useState(booking.date);
  const [slots, setSlots] = useState(null);
  const [selected, setSelected] = useState('');
  const [customMessage, setCustomMessage] = useState(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const newDuration = getDuration(booking) + (isExtend ? extendBy : 0);

  const otherBookings = bookings.filter((item) => item.id !== booking.id);
  const hasNoFreeTime = (day) => {
    const dayISO = day.toLocaleDateString('en-CA');
    return !getAvailableSlots(availability, otherBookings, dayISO, newDuration).some((slot) => dayISO !== booking.date || slot !== booking.start);
  };

  const freeSlots = slots?.filter((slot) => date !== booking.date || slot !== booking.start) ?? null;
  const newStart = isMove ? selected : booking.start;
  const newEnd = newStart ? toTime(toMinutes(newStart) + newDuration) : '';
  const newWhen = isMove && selected ? formatWhen({ date, start: selected, end: newEnd }) : '';
  const message = customMessage ?? getDefaultMessage({ mode, newWhen, newEnd });

  useEffect(() => {
    if (!isMove || !date) return;

    let cancelled = false;
    setSlots(null);
    setSelected('');
    bookingsApi
      .getSlots(partnerId, date, newDuration, booking.id)
      .then((result) => !cancelled && setSlots(result))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [isMove, partnerId, booking.id, date, newDuration]);

  const handleSubmit = async () => {
    if (isMove && !selected) {
      setError('Choose a new date and time first');
      return;
    }

    setError('');
    setIsSubmitting(true);
    const payload = { message };
    if (isMove) Object.assign(payload, { date, start: selected });
    if (isExtend) payload.extendBy = extendBy;

    const isSent = await onSubmit(booking.id, payload, setError);
    if (isSent) onBack();
    else setIsSubmitting(false);
  };

  return (
    <>
      {isExtend && (
        <div>
          <p className='scan-industry'>Extend by</p>
          <OptionChips options={durations.map((item) => ({ value: item, label: `+${item} min` }))} value={extendBy} onChange={setExtendBy} />
        </div>
      )}

      {isMove && (
        <div>
          <p className='scan-industry'>New date and time</p>
          <DayPicker
            mode='single'
            selected={new Date(`${date}T00:00`)}
            onSelect={(day) => day && setDate(day.toLocaleDateString('en-CA'))}
            disabled={hasNoFreeTime}
          />
          {freeSlots === null && <p className='scan-industry'>Loading...</p>}
          {freeSlots?.length === 0 && <p className='scan-industry'>No available time on this day</p>}
          {freeSlots?.length > 0 && (
            <div className='slots'>
              {freeSlots.map((slot) => (
                <Btn key={slot} text={slot} className={slot === selected ? 'btn-green' : ''} onClick={() => {
                    setSelected(slot);
                    setError('');
                  }} />
              ))}
            </div>
          )}
        </div>
      )}

      <label className='field-label'>
        Message to the customer
        <Textarea
          placeholder='Message to the customer (optional)'
          rows={5}
          maxLength={BOOKING_NOTE_MAX_LENGTH}
          value={message}
          onChange={(e) => setCustomMessage(e.target.value)}
        />
      </label>
      <p className='scan-industry'>The change applies only after the customer confirms it.</p>
      <div className='booking-info-actions'>
        <Btn className='time-off-btn' text='Back' disabled={isSubmitting} onClick={onBack} />
        <Btn
          className='time-off-btn btn-green'
          text={isSubmitting ? 'Sending…' : 'Send to customer'}
          disabled={isSubmitting}
          onClick={handleSubmit}
        />
      </div>
      {error && <p className='error'>{error}</p>}
    </>
  );
}

export default BookingChangeForm;
