import { useNavigate } from 'react-router';
import * as api from '../api.js';
import { queryClient, reloadServers, useAction } from '../queries.js';
import AgentSetup from './AgentSetup.jsx';
import Button from './Button.jsx';
import Dialog from './Dialog.jsx';
import { Field, FormError, onSubmit } from './Form.jsx';
import ServerFields, { readServerFields } from './ServerFields.jsx';

const LIMITS = [['cpuLimit', 'CPU', 90], ['ramLimit', 'Memory', 92], ['diskLimit', 'Disk', 92]];
const readLimit = (text) => (text ? Number(text) : null);

export function EditServer({ server, onClose }) {
  const save = useAction(({ cpuLimit, ramLimit, diskLimit, ...values }) => {
    const limits = { cpuLimit: readLimit(cpuLimit), ramLimit: readLimit(ramLimit), diskLimit: readLimit(diskLimit) };
    return api.changeServer(server.id, { ...readServerFields(values), ...limits });
  }, reloadServers);

  return (
    <Dialog title={`Change ${server.name}`} onClose={onClose}>
      <form onSubmit={onSubmit((values) => save.mutate(values, { onSuccess: onClose }))} className="space-y-5">
        <ServerFields server={server} />
        <fieldset>
          <legend className="font-semibold">Critical from, in percent</legend>
          <p className="mt-0.5 mb-3 text-sm text-muted">Leave a field empty for the usual limit. Warnings start 12 to 15 points earlier.</p>
          <div className="grid grid-cols-3 gap-4">
            {LIMITS.map(([name, label, usual]) => (
              <Field key={name} label={label} name={name} type="number" inputMode="numeric" min={20} max={100} defaultValue={server[name] ?? ''} placeholder={String(usual)} />
            ))}
          </div>
        </fieldset>
        <FormError error={save.error} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" look="primary" isBusy={save.isPending}>Save changes</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ReplaceKey({ server, onClose }) {
  const replace = useAction(() => api.replaceKey(server.id));
  const isNew = server.status === 'Pending';
  return (
    <Dialog title={replace.data ? `Connect ${server.name}` : 'Get a new key?'} onClose={onClose}>
      {replace.data ? (
        <div className="space-y-5">
          <AgentSetup apiKey={replace.data} />
          <Button look="primary" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <div className="space-y-5">
          <p>
            {isNew ? 'You get the commands that connect this machine, with a new key. The last key stops working.' : `The present key stops working at once. ${server.name} then counts as offline until its agent has the new one.`}
          </p>
          <FormError error={replace.error} />
          <div className="flex flex-wrap gap-3">
            <Button look="primary" onClick={() => replace.mutate()} isBusy={replace.isPending}>Get a new key</Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

export function DeleteServer({ server, onClose }) {
  const navigate = useNavigate();
  const remove = useAction(() => api.deleteServer(server.id), () => {
    navigate('/dashboard', { replace: true });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    return reloadServers();
  });
  return (
    <Dialog title={`Delete ${server.name}?`} onClose={onClose}>
      <div className="space-y-5">
        <p>All its readings and alerts are deleted with it. This cannot be undone.</p>
        <FormError error={remove.error} />
        <div className="flex flex-wrap gap-3">
          <Button look="danger" onClick={() => remove.mutate()} isBusy={remove.isPending}>Delete the server</Button>
          <Button onClick={onClose}>Keep it</Button>
        </div>
      </div>
    </Dialog>
  );
}
