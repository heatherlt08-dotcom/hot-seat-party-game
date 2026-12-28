# hot-seat-party-game

Hot Seat is a party game for a big screen plus phones. It is one Node.js file (`server.js`) with zero npm dependencies.

## Deploy on Render (free)

1. In Render, choose **New > Web Service** and connect this repository (`main` branch).
2. Render reads `render.yaml`. If you set it up by hand instead, use:
   - Runtime: **Node**
   - Build command: `npm install`
   - Start command: `npm start` (runs `node server.js`)
   - Instance type: **Free**
3. Deploy. Render sets `PORT` and `RENDER_EXTERNAL_URL` automatically. The server listens on `0.0.0.0` and the QR code / join link uses the public `https://…onrender.com` address.

To play: open the Render URL on the big screen (laptop/TV), tap **Open Big Screen**, and have everyone scan the QR code or open the same URL on their phones.

Notes:
- Game rooms are kept in memory, so a restart or a free-instance spin-down (after inactivity) clears any game in progress.
- Live updates use short polling (about every 0.5–0.6 s), not server-sent events.
- The trivia bank has 192 questions. Level 1 starts with tricky, bluff-friendly questions, and later rungs get more obscure. A new game prefers questions that have not been used yet in that room or in recent games on the same server. A tier is reshuffled only after every question in that tier has been used.

## Run locally

```
node server.js
```

Then open the Wi-Fi link it prints. Locally, QR codes and join links use the laptop's Wi-Fi IP so phones on the same Wi-Fi can join.
