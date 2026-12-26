"use client";

import { useEffect, useState } from "react";
import { QrJoin } from "./QrJoin";
import type { StageView } from "@/lib/types";

const LETTERS = ["A", "B", "C", "D"];

function roleLabel(role: string): string {
  if (role === "guesser") return "critic";
  return role;
}

function accuracy(correct: number, total: number): string {
  if (!total) return "—";
  return `${Math.round((correct / total) * 100)}%`;
}

async function loadStage(code: string): Promise<StageView> {
  const res = await fetch(`/api/rooms/${code}/screen`, { cache: "no-store" });
  const data = (await res.json()) as StageView & { error?: string };
  if (!res.ok) throw new Error(data.error || "Could not load Big Screen");
  return data;
}

export function BigScreenApp({ initialCode }: { initialCode?: string }) {
  const [code, setCode] = useState((initialCode ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4));
  const [view, setView] = useState<StageView | null>(null);
  const [error, setError] = useState("");
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    const clean = (initialCode ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (clean.length === 4) setCode(clean);
  }, [initialCode]);

  useEffect(() => {
    if (code.length !== 4) return;
    let stop = false;
    const tick = async () => {
      try {
        const next = await loadStage(code);
        if (!stop) {
          setView(next);
          setError("");
        }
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
  }, [code]);

  if (!view) {
    return (
      <main className="stage">
        <p className="brand">Hot Seat Big Screen</p>
        <h1>HOT SEAT</h1>
        <p className="note">{error || "Opening the stage…"}</p>
      </main>
    );
  }

  const rung = view.currentRung >= 0 ? view.ladder[view.currentRung] : view.ladder[0];
  const nextRung = view.ladder[Math.max(view.currentRung + 1, 0)];

  return (
    <main className="stage">
      <header className="stage-top">
        <div>
          <p className="brand">Hot Seat · Big Screen</p>
          <h1 className="stage-title">HOT SEAT</h1>
        </div>
        <div className="stage-meta">
          <span className="pill">{view.code}</span>
          <span className="pill">{nextRung?.label ?? "100"} pts</span>
          {nextRung?.safeHaven ? <span className="pill">Safe Haven</span> : null}
          <button className="pill" type="button" onClick={() => setShowQr(true)}>
            Join / QR
          </button>
        </div>
      </header>
      {error ? <p className="error">{error}</p> : null}

      {view.phase === "lobby" || view.phase === "run_over" ? <StageLobby view={view} /> : null}
      {view.phase === "answering" ? <StageQuestion view={view} rungLabel={nextRung?.label ?? "100"} safe={Boolean(nextRung?.safeHaven)} /> : null}
      {view.phase === "explaining" || view.phase === "voting" ? <StageLocked view={view} /> : null}
      {view.reveal ? <StageReveal view={view} /> : null}
      {view.phase === "decision" ? (
        <section className="stage-banner">Contestant is choosing Keep Going or Bank & Walk Away · {view.runPoints.toLocaleString("en-US")} pts</section>
      ) : null}

      {view.phase !== "lobby" ? <StageScores view={view} compact={view.phase !== "run_over"} /> : null}

      {showQr ? (
        <div className="overlay" onClick={() => setShowQr(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <QrJoin code={view.code} large />
            <button className="btn btn-gold" type="button" onClick={() => setShowQr(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
      <p className="tiny stage-foot">{view.hostNote}</p>
      <span hidden>{rung?.label}</span>
    </main>
  );
}

function StageLobby({ view }: { view: StageView }) {
  return (
    <section className="stage-lobby">
      <div className="stage-qr">
        <QrJoin code={view.code} stage />
      </div>
      <div className="stage-roster">
        <h2>Players</h2>
        <p className="stage-seats">
          Host {view.seats.host}/1 · Contestant {view.seats.contestant}/1 · Critics {view.seats.guesser} (1–8)
        </p>
        {view.players.length === 0 ? <p className="note">Waiting for phones to join…</p> : null}
        {view.players.map((player) => (
          <div className="stage-player" key={player.id}>
            <strong>{player.name}</strong>
            <span>{roleLabel(player.role)}</span>
          </div>
        ))}
        {view.phase === "run_over" ? <StageScores view={view} /> : null}
      </div>
    </section>
  );
}

function StageQuestion({ view, rungLabel, safe }: { view: StageView; rungLabel: string; safe: boolean }) {
  return (
    <section>
      <div className="stage-banner">
        {view.contestantName ?? "Contestant"} is in the Hot Seat · {rungLabel} pts {safe ? "· Safe Haven" : ""} · {view.question?.tier}
      </div>
      <h2 className="stage-question">{view.question?.prompt}</h2>
      <div className="stage-choices">
        {view.question?.choices.map((choice, index) => (
          <div className="stage-choice" key={choice}>
            <span>{LETTERS[index]}</span>
            {choice}
          </div>
        ))}
      </div>
    </section>
  );
}

function StageLocked({ view }: { view: StageView }) {
  return (
    <section>
      <div className="stage-banner locked-banner">
        {view.phase === "voting" ? (view.votesRevealed ? "CRITIC VOTES ARE IN" : "CRITICS ARE VOTING") : "ANSWER LOCKED IN!"}
      </div>
      <h2 className="stage-question">{view.question?.prompt}</h2>
      <div className="stage-choices">
        {view.question?.choices.map((choice, index) => (
          <div className={`stage-choice ${view.claimedIndex === index ? "picked" : ""}`} key={choice}>
            <span>{LETTERS[index]}</span>
            {choice}
          </div>
        ))}
      </div>
      <div className={`stage-critics critics-${Math.min(Math.max(view.criticCards.length, 1), 8)}`}>
        {view.criticCards.map((card) => (
          <div className={`stage-critic ${card.vote ?? ""}`} key={card.playerId}>
            <strong>{card.name}</strong>
            <span>
              {card.vote ? card.vote.toUpperCase() : card.locked ? "Locked In ✓" : "Waiting…"}
            </span>
          </div>
        ))}
      </div>
      {view.votesRevealed ? (
        <p className="stage-tally">
          Truth {view.criticCards.filter((c) => c.vote === "truth").length} · Bluff {view.criticCards.filter((c) => c.vote === "bluff").length}
        </p>
      ) : (
        <p className="note">{view.votesLocked} of {view.criticCards.length} Critics locked in. Votes stay hidden until every Critic is in.</p>
      )}
    </section>
  );
}

function StageReveal({ view }: { view: StageView }) {
  const reveal = view.reveal;
  if (!reveal) return null;
  return (
    <section>
      <div className={`stage-banner ${reveal.caught ? "caught" : "climbed"}`}>
        {reveal.toldTruth ? "TRUTH" : "BLUFF"} · {reveal.caught ? "GOT CAUGHT" : "CLIMBED"}
      </div>
      <h2 className="stage-question">Correct answer: {reveal.correctAnswer}</h2>
      <p className="note">Contestant picked {reveal.claimedAnswer}</p>
      <div className={`stage-critics critics-${Math.min(Math.max(reveal.votes.length, 1), 8)}`}>
        {reveal.votes.map((vote) => (
          <div className={`stage-critic ${vote.vote}`} key={vote.playerId}>
            <strong>{vote.name}</strong>
            <span>
              {vote.vote.toUpperCase()} · {vote.accurate ? "+500 pts" : "miss"}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function StageScores({ view, compact = false }: { view: StageView; compact?: boolean }) {
  return (
    <section className={`stage-scores ${compact ? "compact" : ""}`}>
      <div>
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
      </div>
      <div className="ladder">
        {[...view.ladder].reverse().map((item, reverseIndex) => {
          const index = view.ladder.length - 1 - reverseIndex;
          return (
            <div key={item.points} className={`rung ${item.safeHaven ? "safe" : ""} ${index === view.currentRung ? "current" : ""}`}>
              <span>{item.label} pts</span>
              <span>{item.safeHaven ? "Safe Haven" : ""}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
