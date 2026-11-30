function words(text) {
  return text.normalize('NFC').toLocaleLowerCase('nl').replaceAll('’', "'")
    .match(/[\p{L}\p{N}\p{M}]+(?:'\p{L}+)*/gu) ?? [];
}

export function wordErrorRate(reference, transcript) {
  const expected = words(reference);
  if (expected.length === 0) return null;
  const actual = words(transcript);
  let previous = Array.from({ length: actual.length + 1 }, (_, index) => index);
  for (const [index, word] of expected.entries()) {
    const next = [index + 1];
    for (const [position, candidate] of actual.entries()) {
      next.push(Math.min(
        previous[position] + Number(word !== candidate),
        previous[position + 1] + 1,
        next[position] + 1,
      ));
    }
    previous = next;
  }
  return previous[actual.length] / expected.length;
}
