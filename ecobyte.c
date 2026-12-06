/*
 * EcoByte X - Smart Digital Waste Scanner Engine (Windows Prototype)
 * Tagline: "Detect. Understand. Optimize. Prevent. Sustain."
 *
 * Read-only recursive file scanner for Windows.
 * - Collects filename, extension, size, path, modification date, and days inactive.
 * - Detects exact duplicate files using size grouping + FNV-1a 64-bit hash + byte comparison.
 * - Identifies large files (default >= 500 MB), inactive candidates (default >= 180 days),
 *   and temporary/cleanup candidate files.
 * - Exports results to CSV (for the EcoByte X web dashboard) and TXT (summary audit report).
 *
 * Safety: Never deletes, renames, or modifies any user file.
 * Compile (MinGW GCC on Windows):
 *   gcc -O2 -Wall -Wextra ecobyte.c -o ecobyte.exe
 */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define ECOBYTE_VERSION "1.0-prototype"
#define DEFAULT_LARGE_MB 500ULL
#define DEFAULT_INACTIVE_DAYS 180
#define IO_BUFFER_SIZE 65536

typedef struct {
    size_t id;
    wchar_t *wpath;          /* Wide path for safe Win32 file I/O */
    char *filename;          /* UTF-8 */
    char *extension;         /* UTF-8 lowercase without dot, or "(none)" */
    char *path;              /* UTF-8 */
    char modified_date[20];  /* YYYY-MM-DD */
    uint64_t size_bytes;
    uint64_t filetime_val;   /* Raw 64-bit FILETIME for tie-breaking */
    long days_inactive;
    uint64_t content_hash;
    int hash_computed;
    int read_error;

    char dup_group[16];      /* e.g. "DUP-001" or "NONE" */
    char dup_role[16];       /* "ORIGINAL", "DUPLICATE", or "NONE" */
    char dup_match_name[128];

    int is_duplicate;
    int is_large;
    int is_inactive;
    int is_temp;
    int is_normal;

    char categories[128];
    char reason[512];
    char recommendation[256];
} FileRecord;

typedef struct {
    FileRecord *items;
    size_t count;
    size_t capacity;
} FileList;

typedef struct {
    wchar_t **items;
    size_t count;
    size_t capacity;
} DirStack;

typedef struct {
    size_t total_dirs;
    size_t empty_folders;
    size_t inaccessible_dirs;
    size_t inaccessible_files;
    size_t duplicate_groups;
    size_t duplicate_extra_copies;
    size_t duplicate_all_members;
    size_t large_count;
    size_t inactive_count;
    size_t temp_count;
    size_t normal_count;

    uint64_t total_bytes;
    uint64_t dup_recoverable_bytes;
    uint64_t large_bytes;
    uint64_t inactive_bytes;
    uint64_t temp_bytes;
    uint64_t potential_recovery_bytes; /* Deduplicated union: DUPLICATE | temp | inactive */
    uint64_t overlap_avoided_bytes;
} ScanStats;

/* ---------- UTF-8 / Wide String Helpers ---------- */

static wchar_t *arg_to_wide(const char *str) {
    if (!str) return NULL;
    int len = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, str, -1, NULL, 0);
    UINT cp = CP_UTF8;
    if (len == 0) {
        cp = CP_ACP;
        len = MultiByteToWideChar(CP_ACP, 0, str, -1, NULL, 0);
    }
    if (len <= 0) return NULL;
    wchar_t *wstr = (wchar_t *)malloc((size_t)len * sizeof(wchar_t));
    if (!wstr) return NULL;
    MultiByteToWideChar(cp, 0, str, -1, wstr, len);
    return wstr;
}

static char *wide_to_utf8(const wchar_t *wstr) {
    if (!wstr) return NULL;
    int len = WideCharToMultiByte(CP_UTF8, 0, wstr, -1, NULL, 0, NULL, NULL);
    if (len <= 0) return NULL;
    char *str = (char *)malloc((size_t)len);
    if (!str) return NULL;
    WideCharToMultiByte(CP_UTF8, 0, wstr, -1, str, len, NULL, NULL);
    return str;
}

static wchar_t *wstrdup_safe(const wchar_t *s) {
    size_t len = wcslen(s) + 1;
    wchar_t *copy = (wchar_t *)malloc(len * sizeof(wchar_t));
    if (copy) memcpy(copy, s, len * sizeof(wchar_t));
    return copy;
}

static void format_bytes(uint64_t bytes, char *buf, size_t buf_size) {
    const double kb = 1024.0;
    const double mb = 1024.0 * 1024.0;
    const double gb = 1024.0 * 1024.0 * 1024.0;
    if (bytes >= (uint64_t)gb) {
        snprintf(buf, buf_size, "%.2f GB", (double)bytes / gb);
    } else if (bytes >= (uint64_t)mb) {
        snprintf(buf, buf_size, "%.2f MB", (double)bytes / mb);
    } else if (bytes >= (uint64_t)kb) {
        snprintf(buf, buf_size, "%.2f KB", (double)bytes / kb);
    } else {
        snprintf(buf, buf_size, "%llu B", (unsigned long long)bytes);
    }
}

