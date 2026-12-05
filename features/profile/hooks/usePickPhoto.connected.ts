import type { PickPhotoResult } from './photoTypes';

// The connected app has no file storage; no screen shows the photo control there
// (usePhotoSupported is false).
export function usePickPhoto() {
  return {
    pick: async (
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      source: 'library' | 'camera',
    ): Promise<PickPhotoResult> => ({
      status: 'failed',
      message: 'Photos are not available in this app.',
    }),
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    discard: async (uri: string | null | undefined): Promise<void> => {},
    picking: false,
  };
}
