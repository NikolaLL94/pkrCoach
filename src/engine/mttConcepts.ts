// Advanced real-world tournament concepts, each with the why and a "how to work it out yourself" recipe.
export interface Concept {
  id: string
  tag: 'ICM' | 'Stage' | 'Math' | 'Bounty' | 'Mindset'
  title: string
  short: string
  why: string
  how: string
}

export const MTT_CONCEPTS: Concept[] = [
  {
    id: 'icm', tag: 'ICM', title: 'Chips are not money (ICM)',
    short: 'Doubling your stack does not double your prize equity.',
    why: 'Prizes are fixed and go to finishing positions, so the first chips you win are worth more than the last. Busting costs you all your remaining equity, while doubling up adds less than you lost. That asymmetry (convexity) is why you should risk your tournament life more carefully than you would risk the same chips in a cash game.',
    how: 'Malmuth-Harville model: a player wins first place with probability stack ÷ total chips; for second place, remove the winner and repeat with the remaining chips; equity = Σ (probability of each place × that prize). Use the ICM calculator below, entering stacks and the payout list.',
  },
  {
    id: 'bf', tag: 'ICM', title: 'Bubble factor and risk premium',
    short: 'How many times more a lost chip hurts than a won chip helps.',
    why: 'Bubble factor (BF) tells you how much extra equity an all-in needs. BF 1.0 means chips are worth the same everywhere (cash game, heads-up). BF 1.5 means you need 60% instead of 50% in a coin-flip all-in. The extra 10% is your risk premium.',
    how: 'BF = (prize equity you lose if you lose) ÷ (prize equity you gain if you win). Equal-stakes all-in needs BF ÷ (BF + 1) equity: BF 1.0 → 50%, 1.5 → 60%, 2.0 → 67%. With dead money or a different price, use required equity = (now − lose) ÷ (win − lose) in prize equity.',
  },
  {
    id: 'cover', tag: 'ICM', title: 'Who covers whom',
    short: 'Pressure goes from the larger stack to the smaller one.',
    why: 'An all-in only risks the smaller of the two stacks. The big stack can lose a bet and still be alive, so its risk premium is the lowest; the player who can be eliminated has the highest. This is why chip leaders raise relentlessly on the bubble and medium stacks fold hands that look easy.',
    how: 'Before every decision list the stacks in order and ask: who covers whom? Your risk is min(your stack, his stack). If you cover him, call and raise wider. If he covers you, tighten, and especially avoid confrontations with the stack that has you covered when another short stack is about to bust.',
  },
  {
    id: 'm', tag: 'Math', title: 'M-ratio with antes',
    short: 'M = stack ÷ chips posted per orbit, including antes.',
    why: 'The blind-only count overstates how long you can wait once antes start. M tells you how many orbits you can fold before you are blinded out, and so how much fold equity and time you have left.',
    how: 'Per orbit = small blind + big blind + antes. Normal antes: ante × players. Big-blind ante: one extra big blind. Example: 30,000 chips, blinds 500/1,000, 100 ante, 9 players: 30,000 ÷ (500 + 1,000 + 900) = 12.5. Zones: over 20 normal, 10-20 widen steals, 6-10 shove or fold, under 6 all-in or fold.',
  },
  {
    id: 'early', tag: 'Stage', title: 'Early stage: ICM does not apply',
    short: 'Play for chips, value and position.',
    why: 'Far from the money one chip is worth about one chip and stacks are deep, so skill edges (position, postflop play, sizing) matter most. Taking a coin flip for your stack early gives up that edge for little reason.',
    how: 'Use cash-game logic: pot odds and equity decide. Avoid stacking off with one pair at high SPR. Save the survival adjustments for later stages.',
  },
  {
    id: 'bubble', tag: 'Stage', title: 'Bubble: the most distorted moment',
    short: 'Short stacks fold, big stacks attack, mediums are squeezed.',
    why: 'Everyone left wants to cash, so most players fold too much. The reward is greatest for those who can put pressure on others without risking their own survival.',
    how: 'Check your bubble factor against each opponent (ICM calculator). Big stack: raise more, especially against mediums who cannot call. Medium stack: fold marginal hands against bigger stacks, attack other mediums. Short stack: shove only where fold equity is clear, since blinds will otherwise reduce you to desperation.',
  },
  {
    id: 'ft', tag: 'Stage', title: 'Final table and pay jumps',
    short: 'The ladder: each place gained is worth real money.',
    why: 'Pay jumps between places can be larger than your whole stack\'s chip value suggests. Short stacks can wait for others to bust ahead of them, and big stacks use that to take chips without risk.',
    how: 'Compute the gap between your current place and the next, and compare with the potential gain from a double-up. When the next jump is large and a shorter stack is about to bust, fold equity of aggressive stacks is highest.',
  },
  {
    id: 'sat', tag: 'ICM', title: 'Satellites: only survival counts',
    short: 'All seats are worth the same, so extra chips are worth nothing.',
    why: 'In a satellite the prize is a ticket, not money by rank. Once you can no longer fail to win a seat, extra chips add no value, and risking elimination only loses.',
    how: 'Compute how many players you cover and how many seats are left. If you are safe (you cannot be passed by enough players to drop out of the seats), fold everything except the strongest hands. If you are short and others are shorter, wait. Chip leaders should avoid coin flips with each other.',
  },
  {
    id: 'pko', tag: 'Bounty', title: 'Bounties (PKO): calls get cheaper',
    short: 'A knockout is worth chips plus a bounty.',
    why: 'In a progressive knockout half the bounty is paid in cash and half is added to your own bounty. That cash is extra equity when you win the all-in, so you can call or shove wider, especially against players who cover you and have large bounties.',
    how: 'Convert the bounty into chips: bounty money ÷ (prize-pool money per chip). With a 50% PKO and buy-in B, chips per prize dollar = starting chips ÷ (B ÷ 2). Required equity = call ÷ (pot after your call + bounty in chips). ICM still applies, so treat the result as a lower bound on the equity you need.',
  },
  {
    id: 'util', tag: 'Mindset', title: 'Why folding is not weak',
    short: 'Survival has value, but only up to the price.',
    why: 'Prize equity gives a number to the instinct "do not bust". The cost of folding is the blind you lose; the cost of a marginal call is the equity you give away if you are behind. Players lose money in tournaments by overvaluing survival early and undervaluing it on the bubble.',
    how: 'Decision test: compare prize equity of fold vs call (or vs shove) using the ICM calculator. If the numbers are close, prefer the line that keeps your stack and your future skill edge.',
  },
  {
    id: 'var', tag: 'Math', title: 'Variance: why results lie',
    short: 'A 20% ROI player can be down after 100 entries.',
    why: 'Tournament results are dominated by rare big cashes. The standard deviation of one entry is typically 4-8 buy-ins, so even a winning player has long losing stretches and you need thousands of entries to measure skill.',
    how: 'P(loss after n) = Φ(−ROI × √n ÷ σ). ROI 20%, σ 6, n 100: z = −0.33 → 37%; n 1,000: z = −1.05 → 15%. Entries needed to know ROI within ±10%: (1.96 × σ ÷ 0.10)² ≈ 13,800. Judge yourself by decisions (ICM errors, M-zone discipline), not by results.',
  },
]
