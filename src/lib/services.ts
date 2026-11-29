import { supabase } from './supabase/client';
import {
  School,
  DistribusiMBG,
  Kelas,
  PenerimaanMBG,
  Siswa,
  RiwayatAktivitas,
  StatusPenerimaan,
  OrganolepticTest,
  DailyAttendance,
  StudentMbgLog,
  LiveActivityFeedItem,
  ClassMonitoringStatus,
  StudentRecord,
  OrganolepticKesimpulan,
  AttendanceStatus,
  CrmCampaign,
  StudentAuthProfile,
  IncidentReport,
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  OmprengHealthStats,
  PeakHourBucket,
  DepartmentAbsorptionStats,
  GradeLevelAbsorptionStats,
  MonitoringOverviewData,
} from './types';
import { getJakartaDateString } from './utils';
import type { DapodikStudentRow } from './dapodik-import';

// ============================================================
// LOCAL STORAGE RESILIENCE HELPERS (OFFLINE-FIRST PWA)
// ============================================================

export function getActiveSchoolIdFromStorage(overrideSchoolId?: string): string {
  if (overrideSchoolId) return overrideSchoolId;
  if (typeof window !== 'undefined') {
    const activeSwitch = localStorage.getItem('mbg_active_school_id');
    if (activeSwitch) return activeSwitch;
    try {
      const staffRaw = localStorage.getItem('mbg_staff_session');
      if (staffRaw) {
        const parsed = JSON.parse(staffRaw);
        if (parsed?.id_sekolah) return parsed.id_sekolah;
      }
    } catch {
      // ignore
    }
  }
  return '11111111-1111-1111-1111-111111111111';
}

// ============================================================
// CORE AUTH & ACTIVITY LOGGING
// ============================================================

export async function logActivity(
  aktivitas: string,
  tabelTerkait: string,
  dataId: string | null = null,
  dataSebelum: any = null,
  dataSesudah: any = null,
  penggunaId: string | null = null
) {
  const nowIso = new Date().toISOString();
  try {
    const isUuid = (val: string | null) =>
      !!val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
    const { error } = await supabase.from('riwayat_aktivitas').insert({
      aktivitas,
      tabel_terkait: tabelTerkait,
      data_id: isUuid(dataId) ? dataId : null,
      data_sebelum: dataSebelum,
      data_sesudah: dataSesudah,
      pengguna_id: isUuid(penggunaId) ? penggunaId : null,
      waktu_aktivitas: nowIso,
    });
    if (error) {
      console.warn('Supabase audit log error:', error.message);
    }
  } catch (err) {
    console.warn('Supabase audit log exception:', err);
  }
}

// ============================================================
// TAHAP 1: CORE MBG ARRIVAL & ORGANOLEPTIC TEST (PURE SUPABASE)
// ============================================================

export async function getTodayOrganolepticSession(
  schoolId?: string
): Promise<OrganolepticTest | null> {
  const today = getJakartaDateString();
  const targetSchoolId = getActiveSchoolIdFromStorage(schoolId);
  try {
    const { data, error } = await supabase
      .from('organoleptic_tests')
      .select('*')
      .eq('tanggal', today)
      .eq('id_sekolah', targetSchoolId)
      .order('dibuat_pada', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Supabase getTodayOrganolepticSession error:', error.message);
      return null;
    }

    return (data as OrganolepticTest) || null;
  } catch (e) {
    console.error('Supabase getTodayOrganolepticSession exception:', e);
    return null;
  }
}

export async function triggerMBGArrivalSession(params: {
  jamTiba: string;
  statusKetepatan: 'TEPAT_WAKTU' | 'TERLAMBAT';
  kesimpulan: OrganolepticKesimpulan;
  statusAroma: string;
  statusRasa: string;
  statusTekstur: string;
  statusWadah: string;
  fotoSampelUrl?: string | null;
  isSampelDisimpan: boolean;
  catatan?: string;
  idSekolah?: string;
  guruPiketId?: string;
  namaSppgAktual?: string | null;
}): Promise<OrganolepticTest> {
  const today = getJakartaDateString();
  const dateStr = today.replace(/-/g, '');
  const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  const masterQrToken = `MBG-${dateStr}-${randomSuffix}`;
  const kodePinHarian = String(Math.floor(1000 + Math.random() * 9000));

  let userId: string | null = null;
  try {
    const { data: userData } = await supabase.auth.getUser();
    userId = params.guruPiketId || userData?.user?.id || null;
  } catch (e) {
    // ignore
  }

  // 1. Validate Guru PIC MBG ID & Get School ID if not provided
  let validGuruPiketId: string | null = null;
  let schoolId: string | null = params.idSekolah || null;

  if (userId) {
    try {
      const { data: profile } = await supabase
        .from('pengguna')
        .select('id, id_sekolah')
        .eq('id', userId)
        .maybeSingle();
      if (profile) {
        validGuruPiketId = profile.id;
        if (!schoolId && profile.id_sekolah) {
          schoolId = profile.id_sekolah;
        }
      }
    } catch (e) {
      // ignore
    }
  }

  // Fallback to first school if still null (for demo)
  if (!schoolId) {
    try {
      const { data: schools } = await supabase.from('schools').select('id').limit(1);
      if (schools && schools.length > 0 && schools[0].id) {
        schoolId = schools[0].id;
      }
    } catch (e) {
      // ignore
    }
  }
  const finalSchoolId: string = schoolId || SEED_SCHOOL.id;

  // Fallback local session object ready (guaranteed valid UUID & offline-first)
  const localSessionId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0')}`;

  const fallbackSession: OrganolepticTest = {
    id: localSessionId,
    id_sekolah: finalSchoolId,
    id_guru_piket: validGuruPiketId || userId || '00000000-0000-0000-0000-000000000000',
    tanggal: today,
    jam_tiba: params.jamTiba,
    master_qr_token: masterQrToken,
    kode_pin_harian: kodePinHarian,
    status_ketepatan: params.statusKetepatan,
    status_aroma: params.statusAroma,
    status_rasa: params.statusRasa,
    status_tekstur: params.statusTekstur,
    status_wadah: params.statusWadah,
    foto_sampel_url: params.fotoSampelUrl || null,
    is_sampel_disimpan: params.isSampelDisimpan,
    catatan_kelayakan: params.catatan || null,
    kesimpulan: params.kesimpulan,
    catatan_kejadian_khusus: null,
    nama_sppg_aktual: params.namaSppgAktual || null,
    dibuat_pada: new Date().toISOString(),
  };

  let sessionResult: OrganolepticTest = fallbackSession;

  // Try saving to Supabase (Update if today's session already exists, otherwise Insert)
  try {
    const payload: any = {
      id_sekolah: finalSchoolId,
      tanggal: today,
      jam_tiba: params.jamTiba,
      master_qr_token: masterQrToken,
      kode_pin_harian: kodePinHarian,
      status_ketepatan: params.statusKetepatan,
      status_aroma: params.statusAroma,
      status_rasa: params.statusRasa,
      status_tekstur: params.statusTekstur,
      status_wadah: params.statusWadah,
      foto_sampel_url: params.fotoSampelUrl || null,
      is_sampel_disimpan: params.isSampelDisimpan,
      catatan_kelayakan: params.catatan || null,
      kesimpulan: params.kesimpulan,
      nama_sppg_aktual: params.namaSppgAktual || null,
    };
    if (validGuruPiketId) {
      payload.id_guru_piket = validGuruPiketId;
    }

    const { data: existingRows } = await supabase
      .from('organoleptic_tests')
      .select('id')
      .eq('tanggal', today)
      .order('dibuat_pada', { ascending: false });

    let savedData: any = null;
    let saveError: any = null;

    if (existingRows && existingRows.length > 0) {
      const targetId = existingRows[0].id;
      const { data: updatedRows, error: updErr } = await supabase
        .from('organoleptic_tests')
        .update(payload)
        .eq('tanggal', today)
        .select();
      saveError = updErr;
      savedData = updatedRows?.find((r: any) => r.id === targetId) || updatedRows?.[0] || null;
    }

    if (!savedData) {
      const { data: insertedData, error: insErr } = await supabase
        .from('organoleptic_tests')
        .insert(payload)
        .select()
        .single();
      savedData = insertedData;
      saveError = insErr;
    }

    if (!saveError && savedData) {
      sessionResult = savedData as OrganolepticTest;

      // Ensure Daily Attendances exist for all classes in this school in Supabase
      const { data: existingDa } = await supabase
        .from('daily_attendances')
        .select('id_kelas')
        .eq('id_uji', savedData.id);

      const existingClassIds = new Set((existingDa || []).map((d: any) => d.id_kelas));

      const { data: classes } = await supabase
        .from('classes')
        .select('id, total_siswa_dapodik')
        .eq('id_sekolah', finalSchoolId);

      if (classes && classes.length > 0) {
        const missingClasses = classes.filter((c) => !existingClassIds.has(c.id));
        if (missingClasses.length > 0) {
          const attendances = missingClasses.map((c) => ({
            id_kelas: c.id,
            id_uji: savedData.id,
            tanggal: today,
            jumlah_hadir: 0,
            jumlah_absen: c.total_siswa_dapodik,
            status_ambil: 'MENUNGGU' as AttendanceStatus,
          }));
          await supabase.from('daily_attendances').insert(attendances);
        }
      }
      logActivity('trigger_mbg_arrival', 'organoleptic_tests', savedData.id, null, savedData, validGuruPiketId || userId);
    } else {
      throw new Error(saveError?.message || 'Gagal menyimpan sesi kedatangan MBG ke Supabase.');
    }
  } catch (err: any) {
    throw new Error(err?.message || 'Gagal menyimpan sesi kedatangan MBG ke Supabase.');
  }

  // Dispatch events to notify UI, student app, and push notification banners
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mbg-session-updated', { detail: sessionResult }));
    window.dispatchEvent(
      new CustomEvent('mbg-push-notification', {
        detail: {
          title: 'MBG Tiba di Sekolah!',
          body: `Distribusi telah dibuka. Master QR & PIN (${kodePinHarian}) siap digunakan.`,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        },
      })
    );
  }

  return sessionResult;
}

export async function updateOrganolepticQC(
  session: OrganolepticTest,
  updates: Partial<OrganolepticTest>
): Promise<OrganolepticTest> {
  const { data, error } = await supabase
    .from('organoleptic_tests')
    .update(updates)
    .eq('id', session.id)
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal memperbarui data QC di Supabase.');
  }

  return data as OrganolepticTest;
}

// ============================================================
// TAHAP 2: MONITORING & REALTIME FEED
// ============================================================

export function aggregateByDepartment(classes: ClassMonitoringStatus[]): DepartmentAbsorptionStats[] {
  const map: Record<string, { totalSiswa: number; jumlahHadir: number; jumlahAbsen: number }> = {};
  for (const c of classes) {
    const jur = c.jurusan || 'UMUM';
    if (!map[jur]) {
      map[jur] = { totalSiswa: 0, jumlahHadir: 0, jumlahAbsen: 0 };
    }
    map[jur].totalSiswa += c.total_siswa;
    map[jur].jumlahHadir += c.jumlah_hadir;
    map[jur].jumlahAbsen += c.jumlah_absen;
  }
  return Object.entries(map).map(([jurusan, data]) => ({
    jurusan,
    totalSiswa: data.totalSiswa,
    jumlahHadir: data.jumlahHadir,
    jumlahAbsen: data.jumlahAbsen,
    persen: data.totalSiswa > 0 ? Math.round((data.jumlahHadir / data.totalSiswa) * 100) : 0,
  })).sort((a, b) => b.persen - a.persen);
}

