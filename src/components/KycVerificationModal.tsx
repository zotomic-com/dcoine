import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  X,
  Upload,
  CheckCircle,
  AlertTriangle,
  Clock,
  FileText,
  Loader2,
} from 'lucide-react';
import { KycApplication, UserProfile } from '../types';
import { StorageService } from '../services/storage';
import { ServerSync } from '../services/serverSync';
import { friendlyError } from '../utils/friendlyError';

interface KycVerificationModalProps {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
}

const DOCUMENT_TYPES: Array<{ value: KycApplication['documentType']; label: string }> = [
  { value: 'passport', label: 'Passport' },
  { value: 'national_id', label: 'National ID' },
  { value: 'drivers_license', label: "Driver's license" },
  { value: 'residence_permit', label: 'Residence permit' },
];

async function compressImage(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Invalid image file.'));
      image.src = raw;
    });
    const maxSide = 900;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return raw;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return raw;
  }
}

export const KycVerificationModal: React.FC<KycVerificationModalProps> = ({
  user,
  onClose,
  onUpdated,
}) => {
  const latestApplication = useMemo(
    () => StorageService.getKycApplications().find((a) => a.userId === user.id) || null,
    [user.id]
  );

  const [fullName, setFullName] = useState(user.username || '');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [country, setCountry] = useState(user.country || '');
  const [documentType, setDocumentType] = useState<KycApplication['documentType']>('passport');
  const [documentNumber, setDocumentNumber] = useState('');
  const [frontImage, setFrontImage] = useState('');
  const [selfieImage, setSelfieImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const isPending = user.kycStatus === 'pending' || latestApplication?.status === 'pending';
  const isVerified = user.kycStatus === 'verified';

  const readFile = async (file: File | undefined, setter: (value: string) => void) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Upload an image file (JPG, PNG or WEBP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be smaller than 8 MB.');
      return;
    }
    try {
      setError(null);
      setter(await compressImage(file));
    } catch (err: any) {
      setError(friendlyError(err, 'Could not process that image. Please try again.'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !country.trim() || !documentNumber.trim()) {
      setError('Legal name, country and document number are required.');
      return;
    }
    if (!frontImage || !selfieImage) {
      setError('Upload a photo of your ID document and a clear selfie.');
      return;
    }

    setBusy(true);
    try {
      const { application, user: updatedUser } = StorageService.submitKycApplication({
        userId: user.id,
        userName: user.username,
        userEmail: user.email,
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth || undefined,
        country: country.trim(),
        documentType,
        documentNumber: documentNumber.trim(),
        frontImageUrl: frontImage,
        selfieImageUrl: selfieImage,
      });

      // Best effort server mirror; the local workflow remains authoritative for
      // admin review if Supabase is unreachable.
      void ServerSync.submitKycApplication(application);
      void ServerSync.setOwnKycStatus('pending');

      if (updatedUser) onUpdated(updatedUser);
      setSubmitted(true);
    } catch (err: any) {
      setError(friendlyError(err, 'Could not submit your verification. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Identity Verification (KYC)</h3>
              <p className="text-[11px] text-slate-400">
                Verified applicants are reviewed by the Dcoine compliance team.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {isVerified ? (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle className="w-5 h-5" />
            <span>Your identity is verified. The verified badge is active on your account.</span>
          </div>
        ) : isPending || submitted ? (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm flex items-start gap-2">
              <Clock className="w-5 h-5 mt-0.5" />
              <div>
                <span className="font-bold block">Verification submitted</span>
                <span className="text-[11px] text-amber-200/80">
                  Your documents are queued for admin review. You will receive the verified badge only
                  after an administrator approves the submission.
                </span>
              </div>
            </div>
            {latestApplication && (
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                <div className="flex justify-between">
                  <span>Legal name</span>
                  <span className="text-slate-200">{latestApplication.fullName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Document</span>
                  <span className="text-slate-200">
                    {latestApplication.documentType.replace('_', ' ')} · {latestApplication.documentNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Submitted</span>
                  <span className="text-slate-200">
                    {new Date(latestApplication.submittedAt).toLocaleString()}
                  </span>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {latestApplication?.status === 'rejected' && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  Previous submission was rejected
                  {latestApplication.rejectionReason ? `: ${latestApplication.rejectionReason}` : '.'} You can
                  correct your details and submit again.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-slate-300 block mb-1">Legal full name *</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                  placeholder="As shown on your ID"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-300 block mb-1">Date of birth</label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-300 block mb-1">Country *</label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                  placeholder="Country of residence"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-300 block mb-1">Document type *</label>
                <select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as KycApplication['documentType'])}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {DOCUMENT_TYPES.map((doc) => (
                    <option key={doc.value} value={doc.value}>
                      {doc.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-300 block mb-1">Document number *</label>
              <input
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                placeholder="Passport / ID number"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="p-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 cursor-pointer hover:border-emerald-500/60">
                <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-emerald-400" /> ID document *
                </span>
                <span className="block text-[10px] text-slate-500 mt-1">
                  {frontImage ? 'Document attached ✓' : 'JPG/PNG · front side'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => void readFile(e.target.files?.[0], setFrontImage)}
                />
              </label>
              <label className="p-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 cursor-pointer hover:border-emerald-500/60">
                <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-400" /> Selfie *
                </span>
                <span className="block text-[10px] text-slate-500 mt-1">
                  {selfieImage ? 'Selfie attached ✓' : 'Hold your ID beside your face'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="sr-only"
                  onChange={(e) => void readFile(e.target.files?.[0], setSelfieImage)}
                />
              </label>
            </div>

            {frontImage && (
              <img src={frontImage} alt="ID preview" className="w-full max-h-32 object-contain rounded-xl bg-slate-950 border border-slate-800" />
            )}

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <p className="text-[10px] text-slate-500 leading-relaxed">
              Your submission is encrypted in transit and reviewed only by compliance staff. The KYC badge
              is never granted automatically — an administrator must approve it.
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {busy ? 'Submitting…' : 'Submit for review'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