static int strcasecmp_ascii(const char *a, const char *b) {
    while (*a && *b) {
        int ca = tolower((unsigned char)*a);
        int cb = tolower((unsigned char)*b);
        if (ca != cb) return ca - cb;
        a++;
        b++;
    }
    return tolower((unsigned char)*a) - tolower((unsigned char)*b);
}

/* ---------- Dynamic Containers ---------- */

static void file_list_init(FileList *list) {
    list->count = 0;
    list->capacity = 256;
    list->items = (FileRecord *)calloc(list->capacity, sizeof(FileRecord));
}

static int file_list_push(FileList *list, const FileRecord *rec) {
    if (list->count >= list->capacity) {
        size_t new_cap = list->capacity * 2;
        FileRecord *tmp = (FileRecord *)realloc(list->items, new_cap * sizeof(FileRecord));
        if (!tmp) return 0;
        list->items = tmp;
        list->capacity = new_cap;
    }
    list->items[list->count++] = *rec;
    return 1;
}

static void file_list_free(FileList *list) {
    for (size_t i = 0; i < list->count; i++) {
        free(list->items[i].wpath);
        free(list->items[i].filename);
        free(list->items[i].extension);
        free(list->items[i].path);
    }
    free(list->items);
    list->items = NULL;
    list->count = 0;
    list->capacity = 0;
}

static void dir_stack_init(DirStack *stack) {
    stack->count = 0;
    stack->capacity = 64;
    stack->items = (wchar_t **)malloc(stack->capacity * sizeof(wchar_t *));
}

static int dir_stack_push(DirStack *stack, const wchar_t *path) {
    if (stack->count >= stack->capacity) {
        size_t new_cap = stack->capacity * 2;
        wchar_t **tmp = (wchar_t **)realloc(stack->items, new_cap * sizeof(wchar_t *));
        if (!tmp) return 0;
        stack->items = tmp;
        stack->capacity = new_cap;
    }
    wchar_t *copy = wstrdup_safe(path);
    if (!copy) return 0;
    stack->items[stack->count++] = copy;
    return 1;
}

static wchar_t *dir_stack_pop(DirStack *stack) {
    if (stack->count == 0) return NULL;
    return stack->items[--stack->count];
}

static void dir_stack_free(DirStack *stack) {
    for (size_t i = 0; i < stack->count; i++) {
        free(stack->items[i]);
    }
    free(stack->items);
    stack->items = NULL;
    stack->count = 0;
    stack->capacity = 0;
}

/* ---------- Classification & Hashing Helpers ---------- */

static void extract_extension(const char *filename, char *ext_out, size_t ext_cap) {
    const char *dot = strrchr(filename, '.');
    if (!dot || dot == filename || *(dot + 1) == '\0') {
        snprintf(ext_out, ext_cap, "(none)");
        return;
    }
    dot++;
    size_t i = 0;
    while (dot[i] != '\0' && i + 1 < ext_cap) {
        ext_out[i] = (char)tolower((unsigned char)dot[i]);
        i++;
    }
    ext_out[i] = '\0';
}

static int is_temporary_file(const char *filename, const char *ext) {
    static const char *temp_exts[] = {
        "tmp", "temp", "bak", "old", "cache", "dmp", "chk",
        "crdownload", "part", "log", "swp", "swo"
    };
    size_t n = sizeof(temp_exts) / sizeof(temp_exts[0]);
    for (size_t i = 0; i < n; i++) {
        if (strcmp(ext, temp_exts[i]) == 0) return 1;
    }
    if (filename[0] == '~') return 1;
    if (strcasecmp_ascii(filename, "thumbs.db") == 0) return 1;
    if (strcasecmp_ascii(filename, ".ds_store") == 0) return 1;
    return 0;
}

static int compute_fnv1a_64(const wchar_t *wpath, uint64_t *out_hash) {
    HANDLE hFile = CreateFileW(
        wpath,
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        NULL,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL | FILE_FLAG_SEQUENTIAL_SCAN,
        NULL
    );
    if (hFile == INVALID_HANDLE_VALUE) {
        return 0;
    }

    uint8_t *buffer = (uint8_t *)malloc(IO_BUFFER_SIZE);
    if (!buffer) {
        CloseHandle(hFile);
        return 0;
    }

    uint64_t hash = 14695981039346656037ULL;
    const uint64_t prime = 1099511628211ULL;
    DWORD bytes_read = 0;
    BOOL ok = TRUE;

    while ((ok = ReadFile(hFile, buffer, IO_BUFFER_SIZE, &bytes_read, NULL)) != FALSE && bytes_read > 0) {
        for (DWORD i = 0; i < bytes_read; i++) {
            hash ^= buffer[i];
            hash *= prime;
        }
    }

    free(buffer);
    CloseHandle(hFile);
    if (!ok) return 0;

    *out_hash = hash;
    return 1;
}

