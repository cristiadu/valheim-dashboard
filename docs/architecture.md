# How the dashboard works

The dashboard runs on the Valheim server PC. It reads the server's `logs.txt` and shows friends what
happens in the game, live, in their browser.

```mermaid
flowchart LR
  subgraph pc[Server PC]
    game[Valheim server] -->|writes| log[logs.txt]
    plugin[Event log plugin] -->|adds game event lines| log
    log --> dash[Dashboard]
    plugin -->|copies each run, even while the dashboard is off| hist[log-history folder]
    hist -->|read on start| dash
    game -->|saves| save[World save]
    save -->|bosses defeated| dash
    zrok[zrok] -->|forwards| dash
  end
  friends[Friends' browsers] -->|shared link and password| zrok
```

## Parts

| Folder | What it is |
| --- | --- |
| `packages/valheim-log` | Turns log lines into game events and player sessions. No files, no network. |
| `apps/dashboard` | SvelteKit app on Node. Follows `logs.txt` and serves the page. |
| `plugins/event-log` | BepInEx plugin on the server only. Logs what the game does not. Friends install nothing. |
| `scripts` | On Windows, run the dashboard, share it through zrok, and keep the dashboard and the event log plugin in sync with `main`. |
| `docs/log-events.md` | Every log line the dashboard reads, with its regex. |

## Reading a log line

```mermaid
flowchart LR
  line["10/29/2026 02:43:13: Got character ZDOID from Ragnar : 549297305:1"] --> read[readLine]
  read -->|no timestamp| skip[Skipped]
  read -->|server time to UTC| event[Event: characterSpawned]
  event --> sessions[applyEvent]
  sessions --> players[Player sessions]
```

Server times are local (UTC−7 on this PC) and are stored as UTC. One Steam ID is one player.

## Showing times

```mermaid
flowchart LR
  utc["Stored time: 2026-11-01T02:30Z"] --> zone[Viewer's browser time zone]
  zone --> la["Los Angeles: Oct 31 19:30"]
  zone --> sp["São Paulo: Oct 31 23:30"]
```

Every time on the dashboard is shown in the time zone of the browser looking at it. Each time uses the offset its zone had on that day, so times stay right after daylight saving changes.

## Following logs.txt

```mermaid
sequenceDiagram
  participant T as Log reader
  participant L as logs.txt
  participant S as Server state
  loop every 2 s
    T->>L: Read new bytes only
    L-->>T: New lines
    T->>S: Each line
  end
  Note over T,L: File got shorter: the server restarted
  T->>S: End the run, close open sessions
```

A new server can start while the old one is still shutting down. The old one then writes its last lines at its old
position, which stretches `logs.txt` to the old length with empty bytes, and the new run writes over them. The file
never grows, so the reader and the event log plugin read up to the first empty byte, not to the end of the file.

| A run ends as | When |
| --- | --- |
| `stopped` | The log has a clean stop line. |
| `crashed` | A new `logs.txt` started without a clean stop. |

## Starting the dashboard

```mermaid
flowchart TD
  start[Dashboard starts] --> past[Read each run in log-history, oldest first]
  past --> skip{Same run as logs.txt?}
  skip -->|yes| live[Skip it]
  skip -->|no| state[Add it to the server state]
  live --> follow[Read logs.txt and keep following it]
  state --> follow
```

The server overwrites `logs.txt` on each start, so `log-history` keeps every run. The event log plugin writes
the copies every 5 seconds and when the server stops, so a run is kept even when the dashboard was not running.
Copies are named by the run's first line, for example `20261030-154346.txt`. The dashboard only reads them: every
run it has not read yet comes in when it starts.

## Live updates to the page

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as /api/stream
  participant S as Server state
  B->>A: Open the stream
  A-->>B: Whole snapshot
  S-->>A: New lines arrived
  A-->>B: Only what changed
  A-->>B: Keep-alive every 25 s
```

A snapshot is everything the page shows, as JSON. `/api/status` returns the same snapshot once.

The browser applies each change to its last snapshot. The stream and the pages are sent gzip-compressed,
and a tab change reuses the snapshot the page already has.

| A change says | Example |
| --- | --- |
| A new value | `day` went from 11 to 12 |
| A list lost items at the front and got new ones at the end | the oldest event dropped, one new death added |
| An object's keys changed, are new, or are gone | Ragnar moved on the map |

## Sharing with friends

The dashboard listens only on the server PC (`127.0.0.1`). zrok connects out from the PC and passes the
shared link's requests in, so no router port is open.
The link keeps its name, such as `https://cotil-longhouse.shares.zrok.io`. The first time, zrok shows the friend a
notice page with a button to go on.

