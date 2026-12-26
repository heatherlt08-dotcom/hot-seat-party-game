"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { QrJoin } from "./QrJoin";
import type { PublicView, Role, Tier, Vote } from "@/lib/types";

type Session = { code: string; playerId: string; token: string; name: string };

const SESSION_KEY = "hot-seat-session";

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function saveSession(session: Session | null) {
  if (!session) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function roomFromUrl(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  return (params.get("room") ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function accuracy(correct: number, total: number): string {
  if (!total) return "—";
  return `${Math.round((correct / total) * 100)}%`;
}

function roleLabel(role: string): string {
  if (role === "guesser") return "critic";
  return role;
}

export function HotSeatApp() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useState<PublicView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [customChoices, setCustomChoices] = useState(["", "", "", ""]);
  const [customCorrect, setCustomCorrect] = useState(0);
  const [customTier, setCustomTier] = useState<Tier>("medium");
  const [joinOpen, setJoinOpen] = useState(false);

  useEffect(() => {
    const prefill = roomFromUrl();
    if (prefill) {
      setCode(prefill);
      setJoinOpen(true);
    }
    const existing = loadSession();
    if (existing && (!prefill || existing.code === prefill)) {
      setSession(existing);
      setName(existing.name);
      setCode(existing.code);
    }
  }, []);

  const refresh = useCallback(async (active: Session) => {
    const next = await api<PublicView>(
      `/api/rooms/${active.code}?playerId=${encodeURIComponent(active.playerId)}&token=${encodeURIComponent(active.token)}`,
    );
    setView(next);
  }, []);

  useEffect(() => {
    if (!session) return;
    let stop = false;
    const tick = async () => {
      try {
        await refresh(session);
        if (!stop) setError("");
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : "Reconnecting…");
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [session, refresh]);

  async function openBigScreen() {
    setBusy(true);
    setError("");
    try {
      if (code.length === 4) {
        window.location.href = `/screen/${code}`;
        return;
      }
      const created = await api<{ code: string }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({ screen: true }),
      });
      window.location.href = `/screen/${created.code}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open Big Screen");
      setBusy(false);
    }
  }

  async function createRoom(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api<{ code: string; playerId: string; token: string; view: PublicView }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      const next = { code: created.code, playerId: created.playerId, token: created.token, name };
      saveSession(next);
      setSession(next);
      setView(created.view);
      setCode(created.code);
      window.history.replaceState({}, "", `/?room=${created.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room");
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const existing = loadSession();
      const joined = await api<{ code: string; playerId: string; token: string; view: PublicView }>("/api/rooms/join", {
        method: "POST",
        body: JSON.stringify({
          code,
          name,
          playerId: existing?.code === code.toUpperCase() ? existing.playerId : undefined,
          token: existing?.code === code.toUpperCase() ? existing.token : undefined,
        }),
      });
      const next = { code: joined.code, playerId: joined.playerId, token: joined.token, name: name || joined.view.you.name };
      saveSession(next);
      setSession(next);
      setView(joined.view);
      window.history.replaceState({}, "", `/?room=${joined.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(false);
    }
  }

  async function act(type: string, extra: Record<string, unknown> = {}) {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const next = await api<PublicView>(`/api/rooms/${session.code}/action`, {
        method: "POST",
        body: JSON.stringify({ playerId: session.playerId, token: session.token, type, ...extra }),
      });
      setView(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    saveSession(null);
    setSession(null);
    setView(null);
  }

  const you = view?.you;
  const isHost = you?.role === "host";

  const guessers = useMemo(() => view?.players.filter((p) => p.role === "guesser") ?? [], [view]);

  if (!session || !view) {
    return (
      <main className="app">
        <p className="brand">Living room party game</p>
        <h1>HOT SEAT</h1>
        <p className="sub">Laptop or TV on the big screen. Six phones. Truth or bluff. Points only.</p>
        {code.length === 4 ? null : (
        <div className="panel">
          <button className="btn btn-gold" type="button" disabled={busy} onClick={openBigScreen}>
            Open Big Screen (Laptop / TV)
          </button>
          <div style={{ height: 10 }} />
          <button className="btn btn-dark" type="button" onClick={() => setJoinOpen(true)}>
            Join on Phone
          </button>
          {error && !joinOpen ? <p className="error">{error}</p> : null}
        </div>
        )}
        {joinOpen ? (
        <form className="panel" onSubmit={code ? joinRoom : createRoom}>
          <label htmlFor="name">Your name</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={18} placeholder="Alex" autoComplete="nickname" autoFocus={code.length === 4} />
          <label htmlFor="code">Room code</label>
          <input
            id="code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
            maxLength={4}
            placeholder="ABCD"
            autoCapitalize="characters"
          />
          {error ? <p className="error">{error}</p> : null}
          {code.length === 4 ? (
            <button className="btn btn-gold" disabled={busy || !name.trim()}>
              Join room
            </button>
          ) : (
            <button className="btn btn-gold" type="submit" disabled={busy || !name.trim()}>
              Create a room
            </button>
          )}
          {code.length === 4 ? (
            <p className="tiny" style={{ marginTop: 10 }}>
              Room {code} is ready. Type your name and tap Join.
            </p>
          ) : (
            <p className="tiny" style={{ marginTop: 10 }}>
              Create a room, share the QR code, then everyone picks a seat on their own phone.
            </p>
          )}
        </form>
        ) : null}
      </main>
    );
  }

  return (
    <main className="app">
      <div className="topbar">
        <span className="pill">{roleLabel(view.you.role)}</span>
        <span className="pill">{view.code}</span>
        <button className="pill" type="button" onClick={() => setShowQr(true)}>
          Join / QR
        </button>
      </div>
      <p className="brand">Hot Seat</p>
      <h2 style={{ textAlign: "center", marginBottom: 8 }}>{view.you.name}</h2>
      {error ? <p className="error">{error}</p> : null}
      {view.hostNote ? <p className="note">{view.hostNote}</p> : null}

      {view.phase === "lobby" || view.phase === "run_over" ? (
        <Lobby view={view} isHost={isHost} busy={busy} act={act} onQr={() => setShowQr(true)} onCustom={() => setCustomOpen(true)} />
      ) : null}

      {isHost && view.phase !== "lobby" && view.phase !== "run_over" ? (
        <HostDashboard view={view} critics={guessers} busy={busy} act={act} />
      ) : null}

      {view.phase === "answering" && !isHost ? <Answering view={view} busy={busy} act={act} /> : null}
      {view.phase === "explaining" && !isHost ? <Explaining view={view} isHost={isHost} busy={busy} act={act} /> : null}
      {view.phase === "voting" && !isHost ? <Voting view={view} isHost={isHost} guessers={guessers} busy={busy} act={act} /> : null}
      {view.phase === "reveal" || view.phase === "decision" || (view.reveal && view.phase === "run_over") ? (
        <Reveal view={view} busy={busy} act={act} />
      ) : null}

      {view.phase === "run_over" && isHost ? (
        <div className="panel">
          <button className="btn btn-gold" disabled={busy} onClick={() => act("rotate")}>
            Rotate Hot Seat
          </button>
          <div style={{ height: 10 }} />
          <button className="btn btn-dark" disabled={busy || !view.canStart} onClick={() => act("startGame")}>
            Start next run
          </button>
        </div>
      ) : null}

      <Leaderboard view={view} />
      <Ladder view={view} />

      <button className="btn btn-dark" type="button" onClick={leave}>
        Leave room
      </button>

      {showQr ? (
        <div className="overlay" onClick={() => setShowQr(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ textAlign: "center", marginBottom: 12 }}>Scan to join</h3>
            <QrJoin code={view.code} large />
            <div style={{ height: 12 }} />
            <button className="btn btn-gold" type="button" onClick={() => setShowQr(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}

      {customOpen ? (
        <div className="overlay" onClick={() => setCustomOpen(false)}>
          <form
            className="panel"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              act("customQuestion", {
                prompt: customPrompt,
                choices: customChoices,
                correctIndex: customCorrect,
                tier: customTier,
              }).then(() => setCustomOpen(false));
            }}
          >
            <h3>Custom question</h3>
            <label>Question</label>
            <textarea value={customPrompt} onChange={(e) => setCustomPrompt(e.target.value)} rows={3} />
            {customChoices.map((choice, index) => (
              <div key={index}>
                <label>Choice {index + 1}</label>
                <input
                  value={choice}
                  onChange={(e) => {
                    const next = [...customChoices];
                    next[index] = e.target.value;
                    setCustomChoices(next);
                  }}
                />
              </div>
            ))}
            <label>Correct answer</label>
            <select value={customCorrect} onChange={(e) => setCustomCorrect(Number(e.target.value))}>
              <option value={0}>Choice 1</option>
              <option value={1}>Choice 2</option>
              <option value={2}>Choice 3</option>
              <option value={3}>Choice 4</option>
            </select>
            <label>Tier</label>
            <select value={customTier} onChange={(e) => setCustomTier(e.target.value as Tier)}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
              <option value="wildcard">Wildcard</option>
            </select>
            <button className="btn btn-gold" disabled={busy}>
              Use this question
            </button>
          </form>
        </div>
      ) : null}
    </main>
  );
}

function Lobby({
  view,
  isHost,
  busy,
  act,
  onQr,
  onCustom,
}: {
  view: PublicView;
  isHost: boolean;
  busy: boolean;
  act: (type: string, extra?: Record<string, unknown>) => Promise<void>;
  onQr: () => void;
  onCustom: () => void;
}) {
  const seats = view.seats ?? { host: 0, contestant: 0, guesser: 0 };
  const myRole = view.you.role;
  const hostOpen = seats.host === 0 || myRole === "host";
  const contestantOpen = seats.contestant === 0 || myRole === "contestant";
  const guesserOpen = seats.guesser < 4 || myRole === "guesser";

  return (
    <>
      <section className="panel">
        <h3>Pick your seat</h3>
        <p className="tiny" style={{ margin: "8px 0 12px" }}>
          Host {seats.host}/1 · Contestant {seats.contestant}/1 · Critics {seats.guesser}/4
        </p>
        <div className="role-grid">
          <button
            className={`btn ${myRole === "host" ? "btn-gold" : "btn-dark"}`}
            disabled={busy || !hostOpen}
            onClick={() => act("claimRole", { role: "host" })}
          >
            Host ({seats.host}/1)
          </button>
          <button
            className={`btn ${myRole === "contestant" ? "btn-gold" : "btn-dark"}`}
            disabled={busy || !contestantOpen}
            onClick={() => act("claimRole", { role: "contestant" })}
          >
            Contestant ({seats.contestant}/1)
          </button>
          <button
            className={`btn ${myRole === "guesser" ? "btn-gold" : "btn-dark"}`}
            disabled={busy || !guesserOpen}
            onClick={() => act("claimRole", { role: "guesser" })}
          >
            Critic ({seats.guesser}/4)
          </button>
          <button
            className={`btn ${myRole === "lobby" ? "btn-gold" : "btn-dark"}`}
            disabled={busy || myRole === "lobby"}
            onClick={() => act("claimRole", { role: "lobby" })}
          >
            Back to Lobby
          </button>
        </div>
      </section>

      <section className="panel">
        <h3 style={{ textAlign: "center" }}>Scan to join</h3>
        <p className="room-code">{view.code}</p>
        <QrJoin code={view.code} large />
        <p className="tiny" style={{ textAlign: "center", marginTop: 10 }}>
          Everyone scans this code, types a name, and picks a seat.
        </p>
        <div style={{ height: 10 }} />
        <button className="btn btn-dark" type="button" onClick={onQr}>
          Join / QR
        </button>
      </section>

      <section className="panel">
        <h3>Players</h3>
        {view.players.map((player) => (
          <div className="player" key={player.id}>
            <div>
              <strong>{player.name}</strong>
              <div className="tiny">{player.online ? "Online" : "Away"}</div>
            </div>
            {isHost ? (
              <select
                value={player.role}
                onChange={(e) => act("setRole", { targetId: player.id, role: e.target.value as Role })}
                style={{ width: 140, margin: 0 }}
              >
                <option value="host">Host</option>
                <option value="contestant">Contestant</option>
                <option value="guesser">Critic</option>
                <option value="lobby">Lobby</option>
              </select>
            ) : (
              <span className="role-chip">{roleLabel(player.role)}</span>
            )}
          </div>
        ))}
      </section>

      {isHost ? (
        <section className="panel">
          <button className="btn btn-gold" disabled={busy || !view.canStart} onClick={() => act("startGame")}>
            Start Game
          </button>
          <div style={{ height: 10 }} />
          <button className="btn btn-dark" disabled={busy || !view.canStart} onClick={onCustom}>
            Custom question
          </button>
          <p className="tiny" style={{ marginTop: 10 }}>
            {view.canStart
              ? `${view.unusedQuestions} unused trivia questions left in the bank.`
              : "Need 1 Host, 1 Contestant, and 4 Critics to start."}
          </p>
        </section>
      ) : (
        <section className="panel">
          <p className="note">
            {view.canStart ? "Seats are filled. Waiting for the Host to start." : "Pick an open seat. The Host starts when 1 Host, 1 Contestant, and 4 Critics are seated."}
          </p>
        </section>
      )}
    </>
  );
}

function HostDashboard({
  view,
  critics,
  busy,
  act,
}: {
  view: PublicView;
  critics: PublicView["players"];
  busy: boolean;
  act: (type: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  const correct =
    view.hostCorrectIndex !== null && view.question ? view.question.choices[view.hostCorrectIndex] : null;
  return (
    <section className="panel">
      <p className="tiny">Host dashboard</p>
      {view.question ? (
        <>
          <h3>{view.question.prompt}</h3>
          <div style={{ height: 10 }} />
          {view.question.choices.map((choice, index) => (
            <div key={choice} className={`choice ${view.hostCorrectIndex === index ? "claimed" : ""}`}>
              {choice}
              {view.hostCorrectIndex === index ? " · correct" : ""}
              {view.claimedIndex === index ? " · contestant pick" : ""}
            </div>
          ))}
        </>
      ) : (
        <p className="note">Waiting for the next question.</p>
      )}
      <p className="note">Correct answer: {correct ?? "—"}</p>
      <p className="note">Contestant pick: {view.claimedAnswer ?? "Still choosing"}</p>
      {view.secretResult ? (
        <div className={view.secretResult === "right" ? "secret-right" : "secret-wrong"}>
          {view.secretResult === "right" ? "Telling the truth" : "Bluffing"}
        </div>
      ) : (
        <p className="note">Truth or bluff unlocks after the Contestant answers.</p>
      )}
      <p className="note">Ladder: {view.runPoints.toLocaleString("en-US")} pts</p>
      <div className="vote-grid" style={{ margin: "12px 0" }}>
        {(view.hostVotes ?? critics.map((c) => ({ playerId: c.id, name: c.name, vote: null }))).map((row) => (
          <div key={row.playerId} className="player">
            <span>{row.name}</span>
            <span className={row.vote ? "locked" : "waiting"}>
              {row.vote === "truth" ? "TRUTH" : row.vote === "bluff" ? "BLUFF" : "Waiting"}
            </span>
          </div>
        ))}
      </div>
      {view.phase === "explaining" ? (
        <button className="btn btn-gold" disabled={busy} onClick={() => act("openVoting")}>
          Open voting
        </button>
      ) : null}
      {view.phase === "voting" ? (
        <button className="btn btn-gold" disabled={busy || view.votesLocked < 4} onClick={() => act("reveal")}>
          Reveal
        </button>
      ) : null}
      {view.phase === "reveal" ? (
        <button className="btn btn-gold" disabled={busy} onClick={() => act("startQuestion")}>
          Next question
        </button>
      ) : null}
    </section>
  );
}

function Answering({
  view,
  busy,
  act,
}: {
  view: PublicView;
  busy: boolean;
  act: (type: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  if (view.you.role === "contestant" && view.question) {
    return (
      <section className="panel">
        <p className="tiny">{view.question.tier} · rung {(view.currentRung + 2) || 1}</p>
        <h3>{view.question.prompt}</h3>
        <div style={{ height: 12 }} />
        {view.question.choices.map((choice, index) => (
          <button key={choice} className="choice" disabled={busy} onClick={() => act("submitAnswer", { choiceIndex: index })}>
            {choice}
          </button>
        ))}
      </section>
    );
  }
  if (view.you.role === "host" && view.question) {
    return (
      <section className="panel">
        <p className="tiny">Host view · Contestant is answering</p>
        <h3>{view.question.prompt}</h3>
        {view.question.choices.map((choice, index) => (
          <div key={choice} className={`choice ${view.hostCorrectIndex === index ? "claimed" : ""}`}>
            {choice}
            {view.hostCorrectIndex === index ? " · correct" : ""}
          </div>
        ))}
      </section>
    );
  }
  return (
    <section className="panel">
        <h3>{view.question?.prompt ?? "Eyes on the Hot Seat"}</h3>
      <p className="note">The Contestant is locking in an answer. Get ready to judge the story.</p>
      {view.question?.choices.map((choice, index) => (
        <div key={choice} className="choice">
          {String.fromCharCode(65 + index)}. {choice}
        </div>
      ))}
    </section>
  );
}

function Explaining({
  view,
  isHost,
  busy,
  act,
}: {
  view: PublicView;
  isHost: boolean;
  busy: boolean;
  act: (type: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  return (
    <section className="panel">
      {view.secretResult ? (
        <div className={view.secretResult === "right" ? "secret-right" : "secret-wrong"}>
          {view.secretResult === "right" ? "RIGHT · Tell the Truth" : "WRONG · Bluff It!"}
        </div>
      ) : (
        <p className="note">Listen to the explanation. Voting opens next.</p>
      )}
      {view.question ? <h3 style={{ marginTop: 12 }}>{view.question.prompt}</h3> : null}
      <p className="note">Claimed answer</p>
      <div className="choice claimed">{view.claimedAnswer}</div>
      {view.you.role === "contestant" ? (
        <p className="note">Sell it out loud. Only you and the Host know if you were right.</p>
      ) : null}
      {isHost ? (
        <button className="btn btn-gold" disabled={busy} onClick={() => act("openVoting")}>
          Open voting
        </button>
      ) : null}
    </section>
  );
}

function Voting({
  view,
  isHost,
  guessers,
  busy,
  act,
}: {
  view: PublicView;
  isHost: boolean;
  guessers: PublicView["players"];
  busy: boolean;
  act: (type: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  const already = view.players.find((p) => p.id === view.you.id)?.voted;
  return (
    <section className="panel">
      {view.secretResult ? (
        <div className={view.secretResult === "right" ? "secret-right" : "secret-wrong"}>
          {view.secretResult === "right" ? "RIGHT · Tell the Truth" : "WRONG · Bluff It!"}
        </div>
      ) : null}
      {view.question ? <h3>{view.question.prompt}</h3> : null}
      <div className="choice claimed">{view.claimedAnswer}</div>
      {view.you.role === "guesser" ? (
        already ? (
          <p className="note">Vote locked. Waiting for the reveal.</p>
        ) : (
          <div className="btn-row">
            <button className="btn btn-truth" disabled={busy} onClick={() => act("submitVote", { vote: "truth" as Vote })}>
              Truth
            </button>
            <button className="btn btn-bluff" disabled={busy} onClick={() => act("submitVote", { vote: "bluff" as Vote })}>
              Bluff
            </button>
          </div>
        )
      ) : (
        <p className="note">Critics are voting on their own phones.</p>
      )}
      {isHost ? (
        <>
          <div className="vote-grid" style={{ margin: "12px 0" }}>
            {guessers.map((g) => (
              <div key={g.id} className="player">
                <span>{g.name}</span>
                <span className={g.voted ? "locked" : "waiting"}>{g.voted ? "Locked in" : "Thinking"}</span>
              </div>
            ))}
          </div>
          <button className="btn btn-gold" disabled={busy || view.votesLocked < 4} onClick={() => act("reveal")}>
            Reveal
          </button>
        </>
      ) : (
        <p className="tiny">{view.votesLocked} of 4 votes locked.</p>
      )}
    </section>
  );
}

function Reveal({
  view,
  busy,
  act,
}: {
  view: PublicView;
  busy: boolean;
  act: (type: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  const reveal = view.reveal;
  if (!reveal) return null;
  return (
    <section className="panel">
      <h3>{reveal.toldTruth ? "They told the truth" : "They bluffed"}</h3>
      <p className="note">Claimed: {reveal.claimedAnswer}</p>
      <p className="note">Correct: {reveal.correctAnswer}</p>
      <p className={reveal.climbed ? "secret-right" : "secret-wrong"}>
        {reveal.caught ? "Caught. Drop to Safe Haven." : `Climb! ${view.runPoints.toLocaleString("en-US")} pts on the ladder.`}
      </p>
      {reveal.votes.map((vote) => (
        <div className="player" key={vote.playerId}>
          <span>{vote.name}</span>
          <span className={vote.accurate ? "locked" : "waiting"}>
            {vote.vote === "truth" ? "Truth" : "Bluff"} · {vote.accurate ? "+500 pts" : "miss"}
          </span>
        </div>
      ))}
      {view.phase === "decision" && view.you.role === "contestant" ? (
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn btn-gold" disabled={busy} onClick={() => act("keepGoing")}>
            Keep Going
          </button>
          <button className="btn btn-dark" disabled={busy} onClick={() => act("bank")}>
            Bank & Walk Away
          </button>
        </div>
      ) : null}
      {view.phase === "decision" && view.you.role !== "contestant" ? (
        <p className="note">Contestant is deciding: Keep Going or Bank.</p>
      ) : null}
      {view.phase === "reveal" && view.you.role === "host" ? (
        <button className="btn btn-gold" disabled={busy} onClick={() => act("startQuestion")}>
          Next question
        </button>
      ) : null}
    </section>
  );
}

function Leaderboard({ view }: { view: PublicView }) {
  return (
    <section className="panel">
      <h3>Leaderboard</h3>
      <table className="board">
        <thead>
          <tr>
            <th>Name</th>
            <th>Hot Seat</th>
            <th>Critic</th>
            <th>Total</th>
            <th>Accuracy</th>
          </tr>
        </thead>
        <tbody>
          {view.scores.map((row) => (
            <tr key={row.playerId}>
              <td>{row.name}</td>
              <td>{row.hotSeatPoints.toLocaleString("en-US")}</td>
              <td>{row.guesserPoints.toLocaleString("en-US")}</td>
              <td>{row.totalPoints.toLocaleString("en-US")}</td>
              <td>{accuracy(row.callsCorrect, row.callsTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Ladder({ view }: { view: PublicView }) {
  return (
    <section className="panel">
      <h3>Ladder</h3>
      <div className="ladder">
        {[...view.ladder].reverse().map((rung, reverseIndex) => {
          const index = view.ladder.length - 1 - reverseIndex;
          return (
            <div key={rung.points} className={`rung ${rung.safeHaven ? "safe" : ""} ${index === view.currentRung ? "current" : ""}`}>
              <span>{rung.label} pts</span>
              <span>{rung.safeHaven ? "Safe Haven" : ""}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
