# Guided tour

The **Guide** button opens a spoken tour of the app. Eight cards explain one part
each, with a small moving picture, a highlight and an arrow to the real control.

## How it behaves

- If no trip is planned yet, the tour plans Seattle to Spokane, so the later cards
  have results to point at.
- Each card moves on when its recording ends. Pausing the voice also stops the
  cards from moving on.
- It works from the keyboard: arrow keys to move and Escape to close. The page
  behind it cannot be reached until it closes.
- With reduced motion turned on in the system, nothing moves.
- If the browser blocks sound, the cards still work without it.

## Where the parts are

| Part | File in `frontend/src` |
| --- | --- |
| Words, order and what each card points at | `tour/steps.json` |
| Card, highlight and arrow | `tour/Tour.tsx` |
| Moving pictures | `tour/TourArt.tsx` |
| Where the card and arrow go | `lib/tourLayout.ts` |
| Following the target while the page scrolls | `hooks/useTourLayout.ts` |
| Playing the recordings | `hooks/useNarration.ts` |
| Recordings | `assets/tour/` |

## Changing the words

The text on a card is also what the voice says. After editing a `text` in
`steps.json`, record that step again:

```powershell
cd frontend
pip install kokoro-onnx soundfile
python scripts/record_voice.py <folder with the Kokoro model files> welcome
```

Leave out the step name to record all of them. The voice is `af_heart` from the
open Kokoro speech model. It runs on your own computer, and visitors only download
the finished recordings, about 70 KB for each card.
