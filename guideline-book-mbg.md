# Ompreng BeSI (MBG App) Operational Guideline Book

This operational manual documents the workflows, interface controls, and database interactions of the **Ompreng BeSI (Sistem Monitoring MBG)** web application for the **Makan Bergizi Gratis (MBG)** program. It covers daily operations for three user roles: **Guru / Guru Piket**, **Kepala Sekolah**, and **Siswa**.

All features documented here map directly to the Next.js App Router pages in `src/app/` and the PostgreSQL schema in `supabase/schema.sql`.

---

## 1. System overview and role access matrix

The application runs on Next.js with Supabase as the single source of truth for authentication, relational data, real-time subscriptions, and file storage (`mbg-assets` bucket).

### Daily distribution lifecycle

```mermaid
flowchart LR
  A["1. Arrival and QC check<br/>(/kedatangan)"] --> B["2. Master QR and PIN active<br/>(organoleptic_tests)"]
  B --> C["3. Student and class claim<br/>(/ and /konfirmasi/kelas)"]
  C --> D["4. Real-time monitoring<br/>(/dashboard)"]
  D --> E["5. Correction and reporting<br/>(/laporan)"]
```

### Role-based route access

Access rules are enforced in `src/components/navigation/Sidebar.tsx`, `src/components/navigation/BottomNavigation.tsx`, and `src/components/auth/ProtectedRoute.tsx`.

| Module | Route | Source file | Siswa | Guru / Guru Piket | Kepala Sekolah |
| :--- | :--- | :--- | :---: | :---: | :---: |
| Student scan portal | `/` | `src/app/page.tsx` | Yes | Yes | Yes |
| Staff and student login | `/login` | `src/app/login/page.tsx` | Yes | Yes | Yes |
| Student identity login | `/login-siswa` | `src/app/login-siswa/page.tsx` | Yes | Yes | Yes |
| Real-time monitor | `/dashboard` | `src/app/dashboard/page.tsx` | No | Yes | Yes (with correction) |
| Arrival and food QC | `/kedatangan` | `src/app/kedatangan/page.tsx` | No | Yes | Yes |
| Collective class checklist | `/konfirmasi/kelas` | `src/app/konfirmasi/kelas/page.tsx` | No | Yes | Yes |
| Individual and late claim | `/konfirmasi/individu` | `src/app/konfirmasi/individu/page.tsx` | No | Yes | Yes |
| Reports and SPPG audit | `/laporan` | `src/app/laporan/page.tsx` | No | Yes (with correction) | Yes (with correction) |
| Class master data | `/admin/kelas` | `src/app/admin/kelas/page.tsx` | No | Yes | Yes |
| Student master data | `/siswa` | `src/app/siswa/page.tsx` | No | Yes | Yes |
| Static QR poster print | `/admin/qrcode` | `src/app/admin/qrcode/page.tsx` | No | Yes | Yes |

### Navigation and responsive ergonomics

- **Desktop navigation (`src/components/navigation/Sidebar.tsx`):** Fixed left sidebar with a collapse toggle. Width transitions run over `300ms` with `cubic-bezier(0.32, 0.72, 0, 1)` easing (Slow In and Slow Out) so the main workspace expands without jarring jumps.
- **Mobile navigation (`src/components/navigation/BottomNavigation.tsx` and `src/components/ui/tubelight-navbar.tsx`):** Floating bottom bar displayed below the `lg` breakpoint. Every navigation item enforces `min-h-[44px]` for reliable thumb tapping in the field. The active indicator slides with a `300ms` overshoot curve (`cubic-bezier(0.34, 1.35, 0.64, 1)`), applying Follow Through and Exaggeration while keeping GPU-accelerated `transform` properties.
- **Reduced motion compliance (`src/components/ui/SplashScreen.tsx`):** Startup transitions check `prefers-reduced-motion: reduce` and shorten animation duration from `1800ms` to `400ms` when enabled.