```mermaid
sequenceDiagram
  participant F as Friend's browser
  participant Z as zrok
  participant D as Dashboard
  F->>Z: https://cotil-longhouse.shares.zrok.io
  Z->>D: Same request and host, with X-Forwarded-For
  D-->>F: No cookie: go to /password
  F->>D: Types the password (through zrok)
  D-->>F: Cookie, then back to the page they wanted
  F->>D: Page and live stream, with the cookie
```

| A request | Gets |
| --- | --- |
| Made on the PC (host `localhost` or `127.0.0.1`, no `X-Forwarded-For`), such as `/api/status` for the updater | Served, no password |
| Through zrok with the cookie | Served |
| Through zrok without it | Sent to `/password`; `/api/*` answers `401` |
| Through zrok when no password is set | Turned away (`403`) |

The password is the Valheim server's own, which the start script reads from `-password` in
`start_headless_server.bat`. The cookie (`dashboard_pass`) lasts 30 days. It holds a hash made from the password, so changing the
password sends everyone back to the password page. A wrong password waits 1 second before the answer, so
guessing is slow.

## Bosses defeated

```mermaid
flowchart LR
  log["logs.txt: Global key set: defeated_eikthyr"] --> bosses[Bosses defeated]
  save["worlds_local\Cotil\_main.1561.db2"] -->|on start and after each save| bosses
  bosses --> server[Server tab]
```

A boss defeat sets a global key, such as `defeated_eikthyr`, which the world save keeps. The log only has
defeats since the plugin was installed, so the dashboard also reads the keys from the newest save. A defeat
from the save shows on the Server tab, but has no Saga line, since its time is not known.

The Server tab lists only bosses someone has defeated or summoned. A boss nobody has met stays hidden, so
the page gives nothing away.

## Admins

The game decides who is an admin from `adminlist.txt`, in the folder the server saves to (`-savedir`, the same
folder as `logs.txt`). It holds one platform ID per line, such as `Steam_76561198000000001`; a line starting with
`//` is a comment. An admin can use the game's console commands, such as kick and ban. The game checks the list when a
player connects, so a change reaches a player the next time they join.

```mermaid
flowchart LR
  history["Player history and sessions in the log"] --> known[Players the server has seen]
  known -->|only these can be added| api["/api/admins"]
  list["adminlist.txt"] <-->|read, add a line, remove a line| api
  api --> panel[Admins panel on the Server tab]
```

| Rule | Why |
| --- | --- |
| Only a player the log has shown, in the server's player history or a session, can be added | Nobody who never joined can be made an admin, and nothing but a real ID reaches the file |
| Only the owner can add or remove: a request on the server PC, or the owner typed the password in `owner.txt` (a cookie) and comes from the IP in `owner.txt` | A friend with the server password can read the list but can't make themselves an admin |
| The owner's address is the last public `X-Forwarded-For` entry. zrok sends `visitor, inside-address`, so private addresses at the end are skipped | A visitor can't claim the owner's address by sending their own header first, since theirs comes before the tunnel's entries |
| A change must be JSON from the dashboard's own address | A web page on another site can't change the list through the browser |
| Comments and other lines stay as they are | The dashboard only adds or removes ID lines |

## World settings

The dedicated server reads its world options from the launch line in `start_headless_server.bat`: `-preset`, `-modifier` and `-setkey`. It reads them only when it starts. There is no day-only option.

```mermaid
flowchart LR
  panel[World settings on the Server tab] --> api["/api/world-settings"]
  api -->|rewrites the launch line| bat["start_headless_server.bat"]
  api -->|nobody online| restart[Stop with Ctrl+C, then start]
  api -->|someone online| wait["settings-restart.txt"]
  wait -->|later, nobody online| restart
```

| Rule | Why |
| --- | --- |
| Only the owner can save | A friend can see the options but cannot change the world |
| The preset is written before the modifiers | A preset overwrites modifiers that come before it |
| Name, password, world, port and unknown flags stay as they are | The dashboard only replaces the preset, the five sliders and the four keys |
| A running server restarts only when nobody is online, and a stopped server stays stopped | The new options apply on the next start without dropping players, and stopping by hand is left alone |
| The restart uses the start script's Ctrl+C | The server saves the world before it exits |

## Tabs