static int files_byte_equal(const wchar_t *path_a, const wchar_t *path_b) {
    HANDLE ha = CreateFileW(path_a, GENERIC_READ,
                            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                            NULL, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, NULL);
    if (ha == INVALID_HANDLE_VALUE) return 0;

    HANDLE hb = CreateFileW(path_b, GENERIC_READ,
                            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                            NULL, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, NULL);
    if (hb == INVALID_HANDLE_VALUE) {
        CloseHandle(ha);
        return 0;
    }

    uint8_t *buf_a = (uint8_t *)malloc(IO_BUFFER_SIZE);
    uint8_t *buf_b = (uint8_t *)malloc(IO_BUFFER_SIZE);
    if (!buf_a || !buf_b) {
        free(buf_a);
        free(buf_b);
        CloseHandle(ha);
        CloseHandle(hb);
        return 0;
    }

    int equal = 1;
    DWORD ra = 0, rb = 0;
    for (;;) {
        BOOL oka = ReadFile(ha, buf_a, IO_BUFFER_SIZE, &ra, NULL);
        BOOL okb = ReadFile(hb, buf_b, IO_BUFFER_SIZE, &rb, NULL);
        if (!oka || !okb || ra != rb) {
            equal = 0;
            break;
        }
        if (ra == 0) {
            break;
        }
        if (memcmp(buf_a, buf_b, ra) != 0) {
            equal = 0;
            break;
        }
    }

    free(buf_a);
    free(buf_b);
    CloseHandle(ha);
    CloseHandle(hb);
    return equal;
}

/* ---------- Directory Traversal ---------- */

static void scan_directory(
    const wchar_t *root_wpath,
    uint64_t large_threshold_bytes,
    long inactive_threshold_days,
    FileList *files,
    ScanStats *stats
) {
    FILETIME now_ft;
    GetSystemTimeAsFileTime(&now_ft);
    uint64_t now_val = (((uint64_t)now_ft.dwHighDateTime) << 32) | now_ft.dwLowDateTime;
    const uint64_t ticks_per_day = 10000000ULL * 86400ULL;

    DirStack stack;
    dir_stack_init(&stack);
    dir_stack_push(&stack, root_wpath);

    while (stack.count > 0) {
        wchar_t *curr_dir = dir_stack_pop(&stack);
        stats->total_dirs++;

        size_t dir_len = wcslen(curr_dir);
        wchar_t *pattern = (wchar_t *)malloc((dir_len + 4) * sizeof(wchar_t));
        if (!pattern) {
            free(curr_dir);
            continue;
        }
        if (dir_len > 0 && (curr_dir[dir_len - 1] == L'\\' || curr_dir[dir_len - 1] == L'/')) {
            swprintf(pattern, dir_len + 4, L"%ls*", curr_dir);
        } else {
            swprintf(pattern, dir_len + 4, L"%ls\\*", curr_dir);
        }

        WIN32_FIND_DATAW fd;
        HANDLE hFind = FindFirstFileW(pattern, &fd);
        free(pattern);

        if (hFind == INVALID_HANDLE_VALUE) {
            stats->inaccessible_dirs++;
            char *utf8_dir = wide_to_utf8(curr_dir);
            fprintf(stderr, "[WARN] Skipping inaccessible directory: %s\n", utf8_dir ? utf8_dir : "(unknown)");
            free(utf8_dir);
            free(curr_dir);
            continue;
        }

        size_t entries_in_dir = 0;

        do {
            if (wcscmp(fd.cFileName, L".") == 0 || wcscmp(fd.cFileName, L"..") == 0) {
                continue;
            }
            entries_in_dir++;

            /* Skip reparse points/junctions/symlinks to prevent cycles */
            if (fd.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) {
                continue;
            }

            size_t child_cap = dir_len + wcslen(fd.cFileName) + 3;
            wchar_t *child_wpath = (wchar_t *)malloc(child_cap * sizeof(wchar_t));
            if (!child_wpath) continue;

            if (dir_len > 0 && (curr_dir[dir_len - 1] == L'\\' || curr_dir[dir_len - 1] == L'/')) {
                swprintf(child_wpath, child_cap, L"%ls%ls", curr_dir, fd.cFileName);
            } else {
                swprintf(child_wpath, child_cap, L"%ls\\%ls", curr_dir, fd.cFileName);
            }

            if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
                dir_stack_push(&stack, child_wpath);
                free(child_wpath);
            } else {
                FileRecord rec;
                memset(&rec, 0, sizeof(rec));
                rec.id = files->count + 1;
                rec.wpath = child_wpath;
                rec.filename = wide_to_utf8(fd.cFileName);
                rec.path = wide_to_utf8(child_wpath);
                if (!rec.filename || !rec.path) {
                    free(rec.filename);
                    free(rec.path);
                    free(child_wpath);
                    continue;
                }

                char ext_buf[64];
                extract_extension(rec.filename, ext_buf, sizeof(ext_buf));
                rec.extension = (char *)malloc(strlen(ext_buf) + 1);
                if (rec.extension) strcpy(rec.extension, ext_buf);

                rec.size_bytes = (((uint64_t)fd.nFileSizeHigh) << 32) | fd.nFileSizeLow;

                FILETIME local_ft;
                SYSTEMTIME st;
                FileTimeToLocalFileTime(&fd.ftLastWriteTime, &local_ft);
                FileTimeToSystemTime(&local_ft, &st);
                snprintf(rec.modified_date, sizeof(rec.modified_date),
                         "%04d-%02d-%02d", st.wYear, st.wMonth, st.wDay);

                uint64_t mod_val = (((uint64_t)fd.ftLastWriteTime.dwHighDateTime) << 32) |
                                   fd.ftLastWriteTime.dwLowDateTime;
                rec.filetime_val = mod_val;
                if (now_val > mod_val) {
                    rec.days_inactive = (long)((now_val - mod_val) / ticks_per_day);
                } else {
                    rec.days_inactive = 0;
                }

                snprintf(rec.dup_group, sizeof(rec.dup_group), "NONE");
                snprintf(rec.dup_role, sizeof(rec.dup_role), "NONE");

                rec.is_large = (rec.size_bytes >= large_threshold_bytes) ? 1 : 0;
                rec.is_inactive = (rec.days_inactive >= inactive_threshold_days) ? 1 : 0;
                rec.is_temp = is_temporary_file(rec.filename, rec.extension ? rec.extension : "(none)");

                stats->total_bytes += rec.size_bytes;
                file_list_push(files, &rec);
            }
        } while (FindNextFileW(hFind, &fd) != 0);

        FindClose(hFind);

        if (entries_in_dir == 0) {
            stats->empty_folders++;
        }
        free(curr_dir);
    }

    dir_stack_free(&stack);
}

