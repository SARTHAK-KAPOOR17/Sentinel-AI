import { useState } from 'react';
import { API_ORIGIN } from '../services/apiOrigin.js';
import { addServer } from '../services/serverService.js';

const EMPTY_FORM = { name: '', role: 'Application', environment: 'production' };

function CopyBlock({ label, value }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="copy-block">
      <div>
        <span>{label}</span>
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <pre>{value}</pre>
    </div>
  );
}

export function ServerKeyPanel({ issued, onClose }) {
  return (
    <section className="surface server-setup" aria-live="polite">
      <div className="section-title compact">
        <h3>Connect {issued.name}</h3>
        <button type="button" onClick={onClose}>Done</button>
      </div>
      <p>This key is shown only once. On the machine you want to monitor, save it in <code>agent/agent.env</code>:</p>
      <CopyBlock label="agent/agent.env" value={`SENTINEL_URL=${API_ORIGIN}\nSENTINEL_API_KEY=${issued.apiKey}`} />
      <p>Then start the agent from the <code>agent</code> folder:</p>
      <CopyBlock
        label="Windows"
        value={'python -m venv .venv\n.venv\\Scripts\\python -m pip install -r requirements.txt\n.venv\\Scripts\\python sentinel_agent.py'}
      />
      <CopyBlock
        label="Linux and macOS"
        value={'python3 -m venv .venv\n.venv/bin/python -m pip install -r requirements.txt\n.venv/bin/python sentinel_agent.py'}
      />
    </section>
  );
}

export default function AddServerPanel({ onAdded, onCancel }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { server, apiKey } = await addServer(form);
      onAdded({ ...server, apiKey });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <section className="surface server-setup">
      <div className="section-title compact">
        <h3>Add a server</h3>
        {onCancel ? <button type="button" onClick={onCancel}>Cancel</button> : null}
      </div>
      <p>Give the machine a name. You get an API key for the agent that reports its real CPU, RAM, disk and network use.</p>
      <form onSubmit={submit}>
        <label>
          Name
          <input value={form.name} onChange={update('name')} maxLength={60} placeholder="My laptop" required />
        </label>
        <label>
          Role
          <select value={form.role} onChange={update('role')}>
            {['Application', 'API', 'Database', 'Cache', 'Workstation'].map((role) => <option key={role}>{role}</option>)}
          </select>
        </label>
        <label>
          Environment
          <select value={form.environment} onChange={update('environment')}>
            {['production', 'staging', 'development'].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <button type="submit" disabled={saving}>{saving ? 'Adding...' : 'Add server'}</button>
      </form>
      {error ? <p className="danger-label" role="alert">{error}</p> : null}
    </section>
  );
}
