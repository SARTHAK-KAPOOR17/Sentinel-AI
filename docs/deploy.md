# Put Sentinel AI online

One script turns an empty Ubuntu server into a public HTTPS site. It also monitors that server and shows it in a read-only demo, so visitors can look around without an account.

## What you need

- **A server** with Ubuntu 22.04 or newer, a public IP address and 2 GB of memory.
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

The script installs Docker, creates random secrets in `.env`, starts the app, gets an HTTPS certificate and starts the agent. It ends with `Ready:` and your address.

### If it asks for more memory

Add 2 GB of swap, then run the script again:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Check it

1. Open your address and choose **Open the live demo**. You should see *Cloud server* with live readings.
2. Create your own account. Its servers are private and never appear in the demo.

## Look after it

Run these in the `Sentinel-AI` folder on the server.

| Task | Command |
| --- | --- |
| Update to the latest version | `git pull && sudo ./deploy/setup.sh sentinel.example.com` |
| See what is running | `sudo docker compose ps` |
| Read the logs | `sudo docker compose logs --tail 50` |
| Read the agent's log | `sudo journalctl -u sentinel-agent -n 20` |
| Back up the database | `sudo docker compose exec -T db pg_dump -U sentinel sentinel_ai > backup.sql` |

**Keep `.env`.** It holds the database password, and the app cannot open the database without it. Never use `docker compose down -v`, which deletes all data.

### Show another machine in the demo

This prints an API key to use in that machine's `agent.env`:

```bash
sudo docker compose exec -T backend node scripts/add-demo-server.js "Office PC"
```

Visitors can see its name, hostname, operating system and readings.

### Turn the demo off

Set `DEMO_LOGIN=false` in `.env`, then run `sudo docker compose up -d` and `sudo systemctl disable --now sentinel-agent`.

## Good to know

- Anyone can create an account. Alert emails only go to addresses that their owner has confirmed.
- Each address is limited to 10 sign-in attempts a minute, plus a short burst.
