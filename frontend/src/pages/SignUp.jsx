import { Link } from 'react-router';
import * as api from '../api.js';
import Button, { linkClass } from '../components/Button.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
import FormPage from '../components/FormPage.jsx';
import SignInOptions from '../components/SignInOptions.jsx';
import { setUser, useAction } from '../queries.js';

export default function SignUp() {
  const signUp = useAction(api.signUp, setUser);
  return (
    <FormPage title="Create your account" text="It is free. You can delete it at any time, with everything in it.">
      <SignInOptions />
      <form onSubmit={onSubmit(signUp.mutate)} className="space-y-4">
        <Field label="Name" name="name" autoComplete="name" minLength={2} maxLength={80} required />
        <Field label="Email address" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." required />
        <FormError error={signUp.error} />
        <Button type="submit" look="primary" isBusy={signUp.isPending} className="w-full">Create account</Button>
      </form>
      <p>Already have an account? <Link to="/" className={linkClass}>Sign in</Link></p>
      <p className="text-muted">What is stored about you is on the <Link to="/privacy" className={linkClass}>privacy page</Link>.</p>
    </FormPage>
  );
}
