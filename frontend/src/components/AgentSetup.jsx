import { SOURCE_URL } from './Footer.jsx';
import { linkClass } from './Button.jsx';
import CopyBlock from './CopyBlock.jsx';

const windowsCommands = (site, key) => `mkdir -Force "$HOME\\sentinel-agent" | cd
curl.exe -fsS -O ${site}/agent/sentinel_agent.py -O ${site}/agent/requirements.txt
Set-Content agent.env "SENTINEL_URL=${site}", "SENTINEL_API_KEY=${key}"
python -m venv .venv
.venv\\Scripts\\python -m pip install -q -r requirements.txt
.venv\\Scripts\\python sentinel_agent.py`;

const unixCommands = (site, key) => `mkdir -p ~/sentinel-agent && cd ~/sentinel-agent
curl -fsS -O ${site}/agent/sentinel_agent.py -O ${site}/agent/requirements.txt
printf 'SENTINEL_URL=${site}\\nSENTINEL_API_KEY=${key}\\n' > agent.env && chmod 600 agent.env
python3 -m venv .venv && .venv/bin/python -m pip install -q -r requirements.txt
.venv/bin/python sentinel_agent.py`;

// Everything that is needed on the machine itself, ready to paste.
export default function AgentSetup({ apiKey }) {
  const site = window.location.origin;
  return (
    <div className="space-y-5">
      <p>
        Open a terminal on the machine you want to watch, and paste the commands for its system. They need Python 3.10 or newer, and contain the server&rsquo;s own key.
        <strong> The key is shown only now.</strong>
      </p>
      <CopyBlock label="Windows (PowerShell)" text={windowsCommands(site, apiKey)} />
      <CopyBlock label="Linux and macOS" text={unixCommands(site, apiKey)} />
      <p className="text-muted">
        The agent runs until you close the terminal. The guide shows how to <a className={linkClass} href={`${SOURCE_URL}#keep-the-agent-running`}>start it with the machine</a>.
      </p>
    </div>
  );
}
