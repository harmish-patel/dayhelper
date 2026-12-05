// What picking a photo gives back (usePickPhoto). `uri` is the resized JPEG in the cache, not yet
// stored: the save or create stores it. `message` is plain text a screen shows as it is.
export type PickPhotoResult =
  | { status: 'picked'; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'failed'; message: string };
