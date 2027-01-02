# Forever Leveling Buffs

A free, unofficial consumables guide for World of Warcraft: Forever. It shows which consumables to use at each level, with auction house prices from Blizzard's Game Data API. A GitHub job reads the prices and updates the site every hour, on the hour. There is nothing to run on your own computer.

## Setup

You need a Battle.net account with an authenticator, and a GitHub account. Both are free.

**1. Get a Blizzard key**

1. Go to https://develop.battle.net, log in and accept the API terms.
2. Open API Access and create a client. Any name works, but leave out Blizzard's trademarks, such as the game's name. Tick the box saying you have no service URL, if it is offered.
3. Keep that page open. You need the client ID and client secret in step 3. Do not post the secret anywhere or put it in a file.

**2. Create the GitHub repository**

1. On GitHub, create a new **public** repository, for example `consumables-guide`. Leave Blizzard's trademarks out of this name too, because it becomes part of the site's address.
2. In Settings > Pages, set Source to **GitHub Actions**.

**3. Add the key**

In Settings > Secrets and variables > Actions, add two repository secrets:

- `BLIZZARD_CLIENT_ID`
- `BLIZZARD_CLIENT_SECRET`

**4. Set the timer**

In Settings > Environments, choose New environment and name it `hourly-refresh`. Tick **Wait timer**, enter 60 minutes and choose Save protection rules.

**5. Upload the files**

Add everything in this folder to the repository's `main` branch, including the `.github` folder. Some computers hide folders that start with a dot. If `.github` did not upload, choose Add file > Create new file, name it `.github/workflows/update-prices.yml`, and paste in the contents of that file. Do the same for the other two files in that folder.

The first update starts by itself. Watch it under the Actions tab. When it finishes, the site is at `https://YOUR-NAME.github.io/YOUR-REPOSITORY/`.

## Good to know

- **Timing.** A timer starts an update 58 minutes past every hour. An update takes a good minute, so the new prices are on the site when the hour strikes. Most of the hour is the wait timer of the `hourly-refresh` environment, and no machine runs in that time. Without it, the timer stops. To change the minute, change `start=3480` (seconds past the hour) in `.github/workflows/hourly-timer.yml`. Blizzard releases new prices about a quarter past every hour. A page that is open at the full hour loads the new prices by itself. To update at once, open Actions > Update prices and site > Run workflow. Changes to the files on `main` start an update too.
- **Backup.** A second job checks on the updates and starts one if the last is too old. It runs on GitHub's own schedule, which can be hours late when GitHub is busy.
- **After 60 days** with no changes to the repository, GitHub turns scheduled jobs off. That stops the backup, not the timer. Turn it back on under the Actions tab.
- **If Blizzard changes something.** Its WoW Forever auction data is not officially documented. The list of which house is which came from players, and is at the top of `scripts/fetch-prices.mjs`. If one house fails, the site keeps its last prices for up to 30 days. If all fail, the job stops and the site stays as it was.
- **News line.** `site/news.json` has the notices at the top of the page, the newest first. `d` is the date of Blizzard's post, `u` is the number in its address, `l` names the languages in which Blizzard's own page has the same news (readers of the others get the English post), and then there is one line of text per language. The texts are our own words, not Blizzard's headlines, and have no links in them. The page makes the links. Notices older than 60 days disappear by themselves, and without any notice the whole line is gone. `node scripts/check-news.mjs` checks the file. If it has a mistake, the site goes out without the news.
- **Price line.** The bar below the top of the page shows the consumables of the open page with their price and the change since a day ago: green means dearer, red means cheaper. `scripts/fetch-prices.mjs` works out the changes. It keeps the prices of the last 26 hours in `prices/past-REGION.json.gz` on the site itself and reads them back with every update. If that archive is missing, the job takes the older prices from the last copies of the site, which GitHub keeps for a day. Without older prices the bar shows a dash instead of a percentage.
- **Emblem and realm clock.** The emblem next to the auction house button comes from Blizzard's picture server, like the item icons. `EMB` in `site/index.html` has the three names. `ZONE`, in the same place, has the time zone of each region for Time Info. All rulesets of a region share one clock: the Americas run on Central time, Europe on Paris time. The words in the box are the game's own, in every language.
- **Blizzard's terms.** Keep the site free, keep the credit in the footer, and keep the privacy page.

## Languages

English is the page itself. Every other language is a pair of files in `site/lang/`: `de.json` has the page's own words, names and sentences, and `de-items.json` has the All Items list. The globe button lists the languages, and `?lang=de` in the address opens one directly.

- **New or changed texts.** Any text without a translation shows in English. To translate it, add it to the language files. In `u` and `n` the key is the English text itself. In `x` every number is written as `#`, and in a translation `#b` means the second number, `[[Name]]` an item or spell, `[[!Name]]` the same with its icon, and `[$]` the price of the name before it.
- **All Items.** `de-items.json` has two lists. `r` follows the order of the rows (`i`) in `site/all-items.json`: name, effect, source, note and the item's flavor text. If the number of rows differs, the list stays in English, so change both files together. `m` follows the order of the material names (`m`) there. An empty text means the English one is shown.
- **Names.** Item, spell, creature and place names are the game's own, taken from the game data collected by ForeverDB (GPL-3.0), QuestieDB (GPL-3.0) and pfQuest (MIT).

## Files

- `site/` is the website
- `site/all-items.json` has the All Items list and the facts in the tooltips. A row is the name, required level, type, effect (one text, or a list of level and text), source, note, a flag (1 not confirmed in the game, 2 cannot be sold), suggested level, icon and facts. The facts are `q` quality, `b` binding, `u` unique, `c` classes, `k` skill, `r` reputation, `s` sell price, `v` vendor price, `d` cooldown, `h` charges, `z` stack size, `m` materials, `f` flavor text, `j` conjured and `n` a text without “Use:”
- `site/logo/` has the logo: `dragon-*.webp` for the top of the page, `icon-*.png` for the browser tab and the home screen, and `share.jpg` for shared links
- `site/favicon.ico` and `site/apple-touch-icon.png` are the same logo, in the places where browsers and iPhones look first
- `site/news.json` has the notices for the news line, and `scripts/check-news.mjs` checks them
- `site/robots.txt` and `site/sitemap.xml` are for search engines
- `site/404.html` is shown for wrong addresses
- `site/lang/` has the translations
- `scripts/fetch-prices.mjs` reads the auction houses and works out prices and their changes. In `prices/REGION.json` every house has `t` the time, `p` the prices, `a` the time of the older prices and `c` the changes in percent, in the same order as `p`
- `scripts/items.json` matches each item to its game ID
- `.github/workflows/update-prices.yml` reads the prices and publishes the site
- `.github/workflows/hourly-timer.yml` starts an update for every full hour
- `.github/workflows/backup.yml` restarts the updates if they stop