export function aggregateByGradeLevel(classes: ClassMonitoringStatus[]): GradeLevelAbsorptionStats[] {
  const map: Record<string, { totalSiswa: number; jumlahHadir: number; jumlahAbsen: number }> = {};
  for (const c of classes) {
    const ting = c.tingkat || 'Lainnya';
    if (!map[ting]) {
      map[ting] = { totalSiswa: 0, jumlahHadir: 0, jumlahAbsen: 0 };
    }
    map[ting].totalSiswa += c.total_siswa;
    map[ting].jumlahHadir += c.jumlah_hadir;
    map[ting].jumlahAbsen += c.jumlah_absen;
  }
  return Object.entries(map).map(([tingkat, data]) => ({
    tingkat,
    totalSiswa: data.totalSiswa,
    jumlahHadir: data.jumlahHadir,
    jumlahAbsen: data.jumlahAbsen,
    persen: data.totalSiswa > 0 ? Math.round((data.jumlahHadir / data.totalSiswa) * 100) : 0,
  })).sort((a, b) => a.tingkat.localeCompare(b.tingkat));
}

export function calculatePeakHours(timestamps: (string | null | undefined)[]): PeakHourBucket[] {
  const buckets = [
    { label: '< 09:30', minMins: 0, maxMins: 9 * 60 + 30, count: 0 },
    { label: '09:30 - 09:45', minMins: 9 * 60 + 30, maxMins: 9 * 60 + 45, count: 0 },
    { label: '09:45 - 10:00', minMins: 9 * 60 + 45, maxMins: 10 * 60, count: 0 },
    { label: '10:00 - 10:15', minMins: 10 * 60, maxMins: 10 * 60 + 15, count: 0 },
    { label: '10:15 - 10:30', minMins: 10 * 60 + 15, maxMins: 10 * 60 + 30, count: 0 },
    { label: '> 10:30', minMins: 10 * 60 + 30, maxMins: 24 * 60, count: 0 },
  ];

  let totalValid = 0;
  for (const ts of timestamps) {
    if (!ts) continue;
    let mins = -1;
    if (ts.includes('T')) {
      const d = new Date(ts);
      if (!isNaN(d.getTime())) {
        mins = d.getHours() * 60 + d.getMinutes();
      }
    } else if (ts.includes(':')) {
      const parts = ts.split(':');
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(h) && !isNaN(m)) {
        mins = h * 60 + m;
      }
    }

    if (mins >= 0) {
      totalValid++;
      for (const b of buckets) {
        if (mins >= b.minMins && mins < b.maxMins) {
          b.count++;
          break;
        }
      }
    }
  }

  const maxCount = Math.max(...buckets.map((b) => b.count), 0);
  return buckets.map((b) => ({
    label: b.label,
    count: b.count,
    percentage: totalValid > 0 ? Math.round((b.count / totalValid) * 100) : 0,
    isPeak: b.count > 0 && b.count === maxCount,
  }));
}

export async function getMonitoringOverview(schoolId?: string): Promise<MonitoringOverviewData> {
  const today = getJakartaDateString();
  const targetSchoolId = getActiveSchoolIdFromStorage(schoolId);
  const session = await getTodayOrganolepticSession(targetSchoolId);
  const schoolClasses = await getClassesBySchool(targetSchoolId);

  let attendances: any[] = [];
  let liveLogs: any[] = [];

  // 1. Try Supabase if session exists
  if (session) {
    try {
      const { data: dbAttendances, error: attError } = await supabase
        .from('daily_attendances')
        .select('*, classes(*)')
        .eq('id_uji', session.id);

      if (!attError && dbAttendances && dbAttendances.length > 0) {
        attendances = dbAttendances;
        const daIds = attendances.map((a) => a.id);
        if (daIds.length > 0) {
          const { data: allLogs } = await supabase
            .from('student_mbg_logs')
            .select('*, daily_attendances!inner(classes(nama_kelas))')
            .in('id_log', daIds)
            .order('waktu_ambil', { ascending: false })
            .limit(20);
          liveLogs = allLogs || [];
        }
      }
    } catch (e) {
      console.warn('Supabase monitoring fetch notice:', e);
    }
  }

  // 2. If no attendances yet for today's session, map directly from real Supabase schoolClasses
  if (attendances.length === 0) {
    attendances = schoolClasses.map((c) => ({
      id: `da-${c.id}`,
      id_kelas: c.id,
      id_uji: session?.id || 'pending',
      tanggal: today,
      jumlah_hadir: 0,
      jumlah_absen: c.total_siswa_dapodik || 0,
      status_ambil: 'MENUNGGU',
      classes: c,
    }));
  }

  let totalSiswaSemua = 0;
  let totalPorsiTerserap = 0;

  const classes: ClassMonitoringStatus[] = attendances.map((da: any) => {
    const c =
      da.classes ||
      schoolClasses.find((sc) => sc.id === da.id_kelas) || {
        id: da.id_kelas,
        nama_kelas: 'Kelas',
        jurusan: 'UMUM',
        tingkat: 'X',
        total_siswa_dapodik: 0,
      };
    const hadir = da.jumlah_hadir || 0;
    const total = c.total_siswa_dapodik || 30;
    const persen = total > 0 ? Math.round((hadir / total) * 100) : 0;

    totalSiswaSemua += total;
    totalPorsiTerserap += hadir;

    return {
      id_kelas: c.id,
      nama_kelas: c.nama_kelas,
      jurusan: c.jurusan,
      tingkat: c.tingkat,
      total_siswa: total,
      jumlah_hadir: hadir,
      jumlah_absen: da.jumlah_absen !== undefined ? da.jumlah_absen : Math.max(0, total - hadir),
      status_ambil: da.status_ambil || 'MENUNGGU',
      persen,
      waktu_terima: da.waktu_terima_kelas || null,
    };
  });

  const liveActivities: LiveActivityFeedItem[] = liveLogs.map((l: any) => {
    const className = l.daily_attendances?.classes?.nama_kelas || l.nama_kelas || 'Kelas';
    const time =
      l.waktu ||
      (l.waktu_ambil
        ? new Date(l.waktu_ambil).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : '10:00');
    return {
      id: l.id || `act-${Math.random()}`,
      nama_kelas: className,
      deskripsi:
        l.deskripsi ||
        (l.tipe_klaim === 'KOLEKTIF_KELAS'
          ? `${className} baru saja mengambil porsi kolektif (${time} WIB)`
          : `${l.nama_siswa_snapshot || 'Siswa'} (${className}) klaim porsi mandiri (${time} WIB)`),
      waktu: time,
      tipe: l.tipe_klaim || 'KOLEKTIF_KELAS',
      jumlah_porsi: l.jumlah_porsi || 1,
    };
  });

  const totalPorsiSisa = Math.max(0, totalSiswaSemua - totalPorsiTerserap);
  const persenSelesai =
    totalSiswaSemua > 0 ? Math.round((totalPorsiTerserap / totalSiswaSemua) * 100) : 0;

  // Real Ompreng Health Stats from daily_attendances
  let totalOmprengUtuh = 0;
  let totalOmprengRusak = 0;
  let totalOmprengHilang = 0;

  attendances.forEach((da: any) => {
    totalOmprengUtuh += Number(da.ompreng_utuh || 0);
    totalOmprengRusak += Number(da.ompreng_rusak || 0);
    totalOmprengHilang += Number(da.ompreng_hilang || 0);
  });

  const totalOmprengKembali = totalOmprengUtuh + totalOmprengRusak + totalOmprengHilang;
  const hasReturned = totalOmprengKembali > 0;
  const omprengStats: OmprengHealthStats = {
    utuh: totalOmprengUtuh,
    rusak: totalOmprengRusak,
    hilang: totalOmprengHilang,
    totalKembali: totalOmprengKembali,
    hasReturned,
  };

  const deptStats = aggregateByDepartment(classes);
  const gradeStats = aggregateByGradeLevel(classes);

  const timestamps = liveLogs.map((l: any) => l.waktu_ambil || l.waktu);
  const peakHours = calculatePeakHours(timestamps);

  return {
    session,
    classes,
    liveActivities,
    totalPorsiTerserap,
    totalPorsiSisa,
    totalSiswaSemua,
    persenSelesai,
    omprengStats,
    peakHours,
    deptStats,
    gradeStats,
  };
}

// ============================================================
// TAHAP 3: STUDENT INTERACTION (RPC + DUAL VERIFICATION)
// ============================================================

