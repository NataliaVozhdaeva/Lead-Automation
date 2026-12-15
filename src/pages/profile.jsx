import { useState } from 'react';
import { Navigate } from 'react-router';

import { useAuth } from '../context/authContext';
import Avatar from '../components/avatar';
import Nav from '../components/nav';
import Input from '../components/input';
import Textarea from '../components/textarea';
import Select from '../components/select';
import Btn from '../components/button';
import { QRCodeSVG } from 'qrcode.react';
import { FALLBACK_CURRENCY, formatRange, getCurrencyOptions } from '../utils/currency';
import { getIndustryLabel, industryOptions } from '../utils/industries';
import ServicesForm from '../components/servicesForm';
import PriceList from '../components/priceList';
import '../styles/profile.css';

const contactLabels = {
  email: 'e-mail',
  phone: 'phone',
};

const roleLabels = {
  customer: 'Customer',
  partner: 'Partner',
};

const contactOptions = [
  { value: 'email', label: 'e-mail' },
  { value: 'phone', label: 'phone' },
];

const roleOptions = [
  { value: 'customer', label: 'Customer' },
  { value: 'partner', label: 'Partner' },
];

function buildEditForm(user) {
  return {
    contact: user.contact ?? '',
    phone: user.phone ?? '',
    firstName: user.firstName ?? '',
    lastName: user.lastName ?? '',
    role: user.role ?? '',
    currency: user.currency ?? '',
    industry: user.industry ?? '',
    activities: user.activities?.join(', ') ?? '',
    locations: user.locations?.join(', ') ?? '',
    priceFrom: user.priceFrom ?? '',
    priceTo: user.priceTo ?? '',
  };
}

