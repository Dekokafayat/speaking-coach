// Reading for the drills. One passage per paragraph; all of it can be edited inside the app.
export const PACE = `The best client I ever had asked very few questions. She wanted to know who the advert was for, what it should make them do, and when she would see it. That was all. I kept waiting for the long meeting, the thirty slides, the uncle with an opinion. None of it came. She trusted me with the work, so I worked twice as hard. People think pressure brings out the best in you. In my experience, trust does it faster, and it costs a great deal less.

Every morning, a man at the end of my road sells bread from a blue wooden box. He does not shout. He does not wave. He simply opens the lid a little, and the smell walks down the street and does the talking for him. I think about that box whenever a brand asks me for something louder. Sometimes the answer is not more noise. Sometimes you already have the thing people want, and your only job is to open the lid.

A good headline is a promise, and a promise has to be kept. If you tell me I will save an hour, I expect to find that hour before the end of the page. If you tell me a secret, it should not be something my aunt already knows. Readers forgive plain words, short sentences and even a small mistake. What they never forgive is the feeling of being tricked. So write the promise last. First, find out what you can honestly give.

I used to fill every silence. If a client stopped talking, I would rush in with a discount, a joke, or an extra round of changes. Then an older colleague gave me some advice. Say the price, she told me, and then drink your water. The first time I tried it, the quiet lasted for about five seconds and felt like a week. The client looked at the page, nodded, and said that was fine. I have carried a bottle of water to every meeting since.

There is a small shop in the market that sells only buttons. Wooden buttons, glass buttons, buttons shaped like fish. When I asked the owner why she never added thread or zips, she laughed. Everyone sells thread, she said. When people need a button, they think of me. That is the clearest lesson in branding I have ever received, and I got it for free while looking for something round and green. Choose one thing. Be the first name that comes to mind.

Ask ten people what they do and nine will give you a job title. A title tells me where you sit. It does not tell me why I should care. Try this instead. Say who you help, what is hard for them, and what changes after they have met you. It takes about three sentences. Say it slowly, because it is new to the other person even if you have said it a hundred times. If they lean in and ask a question, you have done it right.

My first presentation lasted four minutes. It was supposed to last fifteen. I had practised every line, and then I stood up, saw the faces, and ran through the whole thing as if someone was chasing me. Nobody asked a question, because nobody had caught anything to ask about. The next time, I wrote one word at the top of every page. The word was breathe. It looked silly. It also worked, and I finished with a minute to spare and three hands in the air.

When an idea is weak, people reach for bigger words. They say revolutionary when they mean new. They say solution when they mean soap. Strong ideas can afford to be simple. Tell me the soap lasts for two months and does not dry my skin, and I will put it in my basket. The test is easy. Read your sentence to a friend over the phone. If they ask you to repeat it, the friend is not the problem. Cut it in half and call them again.`;

// A slash marks a pause to hold.
export const PAUSE = `Most people do not hate your advert. / They never saw it. / That is a harder problem, / and it is the one I solve.

I have one question for you. / Who is this for? / Not everyone. / One person, / with one problem, / on one ordinary Tuesday. / Start there.

We tested two versions. / The clever one made people smile. / The clear one made them buy. / We kept the clear one.

You asked me what it costs. / It costs less than staying invisible. / Here is the number, / and here is what you get for it.

Three things changed. / We cut the page in half. / We moved the price to the top. / And we stopped apologising for it.

Let me tell you about a customer. / She had tried four brands before ours. / She was tired. / She did not want a miracle. / She wanted something that worked.

I could give you ten reasons. / I will give you one. / It works, / and I can show you where.

Before I finish, / remember this. / People do not buy words. / They buy the feeling that somebody understands. / Thank you.`;

// The same page every time, so that two recordings can be compared fairly.
export const CHECK = `Good morning, and thank you for having me. I want to talk about something small that makes a big difference: the way we speak to people we have never met.

Last month, three different clients asked me the same thing. They had good products, fair prices and helpful staff, yet their customers kept leaving. So I read every message they had sent. The words were correct, but they were cold. They sounded like a machine that had learned to say sorry.

We changed one thing. We wrote each message as if it was going to a friend's mother: clear, warm and brief. Within eight weeks, more people replied, and fewer of them were angry.

I think that is worth remembering. People rarely ask for clever language. They ask to be understood. If we slow down, choose simple words and finish each thought, they will stay with us until the end.`;

export const split = t => t.split(/\n\s*\n/).map(x => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
