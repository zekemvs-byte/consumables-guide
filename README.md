# Leveling Buffs and Consumables Guide

A free site that shows which consumables to use at each level, with auction house prices from Blizzard's Game Data API. A GitHub job reads the prices several times a day and updates the site. There is nothing to run on your own computer.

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

**4. Upload the files**

Add everything in this folder to the repository's `main` branch, including the `.github` folder. Some computers hide folders that start with a dot. If `.github` did not upload, choose Add file > Create new file, name it `.github/workflows/update-prices.yml`, and paste in the contents of that file.

The first update starts by itself. Watch it under the Actions tab. When it finishes, the site is at `https://YOUR-NAME.github.io/YOUR-REPOSITORY/`.

## Good to know

- **Timing.** The job is set to run twice an hour, but GitHub can start scheduled jobs hours late when it is busy. To update at once, open Actions > Update prices and site > Run workflow.
- **After 60 days** with no changes to the repository, GitHub turns scheduled jobs off. Turn it back on under the Actions tab.
- **If Blizzard changes something.** Its WoW Forever auction data is not officially documented. The list of which house is which came from players, and is at the top of `scripts/fetch-prices.mjs`. If one house fails, the site keeps its last prices for up to 30 days. If all fail, the job stops and the site stays as it was.
- **Blizzard's terms.** Keep the site free, keep the credit in the footer, and keep the privacy page.

## Files

- `site/` is the website
- `scripts/fetch-prices.mjs` reads the auction houses and works out prices
- `scripts/items.json` matches each item to its game ID
- `.github/workflows/update-prices.yml` is the schedule
