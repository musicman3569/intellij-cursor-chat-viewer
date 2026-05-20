export function readMessageRefs(rootBlob: Buffer): string[] {
  const ids: string[] = [];
  let i = 0;
  while (
    i + 34 <= rootBlob.length &&
    rootBlob[i] === 0x0a &&
    rootBlob[i + 1] === 0x20
  ) {
    ids.push(rootBlob.subarray(i + 2, i + 34).toString("hex"));
    i += 34;
  }
  return ids;
}
