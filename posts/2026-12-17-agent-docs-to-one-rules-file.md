---
title: How I cut 365,000 words of AI agent docs and ended up with 1 RULES.md file
slug: ai-agent-docs-to-one-rules-file
date: 2026-12-17
tag: AI, ai-agents, ai-engineer, software-engineer
summary: 365,118 words became 58,841, and 309 decisions became 23 rules. Here's what changed, and what didn't.
---

Just 2 weeks ago we had 365,118 words of agent docs. That's about 4 novels.

## How did we even get to this point?

A while ago we set up a folder for decision docs, feature specs and database docs, with the idea to record only the MOST IMPORTANT decisions in there. Soon enough, AI was adding every small decision it thought was important. (Reminder: Opus 4.5 came out just a year ago.)

It didn't feel important enough at that point, so we let it go, thinking it could be useful one day.

After months of not knowing what sits in the trenches of those hundreds of files, which were supposed to help AI in the first place, I decided to clean it up.

I would say about 80% of it was AI deleting what it was sure we didn't need, and 20% was me manually reviewing the rules and decisions we had written down.

I cut old records of finished plans, repeated facts, and EVERYTHING an agent can figure out by looking at our codebase (important for later!).

This brought us down to 58,841 words:

[![Words of agent docs before and after the cleanup, by area. The total went from 365,118 to 58,841. Architecture docs fell from 105,671 to 5,669 and client notes from 67,531 to 1,190.](public/agent-docs/words-before-after.webp)](public/agent-docs/words-before-after.webp)

Even more importantly, we went from 309 decisions written all over the place to 1 RULES.md file with the 23 most important rules:

[![309 decisions in 27 files became 23 rules in 1 file. Most decisions weren't cancelled. They already live in the code.](public/agent-docs/decisions-to-rules.webp)](public/agent-docs/decisions-to-rules.webp)

## Did it actually improve our day-to-day work?

Here is how I tested it:

- I used the exact same codebase for both setups.
- I gave one setup the docs, rules and skills from before the cleanup, and the other one the new ones.
- I asked AI to find the tasks we repeat most, and ended up with 26 (shipping, building new features, everyday small work...).
- I ran every task 3 times per setup. That's 156 runs in total.

## The results (disappointing... at first)

[![Test results before and after. Checks passed: 93% and 93%. Typical cost per task: $0.31 and $0.31. Typical time per task: 43 and 46 seconds. Tokens at session start: 21.5k and 19.3k.](public/agent-docs/test-results.webp)](public/agent-docs/test-results.webp)

Same quality, same typical cost, and even a few seconds slower. The average cost went up a bit too, from $0.43 to $0.48.

**Why did nothing happen?**

Agents opened only about 2,400 tokens of docs per run. Most of the pile just sat there.

Remember what I deleted? Everything an agent can figure out from the code. Turns out that's what they were mostly doing already.

## So what was the point?

While cleaning up, we found 18 places where our docs contradicted each other or the code. In one of them, the docs described a setup we had already replaced weeks earlier, and agents were told to treat those docs as binding.

Some of the decisions I had to make again were about who is allowed to see a buyer's name and contact details. That's not something you want an agent to get wrong because of an old file.

What I can't tell you is how often a wrong doc actually misled an agent. An agent that trusts a wrong doc doesn't know it's wrong.

But now, instead of nobody knowing our direction, we have 1 file with the 23 most important rules for our day-to-day work.

> **The docs weren't slowing down the agents. They were slowing down us.**

The team had no idea what agents were reading or where the next contradiction was hiding. And it would only get harder as we grow and onboard more people.

## What's next?

To be honest, I don't think we should even need this 1 file with 23 rules. Every rule that can be enforced by the code or the database should be. Then it doesn't matter if AI has a bad day, because the wrong change simply won't go through.

That's what makes it safe to ship small fixes with little to no human review, and I think every tech team should be working towards that.

So over the next 2 weeks, we're focusing on two things:

### Stop mistakes before they ship

- A cleaner, more centralized codebase structure
- Static analysis that catches broken rules automatically
- End-to-end tests for the flows that matter most

### Find out fast when something slips through

- Better incident and issue tracking, with automated fixes where it's safe
- User analytics in one place
- Customer support and user signals connected to our work
- Automated Slack channels, so the whole team sees what's happening

I'll share how it goes in the next post.

## What can you do?

1. Ask AI to go through your previous sessions and find the problems it keeps running into.
2. Ask AI to go through all the docs and .md files in your codebase and delete everything it's 100% sure you don't need. Do it in a pull request, so you can review it and undo it.
3. Ask it which files are the most important to review by hand. Then, like in the good old days, open VS Code and read them yourself. Give yourself a week or two. This is as important today as checking API access was a few years ago.
4. Test the tasks you do most often, before and after, and message me how it goes :)

*Small print: this was one company and one AI model, with 3 runs per task, so small differences are just noise. I ran the test when we were down to 72,308 words, and kept cleaning after that. Our architecture and onboarding docs are in the word count, but weren't part of the test.*
