import { Linking } from 'react-native';

export const POLICY_FAILED = 'Could not open the privacy policy on this phone.';
export const TERMS_FAILED = 'Could not open the terms of use on this phone.';
export const HEALTH_DATA_FAILED =
  'Could not open the health data notice on this phone.';
export const SUPPORT_PAGE_FAILED =
  'Could not open the support page on this phone.';
export const MAIL_FAILED = (email: string) =>
  `Could not open your mail app. Write to ${email}.`;

// The phone's browser (or mail app) opens the address; the app itself makes no network call.
// True when it opened, false when nothing on the phone could open it.
export async function openLink(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
