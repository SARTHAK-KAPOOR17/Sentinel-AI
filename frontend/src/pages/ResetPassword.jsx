import { Link, useLocation, useNavigate } from 'react-router';
import * as api from '../api.js';
import Button, { linkClass } from '../components/Button.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
import FormPage from '../components/FormPage.jsx';
import { setUser, useAction } from '../queries.js';

// The secret of the link follows "#", because browsers never send that part to a server.
export default function ResetPassword() {
  const secret = useLocation().hash.slice(1);
  const navigate = useNavigate();
  const reset = useAction(
    ({ password }) => api.resetPassword({ secret, password }),
    (user) => {
      setUser(user);
      navigate('/dashboard', { replace: true });
    }
  );
  return (
    <FormPage title="Choose a new password" text="All devices that are signed in to your account are then signed out.">
      <form onSubmit={onSubmit(reset.mutate)} className="space-y-4">
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." required />
        <FormError error={reset.error} />
        <Button type="submit" look="primary" isBusy={reset.isPending}>Save and sign in</Button>
      </form>
      {reset.error ? <p>Links work once, and for 30 minutes. <Link to="/forgot-password" className={linkClass}>Send a new link</Link></p> : null}
    </FormPage>
  );
}
