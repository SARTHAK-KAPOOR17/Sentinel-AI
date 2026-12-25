# Put Sentinel AI online

One script turns an empty Ubuntu server into a public HTTPS site. After that, new versions arrive by themselves once all tests have passed, and the data is saved every night. The script also monitors that server and shows it in a read-only demo, so visitors can look around without an account.

## What you need

- **A server** with Ubuntu 22.04 or newer, an x86-64 processor, a public IP address and 2 GB of memory, which may include swap.
- **A domain or subdomain.** A free one, such as from [DuckDNS](https://www.duckdns.org), works too.

## 1. Prepare the server

1. In your hosting provider's firewall, open ports **22**, **80** and **443**. Leave everything else closed.
2. At your domain provider, add an **A record** that points your domain at the server's IP address.

## 2. Install

Connect with `ssh`, then run these with your own domain:

```bash
git clone https://github.com/SARTHAK-KAPOOR17/Sentinel-AI.git
cd Sentinel-AI
sudo ./deploy/setup.sh sentinel.example.com
```

The script installs Docker, creates random secrets in `.env`, starts the newest tested version, gets an HTTPS certificate and starts the agent. It ends with `Ready:` and your address.

To run your own changes, or on another kind of processor, add `--build`. The app is then built on the server, and updates are up to you.

### If it asks for more memory

Add 2 GB of swap, then run the script again:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Check it

1. Open your address and choose **View the live demo**. You should see *Cloud server* with live readings.
2. Create your own account. Its servers are private and never appear in the demo.

Run the commands below in the `Sentinel-AI` folder on the server.

## How new versions arrive

```text
A change reaches the main branch
  -> GitHub runs all tests and publishes the tested images
     -> the server finds them, within six minutes
        -> it saves the data, and tries the new version on a copy of it
           -> it starts the new version, and checks that it works
              -> if not, the version before comes back, and GitHub tells the owner
```

The server fetches new versions itself, so nobody else needs a key to it. During the switch, the site is away for a few seconds. Agents keep their readings meanwhile and send them afterwards.

| Task | Command |
| --- | --- |
| Look for a new version now | `sudo ./deploy/update.sh` |
| Go back to the version before | `sudo ./deploy/update.sh previous` |
| Choose a version by its commit | `sudo ./deploy/update.sh 1a2b3c4` |
| See what the last updates did | `sudo journalctl -u sentinel-update -n 50` |
| Stop fetching new versions | `sudo systemctl disable --now sentinel-update.timer` |

A version that did not work, or that you went back from, is not used again. The server waits for the next one.

Going back works because [changes to the tables](../backend/migrations) only add things. The version before simply ignores what it does not know.

## Backups

Every night and before each update, all data is saved to the `backups` folder. Each backup is restored into a second database right away, to prove that it works. After two weeks it is deleted.

| Task | Command |
| --- | --- |
| Save the data now | `sudo ./deploy/backup.sh` |
| Bring a backup back | `sudo ./deploy/restore.sh backups/2026-12-25-023000.dump` |
| Download all backups, on your own computer | `scp -r you@sentinel.example.com:Sentinel-AI/backups .` |

Restoring replaces all accounts, servers and readings. What was there before stays in the database `replaced` until you restore something again.

**Download a backup now and then.** The ones on the server do not help if the server itself is lost. In that case, set up a new server as above, copy the backup to it and restore it. At most one day is missing then.

**Keep `.env`** in a safe place too. It holds the secrets, for example the mail password. Never use `docker compose down -v`, which deletes all data.

## See how it is doing

| Task | Command |
| --- | --- |
| See what is running | `sudo docker compose ps` |
| Read the logs | `sudo docker compose logs --tail 50` |
| Read the agent's log | `sudo journalctl -u sentinel-agent -n 20` |
| Ask whether the site can work | `curl https://sentinel.example.com/health/ready` |

GitHub also [looks at the live site](../.github/workflows/live-site.yml) every hour: whether it and its database answer, readings arrive, the last backup is fresh, and the certificate is valid. When something is wrong, it sends an email.

## Change it

After changing `.env`, run `sudo ./deploy/start.sh`.

### Send emails

Alerts and forgotten passwords need a mail server. With Gmail, create an [app password](https://myaccount.google.com/apppasswords), then fill in `SMTP_USER` with your address and `SMTP_PASSWORD` with that password.

### Offer Google or GitHub sign-in

- **Google:** in the [Cloud console](https://console.cloud.google.com/apis/credentials), create an *OAuth client ID* for a *Web application* with the redirect address `https://sentinel.example.com/auth/google/callback`. Fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- **GitHub:** in the [developer settings](https://github.com/settings/developers), create an *OAuth app* with the callback address `https://sentinel.example.com/auth/github/callback`. Fill in `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

### Show another machine in the demo

This prints an API key to use in that machine's `agent.env`:

```bash
sudo docker compose exec -T backend node scripts/add-demo-server.js "Office PC"
```

Visitors can see its name, hostname, operating system and readings.

### Turn the demo off

Set `DEMO_LOGIN=false` in `.env`, then run `sudo ./deploy/start.sh` and `sudo systemctl disable --now sentinel-agent`.

## Good to know

- Anyone can create an account. Alert emails only go to addresses that their owner has confirmed.
- Each address is limited to 10 sign-in attempts a minute, plus a short burst.
