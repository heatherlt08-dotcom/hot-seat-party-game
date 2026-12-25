const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";

async function api(path, init) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`${path} ${res.status}: ${data.error || JSON.stringify(data)}`);
  }
  return data;
}

async function view(player) {
  return api(`/api/rooms/${player.code}?playerId=${player.playerId}&token=${player.token}`);
}

async function act(player, type, extra = {}) {
  return api(`/api/rooms/${player.code}/action`, {
    method: "POST",
    body: JSON.stringify({ playerId: player.playerId, token: player.token, type, ...extra }),
  });
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function custom(host, prompt, correctIndex = 1) {
  return act(host, "customQuestion", {
    prompt,
    choices: ["Alpha", "Bravo", "Charlie", "Delta"],
    correctIndex,
    tier: "easy",
  });
}

async function voteAll(guessers, votes) {
  for (let i = 0; i < guessers.length; i += 1) {
    await act(guessers[i], "submitVote", { vote: votes[i] });
  }
}

async function main() {
  const host = await api("/api/rooms", { method: "POST", body: JSON.stringify({ name: "Host" }) });
  const names = ["Casey", "Riley", "Jordan", "Sam", "Quinn"];
  const others = [];
  for (const name of names) {
    others.push(await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: host.code, name }) }));
  }
  const contestant = others[0];
  const guessers = others.slice(1);
  assert(guessers.length === 4, "need 4 guessers");

  let hostView = await view(host);
  assert(hostView.you.role === "host", "host role");
  assert(hostView.canStart, "lobby should be ready");
  const contestantView = await view(contestant);
  assert(contestantView.you.role === "contestant", "first joiner is contestant");

  // Reconnect
  const rejoined = await api("/api/rooms/join", {
    method: "POST",
    body: JSON.stringify({ code: host.code, name: "Casey", playerId: contestant.playerId, token: contestant.token }),
  });
  assert(rejoined.playerId === contestant.playerId, "reconnect keeps player id");

  // Truth path
  await custom(host, "Truth check: pick Bravo");
  let cView = await view(contestant);
  assert(cView.question && cView.phase === "answering", "contestant sees question");
  let gView = await view(guessers[0]);
  assert(gView.question === null, "guessers do not see question while answering");
  await act(contestant, "submitAnswer", { choiceIndex: 1 });
  cView = await view(contestant);
  gView = await view(guessers[0]);
  hostView = await view(host);
  assert(cView.secretResult === "right", "contestant sees RIGHT");
  assert(hostView.secretResult === "right", "host sees RIGHT");
  assert(gView.secretResult === null, "guesser does not see secret result");
  assert(gView.claimedAnswer === "Bravo", "guesser sees claimed answer");
  await act(host, "openVoting");
  await voteAll(guessers, ["truth", "bluff", "truth", "truth"]);
  hostView = await view(host);
  assert(hostView.votesLocked === 4, "all votes locked");
  assert(hostView.reveal === null, "host does not see votes before reveal");
  await act(host, "reveal");
  cView = await view(contestant);
  assert(cView.reveal?.toldTruth === true, "truth reveal");
  assert(cView.reveal?.climbed === true, "truth climbs");
  assert(cView.phase === "decision", "decision after climb");
  assert(cView.runPoints === 100, "first rung is 100");
  const afterTruth = await view(guessers[0]);
  assert(afterTruth.scores.find((s) => s.name === "Riley")?.guesserPoints === 500, "accurate truth call scores 500");

  // Keep going, then successful bluff
  await act(contestant, "keepGoing");
  await custom(host, "Bluff check: pick Bravo");
  await act(contestant, "submitAnswer", { choiceIndex: 0 });
  cView = await view(contestant);
  assert(cView.secretResult === "wrong", "contestant sees WRONG");
  await act(host, "openVoting");
  await voteAll(guessers, ["truth", "truth", "bluff", "bluff"]);
  await act(host, "reveal");
  cView = await view(contestant);
  assert(cView.reveal?.toldTruth === false, "bluff reveal");
  assert(cView.reveal?.climbed === true, "2 truth votes survive");
  assert(cView.runPoints === 250, "second rung is 250");

  // Walk away
  await act(contestant, "bank");
  cView = await view(contestant);
  assert(cView.phase === "run_over", "bank ends run");
  const casey = cView.scores.find((s) => s.name === "Casey");
  assert(casey?.hotSeatPoints === 250, "banked 250 hot seat pts");

  // New run, climb to 500 then caught on next miss before first safe haven? 
  // After bank, start same contestant. Get one right to 100, then caught bluff drops to 0.
  await act(host, "startQuestion");
  // startQuestion picks random trivia; use custom instead by... startQuestion already started.
  // Answer whatever, then we only need caught path. Use a fresh custom by rotating? 
  // Host already started a bank question. Finish it as truth or whatever, then bank, then custom caught.

  // Simpler: rotate, then custom caught path from 0.
  await act(contestant, "submitAnswer", { choiceIndex: 0 });
  await act(host, "openVoting");
  await voteAll(guessers, ["truth", "truth", "truth", "truth"]);
  await act(host, "reveal");
  cView = await view(contestant);
  if (cView.phase === "decision") await act(contestant, "bank");

  await act(host, "rotate");
  hostView = await view(host);
  const nextContestantPlayer = hostView.players.find((p) => p.role === "contestant");
  assert(nextContestantPlayer && nextContestantPlayer.name !== "Casey", "hot seat rotated");
  const all = [contestant, ...guessers];
  const nextContestant = all.find((p) => p.playerId === nextContestantPlayer.id);
  const nextGuessers = all.filter((p) => p.playerId !== nextContestant.playerId);
  assert(nextGuessers.length === 4, "rotated guessers");

  await custom(host, "Caught bluff: pick Bravo");
  await act(nextContestant, "submitAnswer", { choiceIndex: 0 });
  await act(host, "openVoting");
  await voteAll(nextGuessers, ["bluff", "bluff", "bluff", "truth"]);
  await act(host, "reveal");
  const caughtView = await view(nextContestant);
  assert(caughtView.reveal?.caught === true, "caught bluff");
  assert(caughtView.phase === "run_over", "caught ends run");
  assert(caughtView.runPoints === 0, "drop to 0 safe haven");

  // Join URL prefill is a client concern; confirm room still readable after reconnect
  const late = await api("/api/rooms/join", {
    method: "POST",
    body: JSON.stringify({ code: host.code, name: "Casey", playerId: contestant.playerId, token: contestant.token }),
  });
  assert(late.view.code === host.code, "late reconnect works");

  console.log(JSON.stringify({ ok: true, code: host.code, contestant: nextContestantPlayer.name }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
