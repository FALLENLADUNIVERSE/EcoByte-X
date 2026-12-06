/*
 * EcoByte X — Digital Sustainability Dashboard Logic (Prototype)
 * Tagline: "Detect. Understand. Optimize. Prevent. Sustain."
 */

(() => {
  "use strict";

  const DEFAULT_LARGE_MB = 500;
  const DEFAULT_INACTIVE_DAYS = 180;
  const TEMP_EXTENSIONS = new Set([
    "tmp", "temp", "bak", "old", "cache", "dmp", "chk",
    "crdownload", "part", "log", "swp", "swo"
  ]);

  // Embedded fallback copy of sample_data.csv so double-clicking index.html (file://) works without CORS errors.
  const EMBEDDED_SAMPLE_CSV = `id,filename,extension,size_bytes,path,modified_date,days_inactive,content_hash,dup_group,dup_role,is_duplicate,is_large,is_inactive,is_temp,is_normal,categories,reason,recommendation
1,"college_dataset_v1.zip","zip",734003200,"C:\\Users\\Student\\Projects\\ML_Lab\\college_dataset_v1.zip","2025-11-10",388,9a4f1c22b8e019d3,DUP-001,ORIGINAL,1,1,1,0,0,"Duplicate Candidate|Inactive Candidate|Large File","Reference copy in duplicate group DUP-001 (identical content found elsewhere); Unmodified for 388 days (threshold 180 days); Size 700.00 MB meets/exceeds 500 MB threshold","Review duplicate; Consider archiving; Review storage usage"
2,"college_dataset_v1_copy.zip","zip",734003200,"C:\\Users\\Student\\Downloads\\college_dataset_v1_copy.zip","2026-02-14",292,9a4f1c22b8e019d3,DUP-001,DUPLICATE,1,1,1,0,0,"Duplicate Candidate|Inactive Candidate|Large File","Exact hash & byte match with college_dataset_v1.zip (DUP-001); Unmodified for 292 days (threshold 180 days); Size 700.00 MB meets/exceeds 500 MB threshold","Review duplicate; Consider archiving; Review storage usage"
3,"ubuntu-24.04-desktop.iso","iso",1610612736,"C:\\Users\\Student\\Downloads\\ISOs\\ubuntu-24.04-desktop.iso","2026-09-20",74,N/A,NONE,NONE,0,1,0,0,0,"Large File","Size 1.50 GB meets/exceeds 500 MB threshold","Review storage usage"
4,"lecture_recording_dbms.mp4","mp4",629145600,"C:\\Users\\Student\\Videos\\Lectures\\lecture_recording_dbms.mp4","2026-03-01",277,N/A,NONE,NONE,0,1,1,0,0,"Inactive Candidate|Large File","Unmodified for 277 days (threshold 180 days); Size 600.00 MB meets/exceeds 500 MB threshold","Consider archiving; Review storage usage"
5,"presentation_slides_final.pptx","pptx",47185920,"C:\\Users\\Student\\Documents\\Seminar\\presentation_slides_final.pptx","2026-08-12",113,3e81a04d772c910a,DUP-002,ORIGINAL,1,0,0,0,0,"Duplicate Candidate","Reference copy in duplicate group DUP-002 (identical content found elsewhere)","Review duplicate"
6,"presentation_slides_final.pptx","pptx",47185920,"C:\\Users\\Student\\Desktop\\Backup_USB\\presentation_slides_final.pptx","2026-08-15",110,3e81a04d772c910a,DUP-002,DUPLICATE,1,0,0,0,0,"Duplicate Candidate","Exact hash & byte match with presentation_slides_final.pptx (DUP-002)","Review duplicate"
7,"presentation_slides_backup.pptx","pptx",47185920,"C:\\Users\\Student\\Downloads\\presentation_slides_backup.pptx","2026-09-02",92,3e81a04d772c910a,DUP-002,DUPLICATE,1,0,0,0,0,"Duplicate Candidate","Exact hash & byte match with presentation_slides_final.pptx (DUP-002)","Review duplicate"
8,"build_cache_dump.tmp","tmp",157286400,"C:\\Users\\Student\\AppData\\Local\\Temp\\build_cache_dump.tmp","2026-10-18",46,N/A,NONE,NONE,0,0,0,1,0,"Temporary File","Matches temporary/cleanup pattern (.tmp)","Review before cleanup"
9,"old_database_export.bak","bak",209715200,"C:\\Users\\Student\\Projects\\SQL_Mini\\old_database_export.bak","2025-12-20",348,N/A,NONE,NONE,0,0,1,1,0,"Temporary File|Inactive Candidate","Matches temporary/cleanup pattern (.bak); Unmodified for 348 days (threshold 180 days)","Review before cleanup; Consider archiving"
10,"installer_partial.crdownload","crdownload",94371840,"C:\\Users\\Student\\Downloads\\installer_partial.crdownload","2026-11-01",32,N/A,NONE,NONE,0,0,0,1,0,"Temporary File","Matches temporary/cleanup pattern (.crdownload)","Review before cleanup"
11,"debug_server_2025.log","log",26214400,"C:\\Users\\Student\\Projects\\WebLab\\debug_server_2025.log","2025-10-05",424,N/A,NONE,NONE,0,0,1,1,0,"Temporary File|Inactive Candidate","Matches temporary/cleanup pattern (.log); Unmodified for 424 days (threshold 180 days)","Review before cleanup; Consider archiving"
12,"archive_photos_2024.zip","zip",314572800,"C:\\Users\\Student\\Pictures\\archive_photos_2024.zip","2025-07-18",503,N/A,NONE,NONE,0,0,1,0,0,"Inactive Candidate","Unmodified for 503 days (threshold 180 days)","Consider archiving"
13,"project_report.pdf","pdf",4194304,"C:\\Users\\Student\\Documents\\Sem5\\project_report.pdf","2026-04-02",245,71b2200a19c344f0,NONE,NONE,0,0,1,0,0,"Inactive Candidate","Unmodified for 245 days (threshold 180 days)","Consider archiving"
14,"project_report.pdf","pdf",5242880,"C:\\Users\\Student\\Documents\\Sem6\\project_report.pdf","2026-11-28",5,c88109ef2100aa12,NONE,NONE,0,0,0,0,1,"Normal","Unique file within normal size and recent activity limits","Keep"
15,"ecobyte_prototype.c","c",28672,"C:\\Users\\Student\\Projects\\EcoByteX\\ecobyte_prototype.c","2026-12-03",0,N/A,NONE,NONE,0,0,0,0,1,"Normal","Unique file within normal size and recent activity limits","Keep"
16,"thesis_draft_v4.docx","docx",12582912,"C:\\Users\\Student\\Documents\\Capstone\\thesis_draft_v4.docx","2026-12-01",2,N/A,NONE,NONE,0,0,0,0,1,"Normal","Unique file within normal size and recent activity limits","Keep"
17,"campus_map_vector.svg","svg",3145728,"C:\\Users\\Student\\Documents\\Design\\campus_map_vector.svg","2026-11-15",18,N/A,NONE,NONE,0,0,0,0,1,"Normal","Unique file within normal size and recent activity limits","Keep"
18,"lab_notes_screenshot.png","png",2097152,"C:\\Users\\Student\\Pictures\\lab_notes_screenshot.png","2026-11-20",13,18aa9012bc047711,DUP-003,ORIGINAL,1,0,0,0,0,"Duplicate Candidate","Reference copy in duplicate group DUP-003 (identical content found elsewhere)","Review duplicate"
19,"lab_notes_screenshot_wa.png","png",2097152,"C:\\Users\\Student\\Downloads\\lab_notes_screenshot_wa.png","2026-11-22",11,18aa9012bc047711,DUP-003,DUPLICATE,1,0,0,0,0,"Duplicate Candidate","Exact hash & byte match with lab_notes_screenshot.png (DUP-003)","Review duplicate"
20,"attendance_sheet.xlsx","xlsx",1048576,"C:\\Users\\Student\\Documents\\Club\\attendance_sheet.xlsx","2026-11-29",4,N/A,NONE,NONE,0,0,0,0,1,"Normal","Unique file within normal size and recent activity limits","Keep"`;

  const VIEW_TITLES = {
    overview: "Overview",
    scanner: "Smart Scanner",
    duplicates: "Duplicate Finder",
    intelligence: "File Intelligence",
    optimizer: "Storage Optimizer",
    "eco-impact": "Eco Impact",
    settings: "Settings"
  };

  const state = {
    files: [],
    sourceLabel: "Sample Demonstration Data",
    sourceType: "sample", // "sample" | "csv"
    largeThresholdMb: DEFAULT_LARGE_MB,
    inactiveThresholdDays: DEFAULT_INACTIVE_DAYS,
    activeCategory: "All",
    searchQuery: "",
    sortBy: "size_desc",
    dupSearch: "",
    charts: {
      category: null,
      storage: null,
      eco: null
    }
  };

  /* ---------- Utilities ---------- */

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(2)} GB`;
    if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(2)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(2)} KB`;
    return `${b} B`;
  }

  function toMB(bytes) {
    return (Number(bytes) || 0) / (1024 * 1024);
  }

  function toGB(bytes) {
    return (Number(bytes) || 0) / (1024 * 1024 * 1024);
  }

  let toastTimer = null;
  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  /* ---------- RFC-4180 CSV Parser ---------- */

  function parseCsvRows(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < text.length && text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r") {
        // Ignore CR, handle on LF
      } else if (ch === "\n") {
        row.push(field);
        if (row.length > 1 || row[0].trim() !== "") {
          rows.push(row);
        }
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.length > 1 || row[0].trim() !== "") {
        rows.push(row);
      }
    }
    return rows;
  }

  function parseEcoByteCsv(csvText) {
    const rows = parseCsvRows(csvText.replace(/^\uFEFF/, ""));
    if (rows.length < 1) {
      throw new Error("CSV file is empty.");
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const idx = (name) => headers.indexOf(name);

    const reqCols = ["filename", "size_bytes", "path"];
    for (const col of reqCols) {
      if (idx(col) === -1) {
        throw new Error(`Missing required column "${col}". Please import a CSV exported by ecobyte.exe.`);
      }
    }

    const files = [];
    let skipped = 0;

    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      if (cols.length < 3) {
        skipped++;
        continue;
      }
      const get = (name, fallback = "") => {
        const i = idx(name);
        return i >= 0 && i < cols.length ? cols[i].trim() : fallback;
      };

      const filename = get("filename");
      const sizeBytes = Number(get("size_bytes", "0"));
      if (!filename || Number.isNaN(sizeBytes) || sizeBytes < 0) {
        skipped++;
        continue;
      }

      const extRaw = get("extension", "(none)").toLowerCase();
      const daysInactive = Math.max(0, parseInt(get("days_inactive", "0"), 10) || 0);
      const dupGroup = get("dup_group", "NONE") || "NONE";
      const dupRole = get("dup_role", "NONE") || "NONE";
      const isDuplicate = get("is_duplicate", "0") === "1" || dupGroup !== "NONE";
      const isTempFromCsv = get("is_temp", "") !== ""
        ? get("is_temp") === "1"
        : TEMP_EXTENSIONS.has(extRaw) || filename.startsWith("~");

      files.push({
        id: parseInt(get("id", String(r)), 10) || r,
        filename,
        extension: extRaw || "(none)",
        sizeBytes,
        path: get("path", filename),
        modifiedDate: get("modified_date", "Unknown"),
        daysInactive,
        contentHash: get("content_hash", "N/A"),
        dupGroup,
        dupRole,
        isDuplicate,
        isTemp: isTempFromCsv,
        csvReason: get("reason", ""),
        // Derived dynamically using current thresholds
        isLarge: false,
        isInactive: false,
        isNormal: false,
        categories: [],
        reasons: [],
        recommendations: []
      });
    }

    return { files, skipped };
  }

  /* ---------- Classification & Metrics Engine ---------- */

  function isTempPattern(file) {
    if (file.isTemp) return true;
    const lower = file.filename.toLowerCase();
    return TEMP_EXTENSIONS.has(file.extension) || lower.startsWith("~") || lower === "thumbs.db" || lower === ".ds_store";
  }

  function reclassifyFiles() {
    const largeCutoffBytes = state.largeThresholdMb * 1024 * 1024;
    const inactiveCutoffDays = state.inactiveThresholdDays;

    // Build lookup for primary filename inside each duplicate group
    const dupOrigNames = new Map();
    for (const f of state.files) {
      if (f.isDuplicate && f.dupGroup !== "NONE" && f.dupRole === "ORIGINAL") {
        dupOrigNames.set(f.dupGroup, f.filename);
      }
    }

    for (const f of state.files) {
      f.isTemp = isTempPattern(f);
      f.isLarge = f.sizeBytes >= largeCutoffBytes;
      f.isInactive = f.daysInactive >= inactiveCutoffDays;
      f.isNormal = !f.isDuplicate && !f.isTemp && !f.isInactive && !f.isLarge;

      f.categories = [];
      f.reasons = [];
      f.recommendations = [];

      if (f.isNormal) {
        f.categories.push("Normal");
        f.reasons.push("Unique file within normal size and recent activity limits");
        f.recommendations.push("Keep");
        continue;
      }

      if (f.isDuplicate) {
        f.categories.push("Duplicate Candidate");
        if (f.dupRole === "ORIGINAL") {
          f.reasons.push(`Reference copy in duplicate group ${f.dupGroup} (identical content found elsewhere)`);
        } else {
          const origName = dupOrigNames.get(f.dupGroup) || "another file";
          f.reasons.push(`Exact hash & byte match with ${origName} (${f.dupGroup})`);
        }
        f.recommendations.push("Review duplicate");
      }

      if (f.isTemp) {
        f.categories.push("Temporary File");
        f.reasons.push(`Matches temporary/cleanup pattern (.${f.extension})`);
        f.recommendations.push("Review before cleanup");
      }

      if (f.isInactive) {
        f.categories.push("Inactive Candidate");
        f.reasons.push(`Unmodified for ${f.daysInactive} days (threshold ${inactiveCutoffDays} days)`);
        f.recommendations.push("Consider archiving");
      }

      if (f.isLarge) {
        f.categories.push("Large File");
        f.reasons.push(`Size ${formatBytes(f.sizeBytes)} meets/exceeds ${state.largeThresholdMb} MB threshold`);
        f.recommendations.push("Review storage usage");
      }
    }
  }

  function computeMetrics() {
    let totalBytes = 0;
    let dupRedundantBytes = 0;
    let dupAllMemberCount = 0;
    let dupExtraCopyCount = 0;
    let largeBytes = 0;
    let largeCount = 0;
    let inactiveBytes = 0;
    let inactiveCount = 0;
    let tempBytes = 0;
    let tempCount = 0;
    let normalCount = 0;
    let normalBytes = 0;
    let potentialRecoveryBytes = 0;

    const dupGroups = new Map();

    for (const f of state.files) {
      totalBytes += f.sizeBytes;

      if (f.isDuplicate) {
        dupAllMemberCount++;
        if (f.dupRole === "DUPLICATE") {
          dupExtraCopyCount++;
          dupRedundantBytes += f.sizeBytes;
        }
        if (f.dupGroup !== "NONE") {
          if (!dupGroups.has(f.dupGroup)) dupGroups.set(f.dupGroup, []);
          dupGroups.get(f.dupGroup).push(f);
        }
      }

      if (f.isLarge) {
        largeCount++;
        largeBytes += f.sizeBytes;
      }
      if (f.isInactive) {
        inactiveCount++;
        inactiveBytes += f.sizeBytes;
      }
      if (f.isTemp) {
        tempCount++;
        tempBytes += f.sizeBytes;
      }
      if (f.isNormal) {
        normalCount++;
        normalBytes += f.sizeBytes;
      }

      // Deduplicated union of recoverable candidates (each file counted AT MOST ONCE)
      if (f.dupRole === "DUPLICATE" || f.isTemp || f.isInactive) {
        potentialRecoveryBytes += f.sizeBytes;
      }
    }

    const naiveSum = dupRedundantBytes + tempBytes + inactiveBytes;
    const overlapAvoidedBytes = Math.max(0, naiveSum - potentialRecoveryBytes);
    const recoveryRatio = totalBytes > 0 ? potentialRecoveryBytes / totalBytes : 0;
    const greenScore = state.files.length === 0
      ? 100
      : Math.max(15, Math.round(100 - Math.min(85, recoveryRatio * 100)));

    return {
      totalFiles: state.files.length,
      totalBytes,
      dupGroups,
      dupGroupCount: dupGroups.size,
      dupAllMemberCount,
      dupExtraCopyCount,
      dupRedundantBytes,
      largeCount,
      largeBytes,
      inactiveCount,
      inactiveBytes,
      tempCount,
      tempBytes,
      normalCount,
      normalBytes,
      potentialRecoveryBytes,
      naiveSum,
      overlapAvoidedBytes,
      recoveryRatio,
      greenScore
    };
  }

  function categoryBadgeClass(cat) {
    if (cat === "Duplicate Candidate") return "cat-dup";
    if (cat === "Large File") return "cat-large";
    if (cat === "Inactive Candidate") return "cat-inactive";
    if (cat === "Temporary File") return "cat-temp";
    return "cat-normal";
  }

  function renderBadges(categories) {
    return `<div class="tag-list">${categories
      .map((c) => `<span class="cat-badge ${categoryBadgeClass(c)}">${escapeHtml(c)}</span>`)
      .join("")}</div>`;
  }

  /* ---------- UI Rendering ---------- */

  function renderAll() {
    reclassifyFiles();
    const m = computeMetrics();

    renderTopBar();
    renderOverview(m);
    renderDuplicates(m);
    renderFileIntelligence();
    renderOptimizer(m);
    renderEcoImpact(m);
    updateCliCommandPreview();
  }

  function renderTopBar() {
    const badge = document.getElementById("dataSourceBadge");
    badge.textContent = `Source: ${state.sourceLabel}`;
    badge.style.borderColor = state.sourceType === "csv" ? "rgba(16,185,129,0.5)" : "";
  }

  function renderOverview(m) {
    document.getElementById("kpiTotalFiles").textContent = m.totalFiles.toLocaleString();
    document.getElementById("kpiTotalFilesSub").textContent =
      state.sourceType === "csv" ? "Imported from C engine CSV" : "Sample demonstration dataset";
    document.getElementById("kpiTotalStorage").textContent = formatBytes(m.totalBytes);
    document.getElementById("kpiDuplicates").textContent = `${m.dupAllMemberCount}`;
    document.getElementById("kpiDuplicatesSub").textContent =
      `${m.dupGroupCount} groups (${m.dupExtraCopyCount} redundant)`;
    document.getElementById("kpiLargeFiles").textContent = `${m.largeCount}`;
    document.getElementById("kpiLargeFilesSub").textContent = `>= ${state.largeThresholdMb} MB threshold`;
    document.getElementById("kpiInactive").textContent = `${m.inactiveCount}`;
    document.getElementById("kpiInactiveSub").textContent = `>= ${state.inactiveThresholdDays} days untouched`;
    document.getElementById("kpiRecovery").textContent = formatBytes(m.potentialRecoveryBytes);
    document.getElementById("kpiRecoverySub").textContent =
      `${(m.recoveryRatio * 100).toFixed(1)}% of total (deduplicated)`;

    // Green score ring
    document.getElementById("greenScoreVal").textContent = m.greenScore;
    const arc = document.getElementById("scoreArc");
    const circumference = 2 * Math.PI * 50; // 314.16
    arc.style.strokeDashoffset = (circumference * (1 - m.greenScore / 100)).toFixed(2);

    let grade = "Needs Cleanup";
    if (m.greenScore >= 80) grade = "Healthy";
    else if (m.greenScore >= 55) grade = "Moderate";
    document.getElementById("greenScoreGrade").textContent = grade;

    // Summary rows
    const summaryEl = document.getElementById("recentScanSummary");
    summaryEl.innerHTML = `
      <div class="summary-row"><span>Active Dataset</span><strong>${escapeHtml(state.sourceLabel)}</strong></div>
      <div class="summary-row"><span>Normal (Healthy) Files</span><strong>${m.normalCount} files (${formatBytes(m.normalBytes)})</strong></div>
      <div class="summary-row"><span>Temporary / Cleanup Files</span><strong>${m.tempCount} files (${formatBytes(m.tempBytes)})</strong></div>
      <div class="summary-row"><span>Redundant Duplicate Storage</span><strong>${formatBytes(m.dupRedundantBytes)}</strong></div>
      <div class="summary-row"><span>Double-Counting Overlap Avoided</span><strong class="accent">${formatBytes(m.overlapAvoidedBytes)}</strong></div>
    `;
    document.getElementById("summaryStatusPill").textContent = `${m.totalFiles} Files Analyzed`;

    renderOverviewCharts(m);
  }

  function renderOverviewCharts(m) {
    const catCanvas = document.getElementById("categoryChart");
    const stoCanvas = document.getElementById("storageChart");
    const catFallback = document.getElementById("categoryChartFallback");
    const stoFallback = document.getElementById("storageChartFallback");

    if (typeof window.Chart === "undefined") {
      catCanvas.classList.add("hidden");
      stoCanvas.classList.add("hidden");
      catFallback.classList.remove("hidden");
      stoFallback.classList.remove("hidden");
      catFallback.innerHTML = `Chart.js CDN unavailable offline. Counts: Duplicate=${m.dupAllMemberCount}, Large=${m.largeCount}, Inactive=${m.inactiveCount}, Temporary=${m.tempCount}, Normal=${m.normalCount}.`;
      stoFallback.innerHTML = `Storage breakdown: Total=${formatBytes(m.totalBytes)}, Redundant Duplicates=${formatBytes(m.dupRedundantBytes)}, Potential Recovery=${formatBytes(m.potentialRecoveryBytes)}.`;
      return;
    }

    catCanvas.classList.remove("hidden");
    stoCanvas.classList.remove("hidden");
    catFallback.classList.add("hidden");
    stoFallback.classList.add("hidden");

    const catLabels = ["Duplicate", "Large", "Inactive", "Temporary", "Normal"];
    const catCounts = [m.dupAllMemberCount, m.largeCount, m.inactiveCount, m.tempCount, m.normalCount];
    const catColors = ["#f43f5e", "#a78bfa", "#f59e0b", "#38bdf8", "#10b981"];

    if (state.charts.category) state.charts.category.destroy();
    state.charts.category = new Chart(catCanvas, {
      type: "doughnut",
      data: {
        labels: catLabels,
        datasets: [{
          data: catCounts,
          backgroundColor: catColors,
          borderColor: "#12181e",
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "right",
            labels: { color: "#cfd8e3", boxWidth: 12 }
          }
        }
      }
    });

    const stoLabels = ["Redundant Dups", "Large Files", "Inactive", "Temporary", "Potential Recovery"];
    const stoValuesMb = [
      toMB(m.dupRedundantBytes),
      toMB(m.largeBytes),
      toMB(m.inactiveBytes),
      toMB(m.tempBytes),
      toMB(m.potentialRecoveryBytes)
    ].map((v) => Number(v.toFixed(2)));

    if (state.charts.storage) state.charts.storage.destroy();
    state.charts.storage = new Chart(stoCanvas, {
      type: "bar",
      data: {
        labels: stoLabels,
        datasets: [{
          label: "Size (MB)",
          data: stoValuesMb,
          backgroundColor: ["#f43f5e", "#a78bfa", "#f59e0b", "#38bdf8", "#10b981"],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            ticks: { color: "#9aa7b4" },
            grid: { color: "rgba(255,255,255,0.05)" }
          },
          y: {
            ticks: { color: "#9aa7b4" },
            grid: { color: "rgba(255,255,255,0.06)" },
            title: { display: true, text: "Megabytes (MB)", color: "#9aa7b4" }
          }
        }
      }
    });
  }

  function renderDuplicates(m) {
    document.getElementById("dupGroupCountPill").textContent = `${m.dupGroupCount} Groups`;
    document.getElementById("dupRecoverablePill").textContent = `${formatBytes(m.dupRedundantBytes)} Recoverable`;

    const container = document.getElementById("duplicateGroupsContainer");
    const q = state.dupSearch.trim().toLowerCase();
    const groups = Array.from(m.dupGroups.entries()).filter(([groupId, members]) => {
      if (!q) return true;
      if (groupId.toLowerCase().includes(q)) return true;
      return members.some((f) =>
        f.filename.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
      );
    });

    if (groups.length === 0) {
      container.innerHTML = `<div class="status-box">No duplicate groups match the current dataset or search filter.</div>`;
      return;
    }

    container.innerHTML = groups
      .map(([groupId, members]) => {
        const sizeEach = members[0].sizeBytes;
        const recoverable = sizeEach * Math.max(0, members.length - 1);
        const hash = members[0].contentHash;

        const memberRows = members
          .map((f) => {
            const roleBadge =
              f.dupRole === "ORIGINAL"
                ? `<span class="cat-badge cat-normal">ORIGINAL (Keep Ref)</span>`
                : `<span class="cat-badge cat-dup">DUPLICATE COPY</span>`;
            return `
              <div class="dup-member">
                <div>
                  <div>${roleBadge} <strong>${escapeHtml(f.filename)}</strong></div>
                  <div class="muted-text mono-break">${escapeHtml(f.path)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="muted-text">${escapeHtml(f.modifiedDate)}</span>
                  <button class="btn btn-ghost btn-sm" data-inspect-id="${f.id}">Details</button>
                </div>
              </div>
            `;
          })
          .join("");

        return `
          <div class="dup-group-card">
            <div class="dup-group-head">
              <div>
                <strong>${escapeHtml(groupId)}</strong>
                <span class="muted-text"> &bull; ${members.length} identical copies &bull; ${formatBytes(sizeEach)} each</span>
              </div>
              <div class="tag-list">
                <span class="cat-badge cat-temp">Hash: ${escapeHtml(hash)}</span>
                <span class="cat-badge cat-dup">Recoverable: ${formatBytes(recoverable)}</span>
              </div>
            </div>
            ${memberRows}
          </div>
        `;
      })
      .join("");
  }

  function renderFileIntelligence() {
    const q = state.searchQuery.trim().toLowerCase();
    let list = state.files.filter((f) => {
      if (state.activeCategory !== "All" && !f.categories.includes(state.activeCategory)) {
        return false;
      }
      if (q) {
        const hay = `${f.filename} ${f.extension} ${f.path} ${f.categories.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (state.sortBy === "size_desc") return b.sizeBytes - a.sizeBytes;
      if (state.sortBy === "size_asc") return a.sizeBytes - b.sizeBytes;
      if (state.sortBy === "days_desc") return b.daysInactive - a.daysInactive;
      return a.filename.localeCompare(b.filename);
    });

    document.getElementById("filteredCountBadge").textContent = `${list.length} of ${state.files.length} files`;
    const tbody = document.getElementById("fileTableBody");

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="muted-text">No files match the selected filter or search query.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (f) => `
        <tr>
          <td>
            <div class="file-name-cell">${escapeHtml(f.filename)}</div>
            <div class="file-path-sub" title="${escapeHtml(f.path)}">${escapeHtml(f.path)}</div>
          </td>
          <td style="white-space:nowrap;">${formatBytes(f.sizeBytes)}</td>
          <td style="white-space:nowrap;">
            <div>${escapeHtml(f.modifiedDate)}</div>
            <div class="muted-text">${f.daysInactive} days ago</div>
          </td>
          <td>${renderBadges(f.categories)}</td>
          <td style="max-width:260px;">${escapeHtml(f.reasons.join("; "))}</td>
          <td><strong>${escapeHtml(f.recommendations.join("; "))}</strong></td>
          <td><button class="btn btn-ghost btn-sm" data-inspect-id="${f.id}">Details</button></td>
        </tr>
      `
      )
      .join("");
  }

  function renderOptimizer(m) {
    document.getElementById("optTotalStorage").textContent = formatBytes(m.totalBytes);
    document.getElementById("optDupStorage").textContent = formatBytes(m.dupRedundantBytes);
    document.getElementById("optLargeStorage").textContent = formatBytes(m.largeBytes);
    document.getElementById("optInactiveStorage").textContent = formatBytes(m.inactiveBytes);
    document.getElementById("optTempStorage").textContent = formatBytes(m.tempBytes);
    document.getElementById("optRecoveryStorage").textContent = formatBytes(m.potentialRecoveryBytes);
    document.getElementById("optOverlapNote").textContent = `${formatBytes(m.overlapAvoidedBytes)} double-counting avoided`;

    document.getElementById("dedupBreakdownBox").innerHTML = `
      <div class="dedup-row"><span>Redundant Duplicate Copies</span><strong>${formatBytes(m.dupRedundantBytes)}</strong></div>
      <div class="dedup-row"><span>Temporary Files</span><strong>${formatBytes(m.tempBytes)}</strong></div>
      <div class="dedup-row"><span>Inactive Candidates</span><strong>${formatBytes(m.inactiveBytes)}</strong></div>
      <div class="dedup-row"><span>Naive Sum (If Double-Counted)</span><span>${formatBytes(m.naiveSum)}</span></div>
      <div class="dedup-row"><span>Overlap Subtracted (Multi-Category Files)</span><strong class="accent">- ${formatBytes(m.overlapAvoidedBytes)}</strong></div>
      <div class="dedup-row" style="border:1px solid var(--border-emerald);">
        <span><strong>True Deduplicated Potential Recovery</strong></span>
        <strong class="accent">${formatBytes(m.potentialRecoveryBytes)}</strong>
      </div>
    `;

    updateRecoverySimulator(m);

    // Top recovery candidates
    const candidates = state.files
      .filter((f) => !f.isNormal)
      .sort((a, b) => b.sizeBytes - a.sizeBytes)
      .slice(0, 10);

    const topBody = document.getElementById("optimizerTopBody");
    if (candidates.length === 0) {
      topBody.innerHTML = `<tr><td colspan="5" class="muted-text">No flagged optimization candidates found.</td></tr>`;
    } else {
      topBody.innerHTML = candidates
        .map(
          (f) => `
          <tr>
            <td>
              <div class="file-name-cell">${escapeHtml(f.filename)}</div>
              <div class="file-path-sub">${escapeHtml(f.path)}</div>
            </td>
            <td>${formatBytes(f.sizeBytes)}</td>
            <td>${renderBadges(f.categories)}</td>
            <td>${escapeHtml(f.recommendations.join("; "))}</td>
            <td><button class="btn btn-ghost btn-sm" data-inspect-id="${f.id}">Details</button></td>
          </tr>
        `
        )
        .join("");
    }
  }

  function updateRecoverySimulator(metricsArg) {
    const m = metricsArg || computeMetrics();
    const incDup = document.getElementById("simIncludeDup").checked;
    const incTemp = document.getElementById("simIncludeTemp").checked;
    const incInact = document.getElementById("simIncludeInactive").checked;
    const incLarge = document.getElementById("simIncludeLarge").checked;

    let simBytes = 0;
    for (const f of state.files) {
      const match =
        (incDup && f.dupRole === "DUPLICATE") ||
        (incTemp && f.isTemp) ||
        (incInact && f.isInactive) ||
        (incLarge && f.isLarge);
      if (match) simBytes += f.sizeBytes;
    }

    const pct = m.totalBytes > 0 ? Math.min(100, (simBytes / m.totalBytes) * 100) : 0;
    document.getElementById("simRecoveredValue").textContent = formatBytes(simBytes);
    document.getElementById("simRecoveredPercent").textContent =
      `${pct.toFixed(1)}% of total scanned storage (${formatBytes(m.totalBytes)})`;
    document.getElementById("simProgressBar").style.width = `${pct.toFixed(1)}%`;
  }

  function renderEcoImpact(m) {
    const ecoCanvas = document.getElementById("ecoFootprintChart");
    const ecoFallback = document.getElementById("ecoChartFallback");

    const retainedBytes = Math.max(0, m.totalBytes - m.potentialRecoveryBytes);
    const totalGb = Number(toGB(m.totalBytes).toFixed(3));
    const recGb = Number(toGB(m.potentialRecoveryBytes).toFixed(3));
    const retGb = Number(toGB(retainedBytes).toFixed(3));

    if (typeof window.Chart === "undefined") {
      ecoCanvas.classList.add("hidden");
      ecoFallback.classList.remove("hidden");
      ecoFallback.innerHTML = `Current Storage: ${totalGb} GB | Potential Recovery: ${recGb} GB | Retained After Optimization: ${retGb} GB.`;
    } else {
      ecoCanvas.classList.remove("hidden");
      ecoFallback.classList.add("hidden");

      if (state.charts.eco) state.charts.eco.destroy();
      state.charts.eco = new Chart(ecoCanvas, {
        type: "bar",
        data: {
          labels: ["Current Total Scanned", "Potential Recoverable Waste", "Retained Optimized Storage"],
          datasets: [{
            label: "Storage Footprint (GB)",
            data: [totalGb, recGb, retGb],
            backgroundColor: ["#64748b", "#f59e0b", "#10b981"],
            borderRadius: 6
          }]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              ticks: { color: "#9aa7b4" },
              grid: { color: "rgba(255,255,255,0.06)" },
              title: { display: true, text: "Gigabytes (GB)", color: "#9aa7b4" }
            },
            y: {
              ticks: { color: "#cfd8e3" },
              grid: { display: false }
            }
          }
        }
      });
    }

    updateEcoEstimateOutput(m);
  }

  function updateEcoEstimateOutput(metricsArg) {
    const m = metricsArg || computeMetrics();
    const outBox = document.getElementById("ecoEstimateOutput");

    const kwhPerGbStr = document.getElementById("ecoKwhPerGb").value.trim();
    const co2PerKwhStr = document.getElementById("ecoCo2PerKwh").value.trim();
    const waterPerKwhStr = document.getElementById("ecoWaterPerKwh").value.trim();
    const repVal = Math.max(1, parseFloat(document.getElementById("ecoReplication").value) || 1);

    const kwhPerGb = kwhPerGbStr === "" ? null : parseFloat(kwhPerGbStr);
    const co2PerKwh = co2PerKwhStr === "" ? null : parseFloat(co2PerKwhStr);
    const waterPerKwh = waterPerKwhStr === "" ? null : parseFloat(waterPerKwhStr);

    if (kwhPerGb === null || Number.isNaN(kwhPerGb) || kwhPerGb <= 0) {
      outBox.innerHTML = `
        <strong>Awaiting Explicit Assumptions:</strong>
        Enter a positive <em>Storage Power Intensity (kWh / GB-year)</em> above (or click <em>Fill Example Assumptions</em>) to compute an <strong>illustrative</strong> annual estimate for the ${formatBytes(m.potentialRecoveryBytes)} recoverable storage.
      `;
      return;
    }

    const recGb = toGB(m.potentialRecoveryBytes);
    const annualKwh = recGb * kwhPerGb * repVal;
    const annualCo2 = co2PerKwh !== null && !Number.isNaN(co2PerKwh) ? annualKwh * co2PerKwh : null;
    const annualWater = waterPerKwh !== null && !Number.isNaN(waterPerKwh) ? annualKwh * waterPerKwh : null;

    outBox.innerHTML = `
      <div style="margin-bottom:8px;">
        <span class="pill-demo">Illustrative Calculation Based on User Assumptions</span>
      </div>
      <div class="dedup-box">
        <div class="dedup-row">
          <span>Recoverable Storage Considered (${repVal}x copy factor)</span>
          <strong>${(recGb * repVal).toFixed(3)} GB-eq</strong>
        </div>
        <div class="dedup-row">
          <span>Illustrative Annual Energy Footprint</span>
          <strong class="accent">${annualKwh.toFixed(3)} kWh / year</strong>
        </div>
        <div class="dedup-row">
          <span>Illustrative Carbon Estimate</span>
          <strong>${annualCo2 !== null ? `${annualCo2.toFixed(3)} kg CO2e / year` : "No CO2 factor supplied"}</strong>
        </div>
        <div class="dedup-row">
          <span>Illustrative Cooling Water Estimate</span>
          <strong>${annualWater !== null ? `${annualWater.toFixed(2)} Liters / year` : "No water factor supplied"}</strong>
        </div>
      </div>
    `;
  }

  /* ---------- Modal File Inspector ---------- */

  function openFileModal(fileId) {
    const file = state.files.find((f) => String(f.id) === String(fileId));
    if (!file) return;

    document.getElementById("modalFileTitle").textContent = file.filename;
    document.getElementById("modalFilePath").textContent = file.path;

    const modalBody = document.getElementById("modalBody");
    modalBody.innerHTML = `
      <div class="detail-grid">
        <div class="detail-item">
          <strong>File Size</strong>
          <span>${formatBytes(file.sizeBytes)} (${file.sizeBytes.toLocaleString()} bytes)</span>
        </div>
        <div class="detail-item">
          <strong>Extension</strong>
          <span>.${escapeHtml(file.extension)}</span>
        </div>
        <div class="detail-item">
          <strong>Last Modified</strong>
          <span>${escapeHtml(file.modifiedDate)} (${file.daysInactive} days ago)</span>
        </div>
        <div class="detail-item">
          <strong>Duplicate Group / Role</strong>
          <span>${escapeHtml(file.dupGroup)} (${escapeHtml(file.dupRole)})</span>
        </div>
        <div class="detail-item" style="grid-column:1 / -1;">
          <strong>Content Hash (FNV-1a 64-bit)</strong>
          <span class="mono-break">${escapeHtml(file.contentHash)}</span>
        </div>
      </div>

      <div class="detail-item">
        <strong>Classifications</strong>
        <div style="margin-top:6px;">${renderBadges(file.categories)}</div>
      </div>

      <div class="detail-item">
        <strong>Classification Reasons</strong>
        <ul style="margin:6px 0 0;padding-left:18px;">
          ${file.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
        </ul>
      </div>

      <div class="detail-item">
        <strong>Recommended Safe Actions</strong>
        <p style="margin:6px 0 0;color:var(--emerald-light);font-weight:600;">
          ${escapeHtml(file.recommendations.join(" | "))}
        </p>
      </div>

      <div class="safety-box" style="margin-top:0;">
        <strong>Privacy &amp; Safety Reminder:</strong> Inactive or large files may still be important project assets or archives. EcoByte X never deletes or alters files automatically.
      </div>
    `;

    document.getElementById("fileModal").hidden = false;
  }

  function closeFileModal() {
    document.getElementById("fileModal").hidden = true;
  }

  /* ---------- Actions: Load, Import, Export Report, CLI Builder ---------- */

  function loadSampleData() {
    const parsed = parseEcoByteCsv(EMBEDDED_SAMPLE_CSV);
    state.files = parsed.files;
    state.sourceLabel = "Sample Demonstration Data";
    state.sourceType = "sample";
    document.getElementById("importStatusBox").innerHTML =
      `Active dataset: <strong>Sample Demonstration Data</strong> (${state.files.length} files loaded).`;
    renderAll();
    showToast("Sample demonstration data loaded.");
  }

  function syncThresholdsFromCsv(files) {
    let detectedLargeMb = null;
    let detectedInactiveDays = null;

    for (const f of files) {
      if (!f.csvReason) continue;
      if (detectedLargeMb === null) {
        const mLarge = f.csvReason.match(/meets\/exceeds\s+(\d+)\s+MB\s+threshold/i);
        if (mLarge) detectedLargeMb = Math.max(1, parseInt(mLarge[1], 10));
      }
      if (detectedInactiveDays === null) {
        const mInact = f.csvReason.match(/\(threshold\s+(\d+)\s+days\)/i);
        if (mInact) detectedInactiveDays = Math.max(1, parseInt(mInact[1], 10));
      }
      if (detectedLargeMb !== null && detectedInactiveDays !== null) break;
    }

    if (detectedLargeMb !== null) {
      state.largeThresholdMb = detectedLargeMb;
      document.getElementById("settingLargeMb").value = detectedLargeMb;
    }
    if (detectedInactiveDays !== null) {
      state.inactiveThresholdDays = detectedInactiveDays;
      document.getElementById("settingInactiveDays").value = detectedInactiveDays;
    }
    if (detectedLargeMb !== null || detectedInactiveDays !== null) {
      document.getElementById("settingsFeedback").textContent =
        `Synced thresholds from CSV: Large >= ${state.largeThresholdMb} MB, Inactive >= ${state.inactiveThresholdDays} days.`;
    }
  }

  function handleCsvFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseEcoByteCsv(String(reader.result || ""));
        state.files = parsed.files;
        state.sourceLabel = file.name;
        state.sourceType = "csv";
        syncThresholdsFromCsv(parsed.files);
        document.getElementById("importStatusBox").innerHTML =
          `Imported <strong>${escapeHtml(file.name)}</strong>: ${parsed.files.length} files loaded` +
          (parsed.skipped > 0 ? ` (${parsed.skipped} malformed rows skipped).` : ".");
        renderAll();
        showToast(`Imported ${parsed.files.length} files from ${file.name}`);
      } catch (err) {
        showToast(`CSV Import Error: ${err.message}`);
      }
    };
    reader.onerror = () => {
      showToast("Failed to read the selected CSV file.");
    };
    reader.readAsText(file);
  }

  function downloadAuditReport() {
    const m = computeMetrics();
    const now = new Date().toISOString().replace("T", " ").slice(0, 19);
    const lines = [
      "====================================================================",
      "  ECOBYTE X - DIGITAL SUSTAINABILITY AUDIT REPORT (PROTOTYPE)",
      "  \"Detect. Understand. Optimize. Prevent. Sustain.\"",
      "====================================================================",
      `Generated At           : ${now}`,
      `Dataset Source         : ${state.sourceLabel}`,
      `Large File Threshold   : ${state.largeThresholdMb} MB`,
      `Inactive Threshold     : ${state.inactiveThresholdDays} days`,
      "",
      "--- OVERVIEW METRICS ---",
      `Total Files Scanned    : ${m.totalFiles}`,
      `Total Storage Scanned  : ${formatBytes(m.totalBytes)}`,
      `Duplicate Groups       : ${m.dupGroupCount} (${m.dupAllMemberCount} files, ${m.dupExtraCopyCount} redundant)`,
      `Redundant Dup Storage  : ${formatBytes(m.dupRedundantBytes)}`,
      `Large Files            : ${m.largeCount} (${formatBytes(m.largeBytes)})`,
      `Inactive Candidates    : ${m.inactiveCount} (${formatBytes(m.inactiveBytes)})`,
      `Temporary Files        : ${m.tempCount} (${formatBytes(m.tempBytes)})`,
      `Normal Files           : ${m.normalCount}`,
      `Potential Recovery     : ${formatBytes(m.potentialRecoveryBytes)} (Deduplicated; ${formatBytes(m.overlapAvoidedBytes)} overlap avoided)`,
      `Green Score (Demo)     : ${m.greenScore} / 100`,
      "",
      "--- FLAGGED FILES & RECOMMENDATIONS ---"
    ];

    const flagged = state.files.filter((f) => !f.isNormal);
    if (flagged.length === 0) {
      lines.push("No flagged files found.");
    } else {
      for (const f of flagged) {
        lines.push(`[${f.categories.join("|")}] ${f.filename} (${formatBytes(f.sizeBytes)}) -> ${f.recommendations.join("; ")}`);
        lines.push(`   Path   : ${f.path}`);
        lines.push(`   Reason : ${f.reasons.join("; ")}`);
      }
    }

    lines.push("");
    lines.push("--- SAFETY & ECO DISCLAIMER ---");
    lines.push("1. EcoByte X operates read-only and never auto-deletes files.");
    lines.push("2. Inactive or large files may still be important; review carefully.");
    lines.push("3. Deleting a local file does not automatically reduce data-centre energy use.");

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ecobyte_audit_report.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Audit report downloaded (ecobyte_audit_report.txt).");
  }

  function updateCliCommandPreview() {
    const dir = (document.getElementById("cliTargetDir").value || "C:\\Users\\Student\\Documents").trim();
    const csv = (document.getElementById("cliCsvOut").value || "scan_results.csv").trim();
    const cmd = `ecobyte.exe -d "${dir}" -l ${state.largeThresholdMb} -i ${state.inactiveThresholdDays} -o "${csv}" -t scan_report.txt`;
    document.getElementById("runCmdText").textContent = cmd;
  }

  /* ---------- Navigation & Event Wiring ---------- */

  function switchView(viewName) {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${viewName}`);
    });
    document.getElementById("pageTitle").textContent = VIEW_TITLES[viewName] || "EcoByte X";

    // Close mobile sidebar if open
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");

    requestAnimationFrame(() => {
      if (viewName === "overview") {
        if (state.charts.category) state.charts.category.resize();
        if (state.charts.storage) state.charts.storage.resize();
      } else if (viewName === "eco-impact") {
        if (state.charts.eco) state.charts.eco.resize();
      }
    });
  }

  function initEvents() {
    // Sidebar navigation
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    // Mobile drawer
    const mobileBtn = document.getElementById("mobileMenuBtn");
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebarBackdrop");
    mobileBtn.addEventListener("click", () => {
      sidebar.classList.toggle("open");
      backdrop.classList.toggle("open");
    });
    backdrop.addEventListener("click", () => {
      sidebar.classList.remove("open");
      backdrop.classList.remove("open");
    });

    // CSV file input & dropzone
    const csvInput = document.getElementById("csvFileInput");
    csvInput.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleCsvFile(f);
      csvInput.value = "";
    });

    const dropZone = document.getElementById("dropZone");
    ["dragenter", "dragover"].forEach((ev) => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.classList.remove("dragover");
      });
    });
    dropZone.addEventListener("drop", (e) => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleCsvFile(f);
    });
    dropZone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        csvInput.click();
      }
    });

    // Topbar & Scanner buttons
    document.getElementById("btnLoadSample").addEventListener("click", loadSampleData);
    document.getElementById("btnScannerLoadSample").addEventListener("click", loadSampleData);
    document.getElementById("btnResetDemo").addEventListener("click", () => {
      state.largeThresholdMb = DEFAULT_LARGE_MB;
      state.inactiveThresholdDays = DEFAULT_INACTIVE_DAYS;
      document.getElementById("settingLargeMb").value = DEFAULT_LARGE_MB;
      document.getElementById("settingInactiveDays").value = DEFAULT_INACTIVE_DAYS;
      document.getElementById("settingsFeedback").textContent =
        `Using defaults: Large >= ${DEFAULT_LARGE_MB} MB, Inactive >= ${DEFAULT_INACTIVE_DAYS} days.`;
      loadSampleData();
    });

    document.getElementById("btnDownloadReport").addEventListener("click", downloadAuditReport);
    document.getElementById("btnScannerDownload").addEventListener("click", downloadAuditReport);

    // CLI builder
    document.getElementById("cliTargetDir").addEventListener("input", updateCliCommandPreview);
    document.getElementById("cliCsvOut").addEventListener("input", updateCliCommandPreview);
    document.getElementById("btnCopyCli").addEventListener("click", async () => {
      const text = document.getElementById("runCmdText").textContent;
      try {
        await navigator.clipboard.writeText(text);
        showToast("Scanner command copied to clipboard.");
      } catch {
        showToast("Copy unavailable — select the command text manually.");
      }
    });

    // Duplicate search
    document.getElementById("dupSearchInput").addEventListener("input", (e) => {
      state.dupSearch = e.target.value;
      renderDuplicates(computeMetrics());
    });

    // File Intelligence filters & sort
    document.getElementById("categoryFilterPills").addEventListener("click", (e) => {
      const pill = e.target.closest(".filter-pill");
      if (!pill) return;
      document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.activeCategory = pill.dataset.cat;
      renderFileIntelligence();
    });

    document.getElementById("fileSearchInput").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderFileIntelligence();
    });

    document.getElementById("fileSortSelect").addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderFileIntelligence();
    });

    // Inspect details button delegation
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-inspect-id]");
      if (btn) {
        openFileModal(btn.dataset.inspectId);
      }
    });

    // Modal controls
    document.getElementById("modalCloseBtn").addEventListener("click", closeFileModal);
    document.getElementById("modalDoneBtn").addEventListener("click", closeFileModal);
    document.getElementById("modalBackdrop").addEventListener("click", closeFileModal);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("fileModal").hidden) {
        closeFileModal();
      }
    });

    // Storage Optimizer Simulator toggles
    ["simIncludeDup", "simIncludeTemp", "simIncludeInactive", "simIncludeLarge"].forEach((id) => {
      document.getElementById(id).addEventListener("change", () => updateRecoverySimulator());
    });

    // Eco Impact assumption inputs
    ["ecoKwhPerGb", "ecoCo2PerKwh", "ecoWaterPerKwh", "ecoReplication"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => updateEcoEstimateOutput());
    });

    document.getElementById("btnLoadEcoPreset").addEventListener("click", () => {
      document.getElementById("ecoKwhPerGb").value = "0.50";
      document.getElementById("ecoCo2PerKwh").value = "0.40";
      document.getElementById("ecoWaterPerKwh").value = "1.8";
      document.getElementById("ecoReplication").value = "2";
      updateEcoEstimateOutput();
      showToast("Example assumptions loaded (illustrative only).");
    });

    document.getElementById("btnClearEcoInputs").addEventListener("click", () => {
      document.getElementById("ecoKwhPerGb").value = "";
      document.getElementById("ecoCo2PerKwh").value = "";
      document.getElementById("ecoWaterPerKwh").value = "";
      document.getElementById("ecoReplication").value = "1";
      updateEcoEstimateOutput();
      showToast("Assumptions cleared.");
    });

    // Settings
    document.getElementById("btnApplySettings").addEventListener("click", () => {
      const mb = Math.max(1, parseInt(document.getElementById("settingLargeMb").value, 10) || DEFAULT_LARGE_MB);
      const days = Math.max(1, parseInt(document.getElementById("settingInactiveDays").value, 10) || DEFAULT_INACTIVE_DAYS);
      state.largeThresholdMb = mb;
      state.inactiveThresholdDays = days;
      document.getElementById("settingLargeMb").value = mb;
      document.getElementById("settingInactiveDays").value = days;
      document.getElementById("settingsFeedback").textContent =
        `Applied thresholds: Large >= ${mb} MB, Inactive >= ${days} days. Dataset re-classified.`;
      renderAll();
      showToast(`Thresholds updated (${mb} MB / ${days} days).`);
    });

    document.getElementById("btnResetSettings").addEventListener("click", () => {
      state.largeThresholdMb = DEFAULT_LARGE_MB;
      state.inactiveThresholdDays = DEFAULT_INACTIVE_DAYS;
      document.getElementById("settingLargeMb").value = DEFAULT_LARGE_MB;
      document.getElementById("settingInactiveDays").value = DEFAULT_INACTIVE_DAYS;
      document.getElementById("settingsFeedback").textContent =
        `Restored defaults: Large >= ${DEFAULT_LARGE_MB} MB, Inactive >= ${DEFAULT_INACTIVE_DAYS} days.`;
      renderAll();
      showToast("Default thresholds restored.");
    });
  }

  /* ---------- Bootstrap ---------- */

  document.addEventListener("DOMContentLoaded", () => {
    initEvents();
    // Try fetching sample_data.csv when served over HTTP; fall back cleanly to embedded CSV on file://
    fetch("sample_data.csv")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP fetch unavailable");
        return res.text();
      })
      .then((csvText) => {
        const parsed = parseEcoByteCsv(csvText);
        state.files = parsed.files;
        state.sourceLabel = "sample_data.csv";
        state.sourceType = "sample";
        document.getElementById("importStatusBox").innerHTML =
          `Active dataset: <strong>sample_data.csv</strong> (${state.files.length} files loaded).`;
        renderAll();
      })
      .catch(() => {
        loadSampleData();
      });
  });
})();