export function extractTokenFromInput(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';

  // 1. Jika terdapat pola token MBG-YYYYMMDD-XXXX langsung di dalam string/URL, prioritaskan!
  const mbgPattern = trimmed.match(/MBG-\d{8}-[A-Z0-9]+/i);
  if (mbgPattern?.[0]) {
    return mbgPattern[0].toUpperCase();
  }

  // 2. Jika input berasal dari Deep-Link URL QR Scanner Eksternal (http/https atau query param)
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.includes('?')) {
    try {
      const urlObj = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed, 'http://localhost');
      const tokenParam =
        urlObj.searchParams.get('token') ||
        urlObj.searchParams.get('qr') ||
        urlObj.searchParams.get('pin') ||
        urlObj.searchParams.get('code');
      if (tokenParam) {
        return tokenParam.trim();
      }
    } catch {
      const match = trimmed.match(/[?&](?:token|qr|pin|code)=([^&#\s]+)/i);
      if (match?.[1]) {
        return decodeURIComponent(match[1]).trim();
      }
    }
  }

  return trimmed;
}

export async function verifyStudentPinOrQr(tokenOrPin: string): Promise<{
  valid: boolean;
  message: string;
  session?: OrganolepticTest;
}> {
  const today = getJakartaDateString();
  const extracted = extractTokenFromInput(tokenOrPin);
  const clean = extracted.toUpperCase();

  if (!clean) {
    return {
      valid: false,
      message: 'Kode PIN atau QR tidak boleh kosong.',
    };
  }

  // Extract optional PIN parameter if raw input was a full URL (?token=...&pin=...)
  let urlPin = '';
  try {
    const pinMatchUrl = tokenOrPin.match(/[?&]pin=(\d{4})/i);
    if (pinMatchUrl?.[1]) urlPin = pinMatchUrl[1];
  } catch {
    // ignore
  }

  let session = await getTodayOrganolepticSession();

  // Cari langsung di Supabase berdasarkan token/PIN aktif hari ini
  if (
    !session ||
    (clean !== session.kode_pin_harian && clean !== session.master_qr_token.toUpperCase())
  ) {
    try {
      const { data: matchedRow } = await supabase
        .from('organoleptic_tests')
        .select('*')
        .eq('tanggal', today)
        .or(`master_qr_token.ilike.${clean},kode_pin_harian.eq.${clean}`)
        .order('dibuat_pada', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (matchedRow) {
        session = matchedRow as OrganolepticTest;
      }
    } catch (e) {
      console.error('Supabase verifyStudentPinOrQr error:', e);
    }
  }

  if (!session) {
    return {
      valid: false,
      message: 'MBG hari ini belum dibuka oleh Guru PIC MBG.',
    };
  }

  if (session.kesimpulan === 'TOLAK_RETUR') {
    return {
      valid: false,
      message: 'Distribusi hari ini dibatalkan (Makanan Tidak Layak).',
    };
  }

  const pinMatch = clean === session.kode_pin_harian || (!!urlPin && urlPin === session.kode_pin_harian);
  const qrMatch = clean === session.master_qr_token.toUpperCase();

  if (!pinMatch && !qrMatch) {
    return {
      valid: false,
      message: 'Kode PIN atau QR tidak valid.',
    };
  }

  return {
    valid: true,
    message: 'Verifikasi berhasil!',
    session,
  };
}

export async function searchStudentsForConfirmation(
  searchQuery: string,
  kelasId?: string,
  jurusan?: string
): Promise<CandidateStudent[]> {
  try {
    const { data, error } = await supabase.rpc('cari_siswa_konfirmasi', {
      p_nama: searchQuery || null,
      p_kelas_id: kelasId || null,
      p_jurusan: jurusan || null,
    });

    if (!error && data && data.length > 0) {
      return data.map((s: any) => ({
        id: s.nisn,
        nama: s.nama_lengkap,
        nama_kelas: s.nama_kelas,
        jurusan: s.jurusan,
        sudah_menerima: s.sudah_menerima,
        waktu_penerimaan: s.waktu_penerimaan,
      }));
    }
  } catch (error) {
    console.warn('Search RPC notice:', error);
  }

  // Fallback langsung ke query tabel public.students di Supabase (tanpa dummy SEED_STUDENTS)
  try {
    let q = supabase
      .from('students')
      .select('nisn, nama_lengkap, id_kelas, jurusan, classes(nama_kelas)')
      .eq('status_aktif', true)
      .order('nama_lengkap')
      .limit(100);

    if (kelasId) q = q.eq('id_kelas', kelasId);
    if (jurusan) q = q.eq('jurusan', jurusan);
    if (searchQuery) {
      q = q.or(`nama_lengkap.ilike.%${searchQuery}%,nisn.ilike.%${searchQuery}%`);
    }

    const { data, error } = await q;
    if (error || !data) return [];

    return (data as any[]).map((s) => ({
      id: s.nisn,
      nama: s.nama_lengkap,
      nama_kelas: s.classes?.nama_kelas || '',
      jurusan: s.jurusan || '',
      sudah_menerima: false,
      waktu_penerimaan: null,
    }));
  } catch (err) {
    console.error('Supabase searchStudentsForConfirmation error:', err);
    return [];
  }
}

export async function getClassRoster(classId: string): Promise<StudentRecord[]> {
  if (!classId) return [];
  try {
    const results = await searchStudentsForConfirmation('', classId);
    const statusMap = new Map(results.map((r) => [r.id, r]));

    const { data: students, error } = await supabase
      .from('students')
      .select('*, classes(nama_kelas)')
      .eq('id_kelas', classId)
      .eq('status_aktif', true)
      .order('nama_lengkap');

    if (error || !students) {
      console.error('Supabase getClassRoster error:', error?.message);
      return [];
    }

    return (students as any[]).map((s) => {
      const status = statusMap.get(s.nisn);
      return {
        nisn: s.nisn,
        nama_lengkap: s.nama_lengkap,
        id_kelas: s.id_kelas,
        nama_kelas: s.classes?.nama_kelas || status?.nama_kelas || '',
        jurusan: s.jurusan || '',
        alergi_makanan: s.alergi_makanan,
        is_perwakilan_kelas: s.is_perwakilan_kelas,
        sudah_ambil: status?.sudah_menerima || false,
        waktu_ambil: status?.waktu_penerimaan || null,
      };
    });
  } catch (err: any) {
    console.error('Supabase getClassRoster exception:', err?.message);
    return [];
  }
}

export async function submitClassRepresentativeClaim(params: {
  classId: string;
  attendedNisns: string[];
  pinOrToken: string;
  ttdPerwakilan?: string;
  perwakilanNisn?: string;
}): Promise<{
  success: boolean;
  message: string;
  berhasilCount: number;
  dilewatiCount: number;
}> {
  const check = await verifyStudentPinOrQr(params.pinOrToken);
  if (!check.valid || !check.session) {
    return { success: false, message: check.message, berhasilCount: 0, dilewatiCount: 0 };
  }

  try {
    const { data: userData } = await supabase.auth.getUser();
    const { data, error } = await supabase.rpc('konfirmasi_massal_kelas', {
      p_id_uji: check.session.id,
      p_id_kelas: params.classId,
      p_nisn_list: params.attendedNisns,
      p_tipe_klaim: 'KOLEKTIF_KELAS',
      p_petugas_id: userData?.user?.id || null,
    });

    if (error) {
      return {
        success: false,
        message: error.message || 'Gagal mencatat konfirmasi kelas ke Supabase.',
        berhasilCount: 0,
        dilewatiCount: 0,
      };
    }

    if (data && data.success) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mbg-live-activity'));
      }
      const berhasilCount = data.berhasil ?? params.attendedNisns.length;
      const dilewatiCount = data.dilewati ?? 0;
      return {
        success: true,
        message: data.message || `Berhasil mencatat ${berhasilCount} porsi.`,
        berhasilCount,
        dilewatiCount,
      };
    }

    return {
      success: false,
      message: data?.message || 'Gagal memproses konfirmasi kelas.',
      berhasilCount: 0,
      dilewatiCount: 0,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Terjadi kesalahan koneksi ke Supabase.',
      berhasilCount: 0,
      dilewatiCount: 0,
    };
  }
}

export async function submitIndividualStudentClaim(params: {
  nisn: string;
  pinOrToken: string;
  tipeKlaim?: 'MANDIRI' | 'SUSULAN';
}): Promise<{
  success: boolean;
  message: string;
  already_received?: boolean;
  waktu_ambil?: string;
  nama_siswa?: string;
  kelas?: string;
}> {
  const check = await verifyStudentPinOrQr(params.pinOrToken);
  if (!check.valid || !check.session) {
    return { success: false, message: check.message };
  }

  try {
    const { data, error } = await supabase.rpc('konfirmasi_penerimaan_siswa', {
      p_nisn: params.nisn,
    });
    if (error) {
      return {
        success: false,
        message: error.message || 'Gagal mencatat penerimaan siswa di Supabase.',
      };
    }
    if (data) {
      if (data.success && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mbg-live-activity'));
      }
      return {
        success: data.success,
        message: data.message,
        already_received: data.already_received,
        waktu_ambil: data.waktu_penerimaan,
        nama_siswa: data.nama_siswa,
        kelas: data.kelas,
      };
    }
    return { success: false, message: 'Data siswa tidak ditemukan di database.' };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Terjadi kesalahan koneksi ke Supabase.',
    };
  }
}

// ============================================================
// REALTIME SUBSCRIPTION HELPERS
// ============================================================

export function subscribeToLiveUpdates(callback: () => void) {
  const channel = supabase
    .channel('public:student_mbg_logs')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'student_mbg_logs' }, () => callback())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'daily_attendances' }, () => callback())
    .subscribe();

  // Also listen to local window event for offline-first sync
  const handleLocalActivity = () => callback();
  if (typeof window !== 'undefined') {
    window.addEventListener('mbg-live-activity', handleLocalActivity);
    window.addEventListener('mbg-session-updated', handleLocalActivity);
  }

  return () => {
    supabase.removeChannel(channel);
    if (typeof window !== 'undefined') {
      window.removeEventListener('mbg-live-activity', handleLocalActivity);
      window.removeEventListener('mbg-session-updated', handleLocalActivity);
    }
  };
}

// ============================================================
// BACKWARD COMPATIBILITY & UTILS
// ============================================================

export async function getTodayDistribution(schoolId?: string): Promise<DistribusiMBG | null> {
  const session = await getTodayOrganolepticSession(schoolId);
  if (!session) return null;
  return {
    id: session.id,
    tanggal: session.tanggal,
    status: session.kesimpulan === 'LAYAK_EDAR' ? 'tiba' : 'ditutup',
    waktu_kedatangan: session.jam_tiba,
    waktu_input: session.dibuat_pada,
    petugas_id: session.id_guru_piket,
    keterangan: session.catatan_kelayakan,
    dibuat_pada: session.dibuat_pada,
    diperbarui_pada: session.dibuat_pada,
  };
}

export async function ensureTodayDistribution(petugasId?: string): Promise<DistribusiMBG> {
  const existing = await getTodayDistribution();
  if (existing) return existing;
  const today = getJakartaDateString();
  return {
    id: `temp-${today}`,
    tanggal: today,
    status: 'menunggu',
    waktu_kedatangan: null,
    waktu_input: null,
    petugas_id: petugasId || null,
    keterangan: null,
    dibuat_pada: new Date().toISOString(),
    diperbarui_pada: new Date().toISOString(),
  };
}

export async function markMBGArrival(params: {
  distribusiId: string;
  waktuKedatangan: string;
  keterangan?: string;
  petugasId: string;
}): Promise<DistribusiMBG> {
  const time = new Date(params.waktuKedatangan).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  await triggerMBGArrivalSession({
    jamTiba: time,
    statusKetepatan: 'TEPAT_WAKTU',
    kesimpulan: 'LAYAK_EDAR',
    statusAroma: 'Harum Segar (SOP)',
    statusRasa: 'Gurih Sesuai Standar',
    statusTekstur: 'Matang Sempurna',
    statusWadah: 'Bersih, Rapat & Higienis',
    isSampelDisimpan: true,
    catatan: params.keterangan,
    guruPiketId: params.petugasId,
  });
  return getTodayDistribution() as any;
}

export async function closeTodayDistribution(distribusiId: string, petugasId: string): Promise<DistribusiMBG> {
  const session = await getTodayOrganolepticSession();
  if (session) {
    await updateOrganolepticQC(session, { kesimpulan: 'TOLAK_RETUR' });
  }
  return getTodayDistribution() as any;
}

export async function getDashboardStatistics(distribusiId?: string) {
  const overview = await getMonitoringOverview();
  return {
    totalSiswa: overview.totalSiswaSemua,
    totalDiterima: overview.totalPorsiTerserap,
    totalBelum: overview.totalPorsiSisa,
    persen: overview.persenSelesai,
    totalTidakHadir: overview.totalPorsiSisa,
    totalTidakMengambil: 0,
    waktuPertama: overview.classes.find((c) => c.waktu_terima)?.waktu_terima || null,
    waktuTerakhir: null,
    rekapKelas: overview.classes.map((c) => ({
      id: c.id_kelas,
      nama_kelas: c.nama_kelas,
      jurusan: c.jurusan,
      tingkat: c.tingkat,
      total: c.total_siswa,
      sudah: c.jumlah_hadir,
      belum: c.jumlah_absen,
      persen: c.persen,
      selesai: c.jumlah_hadir >= c.total_siswa && c.total_siswa > 0,
    })),
    rekapJurusan: [],
    recentActivities: overview.liveActivities,
  };
}

export async function confirmStudentSelf(studentId: string) {
  const session = await getTodayOrganolepticSession();
  return submitIndividualStudentClaim({
    nisn: studentId,
    pinOrToken: session?.kode_pin_harian || '',
  });
}

// ============================================================
// CONSTANTS & SEED DATA (OFFLINE-FIRST MULTI-TENANT)
// ============================================================

export const SEED_SCHOOL: School = {
  id: '11111111-1111-1111-1111-111111111111',
  npsn: '20220101',
  nama_sekolah: 'SMK Bina Sarana Informatika (UBSI Center)',
  nama_kepala_sekolah: 'Dr. Mochamad Wahyudi, M.M',
  nip_kepala_sekolah: '197508122005011002',
  nama_sppg_mitra: 'SPPG Sehat Barokah Surakarta',
  dibuat_pada: '2026-01-01T00:00:00.000Z',
  diperbarui_pada: '2026-01-01T00:00:00.000Z',
};

