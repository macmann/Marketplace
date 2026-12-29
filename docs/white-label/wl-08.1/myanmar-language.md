# Burmese sales text

The parser uses a working copy of the caption. It maps Myanmar digits to Western digits, normalizes grouped thousands, recognizes MMK suffixes and distinguishes comparison prices from current prices. The original text stays available for review.

| Input | Suggested MMK |
|---|---:|
| ၃၅၀၀၀ ကျပ်, 35,000 ကျပ်, 35000 Ks, 35,000 MMK | 35,000 |
| 35k, ၃သောင်းခွဲ | 35,000 |
| ၅သောင်း | 50,000 |
| ၁သိန်း | 100,000 |
| ၁သိန်း ၂သောင်း | 120,000 |
| 1.5 သိန်း | 150,000 |
| အရင်ဈေး ၅၀၀၀၀ အခု ၃၅၀၀၀ ကျပ် | 35,000 with original 50,000 |
| 35k / 45k | Check price |

A Korea Design example with Black, White, Pink and S, M, L, XL yielded 12 proposed combinations. A two-line phone example mapped 128 GB to 450,000 and 256 GB to 550,000. Confirm that combinations actually exist. Delivery, wholesale, deposits, installment lines, phone numbers and model references need separate treatment. The parser is heuristic and can miss unlabelled prices or misinterpret unusual formats. Review typography, dialects, price wording and mixed-language usage with native editors during WL-14.
