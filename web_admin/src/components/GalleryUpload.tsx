import { useRef, useState } from 'react';
import { Alert } from './ui';
import { Icon } from './Icon';
import { describeError } from '../lib/supabase';
import { uploadTourismImage, type UploadFolder } from '../lib/storage';
import { IMAGE_FORMATS, unsupportedFileMessage } from '../lib/validation';

interface GalleryUploadProps {
  folder: UploadFolder;
  value: string | null;
  onChange: (url: string | null) => void;
  label?: string;
}

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ACCEPTED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif)$/i;

/**
 * Gallery picker with live preview. Uploads the chosen photo to the public
 * `tourism-media` bucket and hands the public URL back to the form, which saves
 * it into `image_url`.
 */
export function GalleryUpload({
  folder,
  value,
  onChange,
  label = 'Gallery photo',
}: GalleryUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const preview = localPreview ?? value;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type) && !ACCEPTED_IMAGE_EXTENSIONS.test(file.name)) {
      setError(unsupportedFileMessage(file.name, IMAGE_FORMATS));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(`${file.name} is larger than 5 MB. Choose a smaller photo.`);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);
    setUploading(true);
    try {
      const publicUrl = await uploadTourismImage(file, folder);
      onChange(publicUrl);
      setLocalPreview(null);
    } catch (uploadError) {
      setError(describeError(uploadError));
      setLocalPreview(null);
    } finally {
      URL.revokeObjectURL(objectUrl);
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <span className="field-label">
        {label}
        <span className="ml-2 text-[11px] font-normal normal-case tracking-normal text-slate-500 dark:text-slate-400">
          {IMAGE_FORMATS} · up to 5 MB
        </span>
      </span>

      <div className="mt-1 flex flex-wrap items-start gap-4 rounded-lg border border-slate-300 bg-slate-50 p-3 dark:border-slate-600 dark:bg-slate-900/60">
        <div className="relative h-28 w-40 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800">
          {preview ? (
            <img
              src={preview}
              alt="Selected tourism gallery preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-500 dark:text-slate-400">
              <Icon name="image" className="h-6 w-6" />
              <span className="text-[10px] uppercase tracking-wide">No photo</span>
            </div>
          )}
          {uploading ? (
            <span className="absolute inset-0 flex items-center justify-center bg-forest/60 text-[11px] font-semibold uppercase tracking-wide text-white">
              Uploading…
            </span>
          ) : null}
        </div>

        <div className="flex min-w-[12rem] flex-1 flex-col items-start gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(event) => void pick(event.target.files?.[0])}
          />
          <Button
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            label={preview ? 'Replace photo' : 'Choose from gallery'}
          />
          {preview ? (
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                onChange(null);
                setLocalPreview(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:border-red-500 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950"
            >
              <Icon name="close" className="h-3.5 w-3.5" />
              Remove photo
            </button>
          ) : null}
          {error ? (
            <div className="w-full">
              <Alert tone="error">{error}</Alert>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              A landscape photo works best in the mobile app feed.
            </p>
          )}
        </div>
      </div>

      {value ? (
        <p className="mt-1 break-all text-[10px] text-slate-500 dark:text-slate-400">{value}</p>
      ) : null}
    </div>
  );
}

/** Small bordered action used for the gallery buttons. */
function Button({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-lg border border-forest/30 bg-white px-3 py-2 text-xs font-semibold text-forest transition hover:border-forest hover:bg-forest-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-700 dark:bg-slate-800 dark:text-emerald-200 dark:hover:bg-slate-700"
    >
      <Icon name="image" className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