function Profile() {
  const { user, isLoading, logout, updateProfile } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [editError, setEditError] = useState('');
  const [isServicesFormOpen, setIsServicesFormOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error(error);
    }
  };

  const startEditing = () => {
    setEditError('');
    setEditForm(buildEditForm(user));
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditForm(null);
    setEditError('');
  };

  const updateField = (field, value) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError('');

    if (!editForm.firstName.trim() || !editForm.lastName.trim()) {
      setEditError('First name and last name are required');
      return;
    }
    if (editForm.contact === 'phone' && !editForm.phone.trim()) {
      setEditError('Specify your phone number');
      return;
    }
    if (!editForm.role) {
      setEditError('Please choose a role');
      return;
    }

    let roleData = {};
    if (editForm.role === 'partner') {
      const activities = editForm.activities
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      const locations = editForm.locations
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      const priceFrom = editForm.priceFrom !== '' ? Number(editForm.priceFrom) : null;
      const priceTo = editForm.priceTo !== '' ? Number(editForm.priceTo) : null;

      if (!editForm.industry) {
        setEditError('Please choose an industry');
        return;
      }
      if (activities.length === 0) {
        setEditError('Specify at least one area of activity');
        return;
      }
      if (locations.length === 0) {
        setEditError('Specify at least one location');
        return;
      }
      if (priceFrom !== null && priceTo !== null && priceFrom > priceTo) {
        setEditError('Minimum price cannot be greater than maximum price');
        return;
      }

      roleData = { industry: editForm.industry, activities, locations, priceFrom, priceTo };
    }

    try {
      await updateProfile({
        contact: editForm.contact || null,
        phone: editForm.phone.trim(),
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        role: editForm.role,
        ...(editForm.currency && { currency: editForm.currency }),
        ...roleData,
      });
      setIsEditing(false);
      setEditForm(null);
    } catch (err) {
      setEditError(err.message);
    }
  };

  if (isLoading) {
    return (
      <div className='profile contentContainer'>
        <Nav />
      </div>
    );
  }

  if (!user) {
    return <Navigate to='/' replace />;
  }

  return (
    <div className='profile contentContainer'>
      <Nav />
      <h1 className='title title--main'>Profile</h1>

      {isEditing ? (
        <form className='content' onSubmit={handleEditSubmit}>
          <div className='profile-card'>
            <Avatar email={user.email} size={72} />
            <dl className='profile-details'>
              <div className='profile-row'>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
              <div className='profile-row'>
                <dt>Member since</dt>
                <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
              </div>
            </dl>
          </div>

          <div className='profile-card additional-info'>
            {editForm.role === 'partner' && (
              <div className='profile-hint'>
                <span className='info-icon icon btn'>
                  <i>i</i>
                </span>
                <span className='hint-text'>You can fill it to be able to share anytime with your partners</span>
              </div>
            )}

            <div className='additional-info-fields'>
              <label className='field-label'>
                <span>First name</span>
                <Input
                  className='first-name'
                  type='text'
                  placeholder='first name'
                  value={editForm.firstName}
                  onChange={(e) => updateField('firstName', e.target.value)}
                  required
                />
              </label>
              <label className='field-label'>
                <span>Last name</span>
                <Input
                  className='last-name'
                  type='text'
                  placeholder='last name'
                  value={editForm.lastName}
                  onChange={(e) => updateField('lastName', e.target.value)}
                  required
                />
              </label>
              <label className='field-label field-label--inline'>
                <span>Preferred contact</span>
                <Select
                  className='select-contact'
                  options={contactOptions}
                  value={editForm.contact}
                  onChange={(value) => updateField('contact', value)}
                  placeholder='Preferred way to contact'
                />
              </label>
              <label className='field-label field-label--inline'>
                <span>Role</span>
                <Select
                  className='select-role'
                  options={roleOptions}
                  value={editForm.role}
                  onChange={(value) => updateField('role', value)}
                  placeholder='I am a...'
                />
              </label>
              <label className='field-label field-label--inline'>
                <span>Currency</span>
                <Select
                  className='select-currency'
                  options={getCurrencyOptions(editForm.currency)}
                  value={editForm.currency}
                  onChange={(value) => updateField('currency', value)}
                  placeholder='Currency'
                />
              </label>
            </div>

            {editForm.contact === 'phone' && (
              <label className='field-label'>
                <span>Phone number</span>
                <Input
                  className='phone'
                  type='tel'
                  placeholder='Phone number'
                  value={editForm.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  required
                />
              </label>
            )}

            {editForm.role === 'partner' && (
              <div className='role-fields'>
                <label className='field-label field-label--inline'>
                  <span>Industry</span>
                  <Select
                    className='select-industry'
                    options={industryOptions}
                    value={editForm.industry}
                    onChange={(value) => updateField('industry', value)}
                    placeholder='Industry'
                  />
                </label>
                <label className='field-label'>
                  <span>Areas of activity</span>
                  <Textarea
                    className='activities'
                    placeholder='Comma separated (e.g. plumbing, painting, cleaning)'
                    value={editForm.activities}
                    onChange={(e) => updateField('activities', e.target.value)}
                    required
                  />
                </label>
                <label className='field-label'>
                  <span>Locations</span>
                  <Input
                    className='locations'
                    type='text'
                    placeholder='Comma separated (e.g. New York, Boston)'
                    value={editForm.locations}
                    onChange={(e) => updateField('locations', e.target.value)}
                    required
                  />
                </label>
                <label className='field-label'>
                  <span>Price range</span>
                  <div className='price-range'>
                    <Input
                      className='price-input'
                      type='number'
                      min='0'
                      placeholder='from'
                      value={editForm.priceFrom}
                      onChange={(e) => updateField('priceFrom', e.target.value)}
                    />
                    <span>—</span>
                    <Input
                      className='price-input'
                      type='number'
                      min='0'
                      placeholder='to'
                      value={editForm.priceTo}
                      onChange={(e) => updateField('priceTo', e.target.value)}
                    />
                  </div>
                </label>
              </div>
            )}

            {editError && <p className='form-error'>{editError}</p>}
            <div className='edit-actions'>
              <Btn text='Cancel' type='button' className='accountBtn accountBtn-cancel' onClick={cancelEditing} />
              <button type='submit' className='btn btn-green additional_info-btn'>
                Save
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className='content'>
          <div className='profile-card'>
            <Avatar email={user.email} size={72} />
            <dl className='profile-details'>
              <div className='profile-row'>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
              <div className='profile-row'>
                <dt>Member since</dt>
                <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
              </div>
            </dl>
            {user.role === 'partner' && (
              <div className='profile-qr-wrapper'>
                <a className='profile-qr' href={`/scan/${user.id}`} target='_blank' rel='noreferrer' aria-label='Open your public page'>
                  <QRCodeSVG value={`${window.location.origin}/scan/${user.id}`} size={96} bgColor='transparent' fgColor='#3a5a4a' />
                </a>
                <span className='hint-text'>Save this QR code to share your profile with customers anytime</span>
              </div>
            )}
            <Btn text='Log Out' className='accountBtn accountBtn-logout' onClick={handleLogout} />
          </div>

          <div className='profile-card additional-info'>
            <Btn text='Edit' className='accountBtn accountBtn-edit btn-green' onClick={startEditing} />
            {user.role === 'partner' && (
              <div className='profile-hint'>
                <span className='info-icon icon btn'>
                  <i>i</i>
                </span>
                <span className='hint-text'>You can fill it to be able to share anytime with your partners</span>
              </div>
            )}

            <dl className='profile-details'>
              <div className='profile-row'>
                <dt>First name</dt>
                <dd>{user.firstName || 'Not set'}</dd>
              </div>
              <div className='profile-row'>
                <dt>Last name</dt>
                <dd>{user.lastName || 'Not set'}</dd>
              </div>
              <div className='profile-row'>
                <dt>Preferred contact</dt>
                <dd>{contactLabels[user.contact] ?? 'Not set'}</dd>
              </div>
              <div className='profile-row'>
                <dt>Role</dt>
                <dd>{roleLabels[user.role] ?? 'Not set'}</dd>
              </div>
              <div className='profile-row'>
                <dt>Currency</dt>
                <dd>{user.currency ?? 'Not set'}</dd>
              </div>
              {user.contact === 'phone' && (
                <div className='profile-row'>
                  <dt>Phone number</dt>
                  <dd>{user.phone || 'Not set'}</dd>
                </div>
              )}
              {user.role === 'partner' && (
                <>
                  <div className='profile-row'>
                    <dt>Industry</dt>
                    <dd>{getIndustryLabel(user.industry)}</dd>
                  </div>
                  <div className='profile-row'>
                    <dt>Areas of activity</dt>
                    <dd>{user.activities?.join(', ') || 'Not set'}</dd>
                  </div>
                  <div className='profile-row'>
                    <dt>Locations</dt>
                    <dd>{user.locations?.join(', ') || 'Not set'}</dd>
                  </div>
                  <div className='profile-row'>
                    <dt>Price range</dt>
                    <dd>{formatRange(user.priceFrom, user.priceTo, user.currency ?? FALLBACK_CURRENCY)}</dd>
                  </div>
                </>
              )}
            </dl>
          </div>

          {user.role === 'partner' && (
            <>
              <PriceList onAddClick={isServicesFormOpen ? undefined : () => setIsServicesFormOpen(true)} />
              {isServicesFormOpen && <ServicesForm onClose={() => setIsServicesFormOpen(false)} />}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default Profile;
