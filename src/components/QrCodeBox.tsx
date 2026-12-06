import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  label: string;
  size?: number;
}

export function QrCodeBox({ value, label, size = 112 }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#0F1020', light: '#EEF0FF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-[#22254A] border border-[#2F3363] flex items-center justify-center text-[10px] text-[#9A9DC8]"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${label}`}
      width={size}
      height={size}
      className="rounded-lg border border-[#2F3363] bg-[#EEF0FF] shrink-0"
    />
  );
}
