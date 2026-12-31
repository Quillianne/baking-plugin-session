# Session

A plugin for [BakingCore](https://github.com/Quillianne/BakingCore) that keeps
your matches on your PC and shows your statistics.

![Statistics of an invented history](docs/statistics.png)

Its page is *My matches* in the menu of BakingCore.

- **Session**: wins, losses and averages since you began to play. A new one
  begins after a long pause, or when you ask. Once you play several modes, it also
  shows the numbers of each.
- **History**: every match, with its players and its goals. A wrong result can be
  corrected.
- **Replays**: with the Replays plugin, if you have it, each match finds its replay by
  itself once you save it in the game. One button opens it in the game, another shows its
  analysis. Without a replay, the analysis shows what was seen during the match.
  The matches that miss theirs are listed while the game still has them.
- **Console matches**: those that BakingCore could not follow come from
  [their replays](#from-your-replays).
- **Statistics**: by period, mode and arena.
- **Players**: those you met, with your results with them and against them.
- **Several PCs**: each PC that BakingCore follows has its own settings, to record
  its matches or not, and to say whether you play on it.
- **Settings**: on the page of settings of BakingCore, under “My matches”. This needs
  BakingCore 0.3.0 or later.
- **Overlays**: elements for the Overlay Editor plugin, with the numbers of the
  session, the last results, and [the session around your boost](#around-the-boost).
- **Stream Deck**: with the Stream Deck plugin, keys that show the streak and the
  numbers of the session, and one that begins a new session.

Nothing leaves your PC. The history is in `history.sqlite`, in the folder that
BakingCore gives to the plugin.

## What counts

| Match | In the history | In the numbers |
| --- | --- | --- |
| Online | yes | yes |
| Offline, with bots | yes | if you turn it on |
| Watched as a spectator | yes | no |
| Left before the end, or cut when the game closed | yes | yes, as a loss |
| Cancelled, or cut when BakingCore closed | yes | yes, without a win or a loss |
| Only known from a replay where you play | unless you turn it off | yes, if online |
| Free play, training, replays of others | no | no |
| On a linked PC where you play | if you turn it on | yes |
| On a linked PC where someone else plays | if you turn it on | only if you are in the match |

If you come back to a match that you left, for instance after a disconnection, the loss goes
away and the match gets the result of its end. This works up to an hour after you left.

A match seen by two PCs is recorded once, from the PC where you play.

Your accounts are those of “My accounts”, in the settings of BakingCore. If someone else
played on this PC, remove theirs there: their matches stay in the history, as watched
ones, and count again if you put it back. Before BakingCore 0.2.0-beta.7, this plugin
keeps its own list, in its settings.

BakingCore must be open during the match. If it starts in the middle, earlier
goals are missing from the list, but the score is right.

The game does not give the rank or the MMR, so neither is here.

## From your replays

With the Replays plugin 1.15 or later, the matches that you played without BakingCore are
added from the replays of this PC, such as those of a console that it downloads. Say which
player you are on the page of one of these replays, with “That's me”, and the others follow.

- A match that was followed is not added twice: it stays as it is. When only you can tell
  whether a replay is one of your matches, a question shows at the top of the page.
- A match joins the past session of its time, or makes one. The session under way, its
  streak and the mode that you are playing never change.
- One that you delete does not come back.
- Everything is in the replay: mode, players, goals, demolitions. If an update of the game
  makes it unreadable for a while, only its start is used, and the rest comes later.
- Touches are only known since September 2026. They are zero before.

Matches are added between two matches, never during one. A setting turns this off.

## By mode

Ranked 2v2 and casual 2v2 are two modes, in the same session: going from one to the other
starts nothing again. **Count**, in the settings of each element for overlays, says which
matches it shows:

- **The mode I am playing**, unless you choose otherwise. It changes when a match begins and
  stays until the next one, in the menus and in freeplay too.
- **All modes**.
- One mode, always the same.

The keys of the Stream Deck count all modes.

## Around the boost

![The three themes, with and without the players](docs/boost.png)

“Session around the boost” is an element to show over the game while you play. It goes
around the left of the boost gauge that the game draws: wins, losses, streak, and how many
times you met each player of the match, with you or against you, in your whole history.

- In the editor, drag it to the bottom right corner of the scene, where it snaps. A
  faint gauge shows where the one of the game should be. If yours is larger or smaller,
  resize the element from its top left corner.
- Three themes: Dial, with a mark for each match of the session, Classic and Slant.
- Under **Appearance**, choose it with or without the players. They can also
  show at kickoffs only.
- It hides in the menus, during goal replays and at the end of the match, and when you watch.
- In freeplay and custom training, it shows the session without players, since nobody else
  is there. In the overlay editor, the scene must show it there too: leave the element always
  visible, or choose **Same as in a match** under **In freeplay**.

## For other plugins

The contract is [`baking.session`](contract/session.json), and
[`index.d.ts`](contract/index.d.ts) describes its values. Add
`"uses": { "baking.session": "1.0" }` to `baking.json`, then:

```js
baking.watch("baking.session@1/current", ({ numbers, streak, recent }) => {
  console.log(`${numbers.wins} - ${numbers.losses}`);
});
const { matches } = await baking.call("baking.session@1/matches", { limit: 10 });
```

| Data | |
| --- | --- |
| `current` | The session: numbers, streak and last matches, in all and by playlist |
| `keys` | How the keys of a Stream Deck look |
| `revision` | Changes with the history, to know when to ask again |
| `settings` | What the user chose |
| `pcs` | The PCs that BakingCore follows, and what to do with their matches |

| Function | |
| --- | --- |
| `numbers` | Totals, over all matches or some of them. Scenes can call it |
| `matches`, `match` | The history, and everything about one match |
| `forReplays` | What the Replays plugin needs to find the replay of a match |
| `sessions` | Past sessions |
| `groups` | Totals by playlist, arena, team size or day |
| `players`, `player` | The players met. Scenes can call the second one |
| `startSession` | Begins a new session, from a Stream Deck for example |
| `pressKey` | What the Stream Deck plugin calls |
| `doubts`, `settleDoubt` | The replays that may be those of matches already there |
| `setResult`, `deleteMatch`, `configure` | Corrections and settings |
| `configurePc` | Records the matches of a PC or not, and says who plays there |
| `accounts`, `removeAccount` | The accounts of the user. BakingCore removes them itself since 0.2.0-beta.7 |

## Develop

You need Node.js 22.13 or later, and the `baking` tool of BakingCore. The game is
not needed.

```sh
npm ci
npm run build
baking dev . ../baking-plugin-replays --speed 10
```

This runs it with the Replays plugin, built in the folder beside.

To see the elements, add the folder of the Overlay Editor plugin to the last
command.

| Command | |
| --- | --- |
| `npm test` | Tests of the recording, the numbers and the elements |
| `npm run test:browser` | The plugin in the real BakingCore, with simulated matches |
| `npm run check` | Types |

| Folder | |
| --- | --- |
| `contract` | What the plugin shares, under the MIT licence |
| `src/logic` | The process: `recorder.ts` follows the game, `importer.ts` adds the matches of the replays, `store.ts` keeps the history |
| `src/panel` | The pages in the app |
| `src/elements` | The elements for overlays. Never rename one: saved scenes refer to it |

## Licence

GPL-3.0-or-later, see [LICENSE](LICENSE). The contract is under the
[MIT licence](contract/LICENSE).

The package also has the Barlow and Chakra Petch fonts, under the SIL Open Font License, and Svelte, under
the MIT licence. Their texts are in its folder `dist/web/licenses`.
