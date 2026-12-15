import { NavLink } from 'react-router';

import { useAuth } from '../context/authContext';
import Avatar from './avatar';

const links = [
  { to: '/', label: 'Home' },
  { to: '/requests', label: 'Requests' },
  { to: '/help', label: 'Help' },
  { to: '/profile', label: 'Profile' },
  { to: '/schedule', label: 'Schedule', role: 'partner' },
  { to: '/bookings', label: 'My bookings', role: 'customer' },
  // { to: '/templates', label: 'Templates' },
];

function Nav() {
  const { user } = useAuth();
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
        </NavLink>
      ))}
    </nav>
  );
}

export default Nav;
