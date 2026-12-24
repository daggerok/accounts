/// <reference lib="esnext" />
// What a page's Export saves, for the tests: app/transfer.ts saveFile hands a Blob to URL.createObjectURL

/** runs `press` and gives the text of the file it saved */
export async function savedFile(press: () => Promise<void>): Promise<string> {
  const blobs: Blob[] = [];
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = (b: Blob | MediaSource) => { blobs.push(b as Blob); return 'blob:demo'; };
  URL.revokeObjectURL = () => {};
  try { await press(); } finally { URL.createObjectURL = createObjectURL; URL.revokeObjectURL = revokeObjectURL; }
  if (blobs.length !== 1) throw new Error(`one saved file expected, got ${blobs.length}`);
  return blobs[0]!.text();
}
