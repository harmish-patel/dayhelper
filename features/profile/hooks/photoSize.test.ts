import { PHOTO_MAX_SIDE, photoResize } from './photoSize';

describe('photoResize', () => {
  it('cuts a wide picture to the max width, a tall one to the max height', () => {
    expect(photoResize(2000, 1000)).toEqual({ width: PHOTO_MAX_SIDE });
    expect(photoResize(1000, 3000)).toEqual({ height: PHOTO_MAX_SIDE });
  });
  it('never enlarges a small picture', () => {
    expect(photoResize(400, 300)).toBeNull();
    expect(photoResize(512, 512)).toBeNull();
  });
});
