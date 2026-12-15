import { useState } from 'react';

import BookingChangeForm from './bookingChangeForm';
import Btn from './button';
import Textarea from './textarea';
import { BOOKING_NOTE_MAX_LENGTH, getDuration } from '../utils/availability';

const DEFAULT_CANCEL_NOTE =
  'Sorry, due to circumstances beyond my control I have to cancel. Please choose another available time.';

function formatProposal({ date, start, end }) {
  const day = new Date(`${date}T00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return `${day}, ${start}–${end}`;
}

function getProposalKind(booking) {
  const isMoved = booking.proposal.date !== booking.date || booking.proposal.start !== booking.start;
  const isExtended = getDuration(booking.proposal) !== getDuration(booking);
  if (isMoved && isExtended) return 'reschedule and extend';
  return isMoved ? 'reschedule' : 'extend';
}

function BookingInfo({ booking, durations, partnerId, availability, bookings, onCancel, onPropose }) {
  const [mode, setMode] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cancelNote, setCancelNote] = useState(DEFAULT_CANCEL_NOTE);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    setIsSubmitting(true);
    const isCancelled = await onCancel(booking.id, cancelNote, setError);
    if (!isCancelled) setIsSubmitting(false);
  };

  const handleKeep = () => {
    setMode(null);
    setCancelNote(DEFAULT_CANCEL_NOTE);
    setError('');
  };

  return (
    <div className='booking-info'>
      <dl className='profile-details'>
        <div className='profile-row'>
          <dt>Date</dt>
          <dd>
            {new Date(`${booking.date}T00:00`).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </dd>
        </div>
        <div className='profile-row'>
          <dt>Time</dt>
          <dd>
            {booking.start}–{booking.end}
          </dd>
        </div>
        <div className='profile-row'>
          <dt>Customer</dt>
          <dd>{booking.customerName}</dd>
        </div>
        <div className='profile-row'>
          <dt>Request</dt>
          <dd className='booking-info-request'>{booking.requestDescription ?? 'No request linked'}</dd>
        </div>
        <div className='profile-row'>
          <dt>Note</dt>
          <dd>{booking.note || 'No note'}</dd>
        </div>
      </dl>

      {booking.proposal?.status === 'pending' && (
        <p className='scan-industry'>
          You sent a request to {getProposalKind(booking)} this appointment: {formatProposal(booking.proposal)}. Waiting for the customer to confirm.
        </p>
      )}
      {booking.proposal?.status === 'declined' && <p className='error'>The customer declined the proposed change.</p>}

      {mode === 'cancel' ? (
        <>
          <label className='field-label'>
            Message to the customer
            <Textarea
              placeholder='Message to the customer (optional)'
              rows={4}
              maxLength={BOOKING_NOTE_MAX_LENGTH}
              value={cancelNote}
              onChange={(e) => setCancelNote(e.target.value)}
            />
          </label>
          <div className='booking-info-actions'>
            <Btn className='time-off-btn' text='Keep booking' disabled={isSubmitting} onClick={handleKeep} />
            <Btn
              className='time-off-btn btn-red'
              text={isSubmitting ? 'Cancelling…' : 'Confirm cancellation'}
              disabled={isSubmitting}
              onClick={handleConfirm}
            />
          </div>
        </>
      ) : mode ? (
        <BookingChangeForm
          booking={booking}
          partnerId={partnerId}
          durations={durations}
          availability={availability}
          bookings={bookings}
          mode={mode}
          onSubmit={onPropose}
          onBack={() => setMode(null)}
        />
      ) : (
        <div className='booking-info-actions'>
          <Btn className='time-off-btn' text='Reschedule' onClick={() => setMode('move')} />
          <Btn className='time-off-btn' text='Extend' onClick={() => setMode('extend')} />
          <Btn className='time-off-btn' text='Reschedule and extend' onClick={() => setMode('both')} />
          <Btn className='time-off-btn btn-red' text='Cancel booking' onClick={() => setMode('cancel')} />
        </div>
      )}
      {error && <p className='error'>{error}</p>}
    </div>
  );
}

export default BookingInfo;