export const SEED_SCHOOLS: School[] = [
  SEED_SCHOOL,
  {
    id: '11111111-1111-1111-1111-111111111112',
    npsn: '20327971',
    nama_sekolah: 'SMAN 1 Surakarta',
    nama_kepala_sekolah: 'Drs. Harminingsih, M.Pd',
    nip_kepala_sekolah: '196804151993032008',
    nama_sppg_mitra: 'SPPG Nusantara Mandiri',
    dibuat_pada: '2026-01-02T00:00:00.000Z',
    diperbarui_pada: '2026-01-02T00:00:00.000Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111113',
    npsn: '20327986',
    nama_sekolah: 'SMKN 2 Surakarta',
    nama_kepala_sekolah: 'Sugiyarso, S.Pd, M.Pd',
    nip_kepala_sekolah: '197011201995121003',
    nama_sppg_mitra: 'SPPG Gizi Prima Solo',
    dibuat_pada: '2026-01-03T00:00:00.000Z',
    diperbarui_pada: '2026-01-03T00:00:00.000Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111114',
    npsn: '20327974',
    nama_sekolah: 'SMAN 4 Surakarta',
    nama_kepala_sekolah: 'Drs. Yusmar Setyobudi, M.M',
    nip_kepala_sekolah: '196909101994031005',
    nama_sppg_mitra: 'SPPG Berkah Mulia',
    dibuat_pada: '2026-01-04T00:00:00.000Z',
    diperbarui_pada: '2026-01-04T00:00:00.000Z',
  },
];

