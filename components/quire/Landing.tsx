'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useState } from "react";
import {
  ArrowRight, ArrowUpRight, Check, ChevronDown, Command, FileText, Link2, Mic, Network,
  Play, Pause, Plus, Search, SearchCheck, SquarePen, Star, Zap, ShieldCheck, Layers,
} from "lucide-react";
import { Mark } from "./Mark";

const PREVIEW_NOTES: Record<string, { icon: string; title: string; body: React.ReactNode }> = {
  noticing: {
    icon: "☀️",
    title: "The art of noticing",
    body: (
      <>
        <p>The more attention I pay to the little things, the more ideas seem to find me. Maybe creativity starts with looking a little longer.</p>
        <h3>An experiment for this week</h3>
        <p>Take a different route home every day. Photograph one thing I would normally walk past. Write down what made me stop.</p>
        <p>On Sunday, put the five photos side by side. Is there a thread between them?</p>
      </>
    ),
  },
  walks: {
    icon: "🌿",
    title: "Morning walks",
    body: (
      <>
        <p>Twenty minutes, no headphones. The walk <em>is</em> the thinking.</p>
        <h3>What I've noticed</h3>
        <p>Herons at the same bend every morning. Ideas arrive around minute twelve, never minute two.</p>
        <p>Same experiment as the noticing essay — different shoes.</p>
      </>
    ),
  },
  dolomites: {
    icon: "🏔️",
    title: "Dolomites itinerary",
    body: (
      <>
        <p>Five days, rifugio to rifugio. Bags packed Friday night, train Saturday 7:12.</p>
        <h3>Day by day</h3>
        <p>Tre Cime at sunrise, a via ferrata intro, one slow rest day in Cortina bookshops.</p>
      </>
    ),
  },
  reading: {
    icon: "📚",
    title: "Reading list",
    body: (
      <>
        <p>A table for everything in progress, finished, and longed-for.</p>
        <h3>Currently reading</h3>
        <p>Four Thousand Weeks — a book about time that keeps making me put the clock away.</p>
      </>
    ),
  },
};

const WAVE = [35, 55, 80, 45, 65, 90, 50, 70, 40, 85, 60, 75, 42, 95, 55, 68, 38, 80, 58, 72, 48, 88, 52, 66, 44, 78, 56, 84, 46, 64, 40, 74];

