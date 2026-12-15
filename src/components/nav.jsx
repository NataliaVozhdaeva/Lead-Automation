import { useEffect, useState } from 'react';
import { NavLink } from 'react-router';

import { bookingsApi } from '../api/bookingsApi';
import { useAuth } from '../context/authContext';
import Avatar from './avatar';
import { ACTIVE_BOOKING_STATUSES } from '../utils/availability';
import { todayISO } from '../utils/schedule';

const links = [
  { to: '/', label: 'Home' },
  { to: '/requests', label: 'Requests' },
  { to: '/help', label: 'Help' },
  { to: '/profile', label: 'Profile' },
  { to: '/schedule', label: 'Schedule', role: 'partner' },
  { to: '/bookings', label: 'My bookings', role: 'customer' },
  // { to: '/templates', label: 'Templates' },
];

export function countPendingChanges(bookings) {
  return bookings.filter(
    (booking) => ACTIVE_BOOKING_STATUSES.includes(booking.status) && booking.date >= todayISO() && booking.proposal?.status === 'pending',
  ).length;
}

function Nav({ pendingChanges }) {
  const { user } = useAuth();
  const [fetchedCount, setFetchedCount] = useState(0);
  const isCustomer = user?.role === 'customer';

  useEffect(() => {
    if (!isCustomer) return;
    bookingsApi
      .getMyBookings()
      .then((bookings) => setFetchedCount(countPendingChanges(bookings)))
      .catch(() => setFetchedCount(0));
  }, [isCustomer]);

  const badgeCount = isCustomer ? (pendingChanges ?? fetchedCount) : 0;
  const visibleLinks = links.filter(({ to, role }) => {
    if (to === '/profile' && !user) return false;
    return !role || user?.role === role;
  });

  return (
    <nav className='pages-navigation'>
      {visibleLinks.map(({ to, label }) => (
        <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'btn navlink navlink--active' : 'btn navlink')}>
          {to === '/profile' && user && <Avatar email={user.email} size={20} />}
          <span>{label}</span>
          {to === '/bookings' && badgeCount > 0 && <span className='nav-badge'>{badgeCount}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

export default Nav;
