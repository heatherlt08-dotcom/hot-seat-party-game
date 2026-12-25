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

async function claim(player, role) {
  return act(player, "claimRole", { role });
}

async function main() {
  const creator = await api("/api/rooms", { method: "POST", body: JSON.stringify({ name: "Avery" }) });
  const names = ["Blair", "Casey", "Drew", "Eden", "Flynn"];
  const others = [];
  for (const name of names) {
    others.push(await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: creator.code, name }) }));
  }
  const everyone = [creator, ...others];

  for (const player of everyone) {
    const lobbyView = await view(player);
    assert(lobbyView.you.role === "lobby", `${lobbyView.you.name} should join unassigned`);
    assert(lobbyView.phase === "lobby", "room starts in lobby");
    assert(lobbyView.canStart === false, "cannot start before seats are filled");
  }

  // Someone other than the room creator becomes Host.
  const host = others[0];
  const contestant = others[1];
  const guessers = [creator, others[2], others[3], others[4]];
  await claim(host, "host");
  await claim(contestant, "contestant");
  for (const guesser of guessers) await claim(guesser, "guesser");

  let hostView = await view(host);
  assert(hostView.you.role === "host", "Blair claimed Host");
  assert(hostView.canStart, "lobby should be ready after self-pick");
  assert(hostView.seats.host === 1 && hostView.seats.contestant === 1 && hostView.seats.guesser === 4, "seat counts");
  let creatorView = await view(creator);
  assert(creatorView.you.role === "guesser", "room creator can sit as Guesser");

  const rejoined = await api("/api/rooms/join", {
    method: "POST",
    body: JSON.stringify({ code: creator.code, name: "Casey", playerId: contestant.playerId, token: contestant.token }),
  });
  assert(rejoined.playerId === contestant.playerId, "reconnect keeps player id");
  assert(rejoined.view.you.role === "contestant", "reconnect keeps claimed role");

  await act(host, "startGame");
  let cView = await view(contestant);
  hostView = await view(host);
  let gView = await view(guessers[0]);
  assert(cView.phase === "answering", "start game opens the first question");
  assert(cView.question && cView.you.role === "contestant", "contestant sees choices");
  assert(hostView.question && hostView.hostCorrectIndex !== null, "host sees the real answer");
  assert(gView.question === null, "guessers wait on a distinct screen");

  // Finish the opening trivia question, then run deterministic custom rounds.
  await act(contestant, "submitAnswer", { choiceIndex: 0 });
  await act(host, "openVoting");
  await voteAll(guessers, ["truth", "truth", "truth", "truth"]);
  await act(host, "reveal");
  cView = await view(contestant);
  if (cView.phase === "decision") await act(contestant, "bank");
  else if (cView.phase !== "run_over") throw new Error("opening round should resolve");

  await claim(contestant, "lobby");
  await claim(guessers[1], "lobby");
  await claim(guessers[1], "contestant");
  await claim(contestant, "guesser");
  hostView = await view(host);
  assert(hostView.players.find((p) => p.id === guessers[1].playerId)?.role === "contestant", "players switched Hot Seat");
  const nextContestant = guessers[1];
  const nextGuessers = [guessers[0], contestant, guessers[2], guessers[3]];

  await custom(host, "Truth check: pick Bravo");
  cView = await view(nextContestant);
  assert(cView.question && cView.phase === "answering", "new contestant sees question");
  gView = await view(nextGuessers[0]);
  assert(gView.question === null, "guessers do not see question while answering");
  await act(nextContestant, "submitAnswer", { choiceIndex: 1 });
  cView = await view(nextContestant);
  gView = await view(nextGuessers[0]);
  hostView = await view(host);
  assert(cView.secretResult === "right", "contestant sees RIGHT");
  assert(hostView.secretResult === "right", "host sees RIGHT");
  assert(gView.secretResult === null, "guesser does not see secret result");
  assert(gView.claimedAnswer === "Bravo", "guesser sees claimed answer");
  await act(host, "openVoting");
  await act(nextGuessers[0], "submitVote", { vote: "truth" });
  hostView = await view(host);
  const liveVote = hostView.hostVotes?.find((row) => row.playerId === nextGuessers[0].playerId);
  assert(liveVote?.vote === "truth", "host sees a Critic vote live");
  const hiddenFromCritic = await view(nextGuessers[1]);
  const hiddenFromContestant = await view(nextContestant);
  assert(hiddenFromCritic.hostVotes == null, "critics cannot see live votes");
  assert(hiddenFromContestant.hostVotes == null, "contestant cannot see live votes");
  await voteAll(nextGuessers.slice(1), ["bluff", "truth", "truth"]);
  hostView = await view(host);
  assert(hostView.votesLocked === 4, "all votes locked");
  assert(hostView.hostVotes?.every((row) => row.vote === "truth" || row.vote === "bluff"), "host sees every Critic vote");
  assert(hostView.reveal === null, "reveal stays closed until Host triggers it");
  await act(host, "reveal");
  cView = await view(nextContestant);
  assert(cView.reveal?.toldTruth === true, "truth reveal");
  assert(cView.reveal?.climbed === true, "truth climbs");
  assert(cView.phase === "decision", "decision after climb");
  assert(cView.runPoints === 100, "first rung is 100");

  await act(nextContestant, "keepGoing");
  await custom(host, "Bluff check: pick Bravo");
  await act(nextContestant, "submitAnswer", { choiceIndex: 0 });
  cView = await view(nextContestant);
  assert(cView.secretResult === "wrong", "contestant sees WRONG");
  await act(host, "openVoting");
  await voteAll(nextGuessers, ["truth", "truth", "bluff", "bluff"]);
  await act(host, "reveal");
  cView = await view(nextContestant);
  assert(cView.reveal?.toldTruth === false, "bluff reveal");
  assert(cView.reveal?.climbed === true, "2 truth votes survive");
  assert(cView.runPoints === 250, "second rung is 250");

  await act(nextContestant, "bank");
  cView = await view(nextContestant);
  assert(cView.phase === "run_over", "bank ends run");
  const banker = cView.scores.find((s) => s.playerId === nextContestant.playerId);
  assert(banker?.hotSeatPoints === 250, "banked 250 hot seat pts");

  await act(host, "rotate");
  hostView = await view(host);
  const rotated = hostView.players.find((p) => p.role === "contestant");
  assert(rotated && rotated.id !== nextContestant.playerId, "host rotation still works");

  const rotatedContestant = everyone.find((p) => p.playerId === rotated.id);
  const rotatedGuessers = everyone.filter((p) => p.playerId !== host.playerId && p.playerId !== rotated.id);
  await custom(host, "Caught bluff: pick Bravo");
  await act(rotatedContestant, "submitAnswer", { choiceIndex: 0 });
  await act(host, "openVoting");
  await voteAll(rotatedGuessers, ["bluff", "bluff", "bluff", "truth"]);
  await act(host, "reveal");
  const caughtView = await view(rotatedContestant);
  assert(caughtView.reveal?.caught === true, "caught bluff");
  assert(caughtView.phase === "run_over", "caught ends run");
  assert(caughtView.runPoints === 0, "drop to 0 safe haven");

  await claim(host, "lobby");
  hostView = await view(host);
  assert(hostView.you.role === "lobby", "host can step down");
  await claim(creator, "lobby");
  await claim(creator, "host");
  creatorView = await view(creator);
  assert(creatorView.you.role === "host", "another player can claim the open Host seat");

  console.log(JSON.stringify({ ok: true, code: creator.code, host: "Avery", rotated: rotated.name }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
