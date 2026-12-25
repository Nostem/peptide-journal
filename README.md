# Peptide Journal

![Peptide Journal by Nostem: offline vial and dose tracking in Obsidian, with a fictional Supply example](docs/images/social-preview.png)

Keep a record of your vials, pens, past doses and health readings in Obsidian. Each entry is a Markdown file in your vault, so you can review your history on a phone or computer without creating another account.

[Download the latest release](https://github.com/Nostem/peptide-journal/releases/latest) · [Installation](#installation) · [First steps](#first-steps) · [Privacy and backups](#privacy-and-backups) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

**Free and offline.** No plugin account, analytics, ads, subscription or external database. The plugin works without a network connection. Sync is optional and managed separately by your vault provider.

> [!IMPORTANT]
> This is a personal recordkeeping tool, not medical advice or a clinically validated device. Do not use it to decide whether, when or how much medication to take, or how to prepare or administer it. Check discrepancies with a pharmacist or prescriber. A log, estimate or diagram can be wrong even when the arithmetic is correct.

## A look inside

| Supply · light theme | Trends · dark theme |
| :---: | :---: |
| ![Supply with one open vial and two unopened vials, each with its own controls](./docs/images/supply.png) | ![Trends with a weight chart, a reading selector and a visit summary button](./docs/images/trends.png) |

*Fictional examples from the mobile test environment. The values are not recommendations.*

**One box, separate histories.** Register three unopened vials together. Later, record that you opened one of them. You can see which vial changed, which two are still unopened and what was logged against each. A check-in doesn't require a dose, and opening the calculator never changes inventory.

## Installation

Requires **Obsidian 1.7.2 or later** on desktop or mobile. This independent project is not affiliated with Obsidian. No Node.js or Python installation is needed to use the plugin.

### From a GitHub release

1. Back up your vault. For a first look, use a new vault with fictional data.
2. Open [Releases](https://github.com/Nostem/peptide-journal/releases/latest) and download **`main.js`**, **`manifest.json`** and **`styles.css`** from the same release. The automatic source archives are not installable bundles.
3. Create `<vault>/.obsidian/plugins/peptide-journal/` and place those three files directly inside. Substitute your configuration folder if you changed it. Hidden folders may be easier to access on desktop.
4. Reload Obsidian. In **Settings → Community plugins**, review the community plugin warning, enable community plugins if you trust them, and enable **Peptide Journal**.
5. Run **Peptide Journal: Open dashboard** from the command palette or select the notebook icon in the ribbon.

### From the community directory

Open [Peptide Journal in the community directory](https://community.obsidian.md/plugins/peptide-journal) and select **Add to Obsidian**. Or use **Settings → Community plugins → Browse**, search for the name, then select **Install** and **Enable**. If your app doesn't show the plugin yet, use the GitHub release above.

### On a phone

Open the same vault. With Obsidian Sync, check that the installed community plugins option is enabled on both devices if you want it to transfer plugin files. This setting affects **all** installed community plugins. You can enable this plugin manually rather than syncing the entire active list. Other sync tools must include the plugin directory as well as your notes.

Let sync finish, close and reopen Obsidian, then pull down in an open note to access the command palette with the default mobile gesture. Search for **Peptide Journal: Open dashboard**. If you changed the gesture, open the command palette from the app menu. You can also assign the command to the mobile toolbar.

## Appearance

Open **Today → Appearance** or **Settings → Peptide Journal**. Choose Signature (the default), Match Obsidian, Midnight, Ocean, Slate or Rose. All follow Obsidian’s light and dark modes. Midnight uses a black background in dark mode. Match Obsidian uses the current theme’s colors, with contrast adjustments for legibility.

Select the accent swatch to override the accent across themes. The dot beside the explanation shows the applied color. **Use theme accent** removes only the override. **Reset appearance** restores Signature and its accent. Changes save automatically in the plugin’s `data.json`, separate from journal records. Plugin settings may sync if enabled in Obsidian.

## First steps

| To do this | Go here |
| --- | --- |
| Review recent entries or the last recorded site | **Today** |
| Add a profile, vial or pen | **Supply** |
| Correct an entry or void a mistaken log | **History** |
| Compare readings or prepare a report | **Trends** |
| Open the independent conversion tool | **Calculate** |

1. **Create a profile.** In Supply, choose **Add peptide**. Use a distinct name. Under **Peptides & plans**, choose **Schedule doses**, enter the first scheduled date and the prescribed interval in days, check the next dates and choose **Save peptide**. This is optional. **Edit schedule → Clear schedule → Save peptide** removes the schedule. On Today, highlighted dates reflect current active plans, including when viewing earlier months. A dot indicates one or more non-voided logs. Tap a date to see both lists. Use the month arrows or Page Up/Down to browse, arrow keys to select a day, and Home or **Today** to return. The calendar stays anchored to the first date; it is not a reminder or an adaptive schedule. Pausing a plan preserves its history.
2. **Register stock.** After the first profile exists, **Add vial / pen** appears. Select the profile, type and quantity. Enter the total mass **per item**, not a box total or a concentration. A batch can contain 1–100 identical unopened items. Check the preview: each gets a separate number and record. Add dissimilar items separately. A single item can have a custom name.
3. **Record what happened.** For a powder vial, leave the preparation date empty until it has actually been prepared. **Reconstitute** records that event on one vial only. It provides no mixing instructions. Opening, preparation, printed expiration and discard dates are distinct; the plugin does not infer shelf life.
4. **Log a past dose.** Select the container, actual time, amount, unit and optional site. Choose **Review dose**, then **Confirm logged dose**. A scheduled date alone never deducts stock. Use History to correct the original entry rather than logging it twice. **Void this log** excludes an erroneous entry from usage calculations without deleting it.
5. **Check in independently.** Enter only the measurements you want to track. Options include weight, waist, blood pressure, glucose, A1c, symptoms and a custom reading. Keep units consistent. Times are local clock readings, without time-zone conversion.
6. **Review trends.** Choose a metric and period. Tap or drag across the chart, use the previous and next buttons, or press the arrow keys to see the exact value, date and time. Expand **logged doses** to see dose times between the first and last readings. The vertical lines show timing, not cause and effect. Preview **Visit summary** before copying it. **Copy summary** places sensitive text on the system clipboard, which may sync across devices.

Command palette shortcuts: **Peptide Journal: Check in**, **Peptide Journal: Log dose** and **Peptide Journal: Open calculator**. The full dashboard command is **Peptide Journal: Open dashboard**.

### What the stock labels mean

| Status | Meaning |
| --- | --- |
| Unopened | No opening, preparation or non-voided usage recorded. Unprepared powder is excluded from dose logging. |
| In use | An opening, preparation or usage is recorded and estimated stock remains. |
| Depleted | Estimated stock is exhausted or a single-dose item was used. Expand this section to review it. |
| Discarded | Marked discarded in Edit. The record is retained in a collapsed section. |

Illustrations show estimated remaining mass, not a measurement of liquid or a check of expiration, sterility or suitability. Unlogged use and losses are not reflected.

### Calculator limits

Calculate is separate from the journal. It does not look up profiles, store inputs, create a vial, log a dose or alter balances. Reset it or leave the tab to clear it.

- Powder mode uses the **final solution volume**, not an assumption that the liquid added equals the final volume. Prepared mode uses a known concentration. Neither mode is for pen clicks.
- The U-100 diagram is schematic. Scale markings represent volume, not medication mass. Capacity and printed interval vary. The tool does not choose a dose or round to a nearby printed line.
- If a mark is missing, the scale is unsupported, the result is outside capacity or the inputs are uncertain, do not guess. Check with a pharmacist.

## Privacy and backups

**Local does not mean encrypted.** The first confirmed save creates `Peptide Journal/Records/` in the vault. Each profile, container, dose and check-in has its own Markdown note with a stable ID and `pj_` properties. Use the dashboard to edit entries. Renaming files, editing the generated body or adding unrelated notes inside `Records/` can prevent the journal from loading.

The plugin uses Obsidian's Vault API to identify journal files and reads their contents under that records path. It makes no network requests, reads no files outside the vault and does not import from Apple Health. It adds no separate lock or encryption. Other plugins, people with device access, search, backups and sync providers may see the notes. **Exclude the journal from public Git repositories, shared exports and Obsidian Publish.** External links such as Ko-fi open third-party sites only if you choose to visit them.

- **Before updating:** make a separate, private, versioned backup of the records and verify you can restore it into a test vault. Sync can propagate accidental deletions; it is not a backup.
- **Updating manually:** close any drafts, disable the plugin, replace only the three plugin files with one release, reload, re-enable and check History and Supply. Never replace the vault or the records folder. Directory installs can use Obsidian's community plugin updater once listed.
- **Removing the plugin:** disabling or uninstalling it leaves the journal notes in the vault. Keep a secure backup if you plan to move them. An old plugin binary cannot restore deleted notes.

## Troubleshooting

| Symptom | What to check first |
| --- | --- |
| No journal folder | The dashboard is a plugin view, not a note. The folder appears on the first save. |
| Command missing on a phone | Confirm the vault, plugin files, version and enabled state on that device. Restart after sync. |
| Stock appears twice or a batch stopped | Let one device finish syncing before adding more. Review each label. A partial save can leave valid notes; do not repeat the entire batch. |
| Record changed or incomplete | Preserve the draft privately, wait for sync and compare the affected files with your backup. Do not delete or overwrite either copy to dismiss the warning. |
| Reading missing from a chart | Check the period, metric and unit. Check the original entry in History before re-entering it. |

## Build and test

The source is plain JavaScript and CSS. `build.js` bundles the runtime with no npm install. Run commands from the repository root with Node.js 22. Browser tests also use Python 3.12 and Playwright.

```sh
git clone https://github.com/Nostem/peptide-journal.git
cd peptide-journal
node build.js
node --test test.js batch.test.js compatibility.test.js release.test.js
```

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install playwright==1.58.0
python -m playwright install chromium webkit
python smoke.py
```

On Linux, use `python -m playwright install --with-deps chromium webkit` if browser libraries are missing. On Windows, activate with `.venv\Scripts\Activate.ps1` in PowerShell. Output goes to `dist/peptide-journal/`. The browser suite uses temporary fictional records, blocks page network requests and exercises the bundle at 320, 390 and 430 CSS pixels. Emulation does not establish physical device or cross-device sync behavior.

| Source | Responsibility |
| --- | --- |
| [`plugin.js`](plugin.js) | Obsidian view lifecycle, commands, guarded reads and writes |
| [`core.js`](core.js) | Record encoding, validation, stock accounting and exact arithmetic |
| [`ui.js`](ui.js), [`supply.js`](supply.js), [`styles.css`](styles.css) | Dashboard, inventory, forms and charts |
| [`calculator.js`](calculator.js) | Independent calculator and original SVG scale |
| [`build.js`](build.js) | Assemble the three distribution files |

This is an independent implementation, not a fork of another plugin. The illustrations are drawn in code. Screenshots and compatibility fixtures use synthetic entries. The [release workflow](.github/workflows/release.yml) tests pushes and pull requests. A matching numeric version tag on the tested `main` commit publishes individual GitHub release assets. See [release instructions](CONTRIBUTING.md#releasing) and [release history](https://github.com/Nostem/peptide-journal/releases).

## Support and contributions

Open **Today → Help & Feedback** at the bottom of the dashboard. The same links appear if the journal cannot load. GitHub bug reports and feature requests are public and require sign-in. You can also visit GitHub to star the project or Ko-fi to support development.

**No GitHub account?** [Send private feedback](mailto:peptide-journal@agentmail.to) or copy `peptide-journal@agentmail.to` into your mail app. The link opens a blank draft. You decide what to send. Email goes to the project’s AgentMail inbox, not a public issue. It is ordinary email, not a secure channel for health information. The plugin never adds records, logs or attachments to these links.

[Report a bug or suggest a feature](https://github.com/Nostem/peptide-journal/issues/new/choose) using **fictional data only**. Never post a vault, record, screenshot of personal information or unredacted log. For sensitive software issues, see [Security](SECURITY.md). For code changes, see [Contributing](CONTRIBUTING.md).

Peptide Journal is free. Optional [Ko-fi support for Nostem](https://ko-fi.com/nostem) helps maintain it. Donations do not unlock features or provide medical advice.

Released under the [MIT License](LICENSE). Obsidian is a trademark of its owner. This project is not endorsed by Obsidian or a medication manufacturer.