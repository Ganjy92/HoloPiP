# Manufacturer logos

Put your own manufacturer logos here. The quickest way is `tools/fankit_import.py`, which copies them from
the official RSI Fankit: see [docs/FANKIT.md](../../docs/FANKIT.md). They show next to the ship name, as they
are, without filters or effects. Files in this folder are ignored by git: the logos
belong to their owners and are not part of HoloPiP.

Name each file after the manufacturer as the game writes it, in lower case,
with dashes instead of spaces. The first word alone also works:

| Manufacturer in the game | File name |
|---|---|
| Drake Interplanetary | `drake-interplanetary.png` or `drake.png` |
| Roberts Space Industries | `roberts-space-industries.svg` or `roberts.svg` |
| Aegis Dynamics | `aegis-dynamics.webp` or `aegis.webp` |

Accepted formats: `.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`. A logo on a
transparent background looks best. Reload the page after adding a file.
When no file matches, the dashboard shows the manufacturer's initials instead.