export const SEED_CLASSES: Kelas[] = [
  {
    id: '22222222-2222-2222-2222-222222222222',
    id_sekolah: '11111111-1111-1111-1111-111111111111',
    nama_kelas: 'XII RPL 1',
    tingkat: 'XII',
    jurusan: 'RPL',
    total_siswa_dapodik: 25,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
  {
    id: '33333333-3333-3333-3333-333333333333',
    id_sekolah: '11111111-1111-1111-1111-111111111111',
    nama_kelas: 'XII RPL 2',
    tingkat: 'XII',
    jurusan: 'RPL',
    total_siswa_dapodik: 25,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
  {
    id: '44444444-4444-4444-4444-444444444444',
    id_sekolah: '11111111-1111-1111-1111-111111111111',
    nama_kelas: 'XII TKJ 1',
    tingkat: 'XII',
    jurusan: 'TKJ',
    total_siswa_dapodik: 17,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
  {
    id: '55555555-5555-5555-5555-555555555551',
    id_sekolah: '11111111-1111-1111-1111-111111111112',
    nama_kelas: 'XII IPA 1',
    tingkat: 'XII',
    jurusan: 'IPA',
    total_siswa_dapodik: 32,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
  {
    id: '55555555-5555-5555-5555-555555555552',
    id_sekolah: '11111111-1111-1111-1111-111111111112',
    nama_kelas: 'XII IPS 1',
    tingkat: 'XII',
    jurusan: 'IPS',
    total_siswa_dapodik: 30,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
  {
    id: '66666666-6666-6666-6666-666666666661',
    id_sekolah: '11111111-1111-1111-1111-111111111113',
    nama_kelas: 'XII TKJ A',
    tingkat: 'XII',
    jurusan: 'TKJ',
    total_siswa_dapodik: 34,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
  {
    id: '77777777-7777-7777-7777-777777777771',
    id_sekolah: '11111111-1111-1111-1111-111111111114',
    nama_kelas: 'XII IPA A',
    tingkat: 'XII',
    jurusan: 'IPA',
    total_siswa_dapodik: 30,
    status_aktif: true,
    dibuat_pada: '',
    diperbarui_pada: '',
  },
];

export const SEED_STUDENTS: StudentRecord[] = [
  {
    nisn: '1000000001',
    nama_lengkap: 'Alroy Theola Ardanta',
    id_kelas: '22222222-2222-2222-2222-222222222222',
    nama_kelas: 'XII RPL 1',
    jurusan: 'RPL',
    alergi_makanan: 'Alergi Kacang & Seafood',
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000002',
    nama_lengkap: 'Annisa Rahmawati',
    id_kelas: '22222222-2222-2222-2222-222222222222',
    nama_kelas: 'XII RPL 1',
    jurusan: 'RPL',
    alergi_makanan: null,
    is_perwakilan_kelas: false,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000003',
    nama_lengkap: 'Bagas Pratama',
    id_kelas: '22222222-2222-2222-2222-222222222222',
    nama_kelas: 'XII RPL 1',
    jurusan: 'RPL',
    alergi_makanan: 'Alergi Telur',
    is_perwakilan_kelas: false,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000004',
    nama_lengkap: 'Cantika Dewi',
    id_kelas: '22222222-2222-2222-2222-222222222222',
    nama_kelas: 'XII RPL 1',
    jurusan: 'RPL',
    alergi_makanan: null,
    is_perwakilan_kelas: false,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000005',
    nama_lengkap: 'Dimas Aditya',
    id_kelas: '22222222-2222-2222-2222-222222222222',
    nama_kelas: 'XII RPL 1',
    jurusan: 'RPL',
    alergi_makanan: null,
    is_perwakilan_kelas: false,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000006',
    nama_lengkap: 'Eka Putri Lestari',
    id_kelas: '22222222-2222-2222-2222-222222222222',
    nama_kelas: 'XII RPL 1',
    jurusan: 'RPL',
    alergi_makanan: 'Alergi Susu Sapi (Laktosa)',
    is_perwakilan_kelas: false,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000026',
    nama_lengkap: 'Joko Prabowo',
    id_kelas: '33333333-3333-3333-3333-333333333333',
    nama_kelas: 'XII RPL 2',
    jurusan: 'RPL',
    alergi_makanan: null,
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000027',
    nama_lengkap: 'Kurnia Ramadhan',
    id_kelas: '33333333-3333-3333-3333-333333333333',
    nama_kelas: 'XII RPL 2',
    jurusan: 'RPL',
    alergi_makanan: 'Alergi Udang',
    is_perwakilan_kelas: false,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '1000000051',
    nama_lengkap: 'Olivia Zahra',
    id_kelas: '44444444-4444-4444-4444-444444444444',
    nama_kelas: 'XII TKJ 1',
    jurusan: 'TKJ',
    alergi_makanan: null,
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '2000000001',
    nama_lengkap: 'Rizky Aditya Saputra',
    id_kelas: '55555555-5555-5555-5555-555555555551',
    nama_kelas: 'XII IPA 1',
    jurusan: 'IPA',
    alergi_makanan: null,
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '2000000002',
    nama_lengkap: 'Nabila Putri Kusuma',
    id_kelas: '55555555-5555-5555-5555-555555555552',
    nama_kelas: 'XII IPS 1',
    jurusan: 'IPS',
    alergi_makanan: 'Alergi Ikan Laut',
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '3000000001',
    nama_lengkap: 'Fajar Nugroho',
    id_kelas: '66666666-6666-6666-6666-666666666661',
    nama_kelas: 'XII TKJ A',
    jurusan: 'TKJ',
    alergi_makanan: 'Alergi Udang',
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
  {
    nisn: '4000000001',
    nama_lengkap: 'Ayu Sekar Arum',
    id_kelas: '77777777-7777-7777-7777-777777777771',
    nama_kelas: 'XII IPA A',
    jurusan: 'IPA',
    alergi_makanan: null,
    is_perwakilan_kelas: true,
    sudah_ambil: false,
    waktu_ambil: null,
  },
];

export interface CandidateStudent {
  id: string;
  nama: string;
  nama_kelas: string;
  jurusan: string;
  sudah_menerima: boolean;
  waktu_penerimaan?: string | null;
}

// ============================================================
// TAHAP 1 & 5 RBAC AUTH: DUAL-MODE STUDENT LOGIN & PHONE NORMALIZER
// ============================================================

export function normalizePhone628(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('08')) {
    return '628' + digits.slice(2);
  }
  if (digits.startsWith('8')) {
    return '628' + digits.slice(1);
  }
  if (digits.startsWith('6208')) {
    return '628' + digits.slice(4);
  }
  return digits;
}

export function isValidPhone628(phone: string): boolean {
  const clean = (phone || '').trim();
  return /^628\d{7,13}$/.test(clean);
}

export const SEED_STUDENT_PHONES: Record<string, string> = {
  '1000000001': '6281234567890', // Alroy Theola Ardanta (XII RPL 1 - Perwakilan Kelas)
  '1000000002': '6281234567891', // Annisa Rahmawati (XII RPL 1)
  '1000000003': '6281234567892', // Bagas Pratama (XII RPL 1)
  '1000000004': '6281234567893', // Cantika Dewi (XII RPL 1)
  '1000000005': '6281234567894', // Dimas Aditya (XII RPL 1)
  '1000000006': '6281234567895', // Eka Putri Lestari (XII RPL 1)
  '1000000026': '6281234567896', // Joko Prabowo (XII RPL 2 - Perwakilan Kelas)
  '1000000027': '6281234567897', // Kurnia Ramadhan (XII RPL 2)
  '1000000051': '6281234567898', // Olivia Zahra (XII TKJ 1 - Perwakilan Kelas)
  '2000000001': '6281399001101', // Rizky Aditya Saputra (SMAN 1 Surakarta)
  '2000000002': '6281399001102', // Nabila Putri Kusuma (SMAN 1 Surakarta)
  '3000000001': '6281399002201', // Fajar Nugroho (SMKN 2 Surakarta)
  '4000000001': '6281399003301', // Ayu Sekar Arum (SMAN 4 Surakarta)
};

export async function authenticateStudentByNameAndPhone(
  nama: string,
  noHp: string
): Promise<{ student?: StudentAuthProfile; error?: string }> {
  const cleanName = (nama || '').trim();
  const normalizedPhone = normalizePhone628(noHp);

  if (!cleanName || cleanName.length < 2) {
    return { error: 'Harap masukkan Nama Lengkap siswa yang valid.' };
  }

  if (!isValidPhone628(normalizedPhone)) {
    return {
      error: 'Format Nomor HP wajib diawali 628xxx (contoh: 6281234567890, minimal 10 digit).',
    };
  }

  const altPhone08 = '0' + normalizedPhone.slice(2);

  // 1. Cek ke tabel `students` (Skema v1.2) di Supabase
  try {
    const { data: dbStudents } = await supabase
      .from('students')
      .select('*, classes:id_kelas(id, nama_kelas, jurusan)')
      .ilike('nama_lengkap', cleanName)
      .in('no_hp', [normalizedPhone, altPhone08])
      .limit(1);

    if (dbStudents && dbStudents.length > 0) {
      const s = dbStudents[0] as any;
      const cls = Array.isArray(s.classes) ? s.classes[0] : s.classes;
      const fallbackCls = SEED_CLASSES.find((c) => c.id === s.id_kelas);
      return {
        student: {
          nisn: s.nisn,
          nama_lengkap: s.nama_lengkap,
          no_hp: normalizedPhone,
          id_kelas: s.id_kelas,
          nama_kelas: cls?.nama_kelas || fallbackCls?.nama_kelas || 'XII RPL 1',
          jurusan: cls?.jurusan || s.jurusan || fallbackCls?.jurusan || 'RPL',
          is_perwakilan_kelas: !!s.is_perwakilan_kelas,
        },
      };
    }
  } catch {
    // Lanjut ke tabel siswa legacy / localStorage
  }

  // 2. Cek ke tabel `siswa` (jika memakai skema siswa)
  try {
    const { data: legacyStudents } = await supabase
      .from('siswa')
      .select('*, kelas:kelas_id(id, nama_kelas, jurusan)')
      .ilike('nama', cleanName)
      .in('no_hp', [normalizedPhone, altPhone08])
      .limit(1);

    if (legacyStudents && legacyStudents.length > 0) {
      const s = legacyStudents[0] as any;
      const cls = Array.isArray(s.kelas) ? s.kelas[0] : s.kelas;
      return {
        student: {
          nisn: s.nisn || s.id,
          nama_lengkap: s.nama,
          no_hp: normalizedPhone,
          id_kelas: s.kelas_id || SEED_CLASSES[0].id,
          nama_kelas: cls?.nama_kelas || 'XII RPL 1',
          jurusan: cls?.jurusan || 'RPL',
          is_perwakilan_kelas: false,
        },
      };
    }
  } catch {
    // Lanjut ke localStorage & SEED_STUDENTS
  }

  return {
    error:
      'Data siswa dengan kombinasi Nama dan Nomor HP tersebut tidak ditemukan di database. Pastikan Nomor HP telah terdaftar di Data Siswa.',
  };
}

// ============================================================
// TAHAP 3: MASTER MENU & CAMPAIGN MANAGER (SUPER ADMIN MARCOMM UBSI)
// ============================================================

export const SEED_CAMPAIGNS: CrmCampaign[] = [
  {
    id: 'camp-ubsi-rpl-01',
    judul_promo: 'Beasiswa Talenta Digital UBSI 100% (Khusus Jurusan IT/RPL/TKJ)',
    banner_image_url:
      'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=900&q=80',
    target_tingkat: 'XII',
    target_jurusan: ['RPL', 'TKJ', 'IPA'],
    rekomendasi_fakultas_ubsi: 'Fakultas Teknik & Informatika (FTI) - S1 Rekayasa Perangkat Lunak',
    cta_url_template:
      'https://wa.me/6281299998888?text=Halo%20Tim%20PMB%20UBSI,%20saya%20siswa%20MBG%20tertarik%20info%20Beasiswa%20Talenta%20Digital%20FTI%20UBSI',
    poin_interaksi: 2,
    status_aktif: true,
  },
  {
    id: 'camp-ubsi-feb-02',
    judul_promo: 'Beasiswa Prestasi Akademik & Non-Akademik Universitas BSI',
    banner_image_url:
      'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=900&q=80',
    target_tingkat: 'XII',
    target_jurusan: ['AKUNTANSI', 'IPS', 'UMUM', 'RPL', 'TKJ'],
    rekomendasi_fakultas_ubsi: 'Fakultas Ekonomi & Bisnis (FEB) / Ilmu Komunikasi (FIK)',
    cta_url_template:
      'https://wa.me/6281299998888?text=Halo%20Tim%20Marcomm%20UBSI,%20saya%20ingin%20konsultasi%20pendaftaran%20kuliah%20dan%20beasiswa%20UBSI',
    poin_interaksi: 1,
    status_aktif: true,
  },
];

export async function getAllCrmCampaigns(): Promise<CrmCampaign[]> {
  try {
    const { data, error } = await supabase.from('crm_campaigns').select('*');
    if (error) {
      console.error('Supabase getAllCrmCampaigns error:', error.message);
      return [];
    }
    if (!data || data.length === 0) return [];

    return data.map((row: any) => ({
      id: row.id,
      judul_promo: row.judul_promo,
      banner_image_url: row.banner_image_url || null,
      target_tingkat: row.target_tingkat || 'XII',
      target_jurusan: Array.isArray(row.target_jurusan) ? row.target_jurusan : ['UMUM'],
      rekomendasi_fakultas_ubsi: row.rekomendasi_fakultas_ubsi || 'Fakultas Teknik & Informatika',
      cta_url_template: row.cta_url_template || 'https://bsi.ac.id',
      poin_interaksi: row.poin_interaksi ?? 1,
      status_aktif: typeof row.status_aktif === 'boolean' ? row.status_aktif : true,
    }));
  } catch (err) {
    console.error('Supabase getAllCrmCampaigns exception:', err);
    return [];
  }
}

export async function getActiveCrmCampaigns(jurusan?: string): Promise<CrmCampaign[]> {
  const all = await getAllCrmCampaigns();
  const active = all.filter((c) => c.status_aktif !== false);
  if (!jurusan) return active;

  const matched = active.filter(
    (c) =>
      !c.target_jurusan ||
      c.target_jurusan.length === 0 ||
      c.target_jurusan.some(
        (j) =>
          j.toUpperCase() === jurusan.toUpperCase() ||
          jurusan.toUpperCase().includes(j.toUpperCase()) ||
          j.toUpperCase() === 'UMUM'
      )
  );
  return matched.length > 0 ? matched : active;
}

export async function saveCrmCampaign(
  campaign: Partial<CrmCampaign> & { judul_promo: string },
  penggunaId?: string
): Promise<CrmCampaign> {
  const isEdit = !!campaign.id;
  const id =
    campaign.id ||
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0')}`);

  const dbPayload: any = {
    id,
    judul_promo: campaign.judul_promo.trim(),
    banner_image_url: campaign.banner_image_url?.trim() || null,
    target_tingkat: campaign.target_tingkat || 'XII',
    target_jurusan:
      campaign.target_jurusan && campaign.target_jurusan.length > 0
        ? campaign.target_jurusan
        : ['RPL', 'TKJ', 'UMUM'],
    rekomendasi_fakultas_ubsi:
      campaign.rekomendasi_fakultas_ubsi?.trim() || 'Fakultas Teknik & Informatika (FTI)',
    cta_url_template:
      campaign.cta_url_template?.trim() ||
      'https://wa.me/6281299998888?text=Halo%20PMB%20UBSI,%20saya%20ingin%20info%20beasiswa',
    poin_interaksi: Number(campaign.poin_interaksi) || 1,
    status_aktif: campaign.status_aktif ?? true,
  };

  const { data, error } = await supabase
    .from('crm_campaigns')
    .upsert(dbPayload)
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan kampanye ke Supabase.');
  }

  const saved: CrmCampaign = {
    id: data.id,
    judul_promo: data.judul_promo,
    banner_image_url: data.banner_image_url || null,
    target_tingkat: data.target_tingkat || 'XII',
    target_jurusan: Array.isArray(data.target_jurusan) ? data.target_jurusan : ['UMUM'],
    rekomendasi_fakultas_ubsi: data.rekomendasi_fakultas_ubsi || '',
    cta_url_template: data.cta_url_template || '',
    poin_interaksi: data.poin_interaksi ?? 1,
    status_aktif: data.status_aktif ?? true,
  };

  await logActivity(
    isEdit ? 'UPDATE_CRM_CAMPAIGN' : 'CREATE_CRM_CAMPAIGN',
    'crm_campaigns',
    saved.id,
    null,
    saved,
    penggunaId || null
  );

  return saved;
}

export async function toggleCrmCampaignStatus(
  id: string,
  statusAktif: boolean,
  penggunaId?: string
): Promise<CrmCampaign[]> {
  const { error } = await supabase
    .from('crm_campaigns')
    .update({ status_aktif: statusAktif } as any)
    .eq('id', id);

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui status kampanye di Supabase.');
  }

  await logActivity(
    statusAktif ? 'ACTIVATE_CRM_CAMPAIGN' : 'DEACTIVATE_CRM_CAMPAIGN',
    'crm_campaigns',
    id,
    { status_aktif: !statusAktif },
    { status_aktif: statusAktif },
    penggunaId || null
  );

  return getAllCrmCampaigns();
}

export async function deleteCrmCampaign(id: string, penggunaId?: string): Promise<CrmCampaign[]> {
  const { error } = await supabase.from('crm_campaigns').delete().eq('id', id);
  if (error) {
    throw new Error(error.message || 'Gagal menghapus kampanye di Supabase.');
  }

  await logActivity('DELETE_CRM_CAMPAIGN', 'crm_campaigns', id, null, null, penggunaId || null);

  return getAllCrmCampaigns();
}

export async function syncMasterDataDapodik(penggunaId?: string): Promise<{
  success: boolean;
  totalKelas: number;
  totalSiswa: number;
  timestamp: string;
}> {
  const nowIso = new Date().toISOString();
  const targetSchoolId = getActiveSchoolIdFromStorage();
  const school = await getSchoolById(targetSchoolId);
  const classes = await getClassesBySchool(targetSchoolId);
  const classIds = classes.map((c) => c.id);
  const counts = await getStudentCountsByClass(classIds);
  const totalSiswa = Object.values(counts).reduce((sum, n) => sum + n, 0);

  await logActivity(
    'SYNC_MASTER_DATA_DAPODIK',
    'students',
    null,
    null,
    {
      school: school.nama_sekolah,
      npsn: school.npsn,
      synced_classes: classes.length,
      synced_students: totalSiswa,
    },
    penggunaId || null
  );

  return {
    success: true,
    totalKelas: classes.length,
    totalSiswa,
    timestamp: nowIso,
  };
}

// ============================================================
// TAHAP 4: CORRECTION MODE (KEPALA SEKOLAH / SUPER ADMIN)
// ============================================================

export async function correctClassAttendance(params: {
  idKelas: string;
  namaKelas: string;
  totalSiswa: number;
  jumlahHadirBaru: number;
  jumlahAbsenBaru: number;
  alasanKoreksi: string;
  penggunaId?: string | null;
  namaPengguna?: string | null;
}): Promise<{ success: boolean; message: string }> {
  const today = getJakartaDateString();
  const hadir = Math.max(0, Math.min(params.totalSiswa, Number(params.jumlahHadirBaru) || 0));
  const absen = Math.max(0, Number(params.jumlahAbsenBaru) ?? params.totalSiswa - hadir);
  const nowIso = new Date().toISOString();
  const newStatus: AttendanceStatus = hadir > 0 ? 'SUDAH_TERIMA_MBG' : 'MENUNGGU';

  let attendanceId: string | null = null;
  let prevData: any = { jumlah_hadir: 0, jumlah_absen: params.totalSiswa, status_ambil: 'MENUNGGU' };

  const { data: existingRow, error: fetchErr } = await supabase
    .from('daily_attendances')
    .select('id, jumlah_hadir, jumlah_absen, status_ambil')
    .eq('id_kelas', params.idKelas)
    .eq('tanggal', today)
    .maybeSingle();

  if (fetchErr) {
    return { success: false, message: fetchErr.message || 'Gagal membaca data kehadiran kelas.' };
  }

  if (existingRow?.id) {
    attendanceId = existingRow.id;
    prevData = {
      jumlah_hadir: existingRow.jumlah_hadir,
      jumlah_absen: existingRow.jumlah_absen,
      status_ambil: existingRow.status_ambil,
    };
    const { error: updErr } = await supabase
      .from('daily_attendances')
      .update({
        jumlah_hadir: hadir,
        jumlah_absen: absen,
        status_ambil: newStatus,
        waktu_terima_kelas: nowIso,
      })
      .eq('id', existingRow.id);

    if (updErr) {
      return { success: false, message: updErr.message || 'Gagal memperbarui koreksi kelas di Supabase.' };
    }
  } else {
    const session = await getTodayOrganolepticSession();
    if (!session) {
      return {
        success: false,
        message: 'Belum ada sesi kedatangan MBG hari ini di Supabase. Buka sesi kedatangan terlebih dahulu.',
      };
    }
    const { data: inserted, error: insErr } = await supabase
      .from('daily_attendances')
      .insert({
        id_kelas: params.idKelas,
        id_uji: session.id,
        tanggal: today,
        jumlah_hadir: hadir,
        jumlah_absen: absen,
        status_ambil: newStatus,
        waktu_terima_kelas: nowIso,
      })
      .select('id')
      .single();

    if (insErr) {
      return { success: false, message: insErr.message || 'Gagal menyimpan koreksi kelas di Supabase.' };
    }
    attendanceId = inserted?.id || null;
  }

  await logActivity(
    'CORRECTION_BY_KEPSEK',
    'daily_attendances',
    attendanceId,
    {
      kelas: params.namaKelas,
      ...prevData,
    },
    {
      kelas: params.namaKelas,
      jumlah_hadir: hadir,
      jumlah_absen: absen,
      status_ambil: newStatus,
      alasan_koreksi: params.alasanKoreksi.trim() || 'Koreksi rekapitulasi pasca-operasional',
      dikoreksi_oleh: params.namaPengguna || 'Kepala Sekolah',
    },
    params.penggunaId || null
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mbg-live-activity'));
  }

  return {
    success: true,
    message: `Data kelas ${params.namaKelas} berhasil dikoreksi (${hadir} Hadir, ${absen} Absen) & tercatat di Audit Log (CORRECTION_BY_KEPSEK).`,
  };
}

// ============================================================
// TAHAP 5: AUTO-ACCOUNT GENERATION (STUDENT IMPORT & CRUD ENGINE)
// ============================================================

export interface ExtendedStudentProfile extends StudentAuthProfile {
  email?: string | null;
  alergi_makanan?: string | null;
  lead_score?: number;
  lead_status?: 'COLD' | 'WARM' | 'HOT';
  status_aktif?: boolean;
  id_sekolah?: string;
}

export async function importStudentsWithAutoAccount(params: {
  rows: Array<{
    nama: string;
    nisn?: string | null;
    kelas_id: string;
    nama_kelas?: string;
    jurusan?: string;
    email?: string | null;
    no_hp?: string | null;
    alergi_makanan?: string | null;
    is_perwakilan_kelas?: boolean;
    status_aktif?: boolean;
  }>;
  penggunaId?: string | null;
  schoolId?: string | null;
  allowUpdate?: boolean;
}): Promise<{
  insertedCount: number;
  skippedDuplicateCount: number;
  autoAccountsCreated: number;
  message: string;
}> {
  const targetSchoolId = getActiveSchoolIdFromStorage(params.schoolId || undefined);
  const allClasses = await getClassesBySchool(targetSchoolId);
  const classIds = allClasses.map((c) => c.id);

  const dedupSet = new Set<string>();
  const nisnSet = new Set<string>();

  if (!params.allowUpdate && classIds.length > 0) {
    const { data: existingDb } = await supabase
      .from('students')
      .select('nisn, nama_lengkap, no_hp')
      .in('id_kelas', classIds);
    for (const s of (existingDb || []) as any[]) {
      if (s.no_hp) {
        dedupSet.add(`${String(s.nama_lengkap || '').trim().toLowerCase()}|${normalizePhone628(s.no_hp)}`);
      }
      if (s.nisn) nisnSet.add(String(s.nisn));
    }
  }

  const validV12Upsert: any[] = [];
  let skippedDuplicateCount = 0;
  let autoAccountsCreated = 0;

  for (const row of params.rows) {
    const cleanNama = (row.nama || '').trim();
    if (!cleanNama) {
      skippedDuplicateCount++;
      continue;
    }

    const rawPhone = (row.no_hp || '').trim();
    const normalizedPhone = rawPhone ? normalizePhone628(rawPhone) : '';

    const cleanNisn =
      row.nisn && String(row.nisn).trim().length >= 5
        ? String(row.nisn).replace(/\D/g, '').slice(0, 10).padStart(10, '0')
        : String(Math.floor(1000000000 + Math.random() * 9000000000));

    const dedupKey = normalizedPhone ? `${cleanNama.toLowerCase()}|${normalizedPhone}` : null;
    if (
      !params.allowUpdate &&
      ((dedupKey && dedupSet.has(dedupKey)) || (row.nisn && nisnSet.has(cleanNisn)))
    ) {
      skippedDuplicateCount++;
      continue;
    }
    if (dedupKey) dedupSet.add(dedupKey);
    nisnSet.add(cleanNisn);

    const targetCls = allClasses.find((c) => c.id === row.kelas_id);
    const jurusan = row.jurusan || targetCls?.jurusan || 'UMUM';
    const alergi = row.alergi_makanan ? row.alergi_makanan.trim() : null;
    const isPerwakilan = !!row.is_perwakilan_kelas;
    const isAktif = row.status_aktif ?? true;

    validV12Upsert.push({
      nisn: cleanNisn,
      id_kelas: row.kelas_id,
      nama_lengkap: cleanNama,
      no_hp: normalizedPhone || null,
      email: row.email ? row.email.trim() : null,
      jurusan,
      alergi_makanan: alergi,
      is_perwakilan_kelas: isPerwakilan,
      status_aktif: isAktif,
    });

    if (isValidPhone628(normalizedPhone)) {
      autoAccountsCreated++;
    }
  }

  if (validV12Upsert.length > 0) {
    const { error: upsertErr } = await supabase
      .from('students')
      .upsert(validV12Upsert, { onConflict: 'nisn' });

    if (upsertErr) {
      throw new Error(upsertErr.message || 'Gagal menyimpan data siswa ke Supabase.');
    }

    await logActivity(
      params.allowUpdate ? 'UPDATE_DATA_SISWA' : 'AUTO_ACCOUNT_IMPORT_SISWA',
      'students',
      null,
      null,
      {
        school_id: targetSchoolId,
        inserted: validV12Upsert.length,
        skipped_duplicates: skippedDuplicateCount,
        auto_accounts_628: autoAccountsCreated,
      },
      params.penggunaId || null
    );
  }

  return {
    insertedCount: validV12Upsert.length,
    skippedDuplicateCount,
    autoAccountsCreated,
    message: `Berhasil menyimpan ${validV12Upsert.length} siswa ke Supabase (${autoAccountsCreated} akun WhatsApp aktif, ${skippedDuplicateCount} duplikat dilewati).`,
  };
}

// ============================================================
// IMPORT DATA DAPODIK (BULK, KE SUPABASE)
// Data pribadi (NIK, alamat, orang tua) masuk tabel `student_private`
// yang tidak bisa dibaca publik dan tidak pernah dimuat oleh antarmuka web.
// ============================================================

function explainImportError(stage: string, err: { message?: string; code?: string } | null): Error {
  const msg = err?.message || 'Kesalahan tidak diketahui';
  let hint = '';
  if (msg.includes('classes_jurusan_check') || msg.includes('student_private') || msg.includes('null value in column "no_hp"')) {
    hint =
      ' Jalankan dulu migrasi supabase/migrations/20261117_smkn5_import_support.sql di Supabase SQL Editor.';
  } else if (err?.code === '42501' || msg.toLowerCase().includes('row-level security')) {
    hint =
      ' Akses ditolak RLS: login dengan akun Supabase asli berperan super_admin, atau gunakan script SQL sekali jalan.';
  }
  return new Error(`Gagal pada tahap "${stage}": ${msg}.${hint}`);
}

export async function importDapodikStudents(params: {
  npsn: string;
  schoolName: string;
  rows: DapodikStudentRow[];
  penggunaId?: string | null;
  onProgress?: (done: number, total: number, stage: string) => void;
}): Promise<{
  schoolId: string;
  schoolName: string;
  classesCount: number;
  classesCreated: number;
  studentsUpserted: number;
  withoutPhone: number;
  message: string;
}> {
  const npsn = params.npsn.trim();
  const schoolName = params.schoolName.trim();
  if (!npsn) throw new Error('NPSN sekolah wajib diisi.');
  if (!schoolName) throw new Error('Nama sekolah wajib diisi.');
  if (params.rows.length === 0) throw new Error('Tidak ada data siswa untuk diimpor.');

  const CHUNK = 100;
  const total = params.rows.length * 2;
  let done = 0;
  const report = (stage: string) => params.onProgress?.(done, total, stage);

  // 1. Sekolah (cari berdasarkan NPSN, buat bila belum ada)
  report('Menyiapkan sekolah');
  const { data: foundSchool, error: schoolErr } = await supabase
    .from('schools')
    .select('*')
    .eq('npsn', npsn)
    .maybeSingle();
  if (schoolErr) throw explainImportError('cek sekolah', schoolErr);

  let schoolId = foundSchool?.id as string | undefined;
  let finalSchoolName = (foundSchool?.nama_sekolah as string | undefined) || schoolName;
  if (!schoolId) {
    const { data: createdSchool, error: createErr } = await supabase
      .from('schools')
      .insert({ npsn, nama_sekolah: schoolName, nama_sppg_mitra: 'SPPG Mitra Bergizi' })
      .select()
      .single();
    if (createErr || !createdSchool) throw explainImportError('buat sekolah', createErr);
    schoolId = createdSchool.id as string;
    finalSchoolName = createdSchool.nama_sekolah as string;
  }

  // 2. Kelas (pakai yang sudah ada, buat yang belum ada)
  report('Menyiapkan kelas');
  const { data: existingClasses, error: classErr } = await supabase
    .from('classes')
    .select('id, nama_kelas')
    .eq('id_sekolah', schoolId);
  if (classErr) throw explainImportError('baca kelas', classErr);

  const classIdByName = new Map<string, string>();
  for (const c of existingClasses || []) {
    classIdByName.set(String(c.nama_kelas).trim().toLowerCase(), c.id as string);
  }

  const classPlan = new Map<string, { nama: string; tingkat: string; jurusan: string; jumlah: number }>();
  for (const r of params.rows) {
    const key = r.kelas.trim().toLowerCase();
    const entry = classPlan.get(key) || {
      nama: r.kelas,
      tingkat: r.tingkat,
      jurusan: r.jurusan,
      jumlah: 0,
    };
    entry.jumlah += 1;
    classPlan.set(key, entry);
  }

  let classesCreated = 0;
  const classPayload = Array.from(classPlan.entries()).map(([key, plan]) => {
    let id = classIdByName.get(key);
    if (!id) {
      id = crypto.randomUUID();
      classIdByName.set(key, id);
      classesCreated++;
    }
    return {
      id,
      id_sekolah: schoolId,
      nama_kelas: plan.nama,
      tingkat: plan.tingkat,
      jurusan: plan.jurusan,
      total_siswa_dapodik: plan.jumlah,
      status_aktif: true,
      diperbarui_pada: new Date().toISOString(),
    };
  });
  const { error: classUpsertErr } = await supabase
    .from('classes')
    .upsert(classPayload, { onConflict: 'id' });
  if (classUpsertErr) throw explainImportError('simpan kelas', classUpsertErr);

  // 3. Siswa (baris tanpa HP tidak menyentuh kolom no_hp agar nomor yang diisi manual tidak tertimpa)
  const nowIso = new Date().toISOString();
  const buildStudent = (r: DapodikStudentRow, withPhone: boolean) => ({
    nisn: r.nisn,
    id_kelas: classIdByName.get(r.kelas.trim().toLowerCase()),
    nama_lengkap: r.nama,
    jurusan: r.jurusan,
    status_aktif: true,
    diperbarui_pada: nowIso,
    ...(withPhone ? { no_hp: r.noHp } : {}),
  });

  const withPhoneRows = params.rows.filter((r) => r.noHp);
  const withoutPhoneRows = params.rows.filter((r) => !r.noHp);

  const upsertStudentGroup = async (group: DapodikStudentRow[], withPhone: boolean) => {
    for (let i = 0; i < group.length; i += CHUNK) {
      const slice = group.slice(i, i + CHUNK);
      const { error } = await supabase
        .from('students')
        .upsert(
          slice.map((r) => buildStudent(r, withPhone)),
          { onConflict: 'nisn' }
        );
      if (error) throw explainImportError('simpan siswa', error);
      done += slice.length;
      report('Menyimpan data siswa');
    }
  };
  await upsertStudentGroup(withPhoneRows, true);
  await upsertStudentGroup(withoutPhoneRows, false);

  // 4. Data pribadi (tabel terpisah, tanpa akses publik)
  for (let i = 0; i < params.rows.length; i += CHUNK) {
    const slice = params.rows.slice(i, i + CHUNK);
    const { error } = await supabase.from('student_private').upsert(
      slice.map((r) => ({
        nisn: r.nisn,
        nipd: r.nipd,
        nik: r.nik,
        jenis_kelamin: r.jenisKelamin,
        tempat_lahir: r.tempatLahir,
        tanggal_lahir: r.tanggalLahir,
        agama: r.agama,
        alamat: r.alamat,
        rt: r.rt,
        rw: r.rw,
        desa_kelurahan: r.desaKelurahan,
        kode_pos: r.kodePos,
        nama_ayah: r.namaAyah,
        nama_ibu: r.namaIbu,
        diperbarui_pada: nowIso,
      })),
      { onConflict: 'nisn' }
    );
    if (error) throw explainImportError('simpan data pribadi', error);
    done += slice.length;
    report('Menyimpan data pribadi (tidak ditampilkan di web)');
  }

  await logActivity(
    'IMPORT_DAPODIK_SISWA',
    'students',
    null,
    null,
    {
      school_id: schoolId,
      npsn,
      total_siswa: params.rows.length,
      total_kelas: classPlan.size,
      tanpa_hp: withoutPhoneRows.length,
    },
    params.penggunaId || null
  );

  return {
    schoolId,
    schoolName: finalSchoolName,
    classesCount: classPlan.size,
    classesCreated,
    studentsUpserted: params.rows.length,
    withoutPhone: withoutPhoneRows.length,
    message: `Berhasil mengimpor ${params.rows.length} siswa dari ${classPlan.size} kelas ke ${finalSchoolName} (${withoutPhoneRows.length} siswa belum memiliki No. HP).`,
  };
}

// ============================================================
// TAHAP 1 & 3 SAAS MULTI-TENANT: MANAJEMEN SEKOLAH & GLOBAL STATS
// ============================================================

export async function getAllSchools(): Promise<School[]> {
  const { data, error } = await supabase
    .from('schools')
    .select('*')
    .order('nama_sekolah');

  if (error) {
    console.error('Supabase getAllSchools error:', error.message);
    return [];
  }

  return (data as School[]) || [];
}

export async function getSchoolById(schoolId?: string): Promise<School> {
  const targetId = getActiveSchoolIdFromStorage(schoolId);
  const all = await getAllSchools();
  return all.find((s) => s.id === targetId) || all[0] || SEED_SCHOOL;
}

export async function saveSchool(
  school: Partial<School> & { npsn: string; nama_sekolah: string },
  penggunaId?: string | null
): Promise<School> {
  const all = await getAllSchools();
  const isEdit = !!school.id && all.some((s) => s.id === school.id);
  const nowIso = new Date().toISOString();

  // Check duplicate NPSN
  const duplicateNpsn = all.find(
    (s) => s.npsn.trim() === school.npsn.trim() && s.id !== school.id
  );
  if (duplicateNpsn) {
    throw new Error(
      `NPSN ${school.npsn} sudah terdaftar untuk sekolah "${duplicateNpsn.nama_sekolah}".`
    );
  }

  const id =
    school.id ||
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `11111111-1111-4111-8111-${Date.now().toString().slice(-12)}`);

  const newRecord: School = {
    id,
    npsn: school.npsn.trim(),
    nama_sekolah: school.nama_sekolah.trim(),
    nama_kepala_sekolah: school.nama_kepala_sekolah?.trim() || null,
    nip_kepala_sekolah: school.nip_kepala_sekolah?.trim() || null,
    nama_sppg_mitra: school.nama_sppg_mitra?.trim() || 'SPPG Mitra Bergizi',
    dibuat_pada: school.dibuat_pada || nowIso,
    diperbarui_pada: nowIso,
  };

  const { data, error } = await supabase
    .from('schools')
    .upsert({
      id: newRecord.id,
      npsn: newRecord.npsn,
      nama_sekolah: newRecord.nama_sekolah,
      nama_kepala_sekolah: newRecord.nama_kepala_sekolah,
      nip_kepala_sekolah: newRecord.nip_kepala_sekolah,
      nama_sppg_mitra: newRecord.nama_sppg_mitra,
      diperbarui_pada: nowIso,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(
      error?.message || 'Gagal menyimpan data sekolah ke Supabase.'
    );
  }

  const saved = data as School;

  await logActivity(
    isEdit ? 'UPDATE_SEKOLAH_MITRA' : 'CREATE_SEKOLAH_MITRA',
    'schools',
    saved.id,
    null,
    saved,
    penggunaId || null
  );

  return saved;
}

export async function deleteSchool(
  id: string,
  penggunaId?: string | null
): Promise<School[]> {
  if (id === SEED_SCHOOL.id) {
    throw new Error('Sekolah pusat utama (UBSI Center) tidak dapat dihapus.');
  }
  const all = await getAllSchools();
  const target = all.find((s) => s.id === id);

  const { error } = await supabase.from('schools').delete().eq('id', id);
  if (error) {
    throw new Error(error.message || 'Gagal menghapus sekolah dari Supabase.');
  }

  await logActivity(
    'DELETE_SEKOLAH_MITRA',
    'schools',
    id,
    target || null,
    null,
    penggunaId || null
  );

  return getAllSchools();
}

export async function getGlobalMultiSchoolStats(): Promise<{
  totalSekolahAktif: number;
  totalKelasLintasSekolah: number;
  totalSiswaLintasSekolah: number;
  totalPorsiTerserapGlobal: number;
  schoolsSummary: Array<{
    school: School;
    totalKelas: number;
    totalSiswa: number;
  }>;
}> {
  const schools = await getAllSchools();

  const { data: dbClasses } = await supabase.from('classes').select('*');
  const allClasses = ((dbClasses as Kelas[]) || []).filter(
    (c) => c.status_aktif !== false
  );

  const today = getJakartaDateString();
  let totalPorsiTerserapGlobal = 0;
  try {
    const { data: attRows } = await supabase
      .from('daily_attendances')
      .select('jumlah_hadir, organoleptic_tests!inner(tanggal)')
      .eq('organoleptic_tests.tanggal', today);
    if (attRows) {
      totalPorsiTerserapGlobal = attRows.reduce(
        (acc, item: any) => acc + (Number(item.jumlah_hadir) || 0),
        0
      );
    }
  } catch {
    // fallback 0
  }

  const schoolsSummary = schools.map((school) => {
    const schoolCls = allClasses.filter((c) => c.id_sekolah === school.id);
    const totalSiswa = schoolCls.reduce(
      (sum, c) => sum + (Number(c.total_siswa_dapodik) || 0),
      0
    );
    return {
      school,
      totalKelas: schoolCls.length,
      totalSiswa,
    };
  });

  const totalSiswaLintasSekolah = schoolsSummary.reduce(
    (acc, s) => acc + s.totalSiswa,
    0
  );

  return {
    totalSekolahAktif: schools.length,
    totalKelasLintasSekolah: allClasses.length,
    totalSiswaLintasSekolah,
    totalPorsiTerserapGlobal,
    schoolsSummary,
  };
}

// ============================================================
// TAHAP 4: MASTER DATA CRUD KELAS (GURU PIC MBG & SUPER ADMIN)
// ============================================================

export async function getClassesBySchool(schoolId?: string): Promise<Kelas[]> {
  const targetSchoolId = getActiveSchoolIdFromStorage(schoolId);
  if (typeof window !== 'undefined') {
    localStorage.removeItem('mbg_classes_store');
  }

  const { data, error } = await supabase
    .from('classes')
    .select('*')
    .eq('id_sekolah', targetSchoolId)
    .order('tingkat')
    .order('nama_kelas');

  if (error) {
    console.error('Supabase getClassesBySchool error:', error.message);
    return [];
  }

  return ((data as Kelas[]) || []).map((c) => ({
    ...c,
    status_aktif: c.status_aktif ?? true,
  }));
}

export async function getStudentCountsByClass(
  classIds: string[]
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  if (classIds.length === 0) return counts;

  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('students')
      .select('id_kelas')
      .in('id_kelas', classIds)
      .eq('status_aktif', true)
      .range(from, from + pageSize - 1);

    if (error || !data || data.length === 0) break;

    for (const row of data as Array<{ id_kelas: string }>) {
      if (row.id_kelas) {
        counts[row.id_kelas] = (counts[row.id_kelas] || 0) + 1;
      }
    }

    if (data.length < pageSize) break;
    from += pageSize;
  }

  return counts;
}

export async function saveClassRecord(
  kelas: Partial<Kelas> & {
    nama_kelas: string;
    tingkat: string;
    jurusan: string;
  },
  schoolId?: string,
  penggunaId?: string | null
): Promise<Kelas> {
  const targetSchoolId = getActiveSchoolIdFromStorage(kelas.id_sekolah || schoolId);
  const isEdit = !!kelas.id;
  const nowIso = new Date().toISOString();

  const id =
    kelas.id ||
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `22222222-2222-4222-8222-${Date.now().toString().slice(-12)}`);

  const newRecord: Kelas = {
    id,
    id_sekolah: targetSchoolId,
    nama_kelas: kelas.nama_kelas.trim(),
    tingkat: kelas.tingkat.trim(),
    jurusan: kelas.jurusan.trim().toUpperCase(),
    total_siswa_dapodik: Number(kelas.total_siswa_dapodik) || 30,
    status_aktif: kelas.status_aktif ?? true,
    dibuat_pada: kelas.dibuat_pada || nowIso,
    diperbarui_pada: nowIso,
  };

  const { data, error } = await supabase
    .from('classes')
    .upsert({
      id: newRecord.id,
      id_sekolah: targetSchoolId,
      nama_kelas: newRecord.nama_kelas,
      tingkat: newRecord.tingkat,
      jurusan: newRecord.jurusan,
      total_siswa_dapodik: newRecord.total_siswa_dapodik,
      status_aktif: newRecord.status_aktif,
      diperbarui_pada: nowIso,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan data kelas ke Supabase.');
  }

  const saved = data as Kelas;

  await logActivity(
    isEdit ? 'UPDATE_KELAS' : 'CREATE_KELAS',
    'classes',
    saved.id,
    null,
    saved,
    penggunaId || null
  );

  return saved;
}

export async function deleteClassRecord(
  id: string,
  schoolId?: string,
  penggunaId?: string | null
): Promise<Kelas[]> {
  const { error } = await supabase.from('classes').delete().eq('id', id);
  if (error) {
    throw new Error(error.message || 'Gagal menghapus data kelas dari Supabase.');
  }

  await logActivity(
    'DELETE_KELAS',
    'classes',
    id,
    null,
    null,
    penggunaId || null
  );

  return getClassesBySchool(schoolId);
}

// ============================================================
// TAHAP 5: GUEST MODE AD-HOC VERIFICATION, CRM SCORING & STORAGE
// ============================================================

export async function verifyOrRegisterGuestStudent(params: {
  nama: string;
  noHp: string;
  classId: string;
}): Promise<{
  valid: boolean;
  message: string;
  profile?: StudentAuthProfile;
}> {
  const cleanName = (params.nama || '').trim();
  const normalizedPhone = normalizePhone628(params.noHp);

  if (!cleanName || cleanName.length < 2) {
    return {
      valid: false,
      message: 'Harap masukkan Nama Lengkap perwakilan atau siswa (minimal 2 karakter).',
    };
  }

  if (!isValidPhone628(normalizedPhone)) {
    return {
      valid: false,
      message: 'Nomor HP harus valid (contoh: 081234567890 atau 6281234567890).',
    };
  }

  // 1. Try matching existing student first
  const authRes = await authenticateStudentByNameAndPhone(cleanName, normalizedPhone);
  if (authRes.student) {
    return {
      valid: true,
      message: `Identitas terverifikasi sebagai ${authRes.student.nama_lengkap}.`,
      profile: authRes.student,
    };
  }

  // 2. Guest Mode Ad-Hoc: If not yet registered or phone differs, match by name in class roster or register ad-hoc guest identity
  const roster = await getClassRoster(params.classId);
  const matchedRoster = roster.find(
    (r) => r.nama_lengkap.trim().toLowerCase() === cleanName.toLowerCase()
  );

  const targetClass =
    SEED_CLASSES.find((c) => c.id === params.classId) ||
    (await getClassesBySchool()).find((c) => c.id === params.classId);

  const guestProfile: StudentAuthProfile = {
    nisn:
      matchedRoster?.nisn ||
      String(Math.floor(1000000000 + Math.random() * 9000000000)),
    nama_lengkap: matchedRoster?.nama_lengkap || cleanName,
    no_hp: normalizedPhone,
    id_kelas: params.classId,
    nama_kelas: targetClass?.nama_kelas || 'XII RPL 1',
    jurusan: targetClass?.jurusan || 'RPL',
    is_perwakilan_kelas: matchedRoster?.is_perwakilan_kelas ?? true,
  };

  // Persist guest student to Supabase `students` table
  if (guestProfile.id_kelas) {
    try {
      await supabase.from('students').upsert(
        {
          nisn: guestProfile.nisn,
          id_kelas: guestProfile.id_kelas,
          nama_lengkap: guestProfile.nama_lengkap,
          no_hp: guestProfile.no_hp,
          jurusan: guestProfile.jurusan,
          is_perwakilan_kelas: guestProfile.is_perwakilan_kelas,
          status_aktif: true,
        },
        { onConflict: 'nisn' }
      );
    } catch (err) {
      console.warn('Supabase guest upsert notice:', err);
    }
  }

  return {
    valid: true,
    message: `Verifikasi Guest berhasil (${guestProfile.nama_lengkap} • ${guestProfile.no_hp}).`,
    profile: guestProfile,
  };
}

export async function recordCrmBannerClick(params: {
  nisn: string | null;
  campaignId: string;
  poinInteraksi?: number;
}): Promise<{
  newLeadScore: number;
  newLeadStatus: 'COLD' | 'WARM' | 'HOT';
}> {
  const points = Number(params.poinInteraksi) || 1;
  const targetNisn = params.nisn || '';
  let nextScore = points;

  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      params.campaignId
    );
    if (isUuid && targetNisn) {
      await supabase.from('crm_click_logs').insert({
        nisn: targetNisn,
        id_campaign: params.campaignId,
        waktu_klik: new Date().toISOString(),
      });
      const { data: st } = await supabase
        .from('students')
        .select('lead_score')
        .eq('nisn', targetNisn)
        .maybeSingle();
      if (st && typeof st.lead_score === 'number') {
        nextScore = st.lead_score;
      }
    }
  } catch (err) {
    console.warn('Supabase recordCrmBannerClick notice:', err);
  }

  const nextStatus: 'COLD' | 'WARM' | 'HOT' =
    nextScore >= 3 ? 'HOT' : nextScore >= 1 ? 'WARM' : 'COLD';

  await logActivity(
    'CRM_BANNER_CLICK',
    'crm_click_logs',
    null,
    null,
    {
      nisn: targetNisn || null,
      campaign_id: params.campaignId,
      added_points: points,
      new_lead_score: nextScore,
      new_lead_status: nextStatus,
    },
    null
  );

  return {
    newLeadScore: nextScore,
    newLeadStatus: nextStatus,
  };
}

export async function uploadFileWithFallback(params: {
  dataUrl: string;
  folder: 'sampel' | 'ttd';
  fileName?: string;
}): Promise<string> {
  if (!params.dataUrl) return '';

  // Try uploading to Supabase Storage bucket `mbg-assets` if online
  if (typeof navigator !== 'undefined' && navigator.onLine && params.dataUrl.startsWith('data:')) {
    try {
      const res = await fetch(params.dataUrl);
      const blob = await res.blob();
      const ext = blob.type.includes('png') ? 'png' : 'jpg';
      const path = `${params.folder}/${params.fileName || Date.now()}.${ext}`;
      const { data, error } = await supabase.storage
        .from('mbg-assets')
        .upload(path, blob, { upsert: true, contentType: blob.type });

      if (!error && data?.path) {
        const { data: pubUrl } = supabase.storage.from('mbg-assets').getPublicUrl(data.path);
        if (pubUrl?.publicUrl) {
          return pubUrl.publicUrl;
        }
      }
    } catch {
      // Fallback to Base64 DataURL for offline-first resilience
    }
  }

  return params.dataUrl;
}

// ============================================================
// SPPG MITRA EDIT HELPERS
// ============================================================

export async function updateSchoolSppg(schoolId: string, namaSppg: string): Promise<boolean> {
  const cleanName = namaSppg.trim();
  if (!cleanName) throw new Error('Nama mitra SPPG tidak boleh kosong');

  const { error } = await supabase
    .from('schools')
    .update({ nama_sppg_mitra: cleanName, diperbarui_pada: new Date().toISOString() })
    .eq('id', schoolId);

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui nama mitra SPPG sekolah di Supabase.');
  }

  logActivity('update_school_sppg', 'schools', schoolId, null, { nama_sppg_mitra: cleanName }, null);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('mbg-school-updated', { detail: { id: schoolId, nama_sppg_mitra: cleanName } })
    );
    window.dispatchEvent(new CustomEvent('mbg-session-updated'));
  }

  return true;
}

