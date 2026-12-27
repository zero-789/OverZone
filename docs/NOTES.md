# OverZone code notes

Read only the part your task touches. Checked against the code on 2026-12-24. If the code and this file differ, the code wins: fix the line here.

## Look (app/globals.css, app/layout.tsx)
- Fonts through next/font: Barlow (400, 500, 600) for text, Barlow Condensed 700 (`.display`) for headings, names, tabs and numbers. `font-bold` is 600. Sentence case.
- `.cta` is the one main action of a page. Big solid colour blocks (amber event, blue "own video") carry the energy; no glow, no glass, no card grids.
- Theme tokens hold the colours, one corner style and one shadow. Tool panels are solid.
- `.glow` is only the shared control feedback. The name is old.
- Motion classes live in globals.css (grow-bar, ticker, load-wall, scroll-cue).
- Motion: lib/motion.ts. Everything moves from the start on every page load, also with Windows "Animation effects" off (mohammed asked for this). Pause sets html[data-paused]: only the big map on Home stops, until the next load. Code that moves by itself uses useMoving(). SmoothWheel.tsx glides the mouse wheel for visitors with reduced motion, because browsers turn that off there.
- Login pictures: components/AuthShow.tsx. The picture and the heading follow the page someone wants to open (?next=): live Erangel for Maps, arrows on Pochinki for Map Feed, the example card for Stats, three maps with a plan for Saved.
- Live count and admin window: components/Online.tsx calls here() in the database (docs/database.sql) every 45 s, every 10 s for an admin, and gone() when it is closed, reloaded or hidden. An account counts once, with any number of tabs or devices. Only an account with profiles.role = 'admin' gets the number; a click opens AdminPeople.tsx (who is here, block, delete). The database functions admin_* check the role themselves.
- Share links: /plan#<10 characters>, the strategy waits in the table shared (share_plan, open_shared). A strategy on somebody's own map takes a 1280 px JPEG of that map along (shareLink in lib/plans.ts), which only works through the table. If the table can't be reached the whole strategy goes in the link, and old long links keep working. SharedPlan.tsx shows it.
- Google login opens in a small window on computers. It ends in app/auth/callback, which tells the page behind it over a BroadcastChannel and closes. Phones and blocked windows use the whole page.
- NavBar.tsx fetches the other pages and tools in advance for people with an account; staleTimes in next.config.ts keeps them an hour.
- Line and arrow: tap after tap makes one route (nextPoint in useBoard.tsx), until the last point is tapped again, Esc or Enter. A drag is a single line. Taps count on release, so two fingers can move the map in between.
- Select is on when Maps or Map Feed opens, after a refresh and on another map (restTool, rest in useBoard.tsx; mohammed asked). With a mouse a drag then draws a box: the right or middle button, or Space, moves the picture. On Map Feed a click on nothing still plays and pauses.
- Touch (ToolDock.tsx): Clear everything, then Select, then the tools you use most (pref toolUse, order fixed when the page opens). Select there = no tool in hand: one finger moves the map, a tap picks, a drag moves what is picked. The mouse's Select is "Select box" there. Nothing is placed, drawn or rubbed out before one finger moves or lets go; a second finger always zooms.
- Line ends stick (snap in useBoard.tsx): to a player or team (they follow it), to a marker (they follow it, moveSel), to the end of another line, arrow or stroke. Ends on one spot move together when you drag that corner; dragging a whole line takes it off. The middle of circles, cones and range rings sticks as well, but follows nobody.
- ClipPlayer.tsx: after a jump it checks that YouTube really got there and plays; if not it presses pause and play itself (`jump`).
- Place names on Maps: data/names.json (positions read from the official map pictures, see data/NAMES-LICENSE.txt), drawn in MapLabels.tsx under the drawings; the tag button beside the zoom buttons or 8 switches them. Every name shows at every normal zoom; one that would lie on another is left out, big places first (lib/fitNames.ts, also for the Home map and shared plans). The Home map (lib/liveMap.ts) and shared plans use the same list.

