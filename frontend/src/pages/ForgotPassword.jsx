import * as api from '../api.js';
import Button from '../components/Button.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
import FormPage from '../components/FormPage.jsx';
import { useAction } from '../queries.js';

export default function ForgotPassword() {
  const send = useAction(api.forgotPassword);
  if (send.isSuccess) {
    return (
      <FormPage
        title="Look into your inbox"
        text={`If ${send.variables.email} has an account with a password, an email with a link is on its way. The link works for 30 minutes. If nothing arrives, check the spam folder.`}
      />
    );
  }
  return (
    <FormPage title="Forgot your password?" text="You get an email with a link, and can then choose a new one.">
      <form onSubmit={onSubmit(send.mutate)} className="space-y-4">
        <Field label="Email address" name="email" type="email" autoComplete="username" required />
        <FormError error={send.error} />
        <Button type="submit" look="primary" isBusy={send.isPending}>Send the link</Button>
      </form>
    </FormPage>
  );
}
