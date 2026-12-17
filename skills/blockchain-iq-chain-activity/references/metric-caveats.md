# The caveats that come with the numbers

Every metric on a Blockchain IQ network dashboard arrives with the publisher's own reading. The
readings carry the caveats, and the caveats are the part worth keeping: several of these numbers do
not mean what their names suggest. Source: <https://www.blockchainiq.co>.

These are the publisher's words, summarised per metric. Attribute them to Blockchain IQ, not to
yourself.

## The ones that mislead most

- **Transactions per week.** "Automated and data-embedding traffic can swing it as much as payments
  do, so read it next to the fee charts rather than as a count of users. Judge the multi-month shape
  and whether a plateau holds or breaks, not any single week."
- **Active addresses.** "It counts addresses, not people: wallets rotate addresses, so one holder
  can appear as many, while exchanges and services put many users behind a few."
- **Value moved.** "Because most spends send change back to the sender, this overstates the value
  actually changing hands, so use it for direction and trend, not magnitude."
- **Average fee per transaction.** "A blunt measure: it mixes tiny and very large transactions, so
  it shows what using the network costs on average, not the going fee rate for a transaction of a
  given size."
- **Fees paid to miners.** "In any single week they are dominated by short bursts of congestion.
  Read the shape."

## The ones that are what they say

- **Block fullness.** Sustained readings near the limit mean users are bidding for space and fees
  rise. It is an average, so individual blocks vary widely.
- **Blocks mined.** A read on miner economics: weeks above the target mean miners added hash power
  faster than difficulty could adjust.
- **Mining difficulty.** Adjusts every 2,016 blocks to hold the block time near ten minutes, so a
  rising line means more hash power is competing.
- **Senders and receivers.** Receivers outnumber senders because a payment creates new outputs,
  change addresses included. A widening gap points to batched payouts.
- **Inputs and outputs per transaction.** Rising inputs mean consolidation, which tends to happen
  when fees are low.

## How to use them

Lead with what moved, but never with a mover alone. A 26% rise in transactions reported without the
note about automated traffic is a number that means less than it looks. The formatter prints the
publisher's reading beside the movers for exactly this reason.

And a single week is never a trend. The publisher says this about its own data; the skill repeats
it rather than smoothing over it.
