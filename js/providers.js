// Room to grow. Both are empty today, and the app says so rather than faking a result.
//
// Neither slot may hold a key: this code is public. Fill them with something that runs
// on the phone, or with a call to a private server that keeps its own keys.
export const providers = {
  // Real pronunciation scoring. Must measure sounds, not just recognise words.
  //   async score({ pcm, rate, text }) -> { score: 0..100, sounds: [{ ipa, score }] }
  pronunciation: null,

  // An AI sparring partner. Return null to fall back to the question bank.
  //   async next({ persona, history: [{ question, seconds, pcm }] }) -> 'a question'
  sparring: null,
};
