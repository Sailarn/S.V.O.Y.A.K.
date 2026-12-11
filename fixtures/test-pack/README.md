# Test pack

Every question type and variant the game plays, one question each, with our own media.
Small enough to reuse for e2e. Not in it: module cells (they come with a module), links to
media on the web (they would need the internet), and `html` items (a link to a web page).

```
./build.sh        # → svoyak-test.siq (not kept in git)
./make-media.sh   # remakes media/ (ffmpeg with libfreetype, libmp3lame, libx264; `say`)
```

The server's `packs/testPack.test.ts` builds and imports it on every test run.

## What each question tests

The pack has a logo, two authors, a date and notes on the pack, every round and every theme.

**Round 1 "Basics"**

| Theme | Price | Tests |
|---|---|---|
| Content | 100 | Text only |
| | 200 | Picture only, no text |
| | 300 | Text and picture together, one step |
| | 400 | Text and audio together (buzzers open when the audio ends) |
| | 500 | Text and video together |
| | 600 | Three steps: text → picture for 2 s (`duration`) → audio over the picture |
| Answers | 100 | Lettered options, text |
| | 200 | Lettered options, pictures |
| | 300 | Picture in the answer; a note for everyone with the answer; a note for the host only |
| | 400 | A 2-second picture step, then text; its own 45-second answer time (`answerDuration`) |
| | 500 | No risk |
| | 600 | Picture-point: tap the yellow square on the picture, 5% tolerance (`answerType="point"`) |
| Numbers | 100 | A number answer, right within 2 (`answerType="number"`, `answerDeviation`) |

**Round 2 "Specials"**

| Theme | Price | Tests |
|---|---|---|
| Cats | 100 | Cat in the bag, at the cell's price |
| | 200 | Cat: the round's lowest or highest price (two buttons) |
| | 300 | Cat: a price slider, 100–500 by 100 |
| | 400 | Cat with its own theme ("Birds") |
| | 500 | Cat with a public price: price and theme shown before the hand-over |
| | 600 | Cat with no question: a gift card, the receiver gets the points, no clock |
| Stakes | 100 | Auction |
| | 200 | Auction with its own range, 200–1000 by 200 |
| | 300 | For everyone: everyone types |
| | 400 | Everyone stakes, then types |
| | 500 | `forYourself`, the format's other name for no risk |
| Delivery | 100 | A line the host reads aloud (`placement="replic"`), not shown on screen |
| | 200 | Background music (`placement="background"`, `waitForFinish="False"`) playing on under a 2-second picture and the text |
| | 300 | Several right answers, all shown to the host |
| | 400 | Cat its picker may keep (`selectionMode="any"`) |
| | 500 | `withButton`, the format's old name for a plain question |

**Final "Final":** three themes of one question each: text, picture, audio.
