import {
  PATIENT_PROFILE_PHONE_MAX_LENGTH,
  PATIENT_PROFILE_TEXT_MAX_LENGTH,
} from '@alsli-lite/shared/dist/profile/patientProfile';

import { migrate } from './migrate';
import { openDatabase } from './expoSqlite';
import { photoFiles } from './expoFiles';
import {
  createPatientProfile,
  getPatient,
  savePatientProfile,
  updatePatientProfile,
} from './profile';
import type { LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import {
  failFileOperations,
  hasFile,
  profileFileNames,
  putCachedFile,
} from './testing/nodeFiles';

async function freshDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('edit.db');
  await migrate(db);
  return db;
}

const FULL = {
  name: '  Margaret Chen ',
  dateOfBirth: '1958-03-14',
  diagnosisYearMonth: '2025-05',
  underEvaluation: false,
  physicianName: ' Dr. Osei ',
  careCenterName: 'Stanford Medical Center',
  physicianPhone: '+1 650 723 4000',
  carePartnerName: 'James',
  carePartnerRelation: 'SPOUSE_PARTNER',
};

afterAll(restoreLocalClock);

describe('criterion 9: updatePatientProfile follows the connected service rules (R-L27)', () => {
  it('replaces every field, trimmed, and keeps the photo and the condition', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    const before = await getPatient(db);

    const updated = await updatePatientProfile(db, FULL);

    expect(updated).toMatchObject({
      id: before?.id,
      name: 'Margaret Chen',
      dateOfBirth: '1958-03-14',
      diagnosisYearMonth: '2025-05',
      physicianName: 'Dr. Osei',
      careCenterName: 'Stanford Medical Center',
      carePartnerName: 'James',
      carePartnerRelation: 'SPOUSE_PARTNER',
      condition: '',
      photoFile: before?.photoFile,
    });
    expect(before?.photoFile).toMatch(/^photo-.*\.jpg$/);
  });

  it('refuses a blank name, a future date of birth and a future month, writing nothing', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'Ann' });
    for (const bad of [
      { name: '   ' },
      { name: 'Ann', dateOfBirth: '2026-12-06' },
      { name: 'Ann', diagnosisYearMonth: '2027-01' },
    ]) {
      await expect(updatePatientProfile(db, bad)).rejects.toMatchObject({
        code: 'BAD_USER_INPUT',
      });
    }
    expect((await getPatient(db))?.name).toBe('Ann');
  });

  it('under evaluation stores no month; a relation without a care partner name is dropped', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'Ann' });
    const updated = await updatePatientProfile(db, {
      name: 'Ann',
      underEvaluation: true,
      carePartnerName: '  ',
      carePartnerRelation: 'FAMILY_MEMBER',
    });
    expect(updated.underEvaluation).toBe(true);
    expect(updated.diagnosisYearMonth).toBeNull();
    expect(updated.carePartnerName).toBeNull();
    expect(updated.carePartnerRelation).toBeNull();
  });

  it('the length caps are the shared maximums: at the cap is stored, over it is refused with nothing written, on both write paths', async () => {
    const db = await freshDb();
    const created = await createPatientProfile(db, photoFiles, { name: 'Ann' });
    const text = 'x'.repeat(PATIENT_PROFILE_TEXT_MAX_LENGTH);
    const phone = '1'.repeat(PATIENT_PROFILE_PHONE_MAX_LENGTH);
    const atCap = {
      name: text,
      physicianName: text,
      careCenterName: text,
      carePartnerName: text,
      physicianPhone: phone,
    };

    const updated = await updatePatientProfile(db, atCap);
    expect(updated).toMatchObject(atCap);
    const saved = await savePatientProfile(db, photoFiles, atCap);
    expect(saved).toMatchObject(atCap);
    // One profile throughout: the same row, edited in place.
    expect(saved.id).toBe(created.id);

    const over = [
      { name: text + 'x' },
      { name: 'Ann', physicianName: text + 'x' },
      { name: 'Ann', careCenterName: text + 'x' },
      { name: 'Ann', carePartnerName: text + 'x' },
      { name: 'Ann', physicianPhone: phone + '1' },
    ];
    for (const bad of over) {
      await expect(updatePatientProfile(db, bad)).rejects.toMatchObject({
        code: 'BAD_USER_INPUT',
      });
      await expect(
        savePatientProfile(db, photoFiles, bad),
      ).rejects.toMatchObject({ code: 'BAD_USER_INPUT' });
    }
    expect(await getPatient(db)).toMatchObject(atCap);
  });

  it('is NOT_FOUND without a profile', async () => {
    const db = await freshDb();
    await expect(
      updatePatientProfile(db, { name: 'Ann' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('criterion 6: savePatientProfile changes the photo in one commit', () => {
  it('replace stores the new file, then deletes the old one only after the commit', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    putCachedFile('cache://b.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    const first = (await getPatient(db))?.photoFile as string;
    expect(profileFileNames()).toEqual([first]);

    const saved = await savePatientProfile(db, photoFiles, FULL, {
      kind: 'replace',
      uri: 'cache://b.jpg',
    });

    expect(saved.photoFile).not.toBe(first);
    expect(profileFileNames()).toEqual([saved.photoFile]);
    expect(hasFile('cache://b.jpg')).toBe(false);
  });

  it('remove sets NULL and deletes the file', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    const saved = await savePatientProfile(db, photoFiles, FULL, {
      kind: 'remove',
    });
    expect(saved.photoFile).toBeNull();
    expect(profileFileNames()).toEqual([]);
  });

  it('no photo change keeps the file', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    const saved = await savePatientProfile(db, photoFiles, FULL);
    expect(profileFileNames()).toEqual([saved.photoFile]);
  });

  it('a refused profile with a photo change leaves row and files unchanged and stores nothing', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    putCachedFile('cache://b.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    const before = await getPatient(db);

    await expect(
      savePatientProfile(
        db,
        photoFiles,
        { ...FULL, dateOfBirth: '2026-12-06' },
        { kind: 'replace', uri: 'cache://b.jpg' },
      ),
    ).rejects.toMatchObject({ code: 'BAD_USER_INPUT' });

    expect(await getPatient(db)).toEqual(before);
    expect(profileFileNames()).toEqual([before?.photoFile]);
  });

  it('a commit that fails after the file is stored deletes the new file and keeps the old one', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    putCachedFile('cache://b.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    const before = await getPatient(db);
    await db.run('DROP TABLE patient'); // the transaction now fails

    await expect(
      savePatientProfile(db, photoFiles, FULL, {
        kind: 'replace',
        uri: 'cache://b.jpg',
      }),
    ).rejects.toBeDefined();

    expect(profileFileNames()).toEqual([before?.photoFile]);
  });

  it('NOT_FOUND after the file was stored also deletes the new file', async () => {
    const db = await freshDb();
    putCachedFile('cache://b.jpg');
    await expect(
      savePatientProfile(db, photoFiles, FULL, {
        kind: 'replace',
        uri: 'cache://b.jpg',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(profileFileNames()).toEqual([]);
  });

  it('a failure deleting the old file does not fail the save', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    putCachedFile('cache://b.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    failFileOperations('remove');
    const saved = await savePatientProfile(db, photoFiles, FULL, {
      kind: 'replace',
      uri: 'cache://b.jpg',
    });
    expect(saved.photoFile).toMatch(/^photo-/);
  });
});

describe('createPatientProfile with a photo', () => {
  it('stores the file with the row', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    const created = await createPatientProfile(
      db,
      photoFiles,
      { name: 'Ann' },
      'cache://a.jpg',
    );
    expect(profileFileNames()).toEqual([created.photoFile]);
    expect(hasFile('cache://a.jpg')).toBe(false);
  });

  it('a failed insert leaves no file', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    await createPatientProfile(db, photoFiles, { name: 'First' });
    await expect(
      createPatientProfile(db, photoFiles, { name: 'Second' }, 'cache://a.jpg'),
    ).rejects.toBeDefined();
    expect(profileFileNames()).toEqual([]);
  });

  it('a refused profile stores no file', async () => {
    const db = await freshDb();
    putCachedFile('cache://a.jpg');
    await expect(
      createPatientProfile(db, photoFiles, { name: ' ' }, 'cache://a.jpg'),
    ).rejects.toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(profileFileNames()).toEqual([]);
  });
});
