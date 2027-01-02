# continue-learning

English | [简体中文](https://github.com/LiuZhiDun/continue-learning/blob/main/README.md)

**Take your time. I'll stay with you while you learn.**

[![CI](https://github.com/LiuZhiDun/continue-learning/actions/workflows/ci.yml/badge.svg)](https://github.com/LiuZhiDun/continue-learning/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/LiuZhiDun/continue-learning)](https://github.com/LiuZhiDun/continue-learning/releases/latest)
[![npm](https://img.shields.io/npm/v/continue-learning?label=npm)](https://www.npmjs.com/package/continue-learning)
[![License](https://img.shields.io/github/license/LiuZhiDun/continue-learning)](https://github.com/LiuZhiDun/continue-learning/blob/main/LICENSE)

Your AI learning companion, here to learn with you in DSH. Your agent explains and demonstrates, guides you through active recall, and helps you check your understanding against sources to fill the gaps. FSRS spaced repetition schedules reviews, and what you understand becomes a portable Markdown knowledge base you can take with you. Runs locally. No comparisons, no rushing, no anxiety—learning at your pace, with people at the heart.

> Status: `0.6.6` (stable release). 41 tools · 10 screens + global settings · 2 entry points · 646 unit regression tests + 66 acceptance cases · MIT · local-only data · no network access.

![Start](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/01-start-dark.jpg)

<p align="center"><sub>Start screen: learn first, then recall — how much to review, where this cycle's goals stand, and where to begin next.</sub></p>

## Have you ever run into this?

- **"I clearly understood it at the time"**: The AI explained the mechanism perfectly. A week later, facing the same problem, all that is left in your head is "I think I've seen this before."
- **"Saved it, but never opened it again"**: Articles, courses, and notes keep piling up, while what you can actually retrieve keeps shrinking.
- **"Finished the cards — now what?"**: You remember a few isolated points, but cannot explain a complete page of understanding or carry it into your next project.

`continue-learning` solves just one thing: **helping what you understood in a conversation stay with you — so you can recall it next time and take it with you.**

---

## What it is

- **A coach who takes the time to help you learn — and to wait for your own answer — not a content platform or an agent memory plugin**: You are the one who actually learns and remembers. The agent explains, demonstrates, and gives feedback; it does not extract facts into a vector database. No course sales, no built-in question bank, and no uploads required — the material comes from the work you are doing and the conversation.
- **The agent coaches you through a learning loop**: Set goals → diagnose your starting point → build a staged path → read an introduction, see a demonstration, and confirm understanding → then recall from memory and turn it into cards → wrap up with a walkthrough → review the stage. Learn before you recall, and only ask questions once you understand. The Today plan suggests how much to review and what to learn next; the decision is always yours.
- **Looks at the source and points together, and leaves scheduling to [FSRS](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler)**: Every card requires a source, and external sources require criteria. For other sources without criteria, the plugin suggests adding them and uses the reference points and source summary as the basis. The agent first restates your meaning, then explains point by point which points came up in your answer and which you may want to add. The four buttons only record how the recall felt at that moment. FSRS only decides when a card should next appear; it does not write cards or judge your ability.
- **State lives only on your local disk**: Cards, reviews, pages, and plans are JSONL files in your workspace. Knowledge pages are readable Markdown that can be exported as OKF. There is no cloud sync, and the plugin makes no network requests at runtime.

## Five promises we make to you

Being human-centered is not a slogan. It is five things we hold ourselves to in the product — and five things you can hold us to.

### 1. Learn in the conversation, without leaving what you are doing

You are already reading code, looking things up, breaking down a design, or solving a concrete problem with an agent. When something is worth remembering, just say "turn this into a card" and learning happens right then. We do not build a fragmented workflow of "go to another app to create a deck, then come back to work."

### 2. Think it through yourself first, then see what you might add

When a card appears, you first try to recall the answer yourself. After you answer, the agent restates your meaning, then compares your answer point by point against the **criteria** (or the reference points when there are none) and the **source**, saying which points came up and which you may want to add. If something is not coming back or you want another look, the agent explains it again and checks that you understand before moving on. The four buttons — did not recall it, partly recalled it, recalled it, recalled it easily — only record how the recall felt at that moment. They are self-reported, never a label about your ability or pace.

### 3. Your learning data stays in your hands

- Learning state is stored as **append-only JSONL** under `<workspace>/.continue-learning/`. **One workspace is one learning project**; switching workspaces does not mix data.
- Every card requires a **source** (conversation, code, page, article, or self-assessment). External sources are encouraged to include quotes and links, so every piece of feedback is traceable.
- The plugin does not access the network, read conversation transcripts, or read the contents of your editor or project files. It writes to disk only when you call a learning tool.
- One-click export/import, read-only mode, and [OKF](https://okf.md/spec/) knowledge-package export mean your knowledge is never locked into a cloud service.

### 4. You set the pace — we won't use anxiety to keep you coming back

How much to learn each day is a suggestion — "how many cards, about how many minutes, and why" — not an assignment. You can adjust it, reschedule, or decide that today is enough. Streaks allow grace days, and a break does not trigger a lecture — the first thing you hear when you come back is "good to have you back." We do not trade your attention for leaderboards, energy bars, or anxiety; we would rather have one moment of genuine understanding be the reason you choose to return.

### 5. Go beyond remembering: let understanding become something you can carry

Cards remember individual points; knowledge pages remember the bigger picture. After a module or a review round, the agent first checks for duplicates, then proactively drafts a knowledge page with diagrams, examples, common pitfalls, and memory hooks (you see the draft first; publishing and merging always need your confirmation). Pages support `[[slug]]` links and backlinks, line-level revision diffs, and health checks, and can be exported in OKF structure to [Obsidian](https://obsidian.md/) for long-term use.

### How we build it: thin plugin, strong protocol; explainable and reversible

The plugin provides only 41 single-purpose tools and a readable protocol. The actual teaching judgment happens in conversation with the agent. Data formats are simple, diffable, and easy to back up. Every new feature has to answer three questions first: which part of the core loop it serves, whether it crosses a hard boundary, and what we would lose without it. We would rather do less than let complexity take over.

---

## Highlights at a glance

| Highlight | What it means for you |
|---|---|
| **Goals → diagnosis → path** | Instead of dumping a pile of cards on you, it first asks what you want to learn, what "done" looks like, and how much time you have each week. It then breaks the goal into stages, chapters, and sections based on your starting point, so progress and the next chapter are always clear. |
| **A Today plan that teaches before it asks for recall** | Open it each day to see how many old cards to review, how many new items are available today, how many more are waiting in the library, about how many minutes it will take, and why. Recall old cards first; for new material, learn before you recall. |
| **Recall with traceable sources** | Every card requires a source, and external sources also require criteria. No vague "I think you got it right" — only which points came up in your answer and which you may want to add. The Revisits screen groups recall notes so you can decide whether a different question would help. |
| **FSRS spaced scheduling** | The 0–5 scale is a self-report used by the scheduler; FSRS decides when a card comes back based on that report and the scheduling rules, without turning how it felt into a claim about your ability. A seven-day workload chart shows which days will be busier. |
| **Knowledge pages and a knowledge base** | One page per concept, with text and visuals. Draft/published views, revision diffs, links and backlinks, health checks, and incremental OKF export. The knowledge base uses the same sans-serif UI typography as the rest of the workbench and supports local keyword search across published pages and pending drafts. |
| **Light, unobtrusive companionship** | Streaks with grace days, a weekly budget, and a one-sentence wrap-up. No nagging about broken streaks, no ad-like pop-ups, and no extra account required. |
| **Built for agents** | A "Continue Learning" toggle by the composer plus a workbench in the session top bar or right sidebar. The same workbench follows workspace switches, and a session round can be resumed after an interruption. |
| **Chinese and English + dark and light themes** | Switch the interface instantly between Chinese and English. Nine themes with automatic light/dark following the Agent; common screens are readable in both light and dark modes. |

---

## How it differs from common learning tools

| Form | Where content comes from | Recall and feedback | Scheduling | What it leaves behind | Relationship to conversation |
|---|---|---|---|---|---|
| Traditional card/deck tools | You enter cards or import decks yourself | Mostly self-checking against an answer | Mature spaced-repetition algorithms | Decks | Learning happens in a separate app outside your work |
| AI card/question generators | Bulk generation after uploading material | Generates questions or conversational practice | Depends on the product | Question sets / chat logs | Often a standalone chat or page that is easy to disconnect from the current task |
| Online courses / classroom platforms | The platform's curriculum | Assignments and stage assessments | Course timetable | Chapters / certificates | Requires dedicated time to enter a course |
| Note-taking / knowledge-base software | You write and organize notes | Usually not responsible for active recall | Usually not responsible for scheduling | Pages and bidirectional links | Great for storage; you have to start review yourself |
| **continue-learning** | **The current conversation, code, documents, books, and your own understanding** | **The agent restates your meaning and looks at the source and points together; four self-report buttons** | **FSRS, automatically added to your daily queue** | **Cards + illustrated knowledge pages + an OKF knowledge base** | **Happens inside the agent session and is isolated per workspace** |

> We do not try to replace course platforms, note-taking apps, or deck communities that focus on producing content. We fill the missing link: **connecting the understanding that just happened in conversation to a loop of recall, scheduling, and distillation.**

## Who it is for

- **People who keep learning through projects and conversations**: reading docs, exploring code, or studying a new field, and wanting to still use that knowledge days later.
- **People who want to turn understanding into a personal knowledge system**: not satisfied with saved links, but wanting pages that explain things clearly, include diagrams, and can be exported.
- **People who care about privacy and data ownership**: wanting learning records on their own disk, not uploaded, not used for training, and not dependent on a particular cloud service.
- **People using agent workspaces, subagents, or automation**: wanting goals, plans, and review progress to carry across sessions instead of starting from zero every time.

**It may not be for you if** you want ready-made question banks and course content; you need cloud sync, multi-user collaboration, or social rankings; or you want to upload a PDF and have an entire course generated automatically without participating in the conversation at all.

---

## Get started in 30 seconds

1. **Install**: Search for "continue-learning" in the agent plugin marketplace, install it, and reload the plugin. You can also download a local package from the repository's Releases page and install that (see "Installation and upgrades" below).
2. **Open a workspace**: Go to the project workspace where you want to learn and switch on "Continue Learning" to the left of the composer. `.continue-learning/` is created only on the first real use; no directory is created out of thin air.
3. **Just say what you want**: Tell the agent in conversation what you want to learn or what problem you want to solve.
4. **Follow one round**: The first round asks about your goal and starting point, then offers a path and a suggestion for today. For each card, recall the answer first, then look at the reference points, criteria, and any follow-up explanation.
5. **Watch progress in the UI**: The "Continue Learning" tab at the top of the session or the right-sidebar panel opens the same workbench — Start, Path, Today, To review, Revisits, Trends, Knowledge base, Ideas, and Wrap up.

### Things you can say

- "I want to learn agent architecture so I can design an agent with tool calling on my own. I have about 5 hours a week. Help me diagnose my starting point and plan a path first."
- "Let's start today's learning."
- "Let me recall what I learned yesterday first. For the parts that did not come back, don’t rush to explain — give me the reference points and let me think."
- "Walk me through how the three cards from this round connect, then have me restate each one."
- "Turn these three points into a draft knowledge page with diagrams. Show me the draft before publishing."
- "What have I been revisiting over the past 30 days? What recall notes might help me try a different question?"
- "Summarize what I've been learning lately and export the knowledge base."

You can say "that's enough for today," "skip this card," or "reschedule" at any time. There will be no follow-up pressure.

---

## How it works

```mermaid
flowchart LR
  U[You say what you want to learn] --> G[Three goal questions]
  G --> D[Starting-point diagnosis]
  D --> P[Path: stages / chapters / sections]
  P --> T[Today's suggestion + one card at a time]
  T --> R[Recall first + four self-report buttons + look at the source together]
  R --> F[Wrap up: what connected / seed]
  F --> S[Stage review]
  F --> C[Distill: knowledge page / idea]
  C -.distillation feeds back.-> R
```

- **Four steps of the loop**: Capture (create cards with a question, source, and evidence; external sources must include criteria) → Compare (recall first, then the agent restates your meaning and looks at what came up and what you may want to add, referring back to the source, criteria, and key points) → Schedule (FSRS decides when to show the card again) → Distill (knowledge pages, ideas, and the knowledge base).
- **Every card must be traceable**: It comes from conversation, code, a page, or an article. If there is no source, write `self` (self-assessment).
- **One page, one concept**: Knowledge pages have draft and published states, revision history, and line-level diffs. They combine text and visuals, adding small diagrams, examples, pitfalls, memory hooks, and — when useful, such as for software topics — [Python](https://www.python.org/) pseudocode.
- **Seven recorded steps + two read-only checks**: `cl_loop_check` checks seven steps against real learning records: set a goal, diagnose your starting point, plan a path, start learning, record how recall felt, wrap up, and distill. Stage review and knowledge-base maintenance are read-only checks you can do at any time; they are not completion marks and do not block the next step.
- **Light gamification**: Streaks with grace days, chapter/section progress, and one daily reason for the plan. No leaderboards, coins, point deductions, or broken-streak punishments.
- **Appearance and themes**: Nine themes + custom colors + background images, with light/dark following the agent. Instant Chinese/English switching. Global settings and workspace settings are kept separate.
- **Knowledge pages**: Drafts awaiting review come first and show a short summary preview in the list; selecting any draft card opens its complete read-only detail view, so a new draft can be read in full and a newer draft of a published page takes you to the new version with the published one still available to switch back to. After a draft is published, the next refresh or status poll follows the actual published state and clears the draft-only badge instead of leaving stale labels behind. Published pages show a summary with incoming and outgoing link counts. Opening one gives a calm long-form reading view with clickable `[[slug]]` links, followed by source links, the references actually written in published text, and related ideas kept separate as leads only. Revision history expands to show the previous version and the diff. The knowledge base also offers read-only local keyword search across titles, tags, slugs and plain body text of published pages and pending drafts. Multiple terms are combined with AND, English matching is case-insensitive, title matches rank first, and results distinguish published pages from drafts with safe highlighted snippets; selecting a result opens its read-only detail view. The Relations view draws a one-hop local graph by default, distinguishes mutual references from one-way mentions with arrow direction, lets you click any node to change focus, and provides complete text lists as an alternative. Markdown supports tables, task lists, code, and workspace images (SVG/PNG and GIF when needed). The panel is read-only; links come only from explicit `[[链接]]` in published bodies — no guessed semantic relations and no suggestions written back into the graph. Drafting, publishing, and merging remain in conversation through `cl_page_*`; OKF export, health checks, and [Obsidian](https://obsidian.md/) export are still available.
- **Runtime logs**: Off by default. When enabled, logs are written to `~/.continue-learning/log.jsonl` (512 KB rotation, kept for 7 days) and can be exported from global settings. They do not include conversation text.

---

## Ten screens at a glance

| Screen | What it helps with | What you see |
|---|---|---|
| Start | Where do I begin today? | Goals and progress, today's overview, the learning loop, and a capability overview |
| Path | Which chapters do I need to learn, and where am I now? | A stage → chapter → section tree, completion, and details for nodes within a chapter; reorder nodes at the same level |
| Today | What should I learn today, and why? | Today's suggestion (cards/minutes/reason), today's progress, the learn-first-recall-next entry point, the old-card list, and the past 7 days' rhythm. When zero new cards are actually available, the panel and receipts separate the new-card quota, library stock, and remaining daily overall cap so you can see which limit applies. |
| To review | Which old cards are due to come back? | Due today / overdue / next 6 days, a 7-day schedule starting today, a breakdown bar, and sorting by stage or time |
| Revisits | What keeps coming to mind or feels worth another look? | Times you wanted another look over the last N days (30 by default), recall-note mix and tag hit rates, the wording of cards you have been revisiting, reference points and criteria, and optional next steps |
| Trends | How has my rhythm been lately? | Last 7 days' learning and revisit events, new and distinct cards involved, 7-day learning/revisit bars, a 28-day heatmap of recall records by day, what you have been revisiting, and optional next steps |
| Knowledge base | What have I distilled? | Drafts awaiting review first, then published pages; a long-form reading view with sources, link context, lead-only suggestions and revisions; an interactive one-hop relationship graph with text alternatives, health checks, and export |
| Ideas | Which hypotheses still need checking? | A four-column board: To verify / verified / refuted / archived. Drag to change status; hover or focus to read the full text |
| Wrap up | How do I close out today? | Rounds, recall records and distinct cards recalled today / connected today / streak / due to revisit, stage review, the questions connected today, and in-conversation wrap-up and distillation entry points |
| Settings | How do I learn at my own pace? | Workspace settings (daily cap, new cards per day, guidance mode, knowledge-base directory, etc.) and the global settings entry point |

Global settings hold appearance (theme, language, background), runtime-log debugging, and about info. Guidance mode, learning path, pacing, knowledge-base directory, read-only mode, and reminders belong to the current workspace. Learning data and reminders always stay with the workspace; global settings never store learning records.

### 41 tools, grouped by loop stage (excerpt)

| Area | Representative tools |
|---|---|
| Goals, diagnosis, and path | `cl_goal` `cl_diagnose` `cl_plan` `cl_stage_review` `cl_loop_check` |
| Today and learning sessions | `cl_today` `cl_review_queue` `cl_start_session` `cl_next_card` `cl_record_review` `cl_finish_session` |
| Cards and search | `cl_add_cards` `cl_list_cards` `cl_search_cards` `cl_recall` `cl_context_brief` |
| Review management | `cl_reschedule` `cl_errors` `cl_weekly` `cl_coach_status` `cl_optimize` `cl_reminder` |
| Distillation and knowledge base | `cl_capture` `cl_page_get` `cl_page_list` `cl_page_upsert` `cl_page_review` `cl_page_health` `cl_page_export` `cl_graph` |
| Ideas and backup | `cl_ideas` `cl_export` `cl_import` `cl_import_obsidian` |
| Settings and environment | `cl_settings_set` `cl_learning_home` `cl_code_map` `cl_check_sources` |

For the complete list and input/output contracts, see [docs/FEATURES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/FEATURES.md).

---

## Interface

Real screenshots from the `demo-project` demo workspace (one set each for dark/light themes; no settings page or real learning data; for all screenshots see [docs/screenshots/](https://github.com/LiuZhiDun/continue-learning/tree/main/docs/screenshots/)):

### Right-side panel (alongside the conversation)

![Right-side panel](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/00-side-panel-dark.jpg)

<p align="center"><sub>The Continue Learning panel docked on the right: finish learning in conversation, then glance up to see today, your path, and goal progress.</sub></p>

### Three core screens (dark)

| Path | Knowledge base |
|---|---|
| ![Path](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/02-path-dark.jpg) | ![Knowledge base](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/07-knowledge-pages-dark.jpg) |
| **Today** | **To revisit / Revisits** |
| ![Today](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/03-today-dark.jpg) | ![Revisits](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/05-errors-dark.jpg) |

### Dark theme overview

![Start](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/01-start-dark.jpg)

![Path](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/02-path-dark.jpg)

![Today](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/03-today-dark.jpg)

![To review](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/04-review-dark.jpg)

![Revisits](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/05-errors-dark.jpg)

![Trends](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/06-trends-dark.jpg)

![Knowledge base](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/07-knowledge-pages-dark.jpg)

![Knowledge page detail](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/08-knowledge-page-detail-dark.jpg)

![Ideas](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/12-ideas-dark.jpg)

![Wrap up](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/13-finish-dark.jpg)

### Light theme

![Start light](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/01-start-light.jpg)

![Path light](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/02-path-light.jpg)

![Today light](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/03-today-light.jpg)

![Knowledge base light](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/07-knowledge-pages-light.jpg)

![Wrap up light](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/13-finish-light.jpg)

---

## Installation and upgrades

- **Plugin marketplace (recommended)**: Agent → Plugin marketplace → search for "continue-learning" → install → reload the plugin.
- **Local package**: Run `npm pack`, then choose the local-package install option on the agent's plugin page. You can also connect this repository to the local plugin directory according to the agent plugin development documentation.
- **npm package page**: [continue-learning](https://www.npmjs.com/package/continue-learning).
- **Install from npm (with DSH CLI installed)**: Choose the profile that matches the client you use, run the command in a terminal, and restart or reload the plugin afterwards:
  - **DSH Desktop (desktop client)**: uses the `desktop` profile:
    ```bash
    dsh plugin --profile desktop add continue-learning@latest
    ```
  - **DSH Web (browser UI / standalone CLI)**: uses the `web` profile:
    ```bash
    dsh plugin --profile web add continue-learning@latest
    ```
  These two commands install into their respective profiles. If the profile you actually use is not named `desktop` or `web`, substitute its real name. If you still cannot see the plugin after restarting, first confirm that the installed profile is the same one the current client uses.

  Both commands install the current `latest` stable release from npm. To check the current latest version:
  ```bash
  npm view continue-learning version
  ```
  If a release is very recent and the command still resolves to an older version, replace `@latest` with a specific version number (for example, `@0.5.20`).
- **Upgrades**: Update from the marketplace or install the new version from npm, then reload the plugin. Learning data, goals, and pages live in the workspace's `.continue-learning/` directory, so upgrading neither migrates nor loses them. When `schemaVersion` changes, data is migrated automatically with a backup.
- **Uninstall**: Removing the plugin does not delete learning data in any workspace.

## Data and privacy

| Data | Location | Notes |
|---|---|---|
| Learning data (cards/reviews/pages/ideas/plans) | `<workspace>/.continue-learning/` | One store per world; nothing leaks across workspaces |
| Page source illustrations | `<workspace>/.continue-learning/assets/` | Knowledge-page bodies reference images by paths relative to the workspace; export copies them to `assets/` in the knowledge-base directory |
| Knowledge-base output (Markdown pages) | `<workspace>/learning/` (default; can point to a separate knowledge-base directory) | Not written into the hidden state directory; precedence: user setting → `<workspace>/learning/` → a knowledge-base layout at the workspace root |
| Global configuration (appearance/language/debugging) | `~/.continue-learning/` | Does not change with workspace |

- **No network access**: The plugin makes no network requests at runtime.
- **No host content is read**: It does not read conversation transcripts, editor contents, or project file contents; it records only source paths and titles, never the body text.
- **No directory is created automatically**: The directory appears only on the first real call to a learning tool. Disabling or uninstalling the plugin does not delete data.
- **Read-only available**: Once read-only mode is on, every write tool is disabled and the UI shows a banner — useful for a safe trial or demo.

## FAQ

**Q: Do I need an extra account, an API key, or an internet connection?**
No. The plugin itself does not access the network and has no telemetry or external services. Just use the model in your agent as usual.

**Q: Will my conversation content be uploaded or used for training?**
The plugin does not read full conversation transcripts. It stores only what you or the agent explicitly pass to the learning tools (cards, review records, knowledge pages, goals, learning paths, ideas, and so on), all locally in the workspace.

**Q: How should I choose between this and card tools like [Anki](https://apps.ankiweb.net/)?**
If you already have a deck library and need shared decks or complex deck management, those tools remain a great fit. If you want to turn something you just understood in conversation into recallable, traceable cards on the spot and distill it into knowledge pages, `continue-learning` is more direct. Knowledge pages can also be exported in OKF structure to [Obsidian](https://obsidian.md/).

**Q: Do I have to study every day? What happens if I miss a day?**
No. Streaks have grace days, and a break neither resets your progress nor triggers a lecture. If you say "not today" or "that's it for today," it will not keep interrupting you.

**Q: How do I back up or migrate?**
The whole `<workspace>/.continue-learning/` directory is the complete state, so you can copy it yourself for backup. There are also `cl_export` / `cl_import` and `cl_page_export` for exporting knowledge packages.

**Q: Which languages and themes are supported?**
The interface switches instantly between Chinese and English. There are nine built-in themes, plus custom colors, background images, and automatic light/dark following the Agent.

## Compatibility and uninstall

- Requires an agent host (desktop edition) that supports plugins and the `conversation.view` slot; check compatibility against the host version on your machine.
- With read-only mode on, every write tool is disabled and the UI shows a banner.
- Disable the plugin: data stays in the workspace and is available again as soon as you re-enable it.
- Remove everything: delete `<workspace>/.continue-learning/` and `~/.continue-learning/` (this cannot be undone).

## Known limitations

- Learning happens in conversation: reminders are triggered by the agent calling `cl_reminder` (at most one per workspace per logical day, using your configured day-start hour), and there are no independent background push notifications.
- Path and progress appear on the Path screen and in the Start overview. We deliberately do not build complex Gantt charts, multi-user collaboration, or a standalone content editor.
- The vectors used by `cl_recall` are local hashed approximations (no model, no network), so semantic recall is weaker than database-backed vector search.
- Leaderboards, coins, and celebration animations are deliberately left out to stay non-punitive and avoid comparison.
- The agent has to call the tools proactively; the plugin does not pop up windows or chase you about missed days.

## Documentation

- [Feature overview](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/FEATURES.md) — A–J layered checklist + architecture and flowcharts
- [Design](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/DESIGN.md) — the single source of design truth
- [UI design](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/ui-design.md) — interface and interactions
- [Positioning and boundaries](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/POSITIONING.md) — human-centered positioning, core loop, hard boundaries B1–B8, and the three admission questions
- [Methodology](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/METHODOLOGY.md) — what we adopted, what we deliberately do not do, and how methodology reaches the product
- [Learning loop](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/LEARNING-LOOP.md) — the learning loop and light gamification design
- [Knowledge system](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/KNOWLEDGE-SYSTEM.md) — knowledge-page directory structure, OKF contract, and maintenance rules
- [Operating SOP](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/SOP.md) — nine-stage operating manual
- [Changelog](https://github.com/LiuZhiDun/continue-learning/blob/main/CHANGELOG.md)

## Contributing

- Before contributing, read [CONTRIBUTING.md](https://github.com/LiuZhiDun/continue-learning/blob/main/CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](https://github.com/LiuZhiDun/continue-learning/blob/main/CODE_OF_CONDUCT.md).
- Before opening an issue, see [docs/POSITIONING.md](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/POSITIONING.md) (boundaries B1–B8) and Appendix K of [docs/FEATURES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/FEATURES.md) (decided: will not do).
- For code changes, all of these must pass: `node --test test/*.test.mjs`, `node node_modules/eslint/bin/eslint.js .`, and `bash scripts/acceptance.sh`. Bug fixes must include a regression case. Install the commit hook with `bash scripts/install-hooks.sh`; a commit that changes runtime code without changing tests will be blocked.
- Commit only what the product needs: state directories, logs, temporary files, internal process records, and test screenshots do not belong in the repository.
- Third-party dependencies require a verified license and an entry in [THIRD-PARTY-NOTICES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/THIRD-PARTY-NOTICES.md).
- Use Conventional Commits for commit messages (`feat(scope): ...`).

## Security and privacy

- No network requests and no data uploads at runtime; search and vectors are all computed locally.
- Data directory: `<workspace>/.continue-learning/`. Global preferences: `~/.continue-learning/global.json` (no learning data).
- If you find a security issue, report it privately through the channel described in [SECURITY.md](https://github.com/LiuZhiDun/continue-learning/blob/main/SECURITY.md). Do not disclose details publicly.

## Development

```bash
node --test test/*.test.mjs   # unit regression (642 cases)
node node_modules/eslint/bin/eslint.js .   # eslint
bash scripts/acceptance.sh   # smoke acceptance (66 cases)
node scripts/selftest-loop.mjs   # seven recorded steps + two read-only checks self-test
```

Project management: development uses the [my-ai-pm](https://github.com/LiuZhiDun/my-ai-pm) skill suite for project management.

MIT License · [LICENSE](https://github.com/LiuZhiDun/continue-learning/blob/main/LICENSE) · third-party licenses in [THIRD-PARTY-NOTICES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/THIRD-PARTY-NOTICES.md)
