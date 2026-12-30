# S.V.O.Y.A.K. - the players' guide

The same guide is in the app, under «How to play» (`menu.guide`), in English, Ukrainian and Russian.

S.V.O.Y.A.K. is a team quiz you play together in the browser - online, each from home, or
at one table. A host reads the questions, players race to press the buzzer on their own
computers or phones, and points move over several rounds to a final. It plays SIGame's own
question packs (`.siq`), so the thousands of packs made for SIGame work here as they are.

Nothing to install, no account needed. Open the site, give yourself a name and a picture, and play.
On a phone it can be added to the home screen and opens like an app.

## A game in five steps

1. **The host opens «New game»** (`menu.newGame`), chooses a pack (a `.siq` file), sets the game up in its
   tabs - Game, Access, Rules, Time, Sound - and creates it. A running game's settings use
   the same tabs.
2. **Everyone joins** by scanning the QR code, opening the link, or typing the six-digit
   PIN. Each person picks a role: **player**, **watcher** (watches without playing) or
   **host**. In the installed app, «Scan the QR code» (`join.scan`) on the join screen reads the code
   with the camera, so the game opens in the app rather than the browser. A tap on the
   lobby's QR code shows it big.
3. **The host starts.** Each round opens with its themes; then the player whose turn it is
   picks a question from the board.
4. **The question plays** - text, a picture, sound or video - and, when the host opens the
   buzzers, the first to press answers. The host judges: right adds the points, wrong takes
   them away and lets the others try.
5. **Rounds, then the final.** Between rounds a results screen shows the standings and how
   each player did. The final is played with stakes, every finalist writing their answer.

## What you can play