---

## 2. Role guide: Guru / Guru Piket

Staff accounts (`guru_piket` or `guru`) sign in at `/login` (`src/app/login/page.tsx`) using their registered email and password under the **Login Petugas** tab.

### 2.1 Food arrival and organoleptic quality check (`/kedatangan`)

Source: `src/app/kedatangan/page.tsx` and `src/components/operasional/QualityCheckCard.tsx`.

Before students can claim meals, Guru Piket must verify the delivery from the SPPG catering partner and open the daily session in `public.organoleptic_tests`:

1. **Verify SPPG partner:** Check the partner name on the **Mitra Penyedia MBG (SPPG)** card. Click the edit button to update the partner name for the current session, or check **Terapkan sebagai mitra default sekolah** to update `schools.nama_sppg_mitra`.
2. **Run the 4-parameter quality check:** Select values for **Aroma Makanan** (`status_aroma`), **Rasa Makanan** (`status_rasa`), **Tekstur Makanan** (`status_tekstur`), and **Kebersihan Wadah Ompreng** (`status_wadah`). When all checks meet standard criteria, click **Set Standar SOP Layak** to fill all four fields and mark the sample checkbox in one tap.
3. **Upload sample food photo:** Click **Ambil Foto** in the **Foto Sampel Makanan** box. The image uploads to the `mbg-assets` Supabase Storage bucket under `sampel/` and stores the public URL in `foto_sampel_url`.
4. **Confirm food bank sample:** Check **1 Porsi Sampel Bank Makanan Disimpan (2x24 Jam)** (`is_sampel_disimpan`).
5. **Set QC conclusion (`kesimpulan`):**
   - **LAYAK EDAR:** Opens distribution and issues the daily **Master QR** (`master_qr_token`) and **4-Digit PIN** (`kode_pin_harian`).
   - **TOLAK / RETUR:** Displays a red alert banner (**Status TOLAK / RETUR Aktif**) and blocks all student meal claims for the day.
6. **Open the session:** Click **Lapor MBG Datang & Buka Distribusi**. The right panel replaces the **Menunggu Kedatangan MBG** empty state with the active Master QR code and 4-digit PIN.

### 2.2 Daily student attendance management (`/konfirmasi/kelas` and `/konfirmasi/individu`)

- **Collective class checklist (`src/app/konfirmasi/kelas/page.tsx`):** Select a class from `public.classes`, review the active student roster from `public.students`, toggle individual checkboxes for present students, and submit. The action invokes the `konfirmasi_massal_kelas` RPC, updating `daily_attendances` and inserting per-student rows into `student_mbg_logs`. Students who already received a portion are locked to prevent duplicate claims.
- **Late and individual claims (`src/app/konfirmasi/individu/page.tsx`):** Search by student name or NISN via `cari_siswa_konfirmasi`, then confirm receipt for students who arrived late or missed the class batch. If no record matches, the screen displays **Tidak ada siswa yang cocok dengan kata kunci pencarian.**

### 2.3 PIN and QR verification workflow

When representatives scan the Master QR or enter the 4-digit PIN at `/` (`src/app/page.tsx`), `verifyStudentPinOrQr` validates the token directly against today's row in `public.organoleptic_tests`:

- Valid QR tokens follow the format `MBG-YYYYMMDD-XXXX`.
- If a device camera fails or lighting is poor, the user switches to **Input PIN 4-Digit** and types the 4 numeric digits announced by Guru Piket.
- If the session is not open or marked `TOLAK_RETUR`, verification returns a clear error alert and stops the claim flow.

### 2.4 Offline queue claiming (`src/lib/offline-queue.ts`)

When school Wi-Fi drops during peak meal hours, claims do not fail silently:

