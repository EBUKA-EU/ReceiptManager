import { ImageResponse } from 'next/og';

export const runtime = 'edge';

export const alt = 'Receipt Manager — Dashboard';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  return new ImageResponse(
    <div
      style={{
        fontSize: 64,
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#f8fafc',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '20px',
          marginBottom: '24px',
        }}
      >
        <svg
          width="72"
          height="72"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#34d399"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
        <span style={{ fontWeight: 700 }}>Dashboard</span>
      </div>
      <div
        style={{
          fontSize: 28,
          color: '#94a3b8',
          maxWidth: '720px',
          textAlign: 'center',
          lineHeight: 1.4,
        }}
      >
        Manage your receipts and track expenses
      </div>
    </div>,
    { ...size }
  );
}
