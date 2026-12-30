// Everything here is a starting point. All of it can be edited inside the app.

export const FILLERS = [
  { text: 'um', kind: 'sure' }, { text: 'uh', kind: 'sure' },
  { text: 'like', kind: 'maybe' }, { text: 'so', kind: 'maybe' },
  { text: 'you know', kind: 'sure' }, { text: 'basically', kind: 'sure' },
  { text: 'actually', kind: 'sure' }, { text: 'I mean', kind: 'sure' },
  { text: 'sha', kind: 'sure' },
];

export const SETTINGS = {
  fillers: FILLERS,
  timeLimits: [60, 120],
  prep: 10,
  paceMin: 130,
  paceMax: 160,
  longPause: 2,
  paceNudge: true,
  sparAbout: '', sparQuestions: 4,
  liveCaptions: false,
};

export const TOPICS = [
  'Sell me the most boring object within your reach',
  'A brand whose adverts you never skip, and why',
  'Explain what a copywriter does to a ten-year-old',
  'The best meal you have ever had',
  'Something everyone in your industry gets wrong',
  'A small habit that changed your work',
  'Pitch Lagos to someone who has never visited',
  'Why most adverts are forgettable',
  'A time you changed your mind',
  'The most useful advice you ever ignored',
  'Convince a sceptical client to pay for good writing',
  'What makes a story worth retelling',
  'A product that deserves better advertising',
  'If you ran a school for a year, what would you change?',
  'Describe your work without using the word "words"',
  'The case for doing less',
  'A job everybody should try once',
  'What good customer service looks like',
  'A book, film or song you would defend in court',
  'How to calm an angry customer',
  'Why people buy things they do not need',
  'Something you learned the hard way',
  'The perfect Saturday',
  'What you would tell yourself five years ago',
];

// A question is one line. A follow-up is a line under it that starts with ">".
export const PERSONAS = {
  client: {
    name: 'Client',
    line: 'Has a budget and doubts.',
    short: ["Can you say a bit more? I'm not convinced yet.", 'Give me a real example of that.'],
    long: ["You've lost me a little. What's the one-sentence version?", 'Which part of that matters most to my business?'],
    bank: `So, tell me what you do and why I should care.
> What would you do for us in the first two weeks?
We tried a copywriter before and nothing changed. Why would this be different?
> How would I know it is working?
Your price is higher than the others. Why?
> What would you take out if I cut the budget in half?
My nephew can write this with an A.I. tool. Why do I need you?
> Show me where your version would beat that one.
What do you need from me to do good work?
> And what happens if I am slow to reply?
Tell me about a campaign you are proud of.
> What would you change if you did it again?
How would you make my very ordinary product interesting?
> Who exactly would you be talking to?
What if I don't like the first draft?
> How many rounds of changes is reasonable?`,
  },
  interviewer: {
    name: 'Interviewer',
    line: 'Polite, precise, taking notes.',
    short: ['Could you walk me through that in more detail?', 'What was your own part in that?'],
    long: ['Thank you. If I wrote down one line from that, what should it be?', 'And what was the result?'],
    bank: `Tell me about yourself.
> What made you choose this kind of work?
Why do you want this role?
> What would you want to have done after six months?
Tell me about a time something went wrong.
> What did you do differently afterwards?
What is a weakness you are working on?
> How will you know when you have improved?
How do you handle feedback you disagree with?
> Can you give me a recent example?
Describe your process from brief to final copy.
> Which step do people usually skip?
Tell me about a difficult colleague or client.
> What do you think they would say about you?
Why should we choose you?
> What would we miss out on if we didn't?`,
  },
  tough: {
    name: 'Tough audience',
    line: 'Arms folded. Has heard it all before.',
    short: ["That's it? Try again, with evidence.", 'Says who?'],
    long: ["That was a long answer. What's the point?", 'I stopped listening halfway. Give me the headline.'],
    bank: `Why should any of us listen to you?
> What have you done that proves it?
I've heard this idea ten times already. What's new?
> And why has nobody else done it?
Where are your numbers?
> What if those numbers are wrong?
Isn't this just common sense?
> Then why isn't everybody doing it?
This sounds expensive and slow. Convince me otherwise.
> What is the cheapest version that still works?
What's the biggest hole in your argument?
> How would you fix it?
You have thirty seconds before I leave. Go.
> Fine. What do you want me to do next?
That would never work here in Nigeria. Would it?
> Name one place it already has.`,
  },
};