## Moving map (lib/liveMap.ts, components/LiveMap.tsx)
- Plain WebGL2, no library. Home (with controls), login and signup. An example, not match data.
- Everything is a function of the time `t`: circle sizes from lib/zones.ts, squad routes traced on the real roads, camera in `cams`.
- Art in public/live: erangel.webp (whole map), erangel-close.webp (x 0.48-0.80, y 0.30-0.62, for the late circles; loaded from circle 1 on, never under 768 px), still.webp (shown before loading and without WebGL2). All are graded copies of the tiles.
- It stops when off screen or in a hidden tab, and lowers its own resolution on slow devices. Reduced motion gets a still frame; the circle buttons still work.

## Pages
- Home keys (lib/useKeys.ts), only while the part is on screen: 1-5 jump to a circle, the Maps page letters pick a tool.
- Home (app/page.tsx): LiveMap (Space = play and pause, 1-5 = circles, while it is on screen; the bars are one slider for mouse and finger), MapPanels (picks the spots from spawns.json) with MapPanel (one set of buttons for three maps, Maps page badges; pointing magnifies x2 around the mouse and shows spotInfo from lib/spawns.ts; kinds take turns, wait while you point, and go on soon after: useTurns in lib/motion.ts, also for the players in StatsShow), ToolShow (loads HomeBoard when near: useDrawing, DrawingShapes and dock buttons of the Maps page on Pochinki, space in metres, nothing saved; an example plan draws itself first and clears when the visitor picks a tool or draws; the key list beside it is a portal, each tool has its own colour, sample stroke and a line that fills while the example uses it), EventBlock (newest event with games), SiteFooter (no socials, company or contact: one-person project).
- FeedList.tsx: tournament, region and season filters (regionParent, inRegion in lib/tournaments.ts). Events with games use EventBlock; the rest are grouped by tournament and season. `/feed?series=pmgc` opens one tournament.
- Saved: Maps (one card per map; all maps are one row, so deleting a map edits that row) and Strategies. Nothing from Map Feed (mohammed asked for this); drawings on a video still come back when that game is opened. BoardPreview.tsx draws each board small.
- `/feed/<id>?day=2&game=3` opens that game. `/maps?map=rondo` opens that map once.
- Login: Supabase. proxy.ts sends signed-out visitors of /maps, /feed, /saved, /start and /stats to /login, and back to that page after it. Without one, login ends on /start (lib/safeNext.ts).
- Google login: Supabase only accepts callback addresses on its list, so the address has no extra text (the next page is in the cookie "oz-next"). When the address is not on the list Supabase uses the home page; proxy.ts sends that on to /auth/callback.
- Start (/start, components/Start.tsx): last saved thing (Enter), 1-4 open the tools.

- docs/database.sql: locks the Supabase tables (own rows only, a limit for each account), then shows a check table. Paste it whole.
- Login by email (components/EmailLogin.tsx, on /login under Google): a one-time code, no passwords, and a new email gets an account. Off until NEXT_PUBLIC_EMAIL_LOGIN=1, because Supabase's own mail only reaches its team, 2 an hour. To turn it on, in Supabase under Authentication: add a mail service (SMTP), and put `{{ .Token }}` and no link in the templates "Magic link or OTP" and "Confirm sign up". Then set the variable in Vercel and deploy again. With an own mail service Supabase starts at 30 mails an hour.
- Privacy and terms: components/LegalPage.tsx, text in en.json "legal", address in NEXT_PUBLIC_CONTACT_EMAIL.
- Visits: components/Visits.tsx (Vercel Web Analytics, free up to 50,000 page views a month, one month of history). The numbers are under Analytics in the Vercel project. It sends the page only, never `?` or `#`. The privacy page names it.
- Links use components/Link.tsx, not next/link: it fetches a page ahead only when you point at the link. That halves the requests, which the free hosting plan counts.
- Two tabs or devices (lib/cloud.ts): a change goes to the other tabs through BroadcastChannel; a tab that was away 20 s asks the account for what changed. useKept puts it on the board with one Undo step. Unsaved changes also wait in sessionStorage, so a quick refresh keeps them.
- Every read, change and delete in "boards" names the user (cloudUser), so a missing database rule can never wipe other accounts from our own code. Logging out also takes the synced settings and crew names off the device (forgetLocal).
- Delete my account: account menu -> DeleteAccount.tsx -> delete_me() in docs/database.sql. Refused for the admin and for a blocked account. It needs that file run once in Supabase; until then the window says that it failed.

