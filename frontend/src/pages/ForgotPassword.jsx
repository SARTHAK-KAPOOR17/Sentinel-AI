import { Link } from 'react-router';
import * as api from '../api.js';
import Button, { linkClass } from '../components/Button.jsx';
import Card from '../components/Card.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
import { useAction } from '../queries.js';

export default function ForgotPassword() {
  const send = useAction(api.forgotPassword);
  if (send.isSuccess) {
    return (
      <Card
        title="Look into your inbox"
        text={`If ${send.variables.email} has an account with a password, an email with a link is on its way. The link works for 30 minutes. If nothing arrives, check the spam folder.`}
      />
    );
  }
  return (
    <Card title="Forgot your password?" text="You get an email with a link, and can then choose a new one.">
      <form onSubmit={onSubmit(send.mutate)} className="space-y-4">
        <Field label="Email address" name="email" type="email" autoComplete="username" required />
        <FormError error={send.error} />
        <Button type="submit" look="bright" isBusy={send.isPending}>Send the link</Button>
      </form>
      <p className="text-center"><Link to="/login" className={linkClass}>Back to signing in</Link></p>
    </Card>
  );
}