/* ---------- Duplicate Detection ---------- */

static FileList *g_sort_list = NULL;

static int cmp_idx_by_size(const void *a, const void *b) {
    size_t ia = *(const size_t *)a;
    size_t ib = *(const size_t *)b;
    uint64_t sa = g_sort_list->items[ia].size_bytes;
    uint64_t sb = g_sort_list->items[ib].size_bytes;
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    if (ia < ib) return -1;
    if (ia > ib) return 1;
    return 0;
}

static void detect_duplicates(FileList *files, ScanStats *stats) {
    if (files->count < 2) return;

    size_t *indices = (size_t *)malloc(files->count * sizeof(size_t));
    if (!indices) return;
    for (size_t i = 0; i < files->count; i++) indices[i] = i;

    g_sort_list = files;
    qsort(indices, files->count, sizeof(size_t), cmp_idx_by_size);

    size_t i = 0;
    while (i < files->count) {
        uint64_t sz = files->items[indices[i]].size_bytes;
        size_t j = i + 1;
        while (j < files->count && files->items[indices[j]].size_bytes == sz) {
            j++;
        }

        size_t run_len = j - i;
        /* Only non-empty files with >= 2 same-size candidates need hashing */
        if (sz > 0 && run_len >= 2) {
            for (size_t k = i; k < j; k++) {
                FileRecord *rec = &files->items[indices[k]];
                uint64_t h = 0;
                if (compute_fnv1a_64(rec->wpath, &h)) {
                    rec->content_hash = h;
                    rec->hash_computed = 1;
                } else {
                    rec->read_error = 1;
                    stats->inaccessible_files++;
                }
            }

            /* Group exact byte-for-byte matches inside the same-size run */
            int *visited = (int *)calloc(run_len, sizeof(int));
            if (visited) {
                for (size_t a = 0; a < run_len; a++) {
                    if (visited[a]) continue;
                    FileRecord *rec_a = &files->items[indices[i + a]];
                    if (!rec_a->hash_computed) continue;

                    size_t *group_members = (size_t *)malloc(run_len * sizeof(size_t));
                    if (!group_members) continue;
                    size_t group_count = 0;
                    group_members[group_count++] = indices[i + a];

                    for (size_t b = a + 1; b < run_len; b++) {
                        if (visited[b]) continue;
                        FileRecord *rec_b = &files->items[indices[i + b]];
                        if (!rec_b->hash_computed) continue;
                        if (rec_a->content_hash == rec_b->content_hash &&
                            files_byte_equal(rec_a->wpath, rec_b->wpath)) {
                            visited[b] = 1;
                            group_members[group_count++] = indices[i + b];
                        }
                    }

                    if (group_count >= 2) {
                        visited[a] = 1;
                        stats->duplicate_groups++;

                        /* Pick oldest modified file as ORIGINAL reference copy */
                        size_t orig_pos = 0;
                        for (size_t m = 1; m < group_count; m++) {
                            FileRecord *cand = &files->items[group_members[m]];
                            FileRecord *curr = &files->items[group_members[orig_pos]];
                            if (cand->filetime_val < curr->filetime_val ||
                                (cand->filetime_val == curr->filetime_val &&
                                 strcmp(cand->path, curr->path) < 0)) {
                                orig_pos = m;
                            }
                        }

                        char group_id[16];
                        snprintf(group_id, sizeof(group_id), "DUP-%03zu", stats->duplicate_groups);
                        const char *orig_name = files->items[group_members[orig_pos]].filename;

                        for (size_t m = 0; m < group_count; m++) {
                            FileRecord *member = &files->items[group_members[m]];
                            member->is_duplicate = 1;
                            snprintf(member->dup_group, sizeof(member->dup_group), "%s", group_id);
                            snprintf(member->dup_match_name, sizeof(member->dup_match_name),
                                     "%.120s", orig_name);
                            stats->duplicate_all_members++;

                            if (m == orig_pos) {
                                snprintf(member->dup_role, sizeof(member->dup_role), "ORIGINAL");
                            } else {
                                snprintf(member->dup_role, sizeof(member->dup_role), "DUPLICATE");
                                stats->duplicate_extra_copies++;
                                stats->dup_recoverable_bytes += member->size_bytes;
                            }
                        }
                    }

                    free(group_members);
                }
                free(visited);
            }
        }

        i = j;
    }

    free(indices);
}

