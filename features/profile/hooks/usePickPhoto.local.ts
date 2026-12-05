import { useCallback, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { photoFiles } from '../../../localdb/expoFiles';
import { reportError } from '../../../shared/utils/reportError';
import type { PickPhotoResult } from './photoTypes';
import { photoResize } from './photoSize';

const CAMERA_DENIED =
  'ALSLI-Lite needs the camera to take a photo. You can allow it in your phone settings, or choose a picture instead.';
const LIBRARY_DENIED =
  'ALSLI-Lite could not open your pictures. You can allow it in your phone settings.';
const FAILED = 'Could not use that photo. Try another one.';

// Picks a profile photo from the library (Android's own photo picker, no permission) or the
// camera (asks for it), cuts it to 512 px on the long side as a JPEG in the cache, and hands that
// URI back. Nothing is stored here: the save (or the create) stores it with the profile row.
// `discard` deletes a cached picture that was not used.
export function usePickPhoto() {
  const [picking, setPicking] = useState(false);

  const pick = useCallback(
    async (source: 'library' | 'camera'): Promise<PickPhotoResult> => {
      setPicking(true);
      let cachedUri: string | null = null;
      try {
        if (source === 'camera') {
          const permission = await ImagePicker.requestCameraPermissionsAsync();
          if (!permission.granted) {
            return { status: 'denied', message: CAMERA_DENIED };
          }
        }
        const options: ImagePicker.ImagePickerOptions = {
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 1,
        };
        const result =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync(options)
            : await ImagePicker.launchImageLibraryAsync(options);
        if (result.canceled || !result.assets[0])
          return { status: 'cancelled' };
        const asset = result.assets[0];
        cachedUri = asset.uri;

        const image = ImageManipulator.manipulate(asset.uri);
        try {
          const resize = photoResize(asset.width, asset.height);
          if (resize) image.resize(resize);
          const rendered = await image.renderAsync();
          try {
            const saved = await rendered.saveAsync({
              format: SaveFormat.JPEG,
              compress: 0.8,
            });
            return { status: 'picked', uri: saved.uri };
          } finally {
            rendered.release?.();
          }
        } finally {
          image.release?.();
        }
      } catch (error) {
        reportError(error, 'pick a profile photo');
        const denied = /permission/i.test(
          error instanceof Error ? error.message : '',
        );
        return {
          status: denied ? 'denied' : 'failed',
          message: denied
            ? source === 'camera'
              ? CAMERA_DENIED
              : LIBRARY_DENIED
            : FAILED,
        };
      } finally {
        // The picker's own copy is never kept: only the resized one is handed on.
        await photoFiles.discardCached(cachedUri);
        setPicking(false);
      }
    },
    [],
  );

  const discard = useCallback(
    (uri: string | null | undefined) => photoFiles.discardCached(uri),
    [],
  );

  return { pick, discard, picking };
}
