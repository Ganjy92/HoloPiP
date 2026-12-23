# Forma reale delle navi e loghi dal Fankit RSI

HoloPiP funziona anche senza tutto questo: il pannello Vehicle mostra una sagoma generica e le iniziali del
produttore. Se vuoi la forma vera della tua nave e i loghi ufficiali, puoi importarli dal **Fankit RSI**.
Restano sul tuo PC, per uso personale.

## Cosa ottieni

- **Modello 3D:** il Fankit contiene i modelli 3D di 14 navi. Lo script di importazione li trasforma in un
  wireframe olografico leggero, e il pannello Vehicle lo usa quando voli con quella nave. Scudi, colore dello
  scafo e spie funzionano come prima. I motori sono la coda del modello. Per gli altri sistemi un allarme compare
  solo come etichetta, perché il modello non dice dove si trovano.
- **Loghi:** il logo del produttore accanto al nome della nave, mostrato così com'è, senza filtri né effetti.

Navi presenti nel Fankit al momento: Aegis Sabre, Anvil F7C-M Super Hornet, Aopoa Khartu-al, ARGO MPUV Cargo,
Banu Defender, CNOU Mustang Alpha, Crusader Mercury Starrunner, Drake Cutlass Black, Esperia Blade, Kruger
P-52 Merlin, MISC Freelancer MAX, Origin 600i Explorer, RSI Constellation Aquila, Tumbril Cyclone.
Le altre navi tengono la sagoma generica.

## Prima le regole

Il Fankit appartiene a Cloud Imperium. Si scarica solo dopo il login e l'accettazione del **Fankit Agreement**,
che devi leggere tu. In breve:

- solo uso personale e non commerciale;
- **non pubblicare, caricare o condividere** i modelli, i loghi o i file convertiti, nemmeno dentro un fork di
  HoloPiP. Per questo `static/ships/` e `static/brands/` sono esclusi da git;
- quando la dashboard mostra un modello o un logo del Fankit, aggiunge l'avviso richiesto dall'accordo, sotto il
  modellino e in fondo alla pagina.

Nel Fankit ci sono anche le **Fan Kit Guidelines**. Dicono di non ricolorare, ribaltare, deformare o alterare gli
asset, e di non aggiungere contorni, ombre, motivi o effetti. HoloPiP mostra i loghi senza modifiche. I modelli 3D
invece diventano un wireframe semplificato e colorato in base alla salute dello scafo: è una versione alterata
dell'asset, ed è per questo che resta solo sul tuo schermo (vedi sotto).

HoloPiP è uno strumento non ufficiale fatto da fan, non approvato né affiliato a Cloud Imperium.

## Screenshot e video

- **Non pubblicare immagini o video in cui nella dashboard si vede un modello del Fankit.** Il wireframe è una
  versione ricolorata e semplificata del modello, e le linee guida non consentono di mostrare asset alterati. Per
  questo gli screenshot di questo repository mostrano solo la sagoma generica.
- **Per gli screenshot da condividere,** apri la dashboard aggiungendo `?nofankit` in fondo all'indirizzo, per
  esempio `http://127.0.0.1:8642/?nofankit`. Quella pagina ignora modelli e loghi del Fankit e mostra la sagoma
  generica e le iniziali. Non si cancella niente: senza `?nofankit` torna tutto.
- Se vuoi comunque condividere un'immagine con un logo del Fankit, le linee guida chiedono il logo *Made By The
  Community* in un angolo (opacità almeno 50%, leggibile), l'avviso sui marchi in dimensione leggibile, e il
  Fankit Agreement chiede di comunicare a CIG dove l'hai pubblicata. Prima leggi entrambi i documenti nella
  cartella del Fankit.

## Passaggi

1. Apri <https://robertsspaceindustries.com/fankit>, fai il login, leggi e accetta l'accordo e scarica il Fankit.
2. Estrai l'archivio dove vuoi, per esempio in `Download`. Servono la cartella `02_HOLOVIEWERS` (i modelli
   `.ctm`) e `03_LOGOS` (i loghi); il resto si può eliminare.
3. Dalla cartella di HoloPiP esegui:

   ```powershell
   python tools\fankit_import.py "C:\Users\<tu>\Downloads\Fankit_Star_Citizen_2026_12_18"
   ```

   Ci mette 15-30 secondi e usa solo la libreria standard di Python. Scrive:
   - `static/ships/<nome-nave>.json`: un wireframe per nave, 50-100 KB l'uno;
   - `static/brands/<produttore>.png`: la versione chiara di ogni logo, copiata senza modifiche.
4. Ricarica la pagina della dashboard. Non serve riavviare il server.

Per togliere tutto, cancella i file in `static/ships/` e `static/brands/` (lascia i due `README.md`).

## Opzioni

| Opzione | Effetto |
|---|---|
| `--only sabre` | converte solo i modelli il cui nome contiene il testo |
| `--max-edges 3000` | più linee per nave: più dettaglio, più lento sui tablet vecchi (default 2200) |
| `--angle 30` | tiene anche le pieghe più morbide della superficie (default 40 gradi) |
| `--grid 128` | griglia di semplificazione più fine (default 96) |
| `--flip-nose` | gira il modello se il muso punta all'indietro |
| `--flip-up` | capovolge il modello |
| `--no-logos` | converte solo i modelli |

## Come la dashboard trova il modello giusto

Il gioco comunica il nome della nave, per esempio "Drake Cutlass Black". La dashboard cerca
`static/ships/drake-cutlass-black.json`. Per le varianti usa il nome di file più lungo che coincide con l'inizio
del nome della nave: "Anvil F7C-M Super Hornet Mk II" usa `anvil-f7c-m-super-hornet.json`. Puoi rinominare un
file per usare un modello anche per una nave simile.

## Se qualcosa non va

| Problema | Soluzione |
|---|---|
| `Modelli 3D: 0` | Il percorso è sbagliato, oppure dentro non c'è la cartella `02_HOLOVIEWERS`. |
| Un modello viene saltato | Un Fankit più recente può usare un formato diverso; il messaggio dice cosa lo script non ha riconosciuto. |
| La nave è al contrario o capovolta | Rilancia con `--only <nome> --flip-nose` o `--flip-up`. |
| Il modello non compare | Controlla che il nome del file corrisponda al nome della nave mostrato nell'intestazione del pannello. |
