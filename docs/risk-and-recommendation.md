# Risk and recommendation

All thresholds live in `backend/routing/services/risk.py`. The heatmap response
carries them to the browser, so the legend cannot drift from the rules.

## Weather bands

| Condition | Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- | --- |
| Wind (mph) | under 25 | 25 to under 35 | 35 to under 45 | 45 to under 55 | 55 or more |
| Rain (in/hr) | under 0.10 | 0.10 to under 0.25 | 0.25 to under 0.50 | 0.50 to 1.00 | over 1.00 |
| Snow (in/hr) | under 0.5 | 0.5 to under 1.0 | 1.0 to under 2.0 | 2.0 to 3.0 | over 3.0 |

The brief lists 0.25 in/hr of rain in two bands. A value on a shared edge takes
the higher level, which is the safer reading. The exception is No Travel for rain
and snow, which the brief writes as strictly greater than.

## Load rules

- 55 mph or more is No Travel for any load.
- 45 to under 55 mph with more than 30,000 lb is No Travel.
- 35 to under 45 mph with more than 40,000 lb is Severe.

The checkpoint's level is the worst of wind, rain and snow after these rules.

## Reading the forecast

- **Wind** is sustained wind at 10 metres, interpolated between hours. Gusts are
  shown for information and do not change the level, because the brief says wind.
- **Rain** adds frontal rain and convective showers, which Open-Meteo reports
  separately. Using only one would miss thunderstorms.
- **Rain and snow** are totals for the hour ending at their timestamp. A truck
  passing at 14:20 gets the value stamped 15:00.
- **Backup forecast.** The US National Weather Service reports rain and snow as
  six-hour totals, which are spread evenly over the hours. This can hide a short
  burst, so the plan says when the backup was used. Water held in snow is not
  counted as rain. Rain and snow reach about three days ahead. Later trips, and
  places outside the United States, get an error instead of a guess.

## Miles at each level

A checkpoint speaks for the road halfway to its neighbours. The miles at each level
therefore always add up to the length of the route.

## Ranking

Routes are compared by No Travel miles, Severe miles, High miles, average risk and
drive time, in that order. The first difference decides.

Average risk is weighted by distance on a scale from 0 (Low) to 4 (No Travel).
Miles are rounded to 0.1 and the average to 0.01, so rounding noise cannot beat a
much faster route.

Routes are lettered by rank, so route A is always the recommendation.
