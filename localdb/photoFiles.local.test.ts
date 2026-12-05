import { photoFiles } from './expoFiles';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import {
  failFileOperations,
  profileFileNames,
  putCachedFile,
  putProfileFile,
} from './testing/nodeFiles';

beforeEach(resetLocalDataForTests);
afterAll(restoreLocalClock);

describe('photoFiles', () => {
  it('store copies the picture in as profile/photo-<uuid>.jpg and gives the name', async () => {
    putCachedFile('cache://a.jpg');
    const name = await photoFiles.storePhoto('cache://a.jpg');
    expect(name).toBe('photo-00000000-0000-4000-8000-000000000001.jpg');
    expect(profileFileNames()).toEqual([name]);
    expect(photoFiles.photoUri(name)).toBe(
      `file:///data/files/profile/${name}`,
    );
    expect(photoFiles.photoUri(null)).toBeNull();
  });

  it('every store gets a new name, so no stale image is shown', async () => {
    const a = await photoFiles.storePhoto('cache://a.jpg');
    const b = await photoFiles.storePhoto('cache://a.jpg');
    expect(a).not.toBe(b);
  });

  it('delete ignores a missing file and a failing delete', async () => {
    await expect(
      photoFiles.deletePhoto('photo-x.jpg'),
    ).resolves.toBeUndefined();
    failFileOperations('remove');
    await expect(
      photoFiles.deletePhoto('photo-x.jpg'),
    ).resolves.toBeUndefined();
  });

  it('sweep keeps only the named file', async () => {
    putProfileFile('photo-keep.jpg');
    putProfileFile('photo-orphan1.jpg');
    putProfileFile('photo-orphan2.jpg');
    await photoFiles.sweepPhotos('photo-keep.jpg');
    expect(profileFileNames()).toEqual(['photo-keep.jpg']);
  });

  it('sweep with no photo removes them all', async () => {
    putProfileFile('photo-orphan.jpg');
    await photoFiles.sweepPhotos(null);
    expect(profileFileNames()).toEqual([]);
  });

  it('sweepOnce runs once per launch', async () => {
    putProfileFile('photo-a.jpg');
    await photoFiles.sweepOnce(null);
    putProfileFile('photo-b.jpg');
    await photoFiles.sweepOnce(null);
    expect(profileFileNames()).toEqual(['photo-b.jpg']);
  });
});
