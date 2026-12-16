import { redirect } from 'next/navigation';

/**
 * Optional sign-in spec O2: `/` hands every visitor to /welcome, the client
 * gate that sends a device with no profile to onboarding and one with a
 * profile to /home. (Accounts spec D2 moved Home to /home so `/` stays a redirect.)
 */
export default function RootPage() {
  redirect('/welcome');
}
