# PlanForge PM — Collaborative Gantt & Project Management Suite

A **Gantt-first, real-time collaborative Project Management web application** built with **Next.js (App Router), TypeScript, Tailwind CSS, Recharts, ExcelJS, pdf-lib, jsPDF, and Supabase**.

Join any workspace using just **Your Name + a Unique Project Code** (e.g. `PRJ-7X9K-2M4Q`) — no account signup required — with live multi-user sync, online presence, audit logging, ProjectLibre (`.pod` / `.xml`) import/export, Excel (`.xlsx`), editable PDFs, and customizable PMBOK & Strategy templates.

---

## Screenshots

### 1. Workspace Login & ProjectLibre / Excel Import
Join an existing workspace with your **Name + Project Code**, upload a **ProjectLibre (`.pod` / `.xml`)** or **Excel (`.xlsx`)** schedule directly, or launch a starter template.

![Workspace Login & Landing Page](docs/screenshots/landing.png)

### 2. Interactive Gantt Chart (Direct-Edit Table + Visual Timeline)
Edit **WBS, Task Name, Owner, Cost, Days, Start Date, Predecessors (`1.1`, `2.1SS`), and `% Complete`** directly inside the spreadsheet table. Drag rows across phases with automatic WBS renumbering, right-click to insert rows above/below or indent/outdent, drag/resize timeline bars, and highlight the **Critical Path**.

![Interactive Gantt Chart](docs/screenshots/gantt.png)

### 3. Task Network Card Graph Canvas (PERT / Critical Path View)
Switch to **Card Graph Canvas** to inspect every task as a linked card showing WBS `#`, Title, Owner, Cost, Start → End dates, Duration, `% Complete`, and CPM (`ES / EF / LS / LF / Float`). Filter to **Only Critical Path**, drag cards freely, zoom/reset, and export directly to **PDF** or **Word (`.doc`)**.

![Task Network Card Graph Canvas](docs/screenshots/network-canvas.png)

### 4. Dynamic Dashboard (Files, Categories, Hide/Show & Download All `.zip`)
Manage every default and uploaded template from one hub: **rename inline**, move between **custom sidebar categories**, **Hide / Show** templates on the sidebar, **Delete / Restore** defaults, edit uploaded PDFs, or click **`Download All (.zip)`** to export the entire workspace at once.

![Workspace Dashboard](docs/screenshots/dashboard.png)

---

## Key Features

- **Frictionless Collaboration (Name + Project Code)**
  - Unique shareable Workspace ID per project (`/w/PRJ-XXXX-XXXX`) with 1-click invite copy.
  - Real-time multi-user sync & online presence avatars (**Supabase Realtime** in production; automatic `localStorage` + `BroadcastChannel` multi-tab sync locally).
  - Automatic **Activity Audit Log** tracking who edited which template and when, plus a **Workspace Chat** drawer.
- **Gantt Chart & Card Network Canvas**
  - Resizable split-pane spreadsheet table + visual timeline with locked vertical scrolling.
  - Drag-and-drop rows between phases with automatic WBS renumbering (`1.1`, `1.2`, `2.1`...) and summary rollups.
  - Right-click context menus (*Insert Row Above / Below*, *Indent / Outdent*, *Duplicate*, *Mark 100%*, *Delete*).
  - **Critical Path Method (CPM)** forward/backward pass (`ES`, `EF`, `LS`, `LF`, `Total Float`, `Free Float`) + **Only Critical Path** card graph filter.
- **Universal File & Template Engine**
  - **ProjectLibre Support**: Upload `.pod` (v1.5.5+) or `.xml` schedules directly and export back to ProjectLibre-compatible **MSPDI `.xml`**.
  - **Excel Support (`.xlsx` / `.csv`)**: Every template tab looks like Excel and downloads as its own standalone styled `.xlsx` (with live formulas), plus a combined Master Workbook and `.xlsx`/`.csv` import.
  - **Editable PDFs & `.docx` Templates**: Upload `.pdf`, `.docx`, `.doc`, `.xlsx`, or `.csv` as live editable template tabs. Built-in **PDF Editor** (`pdf-lib`) fills existing form fields, overlays text, and creates real fillable PDF form fields; **DOCX Editor** (`mammoth`) extracts Word documents for live editing and PDF/`.doc` export.
  - **Chart Exports**: Download visual charts & graphs (Card Network Graph, Resource Histogram, Cost S-Curve, Org Chart, Risk Matrix, Business Model Canvas) as **PDF** or **Word (`.doc`)**.
  - **Download All (`.zip`)**: Bundles the Master Workbook, individual template `.xlsx` files, custom PDFs/Docs, ProjectLibre `.xml`, JSON backup, and uploaded files in one click.
- **20+ Built-In Templates + Custom Template Builder**
  - **Core**: Gantt Chart, Dashboard, Master Project Plan (PDF), Customizable Project Charter (PDF/Excel/Upload).
  - **Schedule & Scope**: WBS Registry, Milestones Tracker, Critical Path (CPM), Requirement Registry (RTM).
  - **Strategy & People**: Business Model Canvas (9-block + Sheet), SWOT Analysis, RACI Matrix, Stakeholder Registry (+ Power/Interest Matrix), Interactive Organizational Chart.
  - **Risk, Resources & Cost**: Risk Register & RBS (+ 5×5 Heat Map), Split Resource Management (**Team Members `$/hr`** & **Other Resources & Costs** + Resource Allocation Graph), Cost Management & Procurement (+ Cost S-Curve EVM & Schedule Crashing Cost Optimizer).
  - **Governance**: Quality Management Plan, Communication Plan, Change Request Log, Lessons Learned, Activity Log.
- **Productivity Shortcuts**: **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`) and **Quick Jump Search** (`Ctrl+K`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4, Lucide Icons |
| Charts & Diagrams | Custom SVG Gantt & PERT Card Canvas, Recharts |
| File Engines | `exceljs`, `pdf-lib`, `jspdf` + `jspdf-autotable`, `mammoth`, `fast-xml-parser`, `jszip` |
| Cloud Sync & Storage | Supabase (PostgreSQL, Realtime, Storage) + Local/BroadcastChannel fallback |

---

## Getting Started (Local)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Works immediately with zero configuration — open the same Project Code in two browser tabs to test real-time sync and presence.

---

## Cloud Sync & Deployment (Supabase + Vercel)

1. **Supabase Setup (Optional for multi-device cloud sync & file storage)**
   - Create a free project at [supabase.com](https://supabase.com).
   - Open the Supabase **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) to create the `workspaces` table, enable Realtime, and create the `workspace-files` storage bucket.
   - Copy `.env.example` to `.env.local` and set:
     ```env
     NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
     ```
2. **Deploy on Vercel**
   - Import this repository at [vercel.com/new](https://vercel.com/new).
   - Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Project Settings → Environment Variables**.
   - Click **Deploy** — Next.js builds and deploys automatically.
