# Hot Seat

A living-room party game inspired by trivia-and-bluff game shows. One Host, one Contestant in the Hot Seat, and 1 to 8 Critics play together on their own phones. Points only.

## Play

1. On a laptop or TV, tap **Open Big Screen (Laptop / TV)**. That display is a spoiler-free stage and does not take a player seat.
2. The Big Screen shows a giant QR code and a 4-letter room code. You can also open `/screen/ABCD` or `/?screen=ABCD`.
3. Everyone else taps **Join on Phone**, scans the QR code (or opens `/?room=ABCD`), types a name, and taps Join.
4. All players start unassigned and pick Host, Contestant, or Critic on their own phones.
5. Once 1 Host, 1 Contestant, and 1–8 Critics are seated, the Host taps Start Game. The Contestant answers, explains out loud, and Critics privately vote Truth or Bluff. A bluff survives when at least half the Critics vote Truth.

Refresh reconnects automatically. Use **Join / QR** anytime if someone needs to scan again.

## Local

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000`.