// `mouth` picks the diagram. Words can be short phrases.
export const SOUNDS = [
  { id: 'th-think', name: 'th as in think', ipa: 'θ', mouth: 'th',
    how: ['Rest the tip of your tongue lightly between your teeth.', 'Blow air out softly. No voice, just breath.', 'If you hear a "t", your tongue is behind your teeth. Bring it forward.'],
    words: ['think', 'three', 'thank you', 'month', 'both', 'health', 'something', 'birthday'],
    sentence: 'I think the third month was worth both of the others.',
    twister: 'Thirty-three thoughtful thinkers thought a thousand thoughts on Thursday.' },
  { id: 'th-this', name: 'th as in this', ipa: 'ð', mouth: 'th',
    how: ['Same place as "think": tongue tip between your teeth.', 'Now switch your voice on. You should feel a buzz on your tongue.', 'If you hear a "d", let the air keep moving instead of stopping it.'],
    words: ['this', 'that', 'they', 'these', 'other', 'together', 'rather', 'breathe'],
    sentence: 'They would rather do this together than leave it to the others.',
    twister: 'This brother, that brother, and the other brother gathered together with their father.' },
  { id: 'ship-sheep', name: 'ship and sheep', ipa: 'ɪ / iː', mouth: 'ee',
    how: ['For "sheep", smile, push your tongue high and forward, and hold the sound.', 'For "ship", relax everything. The tongue drops a little and the sound is short.', 'They differ in shape as well as length, so let your lips go loose for "ship".'],
    words: ['ship', 'sheep', 'live', 'leave', 'fill', 'feel', 'slip', 'sleep'],
    sentence: 'We need to leave this ship and live by the sea.',
    twister: 'Six sleepy sheep slipped off the ship and still slept deeply.' },
  { id: 'end-td', name: 'word endings: t and d', ipa: '-t / -d', mouth: 'ridge',
    how: ['Touch the ridge just behind your top teeth with your tongue tip.', 'Finish the word there. Hold it for a moment, then let go gently.', 'Before a "d", the vowel is longer: "ride" lasts longer than "right".'],
    words: ['right', 'ride', 'next', 'good', 'project', 'brand', 'client', 'need'],
    sentence: 'The client said the brand project was a good start.',
    twister: 'Ted hid the red lid, but Pat bet it was not hid quite right.' },
  { id: 'stress-pairs', name: 'word stress: noun or verb', ipa: 'ˈREcord / reˈCORD', mouth: 'open',
    how: ['Stress means louder, longer and slightly higher on one part of the word.', 'For the naming word, hit the first part: "a REcord".', 'For the doing word, hit the second part: "to reCORD".'],
    words: ['a record', 'to record', 'a present', 'to present', 'an object', 'to object', 'a contract', 'an increase'],
    sentence: 'I want to present this present and record a new record.',
    twister: 'They object to the object, and refuse to collect the refuse.',
    stress: ['REcord', 'reCORD', 'PREsent', 'preSENT', 'OBject', 'obJECT', 'CONtract', 'INcrease'] },
  { id: 'end-s', name: 'word endings: s and z', ipa: '-s / -z', mouth: 'hiss',
    how: ['Bring your tongue tip close to the ridge behind your teeth, without touching.', 'Let the air hiss through the narrow gap for "s". Add voice for "z".', 'Plurals often end in a buzz: "words" ends in "z", "books" ends in "s".'],
    words: ['words', 'books', 'ideas', 'prices', 'sales', 'results', 'clients', 'products'],
    sentence: 'Good ideas and clear words bring results for clients.',
    twister: 'She sells seashells by the seashore, and the shells she sells are surely seashells.' },
  { id: 'bird', name: 'er as in work', ipa: 'ɜː', mouth: 'er',
    how: ['Keep your tongue in the middle of your mouth, touching nothing.', 'Lips stay relaxed, neither smiling nor round.', 'Hold it. In a British voice the letter "r" itself is silent.'],
    words: ['work', 'word', 'first', 'learn', 'world', 'person', 'service', 'early'],
    sentence: 'The first person to learn the words works early.',
    twister: 'The early bird heard the first word and learned the world was worth the work.' },
  { id: 'stress-long', name: 'word stress: longer words', ipa: 'deˈVElop', mouth: 'open',
    how: ['Find the one part that carries the weight. Make it longer and clearer.', 'Let the other parts shrink. They should feel almost lazy.', 'Tap the table once, on the strong part, as you say it.'],
    words: ['develop', 'photographer', 'comfortable', 'interesting', 'opportunity', 'communicate', 'strategy', 'campaign'],
    sentence: 'A good strategy helps the photographer develop an interesting campaign.',
    twister: 'A comfortable photographer took photographs of photographic photography.',
    stress: ['deVElop', 'phoTOgrapher', 'COMfortable', 'INteresting', 'opporTUnity', 'comMUnicate', 'STRAtegy', 'camPAIGN'] },
  { id: 'cat-cut', name: 'cat and cut', ipa: 'æ / ʌ', mouth: 'open',
    how: ['For "cat", open wide and push your tongue forward and low.', 'For "cut", open halfway and relax. The sound is short and central.', 'Check in a mirror: your jaw drops further for "cat".'],
    words: ['cat', 'cut', 'cap', 'cup', 'match', 'much', 'brand', 'fun'],
    sentence: 'Much of the fun is finding a brand that has a match.',
    twister: 'A mad cat cut a cup of custard with a butter knife and ran.' },
  { id: 'clusters', name: 'word endings: groups of sounds', ipa: '-sks / -kst', mouth: 'hiss',
    how: ['Say each consonant in turn, slowly, with no extra vowel between them.', 'Join them up until it feels like one movement.', 'When it is hard, borrow the next word: "asked us" becomes "ask-tus".'],
    words: ['asks', 'asked', 'texts', 'helped', 'next', 'clothes', 'months', 'products'],
    sentence: 'She asked for the next texts and helped with the products.',
    twister: 'Six sixths of the guests asked for the next texts.' },
  { id: 'v', name: 'v as in value', ipa: 'v', mouth: 'lipteeth',
    how: ['Rest your top teeth on the inside of your bottom lip.', 'Breathe out with your voice on. Your lip should tickle.', 'If it sounds like "f", add voice. If it sounds like "b", keep your lips apart.'],
    words: ['value', 'very', 'voice', 'over', 'give', 'believe', 'move', 'seven'],
    sentence: 'I believe a very clear voice will move them to give.',
    twister: 'Vivian believes violent violet bugs have very big value.' },
  { id: 'full-fool', name: 'full and fool', ipa: 'ʊ / uː', mouth: 'round',
    how: ['For "fool", make your lips small and round and hold the sound.', 'For "full", keep a loose, soft round shape and make it short.', 'Your tongue pulls back for both.'],
    words: ['full', 'fool', 'pull', 'pool', 'good', 'food', 'book', 'move'],
    sentence: 'It took a good look to choose the food book.',
    twister: 'A good cook could cook as much food as a cook who could cook good food.' },
  { id: 'ing', name: 'ng as in pitching', ipa: 'ŋ', mouth: 'back',
    how: ['Lift the back of your tongue to the roof of your mouth.', 'Send the sound through your nose. Your lips do nothing.', 'Stop there. There is no hard "g" at the end of "pitching".'],
    words: ['pitching', 'writing', 'long', 'bring', 'meeting', 'thing', 'selling', 'strong'],
    sentence: 'Pitching is writing out loud, and selling is bringing a strong thing.',
    twister: 'Spring brings singing things, swinging and ringing all morning long.' },
  { id: 'sh-ch', name: 'sh and ch', ipa: 'ʃ / tʃ', mouth: 'sh',
    how: ['For "sh", push your lips forward and let the air rush out.', 'For "ch", start with your tongue on the ridge, then burst into "sh".', '"Sh" can go on and on. "Ch" is over in a moment.'],
    words: ['share', 'chair', 'wash', 'watch', 'cash', 'catch', 'should', 'choose'],
    sentence: 'You should choose the chair, then share the cash.',
    twister: 'Charlie chose cheap sheep, and she should share the cheese she chose.' },
  { id: 'schwa', name: 'the lazy vowel', ipa: 'ə', mouth: 'er',
    how: ['Let your mouth hang loose. This is the sound of doing nothing.', 'It hides in the weak parts of words: the "a" in "about", the "er" in "better".', 'Making it small is what lets the strong parts stand out.'],
    words: ['about', 'better', 'problem', 'support', 'today', 'banana', 'number', 'customer'],
    sentence: 'The customer had a better answer about the problem today.',
    twister: 'Another banana for the other customer, and a better butter for the baker.' },
  { id: 'pot-port', name: 'shot and short', ipa: 'ɒ / ɔː', mouth: 'round',
    how: ['For "shot", drop your jaw and round your lips a little. Keep it quick.', 'For "short", round your lips more and hold the sound.', 'The "r" in "short" is silent in a British voice. The vowel just gets longer.'],
    words: ['shot', 'short', 'spot', 'sport', 'not', 'talk', 'offer', 'more'],
    sentence: 'We talked about a short offer, not a long one.',
    twister: 'Four short sports reporters caught a lot of hot shots on the court.' },
];

export const DEFAULT_SCRIPT = {
  id: 'sample', title: 'Sample pitch', minutes: 2, view: 'prompter',
  text: `Most adverts are ignored.
Not hated. Not argued with. Just ignored.

That is a quiet way to lose a lot of money.

I write copy that sounds like a person talking to another person. I find out what your customer already worries about, and I answer that first.

Here is how it works. We talk for half an hour. I read what your customers say about you. Then I write three versions, and we test them.

You keep the one that works.

If you want people to stop scrolling, start by saying something worth stopping for.`,
};