1. `enqueueOfflineClaim` stores pending `KOLEKTIF_KELAS` or `MANDIRI` claim payloads in IndexedDB (`mbg_offline_store`, object store `claims_queue`) with status `PENDING`.
2. If IndexedDB is unavailable in the browser context, the queue falls back to `mbg_offline_claim_fallback`.
3. When the browser supports `SyncManager`, the app registers a Service Worker background sync tag so queued claims transmit to Supabase once connectivity returns.

### 2.5 Incident and allergy reporting

- **Incident logs (`/kedatangan`):** On the **Catatan Kejadian Khusus** card, click **+ Catat Kejadian** to insert a row into `public.incident_reports`. Each record captures `judul_kejadian`, `kategori` (`keterlambatan`, `kualitas_makanan`, `kemasan_rusak`, `alergi_siswa`, `lainnya`), `tingkat_keparahan` (`rendah`, `sedang`, `tinggi`, `kritis`), `deskripsi`, `tindak_lanjut`, and `status_penyelesaian` (`menunggu`, `diproses`, `selesai`). When no incidents exist for the day, the card shows **Tidak ada kejadian khusus hari ini.**
- **Student allergy records (`/siswa` and `/admin/kelas`):** In `src/app/siswa/page.tsx` and `src/app/admin/kelas/page.tsx`, staff record dietary allergies in `students.alergi_makanan` during manual entry, editing, or Excel/CSV import. Allergy flags appear alongside student names during roster confirmation.

### 2.6 Master data and static poster printing

- **Class management (`src/app/admin/kelas/page.tsx`):** Create, edit, and delete rows in `public.classes`, filter by grade (`tingkat`) and major (`jurusan`), inspect per-class student lists, and import `.xlsx`/`.csv` files scoped to a specific class.
- **Student management (`src/app/siswa/page.tsx`):** Search, add, edit, deactivate, or bulk-import students into `public.students` with automatic phone normalization to `628xxx`.
- **Static QR posters (`src/app/admin/qrcode/page.tsx`):** Print a static portal QR poster using **Cetak Poster (Print / PDF)** for classrooms and distribution tables.

### 2.7 UI/UX notes for field usage

- Action buttons across `/kedatangan` and `/konfirmasi/kelas` use the `micro-tap` interaction class (Squash and Stretch via subtle active scale compression over `150ms`) so teachers receive immediate tactile confirmation on touchscreens.
- Modals dim the backdrop and trap visual focus (Staging) while closing cleanly via the `Escape` key or cancel button.

---

## 3. Role guide: Kepala Sekolah

Principals (`kepala_sekolah`) sign in at `/login` under **Login Petugas** and land on the real-time executive dashboard.

### 3.1 Executive dashboard analytics (`/dashboard`)

Source: `src/app/dashboard/page.tsx` and `src/components/dashboard/DashboardCharts.tsx`.

The dashboard subscribes to live Supabase updates and displays four operational views:

1. **Top KPI cards:** Total registered students (`totalSiswaSemua`), portions absorbed (`totalPorsiTerserap`), remaining portions (`totalPorsiSisa`), and completion percentage (`persenSelesai`).
2. **Portion absorption and ompreng health (`Rasio Serapan & Wadah`):**
   - An SVG donut chart visualizes absorbed, remaining, and waiting ratios with `700ms` stroke transitions.
   - Below the chart, the ompreng health bar tracks returned containers from `daily_attendances` across three exact fields: `ompreng_utuh` (intact, green), `ompreng_rusak` (damaged, amber), and `ompreng_hilang` (missing, red).
3. **Department, grade, and peak-hour breakdown (`Komparasi Serapan & Jam Puncak`):**
   - **Jurusan tab:** Horizontal progress bars grouped by department (`RPL`, `TKJ`, `IPA`, `IPS`, `AKUNTANSI`, `UMUM`).
   - **Tingkat tab:** Absorption rates grouped by grade level (`X`, `XI`, `XII`).
   - **Jam Puncak tab:** Histogram of claim timestamps from `student_mbg_logs`, highlighting the busiest time bucket. When no claims exist yet, it shows **Belum ada transaksi pengambilan hari ini**.
