# Hot Seat

A 6-phone living-room party game inspired by trivia-and-bluff game shows. One Host, one Contestant in the Hot Seat, and four Guessers play together on their own phones. Points only.

## Play

1. Host opens the app and creates a room.
2. The Host lobby shows a large QR code and a 4-letter room code.
3. Everyone else scans the QR code (or opens `/?room=ABCD`), types a name, and taps Join.
4. Host starts questions. The Contestant answers, explains out loud, and Guessers privately vote Truth or Bluff.

Refresh reconnects automatically. Use **Join / QR** anytime if someone needs to scan again.

## Local

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000`.
