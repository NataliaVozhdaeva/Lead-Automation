import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { bookingsApi } from '../api/bookingsApi';
import Btn from '../components/button';
import ChangeDeadline from '../components/changeDeadline';
import Modal from '../components/modal';
import Nav, { countPendingChanges } from '../components/nav';
import { useAuth } from '../context/authContext';
import { ACTIVE_BOOKING_STATUSES, isBookingLocked } from '../utils/availability';
import { todayISO } from '../utils/schedule';

import '../styles/profile.css';
import '../styles/requests.css';
import '../styles/myBookings.css';

function formatWhen({ date, start, end }) {
  const day = new Date(`${date}T00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return `${day}, ${start}–${end}`;
}

function BookingCard({ booking, children }) {
  return (
    <li className='profile-card booking-card my-booking'>
      <h3>{formatWhen(booking)}</h3>
      <p>
        with{' '}
        <Link to={`/profile/${booking.partnerId}`} className='match-name'>
          {booking.partnerName || 'Partner'}
        </Link>
      </p>
      {children}
    </li>
  );
}

function MyBookings() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const isCustomer = user?.role === 'customer';
  const [bookings, setBookings] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [openedBooking, setOpenedBooking] = useState(null);
  const [actionError, setActionError] = useState('');
  const [proposalError, setProposalError] = useState(null);

  const loadBookings = () =>
    bookingsApi
      .getMyBookings()
      .then(setBookings)
      .catch((err) => setLoadError(err.message));

  useEffect(() => {
    if (isCustomer) loadBookings();
  }, [isCustomer]);

  const closeBooking = () => {
    setOpenedBooking(null);
    setActionError('');
  };

  const cancelOpenedBooking = async (onSuccess) => {
    try {
      await bookingsApi.cancelBooking(openedBooking.id);
      onSuccess();
    } catch (err) {
      setActionError(err.message);
      loadBookings();
    }
  };

  const handleCancel = () =>
    cancelOpenedBooking(() => {
      closeBooking();
      loadBookings();
    });

  const handleReschedule = () =>
    cancelOpenedBooking(() => {
      navigate(`/book/${openedBooking.partnerId}`, { state: { requestId: openedBooking.requestId } });
    });

  const handleProposalAnswer = async (booking, accepted) => {
    setProposalError(null);
    try {
      await bookingsApi.respondToProposal(booking.id, accepted);
    } catch (err) {
      setProposalError({ id: booking.id, message: err.message });
    }
    loadBookings();
  };

  const futureBookings = (bookings ?? []).filter((booking) => booking.date >= todayISO());
  const upcoming = futureBookings.filter((booking) => ACTIVE_BOOKING_STATUSES.includes(booking.status));
  const cancelledByPartner = futureBookings.filter((booking) => booking.status === 'cancelled' && booking.cancelledBy === 'partner');

  if (isLoading) return null;

  return (
    <div className='profile contentContainer'>
      <Nav pendingChanges={bookings ? countPendingChanges(bookings) : undefined} />
      {isCustomer ? (
        <>
          <h1 className='title title--main'>My bookings</h1>
          <div className='content'>
            {loadError && <p className='error'>{loadError}</p>}
            {bookings === null && !loadError && <p className='scan-industry'>Loading...</p>}

            {bookings !== null && (
              <section>
                <h2>Upcoming</h2>
                {upcoming.length === 0 && <p className='scan-industry'>You have no upcoming bookings</p>}
                <ul className='my-bookings-list'>
                  {upcoming.map((booking) => (
                    <BookingCard key={booking.id} booking={booking}>
                      {booking.note && <p className='my-booking-note'>{booking.note}</p>}
                      {booking.proposal?.status === 'pending' && (
                        <div className='booking-proposal'>
                          <p>
                            <strong>The partner proposes a change:</strong> {formatWhen(booking.proposal)}
                          </p>
                          {booking.proposal.message && <p className='my-booking-note'>“{booking.proposal.message}”</p>}
                          <div className='appointment-btns-container'>
                            <Btn text='Accept' className='btn-green' onClick={() => handleProposalAnswer(booking, true)} />
                            <Btn text='Decline' className='btn-red' onClick={() => handleProposalAnswer(booking, false)} />
                          </div>
                          {proposalError?.id === booking.id && <p className='error'>{proposalError.message}</p>}
                        </div>
                      )}
                      {isBookingLocked(booking) ? (
                        <ChangeDeadline date={booking.date} />
                      ) : (
                        <Btn className='time-off-btn my-booking-btn' text='Change or cancel' onClick={() => setOpenedBooking(booking)} />
                      )}
                    </BookingCard>
                  ))}
                </ul>
              </section>
            )}

            {cancelledByPartner.length > 0 && (
              <section>
                <h2>Cancelled by partner</h2>
                <ul className='my-bookings-list'>
                  {cancelledByPartner.map((booking) => (
                    <BookingCard key={booking.id} booking={booking}>
                      {booking.cancelNote && <p className='my-booking-note'>“{booking.cancelNote}”</p>}
                    </BookingCard>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <Modal isOpen={!!openedBooking} onClose={closeBooking}>
            {openedBooking && (
              <>
                <h2 className='modal-title'>Your appointment</h2>
                <p>{formatWhen(openedBooking)}</p>
                <ChangeDeadline date={openedBooking.date} />
                {actionError && <p className='error'>{actionError}</p>}
                {!actionError && (
                  <div className='appointment-btns-container'>
                    <Btn text='Reschedule' onClick={handleReschedule} />
                    <Btn text='Cancel appointment' className='btn-red' onClick={handleCancel} />
                  </div>
                )}
              </>
            )}
          </Modal>
        </>
      ) : (
        <div>To see your bookings please login as a customer</div>
      )}
    </div>
  );
}

export default MyBookings;