- **Every SIGame question type:** plain questions; the cat in the bag (the question goes to
  someone else, sometimes at a price they choose); auctions (pick one with fewer points than its
  price and the price is bid for you; whoever cannot outbid the highest bid passes by themselves); no-risk questions; questions
  for everyone and for everyone's stake; lettered choices, shown one at a time; picture
  questions answered by tapping a spot (hold your finger down for a magnifier to aim
  with; the host sees the right spot on a small copy of the picture; with the answer, a
  tap opens the picture full screen with the right spot and everyone's taps, each a pin in
  its player's colour); questions answered
  with a number (a phone brings up its number pad; a guess counts when it is within the
  pack's margin; before the answer a wrong guess shows only itself, or with the host's
  «Number questions: higher or lower» (`newGame.numberHint`) on, whether the answer is
  higher or lower; the answer shows everyone's guess and how far off it was); and the
  final, themes struck off in turn.
- **Pictures, sound and video** play on every screen at once. The round's media loads
  before it starts, so nothing waits mid-question; the host controls playback, and every
  device keeps its own volume. A pack's note on an answer (often its authors and sources)
  waits behind a small «i» in the answer's corner.
- **Modules**, small games inside a cell, use the game's own buttons. One may offer «Pass the
  whole question» (`module.passAll`) under the buzzer: you sit out the rest of it and lose
  nothing; «Pass» (`board.buzz.pass`) beside it skips only the current step.
  Its «Pass the whole question» is held down for a second, so nobody does it by accident.
- **Older packs** (from earlier SIGame versions) open too.

## For the table

- **Up to ten players**, one host, and any number of watchers. Any device can take any role:
  a TV in the room can show the board as a watcher, or be a player's screen.
- **Fair buzzing:** every press is stamped with the time on the player's own device, matched to the
  server's clock, and the server waits a quarter of a second after the first press for
  others, so a small delay in someone's connection doesn't take the race from whoever
  pressed first. Each card shows how many seconds after the buttons opened its player
  pressed - a press after the race was won too. Pressing too early can lock your button for a moment -
  the host's choice; the button is then only an outline until the buttons open, and fills with gold when they do. A «random» mode picks among everyone who pressed almost together, as
  in SIGame.
- **Questions read out:** with SIGame's «read the question» rule on, a question's text comes
  up as if read aloud, its lines laid out from the start, at a speed the host sets (and previews) in «New
  game» → Time; the buttons open by themselves once it is all on screen. Pressing before
  that is a false start.
- **Pass** when you don't know: the question ends once everyone has passed. A player out of
  the game (dropped, or in another app) for more than a few seconds while a question is
  open: back before halfway through the time to buzz, their button is locked for a moment,
  as after a false start («Welcome back», `board.buzz.back`); still away at halfway, they
  pass on that question for good, back or not («Away - passed», `board.buzz.away`), so
  nobody waits on them. While a phone has no connection its button says «Connecting…»
  (`board.buzz.connecting`) rather than inviting a press that would be lost. On the seats, a player who passed is grey; one who isn't here is dark red.
- **Typed answers:** on questions for everyone each player writes their own; the host
  marks them, and they are revealed together.
- **Choice questions that get cheaper:** a rule of the room, off unless the host turns on
  «Choice questions get cheaper» (`newGame.fallingPrice`) before the start. Each wrong choice
  takes its share off the price for whoever answers next, to win and to lose: with four choices
  100, then 75, then 50. Questions one player answers alone (a cat, an auction, no risk) and
  questions for everyone keep their price.
- **Appeals:** a player who thinks the host judged wrongly can appeal; the table votes,
  and a won appeal redoes the scores. The host can switch appeals off.
- **Whose turn it is:** the player's seat is marked, and one line at the top of the stage says
  who bids, gives a cat away, names its price or strikes a theme in the final - on a phone, who
  picks a question too. When it is yours, it says «Your turn».
- **Turn-taking:** instead of the right answer taking the turn, the turn passes around the
  table - SIGame's own mode.
- **Dropped connection?** Come back to the same link: you get your seat, name and score
  back. A seat keeps its score for whoever sits in it: come back from another device under the
  same name and it is yours again. Somebody new gets a seat nobody has had, if there is one, or
  the one left longest ago. When a player leaves, their card stays in its place, greyed. Lost the link? «My games» (`myGames.title`) in the menu lists every game this browser was in that the
  server still keeps. If a player drops mid-game, the game can pause after 30 seconds, until
  the host resumes it.
- **«Something went wrong»** (`crash.title`)**?** The page itself broke. «Reload the page»
  (`crash.reload`) brings you back to your seat; if it breaks again, go «To the menu»
  (`crash.toMenu`).
- **No stray selection:** fast taps never select words on the game screen. To copy a question
  or an answer, right-click it, or hold a finger on it, and choose «Copy» (`board.copy`).
- **Chat and events:** four tabs: «All» (`chat.tabs.all`), «Chat» (`chat.tabs.chat`) for what
  people say, «Scores» (`chat.tabs.scores`) for every question and who scored on it, and «Game»
  (`chat.tabs.game`) for the rest, with the time of each line: who came, dropped, was away and
  for how long, and whose media has loaded. Your browser remembers which one you chose. Every player has a colour of their own: their name here, the border of their picture, and their pin on a picture question. Points won are green and lost red.
- **See a question again:** once a question is over, the eye beside it in the chat, or «Show the
  question» (`finished.open`) in a score's details, opens it on your screen alone: the question,
  its answer and who scored. A module shows what was played in it.
- **A voice chat link** (Discord, Meet, Telegram…) can be shown to everyone.
- **Private by default:** a game is reached by its link or PIN only; the host can list it
  among the open games, and give it a password.

## For the host

- **You're in charge of every step:** nothing moves on by itself unless you choose the
  automatic game. «Next» (`board.next`) goes one step on. When that step shows the answer while
  somebody can still give it, the button turns into a gold outline and is held down for a second,
  filling as you hold; once the time is up it is a plain click. «Skip waiting»
  (`board.skipWaiting`), while stakes or bids are still to come, is held the same way. Pause at
  any time, or start over.
- **Somebody slow?** With stakes for everyone, skip them one by one, or everybody still
  thinking: they stake 1 and still answer. Players with no points are not asked: they stake
  nothing, and answer too. In an auction, whoever is skipped passes, or makes the lowest
  opening bid.
- **Fix anything:** every change of a score is a line in the chat with a pencil. Mark it right,
  wrong or a pass, or type the points yourself, whether it was a question, a module or a score
  you typed over. Typing a score over in the seats, you can add a reason, before or after the
  number: it stands in the chat. The pencil on a question's heading gives points to somebody who has no line
  there. You can also choose who picks next, move players between seats, add or remove seats
  mid-game, and jump to another round.
- **Earlier slides:** on a question of several slides, let everyone go back to the earlier
  ones when the last one asks about something shown before.
- **Who's ready:** before each round you see how far every screen has loaded its media.
- **Sounds of your own:** no sounds come with the game - add your own for each moment
  (a correct answer, the timer, the round's start), kept on your device and shared as one
  file with other hosts.
- **Rule presets:** on the Rules tab of «New game», give the players and rules you like a name
  and save them to a file, or load one. Presets saved or loaded on this device are listed
  there too, one tap away. Pass the file to another host. Anything in it this version
  doesn't know is left out, never applied.
- **Show the QR code, PIN and link on every screen** when someone else wants to join.

## Making packs

On a computer, in Chrome, the **pack editor** is laid out like SIGame's SIQuester: open
`.siq` files, edit every question type, move rounds, themes and questions between packs,
check the pack, convert its media into formats every device plays, preview a question as
the game will show it, and save a file SIGame still opens. The preview opens on
the host's screen, with the answer beside it; «Next» (`editor.preview.next`) takes the question
from its price through its steps and its timer to the answer, and how the three made-up players
did is random. «Look as» (`moduleTest.lookAs`) switches to a player's screen. For a question
answered by tapping a spot, «Enlarge the picture» (`editor.question.spotEnlarge`) opens the picture
nearly full screen: click the place, or hold the button down for the magnifier. Drag
«Size of the circle» (`editor.question.spotSize`) to set how close counts. Its **media editor** (the
«Media editor» (`mediaEditor.title`) button at the top) takes any sound or video from your disk - no pack needs to
be open - cuts it into parts, mutes it whole or over stretches, takes a video's sound out and
crops its picture. Each part is saved back to your disk as a file of its own; the original is
left as it was.

## Good to know

- **Your games:** «My games» (`myGames.title`) is always in the menu, greyed while there are
  none. It lists every game this browser was in that the server still has: tap one to go back
  in. A game nobody has been in for a day is deleted, and leaves the list.
- **Languages:** English, Ukrainian and Russian, switched in the settings.
- **Keys on a computer:** Space to buzz in, / to pass. The host: → for «Next» (`board.next`), held down where the
  button is held, = for right, - for wrong, P to pause. Change them in Settings → Keys.
- **Privacy:** no account needed, no ads. A finished game and its pack are deleted a day after
  everyone has left.
- **Where it comes from:** the format and its rules are SIGame's, by Vladimir Khil; this is
  an independent game built to play its packs in the browser.

## Questions

**Do players need the pack?** No. Only the host uploads it; everyone else sees it on their
screen. Their screens never receive the pack itself: only the round's pictures, sounds and
clips, loaded ahead, while a question's words and its answer arrive only when they are shown.

**Can we play from different cities?** Yes - share the link, and use any voice chat. The
host can show the voice chat link on everyone's screen.

**The sound doesn't play.** Browsers start muted until you click or touch the page: tap
the «sound is off» (`settings.soundOff`) button once.

**A pack won't open.** It must be a SIGame `.siq` file. Very large packs take longer to
upload and to load on every screen; a pack with lighter media plays more smoothly.