4. **Per-class status and live activity feed:**
   - **Status Per Kelas:** Scrollable list showing each class progress bar and badge (`Menunggu`, `Sisa`, or `Selesai`). Displays **Belum ada data kelas.** when no classes exist.
   - **Aktivitas Terkini (Real-time):** Chronological stream of collective (`KOLEKTIF_KELAS`) and individual (`MANDIRI`) claims.

### 3.2 Attendance correction and audit trail (`CORRECTION_BY_KEPSEK`)

Kepala Sekolah has post-operational correction authority on both `/dashboard` (**Status Per Kelas**) and `/laporan` (**Laporan Per Kelas** tab):

1. Click **Koreksi** on the target class row.
2. Review the Dapodik quota displayed at the top of the modal.
3. Enter the corrected **Jumlah Hadir (Ambil)** and **Jumlah Absen** values.
4. Provide a mandatory correction reason (`alasanKoreksi`) and submit.
5. `correctClassAttendance` updates `public.daily_attendances` in Supabase and writes an immutable entry to `public.riwayat_aktivitas` with `aktivitas = 'CORRECTION_BY_KEPSEK'`, storing both `data_sebelum` and `data_sesudah` JSON snapshots.

### 3.3 Export and print reporting (`/laporan`)

Source: `src/app/laporan/page.tsx`, `src/components/laporan/LaporanCharts.tsx`, and `src/components/laporan/PrintReportDocument.tsx`.

Select a target date to inspect four reporting tabs:

- **Laporan Harian:** Displays school-wide totals, a multi-bar class comparison chart against the school average benchmark line, food waste estimation (calculated at `350g` per unclaimed portion), SPPG arrival punctuality against the `10:30 WIB` target (`Tepat Waktu` or `Terlambat`), and **Bagian C: Catatan Kejadian Khusus MBG**.
- **Laporan Per Siswa:** Filterable table of individual student receipts. Displays **Tidak ada data penerimaan pada tanggal dan filter ini.** when empty.
- **Laporan Per Kelas:** Class-level quota, present count, absent count, percentage, and the **Koreksi Kepsek** action column.
- **Kejadian Khusus:** Full incident register with category, severity, and resolution filters.

Every active tab supports three export controls in the page header:

- **Export Excel (Tab Ini):** Generates and downloads a `.xlsx` spreadsheet of the active tab.
- **Export CSV (Tab Ini):** Downloads a comma-separated `.csv` file of the active tab.
- **Cetak PDF (Tab Ini):** Triggers browser print media (`@media print`) using `PrintReportDocument.tsx`, hiding interactive chrome (`no-print`) and rendering a formal tabular report with signature blocks.

### 3.4 UI/UX notes for executive review

- Tab switching between `Jurusan`, `Tingkat`, and `Jam Puncak` updates the active pill state within `200ms` (Timing) with clear color contrast against the card surface.
- Progress bars animate smoothly across `500ms` to `700ms` on data refresh so absorption changes remain legible without layout shifts.

---

## 4. Role guide: Siswa

Students and class representatives interact primarily with `/login-siswa`, `/login`, and `/`.

### 4.1 Student portal login and guest mode

- **Dedicated student login (`src/app/login-siswa/page.tsx`) or unified login (`src/app/login/page.tsx`, tab `Login Siswa`):**
  1. Enter **Nama Lengkap Siswa** and **Nomor HP WhatsApp** (`628xxx`).
  2. Numbers typed with a `08xx` prefix convert automatically to `628xxx` via `normalizePhone628`.
  3. `authenticateStudentByNameAndPhone` matches the name and phone number against `public.students` and redirects to `/`.
- **Guest mode (no login required):** Students can click **Lanjut Tanpa Login (Guest Mode Klaim Langsung)** or open `/` directly. When submitting a claim, the **Verifikasi Identitas Siswa (Guest Mode)** modal asks for full name and WhatsApp number (`628xxx`), then verifies or registers the student record via `verifyOrRegisterGuestStudent`.