| Tab | Shows | Data from |
| --- | --- | --- |
| Hall | World facts (day, bosses, areas, land), who is online with their health, the day wheel, the latest events, and what each player did in the last 24 hours | Snapshot |
| Vikings | Each player now: when they were online, health and stamina, their numbers, areas visited, gear laid out like a character sheet, and what is probably in their bag | Snapshot |
| Saga | Every game event and chat, with filters, 25 at a time | Snapshot |
| Map | Land each player walked, chests with what they hold, who is where, last deaths | Snapshot |
| Recipes | Crafting plans and what is still missing, where to find it, and what the chests can make. Tools, crafting stations, building pieces, materials, and gear and food are separate lists. Only a recipe whose materials someone has found is offered | The viewer's browser, and chests and found items from the snapshot |
| Server | Up or down, the world and in-game day, bosses met, uptime in the last 24 hours, saves and backups 5 at a time, warnings 10 at a time: crashes, lost Steam or crossplay connections, joins turned away (with who and why) and low disk, the world settings and the admins | Snapshot, `/api/world-settings` for the launch options, and `/api/admins` for the admins |

Long lists show one page at a time, through one shared pager:

| List | Per page | Buttons |
| --- | --- | --- |
| Saga events | 25 | Newer, Older |
| Server warnings | 10 | Newer, Older |
| Saves, backups | 5 | Newer, Older |
| Map chests, everything stored | 10 | Previous, Next |

Page one shows new things as they arrive. A list that shrinks keeps its last page in view. Changing the Saga filter or the stored items search goes back to page one.

Recipe plans are saved in each viewer's browser (`localStorage`). The server stores nothing for them. Chest items are matched to recipe items through `itemName`, so `RoundLog` counts as `Core wood`. Only chests someone has found count. Every list uses that same match: wood in a chest counts toward a wood wall, a plan for wood, a workbench, and a hammer.

The plan lists are separate. Tools are the handheld ones, such as an axe. Crafting tools are the stations, such as the workbench and the forge. Building is the floors, walls and other pieces. Materials are wood, stone, bronze and the other gathered or smelted items; weapons, armor, food and ships stay in their own list. A gathered material such as wood lists where it comes from, for example a beech gives 22 wood. Bronze lists the copper and tin it takes. A plan tracks how many you want against how many you have set aside, and still shows what the chests and bags hold. Holding a material does not count as crafting it.

Each missing plan item lists where to find it: every found chest and every guessed bag that holds some, most first.
A chest links to the Map with that chest open (`/map?chest=1:42`).

```mermaid
flowchart LR
  Chests[Found chests] --> Places[Places per item]
  Bags[Guessed bags] --> Places
  Places --> Plan[Missing plan item]
  Plan -- tap a chest --> Map[Map with the chest open]
```

Recipes can also count one character's bag, and Vikings shows it. The server never gets a player's inventory, so the bag is a guess
kept in the snapshot:

```mermaid
flowchart LR
  in["Picked up, taken from a chest, tombstone emptied, gear worn"] --> bag[Bag per character]
  bag --> out["Dropped, stored, smelted or burnt in a smelter, cooked, put in a fermenter, eaten, shot, burnt in a fire, hung on a stand, built with, planted, crafted with"]
  death["Tombstone made"] -->|empties, takes off worn gear| bag
```

Building and planting take out what the piece costs, from `piece-costs.txt` (`wood_floor Wood x2`). Crafting takes
out what the recipe costs, from `craft-costs.txt` (`ArrowWood 1 20 Wood x8`). The plugin writes both next to
`logs.txt` on each start. A craft is only seen once the made item reaches a chest, so the guess can be off. Gear
worn now always stays in the bag.

When something leaves the bag, or is first seen worn, and the bag never had it, it was crafted where the server
couldn't see. If it has a recipe, one craft's cost comes out and what it made goes in, so shooting 2 fire arrows
from an empty bag takes 8 wood, 8 resin and 2 feathers and leaves 18 arrows. Storing is different: a player who
stores what they made puts the whole pile in the chest, so nothing of it stays in the bag. A `Made` line that
comes later for those same items doesn't pay again. Plugins before 3.0.0 also counted a crafted item dropped on the
ground as made, so a `Made` line within 5 seconds of the crafter dropping as many of that item is the drop, and is
skipped.

A death empties the bag into the tombstone. Gear the player still wears that the tombstone doesn't hold stayed on
them, as in a world that keeps equipment on death, so it stays in the bag. Since plugin 3.0.0 each item taken from a
tombstone has its own `Taken` line, so it goes to whoever took it.

Ammo loaded into a turret, an altar's offering, a saddle put on a tame and bait a fish took come out of the bag too.
Shaping the ground costs what the shape's piece costs, from `piece-costs.txt` (`raise Stone x4`).

A meal takes food out. When the log only says `Ate something`, it is the food the player carries most of,
skipping foods eaten in the last 20 minutes, since a food still in effect can't be eaten again. The line also
says how much the player's max health went up, and the guess takes the first of these that fits:

