import type { Metadata } from 'next';
import { ConnectForm } from './ConnectForm';

export const metadata: Metadata = {
  title: 'Get Connected | Commission 127',
  description: 'For foster, kinship, biological and adoptive families: tell us how best to connect with you.',
  robots: { index: false, follow: false },
};

/** The public family "Get Connected" form, rebuilt from c127.org/connect. No sign-in. */
export default function ConnectPage() {
  return <ConnectForm />;
}