### 4.2 Self-scan and collection workflow (`/`)

Source: `src/app/page.tsx`.

1. **Optional push notifications:** Click **Aktifkan Notifikasi** in the page header to subscribe via `/api/push/subscribe` (`push_subscriptions` table). The button label switches to **Push Notif Aktif** once enabled.
2. **Location verification:** On the **Verifikasi Lokasi & Hak Ambil MBG** card, choose **Scan Master QR** (camera scanner) or **Input PIN 4-Digit** (four `56px x 64px` numeric inputs with automatic focus advance and backspace navigation).
3. **Class and roster selection:** After verification succeeds, select the class, confirm present students, and submit the claim.
4. **Confirmation modal:** The app displays the confirmed portion count and skipped duplicate count.

### 4.3 Organoleptic menu inspection

When a student completes verification at `/`, the page loads today's `organoleptic_tests` record from Supabase. Students can inspect the verified arrival status (`TEPAT_WAKTU` or `TERLAMBAT`) and food safety conclusion (`LAYAK_EDAR`) recorded by Guru Piket before taking their portions. If Guru Piket sets `kesimpulan` to `TOLAK_RETUR`, the student portal blocks claims and displays a safety cancellation notice.

### 4.4 EdTech CRM scholarship banner interactions

After a successful meal claim, `getActiveCrmCampaigns` fetches active rows from `public.crm_campaigns` filtered by the student's `jurusan` (matching specific majors or `UMUM`):

1. Matching scholarship or campus program banners render inside the post-claim confirmation view with the campaign title (`judul_promo`), target faculty (`rekomendasi_fakultas_ubsi`), and CTA button (`cta_url_template`).
2. Clicking the CTA triggers `recordCrmBannerClick`, which inserts a click event into `public.crm_click_logs`, updates the student's `lead_score` and `lead_status` (`COLD`, `WARM`, `HOT`), writes a `CRM_BANNER_CLICK` audit entry to `public.riwayat_aktivitas`, and opens the configured WhatsApp or program URL.

### 4.5 UI/UX notes for student mobile screens

- Numeric PIN inputs (`pin-input-0` through `pin-input-3`) use `inputMode="numeric"` and `pattern="[0-9]*"` to summon the numeric keypad on mobile devices, with visible blue focus rings (`focus:ring-4 focus:ring-brand-blue/15`) for clear Staging and keyboard accessibility.
- Primary buttons and segmented tabs enforce a minimum `44px` tap target height (`min-h-[44px]`) to reduce mis-taps during crowded school break distribution.

---

## 5. Operational troubleshooting reference

| Symptom | Root cause | Resolution |
| :--- | :--- | :--- |
| QR camera fails to scan at `/` | Camera permission denied or low ambient light. | Switch to the **Input PIN 4-Digit** tab and enter the daily 4-digit PIN from Guru Piket. |
| Student login rejects phone number | Phone number does not match the `628xxx` format or is not registered in `public.students`. | Enter digits starting with `08xx` or `628xx` and verify the student record exists in `/siswa`. |
| Meal claim blocked on student device | Daily arrival session has not been opened, or QC is set to `TOLAK_RETUR`. | Guru Piket must submit **Lapor MBG Datang & Buka Distribusi** with **LAYAK EDAR** at `/kedatangan`. |
| Sample photo upload fails in `/kedatangan` | Storage bucket `mbg-assets` missing or missing `INSERT`/`UPDATE` policy on `storage.objects`. | Create public bucket `mbg-assets` in Supabase Storage and apply the authenticated upload policies. |
| Tables or charts show an empty state | No records exist in Supabase for the selected school, date, or search filter. | Check the date picker and filter controls, or add master classes in `/admin/kelas` and students in `/siswa`. |