| The meal added | Food taken | Example |
| --- | --- | --- |
| About what one carried food gives | That food | +24 is a grilled neck tail (25) |
| Less than a food eaten before gives, but at least a fifth of it | That food, eaten again to top it up | +12, 14 minutes after a deer stew (45) |
| What two carried foods give together | Both, eaten one right after the other | +68 is a deer stew (45) and a boar jerky (23) |
| 0 | The mead carried most, since a mead gives no health | +0 with 9 healing meads and 2 stamina meads is a healing mead |
| Something no carried food fits | Nothing: the food is not in the guess | |

Each `Fueled` line takes out one of what that fire burns. Both lists come
from the plugin: `foods.txt` (`CookedMeat 30`, with the health each food gives, and `MeadHealthMinor 0` for a mead) and `fire-fuels.txt`
(`piece_groundtorch_wood Resin`). Each `Shot` line takes out one arrow or bolt. Wood arrows look the
same in flight as some other arrows, so their line names each kind it may be: the one in the shooter's bag is
taken. Coal put in a smelter comes out through its `Smelting` line.

Items on the ground have an ID, the game's object ID. The same ID is on the drop and the pickup, so an item
counts once however often it is seen:

```mermaid
flowchart LR
  drop["Dropped: Wood x20 by Ragnar (item 52731986:1420)"] -->|takes 20 out| ragnar[Ragnar's bag]
  pick["Picked up again: Wood x20 by Bjorn (item 52731986:1420)"] -->|puts 20 in, once per ID| bjorn[Bjorn's bag]
```

Stacked items such as wood have no ID of their own in the game, only a kind and a count, so the bag counts them
that way. IDs are never shown.

Every player's bag has the game's 8 by 4 grid, 32 slots, and worn gear takes a slot there too, as in the game.
Megingjord adds carry weight, not slots. Items fill slots in stacks of the size the game gives each one:

```mermaid
flowchart LR
  game[Game's item list] -->|on start| file["item-stacks.txt next to logs.txt: Wood 50"]
  file --> stacks[Most per slot]
  bag[Bag guess: Wood 120] --> slots["Slots: Wood 50, Wood 50, Wood 20"]
  stacks --> slots
```

The guess never needs more than 32 slots. When it would, one slot at a time is taken from the stackable material
filling the most slots, as a big pile most likely went into crafting the server did not see. Gear and tools go only
when no material is left, and what a player wears now never does. For an hour after a player empties their
tombstone, what it held is exact, so guessed items go first and the tombstone's items only once none are left.

```mermaid
flowchart LR
  full["Bag guess needs 33 slots: Wood 130, Honey 20, ..."] -->|biggest pile loses its part-filled slot| fit["Wood 100, Honey 20, ...: 32 slots"]
```

The plugin logs everything a player wears, holds or carries on the back whenever it changes (`Wearing:`). The
Vikings character sheet puts each of those pieces in its slot, at the newest level seen in the gear lines, and
marks them in the bag. Pieces with no slot of their own, such as a torch or the hammer, show under "Also in
hand". Until a character's first `Wearing:` line, the newest piece seen of each slot stands in.

```mermaid
flowchart LR
  wiki[Valheim wiki] -->|on start: named items; later: any item a page asks for| icons["item-icons folder next to logs.txt"]
  game[Game sprites] -->|when the wiki has no file| icons
  icons -->|/icons/flint-spear.png| pages[Every tab with item icons]
```

Each Vikings card also shows health, max health, stamina and eitr. The game keeps these on the player's world
object, so the plugin's world scan sees them. It rewrites a small file whenever a number changes:

```mermaid
flowchart LR
  scan[World scan, every 5 s] -->|only when a number changed| file["player-vitals.txt next to logs.txt: Ragnar 45 110 60 0"]
  file -->|file changed| snap[Snapshot: health 45 of 110, stamina 60, eitr 0]
  snap --> card[Vikings card]
```

| Number | Meaning |
| --- | --- |
| Health | Health now, and the most it can be with the food eaten, shown as a bar |
| Stamina | Stamina now. The server never gets the max, so it shows as a number |
| Eitr | Eitr now, shown only once it is above 0 |

The file only lists players online. Players who left keep the numbers from when they were last seen, until the
dashboard restarts. Skill levels never reach the server, so Vikings cannot show them.

Icons for every recipe item and named piece of gear download on start. Any other item, such as one only
`item-stacks.txt` lists, downloads the first time a page shows it. An item with no icon is asked about
once per run; when the source can't be reached, the next view asks again. Pieces and items the wiki has
not uploaded, such as a 67° wall or a scalewood wall, use the game's own sprite. Those files are the icons
read out of Valheim 1.0.21.

