import React from 'react';
import type { User } from '@supabase/supabase-js';
import { AdminGate } from './AdminGate';
import { AdminShell } from './AdminShell';

export interface AdminAppProps {
  user: User;
  onSignOut: () => void;
}

export const AdminApp: React.FC<AdminAppProps> = ({ user, onSignOut }) => {
  return (
    <AdminGate userEmail={user.email} onSignOut={onSignOut}>
      {(identity) => (
        <AdminShell identity={identity} userEmail={user.email} onSignOut={onSignOut} />
      )}
    </AdminGate>
  );
};

export default AdminApp;
