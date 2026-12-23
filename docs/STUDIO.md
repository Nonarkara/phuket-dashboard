# Running the dashboard on the Mac Studio

One script does the work: `ops/studio.sh`. It needs Homebrew, Git and Node 22.

The Studio already has a copy at `/Volumes/Data/Projects/phuket/dashboard`. If that folder
is there, open it and go straight to `ops/studio.sh install`; skip the clone.

## First time

```bash
brew install node@22
```

```bash
git clone https://github.com/Nonarkara/phuket-dashboard.git ~/Projects/phuket/dashboard
```

Copy `.env.local` across by hand (AirDrop or the Thunderbolt share) into
`~/Projects/phuket/dashboard/`. It holds the API keys and is never in Git. The
dashboard also runs without it: feeds that need a key show as unavailable.

```bash
cd ~/Projects/phuket/dashboard && ops/studio.sh install
```

It builds, starts, and prints the address, normally http://127.0.0.1:3080.
macOS starts it again after a crash and when the user logs in. For a Mac that
restarts unattended, turn on automatic login and "Start up automatically after a
power failure" in System Settings.

The script also watches the server. If it stops answering for three minutes, the script
restarts it. If an update fails its check, the Studio goes back to the version it had.

If port 3080 is taken, choose another: `PORT=3081 ops/studio.sh install`.

## Afterwards

| To | Run |
|---|---|
| See whether it is up | `ops/studio.sh status` |
| Get the newest version from GitHub | `ops/studio.sh update` |
| Stop it for good | `ops/studio.sh stop` |
| Read the log | `tail -f ~/Library/Logs/org.nonarkara.phuket-dashboard.log` |

## What still lives elsewhere

- **News.** A Cloudflare Worker (`workers/ingest`) collects and translates news in
  eleven languages every 15 minutes. The Studio reads the result from it.
- **phuket.nonarkara.org.** GitHub Pages serves the page and the Cloudflare Worker
  `phuket-dashboard` serves its data. Installing on the Studio changes neither.

## Putting the Studio on the public internet

The server listens on the Studio only. To publish it, add a Cloudflare Tunnel
route from a hostname to `http://127.0.0.1:3080`. Use a new hostname first (for
example `phuket-studio.nonarkara.org`), check it from a phone, and only then move
`phuket.nonarkara.org`. That last step replaces the GitHub Pages site.