The wiki's file names don't always match the game's names, so each item tries a few spellings:

| Game name | Tried on the wiki |
| --- | --- |
| Deer hide | `Deer_hide.png`, `Deer_Hide.png` |
| Wooden Mace | `Wooden_Mace.png`, `Wooden_mace.png` |
| Mead Base: Tasty | `Mead_Base_-_Tasty.png`, `Mead_base_-_tasty.png` |

## Where a number comes from

```mermaid
flowchart LR
  line["Creature killed: Troll level 1 by Ragnar"] --> reader[Log reader]
  reader --> count[Kills: 12]
  reader --> kept["Lines kept behind kills:Ragnar"]
  count --> card[Vikings card]
  kept -->|click the number| popup[List of log lines]
```

Each line that changes a number or an item on Vikings is kept with it, so a click shows the lines behind it,
newest first. Only the latest 50 lines per number are kept, but all of them are counted.

| Kept for | Lines |
| --- | --- |
| Time played, visits | Joins and leaves |
| Deaths | The game's death line and the plugin's death details |
| Kills, most killed | Creature killed |
| An area | Area entered |
| A piece of gear | Gear first seen, at each level, and each change to what is worn |
| Pieces built, items gathered and the other activity numbers | Each plugin line of that activity |

Each Saga and Hall event keeps its lines too: a game event, chat message or ping has its own line, a death
has the game's line and the plugin's details, a join or leave has its line from the table above, and a
stretch of building, kills or items keeps its latest 50 lines. Every line in the list shows the rune, color
and label of its Saga kind.

The server numbers on Server and the Hall keep their lines the same way:

| Number | Lines |
| --- | --- |
| World, up for, status | World loaded and clean stops |
| In-game day | New day and night skipped |
| Last save, each save | Save finished |
| Each backup | Backup created |
| Disk free, low disk warning | Free disk space |
| Steam, lost Steam warning | Steam connected or lost |
| A boss defeated | The defeat's global key. A boss read only from the world save has none. |
| Last log line | The newest line |
| Crash warning | The last line before the crash |
| Hall summary | Joins and leaves, deaths, raids and pieces built in the last 24 hours |
| Hall world facts | New days, boss defeats and areas entered |
| What everyone did | Each player's deaths, kills and activity stretches in the last 24 hours |

## Event log plugin

The game logs joins, deaths and saves, but not building, chat or boss progress. The plugin watches what
already passes through the server and writes a line for each event.

```mermaid
flowchart LR
  world[Server world objects] -->|scan every 5 s| scan[World scan]
  calls[Calls players send through the server] --> rpc[Chat reader]
  keys[Global keys and raids] --> hooks[Game hooks]
  scan -->|"Piece built: wood_floor_1x1 by Ragnar"| log[logs.txt]
  rpc -->|"Chat: Ragnar shouted: Troll!"| log
  hooks -->|"Global key set: defeated_eikthyr"| log
  bep[BepInEx messages] --> log
```

| Source | What it finds |
| --- | --- |
| World scan | New objects (pieces, plants, summoned bosses), the health of each summoned boss and its death with the time since the summon, items put into smelters, food put on cooking stations, mead bases put into fermenters, who takes the helm of each ship, who rides each tame, saddles, who each tame follows, who pulls each cart, fuel put on fires, pieces repaired, maps shared on map tables, items put on armor stands, beds claimed, portal names, wards turned on or off, who has access to each ward, the in-game day, each player's position, area, portal trips, death, PvP, bed, gear, health, stamina and eitr, what each chest, cart, ship and new tombstone holds, items players made or upgraded (each crafted item keeps its maker's name and level), tames, signs, item stands, chests and harvested plants, and objects destroyed, such as creatures with every player who hit them, trees cut down, rocks mined out, items picked up and emptied tombstones |
| Calls through the server | Chat and map pings, which the server passes from one player to the others, creature attack moves, to say what a player was fighting when they died, each player starting to eat or using a forsaken power, each player's weapon hits on creatures (a swing followed by its damage call or damage number), dodge rolls, jumps and staggers, counted per minute, each vegvisir or rune stone read, and who asked to harvest a plant, hit a tree or rock, fill a smelter or fermenter, name a portal, saddle a tame, fuel a fire, repair a piece, share a map or pull an obliterator's lever, and each lever pull |
| Every frame | For each online player: food shown in their hand, which only happens while they eat or drink and lasts about a second, the crafting station kind they opened, each emote, and a health that fell very low and came back, which is a close call |
| Game hooks | Global keys, such as a boss defeat, and the end of a raid |

Each line names a player only when the game data says who did it.

