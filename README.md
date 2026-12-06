# EcoByte X — Intelligent Digital Sustainability Platform (Prototype)

> **Detect. Understand. Optimize. Prevent. Sustain.**

EcoByte X is a lightweight **college project prototype** that demonstrates how digital waste can be detected on Windows using a native C scanning engine and analyzed visually through an interactive HTML/CSS/JavaScript dashboard.

---

## Project Structure

- `ecobyte.c` — Read-only Windows C scanning engine (Win32 API + FNV-1a 64-bit hashing + byte comparison).
- `index.html` — EcoByte X dark-mode dashboard with 7 navigation views.
- `style.css` — Dark charcoal & emerald green responsive styling.
- `script.js` — CSV parser, multi-category rule classifier, deduplicated storage optimizer, Chart.js visualizations, and interactive modals.
- `sample_data.csv` — Realistic demonstration dataset (used for quick demos and fallback).
- `README.md` — Setup, Windows usage instructions, and prototype scope.

---

## Quick Start on Windows

### Step 1: Compile the C Scanning Engine

Open **PowerShell** or **Command Prompt** in the project folder and run (requires MinGW-w64 / MSYS2 `gcc`):

```powershell
gcc -O2 -Wall -Wextra ecobyte.c -o ecobyte.exe
```

### Step 2: Run a Safe Read-Only Scan

Run interactively (it will prompt for the folder path):

```powershell
.\ecobyte.exe
```

Or pass flags directly:

```powershell
.\ecobyte.exe -d "C:\Users\YourName\Documents" -l 500 -i 180 -o scan_results.csv -t scan_report.txt
```

**CLI Options:**
- `-d <path>` — Directory to scan recursively.
- `-l <MB>` — Large file threshold in MB (default: `500`).
- `-i <days>` — Inactive candidate threshold in days (default: `180`).
- `-o <file>` — Output CSV filename (default: `scan_results.csv`).
- `-t <file>` — Output TXT summary filename (default: `scan_report.txt`).

This produces `scan_results.csv` and `scan_report.txt` without modifying or deleting any user files.

### Step 3: Launch the EcoByte X Dashboard

You can launch the dashboard in **either** of two ways:

1. **Direct Open (Easiest):** Double-click `index.html` in Windows Explorer. It works out of the box with the built-in sample dataset, and you can import your `scan_results.csv` using **Import C CSV** or drag-and-drop.
2. **Local Static Server (Optional):**
   ```powershell
   python -m http.server 8080
   ```
   Then open `http://localhost:8080` in your browser.

---

## The Five Stages Demonstrated

1. **Detect Digital Waste:** `ecobyte.c` recursively scans folders (skipping symlinks/junctions and inaccessible items safely) and records filename, extension, byte size, path, modification date, and inactivity age.
2. **Classify Files:** Classifies files into **Duplicate Candidate**, **Large File**, **Inactive Candidate**, **Temporary File**, and **Normal** (a file can belong to multiple categories), generating a human-readable reason for every tag.
3. **Recommend Actions:** Rule-based, non-destructive guidance (`Review duplicate`, `Review storage usage`, `Consider archiving`, `Review before cleanup`, `Keep`).
4. **Estimate Potential Storage Recovery:** Computes deduplicated recovery (counting multi-category files at most once and counting only redundant duplicate copies, keeping 1 original).
5. **Visualize Insights:** Interactive Overview KPIs, Chart.js doughnut & bar charts, Duplicate Finder groups, File Intelligence table, Storage Optimizer simulator, and educational Eco Impact section.

---

## Implemented Features vs. Prototype Limitations

### Actual Implemented Functionality
- Native Windows recursive C file scanner (`FindFirstFileW` / UTF-8 CSV export).
- Exact duplicate detection: size grouping &rarr; 64-bit FNV-1a hash &rarr; byte-by-byte verification (same-name files with different contents are **not** falsely flagged).
- Multi-category classification & reason generation in both C and JS.
- Deduplicated storage recovery math (prevents double-counting overlapping categories).
- Live CSV import, category/search/sort filters, file detail modal, audit report download, and live threshold adjustment.

### Prototype Scope & Limitations
- **Read-Only by Design:** EcoByte X never deletes, moves, or modifies files.
- **Browser Sandbox:** Browsers cannot recursively scan local drives directly, so scanning runs via `ecobyte.exe` and results transfer via CSV.
- **Illustrative Metrics:** The **Green Score** is an illustrative indicator, and **Eco Impact** calculations are strictly assumption-driven (they only appear when you input energy/carbon/water assumptions). Deleting a local file does not automatically lower data-centre energy usage.
- **Chart Library:** Uses Chart.js from CDN when online (with a clean text fallback if viewed offline).
