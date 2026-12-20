# Changelog

What changed on the Madison Dynasty site, newest first.

## 2026-12-20

### Login
- **A new opening.** Downtown Madison lights up as pixel art in a gold wave from the Capitol, then the ten teams are dealt as a deck of cards that splits into two wings. Tap your card to go in. Guest is still one tap away.

### Motion
- **Folded sections grow open** (trades, "All the numbers", "How grades work") instead of snapping, and close a little faster than they open.
- **The Badger Bowl seal stamps onto its recap** when you open a champion card.
- **Live playoff scores flash gold** for a moment when a refresh changes them.
- **Reduced motion now keeps fades and color changes** and drops only the movement, instead of switching every animation off.

### Easier trade research
- **Moves is a lot shorter.** Each trade is now a short summary (who got what, each side's grade and the verdict) that opens on tap. A team picker shows one team's trades and pickups, and every team page links to it.
- **Plainer trade grades.** Each side reads "Now +X · Next 3 seasons +Y". Every B+ is labeled "Won it", the emoji are gone, and the full method sits under "How grades work".
- **Picks has a "Who owns them" view on phones,** listing every pick a team holds, with your team first.
- **On a phone, a team page shows the lineup right after the picks.** The career card (renamed from "Manager file") moves to the bottom. During the playoffs the header says "4th seed" instead of "4th place".
- **Unnamed teams now show their manager's name** ("Team Jake") instead of a Sleeper username, and manager files call rivals by first name.
- **The playoff path card marks live scores** ("Live · Week 15 · down 46.5"), and the box score has a "Back to the bracket" button at the bottom.

### Fixes and speed
- **"Best trade" in a manager file only shows a trade that came out ahead.** A manager whose trades all lost value now sees "no trade has come out ahead yet" instead of a negative number. In three-team deals it names the team that actually sent the players.
- **Schedule luck now matches everywhere.** News, the power rankings and the manager files all count a tied game as half a win.
- **Past seasons load faster.** The site now loads finished seasons as one saved file instead of dozens of separate requests to Sleeper.

### Playoff tree
- **The playoff brackets on News are now real trees:** each round is a column, every game sits level with the games that feed it, and lines join them. The 3rd, 5th and 7th place games sit underneath. On a phone, swipe sideways through the rounds.
- **Tap any game that has kicked off for its box score:** the score, who's leading the way, and both lineups with every player's NFL team and stat line. Players whose game hasn't started yet say so, and live stats refresh every 10 minutes.

### NFL team logos
- **Every player now has their NFL team's logo beside their name:** rosters, trades and pickups, draft boards and reviews, team of the week, the record book, the Badger Bowl box score and the manager files.

### Meet the Managers
- **Every manager now has a full file.** Tap a manager at the bottom of Teams (or "Open the full file" on any team) to see their trophy case, a short brief written from their numbers, win % and scoring rank, close games and blowouts, playoff scoring, streaks, who they own and who owns them, schedule luck, how they build (trades, pickups, best rookie pick, roster age, future picks, longest-held players), their all-time team and every season's finish.
- Nicknames and real write-ups can be added per manager; until then the brief writes itself.

### The Badger Bowl
- **Every championship is now a numbered Badger Bowl with its own logo:** a round seal with the Capitol dome over the game's Roman numeral. Tap a season's card in the Hall of Fame to relive it: the final score, a short write-up of the matchup and result, the game MVP, and both lineups with every player's NFL team logo and stat line from that week.

## 2026-12-19

### Teams
- **My Team is now Teams**, for everyone, guests included. Every team is listed in standings order; tap one to open its full page (lineup, bench, picks, taxi, IR and manager file) right in the list. Your own team starts open.
- **Meet the managers:** who runs each team, with the commissioner marked. Scouting reports coming soon.

### A new front door
- **The site opens on a map of Madison**, drawn from real OpenStreetMap data like an engraved city map. The shorelines of Mendota, Monona and Wingra ink in with waterlines rippling out from them, the real street grid spreads out from the Capitol Square, and the Capitol rises last. Campus is there too: Picnic Point, Bascom Hill, Camp Randall, State Street in red, the Arboretum, Tenney Park and Monona Terrace. Pick your team and the map dives into the dome. With reduced motion turned on, the finished map just appears.
- **Sign in every visit.** The site no longer remembers your team between visits, and the old saved choice is cleared.

### Dynasty grades
- **Trades are graded on dynasty value, not just points since.** Each side counts the lineup points a player added (how much his team's best lineup would drop without him) plus his outlook for the next three seasons: points per game over a waiver-level player, his age curve and his NFL situation (team, injury, depth chart). A player's future only counts while the team still has him.
- **Contenders and rebuilders see a deal differently.** Strong teams count this season more and later seasons less; weaker teams the reverse. Each side is judged on what it got versus what it gave, so a contender buying a vet and a rebuilder taking the youth can both win: 🎯 Got what they needed.
- **First-round picks are worth more.** This year's rookies are valued at least as solid starters for a 1st (less for later rounds) until their own numbers say more.
- **New one-liners** for every tier, plus lines for youth-vs-vets deals and win-wins. Trade cards show each player's team, age and injury.
- **Draft reviews** compare picks on points plus outlook, and report cards have more verdicts.

## 2026-12-18

### News and Overview
- **News and Overview replace Standings in the menu.** **News** is the home page: the playoff bracket (or your team card in the regular season), the stories below, and this season's table. **Overview** has the all-time standings and the head-to-head grid, which moved there from the Hall of Fame.
- Tablets now use the bottom tab bar too, since seven menu items don't fit across the top until desktop width.
- **Around the league:** a front page of stories written from the league's own data: last week's recap (high score, blowout, closest call, low score), record watch when a score lands in the all-time top or bottom five, the longest win and losing streaks, a luck report (who's winning more or less than their scores deserve), the heist of the season and the latest trade, and the pickup of the year (kickers and defenses left out).
- **Moves leaderboards** show the top five on phones, with a button for all ten, and the trade list no longer jumps down when grades finish loading.

### Graded moves
- **Every trade gets a grade for both sides.** Trades are judged on the fantasy points each team has gotten since the deal, counted only while the player is on the team that received him. Tiers run from 🚨 Highway robbery and 🥷 Steal through 🤝 Fair deal down to 🫠 Got took and 🐑 Fleeced. Deals with almost no points yet are ⏳ too early to tell.
- **A one-liner for every trade**, matched to how lopsided it was.
- **Draft picks in trades are valued too.** A pick that's been used counts the player it became. A future pick counts what this year's rookies from that round have scored.
- **Waiver and free-agent pickups are graded** on the points they put in the starting lineup: 🏆 League winner, 💎 Waiver gem, 👍 Solid add, 🩹 Spot starter, 🎬 Cameo. Pickups that never started are 📦 Stashed if still rostered, or 🌀 Churn if already cut.
- **Drop regrets:** 😬 a note when a dropped player went on to score 40+ points for someone else.
- **Trade market and Waiver wire leaderboards** at the top of each Moves tab: net points from trades, and lineup points, adds and FAAB spent from pickups.

### Behind the scenes
- The site switches to the new league on its own when the league renews each season.
- Deploys keep working when Sleeper's player list is down.
- Finished seasons load once instead of refreshing every 10 minutes.
- The Hall of Fame no longer scrolls sideways on phones.

### Graded drafts
- **2025 and 2026 tabs on the Pick Board** open a review of that draft instead of the ownership board.
- **Steals and busts:** each pick is compared with the same slot at its position (the fifth WR taken against the fifth-best WR the draft produced).
- **Report cards** with a letter grade per team: points vs. slot, class points, how many picks are still rostered, and best and worst pick.
- **Draft notes:** first pick at each position, the draft-day dealer, and the most and least loyal to their picks.
- A sortable table of every pick.

### Seasons and sorting
- **Seasons page** (it replaced the Week tab) with a year selector and three views: standings, week by week, and that year's draft.
- **Every table sorts** by its columns.
- **All-time standings** at the bottom of the Standings page: record, win %, titles, and 2nd and 3rd place finishes.
- History is now the **Hall of Fame**.

### League history
- **Head-to-head rivalry grid:** every manager against every other, with hover or tap scorecards for the full series.
- **Week report** (high and low scores, blowouts, close games) and **power rankings**.
- **Record book**, **manager files** and **champion plaques**.

### The first version
- Standings, team pages (roster by position, starters, taxi, IR, future picks), the trade and waiver log, and the future pick board.
- Sign in with your team name, or as a guest, to highlight your team across the site.
- A playoff-aware home page with the bracket and the Toilet Bowl.
- Built for phones first, with accessibility passes on contrast, text size and tap targets.