## Shared board (Maps and Map Feed)
- Fix a tool once, in the shared code. Both pages only add their own background, view and actions.
- useBoard.tsx: tools, undo, selection, groups, carrying, snapping to players, route numbers, pointer and keys. BoardParts.tsx draws it (BoardShapes, FxLayer, BoardOverlay, LayersWindow). lib/board.ts: moving, copying, grouping, order.
- `space` is the drawing size: 1000 x 1000 on Maps, 1600 x 900 on the video. `view` is a ref (x, y, scale). `actions` is a ref with the page's own actions by id.
- lib/keymap.ts lists every action with its default key and mouse button; Keymap.tsx is the Controls window (C). Taking a used key swaps: the other action gets your old key. A new action goes in that list and in en.json `keys.names`. Show keys with useTip() or useKeyText(), never as fixed text. Esc, Enter, Tab and holding Space are fixed.
- Right click puts the tool away, middle click is the last tool on and off. Changing map keeps the tool.
- Settings use usePref (lib/prefs.ts) and follow the account: panel, grid, layers, numbers, keys, volume, replay switches.
- FloatWin (MapUi.tsx) is the one floating window: drag the header, F folds, tabs. Position is per device ("zxfps.mapWin", "zxfps.feedWin"). Everything that floats over a map or video uses `.float`, headers `.float-head`.
- ToolDock.tsx: StylePanel (`extra`) and ToolDock (`lead`, `tail`). Drawing.tsx: useDrawing, DrawingShapes and the geometry.
- Fingers: `.float button` is at least 44 px (globals.css, 40 px on a phone on its side), so a new button in a board window needs nothing. `thumb:` = a phone held upright: the bar holds five tools (`quick` in ToolDock.tsx), undo, redo and "All tools", a sheet with every tool and its name; the colours fold into one button.
- One switch for one thing: distances and times only in Layers (key X), Download image only in Strategy (key J).

## Maps (MapViewer.tsx)
- `look` in lib/maps.ts brightens the map picture (CSS filter on the base canvas, same filter in lib/exportImage.ts). Drawings are never filtered.
- Replay: lib/replay.ts makes the timeline, Replay.tsx has the switches for what shows. Space plays it.
  - Order = the order things were made: ids start with the time; `m` is the time of a route (unit) or a circle. Routes and circles with nothing drawn in between play as one move of at most 8 s. Drawing and moving have their own speed.
  - `h` on an object = hidden in the replay (the eye in the Replay list and in the selection bar). It is saved with the strategy.
- FloatWin keeps clear of `[data-keep]` (the Strategy button) and always ends on screen; `bottom` = room kept free under it, and it ends above every `[data-bars]` it would lie on (tool bar, style panel, map buttons, player).
- Side window (useAside in MapUi.tsx): folds by itself while a replay runs and, on phones, while a tool is in hand; it comes back after. On a phone Map Feed's window also folds when a video starts or a game is picked. The replay bar can be dragged (FloatBar) and is one line on phones, where the tools and buttons hide while it plays (data-watch) and come back on pause.
- Spawns window: "Show everything" (and hide again), then spots by kind with an "Only" button. mohammed: vehicles have no fixed spawns, so never call a spot fixed.
- Map Feed shows no distances, angles or times and has no measure tool (`b.metric` = false): the broadcast map has no fixed size. mohammed asked for this.
- Your own sections on Saved: lib/sections.ts, one row "section:<id>" with refs to strategies; components/Sections.tsx (view and windows), SavedCards.tsx (cards). Save strategy starts with the section you were last in. A map itself is never in a section, only a copy as a strategy.
- StrategyMenu.tsx (top left): save, open, download, share. lib/plans.ts: a strategy = one map's objects under a name, saved as "plan:<id>" in the boards table. A share link holds the whole strategy after `/plan#` (packed, no pictures); unpackPlan checks every value because anyone can write a link. /plan is public, needs no account, and hands the strategy to Maps through sessionStorage.
- Downloaded images: only the map part of the screen, JPEG, at most 9 megapixels, with a strip for the site name and the map rights (lib/exportImage.ts).
- Coordinates at the bottom left: grid square and metres from the top left corner of the map, written straight to the DOM.
- Page to page: the new page is there at once with a short fade of light (app/template.tsx). No crossfade: it ghosted and stretched. Nothing may be blank in between: CloudGate and Saved start from what is already loaded. Map to map is a 0.2 s crossfade (switchMap in MapViewer.tsx).
- Your own maps: MapForm.tsx (the user picks a square part of any picture), lib/customMaps.ts, IndexedDB "zxfps.maps". Add, change and remove can be undone (`undoMap` in MapViewer.tsx) until the next drawing. The picture is on one device only, its drawings are in the account: Saved says so when the picture is missing, and opening it asks for the picture again under the same id (`lost` in MapViewer.tsx). Always a square, so saving and downloading work like on Erangel.
- From 1440 px the icon bar stands in line with the tools and the zoom buttons are on the left, so the side window never covers them.

