import { Checkbox, Choice, Field } from './Form.jsx';

const ROLES = ['Application', 'API', 'Database', 'Cache', 'Workstation'];
const ENVIRONMENTS = ['production', 'staging', 'development'];
// Servers that were added through the API can have a role of their own.
const withOwn = (options, own) => (own && !options.includes(own) ? [own, ...options] : options);

export default function ServerFields({ server = { offlineAlerts: true } }) {
  return (
    <>
      <Field label="Name" name="name" defaultValue={server.name} maxLength={60} placeholder="web-01" autoComplete="off" required />
      <div className="grid gap-5 sm:grid-cols-2">
        <Choice label="Role" name="role" defaultValue={server.role} options={withOwn(ROLES, server.role)} />
        <Choice label="Environment" name="environment" defaultValue={server.environment} options={withOwn(ENVIRONMENTS, server.environment)} />
      </div>
      <Checkbox
        label="Tell me when it stops reporting"
        name="offlineAlerts"
        defaultChecked={server.offlineAlerts}
        hint="Leave this off for a computer that you switch off now and then."
      />
    </>
  );
}

// A checkbox that is off is missing from the values of a form.
export const readServerFields = ({ offlineAlerts, ...values }) => ({ ...values, offlineAlerts: Boolean(offlineAlerts) });
