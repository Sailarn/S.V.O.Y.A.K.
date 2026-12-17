# Manual checks on a phone

Only what a browser driven by a test can't reach: a real camera, the iPhone's ringer switch
and the home screen. Everything else a phone does at a table (a locked screen, a reload, a
slow or dead connection, a muted screen) is in the end-to-end suite.

Run these on an iPhone in Safari and an Android phone in Chrome, with a host on a laptop.
Write down the date, the app version, and the phone and OS; if a check fails, open a
[bug report](https://github.com/Sailarn/S.V.O.Y.A.K./issues/new?template=bug.yml).

## Before a release that touches the phone

- [ ] **Join by camera:** scan the host's QR code with the in-app scanner. The camera
      prompt appears once and the room opens.
- [ ] **Sound and the ringer switch:** on an iPhone, play a sound question with the switch
      on ring and on silent, and write down what is heard each time: the game's sounds and
      a question's audio may not behave alike.
- [ ] **Install** the app to the home screen. It opens full screen and still joins by link.

## Once, after a change to the phone layout

- [ ] **Notch and home bar:** the "Panel" button and the buzzer stay clear of both.
- [ ] **The keyboard** for a typed or number answer leaves the field and "Send" in view on
      the smallest phone at hand.
