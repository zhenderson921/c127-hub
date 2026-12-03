import type { Metadata } from 'next';
import { NextStepsForm } from './NextStepsForm';

export const metadata: Metadata = {
  title: 'My Next Steps | Commission 127',
  description: 'After the Vulnerable Child Experience: tell us what you are feeling and what next step you might take.',
  robots: { index: false, follow: false },
};

/** The public "My Next Steps" form guests fill in after the Experience. No sign-in. */
export default function NextStepsPage() {
  return <NextStepsForm />;
}