/* ---------- Classification & Storage Math ---------- */

static void append_token(char *dest, size_t cap, const char *sep, const char *token) {
    size_t cur = strlen(dest);
    if (cur == 0) {
        snprintf(dest, cap, "%s", token);
    } else {
        snprintf(dest + cur, cap - cur, "%s%s", sep, token);
    }
}

static void finalize_classifications(
    FileList *files,
    ScanStats *stats,
    uint64_t large_threshold_mb,
    long inactive_threshold_days
) {
    for (size_t i = 0; i < files->count; i++) {
        FileRecord *r = &files->items[i];
        r->categories[0] = '\0';
        r->reason[0] = '\0';
        r->recommendation[0] = '\0';

        if (!r->is_duplicate && !r->is_large && !r->is_inactive && !r->is_temp) {
            r->is_normal = 1;
            stats->normal_count++;
            snprintf(r->categories, sizeof(r->categories), "Normal");
            snprintf(r->reason, sizeof(r->reason),
                     "Unique file within normal size and recent activity limits");
            snprintf(r->recommendation, sizeof(r->recommendation), "Keep");
            continue;
        }

        char size_str[32];
        format_bytes(r->size_bytes, size_str, sizeof(size_str));

        if (r->is_duplicate) {
            append_token(r->categories, sizeof(r->categories), "|", "Duplicate Candidate");
            char msg[220];
            if (strcmp(r->dup_role, "ORIGINAL") == 0) {
                snprintf(msg, sizeof(msg),
                         "Reference copy in duplicate group %s (identical content found elsewhere)",
                         r->dup_group);
            } else {
                snprintf(msg, sizeof(msg),
                         "Exact hash & byte match with %s (%s)",
                         r->dup_match_name, r->dup_group);
            }
            append_token(r->reason, sizeof(r->reason), "; ", msg);
            append_token(r->recommendation, sizeof(r->recommendation), "; ", "Review duplicate");
        }

        if (r->is_temp) {
            stats->temp_count++;
            stats->temp_bytes += r->size_bytes;
            append_token(r->categories, sizeof(r->categories), "|", "Temporary File");
            char msg[128];
            snprintf(msg, sizeof(msg), "Matches temporary/cleanup pattern (.%s)",
                     r->extension ? r->extension : "temp");
            append_token(r->reason, sizeof(r->reason), "; ", msg);
            append_token(r->recommendation, sizeof(r->recommendation), "; ", "Review before cleanup");
        }

        if (r->is_inactive) {
            stats->inactive_count++;
            stats->inactive_bytes += r->size_bytes;
            append_token(r->categories, sizeof(r->categories), "|", "Inactive Candidate");
            char msg[128];
            snprintf(msg, sizeof(msg), "Unmodified for %ld days (threshold %ld days)",
                     r->days_inactive, inactive_threshold_days);
            append_token(r->reason, sizeof(r->reason), "; ", msg);
            append_token(r->recommendation, sizeof(r->recommendation), "; ", "Consider archiving");
        }

        if (r->is_large) {
            stats->large_count++;
            stats->large_bytes += r->size_bytes;
            append_token(r->categories, sizeof(r->categories), "|", "Large File");
            char msg[128];
            snprintf(msg, sizeof(msg), "Size %s meets/exceeds %llu MB threshold",
                     size_str, (unsigned long long)large_threshold_mb);
            append_token(r->reason, sizeof(r->reason), "; ", msg);
            append_token(r->recommendation, sizeof(r->recommendation), "; ", "Review storage usage");
        }

        /* Deduplicated potential recovery: count each file AT MOST ONCE */
        if (strcmp(r->dup_role, "DUPLICATE") == 0 || r->is_temp || r->is_inactive) {
            stats->potential_recovery_bytes += r->size_bytes;
        }
    }

    uint64_t naive_sum = stats->dup_recoverable_bytes + stats->temp_bytes + stats->inactive_bytes;
    if (naive_sum > stats->potential_recovery_bytes) {
        stats->overlap_avoided_bytes = naive_sum - stats->potential_recovery_bytes;
    } else {
        stats->overlap_avoided_bytes = 0;
    }
}

