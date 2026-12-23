# Real ship shapes and logos from the RSI Fankit

HoloPiP works without any of this: the Vehicle panel shows a generic ship outline and the manufacturer's
initials. If you want the real shape of your ship and the official logos, you can import them from the
**RSI Fankit**. They stay on your PC, for your own use.

## What you get

- **3D model:** the Fankit has 3D models of 14 ships. The import script turns each one into a light hologram
  wireframe, and the Vehicle panel uses it when you fly that ship. Shields, hull colour and warning lights work
  as before. Engines are the rear of the model. For the other systems an alarm shows only as a label, because
  the model doesn't say where they are.
- **Logos:** the manufacturer logo next to the ship name, shown as it is, with no filters or effects.

Ships in the Fankit at the time of writing: Aegis Sabre, Anvil F7C-M Super Hornet, Aopoa Khartu-al, ARGO MPUV
Cargo, Banu Defender, CNOU Mustang Alpha, Crusader Mercury Starrunner, Drake Cutlass Black, Esperia Blade,
Kruger P-52 Merlin, MISC Freelancer MAX, Origin 600i Explorer, RSI Constellation Aquila, Tumbril Cyclone.
Any other ship keeps the generic outline.

## Rules first

The Fankit belongs to Cloud Imperium. You can download it only after signing in and accepting the
**Fankit Agreement**, which you have to read yourself. In short:

- personal, non-commercial use only;
- **don't publish, upload or share** the models, the logos or the converted files, not even inside a fork of
  HoloPiP. That's why `static/ships/` and `static/brands/` are excluded from git;
- when the dashboard shows a Fankit model or logo, it adds the notice the agreement asks for, under the model
  and at the bottom of the page.

The Fankit also comes with **Fan Kit Guidelines**. They say not to recolour, flip, distort or alter the assets,
and not to add outlines, shadows, patterns or effects. HoloPiP shows the logos unchanged. The 3D models, on the
other hand, are turned into a simplified wireframe coloured by hull health: that is an altered version of the
asset, which is why it stays on your screen only (see below).

HoloPiP is an unofficial fan tool and is not endorsed by or affiliated with Cloud Imperium.

## Screenshots and videos

- **Don't publish images or videos where a Fankit model appears in the dashboard.** The wireframe is a
  recoloured, simplified version of the model, and the guidelines don't allow showing altered assets. The
  screenshots in this repository only show the generic outline, for this reason.
- **For screenshots to share,** open the dashboard with `?nofankit` at the end of the address, for example
  `http://127.0.0.1:8642/?nofankit`. That page ignores the Fankit models and logos and shows the generic outline
  and the initials. Nothing is deleted: without `?nofankit` everything comes back.
- If you still want to share an image that shows a Fankit logo, the guidelines ask for the *Made By The
  Community* logo in a corner (at least 50% opacity, legible), the trademark notice in a legible size, and the
  Fankit Agreement asks you to tell CIG where you published it. Read both documents in your Fankit folder first.

## Steps

1. Open <https://robertsspaceindustries.com/fankit>, sign in, read and accept the agreement, and download the
   Fankit.
2. Extract the archive anywhere, for example in `Downloads`. You need the `02_HOLOVIEWERS` folder (the `.ctm`
   models) and `03_LOGOS` (the logos); the rest can go.
3. From the HoloPiP folder, run:

   ```powershell
   python tools\fankit_import.py "C:\Users\<you>\Downloads\Fankit_Star_Citizen_2026_12_18"
   ```

   It takes 15-30 seconds and only uses Python's standard library. It writes:
   - `static/ships/<ship-name>.json`: one wireframe per ship, 50-100 KB each;
   - `static/brands/<manufacturer>.png`: the light version of each logo, copied unchanged.
4. Reload the dashboard page. The server doesn't need a restart.

To remove everything, delete the files in `static/ships/` and `static/brands/` (keep the two `README.md`).

## Options

| Option | Effect |
|---|---|
| `--only sabre` | converts only the models whose name contains the text |
| `--max-edges 3000` | more lines per ship: more detail, slower on old tablets (default 2200) |
| `--angle 30` | also keeps softer folds of the surface (default 40 degrees) |
| `--grid 128` | finer simplification grid (default 96) |
| `--flip-nose` | turns the model around if the nose points backwards |
| `--flip-up` | turns the model upside down |
| `--no-logos` | converts the models only |

## How the dashboard finds the right model

The game reports the ship name, for example "Drake Cutlass Black". The dashboard looks for
`static/ships/drake-cutlass-black.json`. For variants it uses the longest file name that matches the start of
the ship name, so "Anvil F7C-M Super Hornet Mk II" uses `anvil-f7c-m-super-hornet.json`. You can rename a file
to use a model for a similar ship.

## If something doesn't work

| Problem | Fix |
|---|---|
| `Modelli 3D: 0` | The path is wrong, or the `02_HOLOVIEWERS` folder isn't inside it. |
| A model is skipped | A newer Fankit may use a different format; the message says what the script didn't recognise. |
| The ship is backwards or upside down | Run again with `--only <name> --flip-nose` or `--flip-up`. |
| The model doesn't appear | Check that the file name matches the ship name as shown in the panel header. |
