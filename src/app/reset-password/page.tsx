'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, ArrowRight, CheckCircle2, KeyRound } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { Input, Button, Alert, useNotify } from '@/components/ui';

export default function ResetPasswordPage() {
  const router = useRouter();
  const notify = useNotify();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const checkSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        setReady(true);
      }
    };
    checkSession();

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        setReady(true);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg(error.message || 'Gagal memperbarui kata sandi. Pastikan tautan reset masih berlaku.');
        return;
      }

      setDone(true);
      notify.success('Kata Sandi Diperbarui', 'Silakan masuk menggunakan kata sandi baru Anda.');
      setTimeout(() => {
        router.push('/login');
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat menyimpan kata sandi baru.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-[0_12px_32px_-4px_rgba(8,37,82,0.18)] border border-sky-300/35 overflow-hidden">
        <div className="bg-gradient-to-r from-[#082552] via-[#0D3B7A] to-[#1565C0] p-6 sm:p-8 text-center text-white border-b border-sky-300/25">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-[#0D47A1] via-[#1E88E5] to-[#38A3F8] border border-sky-200/40 shadow-[0_4px_14px_rgba(56,189,248,0.35)] flex items-center justify-center mb-3">
            <KeyRound className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">Atur Kata Sandi Baru</h1>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          {errorMsg && (
            <Alert variant="error" message={errorMsg} onDismiss={() => setErrorMsg('')} />
          )}

          {done ? (
            <div className="text-center space-y-3 py-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-900">Kata sandi berhasil diperbarui.</p>
              <Link
                href="/login"
                className="text-xs font-bold text-[#1565C0] hover:underline inline-flex items-center gap-1"
              >
                Lanjut ke Halaman Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              {!ready && (
                <Alert
                  variant="info"
                  message="Buka halaman ini melalui tautan reset kata sandi yang dikirim ke email Anda."
                />
              )}

              <Input
                id="reset-new-password"
                label="Kata Sandi Baru"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                autoComplete="new-password"
                leftIcon={<Lock className="w-5 h-5" />}
              />

              <Input
                id="reset-confirm-password"
                label="Konfirmasi Kata Sandi Baru"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi kata sandi baru"
                autoComplete="new-password"
                leftIcon={<Lock className="w-5 h-5" />}
              />

              <Button
                type="submit"
                loading={loading}
                fullWidth
                size="lg"
                className="bg-gradient-to-r from-[#082552] via-[#0D3B7A] to-[#1565C0] hover:from-[#0D3B7A] hover:via-[#1565C0] hover:to-[#1E88E5] border border-sky-300/30 shadow-[0_8px_20px_-4px_rgba(13,71,161,0.45)]"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Simpan Kata Sandi Baru
              </Button>
            </form>
          )}

          <div className="text-center pt-1">
            <Link
              href="/login"
              className="text-xs text-[#1565C0] hover:underline font-bold inline-flex items-center gap-1"
            >
              Kembali ke Halaman Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