/* ---------- CSV & TXT Export ---------- */

static void write_csv_escaped(FILE *fp, const char *s) {
    fputc('"', fp);
    if (s) {
        for (const char *p = s; *p; p++) {
            if (*p == '"') fputc('"', fp);
            if (*p == '\r' || *p == '\n') {
                fputc(' ', fp);
            } else {
                fputc(*p, fp);
            }
        }
    }
    fputc('"', fp);
}

static int export_csv(const char *csv_path, const FileList *files) {
    FILE *fp = fopen(csv_path, "wb");
    if (!fp) return 0;

    fprintf(fp,
        "id,filename,extension,size_bytes,path,modified_date,days_inactive,"
        "content_hash,dup_group,dup_role,is_duplicate,is_large,is_inactive,"
        "is_temp,is_normal,categories,reason,recommendation\n"
    );

    for (size_t i = 0; i < files->count; i++) {
        const FileRecord *r = &files->items[i];
        char hash_hex[24];
        if (r->hash_computed) {
            snprintf(hash_hex, sizeof(hash_hex), "%016llx", (unsigned long long)r->content_hash);
        } else {
            snprintf(hash_hex, sizeof(hash_hex), "N/A");
        }

        fprintf(fp, "%zu,", r->id);
        write_csv_escaped(fp, r->filename);
        fputc(',', fp);
        write_csv_escaped(fp, r->extension);
        fprintf(fp, ",%llu,", (unsigned long long)r->size_bytes);
        write_csv_escaped(fp, r->path);
        fprintf(fp, ",%s,%ld,%s,%s,%s,%d,%d,%d,%d,%d,",
                r->modified_date,
                r->days_inactive,
                hash_hex,
                r->dup_group,
                r->dup_role,
                r->is_duplicate,
                r->is_large,
                r->is_inactive,
                r->is_temp,
                r->is_normal);
        write_csv_escaped(fp, r->categories);
        fputc(',', fp);
        write_csv_escaped(fp, r->reason);
        fputc(',', fp);
        write_csv_escaped(fp, r->recommendation);
        fputc('\n', fp);
    }

    fclose(fp);
    return 1;
}

