import React, { useState } from 'react';
import { Check, FileText, ShieldCheck, X } from 'lucide-react';
import { StorageService } from '../services/storage';

type LegalDoc = 'terms' | 'privacy';

interface TermsConsentProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Service being authorised, shown in the label (e.g. "withdrawal"). */
  action: string;
  className?: string;
}

/**
 * Required Terms & Privacy acknowledgement for value-moving actions.
 * The documents are the admin-editable CMS pages (slug: terms / privacy).
 */
export const TermsConsent: React.FC<TermsConsentProps> = ({
  checked,
  onChange,
  action,
  className = '',
}) => {
  const [openDoc, setOpenDoc] = useState<LegalDoc | null>(null);
  const page = openDoc ? StorageService.getCMSPageBySlug(openDoc) : undefined;

  return (
    <div className={className}>
      <label className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-300 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
        />
        <span>
          I have read and agree to the{' '}
          <button
            type="button"
            onClick={() => setOpenDoc('terms')}
            className="font-semibold text-amber-400 hover:underline"
          >
            Terms of Service
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => setOpenDoc('privacy')}
            className="font-semibold text-amber-400 hover:underline"
          >
            Privacy Policy
          </button>{' '}
          before confirming this {action}.
        </span>
      </label>

      {openDoc && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30">
                  {openDoc === 'terms' ? (
                    <FileText className="w-5 h-5 text-amber-400" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-amber-400" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {page?.title || (openDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy')}
                  </h3>
                  {page?.subtitle && (
                    <p className="text-[11px] text-slate-400 mt-0.5">{page.subtitle}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenDoc(null)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Close legal document"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed text-slate-300">
              {(page?.blocks || []).filter((block) => block.heading || block.text).length > 0 ? (
                page!.blocks
                  .filter((block) => block.heading || block.text)
                  .map((block) => (
                    <div key={block.id} className="space-y-1">
                      {block.heading && (
                        <h4 className="text-[12px] font-bold text-white">{block.heading}</h4>
                      )}
                      {block.text && <p className="whitespace-pre-line">{block.text}</p>}
                    </div>
                  ))
              ) : (
                <p className="text-slate-400">
                  The {openDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'} document is being
                  updated. By continuing you accept the platform&apos;s escrow, custody, and
                  non-custodial wallet rules.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onChange(true);
                setOpenDoc(null);
              }}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Agree & Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