export async function updateSessionSppg(sessionId: string, namaSppg: string): Promise<boolean> {
  const cleanName = namaSppg.trim();
  if (!cleanName) throw new Error('Nama mitra SPPG tidak boleh kosong');

  const { error } = await supabase
    .from('organoleptic_tests')
    .update({ nama_sppg_aktual: cleanName })
    .eq('id', sessionId);

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui nama mitra SPPG sesi di Supabase.');
  }

  logActivity('update_session_sppg', 'organoleptic_tests', sessionId, null, { nama_sppg_aktual: cleanName }, null);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mbg-session-updated'));
  }

  return true;
}

// ============================================================
// INCIDENT REPORTS (KEJADIAN KHUSUS) CRUD & SERVICES (PURE SUPABASE)
// ============================================================

export async function getIncidentReports(filters?: {
  schoolId?: string;
  startDate?: string;
  endDate?: string;
  kategori?: string;
  severity?: string;
  status?: string;
}): Promise<IncidentReport[]> {
  const targetSchoolId = getActiveSchoolIdFromStorage(filters?.schoolId);
  try {
    let query = supabase
      .from('incident_reports')
      .select('*')
      .order('tanggal', { ascending: false })
      .order('waktu_kejadian', { ascending: false });

    if (targetSchoolId) {
      query = query.eq('id_sekolah', targetSchoolId);
    }
    if (filters?.startDate) {
      query = query.gte('tanggal', filters.startDate);
    }
    if (filters?.endDate) {
      query = query.lte('tanggal', filters.endDate);
    }
    if (filters?.kategori && filters.kategori !== 'semua') {
      query = query.eq('kategori', filters.kategori);
    }
    if (filters?.severity && filters.severity !== 'semua') {
      query = query.eq('tingkat_keparahan', filters.severity);
    }
    if (filters?.status && filters.status !== 'semua') {
      query = query.eq('status_penyelesaian', filters.status);
    }

    const { data, error } = await query;
    if (error) {
      console.error('Supabase getIncidentReports error:', error.message);
      return [];
    }
    return (data as IncidentReport[]) || [];
  } catch (err) {
    console.error('Supabase getIncidentReports exception:', err);
    return [];
  }
}

