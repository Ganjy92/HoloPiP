# HoloPiP

**English** · [Italiano](README.it.md)

A local dashboard for Star Citizen's **Game Telemetry**. A small Python server reads the live data the game
exposes and shows it on a PiP/MFD-style web page, to keep on a second monitor, a tablet or a simpit panel.
From the same page you can send the game its non-combat commands (landing gear, lights, master mode, doors…).

![Dashboard in demo mode](docs/img/dashboard.jpg)

> This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries
> or Cloud Imperium Games. It is a free, non-commercial tool for Star Citizen, built on the
> [Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/) released with
> Alpha 5.0 ([announcement](https://robertsspaceindustries.com/en/comm-link/transmission/21500-Introducing-Telemetry-StarDeck)).

## What it shows

| Panel | Data |
|---|---|
| **Biometrics** | health, oxygen, hunger, thirst, body temperature, heart rate (with trace), gravity, pressure, outside temperature, radiation, breathable atmosphere, intoxication |
| **Location** | hierarchy (system › planet › place), jurisdiction, armistice zone, CrimeStat, aUEC balance, crew role |
| **Tracked contract** | title, contract giver, current objective, progress, time left |
| **Vehicle** | name and manufacturer (with its logo, if you add one), 3D ship model, master mode, operator mode, shields per face, hull, hydrogen, quantum fuel, lights, doors, the 10-light annunciator panel |
| **Flight instruments** | compass, speed (in *c* during quantum travel), current and peak G, altitude, radar altimeter, vertical speed, atmospheric density, landing gear, VTOL, boost, IFCS assist status |
| **Quantum drive** | state, destination, ETA, distance, spool, calibration |
| **Weapons** | active group, status of each weapon, flares and chaff |
| **Power** | status of each power group |
| **Commands** | the actions you can trigger, as a filterable list or as PiP pages by category (see below) |
| **Event log** | spawn, death, downed, entering and leaving a seat |
| **System / Network** | FPS, frame time, GPU, VRAM, ping, packet loss, bandwidth, server performance, shard |
| **Mining** | your ore cargo, where to sell it raw or refined, and which refineries give the best yield (see below) |

### Ship model

The Vehicle panel shows a 3D holographic ship inside its shield bubble. It turns slowly; drag it to rotate it,
double-click to reset the view. With *reduced motion* turned on in the system, it stays still.

- **Hull:** coloured by overall health, from cyan (undamaged) through amber to red.
- **Shields:** each face (front, back, left, right) takes the colour of its own level and flashes on a hit.
- **Systems:** engines, weapons, reactor, cooling, quantum drive and radar take the colour of their warning light:
  cyan OK, amber minor, red major, grey off. A system in trouble also gets a label.

The telemetry doesn't describe the ship's shape, and it reports health only for the whole hull, not for each
component. So by default the model is the same generic outline for every ship, and the manufacturer is shown
by its initials.

**Real ship shapes and logos (optional):** you can import them from the official RSI Fankit, for personal use.
A script converts the Fankit's 3D models into hologram wireframes and copies the logos; the files stay on your
PC and are never published. Don't share screenshots that show a Fankit model; open the page with `?nofankit`
for screenshots. See [Real ship shapes and logos from the RSI Fankit](docs/FANKIT.md).

### Commands panel

The ▦ button in the panel header, or the <kbd>V</kbd> key, switches between two views:

- **List:** every action grouped by category, with a filter. *Shift+click* holds the "holdable" ones for 1.5 s.
- **PiP:** one category per page, as on the in-game panels. The page remembers which view you used last.

![Commands panel in PiP view](docs/img/commands-pip.jpg)

| In the PiP view | Keyboard | Touch / mouse |
|---|---|---|
| change category | <kbd>Q</kbd> / <kbd>E</kbd> (or <kbd>PgUp</kbd> / <kbd>PgDn</kbd>, <kbd>[</kbd> / <kbd>]</kbd>) | swipe left/right, ◀ ▶ arrows or the category tabs |
| select a command | arrow keys, <kbd>Home</kbd> / <kbd>End</kbd> | — |
| run it | <kbd>Enter</kbd> or <kbd>Space</kbd> | tap or click the tile |
| hold it (holdable only) | <kbd>Shift</kbd>+<kbd>Enter</kbd> | long press (0.5 s) |

The tile flashes green when the game accepts the command and red when it refuses it. The keys only act on the
dashboard page, not on the game, and they are ignored while you type in the filter.

### Page mode: one panel per page

The **▣ PiP** button at the top right, or the <kbd>P</kbd> key, shows one panel at a time across the whole
screen, like the pages of an MFD: Biometrics, Location, Contract, Vehicle, Flight, Quantum, Weapons, Power,
Commands, Event log and System. A bar under the top bar lists the pages. Press **▦ ALL** or <kbd>P</kbd> again to
see every panel. The page remembers the mode and the last page you opened.

![Vehicle panel in page mode](docs/img/page-mode.jpg)

| In page mode | Keyboard | Touch / mouse |
|---|---|---|
| next / previous page | <kbd>D</kbd> / <kbd>A</kbd>, also <kbd>E</kbd> / <kbd>Q</kbd> and <kbd>→</kbd> / <kbd>←</kbd> | swipe left/right, ◀ ▶ arrows or the page tabs |
| jump to a page | <kbd>1</kbd>–<kbd>9</kbd> | tap its tab |
| back to all panels | <kbd>P</kbd> | **▦ ALL** |

On the Commands page in PiP view, <kbd>Q</kbd>/<kbd>E</kbd>, the arrows and swipes act on the commands as
described above; use <kbd>A</kbd>/<kbd>D</kbd> or the tabs to change page. Command keys only work while the
Commands page is on screen, so <kbd>Enter</kbd> never sends a command from another page.

### Mining page

![Mining page](docs/img/mining.jpg)

The game's telemetry has **no data about ore**: it only says when your seat is in mining mode. So you enter your
cargo by hand: pick the ore, type its SCU (a comma or a dot both work) and press **+ ADD**. The page remembers
the list in this browser.

- **Cargo:** for each ore, the estimated value at the best recent price and the terminal that pays it. Your
  current star system comes first, read from the telemetry inside your browser. The total is at the bottom.
- **SELL RAW / SELL REFINED:** the ten best terminals for the selected ore, with the value of your SCU. ◆ marks
  terminals in your current system. *SELL REFINED* shows the price as if all your cargo became refined, before
  refining losses and costs.
- **REFINERIES:** the yield bonus of each refinery for that ore, and the refining methods rated for yield, cost
  and speed.
- **AGE** shows how old each price is: amber after 14 days, red after 60. Prices older than 90 days are dimmed,
  listed last and left out of the estimates while a newer one exists.
- In page mode, the dashboard jumps to the Mining page when your seat switches to mining mode.

Prices are community reports from [UEX Corp](https://uexcorp.space) and come with no warranty. The server
downloads whole price tables by ore and never sends UEX anything from the telemetry (see
[Your data](#your-data)). Start with `--no-market` to turn the page's prices off.

## Quick start (demo)

All you need is Python 3.10 or later, with no other dependencies. The data is simulated, so you can try the UI
without the game.

```powershell
python server.py --demo
```

Open <http://127.0.0.1:8642>. The top bar shows **DEMO · LINKED**.

## Connecting to the game

1. **Dependencies**

   ```powershell
   pip install -r requirements.txt
   ```

2. **`.proto` files.** They are not in this repository: they belong to CIG and come with the Star Citizen SDK.

   - **Reference version:** this project is built and tested with **SDK `sc-5.0.4`**, which matches game
     release **Alpha 5.0.4**. Download it here: [`starcitizen-sdk-sc-5.0.4.zip`](https://github.com/cig-oss/starcitizen-sdk/releases/download/sc-5.0.4/starcitizen-sdk-sc-5.0.4.zip).
   - **Other game versions:** use the SDK release whose number matches your game, from the
     [SDK releases page](https://github.com/cig-oss/starcitizen-sdk/releases) (see also the
     [official download page](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/)).
     Fields and actions can change between releases.

   Inside the extracted SDK, the files are here:

   ```text
   starcitizen-sdk-sc-5.0.4\
   └── crates\sc-telemetry-proto\proto\
       └── sc\game\telemetry\v1\
           ├── api.proto
           └── types.proto
   ```

   Copy the whole `sc` folder into this project's [`proto/`](proto/) folder, keeping its subfolders:

   ```powershell
   Copy-Item -Recurse "<SDK folder>\crates\sc-telemetry-proto\proto\sc" .\proto\
   ```

   You should end up with `proto\sc\game\telemetry\v1\api.proto` and `types.proto`. The server compiles them
   into `_generated/` at startup.

3. **Turn on telemetry in the game.** Go to *Options › Comms, FOIP, VR & Head Tracking* and set:
   - **Game Telemetry**: `Yes` (required);
   - **Game Telemetry Actions**: `Yes` to use the Commands panel;
   - **Game Telemetry Debug Info**: `Yes` for the System / Network panel.

   Then copy the **Game Telemetry Passphrase**.

   You can also add these lines to `StarCitizen\LIVE\user.cfg` instead:

   ```ini
   server.game.telemetry.enabled = 1
   server.game.telemetry.passphrase = YourPassphrase
   server.game.telemetry.trigger.actions.enabled = 1
   server.game.telemetry.debug.displayinfo = 1
   ```

4. **Save the passphrase** on the first line of a `.passphrase` file next to `server.py`.
   Lines starting with `#` are ignored. The file is excluded from git.

   The server reads the file again on every reconnection: if you regenerate the passphrase in the game, update
   the file and save it. Nothing needs restarting.

5. **Start the server**

   ```powershell
   python server.py
   ```

   The top bar now shows **LIVE · LINKED**.

   You can also pass the passphrase with `--passphrase` or the `SC_TELEMETRY_PASSPHRASE` environment
   variable, which take precedence over the file. The file is safer, though: the passphrase stays out of your
   shell history.

> **Windows and long paths.** If `import grpc` fails with *"The filename or extension is too long"*, the
> project or its Python environment sits in a path that is too long. Move it to a folder closer to the drive
> root, for example `C:\dev\HoloPiP`.

### Options

| Option | Default | |
|---|---|---|
| `--demo` | off | simulated data, no game and no dependencies |
| `--passphrase-file` | `.passphrase` | file with the passphrase on its first line |
| `--passphrase` | `$SC_TELEMETRY_PASSPHRASE` | passphrase on the command line; takes precedence over the file |
| `--endpoint` | `127.0.0.1:2942` | address of the telemetry service |
| `--host` | `127.0.0.1` | interface the web page listens on; `0.0.0.0` to open it from a tablet on your LAN |
| `--port` | `8642` | port of the web page |
| `--no-market` | off | turns off the Mining page's prices: no requests to UEX Corp |

## Using it from an iPad or tablet

The dashboard is a web page: any tablet or phone on the same home network can open it. Tested on an iPad with
game release 5.0.4.

1. **Start the server listening on the local network**

   ```powershell
   python server.py --host 0.0.0.0
   ```

2. **Find your PC's address**

   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 | Where-Object PrefixOrigin -eq Dhcp
   ```

   It usually looks like `192.168.1.x`.

3. **Open the dashboard on the tablet:** `http://<PC-IP>:8642`.
   The PC's name often works too: `http://<PC-name>.local:8642`.

The server always reads the game locally on `127.0.0.1:2942`: only the web page goes out to the network.
The game's telemetry service can stay on *Local Only*.

### If the tablet can't connect

- **Network type.** On a *Public* network, Windows blocks incoming connections. Set it to *Private* in
  *Settings › Network & internet › Ethernet (or Wi-Fi) › Network profile type*.
- **Firewall.** The first time you start with `--host 0.0.0.0`, Windows asks whether to allow Python: allow it
  on private networks. If you closed that prompt, add an inbound rule for TCP port 8642, Private profile.
- **VPN.** Some VPNs block devices on your home network. On NordVPN, for example, it's the
  *Invisibility on LAN* option.
- **Same network.** The tablet must be on the same network as the PC, not on a guest network or mobile data.

### Using it as a permanent panel

- **Stable address.** Add a *DHCP reservation* for the PC on your router, so its IP doesn't change on reboot.
  You don't need a DNS.
- **Home Screen icon.** In Safari: *Share › Add to Home Screen*.
- **Screen always on.** On iPad: *Settings › Display & Brightness › Auto-Lock › Never*.
  Or use *Guided Access*, which locks the iPad to the dashboard.
- **Layout.** On an iPad in portrait the panels sit in two columns and the page scrolls.

> **Warning:** the dashboard has no authentication. With `--host 0.0.0.0` anyone on the same network can open it
> **and send commands to the game**, such as lights, landing gear and doors. Only use it this way on your home
> network. To go back to local only, restart without `--host`.

## Common problems

The server's error messages are currently in Italian; the gRPC code at the start tells you which case it is.

| Message | Cause and fix |
|---|---|
| `UNAVAILABLE: …` | The game is closed, telemetry is off, or a firewall blocks local port 2942. |
| `UNAUTHENTICATED: …` | Wrong or regenerated passphrase. Copy it into `.passphrase` again: once you regenerate it in the game, the old one stops working. The server reconnects on its own. |
| `RESOURCE_EXHAUSTED: …` | Too many attempts with a wrong passphrase: the game rejects calls for about a second. |
| `Nessun .proto in …/proto` | The SDK files are missing (step 2). |
| **NO SIGNAL** banner while connected | The stream has been still for more than 2 seconds, for example during loading. |
| Empty **Commands** panel | *Game Telemetry Actions* is off. |
| Empty **System / Network** panel | *Game Telemetry Debug Info* is off. |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how the server, the data flow and the frontend work, and how to extend them.
- [HTTP API](docs/API.md): endpoints, SSE event format, examples in JavaScript, Python and PowerShell.
- [Telemetry data](docs/TELEMETRY.md): the frame fields the dashboard uses, with units and values.
- [RSI Fankit](docs/FANKIT.md): optional real ship shapes and manufacturer logos, for personal use.

Each document is also available in Italian (`*.it.md`).

## Your data

- **What it reads:** the telemetry the game sends on your PC: vitals, location, ship, weapons, credit balance,
  player handle, and debug statistics if you turn them on.
- **Where it goes:** only to the dashboard page, on your PC or on a device on your local network if you start
  with `--host 0.0.0.0`. No telemetry is sent to the internet, collected or shared.
- **What it keeps:** the latest frame and the last 50 events, in memory only. Nothing is written to disk
  except your `.passphrase` file. Everything is gone when you stop the server.
- **External requests:** the page loads Bootstrap from `cdn.jsdelivr.net` and fonts from Google Fonts, so
  those services see your IP address. No telemetry is sent to them.
- **Ore prices:** for the Mining page the server downloads public price tables from the UEX Corp API
  (`api.uexcorp.uk`), keeps them in memory for up to 30 minutes and filters them on your PC. UEX sees your IP
  address and which ore you look up, never your location, handle, cargo or any telemetry. Your cargo list stays
  in the browser. `--no-market` turns these requests off.
- **Commands:** the dashboard sends a command to the game only when you click its button. Telemetry updates
  never trigger a command on their own.

## Support

Report bugs or ask questions by opening an
[issue on GitHub](https://github.com/Ganjy92/HoloPiP/issues). Don't paste your passphrase, or
screenshots that show it.

## Security and acceptable use

- The game's telemetry service **is not encrypted**: keep it on *Local Only*. Our server reads it locally anyway.
- The dashboard **has no authentication**. With `--host 0.0.0.0` anyone on the same network can read the data
  **and send commands to the game**: only do this on networks you trust.
- The server blocks other websites open in your browser: it rejects requests whose `Host` header isn't an IP
  address, `localhost` or a local name (against DNS rebinding), and commands that don't come from the page
  itself (against CSRF).
- The passphrase lives in the `.passphrase` file, excluded from git. Don't publish it, and don't paste it into
  issues or screenshots.
- The game rate-limits commands: send them only when the user acts, never in a loop or on a timer.
- CIG allows telemetry for hardware integrations and companion apps. Don't use it to automate gameplay or gain
  an unfair advantage.
- If you modify or redistribute this tool, the
  [Star Citizen Developer Terms](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/) that
  come with the SDK apply to you too: free and non-commercial only, your own name and branding, and the
  "unofficial and independent" notice above.
- The API can change with every game release, with no compatibility guarantee: update the SDK's `.proto` files
  when a new release comes out.

## License

The code in this repository is released under the [MIT License](LICENSE): anyone can use, modify and share it.

This covers only the code written for this project. Star Citizen, its telemetry API, the SDK `.proto` files and
all related names and logos belong to Cloud Imperium Games and are not included or licensed here. If you use
this tool with the game, or publish a modified version, you must also follow the
[Star Citizen Developer Terms](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/). In short:

- keep it free: no fees, ads, sponsorships or paywalls;
- use your own name and branding, without CIG names or logos;
- mark it as unofficial and independent, neither endorsed nor supported by RSI or CIG;
- send game commands only when the player deliberately triggers them, never to automate gameplay.
