// Room to grow. This is empty today, and the app says so rather than faking a result.
// The listening, coaching and sparring service lives in groq.js: swap that file to change service.
//
// Never put a key in this code: it is public.
export const providers = {
  // Real pronunciation scoring. Must measure sounds, not just recognise words.
  //   async score({ pcm, rate, text }) -> { score: 0..100, sounds: [{ ipa, score }] }
  pronunciation: null,
};