static int export_txt_report(
    const char *txt_path,
    const char *scan_root_utf8,
    uint64_t large_mb,
    long inactive_days,
    const FileList *files,
    const ScanStats *stats
) {
    FILE *fp = fopen(txt_path, "w");
    if (!fp) return 0;

    SYSTEMTIME st;
    GetLocalTime(&st);

    char total_str[32], dup_str[32], large_str[32], inact_str[32], temp_str[32], rec_str[32], ovl_str[32];
    format_bytes(stats->total_bytes, total_str, sizeof(total_str));
    format_bytes(stats->dup_recoverable_bytes, dup_str, sizeof(dup_str));
    format_bytes(stats->large_bytes, large_str, sizeof(large_str));
    format_bytes(stats->inactive_bytes, inact_str, sizeof(inact_str));
    format_bytes(stats->temp_bytes, temp_str, sizeof(temp_str));
    format_bytes(stats->potential_recovery_bytes, rec_str, sizeof(rec_str));
    format_bytes(stats->overlap_avoided_bytes, ovl_str, sizeof(ovl_str));

    fprintf(fp, "====================================================================\n");
    fprintf(fp, "  ECOBYTE X - DIGITAL SUSTAINABILITY AUDIT REPORT (PROTOTYPE v%s)\n", ECOBYTE_VERSION);
    fprintf(fp, "  \"Detect. Understand. Optimize. Prevent. Sustain.\"\n");
    fprintf(fp, "====================================================================\n\n");
    fprintf(fp, "Scan Timestamp     : %04d-%02d-%02d %02d:%02d:%02d\n",
            st.wYear, st.wMonth, st.wDay, st.wHour, st.wMinute, st.wSecond);
    fprintf(fp, "Target Directory   : %s\n", scan_root_utf8);
    fprintf(fp, "Large File Cutoff  : %llu MB\n", (unsigned long long)large_mb);
    fprintf(fp, "Inactive Cutoff    : %ld days\n\n", inactive_days);

    fprintf(fp, "--- SCAN OVERVIEW ---\n");
    fprintf(fp, "Directories Scanned    : %zu (Empty: %zu, Inaccessible: %zu)\n",
            stats->total_dirs, stats->empty_folders, stats->inaccessible_dirs);
    fprintf(fp, "Files Scanned          : %zu (Unreadable/Skipped Hash: %zu)\n",
            files->count, stats->inaccessible_files);
    fprintf(fp, "Total Scanned Storage  : %s (%llu bytes)\n\n",
            total_str, (unsigned long long)stats->total_bytes);

    fprintf(fp, "--- CLASSIFICATION SUMMARY ---\n");
    fprintf(fp, "Duplicate Groups       : %zu (%zu total files, %zu redundant copies)\n",
            stats->duplicate_groups, stats->duplicate_all_members, stats->duplicate_extra_copies);
    fprintf(fp, "  Redundant Dup Storage: %s\n", dup_str);
    fprintf(fp, "Large Files            : %zu (%s)\n", stats->large_count, large_str);
    fprintf(fp, "Inactive Candidates    : %zu (%s)\n", stats->inactive_count, inact_str);
    fprintf(fp, "Temporary Files        : %zu (%s)\n", stats->temp_count, temp_str);
    fprintf(fp, "Normal Files           : %zu\n\n", stats->normal_count);

    fprintf(fp, "--- STORAGE OPTIMIZER ESTIMATE ---\n");
    fprintf(fp, "Estimated Potential Recovery : %s\n", rec_str);
    fprintf(fp, "Double-Count Overlap Avoided : %s\n", ovl_str);
    fprintf(fp, "Note: Potential recovery is an estimate combining redundant duplicate\n");
    fprintf(fp, "copies, temporary files, and inactive candidates (each file counted\n");
    fprintf(fp, "at most once). Inactive or large files may still be important;\n");
    fprintf(fp, "always review before archiving or deleting.\n\n");

    fprintf(fp, "--- FLAGGED FILES (UP TO 50 SHOWN) ---\n");
    size_t shown = 0;
    for (size_t i = 0; i < files->count && shown < 50; i++) {
        const FileRecord *r = &files->items[i];
        if (r->is_normal) continue;
        char sz[32];
        format_bytes(r->size_bytes, sz, sizeof(sz));
        fprintf(fp, "[%s] %s (%s) | %s\n", r->categories, r->filename, sz, r->recommendation);
        fprintf(fp, "    Path   : %s\n", r->path);
        fprintf(fp, "    Reason : %s\n", r->reason);
        shown++;
    }
    if (shown == 0) {
        fprintf(fp, "No digital waste candidates detected. All files look healthy!\n");
    }

    fprintf(fp, "\n--- SAFETY NOTICE ---\n");
    fprintf(fp, "EcoByte X ran in strict read-only mode. No files were deleted or modified.\n");
    fclose(fp);
    return 1;
}

/* ---------- CLI Entry Point ---------- */

static void print_usage(const char *prog) {
    printf("EcoByte X Scanner Engine v%s\n", ECOBYTE_VERSION);
    printf("Usage:\n");
    printf("  %s [-d <directory>] [-l <large_MB>] [-i <inactive_days>] [-o <output.csv>] [-t <report.txt>]\n\n", prog);
    printf("Options:\n");
    printf("  -d <path>   Directory to scan recursively (prompts if omitted)\n");
    printf("  -l <MB>     Large file threshold in MB (default: %llu)\n", (unsigned long long)DEFAULT_LARGE_MB);
    printf("  -i <days>   Inactive candidate threshold in days (default: %d)\n", DEFAULT_INACTIVE_DAYS);
    printf("  -o <file>   Output CSV file path (default: scan_results.csv)\n");
    printf("  -t <file>   Output TXT summary path (default: scan_report.txt)\n");
    printf("  -h          Show this help message\n");
}