The server sends its own log only to `logs.txt`, so the plugin also shows each event line in the server's
console window, for example `[Info   :Game event] Chat: Ragnar shouted: Troll!`. Only `logs.txt` feeds the
dashboard. The plugin turns off click-to-select in that window: a selection pauses writes to the window, which
would freeze the server.

On the dashboard, plugin lines become:

| Kept as | Lines | Shown as |
| --- | --- | --- |
| Activities | Pieces built or destroyed, kills, items gathered, chests, planting, eating, smelting, cooking, brewing, steering ships, crafting station visits, emotes, items made or upgraded, rides, forsaken powers, carts pulled, fires fueled, repairs, items obliterated, trees and rocks, items dropped, items picked up that another player dropped, food cooked or burnt, meads tapped, weapon hits landed, dodge rolls, times staggered, and jumps as a total only | One Saga line per player and kind, until a 10 minute pause, naming every thing, and a running total per player and kind for the Vikings numbers |
| Story events | Deaths, bosses, raids, portals, tames, signs, item stands, tombstones, beds claimed, portals named, wards turned on or off, stones read, saddles, tames following, ward access, maps shared, mead ready | One Saga line each |
| News only | Areas, gear, places found, global keys | A Saga line for a first visit or a dungeon trip, new gear, a trader, altar, crypt or other notable place a player finds for the first time, or a boss defeat |
| Stats | Areas, kills, the day, boss keys | Where each player is now and their kills, areas and gear on Vikings, the day and bosses on Server |
| Chat | Chat and pings | The Saga's "Chat and signs" filter, kept apart so it never pushes out events |
| Map | Positions, chests, tombstones | Explored squares, chests and last deaths on Map, and the land each player explored on Vikings |

### Gathering

```mermaid
flowchart LR
  tree[Tree falls, drops Wood] --> first["Picked up: Wood x1 by Ragnar"] --> gathered[Gathered]
  first --> chest[Stored and taken from chests] --> notgathered[Not gathered again]
  first --> drop[Dropped on the ground] --> again["Picked up again: Wood x1 by Ragnar"] --> notgathered
  drop --> dropped[Dropped, for Ragnar]
  again -->|by another player| received["Picked up items that Ragnar dropped"]
```

An item counts as gathered only the first time anyone picks it up. Harvest lines are not counted, since the
player then picks up what the plant drops, which is already counted.

### Map

```mermaid
flowchart LR
  pos["Position: Ragnar 120 -340"] --> square["Square 3,-11 explored by Ragnar"]
  chest["Chest: 5273:1203 piece_chest_wood at 118 -336 ... holds Wood x20"] --> chests[Chest by ID]
  removed["Chest removed: 5273:1203"] --> chests
  label["Chest label: 5273:1203 Ores"] --> chests
  tomb["Tombstone: Ragnar at 410 -77 holds ..."] --> death[Ragnar's last death]
  levi["Leviathan: 5273:4410 at -1520 2210"] --> leviathans[Leviathan by ID]
  gone["Leviathan gone: 5273:4410"] --> leviathans
  terrain["terrain-Cotil.txt, once per world"] --> land[Terrain color of each explored square]
  table["map-table-Cotil.txt, when a map table changes"] --> explored[Squares the map tables show]
```

A position marks its whole 32 m square as explored. So does every square any map table shows as explored, which
covers land players added to a table while nothing was logging. Chest IDs last until the server stops, and every run lists
all chests again, so a new run starts the chest list over. A chest keeps its builder when a later line doesn't
know it. The plugin writes the terrain file once per world
from the game's own world generator, and the map colors only squares someone walked.
Nothing nobody has seen shows: a chest or Leviathan appears only on a square someone walked.
The map uses the game's own coordinates: `x` east and `z` north of the world's center, the same numbers the
game's `pos` command prints. The world is a circle 10,500 m from the center to its edge, which the terrain file
covers in full. The map opens on the explored land, drawn to the world's true scale, and zooming out goes as far as
the whole world, so you can see where the explored land sits in it.

| Map part | What it shows |
| --- | --- |
| Dashed ring | Edge of the world, 10,500 m from the center |
| Scale bar | A plain distance, such as 500 m, at the current zoom |
| Spot under the pointer | Game `x` and `z`, and how far it is from the center |
| Chest, world chest, cart, ship | Each with its own drawing |
| Line and dot from a chest | The chest was set beside its neighbors, and the dot is where it really stands |

A sign put right against a chest names it, for example `Ores`: the plugin finds signs within 1.25 m of a chest,
and each sign names only its closest chest. The map then calls the chest by that name everywhere, with the chest's
kind beside it.

