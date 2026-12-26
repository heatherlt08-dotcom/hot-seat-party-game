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

async function stage(code) {
  return api(`/api/rooms/${code}/screen`);
}

function assertNoSpoilers(screen, label) {
  const raw = JSON.stringify(screen);
  assert(!("hostCorrectIndex" in screen), `${label}: screen must not include hostCorrectIndex`);
  assert(!("secretResult" in screen), `${label}: screen must not include secretResult`);
  assert(!("hostVotes" in screen), `${label}: screen must not include hostVotes`);
  assert(!raw.includes("correctIndex") || screen.reveal, `${label}: correctIndex only after final reveal`);
  assert(screen.reveal == null || screen.phase === "reveal" || screen.phase === "decision" || screen.phase === "run_over", `${label}: reveal payload too early`);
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
  const screenRoom = await api("/api/rooms", { method: "POST", body: JSON.stringify({ screen: true }) });
  assert(screenRoom.code && screenRoom.view.players.length === 0, "big screen room starts with 0 players");
  let screen = await stage(screenRoom.code);
  assert(screen.players.length === 0, "stage view starts empty");
  assertNoSpoilers(screen, "empty lobby");

  const names = ["Avery", "Blair", "Casey", "Drew", "Eden", "Flynn"];
  const phones = [];
  for (const name of names) {
    phones.push(await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: screenRoom.code, name }) }));
  }
  screen = await stage(screenRoom.code);
  assert(screen.players.length === 6, "six phones joined the big screen room");
  const screenHost = phones[1];
  const screenContestant = phones[2];
  const critics = [phones[0], phones[3], phones[4], phones[5]];
  await claim(screenHost, "host");
  await claim(screenContestant, "contestant");
  for (const critic of critics) await claim(critic, "guesser");
  await act(screenHost, "startGame");

  screen = await stage(screenRoom.code);
  assert(screen.phase === "answering", "stage shows question phase");
  assert(screen.question?.choices.length === 4, "stage shows 4 answers");
  assert(screen.claimedIndex == null, "stage hides pick before lock");
  assert(screen.criticCards.every((card) => card.vote == null), "stage hides votes during question");
  assertNoSpoilers(screen, "question phase");

  await act(screenContestant, "submitAnswer", { choiceIndex: 1 });
  screen = await stage(screenRoom.code);
  assert(screen.claimedIndex === 1, "stage highlights contestant pick");
  assert(screen.claimedAnswer, "stage shows locked answer text");
  assert(screen.reveal == null, "stage holds real answer after lock");
  assertNoSpoilers(screen, "answer locked");

  await act(screenHost, "openVoting");
  await act(critics[0], "submitVote", { vote: "truth" });
  screen = await stage(screenRoom.code);
  assert(screen.votesLocked === 1, "one critic locked");
  assert(screen.criticCards.find((card) => card.playerId === critics[0].playerId)?.locked === true, "stage shows locked in");
  assert(screen.criticCards.every((card) => card.vote == null), "stage hides votes before 4/4");
  assert(screen.votesRevealed === false, "votes not auto-revealed yet");
  assertNoSpoilers(screen, "partial votes");

  await act(critics[1], "submitVote", { vote: "bluff" });
  await act(critics[2], "submitVote", { vote: "truth" });
  await act(critics[3], "submitVote", { vote: "truth" });
  screen = await stage(screenRoom.code);
  assert(screen.votesLocked === 4, "all critics locked");
  assert(screen.votesRevealed === true, "stage auto-reveals votes at 4/4");
  assert(screen.criticCards.every((card) => card.vote === "truth" || card.vote === "bluff"), "stage shows each critic vote");
  assert(screen.reveal == null, "stage still hides real answer at 4/4");
  assertNoSpoilers(screen, "4/4 votes");

  await act(screenHost, "reveal");
  screen = await stage(screenRoom.code);
  assert(screen.reveal?.correctAnswer, "stage shows real answer after host reveal");
  assert(typeof screen.reveal?.toldTruth === "boolean", "stage shows truth vs bluff");
  assert(screen.reveal?.climbed === true || screen.reveal?.caught === true, "stage shows climb or caught");

  const creator = await api("/api/rooms", { method: "POST", body: JSON.stringify({ name: "Avery" }) });
  const others = [];
  for (const name of ["Blair", "Casey", "Drew", "Eden", "Flynn"]) {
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
  assert(gView.question, "critics see the question while the contestant answers");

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
  assert(gView.question, "critics see the question while answering");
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

  // 3-player game: 1 Host + 1 Contestant + 1 Critic. One Truth vote saves a bluff.
  const trioRoom = await api("/api/rooms", { method: "POST", body: JSON.stringify({ screen: true }) });
  const trioHost = await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: trioRoom.code, name: "Host3" }) });
  const trioContestant = await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: trioRoom.code, name: "Seat3" }) });
  const trioCritic = await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: trioRoom.code, name: "Critic3" }) });
  await claim(trioHost, "host");
  await claim(trioContestant, "contestant");
  await claim(trioCritic, "guesser");
  let trioView = await view(trioHost);
  assert(trioView.canStart, "3-player lobby can start");
  await custom(trioHost, "Trio bluff survive: pick Bravo");
  await act(trioContestant, "submitAnswer", { choiceIndex: 0 });
  await act(trioHost, "openVoting");
  await act(trioCritic, "submitVote", { vote: "truth" });
  let trioScreen = await stage(trioRoom.code);
  assert(trioScreen.votesRevealed === true, "1/1 critic vote auto-reveals on Big Screen");
  assert(trioScreen.reveal == null, "3-player stage still hides the real answer");
  await act(trioHost, "reveal");
  trioView = await view(trioContestant);
  assert(trioView.reveal?.climbed === true, "1 of 1 Truth vote saves a bluff");
  await act(trioContestant, "keepGoing");
  await custom(trioHost, "Trio bluff caught: pick Bravo");
  await act(trioContestant, "submitAnswer", { choiceIndex: 0 });
  await act(trioHost, "openVoting");
  await act(trioCritic, "submitVote", { vote: "bluff" });
  await act(trioHost, "reveal");
  trioView = await view(trioContestant);
  assert(trioView.reveal?.caught === true, "1 of 1 Bluff vote catches a bluff");

  // 10-player game: 8 Critics. 4 Truth votes save a bluff; 3 do not.
  const bigRoom = await api("/api/rooms", { method: "POST", body: JSON.stringify({ screen: true }) });
  const bigPhones = [];
  for (const name of ["H10", "C10", "K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8"]) {
    bigPhones.push(await api("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: bigRoom.code, name }) }));
  }
  const bigHost = bigPhones[0];
  const bigContestant = bigPhones[1];
  const bigCritics = bigPhones.slice(2);
  await claim(bigHost, "host");
  await claim(bigContestant, "contestant");
  for (const critic of bigCritics) await claim(critic, "guesser");
  let bigView = await view(bigHost);
  assert(bigView.canStart && bigView.seats.guesser === 8, "8 Critics can start");
  await custom(bigHost, "Eight critic survive: pick Bravo");
  await act(bigContestant, "submitAnswer", { choiceIndex: 0 });
  await act(bigHost, "openVoting");
  await voteAll(bigCritics, ["truth", "truth", "truth", "truth", "bluff", "bluff", "bluff", "bluff"]);
  let bigScreen = await stage(bigRoom.code);
  assert(bigScreen.votesRevealed === true && bigScreen.criticCards.length === 8, "8/8 votes auto-reveal");
  await act(bigHost, "reveal");
  bigView = await view(bigContestant);
  assert(bigView.reveal?.climbed === true, "4 of 8 Truth votes save a bluff");
  await act(bigContestant, "keepGoing");
  await custom(bigHost, "Eight critic caught: pick Bravo");
  await act(bigContestant, "submitAnswer", { choiceIndex: 0 });
  await act(bigHost, "openVoting");
  await voteAll(bigCritics, ["truth", "truth", "truth", "bluff", "bluff", "bluff", "bluff", "bluff"]);
  await act(bigHost, "reveal");
  bigView = await view(bigContestant);
  assert(bigView.reveal?.caught === true, "3 of 8 Truth votes catch a bluff");

  console.log(JSON.stringify({ ok: true, code: creator.code, host: "Avery", rotated: rotated.name }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
