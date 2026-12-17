import React, { useRef, useState } from 'react';
import { Building2, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useAppearance } from '../../context/AppearanceContext';
import { DEFAULT_COMPANY_BRANDING } from '../../engine/appearanceSettings';
import { ConfirmationCheckmark } from '../ui/CommonPrimitives';

const DefaultBrandGlyph: React.FC = () => (
  <svg viewBox="0 0 32 32" fill="none" className="w-6 h-6" aria-hidden="true">
    <path d="M16 4L5 27H11.5L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-primary, #0B398C)" />
    <path d="M16 4L16 16.5L20.5 27H27L16 4Z" fill="var(--ws-brand-secondary, #2864C7)" />
    <path d="M12.2 20.5H19.8L18.2 24H13.8L12.2 20.5Z" fill="var(--ws-brand-primary, #0B398C)" />
  </svg>
);

export const CompanyBrandingSection: React.FC<{
  onFeedback?: (label: string) => void;
}> = ({ onFeedback }) => {
  const { appearance, updateAppearance } = useAppearance();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localSaved, setLocalSaved] = useState<string | null>(null);

  const branding = appearance.branding;

  const notifySaved = (label: string) => {
    setLocalSaved(label);
    onFeedback?.(label);
    window.setTimeout(() => {
      setLocalSaved((prev) => (prev === label ? null : prev));
    }, 2000);
  };

  const handleLogoUpload = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);

    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/webp',
      'image/svg+xml',
    ];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setUploadError('Please upload a PNG, JPEG, WebP, or SVG logo.');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setUploadError('Logo file must be 1.5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) {
        setUploadError('Unable to read logo image file.');
        return;
      }
      updateAppearance({
        ...appearance,
        branding: {
          ...branding,
          companyLogoDataUrl: dataUrl,
        },
      });
      notifySaved('Company Logo Updated');
    };
    reader.readAsDataURL(file);
  };

  const isDefaultBranding =
    !branding.companyLogoDataUrl &&
    branding.companyName === DEFAULT_COMPANY_BRANDING.companyName &&
    branding.brandName === DEFAULT_COMPANY_BRANDING.brandName &&
    branding.brandSubtitle === DEFAULT_COMPANY_BRANDING.brandSubtitle;

  return (
    <section
      aria-labelledby="company-branding-heading"
      className="surface-solid rounded-2xl p-5 sm:p-6 space-y-4"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-4.5 h-4.5 text-[#0B398C] shrink-0" aria-hidden="true" />
          <h3
            id="company-branding-heading"
            className="text-sm font-bold text-[#0F172A]"
          >
            Company Branding
          </h3>
          {localSaved && <ConfirmationCheckmark label={localSaved} />}
        </div>

        {!isDefaultBranding && (
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              if (fileInputRef.current) fileInputRef.current.value = '';
              updateAppearance({
                ...appearance,
                branding: { ...DEFAULT_COMPANY_BRANDING },
              });
              notifySaved('Default Branding Restored');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#D6E3F3] bg-white text-[12px] font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF5FC] cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Company Logo Upload Row */}
      <div className="rounded-xl border border-[#D6E3F3] bg-[#F8FBFF] p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl border border-[#D6E3F3] bg-white flex items-center justify-center overflow-hidden shrink-0">
            {branding.companyLogoDataUrl ? (
              <img
                src={branding.companyLogoDataUrl}
                alt={`${branding.companyName || 'Company'} logo`}
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <DefaultBrandGlyph />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#0F172A]">Company Logo</div>
            <p className="text-[12px] text-[#475569] leading-snug mt-0.5">
              Shown in side menu top &amp; PDF reports
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={(e) => handleLogoUpload(e.target.files?.[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D6E3F3] bg-white hover:bg-[#EFF5FC] text-xs font-semibold text-[#0F172A] cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            <span>Upload</span>
          </button>
          {branding.companyLogoDataUrl && (
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
                updateAppearance({
                  ...appearance,
                  branding: {
                    ...branding,
                    companyLogoDataUrl: '',
                  },
                });
                notifySaved('Logo Removed');
              }}
              aria-label="Remove custom company logo"
              title="Remove custom logo"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full border border-transparent hover:border-[#F8C4C6] hover:bg-[#FDECEC] text-[#E5484D] cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="px-3 py-2 rounded-xl border border-[#F8C4C6] bg-[#FDECEC] text-xs font-medium text-[#B92D32]"
        >
          {uploadError}
        </div>
      )}

      {/* Company Name, Brand Name, Brand Subtitle */}
      <div className="space-y-3 text-xs">
        <div>
          <label
            htmlFor="branding-company-name"
            className="block font-semibold text-[#0F172A] mb-1.5"
          >
            Company Name
          </label>
          <input
            id="branding-company-name"
            type="text"
            value={branding.companyName}
            maxLength={60}
            placeholder="Aperture Studio"
            onChange={(e) =>
              updateAppearance({
                ...appearance,
                branding: { ...branding, companyName: e.target.value },
              })
            }
            className="w-full min-h-[42px] px-3.5 py-2 rounded-full border border-[#D6E3F3] bg-[#F8FBFF] focus:bg-white text-xs font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
          />
        </div>

        <div>
          <label
            htmlFor="branding-brand-name"
            className="block font-semibold text-[#0F172A] mb-1.5"
          >
            Brand Name
          </label>
          <input
            id="branding-brand-name"
            type="text"
            value={branding.brandName}
            maxLength={60}
            placeholder="Dock-Door Receiving"
            onChange={(e) =>
              updateAppearance({
                ...appearance,
                branding: { ...branding, brandName: e.target.value },
              })
            }
            className="w-full min-h-[42px] px-3.5 py-2 rounded-full border border-[#D6E3F3] bg-[#F8FBFF] focus:bg-white text-xs font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
          />
        </div>

        <div>
          <label
            htmlFor="branding-brand-subtitle"
            className="block font-semibold text-[#0F172A] mb-1.5"
          >
            Brand Subtitle
          </label>
          <input
            id="branding-brand-subtitle"
            type="text"
            value={branding.brandSubtitle}
            maxLength={60}
            placeholder="AI-Verified"
            onChange={(e) =>
              updateAppearance({
                ...appearance,
                branding: { ...branding, brandSubtitle: e.target.value },
              })
            }
            className="w-full min-h-[42px] px-3.5 py-2 rounded-full border border-[#D6E3F3] bg-[#F8FBFF] focus:bg-white text-xs font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D56B8]"
          />
        </div>
      </div>
    </section>
  );
};