```mermaid
flowchart LR
  sign["Sign 'Ores', 0.5 m from chest A, 1.6 m from chest B"] --> a[Chest A is called Ores]
  sign -.->|too far| b[Chest B keeps its name, Wood chest]
```

Every chest has its own mark. Marks are small zoomed out and grow as the map zooms in. Once the view
is no wider than the explored land, chests that would cover each other sit side by side. Pointing at a chest shows a box with its name or sign, who built it and how many slots are full. Tapping one opens it as the
game's slot grid, and pointing at a slot shows the item's name and count. Item names and icons come from the item's prefab, through
`GEAR_NAMES` and `ITEM_NAMES`, or the prefab split into words. An item the wiki has no icon
for shows a plain sack.

BepInEx's own log file is turned off, so its messages land in
`logs.txt` too. Every line is listed in [log-events.md](log-events.md).

## Start script

`start-valheim.ps1`, started by hand with `start-valheim.cmd`, opens the dashboard and the zrok link when
they are not already running, then keeps both the dashboard and the event log plugin in sync with `main`.
A second updater exits. It does not start the game server except to load a new plugin.

| Window | Loop |
| --- | --- |
| Dashboard | Build if there is none, run node, wait 5 s after it stops, run it again |
| Link | Delete a leftover share on the link's name, run zrok, wait 30 s after it stops, run it again |
| Updater | Check `main`, wait 5 minutes, again |

A share zrok had when the PC shut down keeps the link's name, and zrok refuses a new share on that name. With
no other zrok running, that share is stale, so the Link window deletes it first.

```mermaid
flowchart TD
  run[Every 5 minutes] --> branch{Checkout on main, nothing uncommitted?}
  branch -->|no| skip[Skip and log why]
  branch -->|yes| url{Token in the origin URL?}
  url -->|yes| skip
  url -->|no| fetch[git fetch]
  fetch --> ci{CI passed on the newest main commit?}
  ci -->|yes| pull[Fast-forward to it]
  ci -->|no| stay[Stay on the current commit]
  pull --> dash{Dashboard inputs changed since the running build?}
  stay --> dash
  dash -->|no| build[pnpm install and build, stop node] --> loop[Dashboard window starts node again]
  dash -->|yes| plugin
  loop --> plugin{Plugin files changed since the installed plugin?}
  plugin -->|no| done[Done]
  plugin -->|yes| online{Anyone online?}
  online -->|yes or dashboard not answering| wait[Wait for the next run]
  online -->|no| stop[Build the plugin, Ctrl+C the game server, copy the DLL, start the server]
  stop --> done
```

| Step | How |
| --- | --- |
| Who is online | Sessions without an end in `/api/status` on the dashboard. |
| Stopping the game server | Ctrl+C sent to its console, as in its window. The game saves the world and exits. That send runs in its own PowerShell, because attaching to the server's console detaches from this one. |
| Starting the game server | `start_headless_server.bat` in its own console window, in the foreground. A server that was already stopped stays stopped. |
| Dashboard inputs | `apps/dashboard/`, `packages/valheim-log/`, `package.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml` in the commit's diff. Any other commit leaves the dashboard running as it is. |
| Remembering what is installed | `updater-state.json` keeps the commit of the running dashboard and of the installed plugin. A step that fails or waits runs again on the next pass. |

The first run builds the dashboard once and takes the installed plugin as current.

### What it trusts

Whatever reaches `main` runs on the server PC as its Windows user: the dashboard build, the plugin build and
the plugin inside the game server. These keep that to reviewed code.

| Guard | What it stops |
| --- | --- |
| CI check | A commit runs only after the `ci` job passed on GitHub, read from GitHub's public check-runs API. |
| Fast-forward only | A rewritten `main` stops updates instead of being followed. |
| Installed pnpm | Builds use the pnpm `start-valheim.cmd` installed, and stop if `package.json` asks for another version. Nothing downloads pnpm unattended. |
| `--frozen-lockfile` | Installs exactly the lockfile's packages, checked against their hashes. pnpm does not run packages' install scripts. |
| Dependabot cooldown | Upgrades are offered once a version has been out for 7 days. |
| Plain origin URL | A token in the URL could end up in `updater.log`, so the run skips. |
| Commit hashes only | Values from `updater-state.json` reach git only as full commit hashes. |

## Packaged install

