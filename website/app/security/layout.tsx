import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const title = 'Verify Wireup yourself';
const description =
  'Every release is provenance-signed, hash-published, and reproducible from CI. Six commands that prove it, and the threat model behind them.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/security' },
  openGraph: {
    title: `${title} | Wireup`,
    description,
    type: 'website',
    url: '/security',
    // og image comes from ./opengraph-image.tsx
  },
  twitter: {
    card: 'summary_large_image',
    title: `${title} | Wireup`,
    description,
  },
};

export default function SecurityLayout({ children }: { children: ReactNode }) {
  return children;
}