export function Landing({ onStart, onOpenApp }: { onStart: () => void; onOpenApp: () => void }) {
  const [checks, setChecks] = useState([true, false, false]);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<keyof typeof PREVIEW_NOTES>("noticing");
  const note = PREVIEW_NOTES[active]!;

  const navTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="landing">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Quire home" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <Mark size={34} /> Quire
        </a>
        <nav className="site-links" aria-label="Primary">
          <button onClick={() => navTo("features")}>Features</button>
          <button onClick={() => navTo("how")}>How it works</button>
          <button onClick={() => navTo("faq")}>FAQ</button>
        </nav>
        <button className="btn btn-primary" onClick={onOpenApp}>
          Open app <ArrowUpRight size={16} />
        </button>
      </header>

      <main id="top">
        <section className="hero">
          <div className="scraps" aria-hidden="false">
            <div className="scrap scrap-idea">
              <div className="paper-card">
                <span className="tape" />
                <strong>Ideas for later</strong>
                <div>Slow Sunday newsletter. One noticed thing, every week.</div>
              </div>
            </div>
            <div className="scrap scrap-today">
              <div className="paper-card">
                <svg className="paperclip-svg" width="24" height="48" viewBox="0 0 42 83" style={{ top: -22, left: -10, transform: "rotate(-8deg)" }} aria-hidden="true">
                  <path d="M10 34V18c0-17 24-19 24-1v46c0 20-28 20-28 1V29c0-12 19-14 19 0v30c0 7-9 7-9 1V34" stroke="#e2574c" strokeWidth="4.5" fill="none" strokeLinecap="round" />
                </svg>
                <strong>Today</strong>
                {[["Morning pages", 0], ["Read 10 pages", 1], ["Sketch ideas", 2]].map(([label, i]) => (
                  <button
                    key={label as string}
                    className={`scrap-check ${checks[i as number] ? "done" : ""}`}
                    onClick={() => setChecks((c) => c.map((v, j) => (j === i ? !v : v)))}
                    aria-pressed={checks[i as number]}
                  >
                    <span className="box">{checks[i as number] ? <Check size={12} strokeWidth={3.5} /> : null}</span>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="scrap scrap-voice">
              <div className="paper-card voice-card">
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, color: "var(--ink-2)" }}>
                  <Mic size={14} /> Voice memo <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--ink-3)" }}>0:08</span>
                </span>
                <div className={`wave ${playing ? "playing" : ""}`} aria-hidden="true">
                  {WAVE.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 40}ms` }} />)}
                </div>
                <button className="play-btn" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
                  {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? "Playing…" : "Play memo"}
                </button>
              </div>
            </div>
          </div>

          <h1>
            A second brain<br />
            for your{" "}
            <span className="under">
              ideas.
              <svg viewBox="0 0 270 27" preserveAspectRatio="none" aria-hidden="true">
                <path d="M3 20C61 1 187-4 265 11q6 2 1 5C175 6 85 11 5 26q-6 .5-2-6Z" fill="var(--q-accent)" opacity="0.9" />
                <path d="M53 23C95 10 195 7 236 15q4 1 2 3-94-7-185 5Z" fill="var(--q-accent)" opacity="0.55" />
              </svg>
            </span>
          </h1>
          <p>Quire brings your notes, links, and ideas together in one calm, connected space — so nothing slips away.</p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={onStart}>
              Get started free <ArrowRight size={17} />
            </button>
            <button className="btn btn-ghost" onClick={() => navTo("preview")}>
              <Play size={15} /> See it in action
            </button>
          </div>
          <p className="hero-note">Free to start — your notes sync securely to your account.</p>
        </section>

        <section className="preview-wrap" id="preview" aria-label="Explore a sample notebook">
          <div className="preview-shell">
            <aside className="preview-side">
              <div className="ws"><Mark size={22} /> My workspace</div>
              <button className="preview-item" onClick={onOpenApp}><Search size={15} /> Search</button>
              <button className="preview-item" onClick={onOpenApp}><SquarePen size={15} /> New note <Plus size={14} style={{ marginLeft: "auto" }} /></button>
              <button className="preview-item" onClick={onOpenApp}><Star size={15} /> Favorites</button>
              <h4>Recent notes</h4>
              {(Object.keys(PREVIEW_NOTES) as (keyof typeof PREVIEW_NOTES)[]).map((k) => (
                <button key={k} className={`preview-item ${active === k ? "sel" : ""}`} onClick={() => setActive(k)}>
                  <FileText size={15} /> {PREVIEW_NOTES[k]!.title}
                </button>
              ))}
            </aside>
            <div className="preview-main">
              <div className="crumb">All notes <span aria-hidden="true">›</span> <span style={{ color: "var(--ink)" }}>{note.title}</span></div>
              <h2><span aria-hidden="true">{note.icon}</span> {note.title}</h2>
              {note.body}
              <button className="btn btn-accent btn-sm" style={{ marginTop: 8 }} onClick={onOpenApp}>
                Open in the app <ArrowUpRight size={14} />
              </button>
            </div>
            <aside className="preview-related">
              <h4><Network size={15} /> Connections</h4>
              <svg viewBox="0 0 262 150" className="graph-svg" aria-hidden="true">
                <path d="M30 40L86 24M30 40L64 68M86 24L132 78M86 24L64 68M86 24L192 30M132 78L192 30M132 78L238 70M132 78L80 108M132 78L120 132M132 78L190 118M64 68L80 108M192 30L156 14M238 70L214 96M80 108L120 132" stroke="var(--line-2)" strokeWidth="1.3" fill="none" />
                <circle cx="30" cy="40" r="8" fill="#8898f9" />
                <circle cx="86" cy="24" r="11" fill="#a695ef" />
                <circle cx="132" cy="78" r="14" fill="#5274fc" />
                <circle cx="192" cy="30" r="9" fill="#ffad69" />
                <circle cx="238" cy="70" r="8" fill="#9d94f3" />
                <circle cx="80" cy="108" r="10" fill="#ffb86f" />
                <circle cx="120" cy="132" r="8" fill="#c693ed" />
                <circle cx="64" cy="68" r="7" fill="#90c5fd" />
                <circle cx="190" cy="118" r="8" fill="#86c9aa" />
                <circle cx="156" cy="14" r="6" fill="#80cba2" />
                <circle cx="214" cy="96" r="6" fill="#f6b6cc" />
              </svg>
              <h4 style={{ marginTop: 16 }}><Link2 size={14} /> Linked notes</h4>
              {["Morning walks", "Reading list", "Dolomites itinerary"].map((t) => (
                <button key={t} className="link-item" onClick={onOpenApp}><FileText size={14} /> {t}</button>
              ))}
            </aside>
          </div>
        </section>

        <section className="features" id="features">
          <h2>Everything in one calm place.</h2>
          <p className="sub">Notes, projects, reading and half-formed ideas — connected, searchable, and instant.</p>
          <div className="feature-grid">
            <div className="feature-card">
              <span className="fic"><Layers size={19} /></span>
              <h3>Blocks that just flow</h3>
              <p>Type <b>/</b> for headings, to-dos, quotes and code. Press Enter and keep writing. No toolbars shouting for attention.</p>
              <div className="hint"><span className="kbd">/</span><span className="kbd"># space</span><span className="kbd">Enter</span></div>
            </div>
            <div className="feature-card">
              <span className="fic"><Command size={19} /></span>
              <h3>Search at the speed of thought</h3>
              <p>Every page, one keystroke away. Jump, create, or switch views without touching the mouse.</p>
              <div className="hint"><span className="kbd">Ctrl K</span><span className="kbd">Ctrl N</span><span className="kbd">?</span></div>
            </div>
            <div className="feature-card">
              <span className="fic"><Network size={19} /></span>
              <h3>Notes that connect themselves</h3>
              <p>Link pages with <b>[[double brackets]]</b> and watch a living map of your thinking grow in the side panel.</p>
              <div className="hint"><span className="chip">[[Morning walks]]</span></div>
            </div>
            <div className="feature-card">
              <span className="fic"><SearchCheck size={19} /></span>
              <h3>Tables and boards, built in</h3>
              <p>Turn any page into a database for reading lists, projects or trackers. Drag cards between stages on the board.</p>
              <div className="hint"><span className="chip">Table</span><span className="chip">Board</span></div>
            </div>
            <div className="feature-card">
              <span className="fic"><Zap size={19} /></span>
              <h3>Fast, down to the keystroke</h3>
              <p>No spinners, no laggy panes. Quire is a single-page app that saves as you type and opens instantly.</p>
              <div className="hint"><span className="chip">Autosaves as you type</span></div>
            </div>
            <div className="feature-card">
              <span className="fic"><ShieldCheck size={19} /></span>
              <h3>Yours, synced to your account</h3>
              <p>Notes are backed by Convex and tied to your account. Export everything to a file whenever you like — no lock-in, ever.</p>
              <div className="hint"><span className="chip">Export anytime</span></div>
            </div>
          </div>
        </section>

        <section className="how" id="how">
          <h2>Set up in under a minute.</h2>
          <p className="sub">Three small steps and you are writing. That is the whole onboarding.</p>
          <div className="how-grid">
            <div className="how-card">
              <div className="n">1</div>
              <h3>Say hello</h3>
              <p>Your name and a workspace name, then a free account. That is all we ask — nothing to verify.</p>
            </div>
            <div className="how-card">
              <div className="n">2</div>
              <h3>Pick a starting shape</h3>
              <p>Blank page, daily journal, project plan, reading list — or skip and start empty. You can change everything later.</p>
            </div>
            <div className="how-card">
              <div className="n">3</div>
              <h3>Start writing</h3>
              <p>We seed a few sample notes so you can see linking and databases in action. Delete them whenever you're ready.</p>
            </div>
          </div>
          <div style={{ textAlign: "center", marginTop: 34 }}>
            <button className="btn btn-primary" onClick={onStart}>Start your second brain <ArrowRight size={16} /></button>
          </div>
        </section>

        <section className="faq" id="faq">
          <h2>Good to know.</h2>
          {[
            ["What is a second brain?", "It's a collection of notes you can think with. Write down a passing idea, link it to a project or a book, and come back to the whole thread when you need it."],
            ["Where are my notes stored?", "Quire saves everything to your account, backed by Convex — so your notes are there on any device you sign in on. Use Export in Settings to keep a portable backup file."],
            ["How do I connect notes?", "Type [[ and a page name inside any note. Quire turns it into a link and shows the connection, plus everything linking back to you, in the Connections panel."],
            ["Can it hold tables and projects?", "Yes. Create a page from the Reading list or Tracker template to get a database with table and board views, editable cells, and drag-between-stages cards."],
            ["Is it really fast?", "Pages open instantly and typing never waits on a network round-trip — saving happens quietly in the background as you write."],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q} <ChevronDown size={17} style={{ color: "var(--ink-3)", flex: "none" }} /></summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>

      <footer className="landing-footer">
        <div className="inner">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Mark size={20} /> <b style={{ color: "var(--ink)" }}>Quire</b> — a second brain for your ideas.</span>
          <span>Notes sync to your account. Export anytime.</span>
          <button className="btn btn-quiet btn-sm" onClick={onStart}>Get started <ArrowRight size={14} /></button>
        </div>
      </footer>

    </div>
  );
}