`installer/install.ps1`, started with `installer/install.cmd`, is a separate setup from `scripts/start-valheim.ps1`.
The dedicated server stays in its Steam folder. The event log plugin is copied to
`BepInEx\plugins\ValheimDashboard.EventLog.dll` in that folder, which is where the dedicated server loads it.
The world is not in the GitHub package. The setup window asks for a zip of the Valheim server folder. That zip
is unpacked to `C:\Valheim Server` with the same files and structure, and the start file is pointed at the world
in it. The dashboard program is installed under `%LOCALAPPDATA%\Valheim Dashboard`, and a desktop shortcut runs
`run.cmd` there. Double-clicking `Valheim Dashboard Setup` asks Windows for administrator permission. The
setup window asks for a link name. The host's zrok account token is a file named `zrok-token.txt` in the
private server-folder zip, not in the GitHub package. Setup enables that token and deletes the file from
`C:\Valheim Server`. The shortcut shares `https://<name>.shares.zrok.io`.

```mermaid
flowchart TD
  ci[CI on main] --> release[GitHub release packages]
  worldzip[Server folder zip] --> install[install.cmd]
  release --> install
  install --> plugin["BepInEx\\plugins on the dedicated server"]
  install --> saves["C:\\Valheim Server"]
  install --> shortcut[Desktop shortcut]
  shortcut --> run[run.cmd]
  run --> server[The dedicated server]
  run --> dash["Dashboard on 127.0.0.1:3000"]
  run --> zrok[zrok share]
  release --> dash
  release --> plugin
```

The dashboard listens only on this PC. Friends open the zrok link reserved at setup. The account token comes from
myzrok.io in the private server zip. zrok stores it, and the installer deletes `zrok-token.txt` after enabling.

The shortcut checks the latest public release every 5 minutes. `dashboard.zip` and `event-log.zip` are the packages.
A changed dashboard package replaces the dashboard files and restarts it. A changed plugin package is copied in when
nobody is online, using the same Ctrl+C stop as the start script. The release is public, so the check uses no token.
`SHA256SUMS.txt` in the release is the hash each package must match before it is unpacked.

## Files on the server PC

Every log lives in `C:\Valheim Server`.

| File | Written by |
| --- | --- |
| `logs.txt` | The Valheim server, the event log plugin and BepInEx |
| `log-history\*.txt` | The event log plugin, one file per server run |
| `dashboard.log` | The Dashboard window, with the dashboard's output: starts, errors and one line per page or API request (`time method path status duration from=<X-Forwarded-For> [owner=<why>]`; files, icons and the live stream are left out, and cookies, passwords and bodies are never written) |
| `updater.log` | The Updater window: what it updated, skipped or is waiting for |
| `updater-state.json` | The Updater window: commits of the running dashboard and the installed plugin |
| `zrok.log` | zrok's output while it shares the link |
| `terrain-<world>.txt` | The event log plugin, once per world: the land type of every 32 m square |
| `map-table-<world>.txt` | The event log plugin, whenever a map table changes: every 32 m square any table shows as explored, and its pins |
| `item-stacks.txt` | The event log plugin, once per start: the most of each item one slot holds |
| `piece-costs.txt` | The event log plugin, once per start: what building each piece takes |
| `craft-costs.txt` | The event log plugin, once per start: what crafting or upgrading each item takes |
| `foods.txt` | The event log plugin, once per start: every item a player can eat or drink, with the health it gives (0 for a mead) |
| `fire-fuels.txt` | The event log plugin, once per start: the item each fire burns |
| `game-names.txt` | The event log plugin, once per start: the English name the game shows for each item, piece, creature and raid. Every name on the page uses it first, so `AtgeirIron` reads `Iron atgeir` and `army_theelder` reads `The ground is shaking` |
| `player-vitals.txt` | The event log plugin, when a number changes: health, max health, stamina and eitr of each player online |

The dashboard also reads the world save, `worlds_local\Cotil\_main.<save number>.db2`, and never writes to it.

## CI

```mermaid
flowchart LR
  pr[Pull request or push to main] --> install[pnpm install] --> check[pnpm check] --> lint[pnpm lint] --> coverage[pnpm coverage] --> build[pnpm build]
```

`pnpm coverage` runs each project's tests twice, once per kind, and writes what they ran to
`coverage/<kind>/cobertura-coverage.xml` in that project.

| Test kind | What it checks | Files |
| --- | --- | --- |
| Unit | One source file at a time | `*.test.ts` |
| Integration | Several parts together on real files, for example the dashboard following a log folder in a temp folder | `*.integration.test.ts` |

The event log plugin is not measured: it builds only against the game's own files.

`pnpm lint` runs ESLint in each project. Besides the recommended TypeScript and Svelte rules, it rejects
relative imports (use `#/`), `function` declarations, `.then()`, `console` and `if` without braces.

Dependabot opens weekly upgrade PRs for npm packages and GitHub Actions, for versions out for 7 days. The plugin is built on the
server PC, not in CI.
