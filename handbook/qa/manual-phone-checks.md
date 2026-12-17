# Manual checks on a phone

What the end-to-end suite can't show: it plays the phone layout in desktop Chromium and
WebKit, with no camera, no real touch, no ringer and no mobile network. Run these on an
iPhone in Safari and an Android phone in Chrome, at a table with a host on a laptop, before
a release that touches the phone. Write down the date, the app version, and the phone and
OS; if a check fails, open a
[bug report](https://github.com/Sailarn/S.V.O.Y.A.K./issues/new?template=bug.yml).

- [ ] **Join** by scanning the host's QR code with the in-app scanner, and by typing the PIN.
      The camera prompt appears once and the room opens.
- [ ] **Sound** starts after the first tap anywhere, with the ringer on and with it off.
      A screen that cannot play sound says so.
- [ ] **Video and audio questions** play inline, not in the system's full-screen player.
- [ ] **The buzzer** answers the touch itself, not the release: press and hold, and the
      press time is the moment the finger landed. A fast double tap neither zooms nor
      counts twice.
- [ ] **The keyboard** for a typed or number answer leaves the field and "Send" in view on
      the smallest phone at hand.
- [ ] **Lock the phone mid-question** for 10 seconds, then for a minute. It comes back to
      the same seat and score without a reload. After the grace time the table sees it as
      away, and the game pauses or passes it as the room's rules say.
- [ ] **Switch networks** mid-game (Wi-Fi to mobile data and back). The game reconnects
      by itself.
- [ ] **A slow mobile network:** the round's media preloads, the seat cards show how far
      each screen has got, and the chat says when it is done and what failed.
- [ ] **A wrong clock:** set the phone a few minutes fast. Press times on the seat cards
      stay plausible and the faster press still wins a race. The app corrects for each
      device's clock, and a laptop alone cannot test this.
- [ ] **Turn the phone** to landscape and back mid-question. Nothing is lost and nothing is
      cut off.
- [ ] **Notch and home bar:** the "Panel" button and the buzzer stay clear of both.
- [ ] **Install** the app to the home screen. It opens full screen and still joins by link.
