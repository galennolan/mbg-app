'use client';

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, ExternalLink, Utensils } from 'lucide-react';
import { PageHeader, Input, Button } from '@/components/ui';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuth } from '@/lib/auth-context';
import { getSchoolById } from '@/lib/services';

export default function AdminQRCodePage() {
  const { activeSchoolId } = useAuth();
  const [studentUrl, setStudentUrl] = useState('');
  const [schoolName, setSchoolName] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      setStudentUrl(`${origin}/`);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadActiveSchool = async () => {
      try {
        const school = await getSchoolById(activeSchoolId || undefined);
        if (!cancelled && school?.nama_sekolah) {
          setSchoolName(school.nama_sekolah);
        }
      } catch {
        // ignore
      }
    };
    loadActiveSchool();
    return () => {
      cancelled = true;
    };
  }, [activeSchoolId]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <ProtectedRoute allowedRoles={['super_admin', 'admin', 'guru_piket', 'kepala_sekolah', 'guru']}>
      <div className="space-y-6 pb-16">
        {/* Control Bar (Hidden on Print) */}
      <div className="no-print">
        <PageHeader
          title="Poster & QR Code Siswa"
          badgeText="PENGATURAN QR CODE"
        >
          <Button
            type="button"
            onClick={handlePrint}
            leftIcon={<Printer className="w-4 h-4" />}
          >
            Cetak Poster (Print / PDF)
          </Button>
        </PageHeader>
      </div>

      {/* Editor Teks Poster (Hidden on Print) */}
      <div className="no-print micro-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <Input
          label="Nama Sekolah pada Poster"
          value={schoolName}
          onChange={(e) => setSchoolName(e.target.value)}
        />

        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <Input
              label="Tautan Tujuan QR"
              readOnly
              value={studentUrl}
            />
          </div>
          <a
            href={studentUrl}
            target="_blank"
            rel="noreferrer"
            className="micro-tap inline-flex items-center justify-center min-h-[44px] px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 transition"
            title="Buka Halaman Siswa"
            aria-label="Buka halaman siswa di tab baru"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* POSTER KERTAS A4 (PRINT HANYA NAMA SEKOLAH + QR CODE) */}
      <div className="bg-white rounded-3xl border-2 border-slate-200 shadow-card w-full max-w-2xl mx-auto p-4 sm:p-10 text-center space-y-5 sm:space-y-6 overflow-hidden print:overflow-visible print:border-0 print:shadow-none print:rounded-none print:max-w-none print:p-0 print:min-h-[85vh] print:flex print:flex-col print:items-center print:justify-center print:space-y-8">
        {/* Poster Header */}
        <div className="space-y-2 border-b-2 border-brand-navy/10 pb-4 sm:pb-6 print:border-0 print:pb-0">
          <div className="no-print w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-brand-navy text-white flex items-center justify-center mx-auto shadow-sm">
            <Utensils className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
          </div>
          <h2 className="text-lg sm:text-2xl print:text-4xl font-black text-brand-navy print:text-black tracking-tight uppercase break-words">
            {schoolName || 'Memuat Sekolah...'}
          </h2>
          <div className="no-print inline-block px-3 sm:px-4 py-1 rounded-full bg-brand-blue text-white text-[10px] sm:text-xs font-extrabold uppercase tracking-wider sm:tracking-widest">
            OMPRENG BESI • SISTEM MONITORING MBG
          </div>
        </div>

        {/* Poster Title (Hidden on Print) */}
        <div className="no-print px-1">
          <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900 leading-snug">
            SCAN QR UNTUK KONFIRMASI PENERIMAAN MAKAN SIANG
          </h3>
        </div>

        {/* QR Code Container */}
        <div className="w-full max-w-[280px] sm:max-w-[320px] mx-auto p-3.5 sm:p-6 bg-slate-50 rounded-2xl sm:rounded-3xl border-2 border-dashed border-slate-300 shadow-inner print:max-w-none print:w-auto print:bg-white print:border-0 print:shadow-none print:p-0">
          {studentUrl ? (
            <QRCodeSVG
              value={studentUrl}
              size={280}
              level="H"
              includeMargin={true}
              className="w-full max-w-[220px] sm:max-w-[260px] print:max-w-[300px] h-auto mx-auto"
              imageSettings={{
                src: '/icon.png',
                x: undefined,
                y: undefined,
                height: 40,
                width: 40,
                excavate: true,
              }}
            />
          ) : (
            <div className="w-full aspect-square max-w-[220px] mx-auto flex items-center justify-center text-slate-400">
              Menyiapkan QR...
            </div>
          )}
          <div className="no-print text-[11px] font-mono text-slate-500 mt-2 break-all">{studentUrl}</div>
        </div>

        {/* 3 Langkah Mudah (Hidden on Print) */}
        <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="w-7 h-7 rounded-lg bg-brand-blue text-white font-black text-xs flex items-center justify-center mb-1.5">
              1
            </div>
            <div className="font-bold text-xs text-slate-800">Buka Kamera HP</div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="w-7 h-7 rounded-lg bg-brand-blue text-white font-black text-xs flex items-center justify-center mb-1.5">
              2
            </div>
            <div className="font-bold text-xs text-slate-800">Pilih Kelas &amp; Siswa</div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="w-7 h-7 rounded-lg bg-brand-blue text-white font-black text-xs flex items-center justify-center mb-1.5">
              3
            </div>
            <div className="font-bold text-xs text-slate-800">Klik Konfirmasi</div>
          </div>
        </div>
      </div>
      </div>
    </ProtectedRoute>
  );
}