## Map Feed (/feed/[id])
- MatchReview.tsx: FloatWin over the video. StreamBoard.tsx: YouTube iframe with the shared board on top. A pad always takes pointer input, so YouTube never gets clicks or focus.
- Watch = no tool: wheel or pinch zooms, drag pans when zoomed, a click on nothing plays or pauses.
- Scale: tap both ends of one grid square = 1 km. Metres show only once it is set; rings and Measure ask for it first.
- Hiding the video only pauses it and puts it out of sight (StreamBoard `loaded`, ClipPlayer `hidden`); taking the iframe away would start it from the beginning.
- ClipPlayer.tsx: own player bar and sound through YouTube embed messages; the board runs it through `controlsRef`. On phones it must stay two rows (StreamBoard's max-sm:bottom offset matches that), so zoom - and + are hidden there.
- useToolPage.ts (Maps and Map Feed): the browser window stands still, a pinch never zooms the page, and the map wakes up when you come back to the tab. Other pages keep browser zoom.
- A finger with no tool always moves the map, also when it lands on a drawing. A tap picks the drawing, then a finger can drag it. The mouse drags at once.
- Scroller.tsx: a row wider than the screen, with an arrow at the edge while there is more (tool bar, style panel, map buttons). On touch, Undo stands beside it and never scrolls away. On phones the zoom buttons are in the row of map buttons.

- useTips (MapUi.tsx): names of picture buttons on Maps and Map Feed. A mouse shows them by pointing, a finger for 1.4 s after the tap.
- AccountPanel is part of the header file on purpose: fetched later, the menu stood empty on a slow phone.

## Stats (/stats)
- Stats.tsx (page and chart), StatsAdd.tsx (screenshots, checking, changing a game), lib/stats.ts (sums, names), lib/readCard.ts (reading). `node scripts/check-stats.mjs` checks them with the example card.
- Reading runs in the browser and is free. The game always uses one typeface, so each digit is compared with data/digits.json. It works in every game language, on the shared result card and on the result screen inside the game. Numbers it is not sure of are marked. The picture itself is never saved or sent.
- Names: lib/readNames.ts reads them with Tesseract (free, Apache 2.0, files in public/ocr, about 7 MB, fetched on the first screenshot; the CSP needs 'wasm-unsafe-eval' for it). O and D look the same in the game, so the letter's corners decide. The picture of a name is kept as a small fingerprint with the player ("prints"), so a corrected name stays right.
- The map is read from the small line under the place (readMap): statMaps in lib/maps.ts, the three maps to draw on plus Sanhok and Vikendi. Those two are only in Stats. Anything else stays "Not set".
- One bad screenshot never stops the others. StatsAdd.tsx reads the numbers of every picture first, cuts out the small parts with text (cuts) and lets the big picture go; then lib/readNames.ts reads names and maps one by one. The name reader gets 12 s for a piece; if it hangs or crashes it is closed and a new one starts. A picture that was not read and stays empty is left out of Save.
- A phone screenshot that shows the card upright (thin strip), or a photo that is up to 3 degrees off, is cut and straightened first (findCard). That part is then what the page shows.
- A game is only saved with a map ("Other map" counts): Save waits for the map even when all names are known already. Games saved without one show a line with "Set the map" (/stats/edit?meet=&game=). A picked map without games in the month, scrim or opened game counts as "All maps" there.
- Every game and Form (StatsCharts.tsx): a click or a finger keeps a game, GameLine names it above the chart, and that name opens the game in its scrim or tournament (openGame in Stats.tsx, Games tab).
- Tabs on an inner page: Overview, Games, Players, Compare (StatsCompare.tsx, StatsShape.tsx). The other charts are under "More charts" on Overview. Export, Edit and Paste are in the ... menu (StatsMenu.tsx). A phone shows four numbers of the table at a time. "Just me" (pref stats.as) hides everyone else: only your games and your row, no Players tab, own rows in the CSV. Players are sorted by the game's own rating, no made-up score. StatsShow.tsx is the section on Home.
- Rows in the boards table: "scrim:<id>" (one scrim or tournament with its games, date per game) and "players". Same scrim = same name and day; a tournament = same name on any day.
- For the whole team: elims, assists, damage, healed, rescues and recalls are added up, survived is the last player alive, rating is the average.
- Pages: /stats is the front page (StatsHub.tsx), /stats/scrims and /stats/tournaments are Stats.tsx and never mix. /stats/edit (StatsEdit.tsx) is the only place to change or delete anything: no edit buttons on the other pages. Month, day, scrim and game are in the address (history.pushState), so Back and a refresh keep them. When (month, day or scrim), map and game are lists in one row that stays in every view; arrow keys step through the games.
- Compare: setsOf() in StatsCompare.tsx makes every side you can pick (games, days, scrims by name, tournaments, months, maps) from all your games, not only this month. Scrims and tournaments are never added up in one side. They are all behind "Games and days"; the lists mix freely. The map still filters. "Player vs team" puts a player next to a team per player (EACH in lib/stats.ts: its numbers divided by the players on the card) or next to the whole team, and says which share of the damage was theirs. "Just me" has it too, as "Me vs team".
- Export (StatsExport.tsx): the user picks the parts (all games, compare, charts, players) and Excel or CSV; prefs stats.exportOff and stats.exportCsv. lib/statsSheets.ts makes the tables, lib/excel.ts writes the .xlsx with real charts and the ZIP, no package. The export takes the two sides from useCompare() in StatsCompare.tsx.
- A card with one unclear column is still read: fit() in lib/readCard.ts lays the known layout over it. Numbers under 10 pixels high are all marked.
- Before the first game /stats shows the example card and StatsExpect.tsx: the real charts and a head to head with made-up games. Any player on either side, any number, game or map; the amber player is the one in the charts. Saving new games always opens the overview of the whole team on all maps.
- Front page: only who you follow, then the two doors. Keep it calm: charts and tables belong on the inner pages. StatsLineup.tsx: the players drift by themselves (site motion setting), wheel, drag, A and D move them. StatsCharts.tsx: form, every game as a dot, on each map, places. Info.tsx explains a chart in plain words. StatsGames.tsx: game cards and "Who got what".
- Own pictures and countries (lib/faces.ts, StatsFace.tsx): account rows "face:<player id>" and "face:team:<name>" with the place and zoom, made small in the browser. lib/cutout.ts removes the background in the browser: MODNet (Apache 2.0) on ONNX Runtime Web (MIT), files in public/cutout, about 28 MB, fetched only when someone adds a picture. public/flags.webp holds all flags, in the order of LANDS (country-flag-icons, MIT).
- Own teams and profiles: `own` on the face row marks them (teamsOf and profilesOf in lib/faces.ts); the team without a name is always yours. "Just me" shows only profiles the user made, never the players of the team by itself. A team also has a logo (256 px) and a country or a region (stats.regions in en.json). A new team without games gets the first unknown players of the next cards while it is picked (StatsAdd.tsx).
- Without a folder, "Download backup" on Saved gives one ZIP with the same files (downloadAll in lib/folder.ts).
- Teams: two teams never share a player, so teamFor() in lib/stats.ts finds the team of a card from its players. A new team is named after its tag. Older games without `sorted` get their team when they are loaded (withTeams).
- Nothing may move on a click: controls a view doesn't use are `invisible`, the table has fixed columns, players keep their order.
- public/stats-example.webp is an example with made-up names. Never put a real player's card in the project. Game logos and characters were taken out of it on purpose (copyright): keep it that way.

## Moving between pages
- HandKeys.tsx: left-hand keys on Start, Stats, Saved and the Map Feed list. W S scroll (arrow up and down too, also on Home, for a TV remote), A D move along a row (data-keys="row"), Q E change tab. A new page with choices only needs that attribute. Maps, a Map Feed game and Home keep their own keys.
- CloudGate only waits on pages that open saved work. AccountMenu loads the account ahead of time. Loading.tsx: the closing circle is for Maps only, other pages pass their own icon; it shows after 0.3 s.
- SaveBlock.tsx: no right-click, long press, drag, Ctrl+S or Ctrl+P saving on any page; text fields keep their menu.
- ScrollKeeper.tsx: a new page opens at its top at once, back and forward return to the old place.
- Home: 64 px under the first screen, 96 px between all sections (64 on phones).

## Saving
- lib/store.ts: useKept keeps boards in memory for the visit and, when signed in, saves them to the account through lib/cloud.ts. Undo history stays on the device.
- Board keys: `${board}:history` = { past, now, next }, where `now` = { items, pins, circles, units } (older feed boards have only items and pins; useBoard fills in the rest). `${board}:scale` is old: it only keeps the size of rings drawn before.
- "zxfps.library.v1" (crew) and "zxfps.overrides.v1" (own video links) also follow the account. Window positions do not.
- hasWork reads the { items, pins } shape and drives LeaveGuard's tab-close warning. CloudGate loads the account before the tools open. SaveNotice shows when a save fails.
- Folder on the computer (lib/folder.ts, FolderBox.tsx, "Backup" on Saved and nowhere else): Chrome and Edge only. OverZone/Maps/<map> holds drawings, strategies and pictures; OverZone/Stats/<Scrims or Tournaments>/<name> holds "All games.csv" and one CSV for each map. It only writes, never deletes. A website can not start Explorer: "Open file" shows the file window of the computer, starting in that folder. "Open file" on Saved opens a strategy file on its own map.
- Site menu (NavBar.tsx, `.site-menu` in globals.css): under the site name, on every page and size. The arrow opens it, a mouse by pointing, keys 1 to 5 pick a page while it is open. Below 1024 px wide it is a drawer from the left, also by a swipe to the right (lib/swipe.ts); a map, slider or scrolled row under the finger keeps its own swipe, and the first 20 px of the screen belong to the phone's "back". A new page goes in `links`, with a picture in public/menu.
- Account menu: opens by pointing, a tap, or a swipe to the left. AccountMenu.tsx opens AccountPanel.tsx (your picture and name, first steps, start page, log out). "Edit profile" (EditProfile.tsx) saves a username and picture as the account row "me" (lib/me.ts); without a username the name of your Stats profile shows. Nobody else sees them. Pages that are in the header are not repeated there.

## Data
- Simulate (lib/simulate.ts): random circles, each inside the one before; the land share needed grows from half (C1) to all (C8). data/land.json = 128 x 128 land squares per map as hex, made from the map art; water, small islands and the border cliffs are 0. The shares are our own rule, not official data.
- data/feed.json: events. data/spawns.json: spawns. lib/zones.ts: circle sizes and times. Never invent values.
- lib/speeds.ts: PLACEHOLDER speeds.
- data/ also holds files of another app (webview2, logs, cache, *.lock). Leave them alone and never commit them.
- next.config.ts holds the CSP: frame-src youtube-nocookie, img-src blob:.

## Checks
- `npx tsc --noEmit`, `npm run lint`, `node scripts/check-board.mjs`, `node scripts/check-stats.mjs`, `node scripts/check-moments.mjs`, `npm run build`.
- To see Maps and Feed without an account, use a scratch copy without proxy.ts and with dummy Supabase env values.

## Speed and screens
- lib/net.ts slowNet(): data saver or 2g/3g gets erangel-small.webp, no close-up and softer map tiles. Phones also get the small picture.
- Never put a CSS filter on the live map: iPhone and iPad redo the whole screen for it, also when nothing moves. The colours are in the tiles (scripts/make-tiles.mjs, public/tiles/v2, address from tileUrl in lib/maps.ts).
- Letters on the map keep one font size and get scaleX/scaleY, so a pinch measures nothing. Spawn badges are stamped pictures. The moving map on Home waits while a finger scrolls.
- Maps and Map Feed stay smooth by painting less: useLightMove.ts draws with fewer pixels while the picture moves on phones, tablets and TVs (sharp again after 350 ms), map, grid, names and spawns share one canvas, MapLabels.tsx paints only what is on screen and is memo so a line under your finger does not repaint the grid and names, MapTiles shows a tile only once it is decoded and leaves out softer tiles under a full sharp set.
- TVs have old browsers: no toSorted, findLast or findLastIndex.
- MapTiles: a level is picked for at most 2x pixels; a tile that failed is asked for again after 4 s. The live map does the same.
- lib/cloud.ts loads the Supabase library on demand. CloudGate fetches the tool while the boards load, and after 10 s offers a reload; it never opens a tool without the saved work by itself.
- liveMap.ts: at most 2.6 million pixels; a slow device gets fewer pixels first, then every second frame.
- From 1920 px wide, html font-size grows with the screen. Use rem, not px. A real TV or console (found by its browser name in lib/motionScript.ts, html[data-tv]) gets everything bigger than a monitor of the same size.
- `short:` (globals.css) = at most 560 px high: a phone on its side, some TV browsers. Home sections then stand beside their heading, and the side window of Maps and Map Feed starts folded.
- Phones: the three maps on Home are one row to swipe, Saved shows maps as small rows and strategies two in a row. Check 430 x 932, 360 x 740, 932 x 430, 820 x 1180, 1180 x 820, 1500 x 596 and 1920 x 1080.
- After changing a picture in public/live, make its -small version again; browsers keep the old one for a day.
- Gliders: data/spawns.json holds community glider spots only. mohammed had the Motorglider (20%) and Esports Motorglider (100%) spots removed; don't add them back.
- Map Feed: under 800 px the video player is two rows and the tool bar stands higher (the 799px and 800px classes in ClipPlayer.tsx and StreamBoard.tsx belong together).
- The sea of Motivation is drawn with 240,000 points on touch screens (600,000 with a mouse) and gets softer by itself on a slow device (lib/flight.ts).

## Motivation (/motivation)
- Public, no account. HypeLoader -> Hype.tsx (the page, its one clock and the keys), HypeTopics.tsx (Auto stands still, the sections drift by and can be dragged; the drift is a browser animation, never a step per frame in our code, which stutters on phones), Arena.tsx + lib/flight.ts (one WebGL canvas: a wall of light over a night sea that mirrors it, pushed by the bass; a tap lights a flare; without WebGL a plain sky), HypeMusic.tsx (music window, playlists, own songs, credits), HypeSearch.tsx (search, saved and just shown quotes), FitText.tsx. Scenes only cross-fade, on purpose: words that moved on the beat looked janky.
- One play and pause button for music and quotes together (Space or K). M mutes only the sound. Arrows left and right = quote before and after, up and down = volume, N and B = song after and before, S save, L stay, H hear it on YouTube, P choose music, / find, A Auto, 1 to 9, 0 and - a section. A clicked button lets go of the focus, so Space never presses it again.
- Going back, or picking a quote in the search, holds it (`held`) while the music goes on. Next lets it go. By hand there is no slow fade, and the title cards are skipped.
- Sizes: `--foot` is the room kept for name and buttons, `--room` the room for the words. FitText measures the real ink of every line in its own font, so a g or p never touches the next line. The windows (Dialog.tsx) take at most 74% of the height on touch screens.
- Auto (lib/journey.ts, `auto`) is the start: random quotes from all topics, but each next one shares a topic with the last, so it still leads on. No name twice close together.
- Topics (`topics` in lib/journey.ts, field `k` in data/quotes.json): the row at the bottom. A topic plays only its quotes and goes round until another is picked.
- Quotes: only of players and coaches (`r: "coach"`; no casters, staff, owners or team accounts), only real ones, word for word from the source (u). Many come from the title of the article. `fan: true` = from a community page, nobody confirmed it. Check with `node scripts/check-motivation.mjs`.
- Every visit begins silent (mohammed's rule since 2026-12-27: no jump scare). The words and lights move at once; the music starts with "Turn on music" in the top bar, the speaker, M, the volume slider, or by picking a song. It fades in over 10 s (RISE in lib/mix.ts). The first song is fetched and decoded before (`warm`, not on slow lines), so it is there at once. A page cannot read or notice the volume buttons or the mute switch of a device: touch screens say "Turn your volume up" for 6 s after the music starts, and play at full volume.
- Every visit is different: this device remembers the shown quotes and title cards (`remember` in lib/journey.ts, zxfps.shown.v1) and the heard songs (zxfps.heard.v1 in lib/mix.ts). New quotes come first, then the ones from longest ago; the music goes on after the last heard song of the list.
- Home: HypeShow.tsx (five fixed quotes, server) and HypeStage.tsx (they take turns). public/hype = photos of the sea in Arena.tsx, public/menu/motivation.webp = the picture in the menu. PHOTOS in lib/journey.ts switches the player photos off on Home and on the page.
- Player voices (32 quotes with `v: [video, from, to]`): "Hear" (H) opens that second on YouTube in a new tab. The YouTube player was taken out on 2026-12-26 (mohammed's choice): it showed other videos, stopped the music and loaded slowly, and YouTube's rules forbid covering it. For voices on the page itself we need recordings we may host.
- Every section has its own letters (lib/voices.ts, loaded with this page only) and 4 or 5 ways the words come in (`moves`, `data-m` in globals.css); one quote after the other takes the next way. Some move letter by letter: keep their shadow small, a phone pays for every letter. The next quote is built 1.3 s after the page turned, so the turn itself stays smooth.
- Every section has its own moment in the sky or the water (EFFECTS in lib/flight.ts): dedication one drop, discipline five drops in time, confidence rays, trash talk lightning (one flash), mentality a mirror, pressure a ring that closes and bursts, teamwork drops that meet, never give up a great wave, after a loss rain, responsibility steps towards you, stay humble the lights bow. It plays when the section changes, for less than 5 s.
- Songs: 131 of our own (data/music.json, CC BY, cut to whole bars, they blend on the beat). `set` = the mood they play in, `net` = only in their styles; `st` = styles.
- The big library is Audius (lib/audius.ts): 19 styles, the search, and more songs under our own in Game on, On the road and Rest (`moodStyles`). The list loads on while you scroll. It is asked when the songs window opens. Commercial use is allowed under its Open Music License: artist named, link to the song, their privacy policy and API terms shown, nothing kept after the visit. `fine()` leaves out remixes, covers, type beats, AI, non-commercial and locked songs. Uploaders vouch for their songs themselves, so a wrong one can slip in. We don't know where their beat is, so they fade instead of blending. The free key (mohammed's, 500,000 calls a month) is in lib/audius.ts; it is a public id, not a secret. connect-src in next.config.ts names its three hosts; if songs stop loading, look there first.
- Own playlists (lib/embeds.ts): Spotify, Apple Music and YouTube links, only in their own players. Their rules forbid mixing, and we can't reach their sound: no blending, no picture on the beat, M can't mute Spotify or Apple. Without a login they play previews. frame-src in next.config.ts and the privacy page name them.
- PUBG Mobile quotes from the Instagram page outofcontextnewspm (read by eye, words only, credited, `fan: true`). Many are translations.
- Music (lib/mix.ts, arithmetic in lib/mixPlan.ts): two decks in WebAudio, outside React. It fades out when somebody leaves the page and goes on when they come back. Songs within 7% tempo are blended over 8 bars on the beat with a bass swap; others get an echo break (or a soft fade for Rest). A late download makes the playing song go round, never a gap. New songs: cut to whole bars, start exactly on a first beat, same loudness, CC BY only (blending is a change, so no ND), credit in data/music.json. A changed file needs a new folder name (public/music/v2), v1 is cached for a year.
- Own songs stay in IndexedDB "zxfps.music" (lib/songs.ts, lib/ownSongs.ts) and are never uploaded.
- Photos (data/faces.json, public/faces): Wikimedia Commons, CC BY, shown whole on a "screen", never cut out into another scene. The licence does not cover the players' own rights: set `PHOTOS = false` in lib/journey.ts before ads or a subscription. The songs may be used on a paid site, with the credits; most can get an automatic claim in a video or stream.
- shortcut: a phone that is locked may stop the music (WebAudio); an <audio> element would be needed for that.