int main(int argc, char *argv[]) {
    SetConsoleOutputCP(CP_UTF8);

    char dir_input[1024] = "";
    char csv_out[1024] = "scan_results.csv";
    char txt_out[1024] = "scan_report.txt";
    uint64_t large_mb = DEFAULT_LARGE_MB;
    long inactive_days = DEFAULT_INACTIVE_DAYS;

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-h") == 0 || strcmp(argv[i], "--help") == 0) {
            print_usage(argv[0]);
            return 0;
        } else if (strcmp(argv[i], "-d") == 0 && i + 1 < argc) {
            snprintf(dir_input, sizeof(dir_input), "%s", argv[++i]);
        } else if (strcmp(argv[i], "-l") == 0 && i + 1 < argc) {
            large_mb = strtoull(argv[++i], NULL, 10);
            if (large_mb == 0) large_mb = 1;
        } else if (strcmp(argv[i], "-i") == 0 && i + 1 < argc) {
            inactive_days = strtol(argv[++i], NULL, 10);
            if (inactive_days < 0) inactive_days = 0;
        } else if (strcmp(argv[i], "-o") == 0 && i + 1 < argc) {
            snprintf(csv_out, sizeof(csv_out), "%s", argv[++i]);
        } else if (strcmp(argv[i], "-t") == 0 && i + 1 < argc) {
            snprintf(txt_out, sizeof(txt_out), "%s", argv[++i]);
        } else if (argv[i][0] != '-' && dir_input[0] == '\0') {
            snprintf(dir_input, sizeof(dir_input), "%s", argv[i]);
        } else {
            fprintf(stderr, "Unknown or incomplete option: %s\n", argv[i]);
            print_usage(argv[0]);
            return 1;
        }
    }

    if (dir_input[0] == '\0') {
        printf("============================================================\n");
        printf("  EcoByte X - Smart Digital Waste Scanner (Prototype)\n");
        printf("  Detect. Understand. Optimize. Prevent. Sustain.\n");
        printf("============================================================\n\n");
        printf("Enter directory path to scan: ");
        if (!fgets(dir_input, sizeof(dir_input), stdin)) {
            fprintf(stderr, "Failed to read directory path.\n");
            return 1;
        }
        size_t len = strlen(dir_input);
        while (len > 0 && (dir_input[len - 1] == '\n' || dir_input[len - 1] == '\r')) {
            dir_input[--len] = '\0';
        }
        /* Strip surrounding quotes if user dragged-and-dropped a folder */
        if (len >= 2 && dir_input[0] == '"' && dir_input[len - 1] == '"') {
            memmove(dir_input, dir_input + 1, len - 2);
            dir_input[len - 2] = '\0';
        }
    }

    if (dir_input[0] == '\0') {
        fprintf(stderr, "Error: No directory path provided.\n");
        return 1;
    }

    wchar_t *wdir = arg_to_wide(dir_input);
    if (!wdir) {
        fprintf(stderr, "Error: Invalid directory path encoding.\n");
        return 1;
    }

    /* Trim trailing backslash unless it is a drive root like C:\ */
    size_t wlen = wcslen(wdir);
    while (wlen > 3 && (wdir[wlen - 1] == L'\\' || wdir[wlen - 1] == L'/')) {
        wdir[--wlen] = L'\0';
    }

    DWORD attrs = GetFileAttributesW(wdir);
    if (attrs == INVALID_FILE_ATTRIBUTES || !(attrs & FILE_ATTRIBUTE_DIRECTORY)) {
        fprintf(stderr, "Error: Target path does not exist or is not a directory: %s\n", dir_input);
        free(wdir);
        return 1;
    }

    char *root_utf8 = wide_to_utf8(wdir);
    uint64_t large_bytes = large_mb * 1024ULL * 1024ULL;

    printf("Scanning directory : %s\n", root_utf8 ? root_utf8 : dir_input);
    printf("Large threshold    : %llu MB\n", (unsigned long long)large_mb);
    printf("Inactive threshold : %ld days\n", inactive_days);
    printf("Mode               : Strict Read-Only (no files modified or deleted)\n\n");

    FileList files;
    file_list_init(&files);
    ScanStats stats;
    memset(&stats, 0, sizeof(stats));

    scan_directory(wdir, large_bytes, inactive_days, &files, &stats);
    detect_duplicates(&files, &stats);
    finalize_classifications(&files, &stats, large_mb, inactive_days);

    int csv_ok = export_csv(csv_out, &files);
    int txt_ok = export_txt_report(txt_out, root_utf8 ? root_utf8 : dir_input, large_mb, inactive_days, &files, &stats);

    char total_str[32], dup_str[32], rec_str[32];
    format_bytes(stats.total_bytes, total_str, sizeof(total_str));
    format_bytes(stats.dup_recoverable_bytes, dup_str, sizeof(dup_str));
    format_bytes(stats.potential_recovery_bytes, rec_str, sizeof(rec_str));

    printf("--- Scan Complete ---\n");
    printf("Directories scanned  : %zu (Empty: %zu, Inaccessible: %zu)\n",
           stats.total_dirs, stats.empty_folders, stats.inaccessible_dirs);
    printf("Files scanned        : %zu\n", files.count);
    printf("Total size           : %s\n", total_str);
    printf("Duplicate groups     : %zu (%zu redundant copies, %s)\n",
           stats.duplicate_groups, stats.duplicate_extra_copies, dup_str);
    printf("Large files          : %zu\n", stats.large_count);
    printf("Inactive candidates  : %zu\n", stats.inactive_count);
    printf("Temporary files      : %zu\n", stats.temp_count);
    printf("Potential recovery   : %s (deduplicated estimate)\n", rec_str);
    printf("CSV exported         : %s (%s)\n", csv_out, csv_ok ? "OK" : "FAILED");
    printf("TXT report exported  : %s (%s)\n", txt_out, txt_ok ? "OK" : "FAILED");

    free(root_utf8);
    free(wdir);
    file_list_free(&files);

    return (csv_ok && txt_ok) ? 0 : 1;
}