export async function createIncidentReport(
  payload: Omit<IncidentReport, 'id' | 'dibuat_pada' | 'diperbarui_pada'>
): Promise<IncidentReport> {
  const targetSchoolId = getActiveSchoolIdFromStorage(payload.id_sekolah);
  const newId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0')}`;

  const { data, error } = await supabase
    .from('incident_reports')
    .insert({
      id: newId,
      id_sekolah: targetSchoolId,
      id_uji: payload.id_uji || null,
      tanggal: payload.tanggal,
      waktu_kejadian: payload.waktu_kejadian,
      judul_kejadian: payload.judul_kejadian,
      kategori: payload.kategori,
      tingkat_keparahan: payload.tingkat_keparahan,
      deskripsi: payload.deskripsi,
      tindak_lanjut: payload.tindak_lanjut || null,
      petugas_pelapor_id: payload.petugas_pelapor_id || null,
      nama_petugas_pelapor: payload.nama_petugas_pelapor || null,
      status_penyelesaian: payload.status_penyelesaian,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan catatan kejadian khusus ke Supabase.');
  }

  const record = data as IncidentReport;
  logActivity(
    'create_incident_report',
    'incident_reports',
    record.id,
    null,
    record,
    payload.petugas_pelapor_id || null
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mbg-incidents-updated', { detail: record }));
  }

  return record;
}

export async function updateIncidentReport(
  id: string,
  payload: Partial<IncidentReport>
): Promise<IncidentReport> {
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('incident_reports')
    .update({
      ...payload,
      diperbarui_pada: nowIso,
    })
    .eq('id', id)
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal memperbarui catatan kejadian khusus di Supabase.');
  }

  const updatedRecord = data as IncidentReport;
  logActivity(
    'update_incident_report',
    'incident_reports',
    id,
    null,
    updatedRecord,
    payload.petugas_pelapor_id || null
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mbg-incidents-updated', { detail: updatedRecord }));
  }

  return updatedRecord;
}

export async function deleteIncidentReport(id: string): Promise<boolean> {
  const { error } = await supabase.from('incident_reports').delete().eq('id', id);
  if (error) {
    throw new Error(error.message || 'Gagal menghapus catatan kejadian khusus di Supabase.');
  }

  logActivity('delete_incident_report', 'incident_reports', id, null, null, null);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mbg-incidents-updated', { detail: { id, deleted: true } }));
  }

  return true;
}
