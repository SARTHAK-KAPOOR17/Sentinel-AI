import { useState } from 'react';
import { Link } from 'react-router';
import * as api from '../api.js';
import Button, { linkClass } from '../components/Button.jsx';
import Dialog from '../components/Dialog.jsx';
import { Checkbox, Field, FormError, onSubmit } from '../components/Form.jsx';
import Page from '../components/Page.jsx';
import Panel from '../components/Panel.jsx';
import { formatDate } from '../lib/format.js';
import { leave, setUser, useAction, useOptions, useSignedInUser } from '../queries.js';

function Section({ title, text, children }) {
  return (
    <Panel title={title} className="animate-rise">
      <div className="max-w-md space-y-4">
        {text ? <p className="text-muted">{text}</p> : null}
        {children}
      </div>
    </Panel>
  );
}

const Done = ({ children }) => <p role="status" className="font-semibold text-good">{children}</p>;

function Profile({ user }) {
  const save = useAction(api.changeAccount, setUser);
  return (
    <Section title="Profile" text={`You have been here since ${formatDate(user.createdAt)}.`}>
      <form onSubmit={onSubmit(save.mutate)} className="space-y-4">
        <Field label="Name" name="name" defaultValue={user.name} autoComplete="name" minLength={2} maxLength={80} required />
        <FormError error={save.error} />
        <Button type="submit" look="panel" isBusy={save.isPending}>Save the name</Button>
        {save.isSuccess ? <Done>Saved.</Done> : null}
      </form>
    </Section>
  );
}

function AlertEmails({ user }) {
  const save = useAction((emailAlerts) => api.changeAccount({ emailAlerts }), setUser);
  const verify = useAction(api.sendVerification);
  return (
    <Section title="Alert emails" text={`They go to ${user.email}.`}>
      {user.isVerified ? (
        <Checkbox
          label="Email me when a server needs attention"
          hint="Once for each problem, and once more when it is over. Never more often than once an hour for the same one."
          checked={user.emailAlerts}
          disabled={save.isPending}
          onChange={(event) => save.mutate(event.target.checked)}
        />
      ) : (
        <>
          <p>Confirm your email address first. You got an email with a link when you created your account.</p>
          {verify.isSuccess ? <Done>A new link is on its way.</Done> : <Button look="panel" onClick={() => verify.mutate()} isBusy={verify.isPending}>Send a new link</Button>}
        </>
      )}
      <FormError error={save.error ?? verify.error} />
    </Section>
  );
}

function Password() {
  const change = useAction(api.changePassword);
  const submit = (event) => {
    const form = event.currentTarget;
    onSubmit((values) => change.mutate(values, { onSuccess: () => form.reset() }))(event);
  };
  return (
    <Section title="Password" text="Changing it signs out all your other devices.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
        <Field label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." required />
        <FormError error={change.error} />
        <Button type="submit" look="panel" isBusy={change.isPending}>Change the password</Button>
        {change.isSuccess ? <Done>Your password is changed.</Done> : null}
      </form>
    </Section>
  );
}

function OtherDevices() {
  const end = useAction(api.signOutElsewhere);
  return (
    <Section title="Other devices" text="For example, if you forgot to sign out somewhere.">
      <FormError error={end.error} />
      {end.isSuccess ? <Done>You are signed out everywhere except here.</Done> : <Button look="panel" onClick={() => end.mutate()} isBusy={end.isPending}>Sign out everywhere else</Button>}
    </Section>
  );
}

function DeleteAccount({ user }) {
  const [isOpen, setOpen] = useState(false);
  const remove = useAction(api.deleteAccount, () => leave('deleted'));
  const { password } = user.signsInWith;
  return (
    <Section title="Delete your account" text="This also deletes your servers with all their readings and alerts, and cannot be undone.">
      <Button look="danger" onClick={() => setOpen(true)}>Delete the account</Button>
      {isOpen ? (
        <Dialog title="Delete your account?" onClose={() => setOpen(false)}>
          <form onSubmit={onSubmit(remove.mutate)} className="space-y-5">
            <p>Your servers, readings and alerts are deleted with it. This cannot be undone.</p>
            {password ? (
              <Field label="Your password" name="confirmation" type="password" autoComplete="current-password" required />
            ) : (
              <Field label="Type your email address to confirm" name="confirmation" type="email" autoComplete="off" required />
            )}
            <FormError error={remove.error} />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" look="danger" isBusy={remove.isPending}>Delete everything</Button>
              <Button onClick={() => setOpen(false)}>Keep my account</Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </Section>
  );
}

function DemoAccount() {
  return (
    <Page
      title="Watch your own machines"
      text="In the demo, you can look at everything but change nothing. With an account of your own, you add your machines and get emails about them."
      actions={<Button look="primary" onClick={() => api.signOut().then(() => window.location.assign('/sign-up'))}>Create an account</Button>}
    />
  );
}

export default function Account() {
  const user = useSignedInUser();
  const { email } = useOptions();
  if (user.role === 'demo') return <DemoAccount />;
  const providers = [user.signsInWith.google && 'Google', user.signsInWith.github && 'GitHub'].filter(Boolean).join(' and ');
  return (
    <Page tab="Account" title={user.name} text={`${user.email}${providers ? `, signed in with ${providers}` : ''}`}>
      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
        <Profile user={user} />
        {email ? <AlertEmails user={user} /> : null}
        {user.signsInWith.password ? <Password /> : null}
        <OtherDevices />
        <DeleteAccount user={user} />
      </div>
      <p className="text-center text-muted">What is stored about you, and for how long, is on the <Link to="/privacy" className={linkClass}>privacy page</Link>.</p>
    </Page>
  );
}
